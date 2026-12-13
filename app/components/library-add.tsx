"use client";

import {useEffect,useId,useRef,useState} from "react";
import {libraryReference,type LibraryEntry,type LibraryLookupResult} from "../../lib/library-reference";
import {workspaceFetch} from "../../lib/workspace-request";
import {MathText} from "./math-text";

function explanation(code:string,zh:boolean){
  switch(code){
    case "invalid":return zh?"请粘贴单个 DOI、arXiv 编号或对应的 doi.org、arxiv.org 链接。":"Paste one DOI, arXiv ID, or a doi.org or arxiv.org link.";
    case "not_found":return zh?"来源没有找到这条记录。请核对编号，或改用另一个版本的编号。":"No record was found. Check the ID or try an ID for another version.";
    case "notice":return zh?"来源标出了撤稿或撤回信息，本次未添加。请到原文页核实。":"A withdrawal or retraction notice was found. Check the source. Nothing was added.";
    case "unsupported":return zh?"目前支持期刊论文、会议论文及部分预印本。请改用论文版本的编号。":"Use the ID of a journal paper, conference paper or supported preprint.";
    case "mismatch":
    case "ambiguous":return zh?"书目来源或版本标识有冲突。请核对原文链接，并在论文库按题名查找。":"Conflicting identifiers. Check the source link and search the library by title.";
    case "incomplete":return zh?"书目不完整。请核对原文链接，或使用另一版本的编号。":"Incomplete metadata. Check the source link or try an ID for another version.";
    case "space":return zh?"当前空间不可访问。请返回空间列表重新打开。":"This space is unavailable. Reopen it from the space list.";
    case "open":return zh?"论文已在库中，暂时无法打开。请重试。":"The paper is in the library. Try opening it again.";
    case "save":return zh?"暂时无法确认是否保存。可再次保存，已有记录会保留。":"Save status unknown. It is safe to retry. Existing entries are preserved.";
    default:return zh?"暂时无法读取书目。请稍后重试，或打开来源核对。":"Metadata is unavailable. Retry shortly or check the source.";
  }
}

type Props<Paper>={id:string;locale:"zh"|"en";spaceId:string;query:string;
  onClose:()=>void;onSaved:()=>void;onOpen:(paper:Paper)=>void};

export function LibraryAdd<Paper extends {id:string}>({id,locale,spaceId,query,onClose,onSaved,onOpen}:Props<Paper>){
  const zh=locale==="zh",fieldId=useId(),input=useRef<HTMLInputElement>(null);
  const panel=useRef<HTMLElement>(null);
  const request=useRef<AbortController|null>(null);
  const [value,setValue]=useState(()=>libraryReference(query)?query:"");
  const [result,setResult]=useState<LibraryLookupResult|null>(null);
  const [busy,setBusy]=useState<"preview"|"save"|"open"|null>(null);
  const [error,setError]=useState("");
  const reference=libraryReference(value);
  const preview=result?.kind==="preview"?result:null;
  const existing=result?.kind==="existing"||result?.kind==="saved"?result:null;
  useEffect(()=>{input.current?.focus();return ()=>{request.current?.abort();};},[]);

  useEffect(()=>{
    const section=panel.current;
    function dismiss(event:KeyboardEvent){
      if(event.key!=="Escape" || event.isComposing || event.defaultPrevented || busy==="save")return;
      event.stopPropagation();
      onClose();
    }
    section?.addEventListener("keydown",dismiss);
    return ()=>section?.removeEventListener("keydown",dismiss);
  },[busy,onClose]);

  async function open(entry:LibraryEntry,control:AbortController){
    setBusy("open");
    try{
      const response=await workspaceFetch("/api/monitor?"+new URLSearchParams({spaceId,paperId:entry.paperId}),
        {signal:AbortSignal.any([control.signal,AbortSignal.timeout(20000)])});
      if(!response.ok)throw Error();
      const {monitor}=await response.json() as {monitor?:{historyPapers?:Paper[];papers?:Paper[];resolvedPaperId?:string}};
      const paperId=monitor?.resolvedPaperId||entry.paperId;
      const paper=monitor?.historyPapers?.find(item=>item.id===paperId)||monitor?.papers?.find(item=>item.id===paperId);
      if(!paper)throw Error();
      if(!control.signal.aborted){onOpen(paper);onClose();}
    }catch{if(!control.signal.aborted)setError("open");}
  }

  async function run(action:"preview"|"save"|"open",entry?:LibraryEntry){
    if(request.current)return;
    setError("");
    if(!reference){setError("invalid");input.current?.focus();return;}
    const control=new AbortController();
    request.current=control;
    setBusy(action);
    try{
      if(entry){await open(entry,control);return;}
      const response=await workspaceFetch("/api/library/add",{
        method:"POST",headers:{"Content-Type":"application/json"},
        signal:AbortSignal.any([control.signal,AbortSignal.timeout(19000)]),
        body:JSON.stringify({spaceId,action,reference:reference.url,fingerprint:action==="save"?preview?.fingerprint:undefined}),
      });
      const data=await response.json() as LibraryLookupResult;
      if(control.signal.aborted)return;
      if(data.kind==="error"){setError(data.code==="unavailable"&&action==="save"?"save":data.code);return;}
      if(!(response.ok||response.status===409&&data.kind==="preview"))throw Error();
      setResult(data);
      if(data.kind==="saved"||data.kind==="existing"){
        onSaved();
        if(action==="save")await open(data.entry,control);
      }
    }catch{if(!control.signal.aborted)setError(action==="save"?"save":"unavailable");}
    finally{if(request.current===control){request.current=null;if(!control.signal.aborted)setBusy(null);}}
  }
  const lookup=zh?"查找论文":"Find paper";
  return <section className="pi-library-add" id={id} aria-label={zh?"添加论文":"Add a paper"} ref={panel}>
    <form onSubmit={e=>{e.preventDefault();void run("preview");}}>
      <label htmlFor={fieldId}>{zh?"DOI、arXiv 编号或链接":"DOI, arXiv ID or link"}</label>
      <div className="pi-library-add-field">
        <input id={fieldId} ref={input} maxLength={512} readOnly={!!busy} value={value} autoCapitalize="none" autoComplete="off" spellCheck={false}
          aria-describedby={fieldId+"-hint"} placeholder="10.…/…   ·   arXiv:2305.02535"
          onChange={event=>{setValue(event.target.value);setError("");setResult(null);}}/>
        <button type="submit" disabled={!!busy||!value.trim()}>{busy==="preview"?(zh?"正在查找…":"Looking up…"):lookup}</button>
      </div>
      <p id={fieldId+"-hint"}>{zh?"仅将编号发给 Crossref、DataCite 或 arXiv 查书目。不使用模型。":"Only the ID goes to Crossref, DataCite or arXiv. No model is used."}</p>
    </form>
    {reference?.version&&<p>{zh?`输入的是 ${reference.version}。将保存 arXiv 论文主记录，未锁定版本。`:`You supplied ${reference.version}. The saved link follows the main arXiv record.`}</p>}
    {error&&<p role="alert">{explanation(error,zh)}{" "}{reference&&error!=="space"&&<a href={reference.url} target="_blank" rel="noopener noreferrer">{zh?"打开来源":"Open source"} ↗</a>}</p>}
    <div role="status" aria-live="polite">
      {preview&&<div className="pi-library-add-preview">
        {preview.changed&&<p>{zh?"书目或库中记录已变化。请重新核对后保存。":"The metadata or library has changed. Check the preview before saving."}</p>}
        <h2><MathText inline>{preview.preview.title}</MathText></h2>
        {preview.preview.authors&&<p>{preview.preview.authors}</p>}
        <p>{[preview.preview.venue,preview.preview.publishedAt].filter(Boolean).join(" · ")}{" "}
          <a href={preview.preview.url} target="_blank" rel="noopener noreferrer">{preview.preview.provider} ↗</a></p>
        {preview.preview.preprintUrl&&(preview.preview.preprintUrl===preview.preview.url
          ? <p>{zh?"预印本":"Preprint"}</p>
          : <p>{zh?"将保存期刊版，同时保留":"Saving the journal version with a link to the"}{" "}
            <a target="_blank" rel="noopener noreferrer" href={preview.preview.preprintUrl}>{zh?"预印本":"preprint"} ↗</a></p>)}
        {preview.preview.relatedDoi&&<p>{zh?"关联发表版本":"Related publication"} · <a target="_blank" rel="noopener noreferrer" href={"https://doi.org/"+preview.preview.relatedDoi}>{preview.preview.relatedDoi} ↗</a></p>}
        <p>{preview.preview.hasAbstract?(zh?"含来源摘要":"Includes source abstract"):(zh?"来源未提供可用摘要，可通过原文链接阅读。":"No usable abstract. Read via the source link.")} · {zh?"仅存入论文库，未评审":"Library only · Unreviewed"}</p>
        {preview.similar&&<p>{zh?"已有同名论文，可能是其他版本。":"A paper with this title may be another version."}</p>}
      </div>}
      {existing&&<div className="pi-library-add-preview">
        <p>{existing.kind==="saved"?(zh?"已存入论文库":"Saved to the library"):(zh?"论文已在库中，已有笔记和记录已保留。":"Already in your library. Your notes and records are unchanged.")}</p>
        <h2><MathText inline>{existing.entry.title}</MathText></h2>
      </div>}
      {busy&&<p>{busy==="save"?(zh?"正在保存…":"Saving…"):busy==="open"?(zh?"正在打开论文…":"Opening paper…"):(zh?"正在查询书目…":"Retrieving metadata…")}</p>}
    </div>
    <div className="pi-library-add-actions">
      {existing&&<button type="button" disabled={!!busy} onClick={()=>void run("open",existing.entry)}>{zh?"打开论文":"Open paper"}</button>}
      {preview?.similar&&<button type="button" disabled={!!busy} onClick={()=>void run("open",preview.similar)}>{zh?"打开已有论文":"Open existing paper"}</button>}
      {preview&&<button type="button" disabled={!!busy} onClick={()=>void run("save")}>
        {preview.similar?(zh?"单独保存并阅读":"Save separately and read"):(zh?"保存并阅读":"Save and read")}</button>}
      <button type="button" className="pi-library-add-close" disabled={busy==="save"} onClick={onClose}>{zh?"取消":"Cancel"}</button>
    </div>
  </section>;
}
