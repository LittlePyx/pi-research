import {useEffect,useState} from 'react';
import type {ComparisonMaterial} from '../../lib/comparison-eligibility';
import {readSavedJson,readComparisonStatus,SavedReadError} from '../../lib/saved-read';
import type {RouteOverview} from '../../lib/route-overview';
import type {GraphTaskContext} from '../../lib/graph-task';
import {comparisonInputKey,readComparisonInput} from '../../lib/comparison-input';
import {comparisonLocation,readComparisonLocation} from '../../lib/workbook-continuation';

/** Only expose a response that belongs to the currently selected workspace and route. */
export function useComparisonTask(userId:string,spaceId:string,trackId:string,selection:GraphTaskContext,enabled=true){
  const [remote,setRemote]=useState<{scope:string;value:RouteOverview|null;failed:boolean}>({scope:'',value:null,failed:false});
  const [retry,setRetry]=useState(0);
  const scope=JSON.stringify([userId,spaceId,trackId,retry]);
  const intentKey=JSON.stringify([scope,selection.question,selection.papers.map(p=>p.canonicalId.toLowerCase())]);
  const [intent,setIntent]=useState<{key:string;id:string|null;failed:boolean}>({key:'',id:null,failed:false});
  useEffect(()=>{
    if(!enabled||!trackId)return;
    const abort=new AbortController();
    readSavedJson('/api/research-workbook?'+new URLSearchParams({spaceId,trackId,overview:'1'}),value=>{
      const overview=(value as {overview?:RouteOverview}|null)?.overview;
      if(!overview || overview.spaceId!==spaceId || overview.trackId!==trackId || !Array.isArray(overview.comparisons))
        throw new SavedReadError('invalid');
      return overview;
    },abort.signal,true)
      .then(value=>{if(!abort.signal.aborted)setRemote({scope,value,failed:false});})
      .catch(()=>{if(!abort.signal.aborted)setRemote({scope,value:null,failed:true});});
    return()=>abort.abort();
  },[spaceId,trackId,scope,enabled]);
  useEffect(()=>{
    const [,question,canonicalIds]=JSON.parse(intentKey) as [string,string,string[]];
    if(!enabled||!trackId||canonicalIds.length<2)return;
    const abort=new AbortController();
    let frame:number|undefined;
    const read=()=>{
      readComparisonStatus({spaceId,trackId,mode:'intent',canonicalIds,focus:question},value=>{
        const data=value as {spaceId:string;trackId:string;matching?:{id:string}|null}|null;
        if(!data || data.spaceId!==spaceId || data.trackId!==trackId ||
          (data.matching!==null && (typeof data.matching?.id!=='string' || !data.matching.id.trim())))
          throw new SavedReadError('invalid');
        return data.matching;
      },abort.signal)
        .then(match=>{if(!abort.signal.aborted)setIntent({key:intentKey,id:match?.id||null,failed:false});})
        .catch(()=>{if(!abort.signal.aborted)setIntent({key:intentKey,id:null,failed:true});});
    };
    // Do not launch a deferred lookup from the old page during a reload.
    const timer=setTimeout(()=>{frame=requestAnimationFrame(read)},200);
    return()=>{clearTimeout(timer);if(frame!==undefined)cancelAnimationFrame(frame);abort.abort();};
  },[spaceId,trackId,intentKey,enabled]);
  const materialKey=JSON.stringify([scope,selection.papers.map(p=>p.canonicalId.toLowerCase())]);
  const [materialsRemote,setMaterialsRemote]=useState<{key:string;materials:ComparisonMaterial[];failed:boolean}>({key:'',materials:[],failed:false});
  useEffect(()=>{
    const [,canonicalIds]=JSON.parse(materialKey) as [string,string[]];
    if(!enabled||!canonicalIds.length)return;
    const abort=new AbortController();
    readComparisonStatus({spaceId,trackId,mode:'eligibility',canonicalIds},value=>{
      const data=value as {spaceId:string;trackId:string;materials:ComparisonMaterial[]}|null;
      if(!data || data.spaceId!==spaceId || data.trackId!==trackId || !Array.isArray(data.materials) ||
        !data.materials.every(item=>typeof item?.canonicalId==='string' && typeof item.eligibility==='string'))
        throw new SavedReadError('invalid');
      return data.materials;
    },abort.signal)
      .then(materials=>{if(!abort.signal.aborted)setMaterialsRemote({key:materialKey,materials,failed:false});})
      .catch(()=>{if(!abort.signal.aborted)setMaterialsRemote({key:materialKey,materials:[],failed:true});});
    return()=>abort.abort();
  },[spaceId,trackId,materialKey,enabled]);
  const draft=readComparisonInput(comparisonInputKey(userId,spaceId,trackId),spaceId);
  const overview=remote.scope===scope?remote.value:null;
  const remembered=comparisonLocation(readComparisonLocation(userId,spaceId,trackId),spaceId)?.workbook;
  const continuation=remembered?.id===trackId?[...(overview?.comparisons||[]),...(overview?.savedJudgment?[overview.savedJudgment]:[])].find(item=>item.id===remembered.workbookId)||overview?.comparisons[0]:overview?.comparisons[0];
  return {materials:materialsRemote.key===materialKey?materialsRemote.materials:[],materialsReady:materialsRemote.key===materialKey&&!materialsRemote.failed,materialsFailed:materialsRemote.key===materialKey&&materialsRemote.failed,draft,overview,continuation,failed:remote.scope===scope&&remote.failed,retry:()=>setRetry(n=>n+1),matching:intent.key===intentKey?intent.id:null,intentReady:intent.key===intentKey&&!intent.failed,intentFailed:intent.key===intentKey&&intent.failed};
}
