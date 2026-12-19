'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {workspaceFetch} from '../../lib/workspace-request';
import {requestPaperFigures} from '../../lib/paper-figure-request';
import {MathText,usePlainMathText} from './math-text';
import {currentFigureView,readPrivateCrop,removePrivateCrop,savePrivateCrop,type LocalCrop} from '../../lib/private-figure-store';
import {enqueueTodayFigure} from './today-figures';
import {editorialPaperFigure,figureDoi} from '../../lib/editorial-paper-figure';
import {guideFigureSource,guideOriginals} from '../../lib/route-guide-figures';
import {INLINE_FIGURE_PREFIX,MAX_INLINE_FIGURE_URL,figureArxivId,localFigureThumbnailUrl} from '../../lib/paper-source-identity';
import type {PaperFigure as Figure,PaperFigureLink,PaperFigureResult,PaperFigurePdf} from '../../lib/paper-figure';

const https=(value:unknown):value is string=>typeof value==='string'&&/^https:\/\//i.test(value);
const inlineFigure=(url:string)=>url.startsWith(INLINE_FIGURE_PREFIX)&&url.length<=MAX_INLINE_FIGURE_URL;
const storedThumbnail=(url:string)=>url.startsWith('/api/library-thumbnail?');
const asset=(url:unknown)=>https(url)||(typeof url==='string'&&(inlineFigure(url)||storedThumbnail(url)||/^\/brief-demo\/[\w.-]+\.(?:png|jpe?g|webp|svg)$/.test(url)));
const figureKey=(figure:Figure)=>[figure.sourceUrl,figure.label,figure.version,inlineFigure(figure.url)?'inline':figure.url].join(':');

function whenVisible(element:Element,rootMargin:string,show:()=>void){
 if(typeof IntersectionObserver==='undefined'){
  const timer=setTimeout(show,0);
  return ()=>clearTimeout(timer);
 }
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();show()}
 },{rootMargin});
 observer.observe(element);
 return ()=>observer.disconnect();
}

function validPdf(pdf?:PaperFigurePdf):pdf is PaperFigurePdf {
 return Boolean(pdf&&https(pdf.url)&&(pdf.sourceUrl===undefined||https(pdf.sourceUrl))&&typeof pdf.credit==='string'&&
   ['published','preprint','accepted'].includes(pdf.version)&&Array.isArray(pdf.figures)&&pdf.figures.length<=4&&
   pdf.figures.every(item=>item&&typeof item.label==='string'&&typeof item.caption==='string'));
}

function readFigureResult(value:unknown):PaperFigureResult {
 if(!value||typeof value!=='object')return {status:'unavailable',figure:null};
 const {figure,moreFigures,status,sourceUrl,sourceNote,linkedFigures,alternateFullTextUrl,retryAfterMs,pdf,alternatePdfs}=value as Partial<PaperFigureResult>;
 const valid=(item:Figure|null|undefined):item is Figure=>Boolean(item&&asset(item.url)&&typeof item.caption==='string'&&https(item.sourceUrl)&&
  [item.label,item.credit,item.captionEn].every(text=>text===undefined||typeof text==='string')&&
  (item.additionalUrls===undefined||Array.isArray(item.additionalUrls)&&item.additionalUrls.every(asset)));
 const raw=[figure,...(Array.isArray(moreFigures)?moreFigures:[])].filter(valid);
 return {status:raw.length?'available':status==='no_figure'||status==='source_only'?status:'unavailable',
  figure:raw[0]||null,moreFigures:raw.slice(1),sourceUrl:https(sourceUrl)?sourceUrl:undefined,
  sourceNote:sourceNote==='subscription'||sourceNote==='reuse'||sourceNote==='public_pdf'?sourceNote:undefined,
  alternateFullTextUrl:https(alternateFullTextUrl)?alternateFullTextUrl:undefined,
  retryAfterMs:typeof retryAfterMs==='number'&&retryAfterMs>=1000&&retryAfterMs<=300_000?retryAfterMs:undefined,
  pdf:validPdf(pdf)?pdf:undefined,
  alternatePdfs:Array.isArray(alternatePdfs)?alternatePdfs.filter(validPdf).slice(0,3):undefined,
  linkedFigures:Array.isArray(linkedFigures)?linkedFigures.filter(item=>item&&typeof item.label==='string'&&https(item.sourceUrl)
   &&[item.caption,item.captionEn].every(text=>text===undefined||typeof text==='string')):[]};
}

function FigureSourceLink({item,zh}:{item:PaperFigureLink;zh:boolean}) {
 const caption=zh?item.caption:item.captionEn;
 const label=(zh?'图 ':'Fig. ')+item.label;
 return <a className="pi-figure-source-link" href={item.sourceUrl} target="_blank" rel="noreferrer">
  {caption?<MathText inline>{label+' · '+caption}</MathText>:zh?'到原文查看'+label:'View '+label+' at the source'} ↗
 </a>;
}

function OriginalFigure({figure,locale,detail,lazy=false,thumbnail=false,progressive=false,links,onUnavailable,readingCaption}:{figure:Figure;locale:'zh'|'en';detail:boolean;lazy?:boolean;thumbnail?:boolean;progressive?:boolean;links?:PaperFigureLink[];onUnavailable?:()=>void;readingCaption?:string}) {
 const zh=locale==='zh';
 const [failed,setFailed]=useState<number[]>([]),[retries,setRetries]=useState<number[]>([]),[enlarged,setEnlarged]=useState(false);
 const [slow,setSlow]=useState(false);
 const [previewFailed,setPreviewFailed]=useState(false);
 const [rendered,setRendered]=useState<number[]>([]);
 const artwork=useRef<HTMLElement>(null);
 const [nearViewport,setNearViewport]=useState(false);
 const [decodedOriginal,setDecodedOriginal]=useState<string>();
 const [failedOriginal,setFailedOriginal]=useState<string>();
 const dialog=useRef<HTMLDialogElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const viewport=useRef<HTMLDivElement>(null);
 const [zoom,setZoom]=useState(1);
 const focusPoint=useRef<{x:number;y:number}|null>(null);
 const drag=useRef<{x:number;y:number;left:number;top:number;id:number}|null>(null);
 const resize=(scale:number)=>{
  const next=Math.max(1,Math.min(4,scale)),box=viewport.current;
  if(!box||next===zoom)return;
  focusPoint.current={
   x:(box.scrollLeft+box.clientWidth/2)/Math.max(1,box.scrollWidth),
   y:(box.scrollTop+box.clientHeight/2)/Math.max(1,box.scrollHeight),
  };
  setZoom(next);
 };
 useLayoutEffect(()=>{
  const point=focusPoint.current,box=viewport.current;
  focusPoint.current=null;
  if(!point||!box)return;
  box.scrollTo(zoom===1?0:point.x*box.scrollWidth-box.clientWidth/2,
               zoom===1?0:point.y*box.scrollHeight-box.clientHeight/2);
 },[zoom]);
 const backdropPointer=useRef<number|null>(null);
 const isBackdrop=(event:React.PointerEvent<HTMLDialogElement>)=>{
  if(event.target!==event.currentTarget||'closedBy' in event.currentTarget)return false;
  const box=event.currentTarget.getBoundingClientRect();
  return event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom;
 };
 const title=figure.label==='GA'?(zh?'图文摘要':'Graphical abstract'):figure.label?(zh?'原文图 ':'Original figure ')+figure.label:(zh?'论文首图':'First figure');
 const caption=(!zh&&figure.captionEn)||figure.caption;
 const captionLabel=usePlainMathText(caption);
 const optica=figure.license==='optica-vor-oa';
 const license=optica?(zh?'Optica 开放获取协议 · 限非商业用途':'Optica Open Access Agreement · Noncommercial use'):figure.license==='cc0/1.0'?'CC0 1.0':figure.license==='by-nc-nd/4.0'?'CC BY-NC-ND 4.0':figure.license==='by/4.0'?'CC BY 4.0':undefined;
 const credit=figure.credit&&https(figure.creditUrl)?<a href={figure.creditUrl} target="_blank" rel="noreferrer">{figure.credit}</a>:figure.credit;
 const version=figure.version==='preprint'?(zh?'预印本图版':'Preprint figure'):
  figure.version==='published'?(zh?'期刊正式版':'Published version'):
  figure.version==='accepted'?(zh?'作者接受稿':'Accepted manuscript'):undefined;
 const sourceAlreadyLinked=links?.some(item=>item.sourceUrl===figure.sourceUrl);
 const images=[figure.url,...(figure.additionalUrls||[])];
 const localPreview=!detail&&images.length===1?localFigureThumbnailUrl(figure.url):undefined;
 const previewUrl=!previewFailed&&localPreview?localPreview:figure.url;
 const originalUrl=figure.originalUrl&&asset(figure.originalUrl)?figure.originalUrl:figure.url;
 const fullSizePreview=!detail&&!thumbnail&&images.length===1&&originalUrl!==previewUrl&&originalUrl!==failedOriginal;
 const displayOriginal=fullSizePreview&&(!progressive||decodedOriginal===originalUrl||previewFailed);
 const unavailable=failed.length===images.length;
 const pending=detail&&images.some((_,i)=>!failed.includes(i)&&!rendered.includes(i));
 // A large progressive image can have dimensions long before all of its
 // evidence is visible. Keep the original transfer alive until asked to retry.
 useEffect(()=>{
  if(!pending)return;
  const timer=setTimeout(()=>setSlow(true),8000);
  return ()=>clearTimeout(timer);
 },[pending,retries]);
 const retryUnfinished=()=>{
  setSlow(false);
  setRetries(previous=>images.map((_,i)=>(previous[i]||0)+(rendered.includes(i)?0:1)));
  setFailed([]);
  setFailedOriginal(undefined);
 };
 // Only the lead starts eagerly. Other large previews upgrade near the viewport.
 useEffect(()=>{
  if(!progressive||!lazy||!fullSizePreview||nearViewport||!artwork.current)return;
  return whenVisible(artwork.current,'160px 0px',()=>setNearViewport(true));
 },[progressive,lazy,fullSizePreview,nearViewport]);
 useEffect(()=>{
  if(!progressive||!fullSizePreview||previewFailed||(lazy&&!nearViewport))return;
  const image=new Image();
  image.referrerPolicy='no-referrer';
  image.fetchPriority=lazy?'low':'auto';
  image.src=originalUrl;
  let current=true;
  void image.decode().then(()=>{if(current)setDecodedOriginal(originalUrl)}).catch(()=>undefined);
  return()=>{current=false};
 },[progressive,fullSizePreview,previewFailed,lazy,nearViewport,originalUrl]);
 useEffect(()=>{if(unavailable)onUnavailable?.()},[unavailable,onUnavailable]);
 const imagePanels=(inDialog:boolean)=><div className="pi-figure-images" data-multiple={images.length>1}>
  {images.map((preview,index)=>{
   const retry=retries[index]||0;
   const url=index>0?preview:inDialog||displayOriginal?originalUrl:previewUrl;
   return failed.includes(index)?<span key={index} className="pi-figure-missing-panel">
   {zh?'分图未加载':'Panel unavailable'} · {index+1}
  </span>:<img key={index+':'+retry} src={retry&&!url.startsWith('data:')?url+(url.includes('?')?'&':'?')+'pi-figure-retry='+retry:url}
   alt={images.length===1?captionLabel||title:(zh?'分图 ':'Panel ')+(index+1)} referrerPolicy="no-referrer"
   loading={!inDialog&&lazy?'lazy':undefined} decoding="async"
   fetchPriority={progressive&&!inDialog&&!lazy&&index===0?'high':undefined}
   onLoad={!detail||inDialog?undefined:()=>setRendered(current=>current.includes(index)?current:[...current,index])}
   onError={inDialog?undefined:()=>{
    if(displayOriginal&&!previewFailed)setFailedOriginal(originalUrl);
    else if(displayOriginal)setFailed(current=>current.includes(index)?current:[...current,index]);
    else if(url===localPreview||progressive&&fullSizePreview)setPreviewFailed(true);
    else setFailed(current=>current.includes(index)?current:[...current,index]);
   }}/>;
  })}
 </div>;
 if(unavailable)return thumbnail?null:<div className="pi-paper-figure-state" role="status" data-status="unavailable">
  <strong>{title}</strong><p>{zh?'图像暂时未加载。':'The image could not be loaded.'}</p>
  <button type="button" onClick={retryUnfinished}>{zh?'重新加载':'Reload figure'}</button>
  {figure.sourceUrl&&<a href={figure.sourceUrl} target="_blank" rel="noreferrer">{zh?'查看原文图':'View original figure'}</a>}
 </div>;
 return <figure ref={artwork} className={thumbnail?'pi-poster-figure pi-figure-thumbnail':'pi-poster-figure'}>
  <button type="button" disabled={pending} onClick={event=>{
   // WebKit does not always focus a tapped button before showModal.
   event?.currentTarget?.focus({preventScroll:true});
   setEnlarged(true);
   dialog.current?.setAttribute('closedby','any');
   dialog.current?.showModal();
   closeButton.current?.focus();
  }} aria-busy={pending||undefined} aria-label={zh?'放大'+title:figure.label?'Enlarge figure '+figure.label:'Enlarge first figure'}>
   {imagePanels(false)}
   {!thumbnail&&<span>{title} · {pending?(zh?'正在载入原图…':'Loading figure…'):(zh?'点击放大':'Enlarge')}</span>}
  </button>
  {!thumbnail&&(readingCaption!==undefined||detail||figure.credit||figure.version||Boolean(links?.length))&&<figcaption>
   {pending&&slow&&<div className="pi-figure-delay">
    <span role="status">{zh?'图片还没加载完整。请稍候，或重新加载。':'The figure is incomplete. Keep waiting or retry.'}</span>
    <button type="button" onClick={retryUnfinished}>{zh?'重新加载未完成的图片':'Retry unfinished images'}</button>
   </div>}
   {(readingCaption||caption)&&<span className="pi-figure-caption-text"><MathText>{readingCaption||caption}</MathText></span>}
   <small>
   {credit&&<>{credit}{(version||license||figure.sourceUrl)&&' · '}</>}
   {version&&<>{version} · </>}
   {figure.method==='pdf_crop'&&(zh?'原文 PDF 裁图 · ':'Cropped from the source PDF · ')}
   {license&&<><a href={optica?'https://doi.org/10.1364/OA_License_v2#VOR-OA':figure.license==='cc0/1.0'?'https://creativecommons.org/publicdomain/zero/1.0/':'https://creativecommons.org/licenses/'+figure.license+'/'}>{license}</a>{!sourceAlreadyLinked&&' · '}</>}
   {figure.sourceUrl&&!sourceAlreadyLinked&&<a href={figure.sourceUrl} target="_blank" rel="noreferrer">{figure.method==='pdf_crop'?(zh?'查看 PDF 原页':'View original PDF page'):(zh?'查看原文图注':'View original figure caption')}</a>}
   {failed.length>0&&!pending&&<button type="button" onClick={retryUnfinished}>{zh?'重载分图':'Reload panels'}</button>}
  </small>
   {links?.map(item=><small key={item.sourceUrl}><FigureSourceLink item={item} zh={zh}/></small>)}
  </figcaption>}
  <dialog ref={dialog} className="pi-figure-dialog" aria-label={title}
   onTouchStart={event=>event.stopPropagation()}
   onTouchEnd={event=>event.stopPropagation()}
   onKeyDown={event=>{
    if(event.ctrlKey||event.metaKey||event.altKey)return;
    if(event.key==='+'||event.key==='=')resize(zoom+1);
    else if(event.key==='-')resize(zoom-1);
    else if(event.key==='0')resize(1);
    else if(zoom>1&&event.key.startsWith("Arrow")){
     const dx=event.key==='ArrowLeft'?-60:event.key==='ArrowRight'?60:0;
     const dy=event.key==='ArrowUp'?-60:event.key==='ArrowDown'?60:0;
     viewport.current?.scrollBy(dx,dy);
    }else return;
    event.stopPropagation();
    event.preventDefault();
   }}
   onPointerDown={event=>{backdropPointer.current=event.button===0&&isBackdrop(event)?event.pointerId:null}}
   onPointerCancel={()=>{backdropPointer.current=null}}
   onPointerUp={event=>{
    if(backdropPointer.current===event.pointerId&&isBackdrop(event))event.currentTarget.close();
    backdropPointer.current=null;
   }}
   onClose={()=>{backdropPointer.current=null;drag.current=null;setZoom(1);setEnlarged(false)}}>
   <div className="pi-figure-controls">
    <div role="group" aria-label={zh?'图片缩放':'Figure zoom'}>
     <button type="button" onClick={()=>resize(zoom-1)} disabled={zoom===1} aria-label={zh?'缩小图片':'Zoom out'}>−</button>
     <button type="button" onClick={()=>resize(1)} aria-label={zh?'恢复适合窗口':'Fit to window'}
       title={zh?'恢复适合窗口 (0)':'Fit to window (0)'}><span aria-live="polite">{zoom*100}%</span></button>
     <button type="button" onClick={()=>resize(zoom+1)} disabled={zoom>=4} aria-label={zh?'放大图片':'Zoom in'}>+</button>
    </div>
    <button ref={closeButton} className="pi-figure-close" type="button" onClick={()=>dialog.current?.close()} aria-label={zh?'关闭图片':'Close figure'}>×</button>
   </div>
   {enlarged&&<>
    <div className="pi-figure-pan" ref={viewport} role="region" aria-label={zh?'图片，放大后可拖动或用方向键移动':'Figure. Drag or use arrow keys to pan when zoomed.'}
     tabIndex={zoom>1?0:undefined} data-zoomed={zoom>1} style={{'--pi-zoom':zoom} as React.CSSProperties}
     onPointerDown={event=>{
      if(zoom===1||event.pointerType!=='mouse'||event.button!==0)return;
      const box=event.currentTarget;
      if(event.clientX>=box.getBoundingClientRect().left+box.clientWidth||
         event.clientY>=box.getBoundingClientRect().top+box.clientHeight)return;
      box.setPointerCapture(event.pointerId);
      drag.current={x:event.clientX,y:event.clientY,left:box.scrollLeft,top:box.scrollTop,id:event.pointerId};
     }}
     onPointerMove={event=>{
      const start=drag.current;
      if(!start||start.id!==event.pointerId)return;
      event.currentTarget.scrollTo(start.left+start.x-event.clientX,start.top+start.y-event.clientY);
     }}
     onDragStart={event=>event.preventDefault()}
     onLostPointerCapture={()=>{drag.current=null}}
    >{imagePanels(true)}</div>
    {zoom>1&&<div className="pi-figure-tip">{zh?'拖动或用方向键移动，点百分比还原':'Drag or use arrow keys to pan. Tap the percentage to reset.'}</div>}
   </>}
   <p><MathText>{caption}</MathText></p>
   {(thumbnail||optica)&&<p>{[title,figure.credit,version,figure.method==='pdf_crop'?(zh?'原文 PDF 裁图':'Cropped from the source PDF'):undefined,license].filter(Boolean).join(' · ')}</p>}
   {figure.sourceUrl&&<a href={figure.sourceUrl} target="_blank" rel="noopener noreferrer">{figure.method==='pdf_crop'?(zh?'查看 PDF 原页':'View original PDF page'):(zh?'查看原论文图注':'View original figure caption')}</a>}
  </dialog>
 </figure>;
}

function figureSourceIdentity(url:string){
 if(!https(url))return '';
 const doi=figureDoi(null,url)||(/^https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC9576737(?:[/?#]|$)/i.test(url)?'10.1038/s41467-022-33919-0':null);
 const arxiv=figureArxivId(url,doi);
 if(arxiv&&/v\d+$/.test(arxiv))return 'arxiv:'+arxiv;
 return doi||url.split(/[?#]/)[0].replace(/\/$/,'');
}

function useRouteFigureResult(spaceId?:string,paperId?:string,lookup=false){
 const key=spaceId&&paperId?[spaceId,paperId,lookup].join(":"):"";
 const [saved,setSaved]=useState<{key:string;result:PaperFigureResult}>();
 useEffect(()=>{
  if(!spaceId||!paperId)return;
  const controller=new AbortController();
  requestPaperFigures(new URLSearchParams({spaceId,paperId,...(lookup?{gallery:'1',v:'12'}:{saved:'1'})}),controller.signal)
   .then(response=>response.ok?response.json():null)
   .then(data=>{
    if(!controller.signal.aborted)setSaved({key,result:readFigureResult(data)});
   }).catch(()=>undefined);
  return()=>controller.abort();
 },[spaceId,paperId,key,lookup]);
 return saved?.key===key?saved.result:undefined;
}

function RouteOriginal({figure,locale,readingCue}:{figure:Figure;locale:'zh'|'en';readingCue?:string}){
 return <div className="pi-route-original-figure">
  <OriginalFigure key={figureKey(figure)} figure={figure} locale={locale} detail={false} lazy
   readingCaption={readingCue||figure[locale==='zh'?'caption':'captionEn']||figure.caption}/>
 </div>;
}

export function RoutePaperFigure({spaceId,paperId,reference,locale,readingCue}:{
 spaceId?:string;paperId?:string;reference:{label:string;sourceUrl:string;linkOnly?:boolean};locale:'zh'|'en';readingCue?:string;
}){
 const anchor=useRef<HTMLDivElement>(null);
 const [near,setNear]=useState(false);
 useEffect(()=>{
  const element=anchor.current;
  if(!element)return;
  return whenVisible(element,'240px',()=>setNear(true));
 },[]);
 const identity=figureSourceIdentity(reference.sourceUrl);
 const matches=(item:{label?:string;sourceUrl:string})=>item.label?.toUpperCase()===reference.label&&
  Boolean(identity)&&figureSourceIdentity(item.sourceUrl)===identity;
 const editorial=near&&!reference.linkOnly?editorialPaperFigure(identity.startsWith('10.')?identity:null,reference.sourceUrl):undefined;
 const prepared=guideOriginals(editorial).find(matches);
 const saved=useRouteFigureResult(near&&!reference.linkOnly&&!prepared?spaceId:undefined,paperId);
 const figure=prepared||guideOriginals(saved).find(matches);
 const exact=[...(saved?.linkedFigures||[]),...(editorial?.linkedFigures||[])].find(matches);
 const href=guideFigureSource(reference.label,identity.startsWith('10.')?identity:null,reference.sourceUrl,exact,false);
 return <div ref={anchor}>
  {figure?<RouteOriginal figure={figure} locale={locale} readingCue={readingCue}/>:href?
   <FigureSourceLink item={{label:reference.label,sourceUrl:href}} zh={locale==='zh'}/>:null}
 </div>;
}

export function RouteGuidePaperFigures({spaceId,paperId,doi,url,initial,labels,locale,cues,showCover}:{
 spaceId?:string;paperId?:string;doi:string|null;url:string;initial?:PaperFigureResult|null;labels:string[];
 locale:'zh'|'en';cues?:Record<string,{text:string;name?:string}>;showCover:boolean;
}){
 const zh=locale==='zh';
 const curated=guideOriginals(initial);
 const missing=labels.length?labels.some(label=>!curated.some(item=>item.label?.toUpperCase()===label)):showCover&&!curated.length;
 const saved=useRouteFigureResult(missing?spaceId:undefined,paperId);
 const arxiv=figureArxivId(url,figureDoi(doi,url));
 const samePublication=(item:Figure)=>arxiv?
  item.version==='preprint'&&figureArxivId(item.sourceUrl,figureDoi(null,item.sourceUrl))===arxiv:
  item.version==='published'||figureSourceIdentity(item.sourceUrl)===figureSourceIdentity(url);
 const available=[...curated,...guideOriginals(saved).filter(samePublication)];
 const links=[...(initial?.linkedFigures||[]),...(saved?.linkedFigures||[])];
 const needsLookup=saved&&initial?.status!=='no_figure'&&(labels.length?labels.some(label=>
  !available.some(item=>item.label?.toUpperCase()===label)):showCover&&!available.length);
 const lookedUp=useRouteFigureResult(needsLookup?spaceId:undefined,paperId,true);
 const catalog=[...available,...guideOriginals(lookedUp).filter(samePublication)];
 if(!labels.length){
  const cover=curated[0]||guideOriginals(saved)[0]||guideOriginals(lookedUp)[0];
  return showCover&&cover?<RouteOriginal figure={cover} locale={locale}/>:null;
 }
 return <div className="pi-guide-figures">{labels.map((label,index)=>{
  const figure=catalog.find(item=>item.label?.toUpperCase()===label);
  const cue=cues?.[label];
  const title=(zh?'图 ':'Fig. ')+label;
  if(figure){
   const original=<RouteOriginal figure={figure} locale={locale} readingCue={cue?.text}/>;
   return index===0?<div key={label}>{original}</div>:<details key={label} className="pi-assessment-followup-figure">
    <summary>{title}{cue?.name?' · '+cue.name:''}</summary>{original}
   </details>;
  }
  const exact=[...links,...(lookedUp?.linkedFigures||[])].find(item=>item.label.toUpperCase()===label);
  const source=guideFigureSource(label,doi,url,exact);
  return source?<a key={label} className="pi-assessment-figure-source" target="_blank" rel="noreferrer"
   href={source}>{zh?'到原文查看'+title:'View '+title+' at the source'} ↗</a>:null;
 })}</div>;
}

function PaperFigureGallery({figures,locale,onPrimaryUnavailable}:{figures:Figure[];locale:'zh'|'en';onPrimaryUnavailable?:()=>void}) {
 const zh=locale==='zh';
 const [active,setActive]=useState(0);
 // Hidden slides can still fall inside the browser's lazy-load margin.
 // Mount the chosen image only, and keep visited slides for a quick return.
 const [opened,setOpened]=useState([0]);
 const openSlide=(index:number)=>setOpened(current=>current.includes(index)?current:[...current,index]);
 const rail=useRef<HTMLDivElement>(null);
 const direction=useRef(0);
 const touch=useRef<{x:number;y:number}|null>(null);
 const jump=(index:number)=>{
  if(!rail.current||index<0||index>=figures.length)return;
  const slide=rail.current.children[index] as HTMLElement|undefined;
  if(!slide)return;
  // Other slides can be empty until explicitly opened. Select the target
  // in one paint, even if an image load interrupts native smooth scrolling.
  openSlide(index);
  setActive(index);
  direction.current=index;
  rail.current.scrollTo({left:slide.offsetLeft,behavior:'instant'});
 };
 const navigate=(event:React.KeyboardEvent<HTMLButtonElement>,index:number)=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const destination=event.key==='Home'?0:event.key==='End'?figures.length-1:
   event.key==='ArrowLeft'?index-1:event.key==='ArrowRight'?index+1:undefined;
  if(destination===undefined||destination<0||destination>=figures.length)return;
  event.preventDefault();
  const target=event.currentTarget.parentElement?.children[destination];
  if(target instanceof HTMLButtonElement)target.focus();
  jump(destination);
 };
 return <section className="pi-figure-gallery" aria-label={zh?'论文原图':'Original figures'}>
  <header><h2>{zh?'论文原图':'Original figures'}</h2>
   <span className="pi-figure-gallery-position" aria-live="polite">{active+1} / {figures.length}</span>
  </header>
  <div className="pi-figure-carousel">
   <div className="pi-figure-rail" ref={rail} role="group" aria-label={zh?'滑动切换图片':'Swipe to change figures'}
   onTouchStart={event=>{
    const point=event.touches.length===1?event.touches[0]:null;
    touch.current=point?{x:point.clientX,y:point.clientY}:null;
   }}
   onTouchEnd={event=>{
    const start=touch.current;
    touch.current=null;
    const point=event.changedTouches[0];
    if(!start||!point)return;
    const horizontal=point.clientX-start.x;
    const vertical=point.clientY-start.y;
    if(Math.abs(horizontal)>=44&&Math.abs(horizontal)>1.5*Math.abs(vertical))jump(direction.current+(horizontal<0?1:-1));
   }}
   onTouchCancel={()=>{touch.current=null}}
   onScroll={event=>{
    const viewport=event.currentTarget;
    const width=viewport.clientWidth;
    if(!width)return;
    const index=Math.max(0,Math.min(figures.length-1,Math.round(viewport.scrollLeft/width)));
    setActive(index);
    // clientWidth is rounded. On a fractional-width rail the rounding
    // error accumulates across slides, so compare the actual snap point.
    const slide=viewport.children[index] as HTMLElement|undefined;
    if(slide && Math.abs(viewport.scrollLeft-slide.offsetLeft)<1){
     direction.current=index;
     openSlide(index);
    }
   }}>
   {figures.map((figure,index)=><div className="pi-figure-slide" key={figureKey(figure)} inert={index!==active}>
    {opened.includes(index)&&<OriginalFigure figure={figure} locale={locale} detail onUnavailable={index===0?onPrimaryUnavailable:undefined}/>}
   </div>)}
   </div>
   <button type="button" className="pi-figure-edge pi-figure-edge-prev" aria-label={zh?'上一张图':'Previous figure'} disabled={active===0} onClick={()=>jump(direction.current-1)}>
    <span aria-hidden="true"/>
   </button>
   <button type="button" className="pi-figure-edge pi-figure-edge-next" aria-label={zh?'下一张图':'Next figure'} disabled={active===figures.length-1} onClick={()=>jump(direction.current+1)}>
    <span aria-hidden="true"/>
   </button>
  </div>
  <div className="pi-figure-gallery-index" role="group" aria-label={zh?'选择图号':'Choose a figure'}>
   {figures.map((figure,index)=><button type="button" key={figureKey(figure)} aria-keyshortcuts="ArrowLeft ArrowRight Home End" onKeyDown={event=>navigate(event,index)} onClick={()=>jump(index)} aria-current={index===active?'true':undefined}>
    {figure.label==='GA'?(zh?'图文摘要':'Graphical abstract'):(zh?'图 ':'Fig. ')+(figure.label||index+1)}
   </button>)}
  </div>
 </section>;
}

function PdfRecoveredFigure({pdf,alternates,endpoint,locale,detail,thumbnail,today,localFallback}:{localFallback?:React.ReactNode;pdf:PaperFigurePdf;alternates?:PaperFigurePdf[];endpoint:string;today:boolean;locale:'zh'|'en';detail:boolean;thumbnail:boolean}){
 const [recovered,setRecovered]=useState<Figure|null|undefined>(undefined);
 const [attempt,setAttempt]=useState({refresh:false});
 const [saveFailed,setSaveFailed]=useState(false);
 const [sourceChanged,setSourceChanged]=useState(false);
 const [pageLink,setPageLink]=useState<{label:string;page:number;url:string;version:PaperFigurePdf['version']}>();
 const [readable,setReadable]=useState<PaperFigurePdf>();
 const [replacement,setReplacement]=useState<PaperFigurePdf>();
 useEffect(()=>{
  const abort=new AbortController();
  let retryTimer:ReturnType<typeof setTimeout>|undefined;
  // A catalogue can change between the metadata and PDF requests.
  // Follow one newly verified choice, never a chain of replacements.
  const choices=[pdf,...alternates||[]].filter((s,i,a)=>a.findIndex(p=>p.url===s.url)===i);
  let followed=false;
  const recover=(allowRetry:boolean,sources:PaperFigurePdf[])=>{
   const run=()=>{
    return import('../../lib/paper-pdf-crop').then(async module=>{
     const retry:PaperFigurePdf[]=[];
     let delay=1500;
     const candidates=[...sources];
     for(const source of candidates){
      if(abort.signal.aborted)return;
      try{
       const sourceSignal=AbortSignal.any([abort.signal,AbortSignal.timeout(20_000)]);
       const figure=await module.cropPaperPdf(endpoint,source,sourceSignal,(label,page)=>{
        if(!sourceSignal.aborted)setPageLink(current=>current||{label,page,version:source.version,url:(source.sourceUrl||source.url)+'#page='+page});
       },()=>{if(!sourceSignal.aborted)setReadable(current=>current||source)},attempt.refresh);
       if(abort.signal.aborted)return;
       if(figure){
        setRecovered(figure);
        void module.persistPaperPdfCrop(endpoint,source,figure,AbortSignal.timeout(45000)).then(saved=>{
         if(!abort.signal.aborted)setSaveFailed(!saved);
        },error=>{
         if(abort.signal.aborted)return;
         if(!(error instanceof module.FigurePdfChanged)){setSaveFailed(true);return}
         // The version changed between crop and save. Retire its pixels,
         // attribution and links together. Never replay it from a local cache.
         setPageLink(undefined);
         setReadable(undefined);
         setReplacement(undefined);
         setSourceChanged(true);
         setRecovered(null);
        });
        return;
       }
      }catch(error){
       if(abort.signal.aborted)return;
       if(error instanceof module.FigurePdfChanged){
        const next=error.pdf;
        if(detail&&!followed&&validPdf(next)){
         followed=true;
         setReplacement(next);
         if(next.url===source.url||!choices.some(p=>p.url===next.url))candidates.push(next);
        }
        continue;
       }
       const wait=error instanceof module.FigurePdfRetry?error.retryAfterMs:1500;
       // A long provider cooldown should leave the reader with a usable link.
       if(allowRetry&&wait<=12000){retry.push(source);delay=Math.max(delay,wait)}
      }
     }
     if(abort.signal.aborted)return;
     if(retry.length)retryTimer=setTimeout(()=>recover(false,retry),delay);
     else setRecovered(null);
    }).catch(()=>{
     if(abort.signal.aborted)return;
     if(allowRetry)retryTimer=setTimeout(()=>recover(false,sources),1500);
     else setRecovered(null);
    });
   };
   if(today)enqueueTodayFigure(abort.signal,run);
   else void run();
  };
  recover(detail,choices);
  return()=>{abort.abort();clearTimeout(retryTimer)};
 },[endpoint,pdf,alternates,detail,attempt,today]);
 if(recovered)return <><OriginalFigure figure={recovered} locale={locale} detail={detail} thumbnail={thumbnail}/>
  {detail&&saveFailed&&<button type="button" onClick={()=>{setSaveFailed(false);setAttempt({refresh:false})}}>{locale==='zh'?'重试保存配图':'Retry saving figure'}</button>}</>;
 if(thumbnail)return null;
 const zh=locale==='zh';
 const available=readable||replacement||pdf;
 const locate=()=>{
  setSourceChanged(false);
  setRecovered(undefined);
  setAttempt({refresh:true});
 };
 const label=pageLink?(zh?'原文图 '+pageLink.label+' · 第 '+pageLink.page+' 页':'Figure '+pageLink.label+' · page '+pageLink.page):
  available===pdf?(zh?'到原文 PDF 查看图表':'View figures in the source PDF'):
  available.version==='preprint'?(zh?'查看预印本 PDF':'View preprint PDF'):
  available.version==='accepted'?(zh?'查看接收稿 PDF':'View accepted manuscript PDF'):
  (zh?'查看发表版 PDF':'View published PDF');
 return <div className="pi-paper-figure-state" role="status">
  <p>{sourceChanged?(zh?'原图来源信息已变化，请重新定位原图。':'The figure source changed. Locate the figure again.'):
   recovered===undefined?(zh?'正在从开放 PDF 定位原图…':'Locating the original figure in the open PDF…'):
   pageLink?(zh?'已在原文定位图号，可打开对应页查看。':'The figure was located on the linked PDF page.'):
   readable?(zh?'暂未能定位可展示的图，可打开 PDF 核对。':'No inline figure could be located. Check the PDF.'):
   (zh?'暂时无法读取 PDF，可打开来源核对。':'The PDF could not be read. Check the source.')}</p>
  {!sourceChanged&&<a href={pageLink?.url||available.sourceUrl||available.url} target="_blank" rel="noreferrer">
   {pageLink?.version==='preprint'&&(zh?'预印本 · ':'Preprint · ')}{label} ↗</a>}
  {detail&&recovered===null&&<button type="button" onClick={locate}>{zh?'重新定位原图':'Retry PDF figure'}</button>}
  {recovered===null&&localFallback}
 </div>;
}


function PrivatePdfFigure({spaceId,paperId,title,locale}:{spaceId:string;paperId:string;title:string;locale:'zh'|'en'}){
 const zh=locale==='zh';
 const fileInput=useRef<HTMLInputElement>(null);
 const running=useRef<AbortController|null>(null);
 const [local,setLocal]=useState<LocalCrop|null>(null);
 const crop=local?.crop;
 const revision=useRef(0);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const key='/__local-paper-figure/'+encodeURIComponent(spaceId)+'/'+encodeURIComponent(paperId);
 useEffect(()=>{
  let current=true;
  const token=revision.current;
  void readPrivateCrop(key,title).then(saved=>{
   if(current&&revision.current===token&&saved)setLocal(saved);
  }).catch(()=>undefined);
  return()=>{current=false;running.current?.abort()};
 },[key,title]);
 const load=async(file:File)=>{
  revision.current++;
  running.current?.abort();
  const controller=new AbortController();
  running.current=controller;setBusy(true);setMessage('');
  try{
   const view=currentFigureView();
   if(file.size>24_000_000)throw Error('size');
   const {cropPdfDocument}=await import('../../lib/paper-pdf-crop');
   const next=await cropPdfDocument(await file.arrayBuffer(),[],controller.signal,title);
   controller.signal.throwIfAborted();
   if(!next)throw Error('missing');
   try{
    await savePrivateCrop(key,title,next,view,controller.signal);
    if(!controller.signal.aborted)setLocal({crop:next,storage:'device'});
   }catch{
    if(controller.signal.aborted||currentFigureView()!==view)return;
    setLocal({crop:next,storage:'visit'});
    setMessage(zh?'此图仅供本次查看，刷新后需重新选择 PDF。':'Available for this visit. Choose the PDF again after reloading.');
   }
  }catch(error){
   if(controller.signal.aborted)return;
   const reason=error instanceof Error?error.message:'';
   setMessage(reason==='paper-title-mismatch'?(zh?'文件题名与这篇论文不符，请选择对应的 PDF。':'The title does not match this paper. Choose its PDF.'):
    reason==='size'?(zh?'请选择小于 24 MB 的 PDF。':'Choose a PDF smaller than 24 MB.'):
    (zh?'未能从文件定位带图号的原图。':'Could not locate a numbered figure in this file.'));
  }finally{if(!controller.signal.aborted)setBusy(false)}
 };
 const remove=async()=>{
  if(!local||busy)return;
  revision.current++;
  setBusy(true);
  try{
   await removePrivateCrop(key,local.storage);
   setLocal(null);setMessage('');
  }catch{setMessage(zh?'未能清除本机存图，请重试。':'The local copy could not be removed. Try again.')}
  finally{setBusy(false)}
 };
 return <div className="pi-private-figure">
  {crop&&<OriginalFigure detail locale={locale} figure={{...crop,sourceUrl:'',credit:zh?'我的 PDF · 第 '+crop.pageNumber+' 页':'My PDF · page '+crop.pageNumber}}/>}
  <input type="file" ref={fileInput} hidden accept="application/pdf,.pdf" onChange={event=>{
   const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void load(file);
  }}/>
  {local?<button type="button" disabled={busy} onClick={()=>void remove()}>{local.storage==='visit'?(zh?'关闭图片':'Close figure'):
    busy?(zh?'正在移除本机存图…':'Removing local figure…'):!crop?(zh?'重试移除本机存图':'Retry removal'):(zh?'移除本机存图':'Remove local figure')}</button>:
   <button type="button" disabled={busy} onClick={()=>fileInput.current?.click()}>{busy?(zh?'正在本机定位原图…':'Locating the figure…'):(zh?'从我的 PDF 取图（仅本机）':'Use my PDF (this device only)')}</button>}
  {local&&!crop&&!message&&<p role="status">{zh?'上次移除尚未完成，请重试。':'Removal was interrupted. Please retry.'}</p>}
  {message&&<p role="status">{message}</p>}
 </div>;
}

export function PaperFigure({spaceId,paperId,demo,locale,detail=false,defer=false,thumbnail=false,today=false,coversReady=true,originalUrl,initial,savedCover,paperTitle}:{
 spaceId:string;paperId:string;demo:boolean;locale:'zh'|'en';detail?:boolean;defer?:boolean;thumbnail?:boolean;today?:boolean;coversReady?:boolean;paperTitle?:string;originalUrl?:string;initial?:PaperFigureResult|null;savedCover?:Figure;
}) {
 const [loaded,setLoaded]=useState<PaperFigureResult|null>(null),[retry,setRetry]=useState(0);
 const [visible,setVisible]=useState(detail||!defer&&!today);
 const [savedCoverFailed,setSavedCoverFailed]=useState(false);
 const [failedCovers,setFailedCovers]=useState<string[]>([]);
 const [openFallback,setOpenFallback]=useState(false);
 const [openChecked,setOpenChecked]=useState(false),[cropFallback,setCropFallback]=useState(false);
 const placeholder=useRef<HTMLSpanElement>(null);
 const preview=!detail&&!savedCoverFailed?savedCover:undefined;
 const result:PaperFigureResult|null|undefined=preview?{status:'available',figure:preview}:
  loaded?.status==='unavailable'&&initial?.status==='source_only'?initial:loaded??initial;
 const known=Boolean(preview||initial?.status==='no_figure'||initial?.figure&&(initial.moreFigures?.length||!detail&&initial.figure.method!=='pdf_crop'));
 const lookupReady=detail||!defer&&(!today||!thumbnail)||visible;
 const complete=Boolean(initial?.figure);
 useEffect(()=>{
  if(lookupReady||demo||known||!placeholder.current)return;
  return whenVisible(placeholder.current,today?'160px 0px':'800px',()=>setVisible(true));
 },[lookupReady,demo,known,today]);
 useEffect(()=>{
  if(demo||known||!lookupReady||!coversReady)return;
  const abort=new AbortController();
  let recovery:ReturnType<typeof setTimeout>|undefined;
  const tryAgain=(delay:number)=>{
   if(!retry)recovery=setTimeout(()=>setRetry(value=>value+1),delay);
  };
  const run=()=>requestPaperFigures(new URLSearchParams({spaceId,paperId,v:'12',...(detail?{gallery:'1'}:{thumbnail:'1'}),...(openFallback?{tier:'open'}:{}),...(retry?{retry:'1'}:{})}),abort.signal)
   .then(async response=>response.ok?response.json():[408,425,429].includes(response.status)||response.status>=500?{retryAfterMs:1500}:null)
   .then(data=>{
    if(abort.signal.aborted)return;
    const next=readFigureResult(data);
    if(next.figure||next.pdf||!complete&&!openFallback)
     setLoaded(current=>current?.status==='no_figure'&&next.status==='unavailable'?current:next);
    if(openFallback)setOpenChecked(true);
    if(!next.figure&&!next.pdf&&next.retryAfterMs)tryAgain(next.retryAfterMs);
   })
   .catch(()=>{
    if(abort.signal.aborted)return;
    if(openFallback)setOpenChecked(true);
    else if(!complete)setLoaded(current=>current?.status==='no_figure'?current:{status:'unavailable',figure:null});
    tryAgain(1500);
   });
  if(today)enqueueTodayFigure(abort.signal,run);
  else void run();
  return()=>{abort.abort();clearTimeout(recovery)};
 },[spaceId,paperId,demo,known,retry,detail,lookupReady,complete,openFallback,coversReady,today]);

 const zh=locale==='zh';
 const localFallback=detail&&paperTitle&&!demo?<PrivatePdfFigure key={JSON.stringify([spaceId,paperId,paperTitle])} spaceId={spaceId} paperId={paperId} title={paperTitle} locale={locale}/>:null;
 const tryOpen=!known&&!demo&&!openFallback&&result?.figure?.version==='published'?()=>setOpenFallback(true):undefined;
 const recoverImage=preview?()=>{setSavedCoverFailed(true);setVisible(true);setRetry(1)}:
  result?.figure&&storedThumbnail(result.figure.url)?()=>{if(!retry)setRetry(1)}:
  tryOpen||(openFallback&&!openChecked?undefined:result?.pdf?()=>setCropFallback(true):undefined);
 if((!today||coversReady&&lookupReady)&&(!thumbnail||lookupReady)&&result?.pdf&&(!result.figure||cropFallback))return <PdfRecoveredFigure key={JSON.stringify([spaceId,paperId,result.pdf,result.alternatePdfs,openFallback])} localFallback={localFallback} pdf={result.pdf} alternates={result.alternatePdfs} locale={locale} detail={detail} thumbnail={thumbnail} today={today}
  endpoint={'/api/paper-figure?'+new URLSearchParams({spaceId,paperId,pdf:'1',...(detail?{gallery:'1'}:{}),...(openFallback?{tier:'open'}:{})})}/>;
 if(result?.figure){
  const figures=[result.figure,...result.moreFigures||[]];
  if(!detail){
   const covers=figures.slice(0,3);
   const next=covers.find(item=>!failedCovers.includes(figureKey(item)));
   const cover=next||covers[covers.length-1];
   const key=figureKey(cover);
   return <OriginalFigure key={key} figure={cover} locale={locale} detail={false} thumbnail={thumbnail} progressive={today} lazy={defer||thumbnail} links={result.alternateFullTextUrl?undefined:result.linkedFigures}
    onUnavailable={recoverImage||((!openFallback||openChecked)&&next?()=>setFailedCovers(current=>current.includes(key)?current:[...current,key]):undefined)}/>;
  }
  if(figures.length===1)return <OriginalFigure key={figureKey(result.figure)} figure={result.figure} locale={locale} detail links={result.linkedFigures} onUnavailable={recoverImage}/>;
  return <div className="pi-paper-figures">
   {!result.alternateFullTextUrl&&result.linkedFigures?.map(item=><FigureSourceLink key={item.label+'|'+item.sourceUrl} item={item} zh={zh}/>)}
   <PaperFigureGallery key={figures.map(figureKey).join('\n')} figures={figures} locale={locale} onPrimaryUnavailable={recoverImage}/>
   {result.alternateFullTextUrl&&<details><summary>{zh?'图号与原文入口':'Figure links and full text'}</summary><div className="pi-public-figure-links">
    {result.linkedFigures?.map(item=><FigureSourceLink key={item.label+'|'+item.sourceUrl} item={item} zh={zh}/>)}
    <a href={result.alternateFullTextUrl} target="_blank" rel="noreferrer">{zh?'在线阅读全文与图表':'Read the full text and figures online'} ↗</a>
   </div></details>}
  </div>;
 }
 const noFigure=result?.status==='no_figure';
 const source=noFigure?result?.sourceUrl:result?.sourceUrl||initial?.sourceUrl||originalUrl;
 const sourceOnly=result?.status==='source_only';
 const loading=!demo&&!loaded&&!sourceOnly&&!noFigure;
 const publicPdf=result?.sourceNote==='public_pdf';
 const checkingAlternatives=detail&&sourceOnly&&!demo&&!loaded;
 const retryLookup=detail&&loaded&&!noFigure&&!demo&&<button type="button" onClick={()=>{setLoaded(null);setRetry(value=>value+1)}}>{zh?'重新查找':'Retry lookup'}</button>;
 const sourceMessage=result?.sourceNote==='subscription'
  ?(zh?'期刊全文需要机构订阅。':'Full text requires an institutional subscription.')
  :(zh?'已定位原图，可在原文查看。':'The original figure is located in the source.');
 if(!lookupReady&&!demo&&!known)return <span ref={placeholder} className="pi-paper-figure-observer" aria-hidden="true"/>;
 if(thumbnail){
  const guide=publicPdf&&result?.linkedFigures?.[0];
  return guide?<a className="pi-figure-source-link" href={guide.sourceUrl} target="_blank" rel="noreferrer">
   {zh?`原文图 ${guide.label} ↗`:`Original figure ${guide.label} ↗`}
  </a>:null;
 }
 if(!detail&&(loading||noFigure||!source))return null;
 if(publicPdf&&source){
  const guides=detail?result.linkedFigures:result.linkedFigures?.slice(0,1);
  return <div className="pi-paper-figure-state pi-public-figure-source" data-status="source_only" aria-busy={checkingAlternatives}>
   <strong>{zh?'出版方 PDF 图表':'Figures in the publisher PDF'}</strong>
   {checkingAlternatives&&<p role="status">{zh?'正在查找其他可展示的图源…':'Looking for another source of the original figures…'}</p>}
   <div className="pi-public-figure-links">
    {guides?.map(item=><FigureSourceLink key={item.label+'|'+item.sourceUrl} item={item} zh={zh}/>)}
    {(detail||!guides?.length)&&<a href={source} target="_blank" rel="noreferrer">{zh?'打开公开全文 PDF':'Open the public PDF'} ↗</a>}
    {detail&&result.alternateFullTextUrl&&<a href={result.alternateFullTextUrl} target="_blank" rel="noreferrer">{zh?'在线阅读全文与图表':'Read the full text and figures online'} ↗</a>}
    {retryLookup}
   </div>
   {!checkingAlternatives&&localFallback}
  </div>;
 }
 return <div className="pi-paper-figure-state" role="status" data-status={noFigure?'no_figure':sourceOnly?'source_only':loading?'loading':'unavailable'}>
  {detail&&<><strong>{zh?'论文配图':'Paper figures'}</strong>
   <p>{loading?(zh?'正在查找论文原图…':'Looking up the original figures…'):checkingAlternatives?(zh?'正在查找其他可展示的图源…':'Looking for another source of the original figures…'):noFigure?(zh?'已核对的全文版本无配图。':'The checked full-text version has no figures.'):sourceOnly?sourceMessage:(zh?'暂未取得可在此展示的原文图。':'No displayable original figures could be retrieved.')}</p></>}
  {detail&&sourceOnly&&Boolean(result?.linkedFigures?.length)
   ?result?.linkedFigures?.map(item=><FigureSourceLink key={item.label+'|'+item.sourceUrl} item={item} zh={zh}/>)
   :source&&<a href={source} target="_blank" rel="noreferrer">{noFigure?(zh?'查看已核对的全文':'Open the checked full text'):result?.sourceNote==='subscription'?(zh?'打开期刊页（需订阅）':'Open journal (subscription)'):(zh?'到原文查看图表':'Check figures in the paper')}</a>}
  {retryLookup}
  {!noFigure&&!loading&&!checkingAlternatives&&localFallback}
 </div>;
}

