import {retryAfterMilliseconds} from "../external-source-throttle.ts";
import {crossrefCooldown, reserveCrossrefSearch} from "./crossref-capacity.ts";

// Reuse pages only within one search. The provider limit spans horizons and workers.
export function createCrossrefReader<T>(request = fetch, database?: D1Database) {
  const pending: Array<() => void> = [];
  let active = 0;
  let nextStart = 0;
  let cooldownStatus = 0;
  let spacing = 500;
  let successes = 0;
  let starts = Promise.resolve();
  const metrics = { directoryRequests: 0, directory429s: 0, searchRequests: 0, search429s: 0 };
  const trace: Record<string, number> = {};
  const responses = new Map<string, Promise<T>>();
  function count(name: string) { trace[name] = (trace[name] || 0) + 1; }
  function read(endpoint: URL, branch: "directory" | "search", deadline: number, label = branch as string, attempts = 2) {
    const canonical = new URL(endpoint.href);
    canonical.searchParams.sort();
    const key = canonical.href;
    const shared = responses.get(key);
    if (shared) { count("reused:" + label); return shared; }
    count("logical:" + label);
    const result = (async () => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
      const fingerprint = Array.from(new Uint8Array(digest).subarray(0, 8), byte => byte.toString(16).padStart(2, "0")).join("");
      count("endpoint:" + label + ":" + fingerprint);
      return fetchPage(endpoint, branch, deadline, label, attempts);
    })();
    responses.set(key, result);
    return result;
  }
  async function fetchPage(endpoint: URL, branch: "directory" | "search", deadline: number, label: string, attempts: number) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (active >= 3) await new Promise<void>(resolve => pending.push(resolve));
      else active++;
      let release:Awaited<ReturnType<typeof reserveCrossrefSearch>>|undefined;
      let status=0, retryAt=0;
      try {
        // Release the start gate as soon as an HTTP call starts, not when its body finishes.
        const slot = starts.then(async () => {
          while (true) {
            const now = Date.now();
            if (Math.max(now, nextStart) >= deadline) {
              if (cooldownStatus && nextStart>now) throw crossrefCooldown(cooldownStatus);
              throw new Error("Crossref request deadline reached while waiting for a request slot");
            }
            if (nextStart <= now) break;
            await new Promise(resolve => setTimeout(resolve, nextStart - now));
          }
          if (database) release=await reserveCrossrefSearch(database,deadline,spacing);
          // A response might have announced a cooldown during the D1 write.
          if (cooldownStatus && nextStart>Date.now()) throw crossrefCooldown(cooldownStatus);
          cooldownStatus = 0;
          nextStart = Date.now() + spacing;
        });
        starts = slot.catch(() => {});
        await slot;
        if (Date.now()>=deadline) throw new Error("Crossref search timed out waiting for a request slot");
        metrics[branch === "directory" ? "directoryRequests" : "searchRequests"]++;
        count("http:" + label);
        if (attempt) count("retry:" + label);
        const dispatched = Date.now();
        const response = await request(endpoint, {
          headers: { Accept: "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
          signal: AbortSignal.timeout(Math.max(1, Math.min(label.startsWith("online:combined:") ? 12000 : branch === "directory" ? 8000 : 20000, deadline - Date.now()))),
        });
        status=response.status;
        trace["headersMs:" + label] = (trace["headersMs:" + label] || 0) + Date.now() - dispatched;
        if (response.status === 429 || response.status === 503 && response.headers.has("Retry-After")) {
          if (response.status===429) metrics[branch === "directory" ? "directory429s" : "search429s"]++;
          count(response.status+":" + label);
          successes = 0;
          spacing = Math.min(1000, Math.ceil(spacing * 1.4));
          const now=Date.now();
          retryAt=now+retryAfterMilliseconds(response,attempt,now);
          if (retryAt>=nextStart) {
            cooldownStatus=response.status;
            nextStart=retryAt;
          }
          await response.body?.cancel().catch(()=>{});
          if (attempt + 1 < attempts && nextStart < deadline) continue;
        } else if (!response.ok) {
          await response.body?.cancel().catch(()=>{});
        }
        if (!response.ok) throw new Error(`Crossref returned ${response.status}`);
        const page=(await response.json() as {message:T & {items?:unknown}})?.message;
        if (!Array.isArray(page?.items)) throw new Error("Incomplete Crossref results");
        if (++successes >= 4) { successes = 0; spacing = Math.max(500, spacing - 150); }
        return page;
      } finally {
        try { await release?.(status,retryAt); } finally {
          const next = pending.shift();
          if (next) next();
          else active--;
        }
      }
    }
    throw new Error("Crossref returned 429");
  }
  return { read, metrics, trace };
}
