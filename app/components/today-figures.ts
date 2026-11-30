import {useEffect,useState} from 'react';
import type {PaperFigure} from '../../lib/paper-figure';
import {workspaceFetch} from '../../lib/workspace-request';

export function useTodayCovers(spaceId:string,paperIds:string[]){
 const idsKey=JSON.stringify([...new Set(paperIds)].sort());
 const [loaded,setLoaded]=useState<{spaceId:string;idsKey:string;covers:Record<string,PaperFigure>}>();
 useEffect(()=>{
  const ids=JSON.parse(idsKey) as string[];
  if(!ids.length)return;
  const abort=new AbortController();
  const params=new URLSearchParams({spaceId});
  for(const id of ids)params.append('coverId',id);
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(5000)]);
  void workspaceFetch('/api/library-thumbnail?'+params,{signal})
   .then(async response=>{
    if(!response.ok)return;
    const data=await response.json() as {covers?:Record<string,PaperFigure>};
    return data.covers;
   })
   .catch(()=>undefined)
   .then(covers=>{
    if(!abort.signal.aborted)setLoaded({spaceId,idsKey,covers:covers||{}});
   });
  return()=>abort.abort();
 },[spaceId,idsKey]);
 const current=loaded?.spaceId===spaceId&&loaded.idsKey===idsKey?loaded:undefined;
 return {covers:current?.covers,ready:idsKey==='[]'||Boolean(current)};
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
