import {readWorkspaceLocation} from './workspace-navigation';
import {workspaceFetch} from './workspace-request';

// A card can unmount while the same paper is opening. Aborting the
// thumbnail then can strand a provider lease. Wait for its headers, never
// pass its response to a different view or skip the new access check.
const pending=new Map<string,Promise<void>>();

export async function requestPaperFigures(query:URLSearchParams,signal:AbortSignal) {
  signal.throwIfAborted();
  const url='/api/paper-figure?'+query;
  const space=query.get('spaceId'),id=query.get('paperId');
  const key=JSON.stringify([space,id,query.get('tier')]);
  const retry=query.has('retry');
  const timeout=AbortSignal.timeout(12000);
  if(!query.has('thumbnail')){
    const cover=!retry&&query.has('gallery')&&pending.get(key);
    if(cover){
      // A slow preview must not hold the gallery indefinitely.
      await new Promise<void>(resolve=>{
        const finish=()=>{
          clearTimeout(timer);
          signal.removeEventListener('abort',finish);
          resolve();
        };
        const timer=setTimeout(finish,1200);
        signal.addEventListener('abort',finish,{once:true});
        void cover.then(finish);
      });
    }
    signal.throwIfAborted();
    return workspaceFetch(url,{signal:AbortSignal.any([signal,timeout]),cache:retry?'reload':'default'});
  }
  const controller=new AbortController();
  const onLeave=()=>{
    const next=readWorkspaceLocation(location.hash);
    if(next.view!=='paper-detail'||next.id!==id||next.space!==space)controller.abort();
    else window.addEventListener('hashchange',onLeave);
  };
  signal.addEventListener('abort',onLeave,{once:true});
  const response=workspaceFetch(url,{signal:AbortSignal.any([controller.signal,timeout]),cache:retry?'reload':'default'});
  const settled=response.then(()=>{},()=>{});
  pending.set(key,settled);
  try{
    const result=await response;
    if(signal.aborted){
      void result.body?.cancel().catch(()=>{});
      signal.throwIfAborted();
    }
    return result;
  }finally{
    signal.removeEventListener('abort',onLeave);
    window.removeEventListener('hashchange',onLeave);
    if(pending.get(key)===settled)pending.delete(key);
  }
}
