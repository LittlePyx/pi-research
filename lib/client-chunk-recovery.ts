declare global {
  interface Window {
    /** Installed by the static workspace bootstrap before hydration. */
    __piLeaving?: () => boolean;
  }
}

const failedPreloads = new Set<string>();

function rememberFailure(event: Event, paths: Set<string>) {
  const link = event.target;
  if (!(link instanceof HTMLLinkElement) || link.rel !== "modulepreload" || paths.size >= 8) return;
  const path = link.getAttribute("href");
  if (path && /^\/_next\/static\/chunks\/[\w.~-]+\.js$/.test(path)) paths.add(path);
}

/** Track the local split bundles only. Never retry a user or document URL. */
export function watchChunkPreloads() {
  const remember = (event: Event) => rememberFailure(event, failedPreloads);
  window.addEventListener("error", remember, {capture:true});
  return () => {
    window.removeEventListener("error", remember, {capture:true});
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
export function reloadForMissingChunk(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (!/ChunkLoadError|failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload css/i.test(message)) return;
  try {
    const key = `pi:chunk-recovery:${window.location.pathname}:${message.slice(0, 220)}`;
    if (sessionStorage.getItem(key)) return;
    // The HTML, route and first workspace import can fail in sequence.
    // They share one automatic retry per tab, even for different files.
    if (window.__piLeaving?.() || window.document.hidden || !window.navigator.onLine) return;
    const stamp = "pi:bootstrap-reload-at";
    const now = Date.now();
    const last = Number(sessionStorage.getItem(stamp) || 0);
    if (!Number.isFinite(last) || now - last < 120000) return;
    sessionStorage.setItem(key, '1');
    if (sessionStorage.getItem(key) !== '1') return;
    sessionStorage.setItem(stamp, String(now));
    if (sessionStorage.getItem(stamp) !== String(now)) return;
  } catch {
    // Without a per-tab guard, keep recovery under the user's control.
    return;
  }
  if (/importing a module script failed/i.test(message)) recoverWorkspacePage(true);
  else window.location.reload();
}

let refreshing = false;

export function reloadWorkspacePage() {
  recoverWorkspacePage(false);
}

function recoverWorkspacePage(automatic: boolean) {
  if (refreshing) return;
  const href = window.location.href;
  const active = () => window.location.href === href && !window.__piLeaving?.() &&
    (!automatic || (!window.document.hidden && window.navigator.onLine));
  const paths = new Set(failedPreloads);
  const refresh = async (path: string) => fetch(path, {
    method: "HEAD", cache: "reload", mode: "same-origin", redirect: "error",
    referrerPolicy: "no-referrer", signal: AbortSignal.timeout(1200),
  });
  const reload = async () => {
    try {
      if (!active()) return;
      if (paths.size) await Promise.allSettled([...paths].map(refresh));
      if (active()) window.location.reload();
    } finally {
      refreshing = false;
    }
  };
  refreshing = true;
  if (!automatic) {
    void reload();
    return;
  }
  // WebKit can reject the import before dispatching the individual preload
  // errors. Those failed modules can survive a reload. Keep listening briefly
  // even if the error boundary unmounts the workspace in the meantime.
  const collect = (event: Event) => rememberFailure(event, paths);
  window.addEventListener("error", collect, {capture:true});
  setTimeout(() => {
    window.removeEventListener("error", collect, {capture:true});
    void reload();
  }, 90);
}
