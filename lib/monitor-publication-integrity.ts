import {fetchExternalSource} from "./external-source-throttle";
import {boundedFigureHtml} from "./paper-figure";
import {publicationAlerts,publicationNotice,type PublicationHold} from "./discovery/publication-integrity";
import {journalSourceDoi} from "./discovery/scope-passages";
import {preprintDoi} from "./publication-versions";

type Work={canonicalId:string;title:string;doi?:string|null;version?:{journalDoi?:string|null};abstractText?:string;archiveRetracted?:boolean};

async function requestStatus(database:D1Database,url:string,sourceKey:string,signal:AbortSignal) {
  return fetchExternalSource(url,{signal,headers:{Accept:"application/json"},redirect:"manual"},
    {database,sourceKey,maxRetries:1,maxInlineWaitMs:500});
}

// A positive signal can veto a new recommendation. A failed or unavailable
// lookup cannot add evidence, clear an existing veto or certify a paper.
// This runs only on proposed selections, never on the complete result pool.
export async function publicationHolds(database:D1Database,papers:Work[],request=requestStatus) {
  const holds=new Map<string,PublicationHold>();
  const byDoi=new Map<string,string[]>();
  for (const p of papers) {
    const doi=journalSourceDoi(p.version?.journalDoi || p.doi);
    const reason=publicationNotice(p.title,p.abstractText);
    if (p.archiveRetracted)holds.set(p.canonicalId,{source:"pmc",reason:"retraction",doi});
    else if (reason)holds.set(p.canonicalId,{source:"record",reason,...(doi?{doi}:{})});
    else if (doi && !preprintDoi(doi))byDoi.set(doi,[...(byDoi.get(doi)||[]),p.canonicalId]);
  }
  const dois=[...byDoi.keys()].slice(0,12);
  if(!dois.length)return holds;
  const signal=AbortSignal.timeout(2500);
  const providers=[
    ["crossref","https://api.crossref.org/works?"+new URLSearchParams({
      filter:dois.map(d=>"doi:"+d).join(","),rows:String(dois.length),select:"DOI,title,updated-by,update-to,type"})],
    ["openalex","https://api.openalex.org/works?"+new URLSearchParams({
      filter:"doi:"+dois.join("|"),"per-page":String(dois.length),select:"doi,title,is_retracted"})],
  ] as const;
  const responses=await Promise.all(providers.map(async([source,url])=>{
    try {
      const r=await request(database,url,source,signal);
      if (r.status!==200 || r.redirected || r.url && r.url!==url) return;
      const data=JSON.parse(await boundedFigureHtml(r,"json"));
      return publicationAlerts(source==="crossref"?data?.message?.items:data?.results,dois,source);
    } catch {return;}
  }));
  for(const alerts of responses)if(alerts)for(const [doi,hold] of alerts) {
    for(const id of byDoi.get(doi)||[])if(!holds.has(id)) holds.set(id,hold);
  }
  return holds;
}
