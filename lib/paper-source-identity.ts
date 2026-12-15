export const MAX_INLINE_FIGURE_URL=260_000;
export const INLINE_FIGURE_PREFIX='data:image/svg+xml,';

export function localFigureThumbnailUrl(url:string) {
 return /^\/brief-demo\/[\w.-]+\.(?:png|jpe?g|webp)$/i.test(url)
  ?url.replace('/brief-demo/','/brief-demo/thumbs/').replace(/\.[^.]+$/,'.webp'):undefined;
}

export function figureArxivId(url:string,doi:string|null) {
 let path='';
 try {const u=new URL(url);if(u.protocol==='https:'&&u.hostname==='arxiv.org')path=u.pathname.replace(/^\/(?:abs|pdf|html)\//,'').replace(/\.pdf$/,'')}catch{ /* A DOI can still identify an arXiv paper when its URL is absent or invalid. */ }
 if(!path&&doi?.toLowerCase().startsWith('10.48550/arxiv.'))path=doi.slice(15);
 return /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/.test(path)?path:'';
}
// Keep the reader's paper identity and original link available even before
// the optional collection of illustrations and captions has loaded.
export const metropolitanFibreId = "2611.24411";
const chipHomFullText = "https://www.researching.cn/ArticlePdf/m00072/2026/14/12/5262.pdf";

export function figureDoi(doi?:string|null,sourceUrl?:string){
  const quantumArticle=sourceUrl?.match(/^https:\/\/quantum-journal\.org\/papers\/(q-\d{4}-\d{2}-\d{2}-\d+)(?:[/?#]|$)/i)?.[1];
  const apsArticle=sourceUrl?.match(/^https:\/\/journals\.aps\.org\/[a-z][a-z0-9]+\/(?:abstract|article|pdf)\/(10\.1103\/[a-z0-9.-]+)(?:\/?(?:[?#]|$))/i)?.[1];
  const natureArticle=sourceUrl?.match(/^https:\/\/(?:www\.)?nature\.com\/articles\/(s\d{5}-\d{2,4}-\d{4,6}-[\da-z])(?:[/?#]|$)/i)?.[1];
  let embedded:string|undefined;
  if(sourceUrl&&URL.canParse(sourceUrl)){
    const url=new URL(sourceUrl);
    if(url.protocol==='https:'||url.protocol==='http:'){
      try{
        const path=decodeURIComponent(url.pathname).replace(/\/(?:pdf|full|abstract)\/?$/i,'');
        const value=path.match(/(?:^|\/)(10\.\d{4,9}\/.+)$/i)?.[1]||url.searchParams.get('doi')||url.searchParams.get('id');
        if(value&&/^10\.\d{4,9}\/[a-z0-9][a-z0-9._;():/+-]{0,180}$/i.test(value))embedded=value;
      }catch{ /* A malformed publisher URL can still carry an explicit DOI field. */ }
    }
  }
  return (doi?.trim()||sourceUrl?.match(/^https:\/\/doi\.org\/(10\.\d+\/[^?#]+)/i)?.[1]||
    apsArticle||embedded||(natureArticle?'10.1038/'+natureArticle:null)||(quantumArticle?'10.22331/'+quantumArticle:null))?.toLowerCase()||null;
}

export function preprintIdentity(doi:string|null,sourceUrl?:string){
  return !doi||doi.startsWith("10.48550/arxiv.") ? figureArxivId(doi?"":sourceUrl||"",doi).replace(/v\d+$/,""):"";
}

export function isMetropolitanFibrePaper(doi?:string|null,sourceUrl?:string){
  return preprintIdentity(figureDoi(doi,sourceUrl),sourceUrl)===metropolitanFibreId;
}

export function editorialFullText(doi?: string | null, sourceUrl?: string) {
  return figureDoi(doi,sourceUrl) === "10.1364/prj.601824" ? chipHomFullText : undefined;
}

export function natureArticleUrl(doi:string) {
 return /^10\.1038\/s\d{5}-\d{2,4}-\d{4,6}-[\da-z]$/i.test(doi)?'https://www.nature.com/articles/'+doi.slice(8):'';
}
