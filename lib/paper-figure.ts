import {normalizeWorkTitle} from './discovery/arxiv.ts';
import {parseDataCiteArxivRecords} from './discovery/datacite.ts';
import {publicationText} from './publication-text.ts';
import { figureArxivId, INLINE_FIGURE_PREFIX, MAX_INLINE_FIGURE_URL } from './paper-source-identity.ts';
export { figureArxivId, INLINE_FIGURE_PREFIX, MAX_INLINE_FIGURE_URL, localFigureThumbnailUrl } from './paper-source-identity.ts';
export type PaperFigure={url:string;originalUrl?:string;additionalUrls?:string[];caption:string;captionEn?:string;sourceUrl:string;label?:string;credit?:string;creditUrl?:string;version?:'published'|'preprint'|'accepted';license?:'by/4.0'|'cc0/1.0'|'by-nc-nd/4.0'|'optica-vor-oa';method?:'pdf_crop'};
export type PaperFigureLink={label:string;sourceUrl:string;caption?:string;captionEn?:string};
export type PaperFigurePdf={license?:'by/4.0'|'optica-vor-oa';url:string;sourceUrl?:string;version:'published'|'preprint'|'accepted';credit:string;figures:{label:string;caption:string}[]};
export type PaperFigureResult={
 status:'available'|'no_figure'|'unavailable'|'source_only';
 figure:PaperFigure|null;
 moreFigures?:PaperFigure[];
 sourceUrl?:string;
 linkedFigures?:PaperFigureLink[];
 alternateFullTextUrl?:string;
 sourceNote?:'subscription'|'reuse'|'public_pdf';
 retryAfterMs?:number;
 pdf?:PaperFigurePdf;
 alternatePdfs?:PaperFigurePdf[];
};
export const MAX_PAPER_FIGURES=12;
// Match the public catalogue at download and save time, even when an
// archive keeps the same URL while the edition or permission changes.
// This is a consistency check only. The route verifies ownership and
// resolves the authorised PDF independently for both requests.
export async function figurePdfRevision(pdf:PaperFigurePdf){
  const bytes=new TextEncoder().encode(JSON.stringify([pdf.url,pdf.sourceUrl,pdf.version,pdf.credit,pdf.license,
    pdf.figures.map(({label,caption})=>[label,caption])]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export const MAX_FIGURE_PDF_PAGES=48;
export const pdfFigureLabel=/^(?:ED|[A-Z])?[1-9]\d{0,2}(?:\.[1-9]\d?)?$/;
const numberedFigure=/^(?:(Supplementary|Extended Data)\s+)?Fig(?:ure)?\.?\s*((?:ED|[A-Z])?[1-9]\d{0,2}(?:\.[1-9]\d?)?)\b/i;
export function paperFigureLabel(text:string) {
 const match=text.match(numberedFigure);
 if(!match)return '';
 const number=match[2].toUpperCase();
 return /^\d/.test(number)&&match[1]?(match[1].toLowerCase()==='supplementary'?'S':'ED')+number:number;
}

export function hasThirdPartyFigureCredit(caption:string) {
 return /©|&copy;|&#(?:169|xa9);|\bcopyright\b|\bthird[- ]party\b|\b(?:reproduced|adapted)\s+(?:from|with permission)\b|\bmap data\b|\b(?:openstreetmap|mapbox|google earth|google maps)\b/i.test(caption);
}

function figurePriority(figure:PaperFigure) {
 if(figure.label==='GA')return 5;
 const opening=figure.caption.replace(numberedFigure,'').replace(/^\s*[:.—–-]?\s*/,'').split(/[.:;!?](?:\s|$)/,1)[0];
 const methods=/\b(?:schematic|illustration|concept(?:ual)? diagram|flow\s*chart|work\s*flow|scheme (?:for|of)|protocol|architecture|apparatus|set[ -]?up|(?:chip|device|system) layout|network topology|(?:families|family) of [\w -]*codes|code tilings?)\b/i;
 const result=/\b(?:results?|measurements?|performance|data|distributions?|histograms?|curves?|autocorrelation)\b/i;
 const firstMethod=opening.search(methods),firstResult=opening.search(result);
 const describesMethod=firstMethod>=0&&(firstResult<0||firstMethod<firstResult);
 const supplement=/^(?:ED|S)\d/i.test(figure.label||'');
 if(figure.label==='1'&&(describesMethod||firstResult<0))return 0;
 return describesMethod?(supplement?2:1):(supplement?4:3);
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
function plain(value:string) {
 return value.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(_,n)=>Number(n)<=0x10ffff?String.fromCodePoint(Number(n)):'').replace(/\s+/g,' ').trim();
}
function attribute(tag:string,name:string) {return tag.match(new RegExp('\\b'+name+'\\s*=\\s*["\']([^"\']*)["\']','i'))?.[1]||''}

export function sameFigureTitle(left:string,right:string){
 const a=normalizeWorkTitle(left),b=normalizeWorkTitle(right);
 if(!a||!b)return false;
 if(a===b)return true;
 // Only permit joining words at a written hyphen. Preserve all other word boundaries.
 const hyphenPattern=(value:string)=>new RegExp('^'+value.normalize('NFKC')
  .split(/(?<=\p{L})[-\u2010\u2011](?=\p{L})/u).map(normalizeWorkTitle).join(' ?')+'$','u');
 return hyphenPattern(left).test(b)||hyphenPattern(right).test(a);
}

export function dataCiteFigureSearch(title:string,doi?:string|null) {
 const url=new URL('https://api.datacite.org/dois');
 const titleQuery='titles.title:"'+title.trim().slice(0,300).replace(/["\\]/g,' ')+'"';
 const doiQuery=doi&&/^10\.\d{4,9}\/[a-z\d._;():/+-]+$/i.test(doi)?'relatedIdentifiers.relatedIdentifier:"'+doi+'"':'';
 url.searchParams.set('query',(doiQuery?'('+doiQuery+' OR '+titleQuery+')':titleQuery)+' AND prefix:10.48550');
 url.searchParams.set('page[size]','5');
 return url.href;
}

function figureAuthorTokens(author:string) {
 return normalizeWorkTitle(author.normalize('NFKD').replace(/\p{M}/gu,'')).split(' ').filter(Boolean);
}

export function sameFigureAuthor(candidate:string,expected:string) {
 const [family,given]=candidate.includes(',')?candidate.split(',',2).map(figureAuthorTokens):
  [figureAuthorTokens(candidate).slice(-1),figureAuthorTokens(candidate).slice(0,-1)];
 const familyName=family.join(' ');
 const givenName=given[0]||'';
 if(!familyName||!givenName)return false;
 const [first,second]=expected.split(/[,;]|\bet al\./i,2).map(figureAuthorTokens);
 const sameGiven=(value?:string)=>Boolean(value&&(givenName===value||Math.min(givenName.length,value.length)===1&&givenName[0]===value[0]));
 return (first.length>=2&&first.join(' ').endsWith(' '+familyName)&&sameGiven(first[0]))
  || (first.join(' ')===familyName&&sameGiven(second?.[0]));
}

export function figureDoiFromTitle(payload:unknown,title:string,authors:string):string|null {
 const response=payload as {message?:{items?:{DOI?:string;title?:string[];type?:string;author?:{given?:string;family?:string}[]}[]}}|null;
 if(!Array.isArray(response?.message?.items))return null;
 const matches=new Set<string>();
 for(const row of response.message.items){
  const first=row?.author?.[0];
  if(!['journal-article','proceedings-article','posted-content'].includes(row?.type||'')||
    typeof row.DOI!=='string'||!/^10\.\d{4,9}\/[a-z0-9][a-z0-9._;():/+-]*$/i.test(row.DOI)||
    typeof row.title?.[0]!=='string'||!sameFigureTitle(plain(row.title[0]),title)||!first?.given||!first.family)continue;
  if(sameFigureAuthor(first.family+', '+first.given,authors))matches.add(row.DOI.toLowerCase());
 }
 return matches.size===1?[...matches][0]:null;
}

export function dataCiteFigurePreprint(payload:unknown,doi:string,title:string,firstAuthor:string) {
 if(figureAuthorTokens(firstAuthor).length<2||!normalizeWorkTitle(title))return null;
 const result=payload as {data?:unknown;meta?:{total?:number}}|null;
 if(!Array.isArray(result?.data)||result.meta?.total===undefined||result.meta.total!==result.data.length||result.meta.total>5)return null;
 const matches=new Map<string,boolean>();
 for(const record of parseDataCiteArxivRecords(payload,false,{includeNotices:true,bibliographyOnly:true})){
  if(record.conflictingJournalDois?.length||record.preprintNotice)return null;
  const id=figureArxivId('',record.dataCiteDoi);
  const confirmed=record.publishedDoi===doi;
  if(!id||record.publishedDoi&&!confirmed||!confirmed&&!sameFigureTitle(record.title,title))continue;
  if(!sameFigureAuthor(record.authors[0]||'',firstAuthor))continue;
  matches.set(id,confirmed);
 }
 const exact=[...matches].filter(([,confirmed])=>confirmed);
 const candidates=exact.length?exact:[...matches];
 if(candidates.length!==1)return null;
 const [id,confirmed]=candidates[0];
 return {id,confirmed};
}

export function arxivPdfReference(html:string,id:string,title:string,confirmedRelation=false,firstAuthor=''):
 {pdf:PaperFigurePdf;reusable:boolean}|undefined {
 const metadata=html.match(/<meta\b[^>]*>/gi)||[];
 const content=(key:string,name:string)=>attribute(metadata.find(tag=>attribute(tag,key)===name)||'','content');
 const canonical=content('property','og:url');
 const version=figureArxivId(canonical,null);
 const base=id.replace(/v\d+$/,'');
 const license=html.match(/<div\b[^>]*class=["'][^"']*\babs-license\b[^"']*["'][^>]*>\s*(<a\b[^>]*>)/i)?.[1]||'';
 const credit=plain(content('name','citation_author'));
 const samePaper=sameFigureTitle(plain(content('name','citation_title')),title)||
  confirmedRelation&&sameFigureAuthor(credit,firstAuthor);
 if(!samePaper||!credit||
   content('name','citation_arxiv_id')!==base||!canonical.startsWith('https://arxiv.org/abs/')||
   !/v\d+$/.test(version)||version.replace(/v\d+$/,'')!==base||(/v\d+$/.test(id)&&version!==id))return undefined;
 return {pdf:{url:'https://arxiv.org/pdf/'+version,version:'preprint',credit:credit+' et al.',figures:[]},
  reusable:/^https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?$/i.test(attribute(license,'href'))};
}

export function arxivPdfSource(html:string,id:string,title:string,confirmedRelation=false,firstAuthor=''):PaperFigurePdf|undefined {
 const reference=arxivPdfReference(html,id,title,confirmedRelation,firstAuthor);
 return reference?.reusable?reference.pdf:undefined;
}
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

function inlineArxivFigure(svg:string) {
 // LaTeXML puts math and text in foreignObject. Keep the image self-contained.
 if(svg.length>96_000||/<!|<(?:script|style|iframe|object|embed|animate\w*|set)\b|\son[\w:-]+\s*=|\b(?:href|src|srcset)\s*=\s*(?!["']#)|\burl\s*\(/i.test(svg))return '';
 const image=svg.replace(/^<svg\b(?![^>]*\sxmlns=)/i,'<svg xmlns="http://www.w3.org/2000/svg"')
  .replace(/(<foreignObject\b[^>]*>\s*)<span\b(?![^>]*\sxmlns=)/gi,'$1<span xmlns="http://www.w3.org/1999/xhtml"')
  .replace(/<math\b(?![^>]*\sxmlns=)/gi,'<math xmlns="http://www.w3.org/1998/Math/MathML"');
 const url=INLINE_FIGURE_PREFIX+encodeURIComponent(image);
 return url.length<=MAX_INLINE_FIGURE_URL?url:'';
}

export function arxivFigureResult(html:string,id:string,title:string,confirmedRelation=false,firstAuthor=''):PaperFigureResult {
 const unavailable={status:'unavailable',figure:null} as const;
 const documentId=id.replace(/v\d+$/,'');
 const declaredId=html.match(/id=["']watermark-tr["'][^>]*>\s*arXiv:([^\s<]+)/i)?.[1];
 const sourceId=declaredId?.replace(/v\d+$/,'');
 if(declaredId&&(sourceId!==documentId||id!==documentId&&declaredId!==id))return unavailable;
 const pinnedId=declaredId||id;
 const sourceUrl='https://arxiv.org/html/'+pinnedId;
 const meta=(html.match(/<meta\b[^>]*>/gi)||[]).find(tag=>attribute(tag,'name')==='citation_title');
 const headings=meta?[attribute(meta,'content')]:['title','h1'].map(tag=>
  html.match(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)</'+tag+'>','i'))?.[1]||'');
 const article=(html.match(/<article\b[^>]*>[\s\S]*?<\/article>/gi)||[]).find(block=>attribute(block.split('>')[0],'class').split(/\s+/).includes('ltx_document'));
 const document=article||html;
 const openLicense=/<a\b[^>]*\bid=["']license-tr["'][^>]*>\s*License:\s*CC BY 4\.0\s*<\/a>/i.test(html);
 const figures:PaperFigure[]=[];
 const licensedCaptions:PaperFigure[]=[];
 const linkedFigures:PaperFigureLink[]=[];
 const author=plain(document.match(/<span\b[^>]*class=["'][^"']*\bltx_personname\b[^"']*["'][^>]*>([\s\S]*?)(?=<sup\b|<\/span>)/i)?.[1]||'');
 const sameIdentifiedPreprint=sourceId===documentId&&(confirmedRelation||sameFigureAuthor(author,firstAuthor));
 if(!normalizeWorkTitle(title)||!headings.some(heading=>sameFigureTitle(plain(heading),title))&&!sameIdentifiedPreprint)return unavailable;
 let inlineBudget=650_000;
 for(const block of figureBlocks(document)){
  const caption=publicationText([...block.matchAll(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi)].at(-1)?.[1]||'');
  const label=paperFigureLabel(caption);
  if(!label)continue;
  const anchor=attribute(block.split('>')[0],'id');
  const figureUrl=anchor?sourceUrl+'#'+encodeURIComponent(anchor):sourceUrl;
  const link={label,sourceUrl:figureUrl};
  if(hasThirdPartyFigureCredit(caption)){
   if(anchor)linkedFigures.push(link);
   continue;
  }
  if(openLicense&&author&&/^\d+$/.test(label))licensedCaptions.push({label,url:figureUrl,sourceUrl:figureUrl,caption:caption.slice(0,800)});
  const images=[...block.matchAll(/<(img|object)\b[^>]*>/gi)].filter(([tag,kind])=>
   kind.toLowerCase()==='img'||attribute(tag,'type').toLowerCase()==='image/svg+xml');
  const urls=images.map(([tag,kind])=>{
   const svg=kind.toLowerCase()==='object';
   const src=attribute(tag,svg?'data':'src');
   if(!src)return '';
   try {
    const carriesDocument=/^(?:\.\/)?(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?\//.test(src);
    const image=new URL(carriesDocument?'/html/'+src.replace(/^\.\//,''):src,sourceUrl+'/');
    const path=image.pathname.slice(6);
    const suffix=path.slice(documentId.length);
    const version=suffix.match(/^v\d+(?=\/)/)?.[0];
    if(version&&pinnedId!==documentId&&documentId+version!==pinnedId)return '';
    const assetPath=suffix.replace(/^v\d+(?=\/)/,'');
    if(image.protocol==='https:'&&image.hostname==='arxiv.org'&&!image.username&&!image.password&&!image.port
     &&image.pathname.startsWith('/html/'+documentId)&&/^\/[\w./-]+\.(?:png|jpe?g|webp|svg)$/i.test(assetPath)
     &&(!svg||/\.svg$/i.test(assetPath)))return image.href;
   }catch{ /* Another numbered figure may have usable assets. */ }
   return '';
  });
  // Original hosted SVGs load as img just like PNG. Only copy inline vector markup from CC BY papers.
  const vectorMarkups=[...block.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi)].filter(([svg])=>
   attribute(svg.split('>')[0],'class').split(/\s+/).includes('ltx_picture'));
  const vectorUrls=vectorMarkups.map(([svg])=>openLicense?inlineArxivFigure(svg):'');
  const vectorSize=vectorUrls.reduce((sum,url)=>sum+url.length,0);
  if(!urls.length&&!vectorUrls.length||urls.length+vectorUrls.length>8||vectorSize>inlineBudget||[...urls,...vectorUrls].some(url=>!url)){
   if(anchor)linkedFigures.push(link);
   continue;
  }
  inlineBudget-=vectorSize;
  urls.push(...vectorUrls);
  const [url,...additionalUrls]=new Set(urls);
  figures.push({url,additionalUrls,label,caption:caption.slice(0,2000),version:'preprint',sourceUrl:figureUrl,...(author?{credit:author+' et al.'}:{}),...(openLicense?{license:'by/4.0'}:{})});
 }
 const ordered=selectPaperFigures(licensedCaptions);
 const pdf=ordered.figure?{url:'https://arxiv.org/pdf/'+pinnedId,version:'preprint' as const,credit:author+' et al.',
  figures:[ordered.figure,...ordered.moreFigures||[]].slice(0,4).map(({label,caption})=>({label:label!,caption}))}:undefined;
 if(figures.length){
  const result=selectPaperFigures(figures);
  return {...result,pdf,...(linkedFigures.length?{linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES)}:{})};
 }
 if(linkedFigures.length)return {status:'source_only',figure:null,sourceNote:'reuse',sourceUrl:linkedFigures[0].sourceUrl,linkedFigures:linkedFigures.slice(0,MAX_PAPER_FIGURES),pdf};
 if(article&&/\bltx_section\b/.test(article)&&!/\bltx_figure\b|<(?:figure|img|svg|picture|object|canvas)\b/i.test(article))
  return {status:'no_figure',figure:null,sourceUrl};
 return unavailable;
}
export async function boundedFigureHtml(response:Response,contentType='text/html') {
 if(!response.ok||!response.headers.get('content-type')?.includes(contentType)||!response.body)return '';
 const reader=response.body.getReader();let length=0;const parts:Uint8Array[]=[];
 try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>2_000_000){await reader.cancel();return ''}parts.push(value)}}finally{reader.releaseLock()}
 const buffer=new Uint8Array(length);let offset=0;for(const part of parts){buffer.set(part,offset);offset+=part.length}return new TextDecoder().decode(buffer);
}
