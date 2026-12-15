import {readWorkspaceLocation} from "./workspace-navigation.ts";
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

// The address changes before React cleans up the previous workspace's effects.
export function workspaceLinkChanged(spaceId: string) {
  const hash = typeof window !== "undefined" && window.location.hash;
  const target = hash && readWorkspaceLocation(hash).space;
  return Boolean(target && target !== spaceId);
}

/** Browser-only transport boundary. Demo requests never fall through to the network. */
export async function workspaceFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window !== "undefined" && window.location.pathname.replace(/\/$/, "") === "/demo") {
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const { demoResponse } = await import("./demo-workspace.mjs");
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    return demoResponse(input, init, new URLSearchParams(window.location.search).get("preview") === "field");
  }
  // A focus or visibility event can start an older component's read
  // before the new hash is handled. Check the original GET before a
  // private continuation is moved into a read-only request body.
  const reading = (init?.method || "GET").toUpperCase() === "GET";
  const inPage = reading && typeof input === "string" &&
    /^\/api\/(?:task-brief|library-thumbnail|workspace-continuation|paper-(?:reading|review-refresh|figure)|research-(?:map|entry|workbook))(?:\?|$)/.test(input);
  if (currentReads && inPage) {
    const space = new URLSearchParams(input.slice(input.indexOf("?") + 1)).get("spaceId");
    if (space && workspaceLinkChanged(space)) throw new DOMException("Aborted", "AbortError");
  }
  const [url, options] = workspaceLookup(input, init);
  // A selection lookup sends the research question in the body. Saves
  // use the plain workbook URL and keep their own lifetime.
  if (currentReads && typeof url === "string" && (inPage ||
    reading && /^\/api\/monitor(?:\?|$)/.test(url) ||
    init?.method?.toUpperCase() === "POST" && url === "/api/research-workbook?lookup=1"
  )) {
    const page = currentReads.controller.signal;
    page.throwIfAborted();
    const signal = options?.signal ? AbortSignal.any([options.signal, page]) : page;
    return globalThis.fetch(url, { ...options, signal });
  }
  return globalThis.fetch(url, options);
}
