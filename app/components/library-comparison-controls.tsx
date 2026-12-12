import {MathText} from "./math-text";
import {InterfaceIcon} from "./interface-icon";
import {plainMathText} from "../../lib/math-text";
import {useEffect,useEffectEvent,useState} from 'react';
import { workspaceFetch as fetch } from '../../lib/workspace-request';
import type {RouteSelection} from './use-route-selection';

type Route={id:string;titleZh:string;titleEn:string;question:string};
export function LibraryComparisonControls({spaceId,trackId,locale,selection,onTrack,onResearch,graph=false}:{spaceId:string;trackId:string;locale:'zh'|'en';selection:RouteSelection;onTrack:(id:string)=>void;onResearch:()=>void;graph?:boolean}){
  const zh=locale==='zh';
  const [remote,setRemote]=useState<{spaceId:string;routes:Route[];failed:boolean}>({spaceId:'',routes:[],failed:false});
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    fetch('/api/research-workbook?'+new URLSearchParams({spaceId,routes:'1'}),{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(20000)])})
      .then(async response=>{const data=await response.json() as {spaceId:string;routes:Route[]};if(!response.ok||data.spaceId!==spaceId||!Array.isArray(data.routes))throw Error();return data.routes;})
      .then(routes=>{if(!abort.signal.aborted)setRemote({spaceId,routes,failed:false});})
      .catch(()=>{if(!abort.signal.aborted)setRemote({spaceId,routes:[],failed:true});});
    return()=>abort.abort();
  },[spaceId,retry]);
  const loaded=remote.spaceId===spaceId&&!remote.failed;
  const route=loaded?remote.routes.find(route=>route.id===trackId):undefined;
  const seed = useEffectEvent((question:string)=>selection.seedQuestion(question,true));
  useEffect(()=>{if(route?.question)seed(route.question);},[spaceId,trackId,route?.question]);
  return <section className="pi-library-comparison" aria-label={graph?(zh?'从图谱开始比较':'Compare from the graph'):(zh?'从论文库开始比较':'Compare from the library')}>
    <div className="pi-library-task-heading">
      <span className="pi-library-compare-mark"><InterfaceIcon name="synthesis"/></span>
      <div><strong>{zh?'比较选材':'Compare papers'}</strong><p>{trackId
        ?(graph?(zh?'从图谱中选择 2–3 篇论文':'Select 2–3 papers in the graph'):(zh?'勾选列表中的 2–3 篇论文':'Select 2–3 papers from the list'))
        :(zh?'先选路线，再选 2–3 篇论文':'Choose a route, then select 2–3 papers')}</p></div>
    </div>
    <label className="pi-library-route-select"><span className="v2-sr-only">{zh?'比较所属路线':'Comparison route'}</span>
      <select value={trackId} disabled={!loaded||!remote.routes.length} onChange={event=>onTrack(event.target.value)}>
        <option value="">{zh?'选择研究路线…':'Choose a research route…'}</option>
        {trackId&&!route&&<option value={trackId}>{zh?'当前路线暂未载入':'Current route unavailable'}</option>}
        {loaded&&remote.routes.map(item=><option key={item.id} value={item.id}>{plainMathText(zh?item.titleZh:item.titleEn)}</option>)}
      </select>
    </label>
    {remote.spaceId===spaceId&&remote.failed?<p className="pi-library-route-status" role="alert">{zh?'路线暂未载入，搜索和已有选择仍保留。':'Routes could not load. Search and selections are preserved.'}<button type="button" onClick={()=>setRetry(n=>n+1)}>{zh?'重试加载路线':'Retry routes'}</button></p>:loaded&&!remote.routes.length?<p className="pi-library-route-status">{zh?'先建立一条研究路线，即可把比较保存在对应问题下。':'Create a route to save a comparison under its research question.'}<button type="button" onClick={onResearch}>{zh?'前往研究路线':'Open research routes'}</button></p>:!loaded?<p className="pi-library-route-status" role="status">{zh?'正在读取研究路线…':'Loading research routes…'}</p>:null}
    {route&&<details key={trackId}>
      <summary><strong>{zh?'比较问题':'Comparison question'}</strong>
        <span className="pi-library-question-preview"><MathText inline>{selection.value.question||(zh?'填写比较问题':'Set a question')}</MathText></span>
      </summary>
      <label className="pi-library-comparison-question"><span className="v2-sr-only">{zh?'本次比较问题':'Comparison question'}</span>
        <textarea value={selection.value.question} maxLength={1000} onChange={event=>selection.change({...selection.value,question:event.target.value})}
          placeholder={zh?'输入要用这些论文核对的具体问题':'What should these papers help you check?'}/>
      </label>
    </details>}
  </section>;
}
