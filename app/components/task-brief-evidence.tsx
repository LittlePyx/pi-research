'use client';
import {MathText} from "./math-text";
import {useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {TaskBriefView} from '../../lib/task-brief';
function SourceCoverage({row,zh}:{row:NonNullable<TaskBriefView['searchWindows']>[number];zh:boolean}){
 if(!row.sources?.length)return row.failedQueries?<span>{zh?row.failedQueries+' 条查询未成功':row.failedQueries+' unsuccessful queries'}</span>:null;
 const completed:string[]=[],partial:string[]=[];
 for(const {source,completed:done,limited,timedOut,unavailable=0,quota,incomplete} of row.sources) {
  const name=source==='other'?(zh?'其他来源':'Other sources'):source;
  const count=done+limited+timedOut+unavailable+quota+incomplete;
  if(done===count){completed.push(name+' '+done);continue}
  const reasons=[
   limited&&(zh?limited+' 条限流':limited+' rate-limited'),
   timedOut&&(zh?timedOut+' 条超时':timedOut+' timed out'),
   unavailable&&(zh?unavailable+' 条因服务暂不可用而未完成':unavailable+' affected by service downtime'),
   quota&&(zh?quota+' 条受当日书目查询额度限制':quota+' over the daily search quota'),
   incomplete&&(zh?incomplete+' 条未完成':incomplete+' incomplete'),
  ].filter(Boolean);
  partial.push(name+(zh?' 完成 ':' completed ')+done+'/'+count+(zh?'，':', ')+reasons.join(zh?'，':', '));
 }
 return <>
  {completed.length>0&&<small className="pi-window-completed">{zh?'查询完成 · ':'Queries completed · '}{completed.join(' · ')}</small>}
  {partial.map(line=><span key={line}>{line}</span>)}
 </>;
}
function SearchWindows({brief,zh}:{brief:TaskBriefView;zh:boolean}){
 const windows=brief.searchWindows;
 if(!windows?.length)return null;
 const names=zh?{days:'近 14 天',months:'两周前至半年前',years:'半年前至五年前'}:
   {days:'Last 14 days',months:'Two weeks to six months ago',years:'Six months to five years ago'};
 return <div className="pi-edition-windows">
   <dl>{windows.map(w=>{
    const terms=brief.plan?.[w.horizon]||[];
    const counts=[
     zh?'返回 '+w.returned:'Returned '+w.returned,
     w.examined!==undefined&&(zh?'合并后检查 '+w.examined:'Checked after merging '+w.examined),
     w.eligible!==undefined&&(zh?'符合范围 '+w.eligible:'In scope '+w.eligible),
     zh?'保留候选 '+w.retained:'Retained '+w.retained,
    ].filter(Boolean);
    return <div key={w.horizon}>
     <dt>{names[w.horizon]}</dt>
     <dd>{counts.join(' · ')}
      <SourceCoverage row={w} zh={zh}/>
      {terms.length>0&&<ul>{terms.map((term,i)=><li key={i}>{term}</li>)}</ul>}
     </dd>
    </div>;
   })}</dl>
   {windows.some(w=>w.sources?.length&&w.failedQueries)&&<small className="pi-window-gap">{zh?
    '本期覆盖有限。已返回的论文仍按原条件评审。需要补查时，可用上面的检索词核对未完成的来源。':
    'Coverage was limited. The same criteria apply to all returned papers. Use the terms above to check incomplete sources.'}</small>}
   <small>{zh?'按时间窗分别计数，同一篇论文可能重复出现。列表为本期计划检索词，各来源会调整写法。':
    'Counts are per window. A paper can appear more than once. These are the planned terms, adapted by each source.'}</small>
 </div>;
}
export function TaskBriefEvidence({spaceId,brief,locale,demo,paperId,onRead,overview}:{spaceId:string;brief:TaskBriefView;locale:'zh'|'en';demo:boolean;paperId?:string;onRead?:(id:string)=>void;overview?:ReactNode}){
 const panel=useRef<HTMLElement>(null);
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<{key:string;brief?:TaskBriefView|null;failed?:boolean}>();
 const boundToBrief=!paperId||brief.records.some(r=>r.paperId===paperId&&r.selected);
 const query=new URLSearchParams({spaceId,...(boundToBrief?
   {jobId:brief.job.id,snapshotId:brief.snapshotId}:{paperId:paperId!}),evidence:'1'}).toString();
 const key=JSON.stringify([query,paperId,attempt]);
 const current=result?.key===key?result:undefined;
 const evidence=current?.brief;
 const requested=!!paperId||attempt>0;
 const unavailable=evidence===null, error=current?.failed, busy=requested&&!current;
 const requestEvidence=()=>{if(!attempt||error)setAttempt(n=>n+1)};
 useEffect(()=>{
  if(!requested)return;
  const controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]);
  void workspaceFetch('/api/task-brief?'+query,{signal}).then(async response=>{
   if(!response.ok)throw Error();
   const data=await response.json() as {brief:TaskBriefView|null};
   if(controller.signal.aborted)return;
   if(!data.brief&&!boundToBrief){setResult({key,brief:null});return}
   if(!data.brief||boundToBrief&&(data.brief.snapshotId!==brief.snapshotId||data.brief.job.id!==brief.job.id)||
     paperId&&!data.brief.records.some(r=>r.paperId===paperId&&r.selected))throw Error();
   setResult({key,brief:data.brief});
  }).catch(()=>{if(!controller.signal.aborted)setResult({key,failed:true})});
  return ()=>controller.abort();
 },[requested,key,query,boundToBrief,brief.snapshotId,brief.job.id,paperId]);
 useEffect(()=>{if(paperId){panel.current?.scrollIntoView({block:'start'});panel.current?.focus({preventScroll:true})}},[paperId]);
 const records=evidence?.records.filter(r=>r.abstractText&&(!paperId||r.paperId===paperId&&r.selected)).slice(0,6)||[];
 const saved=evidence||(boundToBrief?brief:null);
 const title=(evidence||brief).records.find(r=>r.paperId===paperId)?.title||(locale==='zh'?'本篇论文':'This paper');
 const zh=locale==='zh';
 const showSearch=!paperId&&!!brief.searchWindows?.length;
 const noSelection=showSearch&&brief.summary.metrics?.recommended===0;
 const content=<>
  {overview&&<p>{overview}</p>}
  {!paperId&&saved?.scope.description&&<p><MathText>{saved.scope.description}</MathText></p>}
  {paperId&&!boundToBrief&&<p>{zh?'依据来自这篇论文入选时的快报。':'Evidence comes from the edition that selected this paper.'}</p>}
  {showSearch?<SearchWindows brief={brief} zh={zh}/>:!paperId&&brief.plan&&<dl>{(['days','months','years'] as const).map((h,i)=><div key={h}><dt>{(zh?['近期进展','方法与假设','基础文献']:['Recent progress','Methods & assumptions','Foundations'])[i]}</dt><dd>{brief.plan![h].join(' · ')}</dd></div>)}</dl>}
  {!paperId&&brief.coverage.bounded&&<p>{locale==='zh'?`保存了 ${brief.coverage.capturedCount} 篇材料的依据摘录；任务计数包含其他候选。`:`Evidence is retained for ${brief.coverage.capturedCount} materials; task counts include other candidates.`}</p>}
  {busy&&<p role="status">{locale==='zh'?'正在读取保存的依据…':'Loading saved evidence…'}</p>}
  {error&&<p role="alert">{locale==='zh'?'依据暂未载入。':'Evidence could not be loaded.'}<button type="button" onClick={requestEvidence}>{locale==='zh'?'重试':'Retry'}</button></p>}
  {paperId&&(unavailable||evidence&&!records.length)&&<p role="status">{locale==='zh'?'未找到这篇论文入选时保存的摘要原文，无法展示对应依据。请打开论文核对。':'No captured abstract is available for this paper. Open the paper to check the source.'}{paperId&&onRead&&<button type="button" onClick={()=>onRead(paperId)}>{locale==='zh'?'打开论文':'Open paper'} →</button>}</p>}
  {records.map(r=><article key={r.canonicalId}><h4><MathText inline>{r.title}</MathText></h4><p>{demo?(locale==='zh'?'原文短摘录 · 演示材料':'Short source excerpt · demo'):(locale==='zh'?'摘要原文（简报保存时）· 不代表全文核验':'Original abstract at capture · not full-text verification')}{r.abstractTruncated?(locale==='zh'?' · 摘要已截取':' · Abstract truncated'):''}</p><blockquote><MathText>{r.abstractText}</MathText></blockquote>{r.review&&<p><strong>{locale==='zh'?'适用边界与待核对：':'Limits & checks: '}</strong><MathText>{locale==='zh'?r.review.limitationsZh:r.review.limitationsEn}</MathText></p>}{/^https?:\/\//i.test(r.url)&&<a href={r.url} target="_blank" rel="noreferrer">{locale==='zh'?'打开论文来源':'Open original source'} ↗</a>}{r.paperId&&onRead&&<button type="button" onClick={()=>onRead(r.paperId!)}>{locale==='zh'?'阅读这篇论文与笔记':'Read this paper & take notes'} →</button>}</article>)}
 </>;
 const setPanel=(node:HTMLElement|null)=>{panel.current=node};
 return paperId
  ? <section ref={setPanel} tabIndex={-1} className="pi-task-brief-evidence pi-paper-abstract-evidence" aria-label={(zh?'摘要依据：':'Abstract evidence: ')+title}>{content}</section>
  : <details className="pi-task-brief-evidence" open={noSelection||undefined} onToggle={event=>{
     if(event.currentTarget.open&&(!showSearch||brief.coverage.capturedCount))requestEvidence();
    }}>
     <summary>{noSelection?(zh?'本期检索词与筛选记录':'Search terms and screening for this edition'):(zh?'本期选文依据':'How this edition was selected')}{!noSelection&&brief.searchWindows?.some(w=>w.failedQueries)&&
       <span className="pi-partial-queries">{zh?' · 部分检索未完成':' · Incomplete coverage'}</span>}</summary>
     {content}
    </details>;
}
