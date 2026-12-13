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
const ResearchApp = lazy(() => loadEntryChunk(loadWorkspace));
const user = {userId: "anonymous-browser", displayName: "Researcher", email: "", fullName: null};
type Language = "zh" | "en";

export function WorkspaceEntry() {
  useEffect(watchChunkPreloads, []);
  const [start, setStart] = useState<WorkspaceStartup>();
  const hasSpaces = Boolean(start?.data.spaces.length);
  useEffect(() => hasSpaces ? watchWorkspaceReads() : undefined, [hasSpaces]);
  const [failed, setFailed] = useState(false);
  const [locale, setLocale] = useState<Language>("zh");
  useEffect(() => {
    const abort = new AbortController();
    const warm = () => { void loadWorkspace().catch(() => { /* Only a mounted workspace can request recovery. */ }); };
    // Returning researchers can download their tools while the space list loads.
    // The welcome form and account recovery do not depend on that download.
    void readWorkspaceStartup(false, abort.signal, warm).then(snapshot => {
      if (abort.signal.aborted) return;
      if (snapshot.session?.signedOut) { window.location.replace("/signed-out"); return; }
      try { if (localStorage.getItem("pi-locale") === "en") setLocale("en"); }
      catch { /* Storage may be blocked. */ }
      setStart(snapshot);
    }).catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, []);
  useEffect(() => { document.documentElement.lang = locale === "zh" ? "zh-CN" : "en"; }, [locale]);

  if (!start) return <WorkspaceLoading locale={locale} failed={failed}/>;
  if (start.data.spaces.length) {
    return <WorkspacePanelBoundary locale={locale} initial>
      <Suspense fallback={<WorkspaceLoading locale={locale} opening/>}>
        <ResearchApp user={user} startup={start} initialLocale={locale}/>
      </Suspense>
    </WorkspacePanelBoundary>;
  }
  const location = readWorkspaceLocation(window.location.hash);
  const returnHash = location.view === "today" && location.space ? workspaceHash(location) : "";
  const enter = (space: WorkspaceSpace, invite: boolean) => {
    try { localStorage.setItem("pi-active-space", space.id); } catch { /* The link still identifies the selected space. */ }
    window.history.replaceState(window.history.state, "", workspaceHash({view: "today", space: space.id}));
    setStart({
      ...start,
      data: {...start.data, spaces: [space], deletedSpaces: start.data.deletedSpaces?.filter(old => old.id !== space.id)},
      invitation: invite ? space.id : undefined,
    });
  };
  return <WorkspaceWelcome locale={locale} session={start.session} returnHash={returnHash}
    onLocale={next => {
      setLocale(next);
      try { localStorage.setItem("pi-locale", next); } catch { /* Keep this tab's choice. */ }
    }}
    deletedSpaces={start.data.deletedSpaces} onRestored={space => enter(space, false)}
    onCreated={(space, seeded) => enter(space, !seeded)}/>;
}
