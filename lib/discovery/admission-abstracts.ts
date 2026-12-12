import { matchesAbstractIdentity, type AbstractIdentity } from "../abstract-recovery";
import { arxivPublicationUrl, candidateVersion, type PublicationVersion } from "../publication-versions";
import { fetchExternalSource } from "../external-source-throttle";
import { normalizeWorkTitle } from "./arxiv";
import { parseDataCiteArxivRecords } from "./datacite";
import { abstractOutcome, failureOutcome, reviewableAbstract, type LookupReport, type AbstractCheck } from "./abstract-audit";

type Item = AbstractIdentity & {
  canonicalId: string;
  source: string;
  abstractText: string;
  venue: string;
  publishedAt: string | null;
  version?: PublicationVersion;
};
type Lookup<T extends Item> = (candidates:T[], report:LookupReport, timeoutMs:number) => Promise<Map<string,string>>;

async function requestTitles(database:D1Database, endpoint:URL, timeoutMs:number) {
  return fetchExternalSource(endpoint, {
    headers:{Accept:"application/vnd.api+json"}, signal:AbortSignal.timeout(timeoutMs),
  },{database,sourceKey:"datacite",maxRetries:1,maxInlineWaitMs:550});
}

// Before admission, a single public-title batch can supply evidence for up
// to four otherwise lost items. It must never export the research question,
// create a paper, or override the same admission test used for full records.
export async function completeAdmissionAbstracts<T extends Item>(
  database:D1Database, shortlist:T[], openAlex:Lookup<T>, crossref:Lookup<T>, request=requestTitles,
) {
  const items=shortlist.filter(item=>item.doi && !item.abstractText.trim()).slice(0,4);
  const checks = new Map<string,AbstractCheck>(items.map(item=>[item.canonicalId,{
    id:item.canonicalId,ready:false,attempts:[],
  }]));
  const report:LookupReport=(id,source,outcome)=>{checks.get(id)?.attempts.push({source,outcome})};
  const timeoutMs=2500;
  const byTitle=items.filter(item=>item.authors.trim() && normalizeWorkTitle(item.title).length>=12);
  async function preprints() {
    const exact=new Map<string,{text:string;link:string}>();
    if(!byTitle.length)return exact;
    const endpoint=new URL("https://api.datacite.org/dois");
    const terms=byTitle.map(item=>'titles.title:"'+normalizeWorkTitle(item.title).slice(0,170)+'"');
    endpoint.searchParams.set("query","prefix:10.48550 AND ("+terms.join(" OR ")+")");
    endpoint.searchParams.set("page[size]","20");
    try {
      const response=await request(database,endpoint,timeoutMs);
      if(!response.ok)throw response;
      const payload=await response.json() as {meta?:{total?:number};data?:unknown[]};
      if (!Array.isArray(payload?.data)) throw new Error("Invalid registration batch");
      const truncated=Number(payload.meta?.total)>payload.data.length;
      const records=parseDataCiteArxivRecords(payload);
      for(const item of byTitle) {
        const matches=records.filter(row=>matchesAbstractIdentity(item,{...row,doi:row.publishedDoi}));
        const row=matches[0], id=item.canonicalId;
        if (truncated || matches.length>1) {report(id,"datacite","ambiguous");continue}
        if (!row) {
          const sameTitle=records.some(r=>normalizeWorkTitle(r.title)===normalizeWorkTitle(item.title));
          report(id,"datacite",sameTitle?"identity_mismatch":"not_found");
          continue;
        }
        const link=arxivPublicationUrl(row.dataCiteDoi);
        const existing=candidateVersion(item).preprintUrl;
        if (!link || existing && arxivPublicationUrl(existing)!==link) {
          report(id,"datacite","identity_mismatch");continue;
        }
        report(id,"datacite",abstractOutcome(row.abstract));
        if(reviewableAbstract(row.abstract)) exact.set(id,{text:row.abstract,link});
      }
    } catch(error) {
      for (const item of byTitle) report(item.canonicalId,"datacite",failureOutcome(error));
    }
    return exact;
  }
  // Avoid repeating a Crossref search record through its own single-DOI API.
  const other=items.filter(item=>item.source!=="crossref").slice(0,2);
  const lookup=async (fn:Lookup<T>,subset:T[],source:string)=>{
    if (subset.length) try { return await fn(subset,report,timeoutMs); }
    catch (error) { for (const item of subset) report(item.canonicalId,source,failureOutcome(error)); }
    return new Map<string,string>();
  };
  const [oa,cr,dc]=await Promise.all([lookup(openAlex,items,"openalex"),lookup(crossref,other,"crossref"),preprints()]);
  for(const item of items) {
    const id=item.canonicalId, preprint=dc.get(id);
    const original=[cr.get(id),oa.get(id)].find(value=>value && reviewableAbstract(value));
    if(original) item.abstractText=original;
    else if (preprint) {
      item.version={...candidateVersion(item),preprintUrl:preprint.link};
      item.abstractText=preprint.text;
    }
    checks.get(id)!.ready=reviewableAbstract(item.abstractText);
  }
  return [...checks.values()];
}
