import {useEffect,useRef,useState} from 'react';
import {INLINE_FIGURE_PREFIX,localFigureThumbnailUrl,MAX_INLINE_FIGURE_URL,type PaperFigureResult} from '../../lib/paper-figure';
import type {PaperThumbnail} from '../../lib/paper-thumbnail';
import {workspaceFetch} from '../../lib/workspace-request';

export function useLibraryThumbnails(spaceId:string,enabled:boolean,rowsKey:string) {
 const list=useRef<HTMLDivElement>(null);
 const [loaded,setLoaded]=useState<{spaceId:string;thumbnails:Map<string,PaperThumbnail>}>(
  ()=>({spaceId,thumbnails:new Map()}),
 );
 useEffect(()=>{
  if(!enabled||!list.current||typeof IntersectionObserver==='undefined')return;
  const abort=new AbortController();
  const nearby=new Set<Element>();
  const attempted=new Set<string>();
  let active=0;
  const next=()=>{
   while(!abort.signal.aborted&&active<2&&nearby.size){
    const row=nearby.values().next().value!;
    nearby.delete(row);
    const paperId=row.getAttribute('data-library-paper');
    if(!row.isConnected||!row.hasAttribute('data-find-thumbnail')||!paperId||attempted.has(paperId))continue;
    attempted.add(paperId);
    observer.unobserve(row);
    active++;
    const query=new URLSearchParams({spaceId,paperId,thumbnail:'1',v:'11'});
    void workspaceFetch('/api/paper-figure?'+query,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])})
     .then(async response=>{
      const result=response.ok?await response.json() as PaperFigureResult|null:null;
      if(result?.figure||!result?.pdf)return result?.figure;
      const {cropPaperPdf,persistPaperPdfCrop}=await import('../../lib/paper-pdf-crop');
      const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(25000)]);
      const endpoint='/api/paper-figure?'+new URLSearchParams({spaceId,paperId,pdf:'1'});
      const crop=await cropPaperPdf(endpoint,result.pdf,signal);
      if(crop)void persistPaperPdfCrop(endpoint,result.pdf,crop,AbortSignal.timeout(12000)).catch(()=>undefined);
      return crop;
     })
     .then(figure=>{
      const url=figure?.url;
      if(abort.signal.aborted||!figure||typeof url!=='string'||typeof figure.sourceUrl!=='string'||
       !(/^https:\/\//i.test(url)||url.startsWith('/api/library-thumbnail?')||localFigureThumbnailUrl(url)||
        url.startsWith(INLINE_FIGURE_PREFIX)&&url.length<=MAX_INLINE_FIGURE_URL||
        figure.method==='pdf_crop'&&url.startsWith('data:image/png;base64,')&&url.length<=1_000_000))return;
      setLoaded(current=>{
       const thumbnails=new Map(current.spaceId===spaceId?current.thumbnails:undefined);
       thumbnails.set(paperId,{...figure,url:localFigureThumbnailUrl(url)||url});
       return {spaceId,thumbnails};
      });
     })
     .catch(()=>{/* The paper remains available without a thumbnail. */})
     .finally(()=>{active--;next()});
   }
  };
  const observer=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries){
    if(isIntersecting)nearby.add(target);
    else nearby.delete(target);
   }
   next();
  },{rootMargin:'240px 0px'});
  list.current.querySelectorAll('[data-find-thumbnail]').forEach(row=>observer.observe(row));
  return()=>{abort.abort();observer.disconnect();nearby.clear()};
 },[spaceId,enabled,rowsKey]);
 return {list,thumbnails:loaded.spaceId===spaceId?loaded.thumbnails:undefined};
}
