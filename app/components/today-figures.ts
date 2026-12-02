import {useEffect,useState} from 'react';
import type {PaperFigure} from '../../lib/paper-figure';
import {workspaceFetch} from '../../lib/workspace-request';

function useCoverBatch(spaceId:string,paperIds:string[],allowEarlyLookup=false){
 const idsKey=JSON.stringify([...new Set(paperIds)].sort());
 const [slow,setSlow]=useState<{spaceId:string;idsKey:string}>();
 const [loaded,setLoaded]=useState<{spaceId:string;idsKey:string;covers:Record<string,PaperFigure>}>();
 useEffect(()=>{
  const ids=JSON.parse(idsKey) as string[];
  if(!ids.length)return;
  const abort=new AbortController();
  const timer=allowEarlyLookup?setTimeout(()=>setSlow({spaceId,idsKey}),750):undefined;
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(5000)]);
  const fetchBatch=async(batch:string[])=>{
   const params=new URLSearchParams({spaceId});
   for(const id of batch)params.append('coverId',id);
   const response=await workspaceFetch('/api/library-thumbnail?'+params,{signal});
   if(response.ok)return (await response.json() as {covers?:Record<string,PaperFigure>}).covers;
  };
  const requests=[];
  for(let start=0;start<ids.length;start+=40)requests.push(fetchBatch(ids.slice(start,start+40)).catch(()=>undefined));
  void Promise.all(requests).then(parts=>{
   clearTimeout(timer);
   if(!abort.signal.aborted)setLoaded({spaceId,idsKey,covers:Object.assign({},...parts)});
  });
  return()=>{clearTimeout(timer);abort.abort()};
 },[spaceId,idsKey,allowEarlyLookup]);
 const current=loaded?.spaceId===spaceId&&loaded.idsKey===idsKey?loaded:undefined;
 return {covers:current?.covers,ready:idsKey==='[]'||Boolean(current)||(allowEarlyLookup&&slow?.spaceId===spaceId&&slow.idsKey===idsKey)};
}

export function useTodayCovers(spaceId:string,leadId:string|undefined,paperIds:string[]){
 const lead=useCoverBatch(spaceId,leadId?[leadId]:[],true);
 const others=useCoverBatch(spaceId,paperIds.filter(id=>id!==leadId));
 return {covers:{...others.covers,...lead.covers},readyFor:(id:string)=>id===leadId?lead.ready:others.ready};
}

type FigureJob = {signal:AbortSignal;run:()=>Promise<void>};
const pending:FigureJob[]=[];
let active=0;

function startNext(){
 while(active<2&&pending.length){
  const job=pending.shift()!;
  if(job.signal.aborted)continue;
  active++;
  void job.run().finally(()=>{active--;startNext()});
 }
}

export function enqueueTodayFigure(signal:AbortSignal,run:()=>Promise<void>){
 pending.push({signal,run});
 startNext();
}
