import { useEffect, useRef, useState } from 'react';
import { partitionOriginNeighbors, type GraphOrigin } from '../../lib/graph-origin-search';
import type { LibrarySimilaritySnapshot, SimilarityMap, SimilarityPaper } from '../../lib/library-similarity';
import { citationSourceHref } from '../../lib/library-graph';
import { useSavedRead } from './use-saved-read';
import { MathText } from './math-text';
import './graph-origin-tools.css';

function decodeOrigins(value: unknown) {
  const result = value as { papers: GraphOrigin[] };
  if (!Array.isArray(result?.papers) || result.papers.some(p=>!p?.id || !p.title)) throw Error('Invalid origin results');
  return result.papers;
}

function decodeNeighbors(value: unknown) {
  const result = value as LibrarySimilaritySnapshot;
  if (!result?.map?.origin?.id || !Array.isArray(result.map.papers)) throw Error('Invalid graph projection');
  return result.map;
}

export function GraphOriginTools({spaceId, originId, similar, locale, comparing, onChoose, onCompare}: {
  spaceId: string; originId: string; similar: boolean; locale: 'zh'|'en'; comparing: boolean;
  onChoose: (id:string)=>void; onCompare: (id:string)=>void;
}) {
  const zh = locale==='zh';
  const [action,setAction] = useState<'origin'|'compare'|null>(null);
  const [query,setQuery] = useState(''), [term,setTerm] = useState('');
  const trigger = useRef<HTMLButtonElement|null>(null), input = useRef<HTMLInputElement|null>(null);
  useEffect(()=>{if(action)input.current?.focus({preventScroll:true});},[action]);
  useEffect(()=>{
    const timer=setTimeout(()=>setTerm(query.trim()),220);
    return ()=>clearTimeout(timer);
  }, [query]);
  const searching = Boolean(action && term.length>=2 && query.trim()===term);
  const url = '/api/library/search?'+new URLSearchParams({spaceId,purpose:'graph-origin',q:term});
  const results = useSavedRead(url,url,decodeOrigins,searching);
  const papers = (results.data||[]).filter(p=>p.id!==originId);
  const close = () => {setAction(null);setTerm('');setQuery('');trigger.current?.focus({preventScroll:true});};
  const toggle = (next: typeof action, button: HTMLButtonElement) => {
    if (action===next) {close();return;}
    trigger.current=button;setAction(next);setTerm('');setQuery('');
  };
  return <div className="pi-origin-tools">
    <div className="pi-origin-triggers">
      <button type="button" aria-expanded={action==='origin'} onClick={event=>toggle('origin',event.currentTarget)}>{zh?'更换起点':'Change origin'}</button>
      {similar&&<button type="button" aria-expanded={action==='compare'} onClick={event=>toggle('compare',event.currentTarget)}>{comparing?(zh?'更换第二起点':'Change second origin'):(zh?'双起点比较':'Compare two origins')}</button>}
    </div>
    {action&&<section className="pi-origin-search">
      <label>{action==='compare'?(zh?'选择第二篇起点论文':'Choose a second origin'):(zh?'选择起点论文':'Choose an origin paper')}
        <input ref={input} type="search" value={query} maxLength={240} autoComplete="off"
          onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();close();}}}
          placeholder={zh?'在本库搜标题、DOI 或 arXiv 编号':'Search by title, DOI or arXiv ID'} onChange={event=>setQuery(event.target.value)} />
      </label>
      {searching && results.error && <p role="alert">{zh?'搜索暂未完成。':'Library search could not finish.'} <button type="button" onClick={results.reload}>{zh?'重试':'Retry'}</button></p>}
      {query.trim().length>=2 && (!searching || results.loading) && <p role="status">{zh?'正在查找…':'Searching…'}</p>}
      {searching && results.data && !results.loading && !papers.length && <p role="status">{zh?'没有找到其他匹配的库内论文。':'No other matching papers in this library.'}</p>}
      {searching && papers.length>0 && <ul>{papers.map(paper=><li key={paper.id}><button type="button" onClick={()=>{
        close();if(action==='compare')onCompare(paper.id);else onChoose(paper.id);
      }}><MathText inline>{paper.title}</MathText><small>{[paper.year,paper.authors].filter(Boolean).join(' · ')}</small></button></li>)}</ul>}
    </section>}
  </div>;
}

export function DualOriginComparison({spaceId, first, secondId, locale, onOpen, onClose}: {
  spaceId:string; first:SimilarityMap|null; secondId:string; locale:'zh'|'en'; onOpen:(id:string)=>void; onClose:()=>void;
}) {
  const zh = locale==='zh';
  const url = '/api/library-graph?'+new URLSearchParams({spaceId,paperId:secondId,mode:'similarity'});
  const read = useSavedRead(url,url,decodeNeighbors,true,true);
  const second = read.data?.origin.id===secondId?read.data:null;
  const groups = first && second ? partitionOriginNeighbors(first,second):null;
  const renderGroup = (title: string, papers: SimilarityPaper[]) => <section className="pi-origin-group">
    <h4>{title} <span>{papers.length}</span></h4>
    {papers.length>0 ? <ul>{papers.map(p=><li key={p.id}>{p.external
      ? (citationSourceHref(p)?<a href={citationSourceHref(p)} target="_blank" rel="noreferrer"><MathText inline>{p.title}</MathText></a>:<MathText inline>{p.title}</MathText>)
      : <button type="button" onClick={()=>onOpen(p.id)}><MathText inline>{p.title}</MathText></button>}</li>)}</ul>
    : <p>{zh?'当前结果中没有论文。':'No papers in this set.'}</p>}
  </section>;
  return <section className="pi-origin-comparison" aria-label={zh?'双起点比较结果':'Two-origin results'}>
    <header><h3>{zh?'双起点比较':'Two-origin comparison'}</h3><button type="button" onClick={onClose}>{zh?'返回单起点':'Back to single origin'}</button></header>
    {read.loading && <p role="status">{zh?'正在读取第二篇论文的相似关系…':'Loading the second neighborhood…'}</p>}
    {read.error && <p role="alert">{zh?'第二篇论文的图谱暂不可用。':'The second graph is unavailable.'} <button type="button" onClick={read.reload}>{zh?'重试':'Retry'}</button></p>}
    {first && second && groups && <>
      <div className="pi-origin-pair">{[first.origin,second.origin].map((p,i)=><div key={p.id}><span>{i===0?(zh?'起点 A':'Origin A'):(zh?'起点 B':'Origin B')}</span><button type="button" onClick={()=>onOpen(p.id)}><MathText inline>{p.title}</MathText></button></div>)}</div>
      <p>{zh?'比较两张图谱各自展示的相似论文，每个起点最多 12 篇。':'Compares the visible neighbors of each origin, up to 12 papers per graph.'}</p>
      {renderGroup(zh?'两者共有':'In both graphs',groups.shared)}
      <div className="pi-origin-sides">{renderGroup(zh?'仅出现在 A 的结果中':'Only in the results for A',groups.firstOnly)}{renderGroup(zh?'仅出现在 B 的结果中':'Only in the results for B',groups.secondOnly)}</div>
    </>}
  </section>;
}
