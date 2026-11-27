import {boundedFigureHtml,hasThirdPartyFigureCredit,MAX_PAPER_FIGURES,paperFigureLabel,selectPaperFigures,type PaperFigure} from "./paper-figure.ts";
import {publicationText} from "./publication-text.ts";

export function natureArticleUrl(doi:string) {
 return /^10\.1038\/s\d{5}-\d{2,4}-\d{4,6}-[\da-z]$/i.test(doi)?'https://www.nature.com/articles/'+doi.slice(8):'';
}

export async function naturePaperFigures(doi:string,fetchSource:(url:string)=>Promise<Response>) {
 const article=natureArticleUrl(doi);
 if(!article)return selectPaperFigures([]);
 const response=await fetchSource(article);
 const redirect=response.headers.get('location');
 // Nature's normal anonymous route can redirect to its cookie authorization service.
 const location=redirect&&response.status>=300&&response.status<400?URL.parse(redirect,article):null;
 const needsCookie=location?.origin==='https://idp.nature.com'&&location.pathname==='/authorize'&&
  location.searchParams.get('redirect_uri')===article;
 const html=await boundedFigureHtml(needsCookie?await fetchSource(article+'?error=cookies_not_supported'):response);
 const declared=html.match(/<meta name="citation_doi" content="([^"]+)"/i)?.[1]?.toLowerCase();
 const author=html.match(/<meta name="dc\.creator" content="([^"]+)"/i)?.[1];
 const group=publicationText(html.match(/<a\b[^>]*data-test="author-name"[^>]*data-author-popup="group-\d+"[^>]*>([^<]+)<\/a>/i)?.[1]||'');
 const rights=html.match(/<section\b[^>]*data-title="Rights and permissions"[^>]*>[\s\S]*?<\/section>/i)?.[0]
  ||html.match(/<h2\b[^>]*id="rightslink"[^>]*>[\s\S]*?<\/section>/i)?.[0];
 const license=rights?.match(/href="https?:\/\/creativecommons\.org\/licenses\/by\/4\.0\/?"/i);
 if(declared!==doi||!(author||group)||!license)return selectPaperFigures([]);
 const [family,given]=publicationText(author||'').split(',').map(part=>part.trim());
 const credit=group||(given?given+' '+family:family)+' et al.';
 const figures:PaperFigure[]=[];
 for(const [block] of html.matchAll(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi)){
  const heading=publicationText(block.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1]||'');
  const label=paperFigureLabel(heading);
  if(!/^\d+$/.test(label)||hasThirdPartyFigureCredit(publicationText(block)))continue;
  const tag=block.match(/<img\b[^>]+\bsrc="((?:https:)?\/\/media\.springernature\.com\/[^"]+)"/i)?.[1];
  if(!tag)continue;
  const image=new URL(tag,article);
  const prefix='/springer-static/image/art:'+doi+'/MediaObjects/';
  const path=decodeURIComponent(image.pathname).replace(/^\/[^/]+/,'');
  if(!path.startsWith(prefix)||!new RegExp('_Fig'+label+'_HTML\\.(?:png|jpg|jpeg)$','i').test(path))continue;
  image.pathname=image.pathname.replace(/^\/[^/]+/,'/lw1200');
  image.search='';
  figures.push({url:image.href,label,caption:heading,sourceUrl:article+'/figures/'+label,credit,version:'published',license:'by/4.0'});
  if(figures.length>=MAX_PAPER_FIGURES)break;
 }
 return selectPaperFigures(figures);
}
