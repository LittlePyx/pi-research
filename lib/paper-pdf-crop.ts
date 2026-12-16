/// <reference types="vite/client" />
import {MAX_FIGURE_PDF_PAGES,figurePdfRevision,hasThirdPartyFigureCredit,type PaperFigure,type PaperFigurePdf} from './paper-figure';
import {workspaceFetch} from './workspace-request';
import {PDF_CROP_BYTES,PDF_THUMBNAIL_BYTES} from './paper-thumbnail';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const recoveredFigures=new Map<string,PaperFigure>();
const figureCacheName='pi-original-pdf-figures-v3';

async function openFigureCache(key:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  const hex=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
  return {cache:await caches.open(figureCacheName),url:new URL('/__saved-paper-figure/'+hex,location.origin).href};
}
const wordTokens=(value:string)=>value.normalize('NFKC').toLowerCase().match(/\p{Script=Han}|[\p{L}\p{N}]{3,}/gu)||[];
const pdfCaptionStart=/^(?:(Supplementary|Extended Data)\s+)?(?:fig(?:ure)?\.?\s*|图\s*)((?:ED|[A-Z])?[1-9]\d{0,2}(?:\.[1-9]\d?)?)(?![\da-z]|\.\d)\s*([.:：|｜—–])?\s*/i;
function matchesCaption(title:string,caption:string){
  const expected=wordTokens(caption.replace(pdfCaptionStart,'')).slice(0,5);
  const actual=wordTokens(title);
  return expected.length>=3&&expected.slice(0,3).every((word,index)=>word===actual[index]);
}

type Strip={left:number;right:number;top:number;bottom:number;scale:number};
type PdfLine={text:string;left:number;top:number;bottom:number;span:number};

function captionFromPdf(opening:string,line:PdfLine,lines:PdfLine[],right:number){
  const size=line.bottom-line.top;
  if(size<=0)return '';
  const continuation=lines.filter(item=>item.bottom>line.bottom+2&&item.bottom<line.bottom+16*size&&
    item.left>=line.left-3&&item.left<=line.left+size*2&&
    Math.abs(item.bottom-item.top-size)<size*.27).sort((left,right)=>left.bottom-right.bottom);
  const parts=[opening.trim()];
  let previous=line.bottom;
  for(const item of continuation){
    if(item.bottom-previous>size*1.65||pdfCaptionStart.test(item.text))break;
    if(item.bottom-previous>2){
      const row=lines.filter(fragment=>Math.abs(fragment.bottom-item.bottom)<2&&fragment.left>=item.left&&fragment.left<right)
        .sort((left,right)=>left.left-right.left);
      parts.push(row.map(fragment=>fragment.text).join(' '));
      previous=item.bottom;
    }
  }
  const caption=parts.join(' ').trim();
  return wordTokens(caption).length>=4&&!hasThirdPartyFigureCredit(caption)?caption.slice(0,800):'';
}

function artworkBounds(context:CanvasRenderingContext2D,strip:Strip){
  const {left,right,top,bottom,scale}=strip;
  const width=right-left,height=bottom-top;
  if(width<120||height<60)return null;
  const pixels=context.getImageData(left,top,width,height).data;
  let minX=width,maxX=-1,first=-1,last=-1,inkCount=0;
  const maxGap=Math.round(scale*25);
  for(let row=height-1;row>=0;row--){
    let rowMin=width,rowMax=-1,ink=0;
    for(let column=0;column<width;column++){
      const index=(row*width+column)*4;
      if(Math.min(pixels[index],pixels[index+1],pixels[index+2])>=218)continue;
      rowMin=Math.min(rowMin,column);rowMax=column;ink++;
    }
    if(ink>=Math.round(scale*3)){
      if(last<0&&height-row>scale*36)return null;
      if(last<0)last=row;
      first=row;
      minX=Math.min(minX,rowMin);maxX=Math.max(maxX,rowMax);inkCount+=ink;
    }else if(first>=0&&first-row>maxGap)break;
  }
  if(first<scale*5||last-first<scale*38||maxX-minX<scale*80||inkCount<750)return null;
  const pad=Math.ceil(scale*4);
  const x=Math.max(left,left+minX-pad),y=Math.max(top,top+first-pad);
  return {x,y,width:Math.min(right,left+maxX+pad)-x,height:Math.min(bottom,top+last+pad)-y};
}

type Bounds={left:number;top:number;right:number;bottom:number};

function embeddedGroups(ops:typeof import('pdfjs-dist').OPS, list:{fnArray:number[];argsArray:unknown[][]},
  viewport:{transform:number[];width:number;height:number}) {
  let matrix=new DOMMatrix(viewport.transform);
  const stack:DOMMatrix[]=[];
  const groups:Bounds[]=[];
  for(let i=0;i<list.fnArray.length;i++){
    const fn=list.fnArray[i],args=list.argsArray[i];
    if(fn===ops.save||fn===ops.paintFormXObjectBegin){
      stack.push(matrix);
      if(fn===ops.paintFormXObjectBegin&&Array.isArray(args?.[0]))matrix=matrix.multiply(new DOMMatrix(args[0]));
    }else if(fn===ops.restore||fn===ops.paintFormXObjectEnd){
      matrix=stack.pop()||matrix;
    }else if(fn===ops.transform){
      matrix=matrix.multiply(new DOMMatrix(args as number[]));
    }else if(fn===ops.paintImageXObject||fn===ops.paintInlineImageXObject){
      const corners=[[0,0],[0,1],[1,0],[1,1]].map(([x,y])=>matrix.transformPoint({x,y}));
      const box={left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),
        top:Math.min(...corners.map(p=>p.y)),bottom:Math.max(...corners.map(p=>p.y))};
      if(box.right-box.left<7||box.bottom-box.top<7||box.bottom-box.top>viewport.height*.85)continue;
      // Publishers may split one picture into contiguous tiles.
      for(let j=groups.length-1;j>=0;j--){
        const other=groups[j];
        if(other.left>box.right+3||box.left>other.right+3||other.top>box.bottom+3||box.top>other.bottom+3)continue;
        box.left=Math.min(box.left,other.left);box.right=Math.max(box.right,other.right);
        box.top=Math.min(box.top,other.top);box.bottom=Math.max(box.bottom,other.bottom);
        groups.splice(j,1);
      }
      groups.push(box);
    }
  }
  return groups;
}

function neighboringImage(groups:Bounds[],caption:PdfLine,lines:PdfLine[],width:number,height:number,scale:number){
  const candidates=groups.filter(box=>{
    const above=box.bottom<=caption.top+2;
    const gap=above?caption.top-box.bottom:box.top-caption.bottom;
    const gapStart=above?box.bottom:caption.bottom;
    const gapEnd=above?caption.top:box.top;
    if(gap< -2||gap>48*scale||box.right-box.left<80*scale||box.bottom-box.top<38*scale||
       box.left< -2||box.right>width+2||box.top<0||box.bottom>height||
       box.right<caption.left+35*scale||box.left>caption.left+width*.3)return false;
    return !lines.some(line=>line.top>=gapStart+2&&line.bottom<gapEnd-2&&line.left<box.right&&line.left+line.span>box.left&&line.text.length>25);
  });
  // Multiple separate panels need the full layout-based crop.
  if(candidates.length!==1)return;
  const box=candidates[0];
  const x=Math.max(0,Math.floor(box.left-3)),y=Math.max(0,Math.floor(box.top-3));
  return {x,y,width:Math.min(width,Math.ceil(box.right+3))-x,height:Math.min(height,Math.ceil(box.bottom+3))-y};
}

function boundedCropPng(original:HTMLCanvasElement) {
  let canvas=original;
  for(let attempt=0;attempt<6;attempt++){
    const url=canvas.toDataURL('image/png');
    const bytes=Math.ceil((url.length-'data:image/png;base64,'.length)*0.75);
    if(bytes<=PDF_CROP_BYTES)return url;
    const factor=Math.min(.85,Math.sqrt(PDF_CROP_BYTES/bytes)*.94);
    const smaller=document.createElement('canvas');
    smaller.width=Math.floor(canvas.width*factor);
    smaller.height=Math.floor(canvas.height*factor);
    if(smaller.width<160||smaller.height<60)return;
    const drawing=smaller.getContext('2d');
    if(!drawing)return;
    drawing.imageSmoothingQuality='high';
    drawing.drawImage(original,0,0,smaller.width,smaller.height);
    canvas=smaller;
  }
}

export class FigurePdfChanged extends Error {
  constructor(readonly pdf?:PaperFigurePdf){super('PDF catalogue changed')}
}

export class FigurePdfRetry extends Error {
  readonly retryAfterMs:number;
  constructor(response:Response){
    super('PDF source temporarily unavailable');
    const delay=response.headers.get('Retry-After')?.trim();
    const ms=delay&&/^\d+$/.test(delay)?Number(delay)*1000:delay?Date.parse(delay)-Date.now():0;
    this.retryAfterMs=Math.max(1500,ms||0);
  }
}

export async function cropPaperPdf(endpoint:string,source:PaperFigurePdf,signal:AbortSignal,onPage?:(label:string,page:number)=>void,onRead?:()=>void,refresh=false):Promise<PaperFigure|null>{
  signal.throwIfAborted();
  // Keep a relative path so this GET still participates in the current
  // workspace check. Always select the edition, including the first one.
  const request=new URL(endpoint,location.origin);
  request.searchParams.set('pdfSource',source.url);
  request.searchParams.set('pdfRevision',await figurePdfRevision(source));
  const cacheKey=request.pathname+request.search;
  signal.throwIfAborted();
  const cached=!refresh&&recoveredFigures.get(cacheKey);
  if(cached)return cached;
  const persistent=await openFigureCache(cacheKey).catch(()=>null);
  if(persistent&&!refresh){
    const response=await persistent.cache.match(persistent.url).catch(()=>undefined);
    const saved=await response?.json().catch(()=>null) as PaperFigure|undefined;
    signal.throwIfAborted();
    if(saved?.method==='pdf_crop'&&saved.url?.startsWith('data:image/png;base64,')&&saved.url.length<=1_000_000)return saved;
  }
  const response=await workspaceFetch(cacheKey,{signal,cache:refresh?'reload':'default'});
  if(response.status===404){
    const info=await response.json().catch(()=>null) as {code?:string;pdf?:PaperFigurePdf}|null;
    if(info?.code==='source_changed'&&info.pdf)throw new FigurePdfChanged(info.pdf);
    return null;
  }
  if(response.status===408||response.status===425||response.status===429||response.status>=500)throw new FigurePdfRetry(response);
  if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf'))return null;
  const data=await response.arrayBuffer();
  const crop=await cropPdfDocument(data,source.figures,signal,undefined,onPage);
  signal.throwIfAborted();
  onRead?.();
  if(!crop)return null;
  const {url,label,caption,pageNumber}=crop;
  const figure:PaperFigure={url,label,caption,credit:source.credit,version:source.version,method:'pdf_crop',license:source.license,
    sourceUrl:(source.sourceUrl||source.url)+'#page='+pageNumber};
  signal.throwIfAborted();
  if(url.length<=1_000_000){
    if(recoveredFigures.size>=8)recoveredFigures.delete(recoveredFigures.keys().next().value!);
    recoveredFigures.set(cacheKey,figure);
    if(persistent){
      await (async()=>{
        await persistent.cache.put(persistent.url,Response.json(figure));
        const entries=await persistent.cache.keys();
        await Promise.all(entries.slice(0,Math.max(0,entries.length-24)).map(entry=>persistent.cache.delete(entry)));
      })().catch(()=>undefined);
    }
  }
  return figure;
}

export async function cropPdfDocument(data:ArrayBuffer,figures:PaperFigurePdf['figures'],signal:AbortSignal,paperTitle?:string,onPage?:(label:string,page:number)=>void) {
  const engine=await import('pdfjs-dist');
  signal.throwIfAborted();
  engine.GlobalWorkerOptions.workerSrc=pdfWorkerUrl;
  const task=engine.getDocument({data,isEvalSupported:false,enableXfa:false});
  const abort=()=>{void task.destroy().catch(()=>undefined)};
  signal.addEventListener('abort',abort,{once:true});
  try{
    const pdf=await task.promise;
    if(paperTitle){
      const page=await pdf.getPage(1);
      const content=await page.getTextContent();
      const normalize=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      const expected=normalize(paperTitle);
      const opening=content.items.flatMap(item=>'str' in item?[item.str]:[]).join(' ').split(/\b(?:abstract|references|bibliography)\b|摘要|参考文献/i)[0];
      const firstPage=normalize(opening);
      const info=(await pdf.getMetadata().catch(()=>null))?.info as {Title?:string}|undefined;
      if(!expected||!firstPage.includes(expected)&&normalize(info?.Title||'')!==expected)throw Error('paper-title-mismatch');
    }
    const candidates=new Map(figures.map(item=>[item.label,item.caption]));
    for(let pageNumber=1;pageNumber<=Math.min(pdf.numPages,MAX_FIGURE_PDF_PAGES);pageNumber++){
      signal.throwIfAborted();
      const page=await pdf.getPage(pageNumber);
      const content=(await page.getTextContent()).items.filter(item=>'str' in item);
      const native=page.getViewport({scale:1});
      const scale=Math.min(1.6,1800/native.width,2300/native.height);
      const viewport=page.getViewport({scale});
      const lines=content.filter(item=>item.str.trim()&&item.transform.length>=6).map(item=>{
        const [left,baseline]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
        return {text:item.str.trim(),left,top:baseline-item.height*scale,bottom:baseline,span:item.width*scale};
      });
      let groups:Bounds[]|undefined;
      for(const [index,line] of lines.entries()){
        // Bold labels, punctuation and caption text are often separate PDF text objects.
        const fragments=[line];
        for(const item of lines.slice(index+1,index+9)){
          const last=fragments[fragments.length-1],gap=item.left-last.left-last.span;
          if(Math.abs(item.bottom-line.bottom)>2||gap < -2||gap>Math.max(12,line.bottom-line.top))break;
          fragments.push(item);
        }
        const row=fragments.map(item=>item.text).join(' ');
        const mark=row.match(pdfCaptionStart);
        if(!mark)continue;
        const number=mark[2].toUpperCase();
        const label=mark[1]&&/^\d/.test(number)?(mark[1].toLowerCase()==='supplementary'?'S':'ED')+number:number;
        const neighbouring=fragments.slice(1);
        const text=row.slice(mark[0].length);
        const mid=viewport.width/2;
        const span=Math.max(line.left+line.span,...neighbouring.map(item=>item.left+item.span));
        const singleColumn=span<=mid+12||line.left>=mid-12;
        const left=Math.floor(Math.max(12,line.left-18));
        const right=Math.floor(Math.min(viewport.width-16,singleColumn&&left<mid-30?mid-4:Math.max(span+20,viewport.width-left)));
        const verified=candidates.get(label);
        // An unpunctuated label also occurs in running text. Require adjacent artwork.
        if(!mark[3]&&!verified&&/^(?:shows?|illustrates?|presents?|depicts?|describes?|is|was|显示|表明|说明)/i.test(text))continue;
        const caption=verified&&matchesCaption(text,verified)?verified:
          !candidates.size?captionFromPdf(text,line,lines,right):'';
        if(!caption)continue;
        const above=lines.filter(item=>item.bottom<line.top-18&&item.left>=left-3&&item.left<right-24&&
          (item.text.length>=45||item.top<viewport.height*.08&&item.text.length>=12||
           item.left<line.left+5&&pdfCaptionStart.test(item.text)));
        const top=Math.floor(Math.max(18,line.top-535,...above.map(item=>item.bottom+9)));
        const bottom=Math.floor(line.top-5);
        groups??=embeddedGroups(engine.OPS,await page.getOperatorList(),viewport);
        let crop=neighboringImage(groups,line,lines,viewport.width,viewport.height,scale);
        if(!mark[3]&&!verified&&!crop)continue;
        onPage?.(label,pageNumber);
        const render=async(canvas:HTMLCanvasElement,transform?:number[])=>{
          const drawing=canvas.getContext('2d',{willReadFrequently:!transform});
          if(!drawing)throw Error('Canvas unavailable');
          const job=page.render({canvasContext:drawing,viewport,transform,background:'#fff'});
          const stop=()=>job.cancel();
          signal.addEventListener('abort',stop,{once:true});
          try{await job.promise}finally{signal.removeEventListener('abort',stop)}
          return drawing;
        };
        if(!crop){
          if(bottom-top<62)continue;
          const sheet=document.createElement('canvas');
          sheet.width=Math.floor(viewport.width);sheet.height=Math.floor(viewport.height);
          crop=artworkBounds(await render(sheet),{left,right,top,bottom,scale})||undefined;
          sheet.width=sheet.height=0;
        }
        if(!crop)continue;
        const result=document.createElement('canvas');
        const factor=Math.min(2.5,1800/crop.width,2300/crop.height);
        result.width=Math.floor(crop.width*factor);result.height=Math.floor(crop.height*factor);
        await render(result,[factor,0,0,factor,-crop.x*factor,-crop.y*factor]);
        const url=boundedCropPng(result);
        if(!url)continue;
        return {url,label,caption,pageNumber};
      }
    }
    return null;
  }finally{
    signal.removeEventListener('abort',abort);
    await task.destroy().catch(()=>undefined);
  }
}

export async function persistPaperPdfCrop(endpoint:string,source:PaperFigurePdf,figure:PaperFigure,signal:AbortSignal) {
  const page=figure.sourceUrl.match(/#page=(\d+)$/)?.[1];
  if(!page||!figure.label||!figure.url.startsWith('data:image/png;base64,')||figure.url.length>1_000_000)return false;
  const original=await (await fetch(figure.url,{signal})).blob();
  if(original.size>PDF_CROP_BYTES)return false;
  const bitmap=await createImageBitmap(original);
  const canvas=document.createElement('canvas');
  const scale=Math.min(288/bitmap.width,216/bitmap.height,1);
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const drawing=canvas.getContext('2d');
  try{
    if(!drawing)return false;
    drawing.drawImage(bitmap,0,0,canvas.width,canvas.height);
  }finally{bitmap.close()}
  const thumbnail=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.78));
  if(thumbnail?.type!=='image/webp'||thumbnail.size>PDF_THUMBNAIL_BYTES)return false;
  const url=new URL(endpoint,location.origin);
  url.searchParams.delete('pdf');
  url.searchParams.set('label',figure.label);
  url.searchParams.set('page',page);
  url.searchParams.set('pdfSource',source.url);
  url.searchParams.set('pdfRevision',await figurePdfRevision(source));
  url.searchParams.set('thumbBytes',String(thumbnail.size));
  const body=new Blob([thumbnail,original],{type:'application/octet-stream'});
  const headers={'Content-Type':'application/octet-stream','X-Figure-Caption':encodeURIComponent(Array.from(figure.caption||'').slice(0,450).join(''))};
  for(let attempt=0;attempt<2;attempt++){
    signal.throwIfAborted();
    const response=await workspaceFetch(url,{method:'POST',signal,headers,body}).catch(()=>null);
    if(response?.status===204)return true;
    if(response?.status===409){
      const info=await response.json().catch(()=>null) as {code?:string}|null;
      if(info?.code==='source_changed')throw new FigurePdfChanged();
    }
    if(response&&response.status<500&&![408,425,429].includes(response.status))break;
    if(!attempt)await new Promise(resolve=>setTimeout(resolve,800));
  }
  return false;
}
