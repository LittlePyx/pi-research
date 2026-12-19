import {workbookLookup} from './workbook-lookup';
import {workspaceFetch} from './workspace-request';

export class WorkspaceDraftChanged extends Error {}
export type DraftCheck={local:boolean; previous?:string};

export type SavedReadFailure = 'timeout' | 'unavailable' | 'access' | 'missing' | 'invalid' | 'cancelled';
export class SavedReadError extends Error {
  constructor(public kind:SavedReadFailure,public retryAfterMs?:number){super(kind);this.name='SavedReadError'}
}
function retryDelay(response:Response) {
  const value=response.headers?.get('Retry-After');
  if(!value)return undefined;
  const ms=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-Date.now();
  return Number.isFinite(ms)?Math.max(0,ms):undefined;
}

export type SlowWorkspaceRead = (retry?: () => void) => void;
type StartupRead = { onSlow?: SlowWorkspaceRead; startedAt?: number; listGraceMs?: number; sameBrowser?: () => boolean };

// A stalled first access check may use its existing retry sooner. Keep
// the full allowance for a slow connection, a backgrounded page or a
// response making progress. Never start two requests in parallel.
function canRetryAccessSooner() {
  try {
    if (document.hidden || !navigator.onLine) return false;
    const link = (navigator as Navigator & {connection?: {saveData?:boolean; effectiveType?:string}}).connection;
    if (link?.saveData || /^(?:slow-)?[23]g$/.test(link?.effectiveType || "")) return false;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return !!nav && nav.responseStart > 0 && nav.responseStart <= 2500;
  } catch { return false; }
}

type FirstAttempt = (signal: AbortSignal) => Promise<Response> | undefined;
declare global {
  interface Window {
    __piStartupClaimed?: boolean;
    __piClaimFields?: () => string | undefined;
    __piFirstVisit?: {
      active(): boolean;
      localDraft?: {at:number; offer():boolean; shown():boolean};
      retainDraft?(target: HTMLElement, lost: () => void): boolean;
      startedAt?: number;
      listGraceMs?: number;
      listStarted?: number;
      takeList?(stamp: string,signal:AbortSignal): Promise<Response> | undefined;
      take(id: string | undefined, signal: AbortSignal): Promise<Response> | undefined;
    };
  }
}

async function readAttempt<T>(url:string,decode:(value:unknown)=>T,signal:AbortSignal,init:RequestInit,decodeGone?:(value:unknown)=>T,first?:FirstAttempt,startup?:StartupRead):Promise<T>{
  if(signal.aborted)throw new SavedReadError('cancelled');
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout> | undefined;
  let cancel=()=>{}, expire=()=>{};
  let soft:ReturnType<typeof setTimeout> | undefined;
  let hint:ReturnType<typeof setTimeout> | undefined;
  let waiting=true, shown=false;
  const received=()=>{
    waiting=false;
    clearTimeout(soft);clearTimeout(hint);
    if(shown){shown=false;startup?.onSlow?.()}
  };
  const stopped=new Promise<never>((_,reject)=>{
    cancel=()=>{controller.abort();reject(new SavedReadError('cancelled'))};
    signal.addEventListener('abort',cancel,{once:true});
    expire=()=>{
      if (controller.signal.aborted) return;
      reject(new SavedReadError('timeout'));
      controller.abort();
    };
    timer=setTimeout(expire,20000);
  });
  try{
    const work=(async()=>{
      let response:Response;
      try{
        const early = first?.(controller.signal);
        if (startup) {
          // A pending request may have been waiting since before hydration.
          // Charge that time only when we adopt this exact request. If the
          // headers are already here, the promise settles before the timer.
          const start = early && startup.startedAt;
          const spent = typeof start === "number" && Number.isFinite(start) && start >= 0
            ? Math.max(0,performance.now()-start) : 0;
          if(startup.onSlow)hint=setTimeout(()=>{
            if(!waiting || controller.signal.aborted)return;
            shown=true;
            startup.onSlow?.(()=>{if(waiting)expire()});
          },Math.max(0,4000-spent));
          // A returning browser can now send the list before the old start
          // time. Keep at most one backoff interval of that head start to
          // accept a late header. Body stalls and hard limits are unchanged.
          const grace = Math.min(500,Math.max(0,startup.listGraceMs || 0));
          soft=setTimeout(()=>{if(waiting && canRetryAccessSooner())expire()},Math.max(0,8000-spent+grace));
        }
        response=await (early ?? workspaceFetch(url,{...init,cache:'no-store',signal:controller.signal}));
      }
      catch{throw new SavedReadError('unavailable')}
      if (controller.signal.aborted) throw new SavedReadError('cancelled');
      received();
      if(!response.ok){
        const status=response.status;
        // 412 is an identity mismatch. A locked or missing session is 401.
        // A transient 403 must leave the draft available for a guarded retry.
        if ((status===412 || status===401) && new Headers(init.headers).has('X-Pi-Draft-Check'))
          throw new WorkspaceDraftChanged();
        if(status===410&&decodeGone)return decodeGone(await response.json());
        if(status===408||status===429||status>=500)throw new SavedReadError('unavailable',retryDelay(response));
        throw new SavedReadError([401,403].includes(status)?'access':[404,410].includes(status)?'missing':'invalid');
      }
      let value:unknown;
      // A 200 can arrive before any data, or a transfer can stop partway.
      // Only the first startup read gets an idle timer. Each actual chunk
      // restarts it, without extending the original total deadline.
      const body=startup && response.body;
      if (body && typeof response.clone==='function' && typeof body.getReader==='function' && !body.locked && !response.bodyUsed && typeof TextDecoder==='function') {
        const progress=()=>{
          if(controller.signal.aborted)return;
          clearTimeout(soft);
          soft=setTimeout(()=>{if(canRetryAccessSooner())expire()},8000);
        };
        // Reading a slow native fetch stream directly can leave Chromium
        // reporting the completed request as aborted. Consume the copy and
        // release the other branch immediately so it never queues the list.
        const reader=response.clone().body!.getReader();
        void response.body?.cancel().catch(()=>{});
        const stop=()=>{void reader.cancel().catch(()=>{})};
        const utf8=new TextDecoder();
        let json="";
        controller.signal.addEventListener("abort",stop,{once:true});
        progress();
        try{
          for (;;) {
            const {done,value:chunk}=await reader.read();
            if (done) break;
            if (chunk.byteLength) progress();
            json+=utf8.decode(chunk,{stream:true});
          }
          json+=utf8.decode();
        }catch{throw new SavedReadError(controller.signal.aborted?'cancelled':'unavailable')}
        finally{
          controller.signal.removeEventListener("abort",stop);
          reader.releaseLock();
        }
        if(controller.signal.aborted)throw new SavedReadError('cancelled');
        // A completed but malformed payload cannot be fixed by pretending
        // the network failed. Keep it out of the connection retry path.
        try{value=JSON.parse(json)}catch{throw new SavedReadError('invalid')}
      } else {
        try{value=await response.json()}catch{throw new SavedReadError('invalid')}
      }
      if(controller.signal.aborted)throw new SavedReadError('cancelled');
      return decode(value);
    })();
    return await Promise.race([work,stopped]);
  }finally{
    clearTimeout(timer);received();
    signal.removeEventListener('abort',cancel);
  }
}
/** Saved GETs have a deadline even when fetch ignores cancellation. */
async function readWithRetry<T>(url:string,decode:(value:unknown)=>T,signal:AbortSignal,retryTransient:boolean,init:RequestInit,decodeGone?:(value:unknown)=>T,first?:FirstAttempt,startup?:StartupRead):Promise<T>{
  const delays=retryTransient?[500,1500]:[];
  for(let attempt=0;;attempt++){
    if(attempt>0 && startup?.sameBrowser && !startup.sameBrowser())throw new WorkspaceDraftChanged();
    try{return await readAttempt(url,decode,signal,init,decodeGone,attempt===0?first:undefined,attempt===0?startup:undefined)}
    catch(error){
      if(signal.aborted||attempt>=delays.length||!(error instanceof SavedReadError)
        ||(error.kind!=='unavailable'&&error.kind!=='timeout')||(error.kind==='timeout'&&attempt>0))throw error;
      const delay=Math.max(delays[attempt],error.retryAfterMs||0);
      if(delay>10000)throw error;
      await new Promise<void>((resolve,reject)=>{
        const cancel=()=>{clearTimeout(timer);reject(new SavedReadError('cancelled'))};
        const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},delay);
        signal.addEventListener('abort',cancel,{once:true});
      });
    }
  }
}
export function readSavedJson<T>(url:string,decode:(value:unknown)=>T,signal:AbortSignal,retryTransient=false,decodeGone?:(value:unknown)=>T){
  return readWithRetry(url,decode,signal,retryTransient,{method:'GET'},decodeGone);
}

// These POSTs only look up existing work. The question stays in the body.
// Creation, saving and generation never go through the retry loop.
export function readComparisonStatus<T>(
  input:Parameters<typeof workbookLookup>[0] & {mode:'eligibility'|'intent'},
  decode:(value:unknown)=>T,signal:AbortSignal
){
  const [url,init]=workbookLookup(input,signal);
  return readWithRetry(url,decode,signal,true,init);
}

// Initializing reads the current binding. Explicit login, logout and account changes use separate requests.
export function readWorkspaceInitialization<T>(legacyWorkspaceId:string|undefined,decode:(value:unknown)=>T,signal:AbortSignal,includeSpaces=false,draft?:DraftCheck,onSlow?:SlowWorkspaceRead,sameBrowser?:()=>boolean){
  // Only attempt zero may adopt the same navigation's pending response.
  // HTTP errors, parsing, cancellation, access checks and retries stay unchanged.
  // A late module can finish its readiness check after this very call.
  // Don't let it start a second initialization, including on a revisit.
  if (typeof window !== "undefined") window.__piStartupClaimed=true;
  const pending = typeof window === "undefined" ? undefined : window.__piFirstVisit;
  const checked=(value:unknown)=>{
    if(sameBrowser && !sameBrowser())throw new WorkspaceDraftChanged();
    return decode(value);
  };
  return readWithRetry('/api/workspace-session',checked,signal,true,{
    method:'POST',headers:{'Content-Type':'application/json','X-Pi-Local-Draft':draft?.local || pending?.localDraft ? '1' : 'empty',
      ...(draft?.previous ? {'X-Pi-Draft-Check':draft.previous} : {})},body:JSON.stringify({action:'initialize',legacyWorkspaceId,...(includeSpaces && !pending ? {includeSpaces:true} : {})}),
  },undefined,pending ? stop => pending.take(legacyWorkspaceId,stop) : undefined,{startedAt:pending?.startedAt,onSlow,sameBrowser});
}
// A manual list retry consumes the same retry slot. It never repeats the
// session request or an action such as creating or restoring a space.
export function readWorkspaceList<T>(decode:(value:unknown)=>T,signal:AbortSignal,slowList?:SlowWorkspaceRead,listGraceMs=0,draftCheck?:string,visit?:Window["__piFirstVisit"]){
  const first = draftCheck && visit?.takeList ? (signal:AbortSignal)=>{
    const early=visit.takeList?.(draftCheck,signal);
    // A new space in another tab requires a fresh, fully mounted read.
    return early?.then(response=>response.status===204 && !signal.aborted
      ? workspaceFetch('/api/spaces',{method:'GET',headers:{'X-Pi-Draft-Check':draftCheck},cache:'no-store',signal})
      : response);
  } : undefined;
  return readWithRetry('/api/spaces',decode,signal,true,{method:'GET',...(draftCheck ? {headers:{'X-Pi-Draft-Check':draftCheck}} : {})},undefined,first,{onSlow:slowList,listGraceMs,startedAt:visit?.listStarted});
}
export function savedReadFailure(error:unknown):SavedReadFailure{return error instanceof SavedReadError?error.kind:'unavailable'}

// A paper link needs just its own library record, not the full monitor.
// A bounded retry is only for reads. Library imports and note mutations
// never pass through this path, including after a successful save.
export function readSavedPaper<Paper extends {id: string}>(spaceId:string, paperId:string, signal?:AbortSignal) {
  const budget = AbortSignal.timeout(30_000);
  const url = "/api/monitor?" + new URLSearchParams({spaceId,paperId,view:"paper"});
  return readSavedJson(url, value => {
    const monitor = (value as {monitor?:{resolvedPaperId?:string;historyPapers?:Paper[];papers?:Paper[]}} | null)?.monitor;
    const target = monitor?.resolvedPaperId || paperId;
    const paper = monitor?.historyPapers?.find(row=>row.id===target) || monitor?.papers?.find(row=>row.id===target);
    if (!paper) throw new SavedReadError("missing");
    return paper;
  }, signal ? AbortSignal.any([signal,budget]) : budget, true);
}
