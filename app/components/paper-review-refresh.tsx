'use client';
import {useEffect,useRef,useState} from 'react';
import { workspaceFetch as fetch } from '../../lib/workspace-request';
export type ReviewRefreshStatus={eligible:boolean;needsRefresh:boolean;status:string;retryAt:number;busy?:boolean;attempts?:number};
export function PaperReviewRefresh({spaceId,paperId,locale,onUpdated,onReady,initialStatus}:{initialStatus?:ReviewRefreshStatus;spaceId:string;paperId:string;locale:'zh'|'en';onUpdated:()=>Promise<void>;onReady:(ready:boolean)=>void}) {
 const [state,setState]=useState<ReviewRefreshStatus|null>(initialStatus ?? null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const alive=useRef(true),running=useRef(false),ready=useRef(onReady);
 const [now,setNow]=useState(()=>Date.now());
 const zh=locale==='zh';
 useEffect(()=>{ready.current=onReady},[onReady]);
 useEffect(()=>{
  if(!state?.retryAt||state.retryAt<=now)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,Math.min(2147483647,state.retryAt-Date.now()+1)));
  return()=>clearTimeout(timer);
 },[state?.retryAt,now]);
 useEffect(()=>{alive.current=true;const controller=new AbortController();
  if(initialStatus){
   ready.current(initialStatus.status==='ready');
  }else void fetch('/api/paper-review-refresh?'+new URLSearchParams({spaceId,paperId}),{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<ReviewRefreshStatus>}).then(data=>{if(alive.current&&!controller.signal.aborted){setState(data);ready.current(data.status==='ready')}}).catch(()=>{});
  return()=>{alive.current=false;controller.abort()};
 },[spaceId,paperId,initialStatus]);
 useEffect(()=>{if(!state?.busy && !(state && state.retryAt>Date.now()))return;const timer=setTimeout(()=>{void fetch('/api/paper-review-refresh?'+new URLSearchParams({spaceId,paperId})).then(r=>r.ok?r.json() as Promise<ReviewRefreshStatus>:null).then(data=>{if(alive.current&&data)setState(data)}).catch(()=>{})},4000);return()=>clearTimeout(timer)},[state,spaceId,paperId]);
 const run=async()=>{
  if(running.current)return;running.current=true;setBusy(true);setError('');
  try {
   if(state?.status==='ready'){await onUpdated();if(alive.current)ready.current(true);return}
   for(let step=0;step<2;step++) {
    const response=await fetch('/api/paper-review-refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({spaceId,paperId}),signal:AbortSignal.timeout(55000)});
    if(!response.ok)throw Error();
    const data=await response.json() as ReviewRefreshStatus;if(!alive.current)return;setState(data);
    if(data.status==='ready'){await onUpdated();if(alive.current)ready.current(true);break}
    if(data.status!=='correction'||data.busy)break;
   }
  }catch{void fetch('/api/paper-review-refresh?'+new URLSearchParams({spaceId,paperId})).then(r=>r.ok?r.json() as Promise<ReviewRefreshStatus>:null).then(data=>{if(alive.current&&data)setState(data)}).catch(()=>{});if(alive.current)setError(zh?'更新未完成，原评审与笔记保留。一分钟后可重试，已完成步骤会复用。':'Update incomplete. Saved review and notes are retained. Retry after a minute; completed steps are reused.')}
  finally{running.current=false;if(alive.current)setBusy(false)}
 };
 if(!state?.eligible||(!state.needsRefresh&&!busy&&!error))return null;
 return <div className="pi-paper-review-refresh">
  <p className="pi-paper-muted" role="status">{busy?(zh?'正在核验并更新这篇论文的评审…':'Checking and updating this paper’s review…'):state.status==='ready'?(zh?'评审已按当前摘要核验并同步。':'Review checked against the current abstract and synchronized.'):(zh?'当前摘要尚待核验，可更新这篇论文的解读与推荐理由。':'The current abstract still needs review. Recheck the interpretation and reading rationale.')}</p>
  {(state.status!=='ready'||error)&&<button type="button" disabled={busy||state.busy||state.retryAt>now||(state.attempts||0)>=4&&state.status!=='ready'} onClick={()=>void run()}>{busy?(zh?'正在更新…':'Updating…'):state.status==='ready'?(zh?'重新载入评审':'Reload review'):(zh?'核验并更新评审':'Check & update review')}</button>}
  {(state.attempts||0)>=4&&state.status!=='ready'&&<p role="status">{zh?'本次更新已达到重试上限，原评审保留。':'Retry limit reached; the original review is retained.'}</p>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
