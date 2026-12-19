"use client";
import { WorkspaceDocumentLink } from "./components/workspace-document-link";
import { useEffect, useRef, useState } from "react";
import { reloadForMissingChunk, reloadWorkspacePage } from "../lib/client-chunk-recovery";

export default function ErrorPage({ error }: { error: Error }) {
  const slot = useRef<HTMLDivElement>(null);
  const [retained, setRetained] = useState(false);
  useEffect(() => {
    // The route can fail after the server-rendered fields became editable.
    // Keep those same unbound controls instead of reloading over the draft.
    if (slot.current && window.__piFirstVisit?.retainDraft?.(slot.current, () => setRetained(false))) {
      setRetained(true);
      return;
    }
    reloadForMissingChunk(error);
  }, [error]);
  return <>
    <main className="pi-workspace-welcome" hidden={!retained}>
      <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
      <section className="pi-welcome-layout">
        <div className="pi-welcome-heading" role="status">
          <h1>工作区未能载入</h1>
          <p>文字还在本页，尚未提交。</p>
        </div>
        <div ref={slot}/>
      </section>
    </main>
    {!retained && <main className="pi-system-page"><span>Pi Research</span><h2>这个页面暂时未能打开</h2><p>可以重试加载，或返回工作区继续查看其他内容。</p><div><button type="button" onClick={reloadWorkspacePage}>重新加载</button><WorkspaceDocumentLink>返回研究工作区 →</WorkspaceDocumentLink></div></main>}
  </>;
}
