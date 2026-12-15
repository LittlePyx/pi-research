"use client";

import {lazy, Suspense, type ComponentProps} from "react";
import {WorkspacePanelBoundary} from "./workspace-panel-boundary";

const load = () => import("./task-brief-evidence");
const Evidence = lazy(async () => ({default: (await load()).TaskBriefEvidence}));

// A published briefing can prepare its controls while the researcher reads.
// Do not fetch paper data or burden an empty space, a hidden tab or a metered link.
export function prepareBriefEvidence() {
  const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
  if (!document.hidden && navigator.onLine && !connection?.saveData && !/^(slow-)?2g$/.test(connection?.effectiveType || "")) {
    void load().catch(() => { /* Handle a load error only if this section opens. */ });
  }
}

export function TaskBriefEvidence(props: ComponentProps<typeof Evidence>) {
  const fallback = <p role="status">{props.locale === "zh" ? "正在载入摘要依据…" : "Loading abstract evidence…"}</p>;
  return <WorkspacePanelBoundary locale={props.locale}>
    <Suspense fallback={fallback}><Evidence {...props}/></Suspense>
  </WorkspacePanelBoundary>;
}
