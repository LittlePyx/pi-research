'use client';
import {useEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import type {PaperFigure as Figure,PaperFigureGuide} from '../../lib/paper-figure';

type FigureResponse={status?:'available'|'no_figure'|'unavailable';figure?:Figure|null;guide?:PaperFigureGuide};

function figureResponse(value:unknown):FigureResponse {
 if(!value||typeof value!=='object')return {};
 const {figure,guide,status}=value as FigureResponse;
 const webUrl=(url:unknown)=>typeof url==='string'&&/^https:\/\//i.test(url);
 const assetUrl=(url:unknown)=>webUrl(url)||(typeof url==='string'&&/^\/brief-demo\/[\w.-]+\.png$/.test(url));
 const labels=(list:unknown)=>Array.isArray(list)&&list.length>0&&list.every(label=>typeof label==='string'&&label.trim());
 const validFigure=figure&&assetUrl(figure.url)&&typeof figure.caption==='string'&&webUrl(figure.sourceUrl)&&
  [figure.label,figure.credit,figure.captionEn].every(text=>text===undefined||typeof text==='string')&&
  (figure.additionalUrls===undefined||Array.isArray(figure.additionalUrls)&&figure.additionalUrls.every(assetUrl))?figure:null;
 return {
  status:validFigure?'available':status==='no_figure'&&figure===null?'no_figure':'unavailable',
  figure:validFigure,
  guide:guide&&labels(guide.labels)&&labels(guide.labelsEn)&&typeof guide.caption==='string'&&typeof guide.captionEn==='string'&&webUrl(guide.source)
   &&(guide.label===undefined||typeof guide.label==='string')?guide:undefined,
 };
}

export function PaperFigureGuideView({guide,locale}:{guide:PaperFigureGuide;locale:'zh'|'en'}) {
 const zh=locale==='zh';
 return <figure className="pi-paper-figure-guide">
  <div className="pi-paper-figure-label">{zh?'阅读示意 · 本页绘制':'Reading diagram · drawn for this page'}</div>
  <ol>{(zh?guide.labels:guide.labelsEn).map(label=><li key={label}>{label}</li>)}</ol>
  <figcaption>{zh?guide.caption:guide.captionEn} <a href={guide.source} target="_blank" rel="noreferrer">
   {zh?'查看论文图':'View the paper figure'} {guide.label||'1'}
  </a></figcaption>
 </figure>;
}

export function PaperFigure({spaceId,paperId,demo,locale,detail=false,originalUrl}:{
 spaceId:string;paperId:string;demo:boolean;locale:'zh'|'en';detail?:boolean;originalUrl?:string;
}) {
 const [result,setResult]=useState<FigureResponse|null>(null),[failed,setFailed]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const figure=result?.figure;
 useEffect(()=>{
  if(demo)return;
  const abort=new AbortController();
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(10000)]);
  workspaceFetch('/api/paper-figure?'+new URLSearchParams({spaceId,paperId}),{signal})
   .then(async response=>response.ok?response.json():null)
   .then(data=>{if(!abort.signal.aborted)setResult(figureResponse(data))})
   .catch(()=>{if(!abort.signal.aborted)setResult({})});
  return()=>abort.abort();
 },[spaceId,paperId,demo]);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const dismiss=(event:MouseEvent)=>{if(event.target===element)element.close()};
  element.addEventListener('click',dismiss);
  return()=>element.removeEventListener('click',dismiss);
 },[figure,failed]);

 const zh=locale==='zh';
 const mainFigure=zh?'主图':'Lead figure';
 if(!figure?.url||failed){
  if(result?.guide)return <PaperFigureGuideView guide={result.guide} locale={locale}/>;
  if(!detail)return null;
  const source=figure?.sourceUrl||originalUrl;
  const loading=!demo&&!result;
  const noFigure=result?.status==='no_figure';
  return <div className="pi-paper-figure-state" role="status" data-status={noFigure?'no_figure':loading?'loading':'unavailable'}>
   <strong>{mainFigure}</strong>
   <p>{loading?(zh?'正在查看论文配图…':'Checking for a figure…'):noFigure?(zh?'已核对的全文版本无图。':'The checked full-text version has no figures.'):(zh?'暂未取得可显示的原图。':'A displayable source figure is unavailable.')}</p>
   {!loading&&!noFigure&&source&&<a href={source} target="_blank" rel="noreferrer">{zh?'到原文查看图表':'Check figures in the paper'} ↗</a>}
  </div>;
 }

 const title=figure.label?(zh?'原文图 ':'Original figure ')+figure.label:(zh?'论文首图':'First figure');
 const caption=(!zh&&figure.captionEn)||figure.caption;
 const images=[figure.url,...(figure.additionalUrls||[])];
 const imagePanels=(inDialog:boolean)=><div className="pi-figure-images" data-multiple={images.length>1}>
  {images.map((url,index)=><img key={index} src={url} alt={images.length===1?caption:(zh?'分图 ':'Panel ')+(index+1)} referrerPolicy="no-referrer"
   onError={inDialog?undefined:()=>setFailed(true)}/>)}
 </div>;
 const credit=figure.credit&&<>{figure.credit} · {figure.version==='preprint'&&(zh?'预印本图版 · ':'Preprint figure · ')}<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · </>;
 return <figure className="pi-poster-figure">
  {detail&&<div className="pi-paper-figure-label">{mainFigure}</div>}
  <button type="button" onClick={()=>{dialog.current?.showModal();closeButton.current?.focus()}} aria-label={zh?'放大'+title:figure.label?'Enlarge figure '+figure.label:'Enlarge first figure'}>
   {imagePanels(false)}
   <span>{title} · {zh?'点击放大':'Enlarge'} ↗</span>
  </button>
  {(detail||figure.credit)&&<figcaption>{caption}<small>{credit}<a href={figure.sourceUrl} target="_blank" rel="noreferrer">{zh?'查看原文图注':'View original figure caption'} ↗</a></small></figcaption>}
  <dialog ref={dialog} className="pi-figure-dialog" aria-label={title}>
   <button ref={closeButton} className="pi-figure-close" type="button" onClick={()=>dialog.current?.close()} aria-label={zh?'关闭图片':'Close figure'}>×</button>
   {imagePanels(true)}
   <p>{caption}</p><a href={figure.sourceUrl} target="_blank" rel="noopener noreferrer">{zh?'查看原论文图注':'View original figure caption'} ↗</a>
  </dialog>
 </figure>;
}
