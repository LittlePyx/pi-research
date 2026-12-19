import { publicationText } from "./publication-text.ts";
import {normalizeWorkTitle,parseArxivAtom} from "./discovery/arxiv.ts";
import {crossrefOnlineDate} from "./discovery/crossref.ts";
import {arxivPublicationUrl,ensurePublicationVersions,normalizePublicationDoi,preprintDoi,publicationVersionStatements} from "./publication-versions.ts";
import {schemaInitializer} from "./schema-initialization.ts";
import {fetchExternalSource} from "./external-source-throttle.ts";

type Paper = {id:string;canonical_id:string;title:string;venue:string;url:string;doi:string|null;published_at:string|null};
type Version = {journalDoi:string; journalVenue:string; journalUrl:string; journalPublishedOnline:string; preprintUrl:string|null; preprintPublishedAt:string|null};
type Work = {DOI?:string;type?:string;title?:string[];"container-title"?:string[]} & Parameters<typeof crossrefOnlineDate>[0];
type Repair = {paperId:string; status:"current"|"repaired"|"unavailable"|"deferred"|"not_applicable"} &
  Partial<Version & {venue:string;url:string;publishedAt:string}>;
const ensureAttempts=schemaInitializer(async db=>{
  await db.prepare(`CREATE TABLE IF NOT EXISTS paper_publication_repair_attempts (
    paper_id TEXT PRIMARY KEY REFERENCES monitored_papers(id) ON DELETE CASCADE,
    retry_after INTEGER NOT NULL)`).run();
},"paper-publication-repair-attempts-v1");

function doi(value:unknown) {
  const text=typeof value==="string"?normalizePublicationDoi(value):null;
  return text && !/[?#]/.test(text) && text.length<=255 ? text : "";
}
function formalDoi(value:unknown) {
  const key=doi(value);
  return preprintDoi(key)?"":key;
}
function day(parts:number[]|undefined) {
  if(parts?.length!==3||parts.some(n=>!Number.isInteger(n))||parts[0]<1000||parts[0]>9999)return "";
  const [y,m,d]=parts,date=new Date(Date.UTC(y,m-1,d));
  return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.toISOString().slice(0,10):"";
}
function comparableTitle(value:string) {
  return normalizeWorkTitle(publicationText(value));
}
function journal(work:Work|undefined,expectedDoi:string,title:string) {
  if(!work||work.type!=="journal-article"||formalDoi(work.DOI)!==expectedDoi||!title)return null;
  const venue=work["container-title"]?.[0]?.trim(),online=crossrefOnlineDate(work);
  if(!venue||!online||!work.title?.some(t=>comparableTitle(t)===comparableTitle(title)))return null;
  return {journalDoi:expectedDoi,journalUrl:"https://doi.org/"+expectedDoi,journalVenue:venue,journalPublishedOnline:online};
}
async function cachedJournal(db:D1Database,key:string) {
  const exists=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='public_crossref_journal_pages'").first();
  if(!exists)return;
  const match=await db.prepare(`SELECT item.value AS work FROM
    (SELECT page_json FROM public_crossref_journal_pages ORDER BY observed_ms DESC LIMIT 18) p,
    json_each(p.page_json,'$.items') item WHERE lower(json_extract(item.value,'$.DOI'))=? LIMIT 1`)
    .bind(key).first<{work:string}>();
  return match?JSON.parse(match.work) as Work:undefined;
}
type JsonReader=(url:string)=>Promise<unknown>;
function publicReader(db:D1Database,deadline:number):JsonReader {
  return async url=>{
    const remaining=deadline-Date.now();
    if(remaining<250)throw Error("deadline");
    const host=new URL(url).hostname,atom=host==="export.arxiv.org";
    const key=atom?"arxiv-version":host==="api.openalex.org"?"openalex-version":host==="api.datacite.org"?"datacite-version":"crossref-version";
    const res=await fetchExternalSource(url,{headers:{Accept:atom?"application/atom+xml":"application/json","User-Agent":"PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)"},signal:AbortSignal.timeout(Math.min(remaining,atom?3000:5500))},
      {database:db,sourceKey:key,maxRetries:0,maxInlineWaitMs:500,successSpacingMs:atom?3000:450});
    if(res.status===404) return null;
    if(!res.ok)throw Error("provider_unavailable");
    return atom?res.text():res.json();
  };
}
async function depositedDoi(read:JsonReader,id:string) {
  const expected="10.48550/arxiv."+id.replace(/v\d+$/i,"");
  type Record={data?:{id?:string;attributes?:{relatedIdentifiers?:{relationType?:string;relatedIdentifierType?:string;relatedIdentifier?:string}[]}}};
  const response=await read("https://api.datacite.org/dois/"+encodeURIComponent(expected)) as Record|null;
  const links=doi(response?.data?.id)===expected?response?.data?.attributes?.relatedIdentifiers||[]:[];
  const keys=new Set(links.filter(r=>["IsVersionOf","IsIdenticalTo"].includes(r.relationType||"")&&r.relatedIdentifierType?.toUpperCase()==="DOI")
    .map(r=>formalDoi(r.relatedIdentifier)).filter(Boolean));
  if(keys.size)return keys.size===1?[...keys][0]:"";
  const atom=await read("https://export.arxiv.org/api/query?id_list="+encodeURIComponent(id));
  if(typeof atom!=="string")return "";
  const match=parseArxivAtom(atom).find(record=>arxivPublicationUrl(record.url)==="https://arxiv.org/abs/"+id);
  return formalDoi(match?.doi);
}

function submittedDay(value:unknown) {
  if(typeof value!=="string")return null;
  const parts=/^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value.trim());
  return parts?day(parts.slice(1,4).map(Number))||null:null;
}
const conflictingIdentity=Symbol("conflicting publication identity");
async function readPreprintDate(read:JsonReader,url:string,title:string,journalDoi:string) {
  const id=url.slice("https://arxiv.org/abs/".length),workTitle=comparableTitle(title);
  const atom=await read("https://export.arxiv.org/api/query?id_list="+encodeURIComponent(id)).catch(()=>null);
  if(typeof atom==="string"){
    for(const entry of atom.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi)||[]){
      const record=parseArxivAtom(entry)[0];
      if(!record||arxivPublicationUrl(record.url)!==url)continue;
      if(comparableTitle(record.title)!==workTitle||(record.doi&&formalDoi(record.doi)!==journalDoi))return conflictingIdentity;
      const published=submittedDay(entry.match(/<published(?:\s[^>]*)?>([^<]+)<\/published>/i)?.[1]);
      if(published)return published;
    }
  }
  const expected="10.48550/arxiv."+id;
  const data=await read("https://api.datacite.org/dois/"+encodeURIComponent(expected)).catch(()=>null) as
    {data?:{id?:string;attributes?:{titles?:{title?:string}[];dates?:{date?:string;dateType?:string}[];
      relatedIdentifiers?:{relationType?:string;relatedIdentifierType?:string;relatedIdentifier?:string}[]}}}|null;
  const a=data?.data?.attributes;
  if(doi(data?.data?.id)!==expected||!a)return null;
  if(a.titles?.length&&!a.titles.some(t=>typeof t.title==="string"&&comparableTitle(t.title)===workTitle))return conflictingIdentity;
  const journals=(a.relatedIdentifiers||[]).filter(r=>["IsVersionOf","IsIdenticalTo"].includes(r.relationType||"")&&r.relatedIdentifierType?.toUpperCase()==="DOI")
    .map(r=>formalDoi(r.relatedIdentifier)).filter(Boolean);
  if(journals.some(key=>key!==journalDoi))return conflictingIdentity;
  if(!a.titles?.length)return null;
  const days=(a.dates||[]).filter(d=>d.dateType?.toLowerCase()==="submitted").map(d=>submittedDay(d.date)).filter((d):d is string=>Boolean(d));
  return days.sort()[0]||null;
}

/** An exact OpenAlex journal identity can establish the arXiv link even when the repository's date is unavailable. */
export async function findJournalPreprint(journalDoi:string,title:string,read:JsonReader) {
  const key=formalDoi(journalDoi),workTitle=comparableTitle(title);
  if(!key||!workTitle)return null;
  type OpenWork={doi?:string;display_name?:string;locations?:{landing_page_url?:string;pdf_url?:string}[]};
  const work=await read("https://api.openalex.org/works/https://doi.org/"+encodeURIComponent(key)+"?select=doi,display_name,locations") as OpenWork|null;
  if(formalDoi(work?.doi)!==key||typeof work?.display_name!=="string"||comparableTitle(work.display_name)!==workTitle||!Array.isArray(work.locations))return null;
  const links=new Set<string>();
  for(const location of work.locations){
    for(const value of [location?.landing_page_url,location?.pdf_url]){
      if(typeof value!=="string"||!/^https?:\/\/(?:www\.|export\.)?arxiv\.org\//i.test(value))continue;
      const link=arxivPublicationUrl(value);
      if(link)links.add(link);
    }
  }
  if(links.size!==1)return null;
  const preprintUrl=[...links][0];
  const preprintPublishedAt=await readPreprintDate(read,preprintUrl,title,key);
  return preprintPublishedAt===conflictingIdentity?null:{preprintUrl,preprintPublishedAt};
}
const selectVersion=`SELECT journal_doi AS journalDoi,journal_venue AS journalVenue,journal_url AS journalUrl,
  journal_published_online AS journalPublishedOnline,preprint_url AS preprintUrl,preprint_published_at AS preprintPublishedAt
  FROM paper_publication_versions WHERE space_id=? AND paper_id=?`;
function result(paperId:string,status:"current"|"repaired",v:Version):Repair {
  return {paperId,status,...v,venue:v.journalVenue,url:v.journalUrl,publishedAt:v.journalPublishedOnline};
}

export async function repairPublicationVersions(db:D1Database,spaceId:string,papers:Paper[],read?:JsonReader):Promise<Repair[]> {
  await ensurePublicationVersions(db);
  await ensureAttempts(db);
  const deadline=Date.now()+15000,lookup=read||publicReader(db,deadline),results:Repair[]=[];
  for(const paper of papers){
    const id=paper.id;
    const current=await db.prepare(selectVersion).bind(spaceId,id).first<Version>();
    const knownJournal=current?.journalDoi && current.journalPublishedOnline?current:null;
    if(knownJournal?.preprintUrl && (knownJournal.preprintPublishedAt||!arxivPublicationUrl(knownJournal.preprintUrl))){
      results.push(result(id,"current",knownJournal));continue;
    }
    const oldArxivUrl=arxivPublicationUrl(paper.url),oldArxivVenue=/^arxiv\b/i.test(paper.venue);
    const preprint=arxivPublicationUrl(current?.preprintUrl)||oldArxivUrl||arxivPublicationUrl(paper.doi)
      ||arxivPublicationUrl(paper.canonical_id.replace(/^arxiv:/i,"https://arxiv.org/abs/"));
    let key=formalDoi(current?.journalDoi)||formalDoi(paper.doi)||formalDoi(paper.canonical_id);
    if(!preprint && !key){results.push({paperId:id,status:"not_applicable"});continue;}
    if(Date.now()>=deadline){results.push({paperId:id,status:"deferred"});continue;}
    const now=Date.now();
    const claim=await db.prepare(`INSERT INTO paper_publication_repair_attempts(paper_id,retry_after) VALUES(?,?)
      ON CONFLICT(paper_id) DO UPDATE SET retry_after=excluded.retry_after WHERE paper_publication_repair_attempts.retry_after<=?`)
      .bind(id,now+60000,now).run();
    if(!claim.meta.changes){results.push({paperId:id,status:"deferred"});continue;}
    let retryMs=86400000;
    try {
      if(!key&&preprint)key=await depositedDoi(lookup,preprint.slice("https://arxiv.org/abs/".length));
      let verified=knownJournal||(key?journal(await cachedJournal(db,key),key,paper.title):null);
      if(key&&!verified){
        const response=await lookup("https://api.crossref.org/works/"+encodeURIComponent(key)) as {message?:Work}|null;
        verified=journal(response?.message,key,paper.title);
      }
      if(verified){
        let link=preprint,date=current?.preprintPublishedAt||((oldArxivUrl||oldArxivVenue||arxivPublicationUrl(paper.doi))?paper.published_at:null);
        if(!link){
          try {
            const found=await findJournalPreprint(key,paper.title,lookup);
            if(found){link=found.preprintUrl;date=found.preprintPublishedAt||date;}
          } catch { retryMs=600000; }
        } else if(!date){
          const checked=await readPreprintDate(lookup,link,paper.title,key);
          if(checked===conflictingIdentity){
            results.push({paperId:id,status:"unavailable"});
            await db.prepare("UPDATE paper_publication_repair_attempts SET retry_after=? WHERE paper_id=? AND retry_after=?")
              .bind(Date.now()+retryMs,id,now+60000).run();
            continue;
          }
          date=checked;
        }
        if(link&&!date)retryMs=600000;
        const changed=!knownJournal||link!==knownJournal.preprintUrl||date!==knownJournal.preprintPublishedAt;
        const save=changed?publicationVersionStatements(db,spaceId,id,{...verified,preprintUrl:link,preprintPublishedAt:date}):[];
        const release=link&&date?db.prepare("DELETE FROM paper_publication_repair_attempts WHERE paper_id=? AND retry_after=?").bind(id,now+60000):
          db.prepare("UPDATE paper_publication_repair_attempts SET retry_after=? WHERE paper_id=? AND retry_after=?").bind(Date.now()+retryMs,id,now+60000);
        await db.batch([...save,release]);
        const saved=changed?await db.prepare(selectVersion).bind(spaceId,id).first<Version>():knownJournal;
        if(saved?.journalPublishedOnline){results.push(result(id,changed?"repaired":"current",saved));continue;}
      }
      results.push({paperId:id,status:"unavailable"});
    } catch {
      retryMs=600000;
      results.push({paperId:id,status:"deferred"});
    }
    await db.prepare("UPDATE paper_publication_repair_attempts SET retry_after=? WHERE paper_id=? AND retry_after=?")
      .bind(Date.now()+retryMs,id,now+60000).run();
  }
  return results;
}

/** Optional metadata enrichment after final review. Reuses the same bounded owner-space repair and provider leases as a detail view. */
export async function repairVerifiedPublicationLinks(db:D1Database,spaceId:string,canonicalIds:string[]) {
  const ids=[...new Set(canonicalIds.filter(Boolean))].slice(0,2);
  if(!ids.length)return [];
  const rows=await db.prepare(`SELECT p.id,p.title,p.canonical_id,p.venue,p.url,p.doi,p.published_at FROM monitored_papers p
    JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id
    WHERE p.space_id=? AND p.canonical_id IN (${ids.map(()=>"?").join(",")}) AND i.llm_recommended=1
    AND i.verification_status IN ('verified','revised')`).bind(spaceId,...ids).all<Paper>();
  const byId=new Map(rows.results.map(p=>[p.canonical_id,p]));
  return repairPublicationVersions(db,spaceId,ids.flatMap(id=>byId.get(id)||[]));
}
