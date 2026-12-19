import { getApiUser } from "../../../db/repository";
import {
  bailianCredential, usesBailian, BAILIAN_FLASH,
  clearModelProfileCookies, modelByokKeyCookie, modelProfileCookie,
  resolveModelProfile, defaultModelForProvider, normalizeSupportedProvider, validProviderApiKey,
  sanitizeProviderBaseUrl, verifyProviderEndpoint, type BrowserModelProfile, type ProviderCredential,
  DeepSeekProbeError,
  MODEL_NAME,
  modelKeyCookie,
  normalizedDeepSeekProbeError,
  verifyDeepSeekCredential,
} from "../../../lib/model-credentials";

function probeFailure(error: unknown) {
  const code = normalizedDeepSeekProbeError(error);
  const phase = error instanceof DeepSeekProbeError ? error.phase : undefined;
  const upstreamStatus = error instanceof DeepSeekProbeError ? error.upstreamStatus : undefined;
  console.warn("model_connection_probe_failed", { code, phase, upstreamStatus });
  // Reserve 401 and 403 for workspace access. A rejected model credential
  // can be corrected in this dialog and does not signal a gateway outage.
  const status = code === "deepseek_timeout" ? 504
    : code === "deepseek_rate_limited" ? 429
    : code === "deepseek_insufficient_balance" ? 402
    : code === "deepseek_credential_invalid" || code === "deepseek_access_denied" ? 422
    : 502;
  return Response.json({ error: code, phase }, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function workspaceFailure() {
  return Response.json({ error: "workspace_session_required" }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const user=getApiUser(request);
  if (!user) return workspaceFailure();
  const credential = resolveModelProfile(request);
  const params=new URL(request.url).searchParams;
  // A legacy client sends verify + reuse on page load and after key removal.
  // Those requests must remain local, even on a cold worker.
  const verify=params.get("verify")==="1" && !params.has("reuse");
  if (verify && credential.source) {
    try {
      await verifyProfile(credential);
    } catch (error) {
      return probeFailure(error);
    }
  }
  return Response.json({
    configured: Boolean(credential.source),
    verified: verify && Boolean(credential.source),
    source: credential.source,
    provider: credential.source ? (usesBailian(credential.apiKey)?"bailian-cn":credential.provider) : null,
    model: credential.source ? credential.model : MODEL_NAME,
    verifierModel: credential.verifierModel ?? null,
    independentVerification: credential.independentVerification,
    browserStored: credential.source === "browser",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

async function verifyProfile(profile:ProviderCredential) {
  if (usesBailian(profile.apiKey)) return verifyDeepSeekCredential(profile.apiKey);
  const models=await verifyProviderEndpoint(profile);
  if (profile.verifierModel && profile.verifierModel!==profile.model && (!profile.verifierProvider || profile.verifierProvider===profile.provider))
    await verifyProviderEndpoint({...profile,model:profile.verifierModel});
  return models;
}

function settingsHeaders(request:Request,updates:string[]=[]) {
  const headers=new Headers({"Cache-Control":"private, no-store"});
  for (const cookie of [...updates,...clearModelProfileCookies(request)]) {
    if(!updates.includes(cookie) && updates.some(value=>value.startsWith(cookie.split("=")[0]+"=")))continue;
    headers.append("Set-Cookie",cookie);
  }
  return headers;
}

export async function POST(request: Request) {
  if (!getApiUser(request)) return workspaceFailure();
  const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
  const raw=typeof body?.apiKey==="string"?body.apiKey.trim():"";
  const issuer=body?.provider??"deepseek";
  const bailian=issuer==="bailian-cn";
  const provider=normalizeSupportedProvider(issuer);
  const invalid=()=>Response.json({error:"deepseek_credential_invalid"},{status:400,headers:{"Cache-Control":"private, no-store"}});
  if ((!bailian && issuer!==provider) || (provider==="deepseek" && (!raw.startsWith("sk-") || (raw.startsWith("sk-ws-")&&!bailian)))) return invalid();
  if (!validProviderApiKey(provider,raw) || (body?.verifierProvider && body.verifierProvider!==provider)) return invalid();
  const model=bailian?BAILIAN_FLASH:typeof body?.model==="string" && body.model.trim()?body.model.trim().slice(0,120):defaultModelForProvider(provider);
  const verifierModel=!bailian && typeof body?.verifierModel==="string"?body.verifierModel.trim().slice(0,120):"";
  let baseUrl:string|undefined;
  try {baseUrl=sanitizeProviderBaseUrl(provider,body?.baseUrl)} catch{return invalid()}
  if (provider==="openai_compatible" && !baseUrl) return invalid();
  const profile:BrowserModelProfile={provider,model,...(baseUrl?{baseUrl}:{}),...(verifierModel?{verifierModel}:{})};
  const apiKey=bailian?bailianCredential(raw):raw;
  try {
    const availableModels=await verifyProfile({...profile,apiKey});
    const updates=[provider==="deepseek"?modelKeyCookie(apiKey,request):modelByokKeyCookie(apiKey,request)];
    if (!bailian && (provider!=="deepseek" || model!==MODEL_NAME || verifierModel)) updates.push(modelProfileCookie(profile,request));
    return Response.json({configured:true,verified:true,source:"browser",provider:issuer,model,baseUrl:baseUrl??null,browserStored:true,
      verifierModel:verifierModel||null,independentVerification:Boolean(verifierModel && verifierModel!==model),availableModels},
      {headers:settingsHeaders(request,updates)});
  } catch (error) {return probeFailure(error)}
}

export async function DELETE(request: Request) {
  if (!getApiUser(request)) return workspaceFailure();
  return Response.json({configured:false,source:null,browserStored:false},{headers:settingsHeaders(request)});
}
