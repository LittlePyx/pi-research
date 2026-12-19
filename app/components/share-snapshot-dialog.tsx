"use client";

import type {ShareSnapshotPayload} from "../../db/share-snapshots";
import {MathText} from "./math-text";
import { useEffect, useRef, useState } from "react";
import { workspaceFetch as fetch } from "../../lib/workspace-request";

export type SnapshotDraft = {
  spaceId: string;
  kind: "daily" | "paper";
  editionId?: string;
  papers: { id: string; title: string }[];
};

export default function ShareSnapshotDialog({ draft, locale, onClose, onCreated }: {
  draft: SnapshotDraft;
  locale: "zh" | "en";
  onClose: () => void;
  onCreated: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const zh = locale === "zh";
  const [showSpaceName,setShowSpaceName]=useState(false),[validDays,setValidDays]=useState(7);
  type Preview = {title:string;payload:ShareSnapshotPayload;fingerprint:string};
  const [result,setResult]=useState<{scope:string;preview?:Preview;failed?:boolean}>();
  const [reload,setReload]=useState(0);
  const body=JSON.stringify({...draft,papers:undefined,paperIds:draft.papers.map(p=>p.id),locale,showSpaceName,validDays,preview:true});
  const scope=body+"#"+reload;
  // Never use the previous fingerprint while a new preview is being requested.
  const preview=result?.scope===scope?result.preview:undefined;
  const previewFailed=result?.scope===scope&&result.failed;
  const retry=()=>{setError("");setReload(n=>n+1)};
  useEffect(()=>{
    const controller=new AbortController();
    void fetch("/api/shares",{method:"POST",headers:{"Content-Type":"application/json"},body,signal:controller.signal})
      .then(async response=>{
        if(!response.ok)throw Error();
        const value=await response.json() as Preview;
        if(!value?.fingerprint||!Array.isArray(value.payload?.papers))throw Error();
        if(!controller.signal.aborted)setResult({scope,preview:value});
      }).catch(()=>{if(!controller.signal.aborted)setResult({scope,failed:true})});
    return ()=>controller.abort();
  },[body,scope]);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => {
      request.current?.abort();
      node?.close();
    };
  }, []);
  useEffect(() => { if (url) input.current?.focus(); }, [url]);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (request.current || url || !preview) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/shares", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: draft.spaceId,
          kind: draft.kind,
          ...(draft.editionId ? { editionId: draft.editionId } : { paperIds: draft.papers.map(paper => paper.id) }),
          locale, showSpaceName, validDays, fingerprint:preview.fingerprint,
        }),
      });
      if (!response.ok) {
        if(response.status===409){retry();return;}
        setError(draft.kind === "daily" && (response.status === 404 || response.status === 409)
          ? (zh ? "这期快报已不可用，请重新选择期次。" : "This edition is unavailable. Choose another edition.")
          : (zh ? "暂时无法生成快照，请重试。" : "Could not create the snapshot. Try again."));
        return;
      }
      const result = await response.json() as { token?: unknown };
      if (typeof result.token !== "string" || !/^[a-zA-Z0-9_-]{24,64}$/.test(result.token)) {
        setError(zh ? "生成的快照链接无效，请重试。" : "The snapshot link is invalid. Try again.");
        return;
      }
      if (!controller.signal.aborted) {
        setUrl(new URL(`/share/${result.token}`, window.location.origin).href);
        onCreated();
      }
    } catch {
      if (!controller.signal.aborted) setError(zh ? "连接失败，请重试。" : "Connection failed. Try again.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(zh ? "链接已复制" : "Link copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback(zh ? "链接已选中，可手动复制" : "The link is selected. Copy it manually.");
    }
  }

  return <dialog ref={dialog} className="pi-snapshot-dialog" data-pi-dialog="snapshot" aria-labelledby="pi-snapshot-title" onCancel={event => {
    event.preventDefault();
    close();
  }}>
    <header>
      <h2 id="pi-snapshot-title">{draft.kind === "daily" ? (zh ? "分享这期快报" : "Share this edition") : (zh ? "分享论文快照" : "Share paper snapshot")}</h2>
      <button type="button" onClick={close} aria-label={zh ? "关闭" : "Close"}>×</button>
    </header>
    {url ? <div className="pi-snapshot-link">
      <label htmlFor="pi-snapshot-url">{zh ? "公开快照链接" : "Public snapshot link"}</label>
      <input id="pi-snapshot-url" ref={input} value={url} readOnly onFocus={event => event.currentTarget.select()} />
      <footer>
        <a href={url} rel="noreferrer">{zh ? "打开访客预览" : "Open visitor preview"}</a>
        <button className="pi-snapshot-primary" type="button" onClick={() => void copy()}>{zh ? "复制链接" : "Copy link"}</button>
      </footer>
      <span role="status">{feedback}</span>
    </div> : <form onSubmit={create}>
      <p>{zh?"持链接的人可查看、转发下列快照。":"Anyone with the link can read and forward this snapshot."}</p>
      <label><input type="checkbox" checked={showSpaceName} disabled={busy} onChange={e=>{setError("");setShowSpaceName(e.target.checked)}}/>{zh?"显示我的空间名称":"Show my space name"}</label>
      <label>{zh?"有效期":"Valid for"} <select disabled={busy} value={validDays} onChange={e=>{setError("");setValidDays(Number(e.target.value))}}>{[1,7,30].map(n=><option key={n} value={n}>{n}{zh?" 天":" days"}</option>)}</select></label>
      {preview&&<details><summary>{zh?"查看接收者可见的内容":"Preview recipient content"}</summary><h3>{preview.title}</h3><p>{preview.payload.spaceName}</p>{preview.payload.papers.map(p=><article key={p.id}><h4>{p.title}</h4><p>{[p.authors,p.venue,p.publishedAt,p.doi].filter(Boolean).join(" · ")}</p>{(zh?[p.summaryZh,p.whyReadZh,p.focusZh,p.limitZh]:[p.summaryEn,p.whyReadEn,p.focusEn,p.limitEn]).filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}<a href={p.url} rel="noreferrer">{zh?"原文":"Source"}</a></article>)}</details>}
      {!preview&&!error&&!previewFailed&&<p role="status">{zh?"正在读取预览…":"Loading preview…"}</p>}
      <ul>{draft.papers.map(paper => <li key={paper.id}><MathText inline>{paper.title}</MathText></li>)}</ul>
      {(error||previewFailed) && <p role="alert">{error||(zh?"无法读取分享预览。":"Preview unavailable.")} <button type="button" onClick={retry}>{zh?"重试":"Retry"}</button></p>}
      <footer><button className="pi-snapshot-primary" type="submit" disabled={busy||!preview}>{busy ? (zh ? "正在生成…" : "Creating…") : (zh ? "生成公开链接" : "Create public link")}</button></footer>
    </form>}
  </dialog>;
}
