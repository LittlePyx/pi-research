'use client';
import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {TaskBriefView,TodayArchive} from '../../lib/task-brief';
export function useTaskBrief(spaceId:string,enabled:boolean,refresh:string,edition?:string){
 const [saved,setSaved]=useState<{spaceId:string;edition?:string;brief:TaskBriefView|null;archive?:Omit<TodayArchive,'issue'>}|null>(null),[failedSpace,setFailedSpace]=useState<string|null>(null);
 const version=useRef(0);
 useEffect(()=>{
  const request=++version.current;if(!enabled)return;
  const abort=new AbortController();
  workspaceFetch('/api/task-brief?'+new URLSearchParams({spaceId,...(edition!==undefined?{archive:'1',editionId:edition}:{})}),{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(20000)])})
   .then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<{brief:TaskBriefView|null;archive?:Omit<TodayArchive,'issue'>}>})
   .then(data=>{if(!abort.signal.aborted&&version.current===request){if(!('brief' in data))throw Error();setSaved({spaceId,edition,...data});setFailedSpace(null)}})
   .catch(()=>{if(!abort.signal.aborted&&version.current===request)setFailedSpace(spaceId)});
  return()=>abort.abort();
 },[spaceId,enabled,refresh,edition]);
 const matching=saved?.spaceId===spaceId&&saved?.edition===edition;
 return {brief:matching?saved.brief:null,archive:saved?.spaceId===spaceId?saved.archive:undefined,
  loading:enabled&&!matching&&failedSpace!==spaceId,error:enabled&&failedSpace===spaceId,patchPaper:(paperId:string,changes:Partial<TaskBriefView['currentStates'][number]>)=>{
  if(edition!==undefined)return;
  version.current++;
  setSaved(current=>current?.spaceId===spaceId&&current.brief?{...current,brief:{...current.brief,currentStates:current.brief.currentStates.map(s=>s.paperId===paperId?{...s,...changes}:s)}}:current);
 }};
}
