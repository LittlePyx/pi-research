import {hasThirdPartyFigureCredit,type PaperFigure,type PaperFigurePdf} from './paper-figure';
import {workspaceFetch} from './workspace-request';

type TextItem={str:string;transform:number[];width:number;height:number};
type Page={
  getTextContent():Promise<{items:unknown[]}>;
  getViewport(options:{scale:number}):{width:number;height:number;convertToViewportPoint(x:number,y:number):number[]};
  render(options:{canvasContext:CanvasRenderingContext2D;viewport:ReturnType<Page['getViewport']>;background:string}):{promise:Promise<void>;cancel():void};
};
type PdfEngine={
  GlobalWorkerOptions:{workerSrc:string};
  getDocument(input:{data:ArrayBuffer;isEvalSupported:boolean;enableXfa:boolean}):{
    promise:Promise<{numPages:number;getPage(pageNumber:number):Promise<Page>}>;destroy():Promise<void>;
  };
};
const pdfModule='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const wordTokens=(value:string)=>value.normalize('NFKC').toLowerCase().match(/[a-z0-9]{3,}/g)||[];
function matchesCaption(title:string,caption:string){
  const expected=wordTokens(caption.replace(/^fig(?:ure)?\.?\s+\d+\s*[:.]?\s*/i,'')).slice(0,5);
  const actual=wordTokens(title);
  return expected.length>=3&&expected.slice(0,3).every((word,index)=>word===actual[index]);
}

type Strip={left:number;right:number;top:number;bottom:number;scale:number};
type PdfLine={text:string;left:number;top:number;bottom:number;span:number};

function firstFigureCaption(opening:string,line:PdfLine,lines:PdfLine[],right:number){
  const size=line.bottom-line.top;
  if(size<=0)return '';
  const continuation=lines.filter(item=>item.bottom>line.bottom+2&&item.bottom<line.bottom+16*size&&
    item.left>=line.left-3&&item.left<=line.left+size*2&&
    Math.abs(item.bottom-item.top-size)<size*.27).sort((left,right)=>left.bottom-right.bottom);
  const parts=[opening.trim()];
  let previous=line.bottom;
  for(const item of continuation){
    if(item.bottom-previous>size*1.65||/^fig(?:ure)?\.?\s+\d+\s*[:.]/i.test(item.text))break;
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

export async function cropPaperPdf(endpoint:string,source:PaperFigurePdf,signal:AbortSignal):Promise<PaperFigure|null>{
  const response=await workspaceFetch(endpoint,{signal});
  if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf'))return null;
  const data=await response.arrayBuffer();
  const engine=await import(/* @vite-ignore */ pdfModule) as PdfEngine;
  signal.throwIfAborted();
  engine.GlobalWorkerOptions.workerSrc=pdfModule.replace('pdf.min.mjs','pdf.worker.min.mjs');
  const task=engine.getDocument({data,isEvalSupported:false,enableXfa:false});
  const abort=()=>{void task.destroy().catch(()=>undefined)};
  signal.addEventListener('abort',abort,{once:true});
  try{
    const pdf=await task.promise;
    const candidates=new Map(source.figures.map(item=>[item.label,item.caption]));
    for(let pageNumber=1;pageNumber<=Math.min(pdf.numPages,14);pageNumber++){
      signal.throwIfAborted();
      const page=await pdf.getPage(pageNumber);
      const content=(await page.getTextContent()).items.filter((item):item is TextItem=>
        Boolean(item&&typeof item==='object'&&'str' in item&&typeof item.str==='string'&&'transform' in item));
      const viewport=page.getViewport({scale:1.6});
      if(viewport.width>1800||viewport.height>2300)continue;
      const lines=content.filter(item=>item.str.trim()&&item.transform.length>=6).map(item=>{
        const [left,baseline]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
        return {text:item.str.trim(),left,top:baseline-item.height*1.6,bottom:baseline,span:item.width*1.6};
      });
      for(const [index,line] of lines.entries()){
        const mark=line.text.match(/^fig(?:ure)?\.?\s+(\d+)\s*[.:](.*)$/i);
        if(!mark)continue;
        const neighbouring=lines.slice(index+1,index+4).filter(item=>Math.abs(item.bottom-line.bottom)<2&&item.left>=line.left);
        const text=[mark[2],...neighbouring.map(item=>item.text)].join(' ');
        const mid=viewport.width/2;
        const span=Math.max(line.left+line.span,...neighbouring.map(item=>item.left+item.span));
        const singleColumn=span<=mid+12||line.left>=mid-12;
        const left=Math.floor(Math.max(12,line.left-18));
        const right=Math.floor(Math.min(viewport.width-16,singleColumn&&left<mid-30?mid-4:Math.max(span+20,viewport.width-left)));
        const verified=candidates.get(mark[1]);
        const caption=verified&&matchesCaption(text,verified)?verified:
          !candidates.size&&mark[1]==='1'?firstFigureCaption(text,line,lines,right):'';
        if(!caption)continue;
        const above=lines.filter(item=>item.bottom<line.top-18&&item.left>=left-3&&item.left<right-24&&
          (item.text.length>=45||item.top<viewport.height*.08&&item.text.length>=12||
           item.left<line.left+5&&/^fig(?:ure)?\.?\s+\d+/i.test(item.text)));
        const top=Math.floor(Math.max(18,line.top-535,...above.map(item=>item.bottom+9)));
        const bottom=Math.floor(line.top-5);
        if(bottom-top<62)continue;
        const canvas=document.createElement('canvas');
        canvas.width=Math.floor(viewport.width);canvas.height=Math.floor(viewport.height);
        const drawing=canvas.getContext('2d',{willReadFrequently:true});
        if(!drawing)return null;
        const rendering=page.render({canvasContext:drawing,viewport,background:'#fff'});
        const stopDrawing=()=>rendering.cancel();
        signal.addEventListener('abort',stopDrawing,{once:true});
        try{await rendering.promise}finally{signal.removeEventListener('abort',stopDrawing)}
        const crop=artworkBounds(drawing,{left,right,top,bottom,scale:1.6});
        if(!crop)continue;
        const result=document.createElement('canvas');
        result.width=crop.width;result.height=crop.height;
        result.getContext('2d')?.drawImage(canvas,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);
        const url=result.toDataURL('image/png');
        return {url,label:mark[1],caption,credit:source.credit,version:source.version,method:'pdf_crop',license:'by/4.0',
          sourceUrl:(source.sourceUrl||source.url)+'#page='+pageNumber};
      }
    }
    return null;
  }finally{
    signal.removeEventListener('abort',abort);
    await task.destroy().catch(()=>undefined);
  }
}
