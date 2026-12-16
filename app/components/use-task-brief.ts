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

type PaperState=TaskBriefView['currentStates'][number];
type PaperChange=Partial<Pick<PaperState,'saved'|'feedback'|'readingStatus'|'snoozed'>>;
type Patches=Map<string,PaperChange>;

function withChanges(brief:TaskBriefView,patches:Patches):TaskBriefView {
 return {...brief,currentStates:brief.currentStates.map(state=>{
  const changes=patches.get(state.paperId);
  return changes?{...state,...changes}:state;
 })};
}

function cachedEdition(spaceId:string,patches?:Patches):BriefResponse|null{
 try{
  const saved=JSON.parse(sessionStorage.getItem(cacheKey)||'null');
  if(saved?.spaceId!==spaceId||!Number.isFinite(saved.time)||Date.now()-saved.time>=24*60*60*1000)return null;
  const data=decodeTaskBrief(saved.data);
  if(data.brief&&patches&&data.brief.currentStates.some(s=>patches.has(s.paperId))){
   data.brief=withChanges(data.brief,patches);
   // A local action doesn't renew the lifetime of an old edition.
   sessionStorage.setItem(cacheKey,JSON.stringify({spaceId,time:saved.time,data}));
  }
  return data;
 }catch{return null}
}

export function useTaskBrief(spaceId:string,enabled:boolean,refresh:string,edition?:string){
 const [saved,setSaved]=useState<(BriefResponse&{spaceId:string;edition?:string})|null>(null);
 const [failedKey,setFailedKey]=useState<string|null>(null),[revision,setRevision]=useState(0);
 const version=useRef(0),key=JSON.stringify([spaceId,edition,revision]);
 const pending=useRef<{spaceId:string;changes:Patches}|null>(null);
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
   const changes:Patches=new Map();
   pending.current={spaceId,changes};
   const current=()=>!abort.signal.aborted&&version.current===request;
   void readSavedJson('/api/task-brief?'+new URLSearchParams({spaceId,...(edition!==undefined?{archive:'1',editionId:edition}:{})}),
    decodeTaskBrief,abort.signal,true)
    .then(data=>{
     if(!current())return;
     if(changes.size){
      // Keep the saved task view if an old read predates local feedback.
      // A new or archived issue can still load with its live states patched.
      if(edition===undefined&&saved?.spaceId===spaceId&&saved.edition===undefined&&saved.brief)return;
      if(data.brief)data={...data,brief:withChanges(data.brief,changes)};
     }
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
    .finally(()=>{checking=false;if(pending.current?.changes===changes)pending.current=null});
  };
  const revalidate=()=>{if(document.visibilityState==='visible')load()};
  load();
  window.addEventListener('online',load);
  if(edition!==undefined){
   window.addEventListener('focus',revalidate);
   document.addEventListener('visibilitychange',revalidate);
  }
  return()=>{
   abort.abort();pending.current=null;
   window.removeEventListener('online',load);
   window.removeEventListener('focus',revalidate);
   document.removeEventListener('visibilitychange',revalidate);
  };
 },[spaceId,enabled,refresh,edition,key]);
 const matching=saved?.spaceId===spaceId&&saved?.edition===edition,error=enabled&&failedKey===key;
 const fallback=accessLost!==spaceId&&cached?.brief?cached:null;
 const current=matching?saved:fallback;
 return {brief:current?.brief??null,archive:current?.archive??(saved?.spaceId===spaceId?saved.archive:undefined),
  loading:enabled&&!current&&!error,error,reload:()=>setRevision(value=>value+1),patchPaper:(paperId:string,changes:PaperChange)=>{
  const inflight=pending.current;
  if(inflight?.spaceId===spaceId)inflight.changes.set(paperId,{...inflight.changes.get(paperId),...changes});
  const patches:Patches=new Map([[paperId,changes]]);
  const latest=cachedEdition(spaceId,patches);
  setSaved(previous=>{
   if(previous?.spaceId===spaceId&&previous.brief){
    return {...previous,brief:withChanges(previous.brief,patches)};
   }
   if(!previous&&requestedLatest&&latest?.brief)return {spaceId,edition,...latest};
   return previous;
  });
 }};
}
