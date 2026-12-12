import { getApiUser } from "../../../db/repository";
import {
  bailianCredential, usesBailian, BAILIAN_FLASH,
  clearModelKeyCookie,
  DeepSeekProbeError,
  MODEL_NAME,
  modelKeyCookie,
  normalizedDeepSeekProbeError,
  resolveDeepSeekCredential,
  validDeepSeekApiKey,
  verifyDeepSeekCredential,
} from "../../../lib/model-credentials";

// A short, isolate-local positive cache prevents a freshly verified browser
// connection from being billed again on every view reload. No raw credentials,
// user IDs, response bodies or cross-request promises are retained.
const verifiedAt=new Map<string,number>();
async function probeId(key:string,userId:string) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([userId,key])));
  return Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,"0")).join("");
}
function remember(id:string) {
  for(const [key,stamp] of verifiedAt) if(Date.now()-stamp>=120_000) verifiedAt.delete(key);
  if(verifiedAt.size>=128) verifiedAt.delete(verifiedAt.keys().next().value!);
  verifiedAt.set(id,Date.now());
}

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
  const credential = resolveDeepSeekCredential(request);
  const params=new URL(request.url).searchParams;
  if (params.get("verify") === "1" && credential.apiKey) {
    const id=await probeId(credential.apiKey,user.userId);
    const recent=verifiedAt.get(id);
    try {
      if (params.get("reuse")!=="1" || !recent || Date.now()-recent>=120_000) {
        verifiedAt.delete(id);
        await verifyDeepSeekCredential(credential.apiKey,params.get("reuse")==="1");
        remember(id);
      }
    } catch (error) {
      verifiedAt.delete(id);
      return probeFailure(error);
    }
  }
  return Response.json({
    configured: Boolean(credential.apiKey),
    source: credential.source,
    provider: credential.apiKey ? (usesBailian(credential.apiKey)?"bailian-cn":"deepseek") : null,
    model: credential.apiKey ? credential.model : MODEL_NAME,
    browserStored: credential.source === "browser",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user=getApiUser(request);
  if (!user) return workspaceFailure();
  const body = await request.json().catch(() => null) as { apiKey?: string; provider?:string } | null;
  const raw = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
  const provider = body?.provider ?? "deepseek";
  if(!["deepseek","bailian-cn"].includes(provider)||(!raw.startsWith("sk-"))||(raw.startsWith("sk-ws-")&&provider!=="bailian-cn"))
    return Response.json({error:"deepseek_credential_invalid"},{status:400,headers:{"Cache-Control":"private, no-store"}});
  const apiKey=provider==="bailian-cn"?bailianCredential(raw):raw;
  if (!validDeepSeekApiKey(apiKey)) {
    return Response.json({ error: "deepseek_credential_invalid" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
  try {
    const availableModels = await verifyDeepSeekCredential(apiKey);
    remember(await probeId(apiKey,user.userId));
    return Response.json({
      configured: true,
      source: "browser",
      provider,
      model:provider==="bailian-cn"?BAILIAN_FLASH:MODEL_NAME,
      browserStored: true,
      availableModels,
    }, {
      headers: {
        "Set-Cookie": modelKeyCookie(apiKey, request),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    verifiedAt.delete(await probeId(apiKey,user.userId));
    return probeFailure(error);
  }
}

export async function DELETE(request: Request) {
  const user=getApiUser(request);
  if (!user) return workspaceFailure();
  const credential=resolveDeepSeekCredential(request);
  if(credential.source==="browser")verifiedAt.delete(await probeId(credential.apiKey,user.userId));
  return Response.json({ configured: false, source: null, browserStored: false }, {
    headers: { "Set-Cookie": clearModelKeyCookie(request), "Cache-Control": "private, no-store" },
  });
}
