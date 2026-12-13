import { normalizePublicationDoi } from "./registry-doi.ts";

export type LibraryReference = {kind:"doi"|"arxiv"; id:string; url:string; version?:string};
export type LibraryPreview = {
  title:string; authors:string; venue:string; publishedAt:string|null; url:string;
  provider:"Crossref"|"DataCite"|"arXiv"; hasAbstract:boolean; relatedDoi?:string; preprintUrl?:string;
};
export type LibraryEntry={paperId:string;title:string};
export type LibraryLookupResult=
  | {kind:"existing"|"saved";entry:LibraryEntry}
  | {kind:"preview";preview:LibraryPreview;fingerprint:string;similar?:LibraryEntry;changed?:boolean}
  | {kind:"error";code:string};

// Parse only a public identifier. Never forward the input URL, its query
// string or fragment to a provider, and never treat a title as an identifier.
export function libraryReference(input:unknown):LibraryReference|null {
  if(typeof input!=="string" || input.length>512)return null;
  let text=input.trim();
  if(!text || text.includes("\\") || Array.from(text).some(c=>c.charCodeAt(0)<32))return null;
  if(/^https?:\/\//iu.test(text)){
    try{
      const url=new URL(text);
      if(url.username || url.password || url.port)return null;
      const path=decodeURIComponent(url.pathname);
      if(/^(?:dx\.)?doi\.org$/i.test(url.hostname))text="doi:"+path.slice(1);
      else if(/^(?:(?:www|export)\.)?arxiv\.org$/i.test(url.hostname)){
        const match=path.match(/^\/(?:abs|html|pdf)\/(.+?)\/?$/i);
        if(!match)return null;
        text="arxiv:"+match[1].replace(/\.pdf$/i,"");
      }else return null;
    }catch{return null}
  }
  const token=text.replace(/^(?:doi|arxiv)\s*:\s*/iu,"").trim().toLowerCase();
  if(/^doi\s*:/i.test(text) && !token.startsWith("10."))return null;
  if(/^arxiv\s*:/i.test(text) && token.startsWith("10."))return null;
  const arxiv=token.match(/^(?:10\.48550\/arxiv\.)?(\d{4}\.\d{4,5}|[a-z][a-z.-]{0,28}\/\d{7})(v[1-9]\d{0,3})?$/i);
  if(arxiv){
    const id=arxiv[1], date=id.split("/").at(-1)!;
    const month=Number(date.slice(2,4));
    if(month<1 || month>12)return null;
    return {kind:"arxiv",id,url:"https://arxiv.org/abs/"+id,...(arxiv[2]?{version:arxiv[2]}:{})};
  }
  if(/^arxiv\s*:/i.test(text))return null;
  const doi=normalizePublicationDoi(token);
  if(!doi || doi!==token || /^10\.48550\/arxiv\./iu.test(doi) || doi.length>240 ||
      !/^10\.\d{4,9}\/[-._;()/:A-Z0-9+]+$/iu.test(doi) || doi.split("/").some(p=>!p || p==="." || p===".."))return null;
  return {kind:"doi",id:doi,url:"https://doi.org/"+doi};
}
