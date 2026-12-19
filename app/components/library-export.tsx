'use client';
import {useEffect, useRef, useState} from 'react';
import {useActionDisclosure} from './use-action-disclosure';
import {workspaceFetch} from '../../lib/workspace-request';

const types={
  markdown:'text/markdown',
  bibtex:'application/x-bibtex',
  ris:'application/x-research-info-systems',
  json:'application/json',
  'figure-audit':'application/json',
};

export function LibraryExport({spaceId,locale,figureAudit=false}:{spaceId:string;locale:'zh'|'en';figureAudit?:boolean}) {
  const disclosure=useActionDisclosure();
  const [state,setState]=useState<'ready'|'busy'|'empty'|'unsaved'|'error'>('ready');
  const active=useRef<AbortController|null>(null);
  const busy=state==='busy',zh=locale==='zh';
  useEffect(()=>()=>{
    active.current?.abort();
    active.current=null;
  },[]);
  const download=async(format:keyof typeof types,scope:'all'|'accepted')=>{
    if(active.current)return;
    const abort=new AbortController();
    active.current=abort;
    setState('busy');
    try{
      const url='/api/library?'+new URLSearchParams({spaceId,format,scope});
      const response=await workspaceFetch(url,{signal:abort.signal});
      const mime=response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
      if(!response.ok||mime!==types[format])throw Error('unexpected response');
      const blob=await response.blob();
      if(abort.signal.aborted)return;
      if(!blob.size){
        setState(format==='json'||format==='figure-audit'?'error':scope==='accepted'?'unsaved':'empty');
        return;
      }
      const downloadUrl=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=downloadUrl;
      link.download=format==='figure-audit'?'PiResearch-figure-audit.json':
        'PiResearch'+(scope==='accepted'?'-saved':'')+'.'+(format==='bibtex'?'bib':format==='markdown'?'md':format);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(downloadUrl),30000);
      setState('ready');
    }catch{if(!abort.signal.aborted)setState('error')}
    finally{if(active.current===abort)active.current=null}
  };
  return <details className="v2-library-export" {...disclosure.details}><summary>{zh?'导出资料':'Export records'}</summary><div className="pi-action-list">
    <button type="button" disabled={busy} onClick={()=>void download('json','all')}>{zh?'全库文献与笔记 · JSON':'All papers & notes · JSON'}</button>
    {figureAudit&&<button type="button" disabled={busy} onClick={()=>void download('figure-audit','all')}>{zh?'全库配图检查 · JSON':'Library figure audit · JSON'}</button>}
    <button type="button" disabled={busy} onClick={()=>void download('bibtex','all')}>{zh?'全部文献 · BibTeX':'All papers · BibTeX'}</button>
    <button type="button" disabled={busy} onClick={()=>void download('ris','all')}>{zh?'全部文献 · RIS / Zotero':'All papers · RIS / Zotero'}</button>
    <button type="button" disabled={busy} onClick={()=>void download('bibtex','accepted')}>{zh?'收藏与阅读资料 · BibTeX':'Saved & reading · BibTeX'}</button>
    <button type="button" disabled={busy} onClick={()=>void download('markdown','all')}>{zh?'全库文献与笔记 · Markdown / Obsidian':'All papers & notes · Markdown / Obsidian'}</button>
    {busy&&<p role="status">{zh?'正在整理导出资料…':'Preparing export…'}</p>}
    {state==='empty'&&<p role="status">{zh?'论文库中还没有可导出的文献。':'There are no papers in this library yet.'}</p>}
    {state==='unsaved'&&<p role="status">{zh?'还没有收藏或阅读中的文献。可选择「全部文献」导出。':'No saved or reading records yet. Try All papers.'}</p>}
    {state==='error'&&<p role="alert">{zh?'导出未完成，请重试。':'Export did not finish. Retry.'}</p>}
  </div></details>;
}
