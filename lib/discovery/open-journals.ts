import { publicationText } from "../publication-text.ts";
import type {TopicRule} from "./admission.ts";
import {normalizeWorkTitle} from "./arxiv.ts";
import {journalSourceDoi} from "./scope-passages.ts";

// Use only short concept labels from the existing search plan. Never pass
// the user's original brief, annotations, or a provider's query syntax.
function searchTerm(aliases:string[]) {
  return aliases.find(term=>term.length<=55 && /^[a-z][a-z0-9]{1,22}(?: [a-z0-9]{1,24}){0,5}$/i.test(term) &&
    !/[0-9]{5}/.test(term) && !/\b(?:password|token|api key|email|secret)\b/i.test(term));
}

export function openJournalTopic(rules:TopicRule[],round:number) {
  const topics=rules.flatMap(rule=>{
    const subject=searchTerm(rule.subject),focus=searchTerm(rule.focus);
    const context=searchTerm(rule.context||[]);
    if(!subject||!focus||subject===focus||rule.context?.length&&!context)return [];
    return [[...new Set([subject,focus,context].filter((s):s is string=>!!s))]];
  });
  return topics.length ? topics[Math.max(0,round-1)%topics.length] : [];
}

export function openJournalUrl(terms:string[],from:string,to:string) {
  if(terms.length<2||terms.length>3||terms.some(term=>!searchTerm([term]))||!validDate(from)||!validDate(to)||from>to)
    throw Error("Invalid journal query");
  const endpoint=new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
  const topic=terms.map(term=>'TITLE_ABS:"'+term+'"').join(" AND ");
  const query=topic+" AND FIRST_PDATE:["+from+" TO "+to+'] AND HAS_ABSTRACT:y AND IN_PMC:y AND OPEN_ACCESS:y AND LICENSE:"CC BY"';
  endpoint.search=new URLSearchParams({query,resultType:"core",format:"json",pageSize:"12"}).toString();
  return endpoint;
}

function validDate(s:unknown):s is string {
  return typeof s==="string"&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
}

type Result={
  doi?:string;title?:string;abstractText?:string;isOpenAccess?:string;inPMC?:string;pmcid?:string;
  license?:string;pubTypeList?:{pubType?:string[]};authorString?:string;firstPublicationDate?:string;
  journalInfo?:{journal?:{title?:string}};citedByCount?:number;isRetracted?:string|boolean;
};
const text=(value:unknown,limit:number)=>typeof value==="string"&&value.length<=limit?publicationText(value):"";
const notice=/\b(?:retracted|retraction|withdrawn|withdrawal|correction|corrigendum|erratum|expression of concern)\b/i;

// Results are candidates only. Full text retrieval has its own independent
// identity, license and retraction checks. Never fetch a returned link.
export function openJournalPapers(data:unknown,from:string,to:string) {
  const response=data as {hitCount?:number;resultList?:{result?:Result[]}};
  const rows=response?.resultList?.result;
  const total=response?.hitCount;
  if(!Array.isArray(rows)||rows.length>12||typeof total!=="number"||!Number.isSafeInteger(total)||
     total<rows.length||!rows.length&&total!==0) throw Error("Invalid Europe PMC results");
  const indexed=rows.map(r=>{
    const doi=journalSourceDoi(r?.doi);
    const title=text(r?.title,1500);
    const pmcid=r?.pmcid;
    const types=r?.pubTypeList?.pubType;
    const usable=doi && title && typeof pmcid==="string" && /^PMC[1-9]\d{1,11}$/.test(pmcid) &&
      r?.isOpenAccess==="Y"&&r.inPMC==="Y"&&typeof r.license==="string"&&r.license.toLowerCase()==="cc by"&&
      Array.isArray(types)&&types.includes("research-article")&&!types.some(t=>typeof t!=="string"||notice.test(t))&&
      (r.isRetracted==null||r.isRetracted===false||r.isRetracted==="N")&&
      !/^(?:\[|(?:(?:author|publisher|editor)(?:'s)? )?)?(?:retracted|retraction|withdrawn|withdrawal|correction(?: to|:)|corrigendum|erratum|expression of concern)/i.test(title);
    return {r,doi,title,pmcid,usable};
  });
  const seen=new Set<string>();
  return indexed.flatMap(({r,doi,title,pmcid,usable})=>{
    if(!usable||seen.has(doi)||indexed.some(other=>(other.doi===doi||other.pmcid===pmcid)&&
        (!other.usable||other.doi!==doi||other.pmcid!==pmcid||other.r.firstPublicationDate!==r.firstPublicationDate||normalizeWorkTitle(other.title)!==normalizeWorkTitle(title))))return [];
    const publishedAt=r.firstPublicationDate;
    const abstractText=text(r.abstractText,24000),authors=text(r.authorString,8000).slice(0,720),venue=text(r.journalInfo?.journal?.title,750);
    if(!validDate(publishedAt)||publishedAt<from||publishedAt>to||!authors||!venue||!abstractText)return [];
    const citationCount=typeof r.citedByCount==="number"&&Number.isSafeInteger(r.citedByCount)&&r.citedByCount>=0?r.citedByCount:0;
    seen.add(doi);
    return [{canonicalId:"doi:"+doi,doi,title,authors,venue,url:"https://doi.org/"+doi,
      publishedAt,abstractText,citationCount,relevanceScore:0,source:"europe_pmc" as const,discoveryChannel:"semantic" as const}];
  });
}
