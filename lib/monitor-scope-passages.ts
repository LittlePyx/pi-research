import { fetchExternalSource } from "./external-source-throttle";
import { boundedFigureHtml } from "./paper-figure";
import { requiredScopeClauses } from "./recommendation-scope";
import { MAX_SCOPE_SOURCES, scopeSourceUrl, extractScopeSource, journalSourceDoi, type ScopeSource } from "./discovery/scope-passages";
import { approvedArchive, extractJournalSource, pmcIndexUrl, pmcRecord, retractedArchive } from "./discovery/pmc-passages";
import { failureOutcome, reviewableAbstract } from "./discovery/abstract-audit";

type SourceCandidate = {
  canonicalId:string; title:string; doi:string|null; url:string; relevanceScore:number; abstractText:string;
  version?:{preprintUrl?:string|null};
};

function checkResponse(response:Response,url:string) {
  if (response.status!==200 || response.redirected || (response.url && response.url!==url)) throw response;
}
function issue(error:unknown):ScopeSource["issue"] {
  if (error instanceof Response && (error.redirected || error.status>=300 && error.status<400))return "redirect";
  return failureOutcome(error);
}

async function requestPage(database:D1Database,url:string,signal:AbortSignal) {
  const html=url.startsWith("https://arxiv.org/html/");
  // Workers support manual or follow. A 3xx response is never article data
  // and the target must not receive another request.
  return fetchExternalSource(url, {headers:{Accept:html?"text/html":"application/json, application/xml, application/octet-stream"},redirect:"manual",signal},
    html?{database,sourceKey:"arxiv-figure-html",maxRetries:1,maxInlineWaitMs:3100,successSpacingMs:3000}:
    {database,sourceKey:url.startsWith("https://www.ebi.ac.uk/")?"europe-pmc-figure-search":"pmc-figure-open-archive",
      maxRetries:0,maxInlineWaitMs:500});
}

// Share the deadline and document limit across providers. External requests
// contain only published identifiers. Never send a question or workspace ID.
export async function collectScopeSources(database:D1Database,spaceId:string,scope:string,candidates:SourceCandidate[],
  previous:ScopeSource[]=[],request:typeof requestPage=requestPage) {
  if (previous.length>=MAX_SCOPE_SOURCES || !requiredScopeClauses(scope).length) return previous;
  const eligible=candidates.filter(c=>reviewableAbstract(c.abstractText) && !previous.some(s=>s.canonicalId===c.canonicalId))
    .sort((a,b)=>b.relevanceScore-a.relevanceScore);
  if (!eligible.length) return previous;
  const results=[...previous];
  const urls=new Map<string,string>();
  for (const c of eligible) if(c.version?.preprintUrl) urls.set(c.canonicalId,c.version.preprintUrl);
  if (eligible.some(c=>!c.version)) try {
    const rows=await database.prepare(
      "SELECT p.canonical_id,v.preprint_url FROM monitored_papers p JOIN paper_publication_versions v ON v.paper_id=p.id AND v.space_id=p.space_id "+
      "WHERE p.space_id=? AND p.canonical_id IN (SELECT value FROM json_each(?)) AND v.preprint_url IS NOT NULL"
    ).bind(spaceId,JSON.stringify(eligible.map(c=>c.canonicalId))).all<{canonical_id:string;preprint_url:string}>();
    for (const row of rows.results) urls.set(row.canonical_id,row.preprint_url);
  } catch { /* Older spaces may only store the primary URL. */ }
  const deadline=Date.now()+6300;
  for (const candidate of eligible) {
    const remaining=deadline-Date.now();
    if (remaining<600 || results.length>=MAX_SCOPE_SOURCES) break;
    const url=scopeSourceUrl(candidate.url,candidate.doi,urls.get(candidate.canonicalId));
    if (!url || results.some(s=>s.url===url)) continue;
    try {
      const response=await request(database,url,AbortSignal.timeout(Math.min(3900,remaining)));
      checkResponse(response,url);
      results.push(extractScopeSource(await boundedFigureHtml(response),candidate,url,scope));
    } catch (error) {
      results.push({canonicalId:candidate.canonicalId,title:candidate.title,url,status:"unavailable",issue:issue(error),units:[]});
    }
  }
  if (results.length>=MAX_SCOPE_SOURCES || deadline-Date.now()<1200) return results;
  const journals=new Map<string,SourceCandidate>();
  for (const candidate of eligible) {
    const doi=journalSourceDoi(candidate.doi);
    if (!doi || journals.has(doi) || results.some(r=>r.sourceDoi===doi || r.canonicalId===candidate.canonicalId) ||
        scopeSourceUrl(candidate.url,candidate.doi,urls.get(candidate.canonicalId))) continue;
    journals.set(doi,candidate);
    if (journals.size>=MAX_SCOPE_SOURCES-results.length) break;
  }
  if (!journals.size) return results;
  const signal=AbortSignal.timeout(Math.max(1,deadline-Date.now()));
  const read=async(url:string,format:"xml"|"json")=>{
    signal.throwIfAborted();
    const response=await request(database,url,signal);
    checkResponse(response,url);
    const type=response.headers.get("content-type")||"";
    return boundedFigureHtml(response,type.includes("octet-stream")?"octet-stream":format);
  };
  let index:unknown;
  try {index=JSON.parse(await read(pmcIndexUrl([...journals.keys()]),"json"));}
  catch {return results;}
  for (const candidate of journals.values()) {
    if (signal.aborted) break;
    const record=pmcRecord(candidate,index);
    if (!record) continue;
    try {
      const metadata:unknown=JSON.parse(await read(record.metadata,"json"));
      if (retractedArchive(record,metadata)) {results.push({...record.source,status:"retracted"});continue;}
      if (!approvedArchive(record,metadata)) { results.push({...record.source,issue:"not_eligible"});continue; }
      const xml=await read(record.xml,"xml");
      results.push(extractJournalSource(record,metadata,xml,scope));
    } catch (error) {results.push({...record.source,issue:issue(error)});}
  }
  return results;
}
