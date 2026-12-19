"use client";

import {Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore} from "react";
import {WorkspaceDraftChanged} from "../../lib/saved-read";
import {watchWorkspaceReads} from "../../lib/workspace-request";
import {loadEntryChunk, watchChunkPreloads} from "../../lib/client-chunk-recovery";
import {readWorkspaceStartup, type WorkspaceSpace, type WorkspaceStartup} from "../../lib/workspace-startup";
import {readWorkspaceLocation, workspaceHash} from "../../lib/workspace-navigation";
import {loadResearchEntry} from "./load-research-entry";
import {loadPaperArtwork} from "./use-paper-artwork";
import {rememberFailedOpening, recoveredInvitation} from "../../lib/first-space-recovery";
import {leaveIfSignedOut} from "./workspace-exit-boundary";
import {WorkspaceLoading} from "./workspace-loading";
import {WorkspacePanelBoundary} from "./workspace-panel-boundary";
import {WorkspaceWelcome} from "./workspace-welcome";

// A second dynamic import can see a pending stylesheet as already loaded.
// Share the original promise, including its CSS load or failure. Only a
// confirmed workspace may request recovery through loadEntryChunk below.
let workspaceModule: Promise<typeof import("../research-app")> | undefined;
const loadWorkspace = () => workspaceModule ??= import("../research-app");
function warmWorkspace() {
  void loadWorkspace().catch(() => { /* Only a mounted workspace can request recovery. */ });
}

// Start public downloads only after the user submits a valid creation.
// A failed creation must leave the form editable, even if a download fails.
function warmDuringCreation() {
  try {
    const network = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    if (document.hidden || !navigator.onLine || network?.saveData || /^(slow-)?2g$/.test(network?.effectiveType || "")) return;
    warmWorkspace();
  } catch { /* The confirmed workspace can still load normally. */ }
}

const user = {userId: "anonymous-browser", displayName: "Researcher", email: "", fullName: null};
type Language = "zh" | "en";

// The page can receive pointerdown before React has loaded. Keep just
// the screen holding the native link until release, not any network work.
type PreviewPress = "welcome" | "opening";
declare global {
  interface Window { __piPreviewPress?: PreviewPress }
}
function onPreviewPress(notify: () => void) {
  window.addEventListener("pi:preview-press", notify);
  return () => window.removeEventListener("pi:preview-press", notify);
}
const previewPress = () => window.__piPreviewPress;
const noPress = () => undefined;
const usePreviewPress = () => useSyncExternalStore(onPreviewPress, previewPress, noPress);

// An already warmed module can still suspend on the first call to React.lazy.
// Subscribe once, only after access is confirmed. The same promise also covers
// the stylesheet, and failures still go through the initial panel boundary.
function OpenWorkspace({startup, locale}: {startup: WorkspaceStartup; locale: Language}) {
  const [entry, setEntry] = useState<{App: typeof import("../research-app").default} | {error: unknown}>();
  useEffect(() => {
    let current = true;
    void loadEntryChunk(loadWorkspace).then(
      module => { if (current) setEntry({App: module.default}); },
      error => { if (current) setEntry({error}); },
    );
    return () => { current = false; };
  }, []);
  const pressed = usePreviewPress();
  if (!entry || pressed === "opening") return <WorkspaceLoading locale={locale} opening/>;
  if ("error" in entry) throw entry.error;
  return <entry.App user={user} startup={startup} initialLocale={locale}/>;
}

// This hint can only fetch public code. Never use it to pick a workspace,
// authorize a read or decide which UI to mount. Avoid speculative transfers on
// shared computers after sign-out, account recovery and data-saving networks.
function returningBrowser() {
  try {
    const network = (navigator as Navigator & {connection?: {saveData?: boolean}}).connection;
    if (network?.saveData || document.hidden || location.search) return false;
    const cookies = document.cookie.split(";").map(c => c.trim());
    if (cookies.includes("pi_workspace_signed_out=1")) return false;
    const view = cookies.find(c => c.startsWith("pi_workspace_view="));
    if (view && localStorage.getItem("pi-workspace-exit") !== view) return false;
    return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(localStorage.getItem("pi-active-space") || "") &&
      /^[a-zA-Z0-9-]{20,64}$/.test(localStorage.getItem("pi-anonymous-workspace") || "");
  } catch { return false; }
}

// Today's public files normally wait for the workspace. Overlap this
// second trip only on a slow plain return with spare transfer capacity.
// Cached or tiny responses can't tell us how fast a download would be.
function shouldWarmToday() {
  try {
    const network = (navigator as Navigator & {connection?: {effectiveType?: string}}).connection;
    if (window !== window.top || location.pathname !== "/" || location.hash || !navigator.onLine ||
        (document as Document & {prerendering?: boolean}).prerendering || performance.now() < 800 ||
        /^(?:slow-)?[23]g$/.test(network?.effectiveType || "") || localStorage.getItem("pi-workspace-exit") ||
        /(?:^|;\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie)) return false;
    const prefix = location.origin + "/_next/static/chunks/";
    return (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).some(file =>
      file.name.startsWith(prefix) && file.name.endsWith(".js") && file.transferSize >= 8192 &&
      file.encodedBodySize >= 8192 && file.responseStart > 0 && file.responseEnd > file.responseStart &&
      file.encodedBodySize * 1000 >= (file.responseEnd - file.responseStart) * 420 * 1024);
  } catch { return false; }
}

// Offer local typing only on a new, unlinked browser's plain home page.
// This is separate from an empty guest returning after an interrupted start.
function newVisit() {
  try {
    return window.location.pathname === "/" && !window.location.hash && !window.location.search && !document.hidden &&
      (!localStorage.getItem("pi-anonymous-workspace") || Boolean(window.__piFirstVisit?.active())) &&
      !localStorage.getItem("pi-active-space") &&
      !/(?:^|;\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
  } catch { return false; }
}

// The regular form can appear before the list arrives even when the
// server-rendered draft was never shown. Bind the fields before typing,
// including browsers where normal startup created the visitor ID itself.
function guestDraftOwner(active?: () => boolean) {
  if (active) return () => active() && !location.hash && !location.search;
  try {
    const id = localStorage.getItem("pi-anonymous-workspace");
    if (!id || !/^[a-zA-Z0-9-]{20,64}$/.test(id)) return;
    return () => {
      try {
        return location.pathname === "/" && !location.hash && !location.search &&
          localStorage.getItem("pi-anonymous-workspace") === id &&
          !localStorage.getItem("pi-workspace-exit") && !localStorage.getItem("pi-active-space") &&
          !/(?:^|;\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
      } catch { return false; }
    };
  } catch { return; }
}

export function WorkspaceEntry() {
  useEffect(watchChunkPreloads, []);
  const [start, setStart] = useState<WorkspaceStartup & {draftOwned?:boolean}>();
  const [draft, setDraft] = useState<NonNullable<WorkspaceStartup["session"]>>();
  const [attempt, setAttempt] = useState(0);
  const draftOwner = useRef<(() => boolean) | undefined>(undefined);
  const localDraft = useRef(false);
  const draftCheck = useRef<string | undefined>(undefined);
  const [ownerLost, setOwnerLost] = useState(false);
  const accessRead = useRef<AbortController | undefined>(undefined);
  const checkOwner = useCallback(() => {
    if (!draftOwner.current || draftOwner.current()) return true;
    // A later storage event may switch back before the network settles.
    // This page's original draft must stay closed for the entire attempt.
    draftOwner.current = () => false;
    accessRead.current?.abort();
    setOwnerLost(true);
    return false;
  }, []);
  const hasSpaces = !draft && Boolean(start?.data.spaces.length);
  useEffect(() => hasSpaces ? watchWorkspaceReads() : undefined, [hasSpaces]);
  const [retrySession, setRetrySession] = useState<() => void>();
  const [retryList, setRetryList] = useState<() => void>();
  const [failure, setFailure] = useState<"local" | "remote">();
  const failed = !!failure;
  const [locale, setLocale] = useState<Language>("zh");
  useEffect(() => {
    if (leaveIfSignedOut()) return;
    // An early local draft may already have been removed by the
    // ownership check. Do not start a second session or load a directory.
    if (document.getElementById("pi-first-changed")?.hidden === false) {
      queueMicrotask(() => setOwnerLost(true));
      return;
    }
    const abort = new AbortController();
    accessRead.current = abort;
    const visit = window.__piFirstVisit;
    // Hydration can finish before the inline runtime observer. Adopt
    // these fields once, with the same strict empty-guest proof.
    const claim = !visit && window.__piClaimFields;
    const id = claim && claim();
    if (claim && !id) { queueMicrotask(() => setOwnerLost(true)); return; }
    const sameVisit = visit?.active;
    const firstDraft = document.getElementById("pi-first-draft");
    if (!draftOwner.current && firstDraft && !firstDraft.hidden) {
      // Hold only a check, never the text. A different browser identity must
      // mount a different set of fields, even if its own space list is empty.
      localDraft.current = !!id || !!visit?.localDraft?.shown();
      draftOwner.current = id ? guestDraftOwner() ?? (() => false) : sameVisit ? guestDraftOwner(sameVisit) : () => false;
    }
    if (!checkOwner()) return;
    const fresh = newVisit() || !!draftOwner.current;
    // A retry in a new tab still has the original browser ID. Capture it
    // before the request, never trust an ID sampled only after it resolves.
    const original = !fresh ? guestDraftOwner() : undefined;
    // An empty guest may have refreshed or opened a replacement tab.
    // Wait for the normal server check. Never infer empty access from the
    // lack of a remembered space or start an extra initialization.
    const returningGuest = original?.() && window === window.top && !document.hidden &&
      !(document as Document & {prerendering?: boolean}).prerendering;
    const readLocale = () => {
      if (emptyGuest && (location.search === "?lang=en" || location.search === "?lang=zh")) {
        setLocale(location.search === "?lang=en" ? "en" : "zh");
        return;
      }
      try { if (localStorage.getItem("pi-locale") === "en") setLocale("en"); }
      catch { /* Storage may be blocked. */ }
    };
    let emptyGuest = false;
    // Hydration may win the race with the inline timer. Use the same
    // fields and deadline while the original session is still pending.
    const offer = visit?.localDraft && !draftOwner.current ? setTimeout(() => {
      if (!abort.signal.aborted && !draftOwner.current && visit.localDraft?.offer()) {
        draftOwner.current = guestDraftOwner(sameVisit);
        localDraft.current = true;
      }
    }, Math.max(0, visit.localDraft.at - performance.now())) : undefined;
    // Returning researchers can download their tools while the space list loads.
    // The welcome form and account recovery do not depend on that download.
    void readWorkspaceStartup(false, abort.signal, warmWorkspace, session => {
      emptyGuest = true;
      draftCheck.current = session.draftCheck;
      if (abort.signal.aborted || window.location.hash || window.location.search) return;
      // The local typing offer can precede the user leaving this tab.
      // Keep an edited or focused field intact. A blank, unused offer
      // must not mount a form in the background while the list is pending.
      if (document.hidden && firstDraft &&
          ![...firstDraft.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input,textarea")]
            .some(field => field.value || document.activeElement === field)) {
        firstDraft.hidden = true;
        return;
      }
      if (fresh || (returningGuest && !document.hidden)) {
        draftOwner.current ??= fresh ? guestDraftOwner(sameVisit) : original;
        if (checkOwner()) {
          readLocale();
          setDraft(session);
        }
      }
    }, retry => {
      if (emptyGuest && draftOwner.current && !abort.signal.aborted) setRetryList(() => retry);
    }, {
      local:localDraft.current, previous:draftCheck.current,
      checked:() => {
        clearTimeout(offer);
        if (!checkOwner()) throw new WorkspaceDraftChanged();
        return localDraft.current;
      },
    }, retry => {
      // Only the first unanswered initialization may be interrupted.
      // A late click after headers arrive is ignored by the read itself.
      if (!abort.signal.aborted) setRetrySession(() => retry);
    }).then(snapshot => {
      clearTimeout(offer);
      if (abort.signal.aborted || !checkOwner()) return;
      if (snapshot.session?.signedOut) { window.location.replace("/signed-out"); return; }
      if (draftOwner.current && !emptyGuest) { setOwnerLost(true); return; }
      readLocale();
      // Another tab may have changed the workspace while the list was in
      // flight. Do not transfer a draft or submit it into that workspace.
      if (emptyGuest && !snapshot.data.spaces.length && !snapshot.data.deletedSpaces?.length) {
        if (original && original() && snapshot.data.modelConfigured === false &&
            Array.isArray(snapshot.data.deletedSpaces) && snapshot.data.deletionAvailable === true) {
          draftOwner.current = original;
        }
        setDraft(undefined);
      }
      // The directory request must go first on congested connections. Only
      // warm public figures for a paper link into a confirmed workspace.
      const target = readWorkspaceLocation(window.location.hash);
      if (!document.hidden && target.view === "paper-detail" && snapshot.data.spaces.some(space => space.id === target.space)) {
        void loadPaperArtwork();
      }
      const invitation = recoveredInvitation(snapshot.data.spaces);
      setStart({...snapshot, ...(invitation ? {invitation} : {}), draftOwned: !!draftOwner.current});
    }).catch(error => {
      clearTimeout(offer);
      if (abort.signal.aborted) return;
      if (error instanceof WorkspaceDraftChanged) setOwnerLost(true);
      else setFailure(localDraft.current ? "local" : "remote");
    });
    // Start the access check first so it never waits for a script slot.
    if (returningBrowser()) {
      warmWorkspace();
      if (shouldWarmToday()) void loadResearchEntry().catch(() => { /* The panel can report failure when mounted. */ });
    }
    return () => { clearTimeout(offer); abort.abort(); };
  }, [attempt, checkOwner]);
  useEffect(() => { document.documentElement.lang = locale === "zh" ? "zh-CN" : "en"; }, [locale]);

  useEffect(() => {
    // A guest check can be installed asynchronously by the session callback.
    if (hasSpaces) return;
    window.addEventListener("storage", checkOwner);
    window.addEventListener("focus", checkOwner);
    window.addEventListener("hashchange", checkOwner);
    document.addEventListener("visibilitychange", checkOwner);
    return () => {
      window.removeEventListener("storage", checkOwner);
      window.removeEventListener("focus", checkOwner);
      window.removeEventListener("hashchange", checkOwner);
      document.removeEventListener("visibilitychange", checkOwner);
    };
  }, [hasSpaces, checkOwner]);

  const pressed = usePreviewPress();
  const hold = pressed === "welcome" && !draft && (hasSpaces || failed || start?.session?.mode === "locked" || Boolean(start && window.location.hash));
  if (ownerLost) return <WorkspaceLoading locale={locale} failed="changed"/>;
  if (!hold && start?.data.spaces.length && !draft) {
    return <WorkspacePanelBoundary locale={locale} initial>
      <Suspense fallback={<WorkspaceLoading locale={locale} opening/>}>
        <OpenWorkspace startup={start} locale={locale}/>
      </Suspense>
    </WorkspacePanelBoundary>;
  }
  const waiting = hold || (!start && !draft);
  const target = waiting ? undefined : readWorkspaceLocation(window.location.hash);
  const returnHash = target?.view === "today" && target.space ? workspaceHash(target) : "";
  const saveGuestLanguage = (next: Language) => {
    try { localStorage.setItem("pi-locale", next); } catch { /* Keep this tab's choice. */ }
    if (location.search === "?lang=en" || location.search === "?lang=zh") {
      const language = next === "en" ? "?lang=en" : "?lang=zh";
      window.history.replaceState(window.history.state, "", "/" + language + location.hash);
    }
  };
  const enter = (space: WorkspaceSpace, invite: boolean) => {
    if (!start || draft || !checkOwner()) return;
    draftOwner.current = undefined;
    try { localStorage.setItem("pi-active-space", space.id); } catch { /* The link still identifies the selected space. */ }
    window.history.replaceState(window.history.state, "", workspaceHash({view: "today", space: space.id}));
    // Observe the same import as the lazy component, even when a download
    // started during creation and has already failed. The server write is done.
    if (invite) void loadWorkspace().catch(() => rememberFailedOpening(space.id));
    setStart({
      ...start,
      data: {...start.data, spaces: [space], deletedSpaces: start.data.deletedSpaces?.filter(old => old.id !== space.id)},
      invitation: invite ? space.id : undefined,
    });
  };
  return <WorkspaceWelcome locale={hold ? "zh" : locale} session={hold ? null : draft ?? start?.session ?? null} returnHash={returnHash}
    waiting={waiting ? failed && !hold ? "failed" : "loading" : undefined} checkOwner={checkOwner}
    accessCheck={draft ? start ? "changed" : failed ? "failed" : "pending" : undefined}
    emptyGuest={!!start?.draftOwned && !draft && !start.data.spaces.length && start.data.modelConfigured === false &&
      start.data.deletedSpaces?.length === 0 && start.data.deletionAvailable === true}
    retrySession={!hold && retrySession ? () => { if (checkOwner()) retrySession(); } : undefined}
    retryList={retryList && (() => { if (checkOwner()) retryList(); })}
    retryLocal={failure === "local"} onOwnerLost={() => setOwnerLost(true)}
    retryAccess={() => { setFailure(undefined); setAttempt(value => value + 1); }}
    onLocale={next => {
      setLocale(next);
      saveGuestLanguage(next);
    }}
    deletedSpaces={draft ? [] : start?.data.deletedSpaces} onRestored={space => enter(space, false)}
    onCreating={warmDuringCreation}
    onCreated={(space, seeded) => enter(space, !seeded)}/>;
}
