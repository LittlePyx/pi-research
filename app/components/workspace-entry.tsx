"use client";

import {lazy, Suspense, useEffect, useState} from "react";
import {watchWorkspaceReads} from "../../lib/workspace-request";
import {loadEntryChunk, watchChunkPreloads} from "../../lib/client-chunk-recovery";
import {readWorkspaceStartup, type WorkspaceSpace, type WorkspaceStartup} from "../../lib/workspace-startup";
import {readWorkspaceLocation, workspaceHash} from "../../lib/workspace-navigation";
import {WorkspaceLoading} from "./workspace-loading";
import {WorkspacePanelBoundary} from "./workspace-panel-boundary";
import {WorkspaceWelcome} from "./workspace-welcome";
import "../workspace-access.css";
import "../space-management.css";

const loadWorkspace = () => import("../research-app");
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

const ResearchApp = lazy(() => loadEntryChunk(loadWorkspace));
const user = {userId: "anonymous-browser", displayName: "Researcher", email: "", fullName: null};
type Language = "zh" | "en";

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

// Offer local typing only on a new, unlinked browser's plain home page.
// Deep links, account restoration and remembered visits must settle first.
function newVisit() {
  try {
    return window.location.pathname === "/" && !window.location.hash && !window.location.search && !document.hidden &&
      (!localStorage.getItem("pi-anonymous-workspace") || Boolean(window.__piFirstVisit?.active())) &&
      !localStorage.getItem("pi-active-space") &&
      !/(?:^|;\s*)pi_workspace_(?:view|signed_out)=/.test(document.cookie);
  } catch { return false; }
}

export function WorkspaceEntry() {
  useEffect(watchChunkPreloads, []);
  const [start, setStart] = useState<WorkspaceStartup>();
  const [draft, setDraft] = useState<NonNullable<WorkspaceStartup["session"]>>();
  const [attempt, setAttempt] = useState(0);
  const hasSpaces = !draft && Boolean(start?.data.spaces.length);
  useEffect(() => hasSpaces ? watchWorkspaceReads() : undefined, [hasSpaces]);
  const [failed, setFailed] = useState(false);
  const [locale, setLocale] = useState<Language>("zh");
  useEffect(() => {
    const abort = new AbortController();
    const fresh = newVisit();
    let emptyGuest = false;
    // Returning researchers can download their tools while the space list loads.
    // The welcome form and account recovery do not depend on that download.
    void readWorkspaceStartup(false, abort.signal, warmWorkspace, session => {
      emptyGuest = true;
      if (fresh && !abort.signal.aborted && !window.location.hash && !window.location.search) setDraft(session);
    }).then(snapshot => {
      if (abort.signal.aborted) return;
      if (snapshot.session?.signedOut) { window.location.replace("/signed-out"); return; }
      try { if (localStorage.getItem("pi-locale") === "en") setLocale("en"); }
      catch { /* Storage may be blocked. */ }
      // Another tab may have changed the workspace while the list was in
      // flight. Do not transfer a draft or submit it into that workspace.
      if (emptyGuest && !snapshot.data.spaces.length && !snapshot.data.deletedSpaces?.length) setDraft(undefined);
      setStart(snapshot);
    }).catch(() => { if (!abort.signal.aborted) setFailed(true); });
    // Start the access check first so it never waits for a script slot.
    if (returningBrowser()) warmWorkspace();
    return () => abort.abort();
  }, [attempt]);
  useEffect(() => { document.documentElement.lang = locale === "zh" ? "zh-CN" : "en"; }, [locale]);

  if (!start && !draft) return <WorkspaceLoading locale={locale} failed={failed}/>;
  if (start?.data.spaces.length && !draft) {
    return <WorkspacePanelBoundary locale={locale} initial>
      <Suspense fallback={<WorkspaceLoading locale={locale} opening/>}>
        <ResearchApp user={user} startup={start} initialLocale={locale}/>
      </Suspense>
    </WorkspacePanelBoundary>;
  }
  const location = readWorkspaceLocation(window.location.hash);
  const returnHash = location.view === "today" && location.space ? workspaceHash(location) : "";
  const enter = (space: WorkspaceSpace, invite: boolean) => {
    if (!start || draft) return;
    try { localStorage.setItem("pi-active-space", space.id); } catch { /* The link still identifies the selected space. */ }
    window.history.replaceState(window.history.state, "", workspaceHash({view: "today", space: space.id}));
    setStart({
      ...start,
      data: {...start.data, spaces: [space], deletedSpaces: start.data.deletedSpaces?.filter(old => old.id !== space.id)},
      invitation: invite ? space.id : undefined,
    });
  };
  return <WorkspaceWelcome locale={locale} session={draft ?? start?.session ?? null} returnHash={returnHash}
    accessCheck={draft ? start ? "changed" : failed ? "failed" : "pending" : undefined}
    retryAccess={() => { setFailed(false); setAttempt(value => value + 1); }}
    onLocale={next => {
      setLocale(next);
      try { localStorage.setItem("pi-locale", next); } catch { /* Keep this tab's choice. */ }
    }}
    deletedSpaces={draft ? [] : start?.data.deletedSpaces} onRestored={space => enter(space, false)}
    onCreating={warmDuringCreation}
    onCreated={(space, seeded) => enter(space, !seeded)}/>;
}
