import {useLayoutEffect,useRef,useState} from 'react';
import {INLINE_FIGURE_PREFIX,localFigureThumbnailUrl,MAX_INLINE_FIGURE_URL} from '../../lib/paper-source-identity';
import type {PaperFigureResult} from '../../lib/paper-figure';
import type {PaperThumbnail} from '../../lib/paper-thumbnail';
import {workspaceFetch} from '../../lib/workspace-request';

type ThumbnailJob = {failedUrl?:string;retry?:true};
type LoadedThumbnail = {thumbnail:PaperThumbnail;replaces?:string};

function thumbnailFor(figure:PaperFigureResult['figure']|undefined,failedUrl?:string):PaperThumbnail|undefined {
 const url=figure?.url;
 if(!figure||typeof url!=='string'||typeof figure.sourceUrl!=='string')return;
 const local=localFigureThumbnailUrl(url);
 if(!(/^https:\/\//i.test(url)||url.startsWith('/api/library-thumbnail?')||local||
  url.startsWith(INLINE_FIGURE_PREFIX)&&url.length<=MAX_INLINE_FIGURE_URL||
  figure.method==='pdf_crop'&&url.startsWith('data:image/png;base64,')&&url.length<=1_000_000))return;
 const preview=local&&local!==failedUrl?local:url;
 if(preview!==failedUrl)return {...figure,url:preview};
}

export function useLibraryThumbnails(spaceId:string,enabled:boolean,rowsKey:string) {
 const list=useRef<HTMLDivElement>(null);
 const recover=useRef<((paperId:string,url:string)=>void)|null>(null);
 const [loaded,setLoaded]=useState<{spaceId:string;thumbnails:Map<string,LoadedThumbnail>}>(
  ()=>({spaceId,thumbnails:new Map()}),
 );
 // A cached image can fail as soon as the row is painted.
 useLayoutEffect(()=>{
  if(!enabled||!list.current||typeof IntersectionObserver==='undefined')return;
  const abort=new AbortController();
  const nearby=new Set<string>();
  const attempted=new Set<string>();
  const recovering=new Set<string>();
  const running=new Set<string>();
  const pending=new Map<string,ThumbnailJob>();
  const timers=new Set<ReturnType<typeof setTimeout>>();
  let offline=false;

  const request=async(paperId:string,job:ThumbnailJob)=>{
   const {failedUrl}=job;
   const query=new URLSearchParams({spaceId,paperId,thumbnail:'1',v:'12',
    ...(failedUrl?{tier:'open'}:{}),...(job.retry||failedUrl?{retry:'1'}:{})});
   const response=await workspaceFetch('/api/paper-figure?'+query,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])});
   if(!response.ok)return {retryAfterMs:[408,425,429].includes(response.status)||response.status>=500?1500:undefined};
   const result=await response.json() as PaperFigureResult|null;
   for(const figure of [result?.figure,...(Array.isArray(result?.moreFigures)?result.moreFigures:[])]){
    const thumbnail=thumbnailFor(figure,failedUrl);
    if(thumbnail)return {thumbnail};
   }
   if(!result?.pdf)return {retryAfterMs:result?.retryAfterMs};
   const {cropPaperPdf,persistPaperPdfCrop,FigurePdfRetry}=await import('../../lib/paper-pdf-crop');
   const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(25000)]);
   const endpoint='/api/paper-figure?'+new URLSearchParams({spaceId,paperId,pdf:'1',...(failedUrl?{tier:'open'}:{})});
   let crop;
   try{crop=await cropPaperPdf(endpoint,result.pdf,signal)}
   catch(error){
    if(error instanceof FigurePdfRetry)return {retryAfterMs:error.retryAfterMs};
    throw error;
   }
   if(crop)void persistPaperPdfCrop(endpoint,result.pdf,crop,AbortSignal.timeout(12000)).catch(()=>undefined);
   return {thumbnail:thumbnailFor(crop??undefined,failedUrl)};
  };

  // Let the browser finish navigation, layout and visibility changes
  // before spending another request on a row that may already be gone.
  let frame:number|undefined;
  let away=false;
  const canRead=()=>!offline&&!abort.signal.aborted&&!away&&!document.hidden;
  const next=()=>{
   if(frame===undefined&&pending.size&&running.size<2&&canRead())frame=requestAnimationFrame(pump);
  };
  function pump(){
   frame=undefined;
   if(!canRead())return;
   for(const [paperId,job] of pending){
    if(abort.signal.aborted||running.size>=2)break;
    if(!nearby.has(paperId)||running.has(paperId))continue;
    pending.delete(paperId);
    running.add(paperId);
    const retry=(delay:number|undefined)=>{
     if(abort.signal.aborted||job.retry||typeof delay!=='number'||!Number.isFinite(delay)||delay<1000||delay>300_000)return;
     const timer=setTimeout(()=>{
      timers.delete(timer);
      if(!pending.has(paperId)&&(job.failedUrl||!recovering.has(paperId)))pending.set(paperId,{...job,retry:true});
      next();
     },delay);
     timers.add(timer);
    };
    void request(paperId,job).then(({thumbnail,retryAfterMs})=>{
     if(abort.signal.aborted)return;
     if(!thumbnail){retry(retryAfterMs);return}
     setLoaded(current=>{
      const thumbnails=new Map(current.spaceId===spaceId?current.thumbnails:undefined);
      thumbnails.set(paperId,{thumbnail,replaces:job.failedUrl});
      return {spaceId,thumbnails};
     });
    }).catch(()=>{
     if(abort.signal.aborted)return;
     // A lost connection also cancels both active reads on page reload.
     // Avoid running through every nearby cover while the network is down.
     if(!offline){
      offline=true;
      const resume=setTimeout(()=>{timers.delete(resume);offline=false;next()},1500);
      timers.add(resume);
     }
     retry(1500);
    }).finally(()=>{running.delete(paperId);next()});
   }
  }
  const pause=()=>{
   if(frame!==undefined)cancelAnimationFrame(frame);
   frame=undefined;
  };
  const hide=()=>{away=true;pause()};
  const resume=()=>{away=false;next()};
  const visibility=()=>{if(document.hidden)pause();else next()};
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',visibility);
  const observer=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
    const paperId=target.getAttribute('data-library-paper');
    if(!paperId)continue;
    if(!isIntersecting){nearby.delete(paperId);continue}
    nearby.add(paperId);
    if(target.hasAttribute('data-find-thumbnail')&&!attempted.has(paperId)){
     attempted.add(paperId);
     pending.set(paperId,{});
    }
   }
   next();
  },{rootMargin:'240px 0px'});
  recover.current=(paperId,url)=>{
   if(recovering.has(paperId))return;
   recovering.add(paperId);
   attempted.add(paperId);
   pending.set(paperId,{failedUrl:url});
   next();
  };
  list.current.querySelectorAll('[data-library-paper]').forEach(row=>observer.observe(row));
  return()=>{
   window.removeEventListener('pagehide',hide);
   window.removeEventListener('pageshow',resume);
   document.removeEventListener('visibilitychange',visibility);
   pause();
   abort.abort();
   observer.disconnect();
   recover.current=null;
   timers.forEach(timer=>clearTimeout(timer));
  };
 },[spaceId,enabled,rowsKey]);
 return {list,thumbnails:loaded.spaceId===spaceId?loaded.thumbnails:undefined,
  recover:(paperId:string,url:string)=>recover.current?.(paperId,url)};
}
