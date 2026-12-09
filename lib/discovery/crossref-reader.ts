// Each horizon shares the Crossref polite list pool across journal pages and ordinary searches.
export function createCrossrefReader<T>(request = fetch) {
  const pending: Array<() => void> = [];
  let active = 0;
  let nextStart = 0;
  let starts = Promise.resolve();
  const metrics = { directoryRequests: 0, directory429s: 0, searchRequests: 0, search429s: 0 };
  async function read(endpoint: URL, branch: "directory" | "search", deadline: number) {
    for (let attempt = 0; attempt < 2; attempt++) {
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
          nextStart = Date.now() + 334;
        });
        starts = slot.catch(() => {});
        await slot;
        metrics[branch === "directory" ? "directoryRequests" : "searchRequests"]++;
        const response = await request(endpoint, {
          headers: { Accept: "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
          signal: AbortSignal.timeout(Math.max(1, Math.min(branch === "directory" ? 8000 : 20000, deadline - Date.now()))),
        });
        if (response.status === 429) {
          metrics[branch === "directory" ? "directory429s" : "search429s"]++;
          const header = response.headers.get("Retry-After")?.trim();
          const retryAt = header && /^\d+(?:\.\d+)?$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header || "");
          nextStart = Math.max(nextStart, Number.isFinite(retryAt) ? retryAt : Date.now() + 1000);
          await response.body?.cancel();
          if (attempt === 0 && nextStart < deadline) continue;
        }
        if (!response.ok) throw new Error(`Crossref returned ${response.status}`);
        return (await response.json() as {message:T}).message;
      } finally {
        const next = pending.shift();
        if (next) next();
        else active--;
      }
    }
    throw new Error("Crossref returned 429");
  }
  return { read, metrics };
}