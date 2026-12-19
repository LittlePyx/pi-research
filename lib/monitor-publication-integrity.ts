import {fetchExternalSource} from "./external-source-throttle";
import {boundedFigureHtml} from "./paper-figure";
import {publicationAlerts,publicationNotice,type PublicationHold} from "./discovery/publication-integrity";
import {journalSourceDoi} from "./discovery/scope-passages";
import {repositoryDoi} from "./discovery/preprint-integrity";
import {parseDataCiteArxivRecords} from "./discovery/datacite";
import {preprintDoi,techRxivDoi} from "./registry-doi";

type Work={url?:string;preprintNotice?:PublicationHold["reason"];canonicalId:string;title:string;doi?:string|null;version?:{journalDoi?:string|null};abstractText?:string;archiveRetracted?:boolean};

async function requestStatus(database:D1Database,url:string,sourceKey:string,signal:AbortSignal) {
  return fetchExternalSource(url,{signal,headers:{Accept:"application/json"},redirect:"manual"},
    {database,sourceKey,maxRetries:1,maxInlineWaitMs:500});
}

// A positive signal can veto a new recommendation. A failed or unavailable
// lookup cannot add evidence, clear an existing veto or certify a paper.
// This runs only on proposed selections, never on the complete result pool.
export async function publicationHolds(database:D1Database,papers:Work[],request=requestStatus) {
  const holds=new Map<string,PublicationHold>();
  const byDoi=new Map<string,string[]>(),byPreprint=new Map<string,string[]>();
  for (const p of papers) {
    const doi=journalSourceDoi(p.version?.journalDoi || p.doi);
    const reason=p.preprintNotice||publicationNotice(p.title,p.abstractText);
    if (p.archiveRetracted)holds.set(p.canonicalId,{source:"pmc",reason:"retraction",doi});
    else if (reason)holds.set(p.canonicalId,{source:"record",reason,...(doi?{doi}:{})});
    else {
      // TechRxiv deposits still need their Crossref and OpenAlex status checks.
      if (doi && (!preprintDoi(doi) || techRxivDoi(doi)))byDoi.set(doi,[...(byDoi.get(doi)||[]),p.canonicalId]);
      const repository=repositoryDoi(p);
      if(repository)byPreprint.set(repository,[...(byPreprint.get(repository)||[]),p.canonicalId]);
    }
  }
  const dois=[...byDoi.keys()].slice(0,12);
  const preprints=[...byPreprint.keys()].slice(0,12);
  if(!dois.length&&!preprints.length)return holds;
  const signal=AbortSignal.timeout(2500);
  const providers: ["crossref"|"openalex"|"datacite",string][] = [];
  if(dois.length)providers.push(
    ["crossref","https://api.crossref.org/works?"+new URLSearchParams({
      filter:dois.map(d=>"doi:"+d).join(","),rows:String(dois.length),select:"DOI,title,updated-by,update-to,type"})],
    ["openalex","https://api.openalex.org/works?"+new URLSearchParams({
      filter:"doi:"+dois.join("|"),"per-page":String(dois.length),select:"doi,title,is_retracted"})],
  );
  if(preprints.length)providers.push(["datacite","https://api.datacite.org/dois?"+new URLSearchParams({
    query:preprints.map(doi=>'doi:"'+doi+'"').join(" OR "),"page[size]":String(preprints.length),
  })]);
  const responses=await Promise.all(providers.map(async([source,url])=>{
    try {
      const r=await request(database,url,source,signal);
      if (r.status!==200 || r.redirected || r.url && r.url!==url) return;
      const data=JSON.parse(await boundedFigureHtml(r,"json"));
      if(source==="datacite"){
        const flags=new Map<string,PublicationHold>();
        const items=parseDataCiteArxivRecords(data,true,{includeNotices:true,bibliographyOnly:true});
        for(const row of items){
          const doi=row.dataCiteDoi;
          if(preprints.includes(doi)&&row.preprintNotice)flags.set(doi,{source,reason:row.preprintNotice,doi});
        }
        return flags;
      }
      return publicationAlerts(source==="crossref"?data?.message?.items:data?.results,dois,source);
    } catch {return;}
  }));
  for(const alerts of responses)if(alerts)for(const [doi,hold] of alerts) {
    const records=hold.source==="datacite"?byPreprint:byDoi;
    for(const id of records.get(doi)||[])if(!holds.has(id)) holds.set(id,hold);
  }
  return holds;
}
