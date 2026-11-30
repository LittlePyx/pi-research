"use client";

import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {ExternalPaper,ExternalStatus} from '../../lib/external-paper-discovery';
import type {LibrarySimilaritySnapshot,SimilarityPaper} from '../../lib/library-similarity';
import type {RouteSelection} from './use-route-selection';
import {SimilarityNetwork} from './similarity-network';
import './external-paper-discovery.css';

type DiscoveryResult={papers:ExternalPaper[];status:ExternalStatus;checkedAt:number;originTitle:string;tracks:{id:string;zh:string;en:string}[]};
type Visit={id:string;result:DiscoveryResult};
type EvidenceView=LibrarySimilaritySnapshot & {references:number;citations:number;status:ExternalStatus|'sampled'|'partial'};
type Props={spaceId:string;paperId:string;locale:'zh'|'en';onOpen:(id:string)=>void;onOrigin:(p:SimilarityPaper)=>void;selection?:RouteSelection;onShowEvidence:(shown:boolean)=>void};
const hints:Record<Exclude<ExternalStatus,'ready'>,[string,string]>={
  empty:['Semantic Scholar 暂未推荐其他论文。','Semantic Scholar has no recommendations for this paper yet.'],
  missing_id:['这篇论文缺少可供查询的 DOI、arXiv 或 Semantic Scholar 编号。','This paper needs a DOI, arXiv ID or Semantic Scholar ID for lookup.'],
  unindexed:['Semantic Scholar 尚未收录这篇论文的推荐结果。','Semantic Scholar has no indexed recommendations for this paper.'],
  busy:['正在获取推荐结果，请稍后再试。','Recommendations are being fetched. Try again shortly.'],
  limited:['来源已达查询限额，稍后可以再试。','The source has reached its query limit. Try again later.'],
  unavailable:['暂时无法连接推荐来源，稍后可以再试。','The recommendation source is temporarily unavailable.'],
};

export function ExternalPaperDiscovery(props:Props){
  return <DiscoveryBrowser key={props.spaceId+':'+props.paperId} {...props}/>;
}

function DiscoveryBrowser({spaceId,paperId,locale,onOpen,onOrigin,selection,onShowEvidence}:Props){
  const zh=locale==='zh', [visits,setVisits]=useState<Visit[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const [selected,setSelected]=useState(''),[track,setTrack]=useState(''),[receipt,setReceipt]=useState<{saved:boolean;paperId:string}|null>(null);
  const [evidence,setEvidence]=useState<EvidenceView|null>(null),[peer,setPeer]=useState('');
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  const current=visits.at(-1),data=current?.result;
  function resetSelection(){setSelected('');setTrack('');setReceipt(null);setError(false);}
  async function post<T>(body:Record<string,string>,apply:(value:T)=>void){
    request.current?.abort();const controller=new AbortController();request.current=controller;
    setBusy(true);setError(false);
    try{
      const response=await workspaceFetch('/api/paper-discovery',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({spaceId,paperId,...body}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(40_000)])});
      if(!response.ok)throw Error();
      const result=await response.json() as T;
      if(!controller.signal.aborted)apply(result);
    }catch{if(!controller.signal.aborted)setError(true);}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  function explore(externalId:string){
    void post<DiscoveryResult>({action:'discover',externalId},result=>{
      resetSelection();setVisits(prev=>[...(prev.at(-1)?.id===externalId?prev.slice(0,-1):prev),{id:externalId,result}]);
    });
  }
  function readEvidence(){
    void post<EvidenceView>({action:'evidence',externalId:current!.id,id:selected},result=>{setPeer('');setEvidence(result);onShowEvidence(true);});
  }
  if(evidence){
    const status=evidence.status;
    const message=status==='sampled'?(zh?'每个方向取前 50 条记录，来源还有更多。':'The source has more records beyond the first 50 in each direction.'):
      status==='partial'?(zh?'本次仅成功获取一个方向的记录。':'Only one citation direction refreshed successfully.'):
      status==='empty'?(zh?'来源暂未提供引用记录。':'The source has no citation records yet.'):
      status==='ready'?'':hints[status][zh?0:1];
    const cases=zh?`已读到 ${evidence.references} 篇参考文献、${evidence.citations} 篇引用它的论文。已与 ${evidence.scanned} 篇馆藏论文比对。`:
      `${evidence.references} references and ${evidence.citations} citing papers. Compared with ${evidence.scanned} library profiles.`;
    return <section className="pi-external-evidence" aria-label={zh?'外部论文的共同文献图谱':'Shared-literature graph for external paper'}>
      <div className="pi-external-evidence-nav"><button type="button" onClick={()=>{request.current?.abort();setBusy(false);setEvidence(null);setError(false);onShowEvidence(false);}}>{zh?'返回外部推荐':'Back to recommendations'}</button>
        {['busy','partial','limited','unavailable'].includes(status)&&<button type="button" disabled={busy} onClick={readEvidence}>{zh?'重新查询记录':'Retry citation lookup'}</button>}</div>
      {busy&&<p role="status">{zh?'正在查询引用记录…':'Looking up citation records…'}</p>}
      {error&&<p role="alert">{zh?'本次查询未完成，已载入的图谱仍可查看。':'Lookup did not finish. The loaded graph is still available.'}</p>}
      <SimilarityNetwork map={evidence.map} locale={locale} selectedId={peer} onSelect={setPeer} selection={selection} onOrigin={onOrigin} onOpen={onOpen}
        notice={[message,cases].filter(Boolean).join(' ')}/>
    </section>;
  }
  return <section className="pi-external-discovery" aria-label={zh?'图谱外部推荐':'External paper recommendations'}>
    <header><div><h3>{zh?'拓展到外部论文':'Explore beyond the library'}</h3>
      <p>{zh?'Semantic Scholar 根据中心论文推荐相关研究，也可用于引用较少的新论文。':'Semantic Scholar suggests related research, including for papers with few citations.'}</p></div>
      {!data&&<button type="button" disabled={busy} onClick={()=>explore('')}>{zh?'查找外部论文':'Find external papers'}</button>}</header>
    {busy&&<p role="status">{zh?'正在处理…':'Working…'}</p>}
    {error&&<p role="alert">{zh?'请求未完成。请稍后重试。':'The request could not finish. Please retry.'}</p>}
    {data&&<>
      <div className="pi-external-origin">{visits.length>1&&<button type="button" disabled={busy}
        onClick={()=>{setVisits(list=>list.slice(0,-1));resetSelection();}}>{zh?'上一中心':'Previous origin'}</button>}
        <span>{zh?'推荐依据':'Recommendations for'} <strong>{data.originTitle}</strong></span></div>
      {data.status!=='ready'&&<p role="status">{hints[data.status][zh?0:1]} {['busy','limited','unavailable'].includes(data.status)&&
        <button type="button" disabled={busy} onClick={()=>explore(current!.id)}>{zh?'重新查询':'Retry lookup'}</button>}</p>}
      {data.papers.length>0&&<><p className="pi-external-meta">{zh?'按来源推荐顺序排列':'Ranked by the provider'} · {data.papers.length} {zh?'篇':'papers'}
        {data.checkedAt>0&&<> · {new Date(data.checkedAt).toLocaleDateString(zh?'zh-CN':'en-US')}</>}</p>
        <ul>{data.papers.map(p=><li key={p.id}>
          <button type="button" className="pi-ext-title" aria-expanded={selected===p.id} onClick={()=>{if(busy)return;setSelected(selected===p.id?'':p.id);setReceipt(null);setTrack('');}}>
            <span>{p.title}</span><small>{[p.venue,p.year].filter(Boolean).join(' · ')}</small></button>
          {selected===p.id&&<div className="pi-ext-details">{p.authors&&<p>{p.authors}</p>}
            <div><a href={p.url} target="_blank" rel="noreferrer">{zh?'查看原文':'Open source'}</a>
              <button type="button" disabled={busy} onClick={readEvidence}>{zh?'查看共同文献图谱':'View shared-literature graph'}</button>
              <button type="button" disabled={busy} onClick={()=>explore(p.id)}>{zh?'查找它的外部推荐':'Explore its recommendations'}</button>
            </div>
            {!!data.tracks.length&&!receipt&&<div><select aria-label={zh?'选择研究路线':'Choose research route'} value={track} disabled={busy} onChange={e=>setTrack(e.target.value)}>
              <option value="">{zh?'选择研究路线…':'Choose a route…'}</option>
              {data.tracks.map(t=><option key={t.id} value={t.id}>{zh?t.zh:t.en}</option>)}</select>
              <button type="button" disabled={!track||busy} onClick={()=>void post({action:'candidate',externalId:current!.id,id:p.id,trackId:track},setReceipt)}>
                {zh?'加入路线候选':'Add as route candidate'}</button></div>}
            {receipt&&<p role="status">{receipt.saved?(zh?'已加入路线候选':'Added to route candidates'):(zh?'已有收录或筛选记录':'This paper already has a curation decision')}
              {onOpen&&<button type="button" onClick={()=>onOpen(receipt.paperId)}>{zh?'打开库中论文':'Open in library'}</button>}</p>}
          </div>}
        </li>)}</ul></>}
    </>}
  </section>;
}
