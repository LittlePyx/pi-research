import { workspaceFetch } from "./workspace-request";

/** A negative reply from the settings endpoint, distinct from a lost response. */
export class ModelSettingsRejection extends Error {}

export type ModelIssuer = import("./model-router").ModelProvider | "bailian-cn";

type ModelSettings = { configured?: boolean; verified?: boolean; source?: "browser" | "server" | null; provider?: ModelIssuer|null; verifierModel?:string|null; independentVerification?:boolean; model?: string | null; error?: string };

/** Bound both response headers and body, so a stalled request cannot lock the dialog. */
export async function modelSettingsRequest(url: string, init?: RequestInit) {
  const controller = new AbortController();
  const signal=init?.signal ? AbortSignal.any([controller.signal,init.signal]) : controller.signal;
  const verifying=init?.method==="POST" || /[?&]verify=1\b/.test(url);
  const timeout=verifying ? 50_000 : 10_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new Error("deepseek_timeout")); controller.abort(); }, timeout);
  });
  try {
    return await Promise.race([(async () => {
      const response = await workspaceFetch(url, { ...init, cache: "no-store", signal });
      if (response.status === 401 || response.status === 403) throw new Error("workspace_session_required");
      const fallback = response.status === 504 ? "deepseek_timeout" : response.status === 429 ? "deepseek_rate_limited" : "deepseek_unavailable";
      const data = await response.json().catch(() => { throw new Error(response.ok ? "deepseek_invalid_response" : fallback); }) as ModelSettings | null;
      if (!data || typeof data !== "object" || response.ok && typeof data.configured !== "boolean") throw new Error("deepseek_invalid_response");
      if (!response.ok) {
        if (typeof data.error === "string" && data.error.startsWith("deepseek_")) throw new ModelSettingsRejection(data.error);
        throw new Error(fallback);
      }
      return { response, data };
    })(), deadline]);
  } finally { clearTimeout(timer); }
}
