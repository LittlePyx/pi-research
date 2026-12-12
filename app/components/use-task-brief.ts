'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {readSavedJson,SavedReadError,savedReadFailure} from '../../lib/saved-read';
import type {TaskBriefView,TodayArchive} from '../../lib/task-brief';

type BriefResponse={brief:TaskBriefView|null;archive?:Omit<TodayArchive,'issue'>};
const cacheKey='pi-latest-today-edition-v1';

function decodeTaskBrief(value:unknown):BriefResponse{
 if(!value||typeof value!=='object'||!('brief' in value))throw new SavedReadError('invalid');
 const data=value as BriefResponse,brief=data.brief;
 if(brief!==null&&(!brief?.summary||!brief.job||!brief.scope||!Array.isArray(brief.records)||!Array.isArray(brief.currentStates)))throw new SavedReadError('invalid');
 if(data.archive&&!Array.isArray(data.archive.editions))throw new SavedReadError('invalid');
 return data;
}

function cachedEdition(spaceId:string):BriefResponse|null{
 try{
  const saved=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
  return saved?.spaceId===spaceId&&Date.now()-saved.time<24*60*60*1000?decodeTaskBrief(saved.data):null;
 }catch{return null}
}

export function useTaskBrief(spaceId:string,enabled:boolean,refresh:string,edition?:string){
 const [saved,setSaved]=useState<(BriefResponse&{spaceId:string;edition?:string})|null>(null);
 const [failedKey,setFailedKey]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const version=useRef(0),key=JSON.stringify([spaceId,edition,revision]);
 const requestedLatest=enabled&&edition==='';
 const cached=useMemo(()=>requestedLatest?cachedEdition(spaceId):null,[requestedLatest,spaceId]);
 const [accessLost,setAccessLost]=useState<string|null>(null);
 useEffect(()=>{
  version.current++;
  if(!enabled)return;
  const abort=new AbortController();
  let checking=false;
  const load=()=>{
   if(checking)return;
   checking=true;
   const request=++version.current;
   const current=()=>!abort.signal.aborted&&version.current===request;
   void readSavedJson('/api/task-brief?'+new URLSearchParams({spaceId,...(edition!==undefined?{archive:'1',editionId:edition}:{})}),
    decodeTaskBrief,abort.signal,true)
    .then(data=>{
     if(!current())return;
     setSaved({spaceId,edition,...data});setFailedKey(null);setAccessLost(null);
     if(edition==='')try{
      if(data.brief)sessionStorage.setItem(cacheKey,JSON.stringify({spaceId,time:Date.now(),data}));
      else if(cachedEdition(spaceId))sessionStorage.removeItem(cacheKey);
     }catch{/* Browser storage is optional. */}
    })
    .catch(error=>{
     if(!current())return;
     const kind=savedReadFailure(error);
     if(kind==='access'||kind==='missing'){
      setSaved(current=>current?.spaceId===spaceId?null:current);setAccessLost(spaceId);
      try{if(cachedEdition(spaceId))sessionStorage.removeItem(cacheKey)}catch{/* Browser storage is optional. */}
     }
     setFailedKey(key);
    })
    .finally(()=>{checking=false});
  };
  const revalidate=()=>{if(document.visibilityState==='visible')load()};
  load();
  window.addEventListener('online',load);
  if(edition===''){
   window.addEventListener('focus',revalidate);
   document.addEventListener('visibilitychange',revalidate);
  }
  return()=>{
   abort.abort();
   window.removeEventListener('online',load);
   window.removeEventListener('focus',revalidate);
   document.removeEventListener('visibilitychange',revalidate);
  };
 },[spaceId,enabled,refresh,edition,key]);
 const matching=saved?.spaceId===spaceId&&saved?.edition===edition,error=enabled&&failedKey===key;
 const fallback=accessLost!==spaceId&&cached?.brief?cached:null;
 const current=matching?saved:fallback;
 return {brief:current?.brief??null,archive:current?.archive??(saved?.spaceId===spaceId?saved.archive:undefined),
  loading:enabled&&!current&&!error,error,reload:()=>setRevision(value=>value+1),patchPaper:(paperId:string,changes:Partial<TaskBriefView['currentStates'][number]>)=>{
  if(edition!==undefined)return;
  version.current++;
  setSaved(current=>current?.spaceId===spaceId&&current.brief?{...current,brief:{...current.brief,currentStates:current.brief.currentStates.map(s=>s.paperId===paperId?{...s,...changes}:s)}}:current);
 }};
}
