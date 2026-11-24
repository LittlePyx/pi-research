import {normalizeWorkTitle} from './discovery/arxiv.ts';
export type PaperFigure={url:string;additionalUrls?:string[];caption:string;captionEn?:string;sourceUrl:string;label?:string;credit?:string;version?:'preprint';license?:'by/4.0'|'by-nc-nd/4.0'};
export type PaperFigureLink={label:string;sourceUrl:string;caption?:string;captionEn?:string};
export type PaperFigureResult={
 status:'available'|'no_figure'|'unavailable'|'source_only';
 figure:PaperFigure|null;
 moreFigures?:PaperFigure[];
 sourceUrl?:string;
 linkedFigures?:PaperFigureLink[];
 sourceNote?:'subscription'|'reuse'|'public_pdf';
};
export const MAX_PAPER_FIGURES=12;

const numberedFigure=/^(?:(Supplementary|Extended Data)\s+)?Fig(?:ure)?\.?\s*((?:ED|S)?[1-9]\d*)\b/i;
export function paperFigureLabel(text:string) {
 const match=text.match(numberedFigure);
 if(!match)return '';
 const number=match[2].toUpperCase();
 return /^\d/.test(number)&&match[1]?(match[1].toLowerCase()==='supplementary'?'S':'ED')+number:number;
}

export function hasThirdPartyFigureCredit(caption:string) {
 return /©|\bcopyright\b|\bthird[- ]party\b|\b(?:reproduced|adapted)\s+(?:from|with permission)\b|\bmap data\b|\b(?:openstreetmap|mapbox|google earth|google maps)\b/i.test(caption);
}

function figurePriority(figure:PaperFigure) {
 const opening=figure.caption.replace(numberedFigure,'').replace(/^\s*[:.—–-]?\s*/,'').split(/[.:;!?](?:\s|$)/,1)[0];
 const methods=/\b(?:schematic|illustration|concept(?:ual)? diagram|flow\s*chart|work\s*flow|protocol|architecture|apparatus|set[ -]?up|(?:chip|device|system) layout|network topology)\b/i;
 const result=/\b(?:results?|measurements?|performance|data|distributions?|histograms?|curves?)\b/i;
 const firstMethod=opening.search(methods),firstResult=opening.search(result);
 const describesMethod=firstMethod>=0&&(firstResult<0||firstMethod<firstResult);
 const supplement=/^(?:ED|S)\d/i.test(figure.label||'');
 return describesMethod?(supplement?1:0):(supplement?3:2);
}

export function selectPaperFigures(figures:PaperFigure[],preserveLead=false):PaperFigureResult {
 const unique=figures.filter((figure,index)=>figures.findIndex(item=>figure.label?item.label===figure.label:item.url===figure.url)===index);
 if(!unique.length)return {status:'unavailable',figure:null};
 const priority=unique.map(figure=>({figure,priority:figurePriority(figure)})).sort((a,b)=>a.priority-b.priority);
 const figure=preserveLead?unique[0]:priority[0].figure;
 const chosen=new Set(priority.filter(item=>item.figure!==figure).slice(0,MAX_PAPER_FIGURES-1).map(item=>item.figure));
 const moreFigures=unique.filter(item=>chosen.has(item));
 return {status:'available',figure,moreFigures};
}
export function figureArxivId(url:string,doi:string|null) {
 let path='';
 try {const u=new URL(url);if(u.protocol==='https:'&&u.hostname==='arxiv.org')path=u.pathname.replace(/^\/(?:abs|pdf|html)\//,'').replace(/\.pdf$/,'')}catch{ /* A DOI can still identify an arXiv paper when its URL is absent or invalid. */ }
 if(!path&&doi?.toLowerCase().startsWith('10.48550/arxiv.'))path=doi.slice(15);
 return /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/.test(path)?path:'';
}
function plain(value:string) {
 return value.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(_,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):'').replace(/\s+/g,' ').trim();
}
function attribute(tag:string,name:string) {return tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\']([^"\']*)["\']','i'))?.[1]||''}
function* figureBlocks(html:string) {
 let depth=0,start=0;
 for(const tag of html.matchAll(/<\/?figure\b[^>]*>/gi)){
  if(!tag[0].startsWith('</')){
   if(depth++===0)start=tag.index;
  }else if(depth>0&&--depth===0){
   yield html.slice(start,tag.index+tag[0].length);
  }
 }
}
export function arxivFigureResult(html:string,id:string,title:string):PaperFigureResult {
 const unavailable={status:'unavailable',figure:null} as const;
 const sourceUrl='https://arxiv.org/html/'+id;
 const meta=(html.match(/<meta\b[^>]*>/gi)||[]).find(tag=>attribute(tag,'name')==='citation_title');
 const heading=html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||'';
 if(!heading&&!meta||normalizeWorkTitle(plain(meta?attribute(meta,'content'):heading))!==normalizeWorkTitle(title))return unavailable;
 const article=(html.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi)||[]).find(block=>attribute(block.split('>')[0],'class').split(/\s+/).includes('ltx_document'));
 const document=article||html;
 const documentId=id.replace(/v\d+$/,'');
 const allowSvgObjects=/<a\b[^>]*\bid=["']license-tr["'][^>]*>\s*License:\s*CC BY 4\.0\s*<\/a>/i.test(html);
 const figures:PaperFigure[]=[];
 const linkedFigures:PaperFigureLink[]=[];
 for(const block of figureBlocks(document)){
  const caption=plain([...block.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)].at(-1)?.[1]||'');
  const label=paperFigureLabel(caption);
  if(!label)continue;
  const anchor=attribute(block.split('>')[0],'id');
  const figureUrl=anchor?sourceUrl+'#'+encodeURIComponent(anchor):sourceUrl;
  if(hasThirdPartyFigureCredit(caption)){
   if(anchor)linkedFigures.push({label,sourceUrl:figureUrl});
   continue;
  }
  const images=[...block.matchAll(/<(img|object)\b[^>]*>/gi)].filter(([tag,kind])=>
   kind.toLowerCase()==='img'||(allowSvgObjects&&attribute(tag,'type').toLowerCase()==='image/svg+xml'));
  if(images.length===0||images.length>8)continue;
  const urls=images.map(([tag,kind])=>{
   const svg=kind.toLowerCase()==='object';
   const src=attribute(tag,svg?'data':'src');
   if(!src)return '';
   try {
    for(const base of [sourceUrl+'/',sourceUrl]){
     const image=new URL(src,base);
     const imageDocument=image.pathname.slice(6).replace(/\/[^/]+$/,'').replace(/v\d+$/,'');
     if(image.protocol==='https:'&&image.hostname==='arxiv.org'&&!image.username&&!image.password&&!image.port&&imageDocument===documentId
      &&/^\/html\/[\w./-]+\.(?:png|jpe?g|webp|svg)$/i.test(image.pathname)&&(!svg||/\.svg$/i.test(image.pathname)))return image.href;
    }
   }catch{ /* Another numbered figure may have usable assets. */ }
   return '';
  });
  if(urls.some(url=>!url))continue;
  const [url,...additionalUrls]=new Set(urls);
  figures.push({url,additionalUrls,label,caption:caption.slice(0,2000),version:'preprint',sourceUrl:figureUrl});
 }
 if(figures.length){
  const result=selectPaperFigures(figures);
  return linkedFigures.length?{...result,linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES)}:result;
 }
 if(linkedFigures.length)return {status:'source_only',figure:null,sourceNote:'reuse',sourceUrl:linkedFigures[0].sourceUrl,linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES)};
 if(article&&/\bltx_section\b/.test(article)&&!/\bltx_figure\b|<(?:figure|img|svg|picture|object|canvas)\b/i.test(article))return {status:'no_figure',figure:null};
 return unavailable;
}
export async function boundedFigureHtml(response:Response,contentType='text/html') {
 if(!response.ok||!response.headers.get('content-type')?.includes(contentType)||!response.body)return '';
 const reader=response.body.getReader();let length=0;const parts:Uint8Array[]=[];
 try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2_000_000){await reader.cancel();return ''}parts.push(value)}}finally{reader.releaseLock()}
 const buffer=new Uint8Array(length);let offset=0;for(const part of parts){buffer.set(part,offset);offset+=part.length}return new TextDecoder().decode(buffer);
}
