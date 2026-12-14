const failedPreloads = new Set<string>();

/** Track the local split bundles only. Never retry a user or document URL. */
export function watchChunkPreloads() {
  const remember = (event: Event) => {
    const link = event.target;
    if (!(link instanceof HTMLLinkElement) || link.rel !== "modulepreload" || failedPreloads.size >= 8) return;
    const path = link.getAttribute("href");
    if (path && /^\/_next\/static\/chunks\/[\w.~-]+\.js$/.test(path)) failedPreloads.add(path);
  };
  window.addEventListener("error", remember, true);
  return () => {
    window.removeEventListener("error", remember, true);
    failedPreloads.clear();
  };
}

// Only the initial workspace import can request an automatic reload. Loading
// a panel must never discard edits or restart the page a user just left.
export async function loadEntryChunk<T>(load: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") return load();
  const href = window.location.href;
  let leaving = false;
  const leave = (event: Event) => { if (!event.defaultPrevented) leaving = true; };
  window.addEventListener("beforeunload", leave);
  window.addEventListener("pagehide", leave);
  try {
    return await load();
  } catch (error) {
    if (!leaving && window.location.href === href) reloadForMissingChunk(error);
    throw error;
  } finally {
    window.removeEventListener("beforeunload", leave);
    window.removeEventListener("pagehide", leave);
  }
}

/** A suspended tab can ask for a hashed asset removed by a later deployment. */
export function reloadForMissingChunk(error: unknown, options?: {initialRoute: boolean}) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (!/ChunkLoadError|failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(message)) return;
  try {
    const key = `pi:chunk-recovery:${window.location.pathname}:${message.slice(0, 220)}`;
    if (sessionStorage.getItem(key)) return;
    if (options?.initialRoute) {
      // Share the pre-hydration guard. A second failure can involve a
      // different chunk and be handled by the other recovery mechanism.
      if (document.hidden || !navigator.onLine) return;
      const stamp = "pi:bootstrap-reload-at";
      const now = Date.now();
      const last = Number(sessionStorage.getItem(stamp) || 0);
      if (!Number.isFinite(last) || now - last < 120000) return;
      sessionStorage.setItem(stamp, String(now));
      if (sessionStorage.getItem(stamp) !== String(now)) return;
    }
    sessionStorage.setItem(key, '1');
  } catch {
    // Without a per-tab guard, keep recovery under the user's control.
    return;
  }
  if (/importing a module script failed/i.test(message)) reloadWorkspacePage();
  else window.location.reload();
}

let refreshing = false;

export function reloadWorkspacePage() {
  if (refreshing) return;
  if (!failedPreloads.size) {
    window.location.reload();
    return;
  }
  // WebKit can reuse a failed modulepreload even across reloads. Revalidate
  // just those static paths, including when the user retries after going online.
  const href = window.location.href;
  const refresh = async (path: string) => fetch(path, {
    method: "HEAD", cache: "reload", mode: "same-origin", redirect: "error", signal: AbortSignal.timeout(1200),
  });
  refreshing = true;
  void Promise.allSettled([...failedPreloads].map(refresh)).then(() => {
    refreshing = false;
    if (window.location.href === href) window.location.reload();
  });
}
