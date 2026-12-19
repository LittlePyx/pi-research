import { AsyncLocalStorage } from "node:async_hooks";
import {
  DEFAULT_PROVIDER_MODELS,
  parseProviderRouterEnv,
  resolveProviderUrl,
  resolveStageRoute,
  type ModelProvider,
  type ModelStage,
  type ProviderEndpoint,
} from "./model-router.ts";

export type WorkspaceModelProfile = {
  provider: ModelProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
  source: "browser" | "server" | null;
  verifierProvider?: ModelProvider;
  verifierModel?: string;
  independentVerification: boolean;
};

const activeProfileStorage = new AsyncLocalStorage<{
  profile: WorkspaceModelProfile;
  env?: Record<string, string | undefined>;
}>();

/**
 * Runs an async route handler with request-scoped multi-provider BYOK routing
 * active across all downstream LLM calls (including independent verification stages).
 */
export function runWithWorkspaceModel<T>(
  profile: WorkspaceModelProfile,
  fn: () => Promise<T>,
  env?: Record<string, string | undefined>,
): Promise<T> {
  return activeProfileStorage.run({ profile, env }, fn);
}

export function getActiveWorkspaceModelProfile(): WorkspaceModelProfile | null {
  return activeProfileStorage.getStore()?.profile ?? null;
}

/**
 * Returns a non-empty credential token whenever the workspace model is usable
 * (including keyless local Ollama profiles) so legacy `if (!apiKey)` guards pass.
 */
export function workspaceCredentialToken(profile: WorkspaceModelProfile): string {
  if (profile.apiKey) return profile.apiKey;
  if (profile.provider === "ollama" && profile.source !== null) return "ollama-local";
  return "";
}

function envKeyForProvider(provider: ModelProvider, env: Record<string, string | undefined> | undefined): string {
  if (!env) return "";
  if (provider === "deepseek") return env.DEEPSEEK_API_KEY?.trim() || "";
  if (provider === "openai") return env.OPENAI_API_KEY?.trim() || "";
  if (provider === "anthropic") return env.ANTHROPIC_API_KEY?.trim() || "";
  if (provider === "gemini") return env.GEMINI_API_KEY?.trim() || "";
  if (provider === "ollama") return env.OLLAMA_API_KEY?.trim() || "";
  return env.PI_MODEL_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || env.DEEPSEEK_API_KEY?.trim() || "";
}

/**
 * Resolves the concrete provider/model/key/URL for a given pipeline stage.
 * - Uses request-scoped BYOK profile when present; falls back to legacy DeepSeek with `fallbackApiKey`.
 * - For `verification`, honors configured independent verifier model/provider to avoid same-model self-check bias.
 * - For server-sourced profiles, honors `PI_SCREENING_*`, `PI_DEEP_REVIEW_*`, and `PI_VERIFICATION_*` stage overrides.
 */
export function resolveWorkspaceStageEndpoint(
  stage: ModelStage,
  fallbackApiKey = "",
  explicitProfile?: WorkspaceModelProfile | null,
  explicitEnv?: Record<string, string | undefined>,
): ProviderEndpoint {
  const store = activeProfileStorage.getStore();
  const profile = explicitProfile ?? store?.profile ?? null;
  const env = explicitEnv ?? store?.env;

  if (!profile || profile.source === null) {
    return {
      provider: "deepseek",
      model: DEFAULT_PROVIDER_MODELS.deepseek,
      apiKey: fallbackApiKey === "ollama-local" ? "" : fallbackApiKey,
    };
  }

  // Server-sourced multi-stage env overrides (e.g. cheap screening + independent verifier)
  if (profile.source === "server" && env) {
    const envRouter = parseProviderRouterEnv(env);
    const stageOverride = envRouter.stages?.[stage];
    if (stageOverride && (stageOverride.provider === "ollama" || stageOverride.apiKey)) {
      return resolveStageRoute(
        {
          primary: {
            provider: profile.provider,
            model: profile.model,
            apiKey: profile.apiKey,
            ...(profile.baseUrl ? { baseUrl: profile.baseUrl } : {}),
          },
          stages: envRouter.stages,
        },
        stage,
      );
    }
  }

  if (stage === "verification" && profile.independentVerification) {
    const verifierProvider = profile.verifierProvider || profile.provider;
    const verifierModel = profile.verifierModel?.trim() || DEFAULT_PROVIDER_MODELS[verifierProvider];
    const sameProvider = verifierProvider === profile.provider;
    const verifierKey = sameProvider ? profile.apiKey : envKeyForProvider(verifierProvider, env);
    if (sameProvider || verifierProvider === "ollama" || verifierKey) {
      return {
        provider: verifierProvider,
        model: verifierModel,
        apiKey: verifierKey,
        ...(sameProvider && profile.baseUrl ? { baseUrl: profile.baseUrl } : {}),
      };
    }
  }

  return {
    provider: profile.provider,
    model: profile.model || DEFAULT_PROVIDER_MODELS[profile.provider],
    apiKey: profile.apiKey,
    ...(profile.baseUrl ? { baseUrl: profile.baseUrl } : {}),
  };
}

type OpenAiChatPayload = {
  model?: string;
  messages?: Array<{ role: string; content: string }>;
  max_tokens?: number;
  temperature?: number;
  stream?: boolean;
  response_format?: { type?: string };
  thinking?: { type?: string };
  reasoning_effort?: string;
  user_id?: string;
  [key: string]: unknown;
};

/**
 * Unified drop-in fetch wrapper for chat completions across all Pi Research routes.
 * Returns a standard OpenAI-shaped Response so every caller keeps its exact parsing,
 * token accounting, and error handling while gaining full BYOK & independent verification.
 */
export async function workspaceChatCompletion(
  stage: ModelStage,
  fallbackApiKey: string,
  payload: OpenAiChatPayload,
  options: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    profile?: WorkspaceModelProfile | null;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const endpoint = resolveWorkspaceStageEndpoint(stage, fallbackApiKey, options.profile, options.env);
  const url = resolveProviderUrl(endpoint);

  // Fast path for default DeepSeek: preserves exact upstream payload & headers for full compatibility.
  if (endpoint.provider === "deepseek" && !endpoint.baseUrl) {
    const body = { ...payload, model: endpoint.model || payload.model || DEFAULT_PROVIDER_MODELS.deepseek };
    return fetchImpl(url, {
      method: "POST", redirect: "manual",
      headers: {
        Authorization: `Bearer ${endpoint.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  }

  // Anthropic Messages API adapter -> normalized back to OpenAI-compatible Response.
  if (endpoint.provider === "anthropic") {
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const systemText = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const nonSystem = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
    const anthropicBody: Record<string, unknown> = {
      model: endpoint.model,
      max_tokens: typeof payload.max_tokens === "number" ? payload.max_tokens : 4096,
      ...(systemText ? { system: systemText } : {}),
      ...(typeof payload.temperature === "number" ? { temperature: payload.temperature } : {}),
      messages: nonSystem,
    };
    const response = await fetchImpl(url, {
      method: "POST", redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": endpoint.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(anthropicBody),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (!response.ok) return response;

    let data: Record<string, unknown>;
    try {
      data = await response.json() as Record<string, unknown>;
    } catch {
      return new Response("invalid_provider_response", { status: 502 });
    }
    const blocks = Array.isArray(data.content) ? data.content as Array<{ type?: string; text?: string }> : [];
    const content = blocks
      .filter((b) => b?.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("");
    const usage = (data.usage || {}) as { input_tokens?: number; output_tokens?: number };
    const inputTokens = Number(usage.input_tokens) || 0;
    const outputTokens = Number(usage.output_tokens) || 0;
    const stopReason = typeof data.stop_reason === "string" ? data.stop_reason : "end_turn";
    const finishReason = stopReason === "max_tokens" ? "length" : "stop";
    return Response.json({
      model: typeof data.model === "string" ? data.model : endpoint.model,
      choices: [{ message: { content }, finish_reason: finishReason }],
      usage: {
        prompt_tokens: inputTokens,
        completion_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
    });
  }

  // OpenAI / Gemini OpenAI-compat / Ollama / Custom OpenAI-compatible endpoints:
  // strip DeepSeek-only fields (`thinking`, `reasoning_effort`, `user_id`) so strict providers never 400.
  const sanitizedBody: Record<string, unknown> = {
    model: endpoint.model,
    messages: payload.messages ?? [],
    stream: false,
    ...(typeof payload.max_tokens === "number" ? { max_tokens: payload.max_tokens } : {}),
    ...(typeof payload.temperature === "number" ? { temperature: payload.temperature } : {}),
    ...(payload.response_format ? { response_format: payload.response_format } : {}),
  };
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`;
  return fetchImpl(url, {
    method: "POST", redirect: "manual",
    headers,
    body: JSON.stringify(sanitizedBody),
    ...(options.signal ? { signal: options.signal } : {}),
  });
}
