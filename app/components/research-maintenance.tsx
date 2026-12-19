'use client';
import {MathText} from "./math-text";
import { workspaceFetch as fetch } from "../../lib/workspace-request";

import {useEffect,useState} from 'react';
type Snapshot={state:null|{status:string;lane:string;lastAttemptAt:number;lastSuccessAt:number;nextAt:number;leaseUntil:number;resultJson:string};monitor:null|{pausedAt:string|null;active:number};graph:{total:number;complete:number;partial:number;pending:number;blocked:number};routes:{total:number;checked:number;related:number;insufficient:number}};
type ReviewFailure={code:string;stage:string;lane:string;upstreamStatus?:number;at:number};
function failureLabel(failure:ReviewFailure,zh:boolean) {
  if(failure.code==='model_unconfigured')return zh?'模型服务未配置':'Model connection required';
  if(failure.code==='model_timeout')return zh?'模型响应超时':'Model response timed out';
  if(failure.code==='model_network')return zh?'暂时无法连接模型服务':'Model connection interrupted';
  if(failure.code==='model_invalid_json'||failure.code==='model_truncated')return zh?'模型返回的结果不完整':'Incomplete model response';
  if(failure.code==='model_http'){
    if(failure.upstreamStatus===401||failure.upstreamStatus===403)return zh?'模型服务拒绝了访问':'Model access denied';
    if(failure.upstreamStatus===402)return zh?'模型账户余额不足':'Insufficient model balance';
    if(failure.upstreamStatus===429)return zh?'模型服务限流':'Model rate limit';
    return zh?'模型服务返回错误':'Model service returned an error';
  }
  if(failure.stage==='route_select'||failure.stage==='route_candidates')return zh?'候选读取失败':'Could not load review candidates';
  if(failure.stage==='route_save'||failure.stage==='route_confirm')return zh?'复核结果保存失败':'Could not save review results';
  return zh?'本次复核未完成':'Review did not complete';
}
export function ResearchMaintenance({spaceId,trackId='',locale,onReviewFinished}:{spaceId:string;trackId?:string;locale:'zh'|'en';onReviewFinished?:()=>void}) {
  const [data,setData]=useState<Snapshot|null>(null),[unavailable,setUnavailable]=useState(false),[now,setNow]=useState(()=>Date.now());
  const [retrying,setRetrying]=useState(false),[retryNotice,setRetryNotice]=useState('');
  const [revision,setRevision]=useState(0);
  const zh=locale==='zh';
  useEffect(()=>{const abort=new AbortController();const refresh=async()=>{if(document.hidden)return;try{const r=await fetch(`/api/research-maintenance?spaceId=${encodeURIComponent(spaceId)}&trackId=${encodeURIComponent(trackId)}`,{signal:abort.signal});if(!r.ok)throw Error();const next=await r.json() as Snapshot;if(!abort.signal.aborted){setData(next);setNow(Date.now());setUnavailable(false);}}catch{if(!abort.signal.aborted)setUnavailable(true);}};void refresh();const timer=setInterval(()=>void refresh(),60000);return()=>{abort.abort();clearInterval(timer);};},[spaceId,trackId,revision]);
  const retryReview=async()=>{
    setRetrying(true);setRetryNotice('');
    try{
      const response=await fetch('/api/research-maintenance',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({spaceId,retry:true}),signal:AbortSignal.timeout(140_000)});
      if(!response.ok)throw new Error();
      const result=await response.json() as {status:string;reviewed?:number;confirmed?:number};
      if(result.status==='reviewed'){
        setRetryNotice(zh?`已复核 ${result.reviewed||0} 篇，自动收录 ${result.confirmed||0} 篇。`:
          `Reviewed ${result.reviewed||0} papers and automatically added ${result.confirmed||0}.`);
        onReviewFinished?.();
      }else if(result.status==='retryable'){
        setRetryNotice(zh?'本次重试未完成。':'The retry did not complete.');
      }else{
        setRetryNotice(zh?'当前没有可立即处理的候选。':'No candidates are ready for immediate review.');
      }
    }catch{setRetryNotice(zh?'暂时无法确认重试结果，请查看后台进展。':'Retry result unavailable. Check the background status.');}
    finally{setRetrying(false);setRevision(value=>value+1);}
  };
  const state=data?.state;
  const status=unavailable?(zh?'暂时无法读取更新状态':'Update status unavailable'):!data?(zh?'读取后台进展…':'Loading background progress…'):data.monitor?.pausedAt?(zh?'本空间已暂停自动更新':'Automatic updates paused'):!data.monitor?.active?(zh?'等待恢复活跃后的调度':'Waiting for an active-space schedule'):state?.status==='running'&&state.leaseUntil>now?(zh?'正在整理材料':'Organizing papers'):state?.status==='unconfigured'?(zh?'路线核对需要服务端模型配置':'Route review needs a server model connection'):['retryable','error'].includes(state?.status||'')?(zh?'本轮未完成，等待重试':'This pass is incomplete; retry pending'):(zh?'后台分批更新，无需保持页面打开':'Updates run in batches; this page can be closed');
  let recent:Record<string,unknown>={};try{recent=JSON.parse(state?.resultJson||'{}');}catch{/* no fabricated result */}
  const failure=recent.lastFailure as ReviewFailure|undefined;
  const retryableRoute=state?.lane==='route'&&state?.status==='retryable'&&!data?.monitor?.pausedAt;
  return <details className="pi-processing-details"><summary>{zh?'自动整理详情':'Automatic organization details'}{(data?.monitor?.pausedAt||state?.status==='unconfigured')&&<span>{data?.monitor?.pausedAt?(zh?'自动更新已暂停':'Automatic updates paused'):(zh?'需配置模型服务':'Model connection required')}</span>}</summary><aside className="pi-research-maintenance" aria-label={zh?'后台研究进展':'Background research progress'}><div><strong>{zh?'后台研究进展':'Background research progress'}</strong><span>{status}</span></div>
    {data&&<p>{trackId?(zh?`本路线：已核对 ${data.routes.checked||0}/${data.routes.total} 个论文归属，${data.routes.related||0} 个相关，${data.routes.insufficient||0} 个依据不足`:`This route: ${data.routes.checked||0}/${data.routes.total} assignments checked, ${data.routes.related||0} related, ${data.routes.insufficient||0} insufficient`):(zh?`引用：${data.graph.complete||0} 篇查询完成 · ${data.graph.partial||0} 篇部分覆盖 · ${data.graph.pending||0} 篇待查 · ${data.graph.blocked||0} 篇受阻`:`Citations: ${data.graph.complete||0} complete · ${data.graph.partial||0} partial · ${data.graph.pending||0} pending · ${data.graph.blocked||0} blocked`)}</p>}
    {state?.lastAttemptAt? <p>{zh?'最近处理':'Last attempt'}：{new Date(state.lastAttemptAt).toLocaleString(zh?'zh-CN':'en-US')}{state.nextAt?` · ${zh?'下次可调度':'Next eligible'} ${new Date(state.nextAt).toLocaleString(zh?'zh-CN':'en-US')}`:''}</p>:null}
    {failure?.lane!=='graph'&&failure?.at&&<p>{zh?'最近一次复核失败':'Last review failure'} · {failureLabel(failure,zh)} · {new Date(failure.at).toLocaleString(zh?'zh-CN':'en-US')}</p>}
    {(retryableRoute||retrying)&&<button type="button" disabled={retrying} onClick={()=>void retryReview()}>{retrying?(zh?'正在复核候选…':'Reviewing candidates…'):(zh?'重试本空间的复核':'Retry workspace review')}</button>}
    {retryNotice&&<p role="status">{retryNotice}</p>}
    <details><summary>{zh?'查看更新范围与最近结果':'Update scope and latest result'}</summary><p>{zh?'新材料自动参与路线相关性核对，引用按批次补查；成功查询通常每周刷新。活跃空间沿用 7 天活动窗口，暂停设置仍生效。下次可调度时间不是完成期限。':'New papers enter route review; citations are checked in batches and successful lookups normally refresh weekly. The existing seven-day activity window and pause settings still apply. Eligibility time is not a completion deadline.'}</p>
      {!!recent.title&&<p>{zh?'最近材料':'Latest material'}：<MathText>{String(recent.title)}</MathText>{typeof recent.reviewed==='number'?` · ${zh?'已核对':'Reviewed'} ${recent.reviewed}`:''}{typeof recent.relations==='number'?` · ${zh?'已存关系':'Saved links'} ${recent.relations}`:''}</p>}
      {typeof recent.confirmed==='number'&&<p>{zh?`最近一轮自动收录 ${recent.confirmed} 篇论文`:`${recent.confirmed} papers automatically added in the latest pass`}</p>}
      <p>{zh?'通过证据核验并确认直接相关的论文自动收录。路线版本和阅读进度由你确认。':'Papers with verified evidence and confirmed direct relevance are added automatically. You confirm route versions and reading progress.'}</p>
    </details></aside></details>;
}
