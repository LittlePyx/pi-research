export type ModelProvider = "deepseek" | "openai" | "anthropic" | "gemini" | "ollama" | "openai_compatible";
export type ModelStage = "screening" | "deep_review" | "verification" | "comparison" | "ask";

export type ProviderEndpoint = {
  provider: ModelProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
};

export type ModelRouterConfig = {
  primary: ProviderEndpoint;
  stages?: Partial<Record<ModelStage, Partial<ProviderEndpoint>>>;
};

export type RoutedChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type RoutedChatRequest = {
  messages: RoutedChatMessage[];
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  thinking?: boolean;
  timeoutMs?: number;
};

export type RoutedChatResult = {
  provider: ModelProvider;
  model: string;
  content: string;
  inputTokens: number;
  outputTokens: number;
  finishReason: string;
};

export class ModelRouterError extends Error {
  code: "provider_auth_failed" | "provider_rate_limited" | "provider_timeout" | "provider_unavailable" | "invalid_provider_response" | "missing_provider_credential";
  provider: ModelProvider;
  httpStatus?: number;
  constructor(
    code: "provider_auth_failed" | "provider_rate_limited" | "provider_timeout" | "provider_unavailable" | "invalid_provider_response" | "missing_provider_credential",
    provider: ModelProvider,
    httpStatus?: number,
  ) {
    super(code);
    this.name = "ModelRouterError";
    this.code = code;
    this.provider = provider;
    this.httpStatus = httpStatus;
  }
}

export const DEFAULT_PROVIDER_MODELS: Record<ModelProvider, string> = {
  deepseek: "deepseek-flash",
  openai: "gpt-4.1-mini",
  anthropic: "claude-sonnet-4-20250514",
  gemini: "gemini-2.5-flash",
  ollama: "qwen2.5:14b",
  openai_compatible: "deepseek-flash",
};

export const DEFAULT_PROVIDER_URLS: Record<ModelProvider, string> = {
  deepseek: "https://api.deepseek.com/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  ollama: "http://127.0.0.1:11434/v1/chat/completions",
  openai_compatible: "https://api.deepseek.com/chat/completions",
};

const VALID_PROVIDERS = new Set<ModelProvider>(["deepseek", "openai", "anthropic", "gemini", "ollama", "openai_compatible"]);

export function normalizeProvider(value: unknown, fallback: ModelProvider = "deepseek"): ModelProvider {
  const candidate = typeof value === "string" ? value.trim().toLowerCase() : "";
  return VALID_PROVIDERS.has(candidate as ModelProvider) ? (candidate as ModelProvider) : fallback;
}

export function resolveProviderUrl(endpoint: Pick<ProviderEndpoint, "provider" | "baseUrl">) {
  const custom = endpoint.baseUrl?.trim().replace(/\/+$/, "");
  if (!custom) return DEFAULT_PROVIDER_URLS[endpoint.provider];
  if (endpoint.provider === "anthropic") {
    return custom.endsWith("/messages") ? custom : `${custom}/messages`;
  }
  return custom.endsWith("/chat/completions") ? custom : `${custom}/chat/completions`;
}

export function resolveStageRoute(config: ModelRouterConfig, stage: ModelStage): ProviderEndpoint {
  const override = config.stages?.[stage];
  const provider = override?.provider ? normalizeProvider(override.provider, config.primary.provider) : config.primary.provider;
  const sameProvider = provider === config.primary.provider;
  const model = override?.model?.trim()
    || (sameProvider ? config.primary.model.trim() : "")
    || DEFAULT_PROVIDER_MODELS[provider];
  const apiKey = override?.apiKey?.trim() || (sameProvider ? config.primary.apiKey.trim() : "");
  const baseUrl = override?.baseUrl?.trim() || (sameProvider ? config.primary.baseUrl?.trim() : undefined);
  return { provider, model, apiKey, ...(baseUrl ? { baseUrl } : {}) };
}

/**
 * Returns true when verification uses a different provider or model than deep_review,
 * avoiding same-model self-check bias noted in AGENT_EVALUATION.md.
 */
export function isIndependentVerification(config: ModelRouterConfig) {
  const review = resolveStageRoute(config, "deep_review");
  const verify = resolveStageRoute(config, "verification");
  return review.provider !== verify.provider || review.model !== verify.model;
}

function keyForProvider(provider: ModelProvider, env: Record<string, string | undefined>) {
  if (provider === "deepseek") return env.DEEPSEEK_API_KEY?.trim() || "";
  if (provider === "openai") return env.OPENAI_API_KEY?.trim() || "";
  if (provider === "anthropic") return env.ANTHROPIC_API_KEY?.trim() || "";
  if (provider === "gemini") return env.GEMINI_API_KEY?.trim() || "";
  if (provider === "openai_compatible") return env.PI_MODEL_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || env.DEEPSEEK_API_KEY?.trim() || "";
  return env.OLLAMA_API_KEY?.trim() || "";
}

export function parseProviderRouterEnv(env: Record<string, string | undefined>): ModelRouterConfig {
  const provider = normalizeProvider(env.PI_MODEL_PROVIDER, "deepseek");
  const primaryBaseUrl = provider === "ollama"
    ? env.OLLAMA_BASE_URL?.trim() || env.PI_MODEL_BASE_URL?.trim()
    : env.PI_MODEL_BASE_URL?.trim();
  const primary: ProviderEndpoint = {
    provider,
    model: env.PI_MODEL_NAME?.trim() || DEFAULT_PROVIDER_MODELS[provider],
    apiKey: keyForProvider(provider, env),
    ...(primaryBaseUrl ? { baseUrl: primaryBaseUrl } : {}),
  };

  const stages: ModelRouterConfig["stages"] = {};
  if (env.PI_SCREENING_PROVIDER || env.PI_SCREENING_MODEL) {
    const stageProvider = normalizeProvider(env.PI_SCREENING_PROVIDER, provider);
    stages.screening = {
      provider: stageProvider,
      model: env.PI_SCREENING_MODEL?.trim() || DEFAULT_PROVIDER_MODELS[stageProvider],
      apiKey: keyForProvider(stageProvider, env),
      ...(stageProvider === "ollama" && env.OLLAMA_BASE_URL?.trim() ? { baseUrl: env.OLLAMA_BASE_URL.trim() } : {}),
    };
  }
  if (env.PI_DEEP_REVIEW_PROVIDER || env.PI_DEEP_REVIEW_MODEL) {
    const stageProvider = normalizeProvider(env.PI_DEEP_REVIEW_PROVIDER, provider);
    stages.deep_review = {
      provider: stageProvider,
      model: env.PI_DEEP_REVIEW_MODEL?.trim() || DEFAULT_PROVIDER_MODELS[stageProvider],
      apiKey: keyForProvider(stageProvider, env),
    };
  }
  if (env.PI_VERIFICATION_PROVIDER || env.PI_VERIFICATION_MODEL) {
    const stageProvider = normalizeProvider(env.PI_VERIFICATION_PROVIDER, provider);
    stages.verification = {
      provider: stageProvider,
      model: env.PI_VERIFICATION_MODEL?.trim() || DEFAULT_PROVIDER_MODELS[stageProvider],
      apiKey: keyForProvider(stageProvider, env),
    };
  }
  return { primary, ...(Object.keys(stages).length ? { stages } : {}) };
}

function classifyHttpError(provider: ModelProvider, status: number): ModelRouterError {
  if (status === 401 || status === 403) return new ModelRouterError("provider_auth_failed", provider, status);
  if (status === 429) return new ModelRouterError("provider_rate_limited", provider, status);
  if (status === 408 || status === 504) return new ModelRouterError("provider_timeout", provider, status);
  return new ModelRouterError("provider_unavailable", provider, status);
}

export async function callRoutedChatCompletion(
  route: ProviderEndpoint,
  request: RoutedChatRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<RoutedChatResult> {
  if (route.provider !== "ollama" && !route.apiKey.trim()) {
    throw new ModelRouterError("missing_provider_credential", route.provider);
  }
  const url = resolveProviderUrl(route);
  const timeoutMs = request.timeoutMs ?? 60_000;
  const signal = AbortSignal.timeout(timeoutMs);

  let headers: Record<string, string>;
  let body: Record<string, unknown>;

  if (route.provider === "anthropic") {
    const systemText = request.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const nonSystem = request.messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: m.content }));
    headers = {
      "Content-Type": "application/json",
      "x-api-key": route.apiKey,
      "anthropic-version": "2023-06-01",
    };
    body = {
      model: route.model,
      max_tokens: request.maxTokens ?? 4096,
      ...(systemText ? { system: systemText } : {}),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      messages: nonSystem,
    };
  } else {
    headers = {
      "Content-Type": "application/json",
      ...(route.apiKey ? { Authorization: `Bearer ${route.apiKey}` } : {}),
    };
    body = {
      model: route.model,
      messages: request.messages,
      max_tokens: request.maxTokens ?? 4096,
      stream: false,
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
      ...(request.jsonMode ? { response_format: { type: "json_object" } } : {}),
      ...(route.provider === "deepseek" && request.thinking !== undefined
        ? { thinking: { type: request.thinking ? "enabled" : "disabled" } }
        : {}),
    };
  }

  let response: Response;
  try {
    response = await fetchImpl(url, { method: "POST", headers, body: JSON.stringify(body), signal });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ModelRouterError("provider_timeout", route.provider);
    }
    throw new ModelRouterError("provider_unavailable", route.provider);
  }

  if (!response.ok) throw classifyHttpError(route.provider, response.status);

  let data: Record<string, unknown>;
  try {
    data = await response.json() as Record<string, unknown>;
  } catch {
    throw new ModelRouterError("invalid_provider_response", route.provider, response.status);
  }

  if (route.provider === "anthropic") {
    const blocks = Array.isArray(data.content) ? data.content as Array<{ type?: string; text?: string }> : [];
    const text = blocks.filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text).join("").trim();
    if (!text) throw new ModelRouterError("invalid_provider_response", route.provider, response.status);
    const usage = (data.usage || {}) as { input_tokens?: number; output_tokens?: number };
    return {
      provider: route.provider,
      model: typeof data.model === "string" ? data.model : route.model,
      content: text,
      inputTokens: Number(usage.input_tokens) || 0,
      outputTokens: Number(usage.output_tokens) || 0,
      finishReason: typeof data.stop_reason === "string" ? data.stop_reason : "stop",
    };
  }

  const choices = Array.isArray(data.choices) ? data.choices as Array<{ message?: { content?: string }; finish_reason?: string }> : [];
  const content = choices[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ModelRouterError("invalid_provider_response", route.provider, response.status);
  }
  const usage = (data.usage || {}) as { prompt_tokens?: number; completion_tokens?: number };
  return {
    provider: route.provider,
    model: typeof data.model === "string" ? data.model : route.model,
    content,
    inputTokens: Number(usage.prompt_tokens) || 0,
    outputTokens: Number(usage.completion_tokens) || 0,
    finishReason: typeof choices[0]?.finish_reason === "string" ? choices[0].finish_reason : "stop",
  };
}
