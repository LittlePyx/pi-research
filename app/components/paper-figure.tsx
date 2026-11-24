'use client';
import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {PaperFigure as Figure,PaperFigureResult} from '../../lib/paper-figure';

const https=(value:unknown):value is string=>typeof value==='string'&&/^https:\/\//i.test(value);
const asset=(url:unknown)=>https(url)||(typeof url==='string'&&/^\/brief-demo\/[\w.-]+\.png$/.test(url));

function readFigureResult(value:unknown):PaperFigureResult {
 if(!value||typeof value!=='object')return {status:'unavailable',figure:null};
 const {figure,moreFigures,status,sourceUrl}=value as Partial<PaperFigureResult>;
 const valid=(item:Figure|null|undefined):item is Figure=>Boolean(item&&asset(item.url)&&typeof item.caption==='string'&&https(item.sourceUrl)&&
  [item.label,item.credit,item.captionEn].every(text=>text===undefined||typeof text==='string')&&
  (item.additionalUrls===undefined||Array.isArray(item.additionalUrls)&&item.additionalUrls.every(asset)));
 const raw=[figure,...(Array.isArray(moreFigures)?moreFigures.slice(0,1):[])].filter(valid);
 return {status:raw.length?'available':status==='no_figure'?'no_figure':'unavailable',
  figure:raw[0]||null,moreFigures:raw.slice(1),sourceUrl:https(sourceUrl)?sourceUrl:undefined};
}

function OriginalFigure({figure,locale,detail}:{figure:Figure;locale:'zh'|'en';detail:boolean}) {
 const zh=locale==='zh';
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const title=figure.label?(zh?'原文图 ':'Original figure ')+figure.label:(zh?'论文首图':'First figure');
 const caption=(!zh&&figure.captionEn)||figure.caption;
 const license=figure.license==='by-nc-nd/4.0'?'CC BY-NC-ND 4.0':figure.license==='by/4.0'?'CC BY 4.0':undefined;
 const images=[figure.url,...(figure.additionalUrls||[])];
 const imagePanels=(inDialog:boolean)=><div className="pi-figure-images" data-multiple={images.length>1}>
  {images.map((url,index)=><img key={url+retry} src={retry?url+(url.includes('?')?'&':'?')+'pi-figure-retry='+retry:url}
   alt={images.length===1?caption:(zh?'分图 ':'Panel ')+(index+1)} referrerPolicy="no-referrer"
   onError={inDialog?undefined:()=>setFailed(true)}/>)}
 </div>;
 if(failed)return <div className="pi-paper-figure-state" role="status" data-status="unavailable">
  <strong>{title}</strong><p>{zh?'图像暂时未加载。':'The image could not be loaded.'}</p>
  <button type="button" onClick={()=>{setRetry(value=>value+1);setFailed(false)}}>{zh?'重新加载':'Reload figure'}</button>
  <a href={figure.sourceUrl} target="_blank" rel="noreferrer">{zh?'查看原文图':'View original figure'}</a>
 </div>;
 return <figure className="pi-poster-figure">
  <button type="button" onClick={()=>{dialog.current?.showModal();closeButton.current?.focus()}} aria-label={zh?'放大'+title:figure.label?'Enlarge figure '+figure.label:'Enlarge first figure'}>
   {imagePanels(false)}
   <span>{title} · {zh?'点击放大':'Enlarge'}</span>
  </button>
  {(detail||figure.credit)&&<figcaption>{caption}<small>
   {figure.credit&&<>{figure.credit} · </>}
   {figure.version==='preprint'&&(zh?'预印本图版 · ':'Preprint figure · ')}
   {license&&<><a href={'https://creativecommons.org/licenses/'+figure.license+'/'}>{license}</a> · </>}
   <a href={figure.sourceUrl} target="_blank" rel="noreferrer">{zh?'查看原文图注':'View original figure caption'}</a>
  </small></figcaption>}
  <dialog ref={dialog} className="pi-figure-dialog" aria-label={title} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close()}}>
   <button ref={closeButton} className="pi-figure-close" type="button" onClick={()=>dialog.current?.close()} aria-label={zh?'关闭图片':'Close figure'}>×</button>
   {imagePanels(true)}
   <p>{caption}</p><a href={figure.sourceUrl} target="_blank" rel="noopener noreferrer">{zh?'查看原论文图注':'View original figure caption'}</a>
  </dialog>
 </figure>;
}

export function PaperFigure({spaceId,paperId,demo,locale,detail=false,originalUrl,initial}:{
 spaceId:string;paperId:string;demo:boolean;locale:'zh'|'en';detail?:boolean;originalUrl?:string;initial?:PaperFigureResult|null;
}) {
 const [loaded,setLoaded]=useState<PaperFigureResult|null>(null),[retry,setRetry]=useState(0);
 const result=loaded??initial;
 const known=Boolean(initial?.figure);
 useEffect(()=>{
  if(demo||known)return;
  const abort=new AbortController();
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(12000)]);
  workspaceFetch('/api/paper-figure?'+new URLSearchParams({spaceId,paperId}),{signal,cache:retry?'reload':'default'})
   .then(async response=>response.ok?response.json():null)
   .then(data=>{if(!abort.signal.aborted)setLoaded(readFigureResult(data))})
   .catch(()=>{if(!abort.signal.aborted)setLoaded({status:'unavailable',figure:null})});
  return()=>abort.abort();
 },[spaceId,paperId,demo,known,retry]);

 const zh=locale==='zh';
 if(result?.figure){
  const figure=<OriginalFigure figure={result.figure} locale={locale} detail={detail}/>;
  if(!detail||!result.moreFigures?.length)return figure;
  return <div className="pi-paper-figures">
   {figure}
   <details><summary>{zh?'查看另一张原文图':'View the other original figure'}</summary>
    {result.moreFigures.map(item=><OriginalFigure key={item.sourceUrl} figure={item} locale={locale} detail/>)}
   </details>
  </div>;
 }
 const source=result?.sourceUrl||initial?.sourceUrl||originalUrl;
 const loading=!demo&&!loaded;
 const noFigure=result?.status==='no_figure';
 if(!detail&&(noFigure||!source))return null;
 return <div className="pi-paper-figure-state" role="status" data-status={noFigure?'no_figure':loading?'loading':'unavailable'}>
  {detail&&<><strong>{zh?'论文配图':'Paper figures'}</strong>
   <p>{loading?(zh?'正在查找论文原图…':'Looking up the original figures…'):noFigure?(zh?'已核对的全文版本无配图。':'The checked full-text version has no figures.'):(zh?'暂无法在本页加载原图。':'The original figure could not be loaded here.')}</p></>}
  {!noFigure&&source&&<a href={source} target="_blank" rel="noreferrer">{zh?'到原文查看图表':'Check figures in the paper'}</a>}
  {detail&&!loading&&!noFigure&&!demo&&<button type="button" onClick={()=>{setLoaded(null);setRetry(value=>value+1)}}>{zh?'再查一次':'Retry lookup'}</button>}
 </div>;
}

