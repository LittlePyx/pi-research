import { getApiUser } from "../../../db/repository";
import {
  clearModelKeyCookie,
  clearModelProfileCookies,
  DeepSeekProbeError,
  defaultModelForProvider,
  MODEL_NAME,
  modelByokKeyCookie,
  modelKeyCookie,
  modelProfileCookie,
  normalizedDeepSeekProbeError,
  normalizeSupportedProvider,
  resolveModelProfile,
  sanitizeProviderBaseUrl,
  validDeepSeekApiKey,
  validProviderApiKey,
  verifyDeepSeekCredential,
  verifyProviderEndpoint,
  type BrowserModelProfile,
} from "../../../lib/model-credentials";

function probeFailure(error: unknown) {
  const code = normalizedDeepSeekProbeError(error);
  const phase = error instanceof DeepSeekProbeError ? error.phase : undefined;
  const upstreamStatus = error instanceof DeepSeekProbeError ? error.upstreamStatus : undefined;
  console.warn("model_connection_probe_failed", { code, phase, upstreamStatus });
  return Response.json({ error: code, phase }, {
    status: code === "deepseek_timeout" ? 504 : code === "deepseek_rate_limited" ? 429 : 502,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function workspaceFailure() {
  return Response.json({ error: "workspace_session_required" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  if (!getApiUser(request)) return workspaceFailure();
  const profile = resolveModelProfile(request);
  const configured = profile.source !== null;
  if (new URL(request.url).searchParams.get("verify") === "1" && configured) {
    try {
      await verifyProviderEndpoint(profile);
    } catch (error) {
      return probeFailure(error);
    }
  }
  return Response.json({
    configured,
    source: profile.source,
    provider: configured ? profile.provider : null,
    model: configured ? profile.model : MODEL_NAME,
    baseUrl: configured ? profile.baseUrl ?? null : null,
    verifierProvider: configured ? profile.verifierProvider ?? null : null,
    verifierModel: configured ? profile.verifierModel ?? null : null,
    independentVerification: configured ? profile.independentVerification : false,
    browserStored: profile.source === "browser",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

type PostBody = {
  apiKey?: unknown;
  provider?: unknown;
  model?: unknown;
  baseUrl?: unknown;
  verifierProvider?: unknown;
  verifierModel?: unknown;
};

export async function POST(request: Request) {
  if (!getApiUser(request)) return workspaceFailure();
  const body = await request.json().catch(() => null) as PostBody | null;
  const rawProvider = typeof body?.provider === "string" ? body.provider.trim().toLowerCase() : "";
  const provider = normalizeSupportedProvider(rawProvider || "deepseek", "deepseek");
  const model = typeof body?.model === "string" && body.model.trim()
    ? body.model.trim().slice(0, 120)
    : defaultModelForProvider(provider);
  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";

  let baseUrl: string | undefined;
  try {
    baseUrl = sanitizeProviderBaseUrl(provider, body?.baseUrl);
  } catch {
    return Response.json({ error: "请输入有效的 HTTPS 接口地址（Ollama 仅允许本地地址）" }, {
      status: 400,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const verifierModel = typeof body?.verifierModel === "string" && body.verifierModel.trim()
    ? body.verifierModel.trim().slice(0, 120)
    : undefined;
  const verifierProvider = typeof body?.verifierProvider === "string" && body.verifierProvider.trim()
    ? normalizeSupportedProvider(body.verifierProvider, provider)
    : verifierModel ? provider : undefined;

  const isLegacyDefaultDeepSeek =
    provider === "deepseek"
    && model === MODEL_NAME
    && !baseUrl
    && !verifierProvider
    && !verifierModel;

  if (isLegacyDefaultDeepSeek) {
    if (!validDeepSeekApiKey(apiKey)) {
      return Response.json({ error: "请输入有效的 DeepSeek API Key" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
    }
    try {
      const availableModels = await verifyDeepSeekCredential(apiKey);
      return Response.json({
        configured: true,
        source: "browser",
        provider: "deepseek",
        model: MODEL_NAME,
        baseUrl: null,
        verifierProvider: null,
        verifierModel: null,
        independentVerification: false,
        browserStored: true,
        availableModels,
      }, {
        headers: {
          "Set-Cookie": modelKeyCookie(apiKey, request),
          "Cache-Control": "private, no-store",
        },
      });
    } catch (error) {
      return probeFailure(error);
    }
  }

  if (!validProviderApiKey(provider, apiKey)) {
    return Response.json({ error: "请输入有效的 API Key" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const availableModels = await verifyProviderEndpoint({ provider, model, apiKey, baseUrl });
    const profile: BrowserModelProfile = {
      provider,
      model,
      ...(baseUrl ? { baseUrl } : {}),
      ...(verifierProvider ? { verifierProvider } : {}),
      ...(verifierModel ? { verifierModel } : {}),
    };
    const independentVerification = Boolean(
      (verifierProvider && verifierProvider !== provider)
      || (verifierModel && verifierModel !== model),
    );
    const headers = new Headers({ "Cache-Control": "private, no-store" });
    headers.append("Set-Cookie", modelProfileCookie(profile, request));
    if (provider === "deepseek") {
      headers.append("Set-Cookie", modelKeyCookie(apiKey, request));
    } else if (apiKey) {
      headers.append("Set-Cookie", modelByokKeyCookie(apiKey, request));
    }
    return Response.json({
      configured: true,
      source: "browser",
      provider,
      model,
      baseUrl: baseUrl ?? null,
      verifierProvider: verifierProvider ?? null,
      verifierModel: verifierModel ?? null,
      independentVerification,
      browserStored: true,
      availableModels,
    }, { headers });
  } catch (error) {
    return probeFailure(error);
  }
}

export async function DELETE(request: Request) {
  if (!getApiUser(request)) return workspaceFailure();
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const clearCookies = typeof clearModelProfileCookies === "function"
    ? clearModelProfileCookies(request)
    : [clearModelKeyCookie(request)];
  for (const cookie of clearCookies) headers.append("Set-Cookie", cookie);
  return Response.json({ configured: false, source: null, provider: null, browserStored: false }, { headers });
}
