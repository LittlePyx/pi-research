import {
  boundedFigureHtml, hasThirdPartyFigureCredit, MAX_PAPER_FIGURES, selectPaperFigures,
  type PaperFigure, type PaperFigureLink, type PaperFigureResult,
} from './paper-figure';
import { publicationText } from './publication-text';

const hostname='journals.aps.org';
const apsDoi=/^10\.1103\/[a-z0-9][a-z0-9.-]{1,100}$/i;
const unavailable:PaperFigureResult={status:'unavailable',figure:null};
const ccByLink=/href=["']https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?["']/i;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const clean=(value:string)=>value.replace(/<annotation\b[^>]*>[\s\S]*?<\/annotation>/gi,' ')
  .replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();

function prxQuantumArticleUrl(doi:string) {
  const match=doi.match(/^10\.1103\/prxquantum(\.\d+\.\d+)$/i);
  return match?'https://'+hostname+'/prxquantum/abstract/10.1103/PRXQuantum'+match[1]:'';
}

function apsArticleUrl(value:string,doi:string){
  try{
    const url=new URL(value);
    const match=url.pathname.match(/^\/([a-z][a-z0-9]{1,20})\/(abstract|article)\/(10\.1103\/[a-z0-9.-]+)\/?$/i);
    if(url.protocol==='https:'&&url.hostname===hostname&&!url.username&&!url.password&&!url.port&&match?.[3].toLowerCase()===doi)
      return prxQuantumArticleUrl(doi)||'https://'+hostname+'/'+match[1].toLowerCase()+'/abstract/'+match[3];
  }catch{ /* Use the publisher's DOI resolver when the stored link is not an APS article URL. */ }
  return '';
}

type Variant={uuid?:string;content_type?:string;size?:number;meta?:{number?:string;variant?:string;actual_dimensions?:string};parent_meta?:{doi?:string}};
type FigureRecord={label?:string;xmlid?:string;caption?:{html?:string};credit?:unknown;variants?:Variant[]};

function variantResolution(variant:Variant){
  const dimensions=variant.meta?.actual_dimensions;
  if(typeof dimensions==='string'&&/^\d{1,4}x\d{1,4}$/.test(dimensions))return Math.max(...dimensions.split('x').map(Number));
  return variant.meta?.variant==='large'?1600:variant.meta?.variant==='medium'?800:variant.meta?.variant==='thumbnail'?100:0;
}

export function parseApsPaperFigures(html:string,articleUrl:string,doi:string):PaperFigureResult{
  const article=apsArticleUrl(articleUrl,doi.toLowerCase());
  const encoded=html.match(/window\.APS\s*=\s*(\{[^\r\n]+\})[ \t]*;?[ \t]*(?:\r?\n|<\/script>)/)?.[1];
  if(!encoded||!article)return unavailable;
  let metadata:{article?:{id?:string;figures?:FigureRecord[]}};
  try{metadata=JSON.parse(encoded)}catch{return unavailable}
  if(metadata.article?.id?.toLowerCase()!==doi.toLowerCase()||!Array.isArray(metadata.article.figures))return unavailable;
  const usage=html.match(/<p\b[^>]*class=["']usage-statement["'][^>]*>([\s\S]*?)<\/p>/i)?.[1]||'';
  const author=html.match(/<meta\b[^>]*name=["']citation_author["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const reusable=Boolean(author&&ccByLink.test(usage));
  const credit=author?clean(author)+' et al.':'';
  const links:PaperFigureLink[]=[];
  const originals:PaperFigure[]=[];
  const permitted:PaperFigure[]=[];
  for(const record of metadata.article.figures.slice(0,MAX_PAPER_FIGURES)){
    if(typeof record?.label!=='string'||!/^[1-9]\d{0,2}$/.test(record.label)||record.xmlid!=='f'+record.label)continue;
    const label=record.label,sourceUrl=article+'#'+record.xmlid;
    const caption=typeof record.caption?.html==='string'?publicationText(record.caption.html):'';
    if(!reusable||!caption||record.credit||hasThirdPartyFigureCredit(caption)){
      links.push({label,sourceUrl});
      continue;
    }
    const figure={label,sourceUrl,caption:caption.slice(0,800),credit,license:'by/4.0',version:'published'} as const;
    permitted.push({...figure,url:sourceUrl});
    const variants=Array.isArray(record.variants)?record.variants.filter(item=>item&&typeof item.uuid==='string'&&uuid.test(item.uuid)&&
      /^(image\/(?:png|jpeg|webp))$/.test(item.content_type||'')&&(item.size||0)>0&&(item.size||0)<5_000_000&&
      item.parent_meta?.doi?.toLowerCase()===doi.toLowerCase()&&item.meta?.number===label):[];
    const file=variants.sort((a,b)=>variantResolution(b)-variantResolution(a)||(b.size||0)-(a.size||0))[0];
    if(file)originals.push({...figure,url:article.replace('/abstract/','/article/')+'/deliverable/'+file.uuid});
    else links.push({label,sourceUrl});
  }
  const ordered=selectPaperFigures(permitted);
  const pdf=ordered.figure?{url:'https://harvest.aps.org/v2/journals/articles/'+doi,sourceUrl:article.replace('/abstract/','/pdf/'),version:'published' as const,credit,
    figures:[ordered.figure,...ordered.moreFigures||[]].slice(0,4).map(({label,caption})=>({label:label!,caption}))}:undefined;
  if(originals.length)return {...selectPaperFigures(originals),linkedFigures:links,pdf};
  if(links.length)return {status:'source_only',figure:null,sourceUrl:links[0].sourceUrl,linkedFigures:links,pdf,sourceNote:'reuse'};
  return unavailable;
}

export async function apsPaperFigures(doi:string,paperUrl:string,fetchSource:(url:string)=>Promise<Response>):Promise<PaperFigureResult>{
  if(!apsDoi.test(doi))return unavailable;
  let link=prxQuantumArticleUrl(doi)||apsArticleUrl(paperUrl,doi);
  if(!link){
    const redirect=await fetchSource('https://link.aps.org/doi/'+doi);
    if(redirect.status<300||redirect.status>=400)return unavailable;
    link=apsArticleUrl(redirect.headers.get('location')||'',doi);
  }
  return link?parseApsPaperFigures(await boundedFigureHtml(await fetchSource(link)),link,doi):unavailable;
}
