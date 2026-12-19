import { publicationText } from "../publication-text.ts";
import { reconstructionSpan } from "../recommendation-scope.ts";
import { normalizeWorkTitle } from "./arxiv.ts";
import { journalSourceDoi, passageRank, rankedScopeSource, type ScopeSource } from "./scope-passages.ts";

type Work = {canonicalId:string;title:string;doi:string|null};
type IndexedWork = {doi?:string;pmcid?:string;title?:string;isOpenAccess?:string;inPMC?:string;pubType?:string};
type Metadata = {
  doi?:string;pmcid?:string;version?:number;title?:string;is_pmc_openaccess?:boolean;is_manuscript?:boolean;
  is_historical_ocr?:boolean;is_retracted?:boolean;license_code?:string;xml_url?:string;
};
const pmc = /^PMC[1-9]\d{1,11}$/;
const bucket="https://pmc-oa-opendata.s3.amazonaws.com/";
const matchesTitle=(a:unknown,b:string)=>typeof a==="string" && !!normalizeWorkTitle(b) &&
  normalizeWorkTitle(publicationText(a))===normalizeWorkTitle(b);

export function pmcIndexUrl(dois:string[]) {
  const query=dois.map(doi=>'DOI:"'+doi+'"').join(" OR ");
  return "https://www.ebi.ac.uk/europepmc/webservices/rest/search?"+new URLSearchParams({query,format:"json",pageSize:"6"});
}

// Only use identifiers, never a URL returned by a metadata provider. A match
// in Europe PMC is a locator, not evidence or permission to retrieve text.
export function pmcRecord(work:Work,index:unknown) {
  const rows=(index as {resultList?:{result?:IndexedWork[]}})?.resultList?.result;
  const doi=journalSourceDoi(work.doi);
  if (!doi || !Array.isArray(rows)) return;
  const exact=rows.filter(r=>r && journalSourceDoi(r.doi)===doi);
  if (!exact.length || exact.some(r=>!matchesTitle(r.title,work.title) || r.isOpenAccess!=="Y" || r.inPMC!=="Y" ||
      /retract|correction|erratum|expression of concern/i.test(r.pubType||""))) return;
  const id=exact[0].pmcid;
  if (typeof id!=="string" || !pmc.test(id) || exact.some(r=>r.pmcid!==id)) return;
  const base=id+".1";
  return {
    id,doi,base,metadata:bucket+"metadata/"+base+".json",xml:bucket+base+"/"+base+".xml",
    source:{canonicalId:work.canonicalId,title:work.title,sourceDoi:doi,
      url:"https://pmc.ncbi.nlm.nih.gov/articles/"+id+"/",status:"unavailable",units:[]} as ScopeSource,
  };
}

type RecordMatch=NonNullable<ReturnType<typeof pmcRecord>>;

export function retractedArchive(record:RecordMatch,metadata:unknown) {
  const m=metadata as Metadata;
  return m?.pmcid===record.id && m.version===1 && journalSourceDoi(m.doi)===record.doi && m.is_retracted===true;
}

// Limit this path to the first archived version of CC BY research articles.
// Do not fetch the article when the metadata is incomplete or contradictory.
export function approvedArchive(record:RecordMatch,metadata:unknown) {
  const m=metadata as Metadata;
  return m?.pmcid===record.id && m.version===1 && journalSourceDoi(m.doi)===record.doi &&
    matchesTitle(m.title,record.source.title) && m.is_pmc_openaccess===true && m.is_manuscript===false &&
    m.is_historical_ocr===false && m.is_retracted===false && m.license_code==="CC BY" &&
    typeof m.xml_url==="string" && m.xml_url.split("?",1)[0]==="s3://pmc-oa-opendata/"+record.base+"/"+record.base+".xml";
}

function journalRank(text:string,terms:Set<string>,scope:string) {
  if (text.length<85 || text.length>1800 || /as previously reported|previous studies have|ignore (?:all|previous)|system prompt|return json|^references/i.test(text)) return null;
  const common=passageRank(text,false,terms,scope);
  if (!common) return null;
  const lower=text.toLowerCase();
  if (/重建|reconstruct/iu.test(scope) && /树轮|年轮|木材密度|tree[- ]rings?|wood density/iu.test(scope)) {
    const span=reconstructionSpan(text)>=1000;
    const proxy=/tree[- ]ring widths?|latewood density|wood density|\bTRW\b|\bMXD\b/i.test(text);
    const score=13*Number(span)+8*Number(proxy)+4*Number(/temperature/.test(lower))+
      4*Number(/reconstruct|temperature (record|history)/.test(lower))+2*Number(/annually|dated|chronology/.test(lower))+
      3*Number(/\bwe |\bour /.test(lower));
    return score>=9?{kind:span?"span":proxy?"proxy":"temperature",score}:null;
  }
  if (/实验|测量|实测|experiment|measured/iu.test(scope) && /量子|quantum|qubits?/iu.test(scope)) {
    const measurement=/experiment|measured|realized|we (report|show|demonstrate|achieve|obtain)/.test(lower);
    const apparatus=/superconducting (?:microwave |3d |storage )?(cavit|resonator)|microwave (?:cavit|resonator)|alumini?um|apparatus|cavity frequency/i.test(text);
    const comparison=/lifetime|break-even|error rate/.test(lower)&&/longer|exceed|beyond|gain|lower|reduce/.test(lower);
    const score=8*Number(apparatus)+5*Number(measurement)+7*Number(comparison)+
      3*Number(/\bQEC\b|error[- ]correction/.test(text))+2*Number(/logical/.test(lower));
    return score>=9?{kind:apparatus?"apparatus":comparison?"result":"experiment",score}:null;
  }
  return common;
}

export function extractJournalSource(record:RecordMatch,metadata:unknown,xml:string,scope:string):ScopeSource {
  const source=record.source;
  if (retractedArchive(record,metadata)) return {...source,status:"retracted"};
  if (!approvedArchive(record,metadata) || xml.length>2_000_000 || /<!ENTITY|<sub-article\b/i.test(xml)) return source;
  const article=xml.match(/^\s*(?:<\?xml[^>]*>\s*)?(?:<!DOCTYPE article\s[^>]*>\s*)?<article\s[^>]*\barticle-type="research-article"[^>]*>([\s\S]+)<\/article>\s*$/)?.[1];
  if (!article || /<\/?article(?:\s|>)/.test(article)) return source;
  const front=article.match(/<front>[\s\S]*?<article-meta>([\s\S]*?)<\/article-meta>[\s\S]*?<\/front>/)?.[1]||"";
  const id=(name:string)=>front.match(new RegExp('<article-id pub-id-type="'+name+'">([^<]+)</article-id>'))?.[1];
  const permissions=front.match(/<permissions>([\s\S]*?)<\/permissions>/)?.[1]||"";
  if (journalSourceDoi(id("doi"))!==record.doi || id("pmcid")!==record.id || id("pmcid-ver")!==record.base ||
    !/<ali:license_ref\b[^>]*>https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/<\/ali:license_ref>/.test(permissions) ||
    /<related-article\b[^>]*(?:retract|correct|erratum|concern)/i.test(front)) return source;
  if (!matchesTitle(front.match(/<article-title>([\s\S]*?)<\/article-title>/)?.[1],source.title))
    return {...source,status:"title_mismatch"};
  const body=(article.match(/<\/front>\s*<body\b[^>]*>([\s\S]*?)<\/body>/)?.[1]||"")
    .replace(/<!--[\s\S]*?-->/g,"")
    .replace(/<(fig|table-wrap|supplementary-material|ref-list|boxed-text|fn|disp-quote|app-group|statement|ack|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ");
  const terms=new Set(normalizeWorkTitle(scope+" "+source.title).split(" ").filter(w=>w.length>4));
  const matches=[],sections:string[]=[];
  for (const m of body.matchAll(/<sec\b([^>]*)>|<\/sec>|<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    if (m[0]==="</sec>") {if (!sections.length) return source;sections.pop();continue;}
    if (m[1]!==undefined) {sections.push(m[1].match(/\sid="([a-z][\w.-]{0,64})"/i)?.[1]||"");continue;}
    const fragment=sections.at(-1);
    if (!fragment || !m[2] || m[2].length>65_000 || /<(?:p|sec|list|fig|table|disp-quote)\b/.test(m[2])) continue;
    const text=publicationText(m[2].replace(/<xref\b[^>]*\bref-type="bibr"[^>]*>[\s\S]*?<\/xref>/gi,""));
    const rank=journalRank(text,terms,scope);
    if (rank) matches.push({...rank,fragment,text});
  }
  return sections.length?source:rankedScopeSource(source,matches);
}
