'use client';
import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
type Page<T>={papers:T[];total:number;offset:number;nextOffset:number|null;counts:{total:number;inbox:number;accepted:number;dismissed:number}};
export function useLibrarySearch<T>({spaceId,enabled,q,filter,stage,inbox,sort,tag,collection='',refresh,catalogVersion,catalogTotal,page,onPage}:{spaceId:string;enabled:boolean;q:string;filter:string;stage:string;inbox:string;sort:string;tag:string;collection?:string;refresh:string;catalogVersion?:string;catalogTotal?:number;page?:number;onPage?:(page:number)=>void}) {
 const key=JSON.stringify([spaceId,q.trim(),filter,stage,inbox,sort,tag,collection]);
 const [position,setPosition]=useState({key,offset:0}),[result,setResult]=useState<{key:string;data:Page<T>;countsPending?:boolean}|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState<string|null>(null),[retry,setRetry]=useState(0);
 const sequence=useRef(0);
 const openSpace=useRef<string|null>(null);
 const controlled=page!==undefined,onPageOffset=Math.max(0,((page||1)-1)*60);
 const offset=controlled?onPageOffset:position.key===key?position.offset:0;
 const readKey=JSON.stringify([key,offset]),error=failed===readKey;
 useEffect(()=>{
  const version=++sequence.current;
  if(!enabled){openSpace.current=null;return}
  // An opening link already carries a complete query. Keep debouncing edits.
  const opening=openSpace.current!==spaceId;
  openSpace.current=spaceId;
  const abort=new AbortController();
  const timer=setTimeout(()=>{
   setBusy(true);setFailed(null);
   workspaceFetch('/api/library/search?'+new URLSearchParams({spaceId,q,filter,stage,inbox,sort,tag,offset:String(offset),...(collection?{collection}:{})}),{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(20000)])})
    .then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<Page<T>>})
    .then(data=>{if(!abort.signal.aborted&&sequence.current===version){if(!Array.isArray(data.papers)||!Number.isSafeInteger(data.total)||data.offset!==offset)throw Error();setResult({key,data})}})
    .catch(()=>{if(!abort.signal.aborted&&sequence.current===version)setFailed(readKey)})
    .finally(()=>{if(!abort.signal.aborted&&sequence.current===version)setBusy(false)});
  },opening?0:180);
  return()=>{clearTimeout(timer);abort.abort()};
 },[enabled,spaceId,q,filter,stage,inbox,sort,tag,collection,key,offset,refresh,retry,readKey]);
 const data=result?.key===key?result.data:null;
 const countsPending=result?.key===key&&!!result.countsPending;
 // The monitor and the library open independently. Record the first
 // snapshot without repeating the same search. If the totals disagree,
 // recheck once, even when the monitor was the faster response.
 const observed=useRef<{spaceId:string;version:string;checking:boolean}|null>(null);
 const total=data?.counts?.total;
 useEffect(()=>{
  if(!enabled||catalogVersion===undefined){observed.current=null;return}
  const before=observed.current?.spaceId===spaceId?observed.current:null;
  if(before && before.version!==catalogVersion){
   observed.current={spaceId,version:catalogVersion,checking:false};
   setRetry(n=>n+1);
   return;
  }
  const snapshot=observed.current=before??{spaceId,version:catalogVersion,checking:true};
  if(!snapshot.checking||countsPending||(!error&&total===undefined))return;
  snapshot.checking=false;
  if(!error && catalogTotal!==undefined && total!==catalogTotal)setRetry(n=>n+1);
 },[enabled,spaceId,catalogVersion,catalogTotal,total,countsPending,error]);
 function confirmEntry(){
  // A confirmed paper can already exist or fall outside the current filters.
  // Keep readable rows, but retire totals and reads from before confirmation.
  sequence.current++;
  setResult(current=>current?{...current,countsPending:true}:null);
  setFailed(null);
  setRetry(n=>n+1);
 }
 return {data,countsPending,confirmEntry,busy:busy||enabled&&(countsPending||!data||data.offset!==offset)&&!error,error,offset,setOffset:(offset:number)=>controlled?onPage?.(Math.floor(Math.max(0,offset)/60)+1):setPosition({key,offset}),retry:()=>setRetry(n=>n+1)};
}
