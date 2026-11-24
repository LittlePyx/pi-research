import {normalizeWorkTitle} from './discovery/arxiv';
export type PaperFigure={url:string;additionalUrls?:string[];caption:string;captionEn?:string;sourceUrl:string;label?:string;credit?:string;version?:'preprint'};
export type PaperFigureResult={status:'available'|'no_figure'|'unavailable';figure:PaperFigure|null};
export type PaperFigureGuide={labels:string[];labelsEn:string[];caption:string;captionEn:string;source:string;label?:string};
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
 for(const block of figureBlocks(document)){
  const caption=plain([...block.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)].at(-1)?.[1]||'');
  const label=caption.match(/^Figure\s+([1-9]\d*)\b/i)?.[1];
  if(!label)continue;
  const images=block.match(/<img\b[^>]*>/gi)||[];
  if(images.length===0||images.length>8)continue;
  const urls=images.map(tag=>{
   const src=attribute(tag,'src');
   if(!src)return '';
   try {
    for(const base of [sourceUrl+'/',sourceUrl]){
     const image=new URL(src,base);
     const imageDocument=image.pathname.slice(6).replace(/\/[^/]+$/,'').replace(/v\d+$/,'');
     if(image.protocol==='https:'&&image.hostname==='arxiv.org'&&!image.username&&!image.password&&!image.port&&imageDocument===documentId&&/^\/html\/[\w./-]+\.(?:png|jpe?g|webp|svg)$/i.test(image.pathname))return image.href;
    }
   }catch{ /* Another numbered figure may have usable assets. */ }
   return '';
  });
  if(urls.some(url=>!url))continue;
  const [url,...additionalUrls]=urls;
  const anchor=attribute(block.split('>')[0],'id');
  return {status:'available',figure:{url,additionalUrls,label,caption:caption.slice(0,2000),sourceUrl:anchor?sourceUrl+'#'+encodeURIComponent(anchor):sourceUrl}};
 }
 if(article&&/\bltx_section\b/.test(article)&&!/\bltx_figure\b|<(?:figure|img|svg|picture|object|canvas)\b/i.test(article))return {status:'no_figure',figure:null};
 return unavailable;
}
export async function boundedFigureHtml(response:Response) {
 if(!response.ok||!response.headers.get('content-type')?.includes('text/html')||!response.body)return '';
 const reader=response.body.getReader();let length=0;const parts:Uint8Array[]=[];
 try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2_000_000){await reader.cancel();return ''}parts.push(value)}}finally{reader.releaseLock()}
 const buffer=new Uint8Array(length);let offset=0;for(const part of parts){buffer.set(part,offset);offset+=part.length}return new TextDecoder().decode(buffer);
}
