import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { similarityGroups,type SimilarityMap,type SimilarityPaper } from '../../lib/library-similarity';
import { similarityLayout } from '../../lib/similarity-layout';
import { GraphPaperChoice } from './graph-paper-choice';
import { MathText } from './math-text';
import type { RouteSelection } from './use-route-selection';
import './similarity-network.css';

const colors=['#327d92','#99622e','#715da1','#498368','#a65d78','#4979a5'];
const mobileQuery='(max-width: 700px)';
const mobileSnapshot=()=>window.matchMedia(mobileQuery).matches;
function watchMobile(callback:()=>void){
  const media=window.matchMedia(mobileQuery);
  media.addEventListener('change',callback);
  return ()=>media.removeEventListener('change',callback);
}
function sourceLink(url:string|undefined){return url&&/^https?:\/\//i.test(url)?url:undefined;}

export function SimilarityNetwork({map,locale,selectedId,onSelect,onOrigin,onOpen,selection,notice,active=true,paperAction}:{
  map:SimilarityMap;locale:'zh'|'en';selectedId:string;onSelect:(id:string)=>void;
  onOrigin:(paper:SimilarityPaper)=>void;onOpen:(id:string)=>void;selection?:RouteSelection;notice?:string;active?:boolean;paperAction?:(paper:SimilarityPaper)=>ReactNode;
}){
  const zh=locale==='zh',t=(cn:string,en:string)=>zh?cn:en;
  const mobile=useSyncExternalStore(watchMobile,mobileSnapshot,()=>false);
  const [view,setView]=useState<'map'|'list'|null>(null);
  const [expanded,setExpanded]=useState(false);
  const [section,setSection]=useState<'similar'|'prior'|'derivative'>('similar');
  const [basis,setBasis]=useState('all'),[year,setYear]=useState(''),[ownership,setOwnership]=useState('all'),[sort,setSort]=useState('score');
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=dialog.current;
    if(expanded&&active&&mobile&&!el?.open)el?.showModal();
    if((!expanded||!active||!mobile)&&el?.open)el.close();
  },[expanded,active,mobile]);
  const groups=useMemo(()=>similarityGroups(map),[map]);
  const layout=useMemo(()=>similarityLayout(map,groups),[map,groups]);
  const position=new Map(layout.map(n=>[n.paper.id,n]));
  const connections=new Map(map.edges.flatMap(e=>e.from===map.origin.id?[[e.to,e] as const]:e.to===map.origin.id?[[e.from,e] as const]:[]));
  const years=[...new Set(map.papers.map(p=>p.year).filter(Boolean))].sort().reverse();
  const displayed=map.papers.filter(p=>{
    const e=connections.get(p.id);
    return (!year||p.year===year)&&(ownership==='all'||(ownership==='external')===Boolean(p.external))&&
      (basis==='all'||(basis==='reference'?Boolean(e?.references||e?.explanationZh):Boolean(e?.citing)));
  });
  if(sort==='recent')displayed.sort((a,b)=>b.year.localeCompare(a.year)||a.title.localeCompare(b.title));
  const visible=new Set([map.origin.id,...displayed.map(p=>p.id)]);
  const selected=visible.has(selectedId)?position.get(selectedId)?.paper||map.origin:map.origin;
  const connection=connections.get(selected.id);
  const detail=<section className="pi-similarity-detail" aria-label={t('相似关系详情','Similarity details')}>
    <p className="sim-kicker">{selected.id===map.origin.id?t('当前起点','Starting paper'):t('与起点的相似依据','Why these papers are similar')}</p>
    {(expanded||selected.id!==map.origin.id)&&<h3><MathText inline>{selected.title}</MathText></h3>}
    <p className="sim-meta">{[selected.year,selected.authors].filter(Boolean).join(' · ')}</p>
    {connection&&<>
      <p className="sim-basis">{(zh?connection.explanationZh:connection.explanationEn)||[
        connection.references?t('共享 '+connection.references+' 篇参考文献',connection.references+' shared references'):'',
        connection.citing?t('被 '+connection.citing+' 篇相同论文引用',connection.citing+' common citing papers'):''].filter(Boolean).join(' · ')}</p>
      <p className="sim-meta">{connection.source}</p>
      {(['reference','citation'] as const).map(kind=>{
        const items=connection.evidence?.filter(e=>e.kind===kind)||[];
        return items.length>0&&<details key={kind} className="sim-evidence"><summary>{kind==='reference'?t('两篇都引用了','Both papers cite'):t('同时引用这两篇的论文','Papers citing both')}</summary>
          <ul>{items.map(item=><li key={item.canonicalId}>{sourceLink(item.url)?<a href={item.url} target="_blank" rel="noreferrer"><MathText inline>{item.title}</MathText></a>:<MathText inline>{item.title}</MathText>}</li>)}</ul></details>;
      })}
      {!connection.evidence?.length&&!!connection.examples?.length&&<details className="sim-evidence"><summary>{t('共同文献','Shared literature')}</summary><ul>{connection.examples.map(title=><li key={title}>{title}</li>)}</ul></details>}
    </>}
    <div className="sim-actions">{!selected.external&&<>
      <button type="button" onClick={()=>onOpen(selected.id)}>{t('阅读论文','Read paper')}</button>
      {selected.id!==map.origin.id&&<button type="button" onClick={()=>onOrigin(selected)}>{t('以此为起点','Explore from here')}</button>}
      <GraphPaperChoice paper={selected} selection={selection} locale={locale}/>
    </>}
    {sourceLink(selected.url)&&<a href={selected.url} target="_blank" rel="noreferrer">{t('打开来源','Open source')}</a>}</div>
    {paperAction?.(selected)}
  </section>;
  const canvas=<div className="pi-similarity-canvas" data-small={map.papers.length<=2} aria-label={t('相似关系图','Similarity map')}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {map.edges.map(e=>{
        const a=position.get(e.from),b=position.get(e.to);
        if(!a||!b||!visible.has(e.from)||!visible.has(e.to))return null;
        const path=selected.id!==map.origin.id&&[e.from,e.to].includes(selected.id)&&[e.from,e.to].includes(map.origin.id);
        return <line key={e.from+'|'+e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={path?'is-focused':''} strokeWidth={(path?2:1)+e.weight*3} vectorEffect="non-scaling-stroke"/>;
      })}
    </svg>
    {layout.filter(n=>visible.has(n.paper.id)).map(n=>{
      const p=n.paper,pivot=p.id===map.origin.id,label=pivot||p.id===selected.id||n.representative||displayed.length<=3;
      const surname=p.authors.split(/,| et al/)[0]?.trim().split(/\s+/).pop();
      return <button type="button" key={p.id} className="pi-similarity-node" data-pivot={pivot}
        style={{left:n.x+'%',top:n.y+'%',color:pivot?'#204574':colors[n.group%colors.length]}} aria-pressed={selected.id===p.id} aria-label={p.title} title={p.title} onClick={()=>onSelect(p.id)}>
        <i aria-hidden="true"/>{label&&<span>{surname?[surname,p.year].filter(Boolean).join(' · '):p.title}</span>}
      </button>;
    })}
  </div>;
  const listMode=mobile||view==='list';
  const works=section==='similar'?[]:map.reading?.[section]||[];
  return <section className="pi-similarity-network" aria-label={t('相似论文网络','Similar paper network')}>
    <header className="sim-origin"><div><p className="sim-kicker">{t('起点论文','Origin paper')}</p><h2><MathText inline>{map.origin.title}</MathText></h2></div>
      {map.origin.year&&<span>{map.origin.year}</span>}</header>
    <div className="sim-tabs" aria-label={t('探索文献','Explore literature')}>
      <button type="button" aria-pressed={section==='similar'} onClick={()=>setSection('similar')}>{t('相似论文','Similar papers')} <small>{map.papers.length}</small></button>
      {map.reading&&(['prior','derivative'] as const).map(key=><button type="button" key={key} aria-pressed={section===key} onClick={()=>setSection(key)}>
        {key==='prior'?t('共同基础文献','Shared foundations'):t('共同后续研究','Shared follow-up')} <small>{map.reading![key].length}</small></button>)}
    </div>
    {section!=='similar'?<section className="sim-reading">
      <p>{section==='prior'?t('多篇图中论文共同引用的研究。','Studies referenced by multiple papers in this graph.'):t('同时引用多篇图中论文的后续研究。','Studies that cite multiple papers in this graph.')} {t('已核对 '+(map.reading?.profileCount||0)+' 篇的引用记录。','Based on '+(map.reading?.profileCount||0)+' citation profiles.')}</p>
      {works.length===0?<p>{t('当前记录中还没有符合条件的论文。','No matching papers in the current records.')}</p>:<ul>{works.map(w=><li key={w.canonicalId}>
        {sourceLink(w.url)?<a href={w.url} target="_blank" rel="noreferrer"><MathText inline>{w.title}</MathText></a>:<MathText inline>{w.title}</MathText>}
        <details><summary>{t('关联 '+w.paperIds.length+' 篇',w.paperIds.length+' linked papers')}</summary>
          {w.paperIds.map(id=>{const p=position.get(id)?.paper;return p&&<button key={id} type="button" onClick={()=>{setBasis('all');setYear('');setOwnership('all');setSection('similar');onSelect(id);}}>{p.title}</button>;})}</details>
      </li>)}</ul>}
    </section>:<>
      {notice&&<p className="sim-coverage">{notice}</p>}
      {map.papers.length>0&&<div className="sim-tools">
        {map.papers.length>1&&<label>{t('依据','Evidence')}<select value={basis} onChange={e=>setBasis(e.target.value)}><option value="all">{t('全部依据','All evidence')}</option><option value="reference">{t('共同参考文献','Shared references')}</option><option value="citation">{t('共同施引论文','Co-citations')}</option></select></label>}
        {years.length>1&&<label>{t('年份','Year')}<select value={year} onChange={e=>setYear(e.target.value)}><option value="">{t('全部年份','All years')}</option>{years.map(y=><option key={y}>{y}</option>)}</select></label>}
        {map.papers.some(p=>p.external)&&<label>{t('范围','Scope')}<select value={ownership} onChange={e=>setOwnership(e.target.value)}><option value="all">{t('所有论文','All papers')}</option><option value="library">{t('已收录','In collection')}</option><option value="external">{t('外部论文','External papers')}</option></select></label>}
        {listMode&&years.length>1&&<label>{t('排序','Order')}<select value={sort} onChange={e=>setSort(e.target.value)}><option value="score">{t('相似优先','Most similar')}</option><option value="recent">{t('最新优先','Newest first')}</option></select></label>}
        <button type="button" onClick={()=>mobile?setExpanded(true):setView(listMode?'map':'list')}>{mobile?t('展开图谱','Expand map'):listMode?t('查看图谱','Show graph'):t('查看列表','Show list')}</button>
      </div>}
      {map.papers.length===0?detail:displayed.length===0?<p className="sim-empty">{t('当前筛选没有匹配论文。','No matching papers.')} <button type="button" onClick={()=>{setYear('');setBasis('all');setOwnership('all');}}>{t('清除筛选','Clear filters')}</button></p>:
      <div className="sim-workbench"><div className="sim-visual">
        {listMode?<ul className="sim-ranked">{displayed.map(p=><Fragment key={p.id}><li><button type="button" aria-label={p.title} aria-pressed={p.id===selected.id} onClick={()=>onSelect(p.id)}>
          <b aria-hidden="true" style={{background:colors[(position.get(p.id)?.group||0)%colors.length]}}/><span><MathText inline>{p.title}</MathText></span><small>{p.year}</small></button></li>{mobile&&p.id===selected.id&&!expanded&&<li>{detail}</li>}</Fragment>)}</ul>:<>{canvas}
          {displayed.length>1&&<p className="pi-similarity-legend">{t('同色节点属于同一组。连线越粗，共同文献的证据越强。','Colors identify related groups. Thicker links indicate stronger shared evidence.')}</p>}</>}
      </div>{(!mobile||selected.id===map.origin.id)&&detail}</div>}
      {expanded&&mobile&&<dialog ref={dialog} className="sim-map-dialog" aria-label={t('相似关系图','Similarity map')} onClose={()=>setExpanded(false)}>
        <header><strong>{t('相似关系图','Similarity map')}</strong><button type="button" onClick={()=>dialog.current?.close()}>{t('关闭','Close')}</button></header>{canvas}{detail}
      </dialog>}
    </>}
  </section>;
}
