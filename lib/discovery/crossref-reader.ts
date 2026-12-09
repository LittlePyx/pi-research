// Each horizon shares the Crossref polite list pool across journal pages and ordinary searches.
export function createCrossrefReader<T>(request = fetch) {
  const pending: Array<() => void> = [];
  let active = 0;
  let nextStart = 0;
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
      try {
        // Release the start gate as soon as an HTTP call starts, not when its body finishes.
        const slot = starts.then(async () => {
          while (true) {
            const now = Date.now();
            if (Math.max(now, nextStart) >= deadline) throw new Error("Crossref request deadline reached during rate limiting");
            if (nextStart <= now) break;
            await new Promise(resolve => setTimeout(resolve, nextStart - now));
          }
          nextStart = Date.now() + spacing;
        });
        starts = slot.catch(() => {});
        await slot;
        metrics[branch === "directory" ? "directoryRequests" : "searchRequests"]++;
        count("http:" + label);
        if (attempt) count("retry:" + label);
        const dispatched = Date.now();
        const response = await request(endpoint, {
          headers: { Accept: "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
          signal: AbortSignal.timeout(Math.max(1, Math.min(label.startsWith("online:combined:") ? 12000 : branch === "directory" ? 8000 : 20000, deadline - Date.now()))),
        });
        trace["headersMs:" + label] = (trace["headersMs:" + label] || 0) + Date.now() - dispatched;
        if (response.status === 429) {
          metrics[branch === "directory" ? "directory429s" : "search429s"]++;
          count("429:" + label);
          successes = 0;
          spacing = Math.min(1000, Math.ceil(spacing * 1.4));
          const header = response.headers.get("Retry-After")?.trim();
          const retryAt = header && /^\d+(?:\.\d+)?$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header || "");
          nextStart = Math.max(nextStart, Number.isFinite(retryAt) ? retryAt : Date.now() + 1000);
          await response.body?.cancel();
          if (attempt + 1 < attempts && nextStart < deadline) continue;
        }
        if (!response.ok) throw new Error(`Crossref returned ${response.status}`);
        if (++successes >= 4) { successes = 0; spacing = Math.max(500, spacing - 150); }
        return (await response.json() as {message:T}).message;
      } finally {
        const next = pending.shift();
        if (next) next();
        else active--;
      }
    }
    throw new Error("Crossref returned 429");
  }
  return { read, metrics, trace };
}