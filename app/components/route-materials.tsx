'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ResearchTrack, ResearchTrackPaper } from '../../lib/research-map';
import type { LibraryPaper, RouteCandidateDecision } from '../../lib/library-catalog';
import type { GraphRelevance } from '../../lib/graph-task';
import { comparisonEligibilityText } from '../../lib/comparison-eligibility';
import type { RouteMaterialLocation } from '../../lib/workspace-navigation';
import { workspaceFetch } from '../../lib/workspace-request';
import { GraphPaperChoice } from './graph-paper-choice';
import { InterfaceIcon } from './interface-icon';
import { MathText } from './math-text';
import { useSavedRead } from './use-saved-read';
import { useActionDisclosure } from './use-action-disclosure';
import type { RouteSelection } from './use-route-selection';
import './route-materials.css';

type Catalog = { items:LibraryPaper[]; total:number; nextOffset:number|null };
type RouteQuestion = { problemState:{ problem:{ question:string; status:string }|null } };

function decodeCatalog(value:unknown):Catalog {
  const data=value as Catalog;
  if(!Array.isArray(data?.items)||!Number.isInteger(data.total))throw Error('Invalid material list');
  return data;
}

function decodeQuestion(value:unknown):RouteQuestion {
  const data=value as RouteQuestion;
  if(!data?.problemState)throw Error('Invalid research question');
  return data;
}

function reviewedAssessment(paper:LibraryPaper):GraphRelevance|null{
  if(!paper.assessmentJson)return null;
  try{
    return JSON.parse(paper.assessmentJson);
  }catch{return null;}
}

function MaterialActionsMenu({zh,title,children}:{zh:boolean;title:string;children:(close:()=>void)=>ReactNode}){
  const disclosure=useActionDisclosure();
  return <details className="pi-material-menu" {...disclosure.details} onToggle={event=>{
    disclosure.details.onToggle();
    const details=event.currentTarget;
    if(!details.open)return;
    const anchor=details.getBoundingClientRect();
    const height=details.lastElementChild?.getBoundingClientRect().height||0;
    details.toggleAttribute('data-open-up',anchor.bottom+height+4>window.innerHeight&&anchor.top>height+4);
  }}>
    <summary aria-label={(zh?'更多操作：':'More actions: ')+title}><InterfaceIcon name="more" /></summary>
    <div className="pi-action-list">{children(()=>disclosure.close(true))}</div>
  </details>;
}

export function RouteComparisonQuestion({locale,selection,source,showEditor=true}:{
  locale:'zh'|'en';selection:RouteSelection;source?:{spaceId:string;trackId:string};showEditor?:boolean;
}) {
  const zh=locale==='zh';
  const query=source?new URLSearchParams(source).toString():'';
  const {data,error,reload}=useSavedRead(query,query?'/api/research-problem?'+query:'',decodeQuestion,Boolean(source));
  const problem=data?.problemState.problem;
  const question=problem?.status==='active'?problem.question:'';
  const questionEditor=useRef<HTMLDetailsElement>(null);
  const needsQuestion=showEditor&&!selection.value.question;
  useEffect(()=>{if(question)selection.seedQuestion(question,true);},[question,selection]);
  useEffect(()=>{
    if(needsQuestion&&questionEditor.current)questionEditor.current.open=true;
  },[needsQuestion]);

  if(!showEditor)return null;
  return <div className="pi-materials-context">
    {error&&<p className="pi-materials-notice" role="status">{zh?'研究问题暂未载入。':'Could not load the research question.'} <button type="button" onClick={reload}>{zh?'重试':'Retry'}</button></p>}
    <details className="pi-materials-edit-question" ref={questionEditor}>
      <summary>{zh?'本次比较问题':'Comparison question'}</summary>
      <label>{zh?'本次比较问题':'Comparison question'}<textarea maxLength={1000} rows={2}
        value={selection.value.question} onChange={event=>selection.change({...selection.value,question:event.target.value})}
        placeholder={zh?'这些论文要回答什么问题？':'What should these papers help you answer?'} /></label>
    </details>
  </div>;
}

export function RouteMaterials({spaceId,track,locale,selection,location,active,onLocation,onRead,onRelations,onLibrary,onSaved,relationPaperIds,onDeactivate,curationBusy,demo}:{
  spaceId:string;track:ResearchTrack;locale:'zh'|'en';selection:RouteSelection;location:RouteMaterialLocation;active:boolean;
  onLocation:(patch:RouteMaterialLocation,history:'push'|'replace')=>void;
  onRead:(id:string)=>void;onRelations:(id:string)=>void;relationPaperIds:Map<string,string>;
  onLibrary:()=>void;onSaved:()=>void;
  onDeactivate:(paper:ResearchTrackPaper)=>void;curationBusy:boolean;demo:boolean;
}){
  const zh=locale==='zh';
  const query=location.materialQuery||'';
  const [settledQuery,setSettledQuery]=useState(query);
  useEffect(()=>{
    const timer=setTimeout(()=>setSettledQuery(query),180);
    return ()=>clearTimeout(timer);
  },[query]);
  const page=location.materialPage||1;
  const group=location.materialGroup||'';
  const groupLabels={all:zh?'全部材料':'All materials',backbone:zh?'路线主干':'Route papers',supplement:zh?'补充材料':'Supplementary',pending:zh?'候选论文':'Candidates'};
  const groups=['all','backbone','supplement','pending'] as const;
  const url='/api/library-catalog?'+new URLSearchParams({spaceId,trackId:track.id,view:'route-materials',q:settledQuery,group,offset:String((page-1)*24)});
  const paperIds=track.papers.map(paper=>paper.id).join(',');
  const {data,dataUrl,error,loading,reload}=useSavedRead(
    `${spaceId}:${track.id}:${paperIds}:${track.pendingEvidenceCount}:${track.automaticEvidencePendingCount||0}`,url,decodeCatalog,active);
  const result=dataUrl===url&&settledQuery===query?data:null;
  const byCanonical=new Map(track.papers.map(paper=>[paper.canonicalId.toLowerCase(),paper]));
  const [saving,setSaving]=useState('');
  const [saveError,setSaveError]=useState('');
  const [saveNotice,setSaveNotice]=useState('');
  const candidateTab=useRef<HTMLButtonElement>(null);
  const save=async(paper:LibraryPaper,choice:{decision:RouteCandidateDecision}|{status:'included'|'excluded';category:string})=>{
    setSaving(paper.id);setSaveError('');setSaveNotice('');
    try{
      const response=await workspaceFetch('/api/library-catalog',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({spaceId,trackId:track.id,paperId:paper.id,...choice})});
      if(response.status===409){
        reload();onSaved();
        setSaveNotice(zh?'候选状态已更新。':'Candidate status changed.');
        return;
      }
      if(!response.ok)throw Error('Could not save material');
      reload();
      onSaved();
      if(group==='pending'){
        if(page>1&&result?.nextOffset===null&&result.items.length===1)update({materialPage:page-1},'replace');
        candidateTab.current?.focus({preventScroll:true});
      }
      setSaveNotice('decision' in choice?(choice.decision==='backbone'?(zh?'已纳入路线主干。':'Added to the route.'):
        choice.decision==='supplement'?(zh?'已收为补充材料。':'Saved as supplementary material.'):(zh?'已从本路线候选排除。':'Excluded from this route’s candidates.')):'');
    }catch{setSaveError(zh?'材料状态暂未保存，请重试。':'Could not save the paper. Try again.');}
    finally{setSaving('');}
  };

  // Finish the return jump before the next tap. A smooth scroll between
  // pointerdown and pointerup can move the Back button out of reach.
  useLayoutEffect(()=>{
    if(!active||!result||!location.materialPaper)return;
    const resultPaper=result.items.find(item=>item.id===location.materialPaper);
    if(!resultPaper)return;
    document.getElementById('route-material-'+resultPaper.id)?.scrollIntoView({block:'nearest',behavior:'instant'});
  },[active,result,location.materialPaper]);

  const update=(patch:RouteMaterialLocation,history:'push'|'replace')=>onLocation({...patch,materialPaper:undefined},history);
  return <section className="pi-materials-list" aria-label={zh?'路线论文列表':'Route paper list'}>
    <div className="pi-materials-search">
      <InterfaceIcon name="search" />
      <input type="search" aria-label={zh?'搜索路线材料':'Search route materials'} value={query} maxLength={160}
        onChange={event=>update({materialQuery:event.target.value||undefined,materialPage:undefined},'replace')}
        placeholder={zh?'搜索标题、作者或摘要':'Search title, author, or abstract'} />
    </div>
    <div className="pi-materials-filters">
      <div className="pi-materials-groups" role="group" aria-label={zh?'材料范围':'Material scope'}>
        {groups.filter(item=>item!=='pending'||track.pendingEvidenceCount>0||group==='pending').map(item=><button key={item} type="button" aria-pressed={(group||'all')===item}
          ref={item==='pending'?candidateTab:undefined}
          onClick={()=>update({materialGroup:item==='all'?undefined:item,materialPage:undefined},'push')}>
            {groupLabels[item]}{item==='pending'&&<span className="pi-materials-group-count">{group===item&&!query&&result?result.total:track.pendingEvidenceCount}</span>}
          </button>)}
      </div>
      {result&&<p className={group==='pending'&&!query?'v2-sr-only':'pi-materials-count'} role="status">{zh?`${result.total} 篇论文`:`${result.total} papers`}</p>}
    </div>
    {error&&<p className="pi-materials-notice" role="alert">{zh?'路线材料暂未载入。':'Could not load route materials.'} <button type="button" onClick={reload}>{zh?'重试':'Retry'}</button></p>}
    {saveError&&<p className="pi-materials-notice" role="alert">{saveError}</p>}
    {saveNotice&&<p className="pi-materials-save-notice" role="status">{saveNotice}</p>}
    {!result&&!error&&(loading||settledQuery!==query)&&<p className="pi-materials-notice" role="status">{zh?'正在载入论文…':'Loading papers…'}</p>}
    {result&&<>
      {!result.items.length&&<div className="pi-materials-empty">
        <strong>{query?(zh?'没有匹配的论文':'No matching papers'):group==='pending'?(zh?'这条路线暂无候选论文':'No candidates on this route'):
          group==='supplement'?(zh?'暂无已收录的补充材料':'No supplementary material yet'):
          group?(zh?'此分类暂无材料':'No papers in this group'):(zh?'这条路线还没有材料':'No materials on this route yet')}</strong>
        {!query&&group==='supplement'&&<p>{zh?'可收录相关方法、背景或跨路线参考。':'Save related methods, background, or cross-route references.'}</p>}
        <div>{query&&<button type="button" onClick={()=>update({materialQuery:undefined,materialPage:undefined},'replace')}>{zh?'清除搜索':'Clear search'}</button>}
        {!query&&group==='supplement'&&!location.materialSearch&&<button type="button" onClick={onLibrary}>{zh?'从论文库补充':'Add from the library'}</button>}
        {group&&group!=='supplement'&&<button type="button" onClick={()=>update({materialGroup:undefined,materialPage:undefined},'push')}>{zh?'查看全部材料':'Show all materials'}</button>}
        {page>1&&<button type="button" onClick={()=>update({materialPage:undefined},'push')}>{zh?'返回第一页':'Back to first page'}</button>}</div>
      </div>}
      <ul className="pi-materials-results">{result.items.map((paper,index)=>{
        const canonical=paper.canonicalId.toLowerCase();
        const routePaper=byCanonical.get(canonical);
        const relationshipId=relationPaperIds.get(canonical);
        const assessment=reviewedAssessment(paper);
        const reason=(zh?paper.proposalRationaleZh:paper.proposalRationaleEn)||(zh?routePaper?.rationaleZh:routePaper?.rationaleEn)||(zh?assessment?.reasonZh:assessment?.reasonEn);
        const waiting=Boolean(paper.automaticReviewPending);
        const groupStart=group==='pending'&&(index===0||Boolean(result.items[index-1].automaticReviewPending)!==waiting);
        const canManage=!demo&&(group==='pending'||(routePaper?routePaper.provenance!=='user_confirmed':!paper.routeOnly));
        const selected=selection.value.papers.some(item=>item.canonicalId.toLowerCase()===canonical);
        const source=/^https?:\/\//i.test(paper.url)?paper.url:paper.doi?`https://doi.org/${encodeURI(paper.doi)}`:'';
        const read=()=>{onLocation({materialPaper:paper.id},'replace');onRead(paper.id);};
        return <Fragment key={paper.id}>
        {groupStart&&<li className="pi-material-group-heading">
          <strong>{waiting?(zh?'待后台复核':'Queued for background review'):(zh?'可选参考':'Optional references')}</strong>
          <span>{waiting?(zh?'证据通过后自动收录':'Added after evidence review'):(zh?'按相关性排序':'Sorted by relevance')}</span>
        </li>}
        <li id={'route-material-'+paper.id} className="pi-material-row" data-selected={selected}>
          <div className="pi-material-main">
            <h3>{!paper.routeOnly?<button type="button" onClick={read}><MathText inline>{paper.title}</MathText></button>:
              source?<a href={source} target="_blank" rel="noreferrer"><MathText inline>{paper.title}</MathText> ↗</a>:<MathText inline>{paper.title}</MathText>}</h3>
            <p className="pi-material-authors">{[paper.venue,paper.publishedAt?.slice(0,4),paper.authors].filter(Boolean).join(' · ')}</p>
            {reason&&<p className="pi-material-reason"><MathText inline>{reason}</MathText></p>}
            {assessment?.quote&&<details className="pi-material-details"><summary>{zh?'摘要依据':'Abstract evidence'}</summary><blockquote><MathText>{assessment.quote}</MathText></blockquote><p>{zh?assessment.limitationZh:assessment.limitationEn}</p></details>}
          </div>
          <div className="pi-material-actions">
            {(paper.comparisonEligibility==='eligible'||selected)&&<GraphPaperChoice paper={paper} locale={locale} selection={selection} compact/>}
            {(relationshipId||canManage)&&<MaterialActionsMenu zh={zh} title={paper.title}>{close=><>
              {relationshipId&&<button type="button" onClick={()=>{close();onLocation({materialPaper:paper.id},'replace');onRelations(relationshipId);}}>
                {zh?'查看论文关系':'View paper relations'}</button>}
              {canManage&&(group==='pending'?<>
                <button type="button" disabled={Boolean(saving)} onClick={()=>{close();void save(paper,{decision:'backbone'})}}>{zh?'纳入主干':'Add to route'}</button>
                <button type="button" disabled={Boolean(saving)} onClick={()=>{close();void save(paper,{decision:'supplement'})}}>{zh?'收为补充':'Save as supplementary'}</button>
                <button type="button" disabled={Boolean(saving)} onClick={()=>{close();void save(paper,{decision:'exclude'})}}>{zh?'不纳入本路线':'Exclude from this route'}</button>
              </>:routePaper?<button type="button" disabled={curationBusy} onClick={()=>{close();onDeactivate(routePaper)}}>{zh?'从本路线移除':'Remove from this route'}</button>:<>
                <select aria-label={zh?'归类并加入文献集合':'Classify and add to collection'} disabled={Boolean(saving)} value={paper.membership==='included'?paper.category||'related':''} onChange={event=>{close();if(event.target.value)void save(paper,{status:'included',category:event.target.value});}}>
                  <option value="">{zh?'收为补充材料…':'Save as supplementary…'}</option>
                  <option value="related">{zh?'相关研究':'Related work'}</option><option value="method">{zh?'方法':'Method'}</option>
                  <option value="background">{zh?'背景':'Background'}</option><option value="evidence">{zh?'待核对证据':'Evidence to examine'}</option>
                </select>
                <button type="button" disabled={Boolean(saving)||paper.membership==='excluded'} onClick={()=>{close();void save(paper,{status:'excluded',category:paper.category||'related'})}}>{zh?'从集合排除':'Exclude from collection'}</button>
              </>)}
              {paper.comparisonEligibility!=='eligible'&&<small>{comparisonEligibilityText(paper.comparisonEligibility,zh)}</small>}
            </>}</MaterialActionsMenu>}
          </div>
        </li></Fragment>;
      })}</ul>
      {(page>1||result.nextOffset!==null)&&<nav className="pi-materials-pages" aria-label={zh?'路线材料分页':'Route material pages'}>
        <button type="button" disabled={page<2} onClick={()=>update({materialPage:page-1},'push')}>{zh?'上一页':'Previous'}</button>
        <span>{page} / {Math.max(1,Math.ceil(result.total/24))}</span>
        <button type="button" disabled={result.nextOffset===null} onClick={()=>update({materialPage:page+1},'push')}>{zh?'下一页':'Next'}</button>
      </nav>}
    </>}
  </section>;
}
