import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {SimilarityPaper} from '../../lib/library-similarity';
import {useSavedRead} from './use-saved-read';

type Route = {id:string;titleZh:string;titleEn:string};
function decodeRoutes(value:unknown) {
  const result=value as {routes:Route[]};
  if(!Array.isArray(result?.routes))throw Error('Invalid routes');
  return result.routes;
}
type Props = {spaceId:string;originId:string;paper:SimilarityPaper;locale:'zh'|'en'};
export function GraphCandidateAction(props:Props) {
  if(props.paper.external)return null;
  return <CandidatePicker key={JSON.stringify([props.spaceId,props.originId,props.paper.id])} {...props}/>;
}
function CandidatePicker({spaceId,originId,paper,locale}:Props){
  const zh=locale==='zh';
  const [open,setOpen]=useState(false),[track,setTrack]=useState(''),[busy,setBusy]=useState(false);
  const [status,setStatus]=useState<'saved'|'decided'|'stale'|'error'|null>(null);
  const controller=useRef<AbortController|null>(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const url='/api/research-workbook?'+new URLSearchParams({spaceId,routes:'1'});
  const routes=useSavedRead(url,url,decodeRoutes,open);
  async function nominate(){
    if(!track||controller.current)return;
    const request=new AbortController();controller.current=request;setBusy(true);setStatus(null);
    try{
      const response=await workspaceFetch('/api/paper-discovery',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'library-candidate',spaceId,paperId:originId,id:paper.id,trackId:track}),
        signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])});
      if(response.status===409){if(!request.signal.aborted)setStatus('stale');return;}
      if(!response.ok)throw Error();
      const result=await response.json() as {saved:boolean;paperId:string};
      if(typeof result.saved!=='boolean'||result.paperId!==paper.id)throw Error();
      if(!request.signal.aborted)setStatus(result.saved?'saved':'decided');
    }catch{if(!request.signal.aborted)setStatus('error');}
    finally{if(!request.signal.aborted)setBusy(false);controller.current=null;}
  }
  return <div className="pi-graph-candidate">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{zh?'加入路线候选':'Add as route candidate'}</button>
    {open&&<div className="pi-graph-candidate-form">
      {routes.loading&&<span role="status">{zh?'正在读取路线…':'Loading routes…'}</span>}
      {routes.error&&<button type="button" onClick={routes.reload}>{zh?'重试读取路线':'Retry loading routes'}</button>}
      {routes.data&&(!routes.data.length?<span>{zh?'当前空间还没有研究路线。':'No research routes in this workspace yet.'}</span>:<>
        <select aria-label={zh?'候选所属路线':'Candidate route'} value={track} disabled={busy} onChange={e=>{setTrack(e.target.value);setStatus(null);}}>
          <option value="">{zh?'选择研究路线…':'Choose a research route…'}</option>
          {routes.data.map(r=><option key={r.id} value={r.id}>{zh?r.titleZh:r.titleEn}</option>)}
        </select>
        {(!status||status==='error')&&<button type="button" disabled={busy||!track} onClick={nominate}>{busy?(zh?'正在保存…':'Saving…'):(zh?'确认加入':'Add candidate')}</button>}
      </>)}
      {status&&<span role="status">{{
        saved:zh?'已在这条路线的候选中':'In this route’s candidates',
        decided:zh?'这篇论文已有收录或筛选决定。':'This paper already has a curation decision.',
        stale:zh?'图谱已更新，请重新选择当前结果中的论文。':'The graph has changed. Select a paper from the updated results.',
        error:zh?'保存暂未完成，可以重试。':'Could not save. Please retry.',
      }[status]}</span>}
    </div>}
  </div>;
}
