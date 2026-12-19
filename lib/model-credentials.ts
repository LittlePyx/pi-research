import { deepSeekFetch, bareModelKey, usesBailian, BAILIAN_FLASH } from "./deepseek-transport.mjs";
import { getRuntimeEnv } from "../db/repository";

export const MODEL_KEY_COOKIE = "pi_deepseek_api_key";
export {bailianCredential, usesBailian, BAILIAN_FLASH} from './deepseek-transport.mjs';
export const MODEL_NAME = "deepseek-flash";

export const MODEL_BYOK_KEY_COOKIE = "pi_model_api_key";
export const MODEL_PROFILE_COOKIE = "pi_model_profile";


export type SupportedModelProvider = "deepseek" | "openai" | "anthropic" | "gemini" | "ollama" | "openai_compatible";

export type BrowserModelProfile = {
  provider: SupportedModelProvider;
  model: string;
  baseUrl?: string;
  verifierProvider?: SupportedModelProvider;
  verifierModel?: string;
};

export type ProviderCredential = BrowserModelProfile & {apiKey:string};
export type ResolvedModelProfile = ProviderCredential & {
  source: "browser" | "server" | null;
  independentVerification: boolean;
};

const PROVIDER_DEFAULTS: Record<SupportedModelProvider, { model: string; url: string }> = {
  deepseek: { model: MODEL_NAME, url: "https://api.deepseek.com/chat/completions" },
  openai: { model: "gpt-4.1-mini", url: "https://api.openai.com/v1/chat/completions" },
  anthropic: { model: "claude-sonnet-4-20250514", url: "https://api.anthropic.com/v1/messages" },
  gemini: { model: "gemini-2.5-flash", url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions" },
  ollama: { model: "qwen2.5:14b", url: "http://127.0.0.1:11434/v1/chat/completions" },
  openai_compatible: { model: MODEL_NAME, url: "" },
};

export function normalizeSupportedProvider(value: unknown, fallback: SupportedModelProvider = "deepseek"): SupportedModelProvider {
  const candidate = typeof value === "string" ? value.trim().toLowerCase() : "";
  return Object.hasOwn(PROVIDER_DEFAULTS, candidate) ? (candidate as SupportedModelProvider) : fallback;
}

export function defaultModelForProvider(provider: SupportedModelProvider) {
  return PROVIDER_DEFAULTS[provider].model;
}

export function sanitizeProviderBaseUrl(provider: SupportedModelProvider, value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("invalid_base_url");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (provider!=="openai_compatible" && provider!=="ollama")) throw new Error("invalid_base_url");
  const isLocalOllama = provider === "ollama" && parsed.protocol === "http:" && ["127.0.0.1", "localhost"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !isLocalOllama) {
    throw new Error("invalid_base_url");
  }
  return parsed.toString().replace(/\/+$/, "");
}

export function validProviderApiKey(provider: SupportedModelProvider, value: string) {
  const key = value.trim();
  if (provider === "deepseek") return validDeepSeekApiKey(key);
  if (provider === "ollama") return key.length <= 300 && !/\s/.test(key);
  return key.length >= 8 && key.length <= 300 && !/\s/.test(key);
}

type ProbePhase = "models" | "chat";
export class DeepSeekProbeError extends Error {
  constructor(public code: string, public phase: ProbePhase, public upstreamStatus?: number) { super(code); }
}

export function normalizedDeepSeekProbeError(error: unknown) {
  if (error instanceof DeepSeekProbeError) return error.code;
  const message = error instanceof Error ? error.message : String(error || "");
  if (/insufficient\s+balance|balance\s+insufficient|余额不足/i.test(message)) return "deepseek_insufficient_balance";
  if (/invalid\s+(?:api\s*)?key|authentication|unauthorized|returned\s+401/i.test(message)) return "deepseek_credential_invalid";
  if (/429|rate[ _-]?limit|too many requests/i.test(message)) return "deepseek_rate_limited";
  if ((error instanceof Error && /TimeoutError|AbortError/.test(error.name)) || /timeout|timed out/i.test(message)) return "deepseek_timeout";
  if (/fetch failed|network|failed to fetch/i.test(message)) return "deepseek_network_error";
  return "deepseek_unavailable";
}

async function probeJson(phase: ProbePhase, url: string, init: RequestInit, timeout: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new DeepSeekProbeError("deepseek_timeout", phase)); controller.abort(); }, timeout);
  });
  try {
    return await Promise.race([(async () => {
      const response = await deepSeekFetch(fetch, url, { ...init, redirect:"manual", signal: controller.signal }, "probe");
      if (!response.ok) {
        const code = response.status === 401 ? "deepseek_credential_invalid"
          : response.status === 402 ? "deepseek_insufficient_balance"
          : response.status === 429 ? "deepseek_rate_limited"
          : response.status === 403 ? "deepseek_access_denied" : "deepseek_unavailable";
        throw new DeepSeekProbeError(code, phase, response.status);
      }
      try { return await response.json(); }
      catch { throw new DeepSeekProbeError("deepseek_invalid_response", phase); }
    })(), deadline]);
  } catch (error) {
    if (error instanceof DeepSeekProbeError) throw error;
    throw new DeepSeekProbeError(normalizedDeepSeekProbeError(error), phase);
  } finally { clearTimeout(timer); }
}

export async function verifyDeepSeekCredential(credentialValue: string) {
  const headers = { Authorization: `Bearer ${credentialValue}`, Accept: "application/json" };
  const models = await probeJson("models", "https://api.deepseek.com/models", { headers }, 20_000) as { data?: Array<{ id?: unknown } | null> } | null;
  if (!models || !Array.isArray(models.data) || !models.data.every((item: { id?: unknown } | null) => item && typeof item.id === "string")) {
    throw new DeepSeekProbeError("deepseek_invalid_response", "models");
  }
  const probe = await probeJson("chat", "https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL_NAME, messages: [{ role: "user", content: "Reply OK." }], thinking: { type: "disabled" }, max_tokens: 4, temperature: 0, stream: false }),
  }, 25_000) as { choices?: Array<{ message?: { content?: string } }> } | null;
  if (typeof probe?.choices?.[0]?.message?.content !== "string" || !probe.choices[0].message.content.trim()) {
    throw new DeepSeekProbeError("deepseek_invalid_response", "chat");
  }
  return models.data.map((item) => typeof item?.id === "string" ? item.id : "").filter(Boolean).slice(0, 20);
}

function cookieValue(request: Request, name: string) {
  const cookies = request.headers.get("cookie") || "";
  for (const part of cookies.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key !== name) continue;
    try { return decodeURIComponent(value.join("=")); } catch { return ""; }
  }
  return "";
}

export function validDeepSeekApiKey(value: string) {
  const key = bareModelKey(value.trim());
  return key.startsWith("sk-") && key.length >= 24 && key.length <= 300 && !/\s/.test(key);
}

function legacyCredential(request: Request) {
  const browserKey = cookieValue(request, MODEL_KEY_COOKIE).trim();
  if (validDeepSeekApiKey(browserKey)) return { apiKey: browserKey, source: "browser" as const, model: usesBailian(browserKey)?BAILIAN_FLASH:MODEL_NAME };
  if(request.headers.get("X-Pi-Hosted-Model")==="connect")return {apiKey:"",source:null,model:MODEL_NAME};
  const serverKey = getRuntimeEnv().DEEPSEEK_API_KEY?.trim() || "";
  if (validDeepSeekApiKey(serverKey)) return { apiKey: serverKey, source: "server" as const, model: MODEL_NAME };
  return { apiKey: "", source: null, model: MODEL_NAME };
}

export function modelKeyCookie(apiKey: string, request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${MODEL_KEY_COOKIE}=${encodeURIComponent(apiKey)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

// Retain the legacy call shape for domain modules. Never pass another issuer's key as a DeepSeek key.
export function resolveDeepSeekCredential(request:Request) {
  const profile=resolveModelProfile(request);
  return {...profile,apiKey:profile.source && profile.provider!=="deepseek" ? "pi-routed-model" : profile.apiKey};
}

export function clearModelKeyCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${MODEL_KEY_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}
export function modelByokKeyCookie(apiKey: string, request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${MODEL_BYOK_KEY_COOKIE}=${encodeURIComponent(apiKey)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

export function modelProfileCookie(profile: BrowserModelProfile, request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${MODEL_PROFILE_COOKIE}=${encodeURIComponent(JSON.stringify(profile))}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}${secure}`;
}

export function clearModelProfileCookies(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return [
    `${MODEL_KEY_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
    `${MODEL_BYOK_KEY_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
    `${MODEL_PROFILE_COOKIE}=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
  ];
}

function providerEndpointUrl(provider: SupportedModelProvider, baseUrl?: string) {
  const custom = baseUrl?.trim().replace(/\/+$/, "");
  if (provider === "openai_compatible" && !custom) throw new Error("invalid_base_url");
  if (!custom) return PROVIDER_DEFAULTS[provider].url;
  if (provider === "anthropic") return custom.endsWith("/messages") ? custom : `${custom}/messages`;
  return custom.endsWith("/chat/completions") ? custom : `${custom}/chat/completions`;
}

export async function verifyProviderEndpoint(endpoint: {
  provider: SupportedModelProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
}) {
  if (endpoint.provider === "deepseek" && !endpoint.baseUrl && endpoint.model === MODEL_NAME) {
    return verifyDeepSeekCredential(endpoint.apiKey);
  }
  const url = providerEndpointUrl(endpoint.provider, endpoint.baseUrl);
  if (endpoint.provider === "anthropic") {
    const probe = await probeJson("chat", url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": endpoint.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: endpoint.model,
        max_tokens: 4,
        temperature: 0,
        messages: [{ role: "user", content: "Reply OK." }],
      }),
    }, 25_000) as { content?: Array<{ type?: string; text?: string }> } | null;
    const text = Array.isArray(probe?.content)
      ? probe.content.filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text).join("").trim()
      : "";
    if (!text) throw new DeepSeekProbeError("deepseek_invalid_response", "chat");
    return [endpoint.model];
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (endpoint.apiKey) headers.Authorization = `Bearer ${endpoint.apiKey}`;
  const probe = await probeJson("chat", url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: endpoint.model,
      messages: [{ role: "user", content: "Reply OK." }],
      ...(endpoint.provider === "deepseek" ? { thinking: { type: "disabled" } } : {}),
      max_tokens: 4,
      temperature: 0,
      stream: false,
    }),
  }, 25_000) as { choices?: Array<{ message?: { content?: string } }> } | null;
  if (typeof probe?.choices?.[0]?.message?.content !== "string" || !probe.choices[0].message.content.trim()) {
    throw new DeepSeekProbeError("deepseek_invalid_response", "chat");
  }
  return [endpoint.model];
}

function parseBrowserProfileCookie(request: Request): BrowserModelProfile | null {
  const raw = cookieValue(request, MODEL_PROFILE_COOKIE).trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<BrowserModelProfile> | null;
    if (!parsed || typeof parsed !== "object") return null;
    const provider = normalizeSupportedProvider(parsed.provider, "deepseek");
    if (parsed.provider!==provider || (provider==="openai_compatible" && !parsed.baseUrl)) return null;
    const model = typeof parsed.model === "string" && parsed.model.trim()
      ? parsed.model.trim().slice(0, 120)
      : defaultModelForProvider(provider);
    const baseUrl = sanitizeProviderBaseUrl(provider, parsed.baseUrl);
    if (provider === "openai_compatible" && !baseUrl) return null;
    const verifierProvider = parsed.verifierProvider
      ? normalizeSupportedProvider(parsed.verifierProvider, provider)
      : undefined;
    const verifierModel = typeof parsed.verifierModel === "string" && parsed.verifierModel.trim()
      ? parsed.verifierModel.trim().slice(0, 120)
      : undefined;
    return {
      provider,
      model,
      ...(baseUrl ? { baseUrl } : {}),
      ...(verifierProvider ? { verifierProvider } : {}),
      ...(verifierModel ? { verifierModel } : {}),
    };
  } catch {
    return null;
  }
}

export function resolveModelProfile(request: Request): ResolvedModelProfile {
  const browserProfile = parseBrowserProfileCookie(request);
  if (browserProfile) {
    const keyCookieName = browserProfile.provider === "deepseek" ? MODEL_KEY_COOKIE : MODEL_BYOK_KEY_COOKIE;
    const apiKey = cookieValue(request, keyCookieName).trim();
    const usable = browserProfile.provider === "ollama" || validProviderApiKey(browserProfile.provider, apiKey);
    if (usable && (!browserProfile.verifierProvider || browserProfile.verifierProvider===browserProfile.provider)) {
      const verifierProvider = browserProfile.verifierProvider || browserProfile.provider;
      const verifierModel = browserProfile.verifierModel || browserProfile.model;
      return {
        ...browserProfile,
        apiKey,
        source: "browser",
        independentVerification: verifierProvider !== browserProfile.provider || verifierModel !== browserProfile.model,
      };
    }
  }

  const deepseek = legacyCredential(request);
  if (deepseek.source === "browser") return {...deepseek,provider:"deepseek",independentVerification:false};
  if (request.headers.get("X-Pi-Hosted-Model")==="connect")
    return {provider:"deepseek",model:MODEL_NAME,apiKey:"",source:null,independentVerification:false};
  if (deepseek.apiKey) {
    const env = getRuntimeEnv() as Record<string, string | undefined>;
    const envVerifierProvider = env.PI_VERIFICATION_PROVIDER
      ? normalizeSupportedProvider(env.PI_VERIFICATION_PROVIDER, "deepseek")
      : undefined;
    const envVerifierModel = env.PI_VERIFICATION_MODEL?.trim() || undefined;
    const independentVerification = Boolean(
      (envVerifierProvider && envVerifierProvider !== "deepseek")
      || (envVerifierModel && envVerifierModel !== deepseek.model),
    );
    return {
      provider: "deepseek",
      model: deepseek.model,
      apiKey: deepseek.apiKey,
      source: deepseek.source,
      ...(envVerifierProvider ? { verifierProvider: envVerifierProvider } : {}),
      ...(envVerifierModel ? { verifierModel: envVerifierModel } : {}),
      independentVerification,
    };
  }

  const env = getRuntimeEnv() as Record<string, string | undefined>;
  const envProvider = normalizeSupportedProvider(env.PI_MODEL_PROVIDER, "deepseek");
  const envKey = envProvider === "openai"
    ? env.OPENAI_API_KEY?.trim() || ""
    : envProvider === "anthropic"
      ? env.ANTHROPIC_API_KEY?.trim() || ""
      : envProvider === "gemini"
        ? env.GEMINI_API_KEY?.trim() || ""
        : envProvider === "ollama"
          ? env.OLLAMA_API_KEY?.trim() || ""
          : env.PI_MODEL_API_KEY?.trim() || "";
  const envModel = env.PI_MODEL_NAME?.trim() || defaultModelForProvider(envProvider);
  let envBaseUrl: string | undefined;
  try {
    envBaseUrl = sanitizeProviderBaseUrl(envProvider, envProvider === "ollama" ? env.OLLAMA_BASE_URL || env.PI_MODEL_BASE_URL : env.PI_MODEL_BASE_URL);
  } catch {
    envBaseUrl = undefined;
  }
  if (envProvider === "ollama" && (env.PI_MODEL_PROVIDER === "ollama" || env.OLLAMA_BASE_URL)) {
    return {
      provider: "ollama",
      model: envModel,
      ...(envBaseUrl ? { baseUrl: envBaseUrl } : {}),
      apiKey: envKey,
      source: "server",
      independentVerification: false,
    };
  }
  if (envProvider !== "deepseek" && (envProvider !== "openai_compatible" || envBaseUrl) && validProviderApiKey(envProvider, envKey)) {
    return {
      provider: envProvider,
      model: envModel,
      ...(envBaseUrl ? { baseUrl: envBaseUrl } : {}),
      apiKey: envKey,
      source: "server",
      independentVerification: false,
    };
  }

  return {
    provider: "deepseek",
    model: MODEL_NAME,
    apiKey: "",
    source: null,
    independentVerification: false,
  };
}
