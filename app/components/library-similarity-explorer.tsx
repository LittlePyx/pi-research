import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {LibrarySimilaritySnapshot,SimilarityMap,SimilarityPaper} from '../../lib/library-similarity';
import {SimilarityNetwork} from './similarity-network';
import {ExternalPaperDiscovery} from './external-paper-discovery';
import {GraphCandidateAction} from './graph-candidate-action';
import type {RouteSelection} from './use-route-selection';
import {useSavedRead} from './use-saved-read';

const Snapshots=createContext<Map<string,LibrarySimilaritySnapshot>|null>(null);
export function GraphSnapshotCache({children}:{children:ReactNode}){
  const [cache]=useState(()=>new Map<string,LibrarySimilaritySnapshot>());
  return <Snapshots.Provider value={cache}>{children}</Snapshots.Provider>;
}

function similarityResponse(value:unknown):LibrarySimilaritySnapshot {
  const result=value as LibrarySimilaritySnapshot;
  if(!result?.map?.origin?.id||!Array.isArray(result.map.papers)||!Array.isArray(result.map.edges)||!Number.isSafeInteger(result.scanned))throw Error('Invalid similarity projection');
  return result;
}

export function LibrarySimilarityExplorer({spaceId,paperId,locale,selectedId,onSelect,onOpen,onOrigin,selection,onCitations,active,onSnapshot,onExternalFocus}:{
  spaceId:string;paperId:string;locale:'zh'|'en';selectedId:string;onSelect:(id:string)=>void;onOpen:(id:string)=>void;
  onOrigin:(paper:SimilarityPaper)=>void;selection?:RouteSelection;onCitations:()=>void;active:boolean;onSnapshot?:(map:SimilarityMap|null)=>void;onExternalFocus?:(shown:boolean)=>void;
}){
  const zh=locale==='zh',t=(cn:string,en:string)=>zh?cn:en;
  const [externalOrigin,setExternalOrigin]=useState('');
  useEffect(()=>()=>onExternalFocus?.(false),[onExternalFocus]);
  const url='/api/library-graph?'+new URLSearchParams({spaceId,paperId,mode:'similarity'});
  const cache=useContext(Snapshots);
  const read=useSavedRead(url,url,similarityResponse,active,true);
  const denied=read.error==='access'||read.error==='missing';
  const fresh=read.data?.map.origin.id===paperId?read.data:null;
  const result=denied?null:fresh||cache?.get(url);
  useEffect(()=>{
    if(denied){cache?.delete(url);return;}
    if(fresh&&cache){
      cache.delete(url);
      cache.set(url,fresh);
      if(cache.size>16)cache.delete(cache.keys().next().value!);
    }
  },[cache,url,fresh,denied]);
  useEffect(()=>{onSnapshot?.(result?.map??null);},[result,onSnapshot]);
  let notice='';
  if(result){
    if(!result.originHasLinks){
      switch(result.originStatus){
        case 'missing_id': notice=t('起点缺少可查询的论文标识。可更换起点继续探索。','This paper lacks a lookup identifier. Choose another origin to explore.');break;
        case 'error': case 'partial': notice=t('上次查询未取得可比较的引用记录。可重新查询，或查看外部推荐。','The provider returned no usable citation records. Retry the lookup or explore external recommendations.');break;
        case 'empty': notice=t('来源已查询，尚未提供这篇论文的引用记录。','The provider has no citation records for this paper yet.');break;
        default: notice=t('还没有这篇论文的引用记录。可先查询直接引用，或查看外部推荐。','No citation profile has been saved yet. Look up citations or explore external recommendations.');
      }
    }else{
      const coverage=t('已比较 '+result.scanned+' 篇有查询记录的馆藏论文','Compared '+result.scanned+' checked library papers');
      const scope=(result.eligible||0)>result.scanned?t('（共 '+result.eligible+' 篇）',' of '+result.eligible):'';
      notice=coverage+scope+(result.map.papers.length?t('，展示最相关的 '+result.map.papers.length+' 篇。',', showing the top '+result.map.papers.length+'.'):t('，尚未找到至少有两条共同文献依据的论文。','. No pair has two shared citation records yet.'));
    }
  }
  return <>
    {read.loading&&!result&&<p role="status">{t('正在查找共同文献…','Checking shared literature…')}</p>}
    {read.error&&<p role="alert">{denied?t('当前空间无法读取这篇论文。','This paper is unavailable in this space.'):result?t('更新暂未完成，仍显示上次读取的图谱。','Showing the saved graph while the update is unavailable.'):t('相似关系暂未载入。','Similarity links could not load.')} <button type="button" onClick={read.reload}>{t('重试','Retry')}</button></p>}
    {result&&externalOrigin!==url&&<SimilarityNetwork key={result.map.origin.id} map={result.map} locale={locale} selectedId={selectedId} onSelect={onSelect} onOpen={onOpen} onOrigin={onOrigin} selection={selection} active={active} notice={notice}
      paperAction={paper=>!paper.external&&<GraphCandidateAction key={paper.id} spaceId={spaceId} originId={paperId} paper={paper} locale={locale}/>}/>}
    {result&&externalOrigin!==url&&!result.originHasLinks&&result.originStatus!=='missing_id'&&<button type="button" onClick={onCitations}>{t('查看和查询引用','Open citation lookup')}</button>}
    {result&&<ExternalPaperDiscovery key={url} spaceId={spaceId} paperId={paperId} locale={locale} onOpen={onOpen} onOrigin={onOrigin} selection={selection} onShowEvidence={shown=>{setExternalOrigin(shown?url:'');onExternalFocus?.(shown);}}/>}
  </>;
}
