import {workspaceLookup} from "./workspace-lookup.ts";

let currentReads: { controller: AbortController } | undefined;

/** During a reload the old React tree can still try to start requests.
 * One signal per active workspace covers pending and late reads together.
 * Hidden tabs and writes keep their own lifetime. */
export function watchWorkspaceReads() {
  const pane = { controller: new AbortController() };
  currentReads = pane;
  let reset: ReturnType<typeof setTimeout> | undefined;
  const resume = () => {
    clearTimeout(reset);
    if (pane.controller.signal.aborted) pane.controller = new AbortController();
  };
  const leaving = (event: BeforeUnloadEvent) => {
    if (event.defaultPrevented) return;
    pane.controller.abort();
    // Another handler or a browser prompt may cancel navigation.
    clearTimeout(reset);
    reset = setTimeout(resume, 1200);
  };
  const hide = () => { clearTimeout(reset); pane.controller.abort(); };
  window.addEventListener("beforeunload", leaving);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", resume);
  return () => {
    clearTimeout(reset);
    if (currentReads === pane) currentReads = undefined;
    window.removeEventListener("beforeunload", leaving);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", resume);
  };
}

/** Browser-only transport boundary. Demo requests never fall through to the network. */
export async function workspaceFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window !== "undefined" && window.location.pathname.replace(/\/$/, "") === "/demo") {
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const { demoResponse } = await import("./demo-workspace.mjs");
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    return demoResponse(input, init, new URLSearchParams(window.location.search).get("preview") === "field");
  }
  const [url, options] = workspaceLookup(input, init);
  if (currentReads && typeof url === "string" && (options?.method || "GET").toUpperCase() === "GET" &&
      /^\/api\/(?:monitor|task-brief|paper-(?:reading|review-refresh|figure))(?:\?|$)/.test(url)) {
    const page = currentReads.controller.signal;
    page.throwIfAborted();
    const signal = options?.signal ? AbortSignal.any([options.signal, page]) : page;
    return globalThis.fetch(url, { ...options, signal });
  }
  return globalThis.fetch(url, options);
}
