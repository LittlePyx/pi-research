import {figureArxivId,hasThirdPartyFigureCredit, paperFigureLabel, sameFigureAuthor,sameFigureTitle,type PaperFigure, type PaperFigurePdf} from './paper-figure.ts';
import {publicationText} from './publication-text.ts';
import {publisherPdfHost} from './registered-publication-pdf.ts';

const archiveHosts = new Set(['inspirehep.net', 'repository.tudelft.nl', 'discovery.ucl.ac.uk', 'zenodo.org',
  'hal.science', 'hal.archives-ouvertes.fr', 'uwe-repository.worktribe.com', 'arxiv.org', 'hitran.org',
  'ntrs.nasa.gov', 'bib-pubdb1.desy.de', 'ora.ox.ac.uk', 'eprints.soton.ac.uk']);

export function archivePdfHost(value:string) {
  const url=URL.parse(value);
  return Boolean(url && url.protocol==='https:' && !url.username && !url.password && !url.port && !url.hash &&
    archiveHosts.has(url.hostname) && (/\.pdf$/i.test(url.pathname) ||
      /^\/(?:files\/[a-f0-9]{32}|outputfile\/\d+|pdf\/[\w./-]+|records?\/\d+\/files\/[^/]+)$/i.test(url.pathname)));
}

type Location={is_oa?:boolean;version?:string;pdf_url?:string;license?:string};
export function openCopyPdfs(work:{doi?:string;locations?:Location[]},doi:string,credit:string):PaperFigurePdf[] {
  if(work.doi?.toLowerCase()!=='https://doi.org/'+doi || !credit.trim() || !Array.isArray(work.locations))return [];
  const found:PaperFigurePdf[]=[];
  for(const loc of work.locations){
    const url=loc?.pdf_url;
    if(!loc?.is_oa || !url || !(archivePdfHost(url)||publisherPdfHost(url)) || found.some(item=>item.url===url))continue;
    const version=loc.version==='publishedVersion'?'published':loc.version==='acceptedVersion'?'accepted':loc.version==='submittedVersion'?'preprint':null;
    if(version)found.push({url,credit,version,figures:[]});
  }
  return found.slice(0,3);
}

export function matchArxivEntry(feed:string,title:string,author:string) {
  const ids=new Set<string>();
  for(const [entry] of feed.matchAll(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi)){
    const heading=publicationText(entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'');
    const lead=publicationText(entry.match(/<author\b[^>]*>\s*<name>([\s\S]*?)<\/name>/i)?.[1]||'');
    if(!sameFigureTitle(heading,title)||!sameFigureAuthor(lead,author))continue;
    const id=figureArxivId((entry.match(/<id>([^<]+)<\/id>/i)?.[1]||'').trim().replace(/^http:/,'https:'),null);
    if(id)ids.add(id);
  }
  return ids.size===1?{id:[...ids][0],confirmed:false}:null;
}

export function springerOpeningFigure(doi:string,html:string,credit:string,articleHtml:string):PaperFigure|undefined {
  if(!/^10\.1007\/[a-z\d.-]+$/i.test(doi)||!credit.trim())return;
  const article='https://link.springer.com/article/'+doi,sourceUrl=article+'/figures/1';
  if(!(html.match(/<a\b[^>]+>/gi)||[]).some(tag=>URL.parse(attr(tag,'href'),article)?.href===article+'#Fig1'))return;
  const figure=html.match(/<figure\b[^>]*>[\s\S]*?<\/figure>/i)?.[0];
  if(!figure || hasThirdPartyFigureCredit(publicationText(figure)))return;
  const imgs=figure.match(/<img\b[^>]+>/gi)||[];
  if(imgs.length!==1||attr(imgs[0],'alt')!=='Figure 1')return;
  const img=URL.parse(attr(imgs[0],'src'),article);
  if(!img||img.origin!=='https://media.springernature.com'||img.username||img.password)return;
  let path:string;
  try{path=decodeURIComponent(img.pathname)}catch{return}
  if(!path.toLowerCase().startsWith('/full/springer-static/image/art:'+doi+'/mediaobjects/')||!/_fig1_html\.(?:jpg|png|jpeg)$/i.test(path))return;
  const caption=publicationText(figure.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]||'')||'Figure 1';
  const filename=img.pathname.split('/').pop()!;
  const abstract=articleHtml.match(/<section\b[^>]*data-title=["']Abstract["'][^>]*>[\s\S]*?<\/section>/i)?.[0];
  if(abstract?.includes(filename))
    return {label:'GA',caption:'',sourceUrl:article+'#Abs1',url:img.href,credit,version:'published'};
  if(!articleHtml.includes(filename))return;
  return {label:'1',caption,sourceUrl,url:img.href,credit,version:'published'};
}

function attr(tag:string,key:string) {
  return new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(["\'])(.*?)\\1','i').exec(tag)?.[2] || '';
}
export function numberedArticleFigures(html:string,article:string,doi:string,credit:string,licensed:boolean) {
  const figures:PaperFigure[]=[];
  const links:{sourceUrl:string;label:string;caption:string}[]=[];
  const meta=html.match(/<meta\b[^>]+>/gi)||[];
  if(!publisherPdfHost(article) || !meta.some(tag=>/^(?:citation_doi|dc\.identifier)$/i.test(attr(tag,'name')) &&
    attr(tag,'content').toLowerCase().replace(/^(?:doi:|https:\/\/doi\.org\/)/,'')===doi))return {figures,links};
  for(const [block] of html.matchAll(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi)){
    const id=attr(block.slice(0,block.indexOf('>')),'id');
    const caption=publicationText(block.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]||'');
    const label=paperFigureLabel(caption);
    if(!label || !/^[\w.:-]+$/.test(id) || links.some(item=>item.label===label))continue;
    const sourceUrl=article.split('#')[0]+'#'+id;
    links.push({sourceUrl,label,caption:caption.slice(0,1000)});
    const imgs=block.match(/<img\b[^>]+>/gi)||[];
    if(licensed && credit && imgs.length===1 && !hasThirdPartyFigureCredit(publicationText(block))){
      const raw=attr(imgs[0],'data-src')||attr(imgs[0],'src');
      const u=raw && URL.parse(raw.replace(/&amp;/g,'&'),article);
      if(u && u.protocol==='https:' && !u.port && !u.username && !u.password &&
        (u.origin===new URL(article).origin || ['media.springernature.com','content.cld.iop.org'].includes(u.hostname)))
        figures.push({label,caption:caption.slice(0,1000),sourceUrl,url:u.href,version:'published',license:'by/4.0',credit});
    }
    if(links.length>=4)break;
  }
  return {figures,links};
}
