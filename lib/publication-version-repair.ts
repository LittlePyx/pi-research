import {normalizeWorkTitle,parseArxivAtom} from "./discovery/arxiv.ts";
import {arxivPublicationUrl,ensurePublicationVersions,normalizePublicationDoi,preprintDoi,publicationVersionStatements} from "./publication-versions.ts";
import {schemaInitializer} from "./schema-initialization.ts";

type Paper = {id:string;canonical_id:string;title:string;venue:string;url:string;doi:string|null;published_at:string|null};
type Version = {journalDoi:string; journalVenue:string; journalUrl:string; journalPublishedOnline:string; preprintUrl:string; preprintPublishedAt:string};
type Work = {DOI?:string;type?:string;title?:string[];"container-title"?:string[];"published-online"?:{"date-parts"?:number[][]}};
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
  return normalizeWorkTitle(value.replace(/<[^>]*>/g,"").replace(/&amp;/gi,"&"));
}
function journal(work:Work|undefined,expectedDoi:string,title:string) {
  if(!work||work.type!=="journal-article"||formalDoi(work.DOI)!==expectedDoi||!title)return null;
  const venue=work["container-title"]?.[0]?.trim(),online=day(work["published-online"]?.["date-parts"]?.[0]);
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
function publicReader(deadline:number):JsonReader {
  return async url=>{
    const remaining=deadline-Date.now();
    if(remaining<250)throw Error("deadline");
    const atom=new URL(url).hostname==="export.arxiv.org";
    const res=await fetch(url,{headers:{Accept:atom?"application/atom+xml":"application/json","User-Agent":"PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)"},signal:AbortSignal.timeout(Math.min(remaining,7000))});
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
const selectVersion=`SELECT journal_doi AS journalDoi,journal_venue AS journalVenue,journal_url AS journalUrl,
  journal_published_online AS journalPublishedOnline,preprint_url AS preprintUrl,preprint_published_at AS preprintPublishedAt
  FROM paper_publication_versions WHERE space_id=? AND paper_id=?`;
function result(paperId:string,status:"current"|"repaired",v:Version):Repair {
  return {paperId,status,...v,venue:v.journalVenue,url:v.journalUrl,publishedAt:v.journalPublishedOnline};
}

export async function repairPublicationVersions(db:D1Database,spaceId:string,papers:Paper[],read?:JsonReader):Promise<Repair[]> {
  await ensurePublicationVersions(db);
  await ensureAttempts(db);
  const deadline=Date.now()+15000,lookup=read||publicReader(deadline),results:Repair[]=[];
  for(const paper of papers){
    const id=paper.id;
    const current=await db.prepare(selectVersion).bind(spaceId,id).first<Version>();
    if(current?.journalDoi && current.journalPublishedOnline){results.push(result(id,"current",current));continue;}
    const oldArxivUrl=arxivPublicationUrl(paper.url),oldArxivVenue=/^arxiv\b/i.test(paper.venue);
    const preprint=arxivPublicationUrl(current?.preprintUrl)||oldArxivUrl||arxivPublicationUrl(paper.doi)
      ||arxivPublicationUrl(paper.canonical_id.replace(/^arxiv:/i,"https://arxiv.org/abs/"));
    let key=formalDoi(current?.journalDoi)||formalDoi(paper.doi)||formalDoi(paper.canonical_id);
    if(!preprint && !(key&&oldArxivVenue)){results.push({paperId:id,status:"not_applicable"});continue;}
    if(Date.now()>=deadline){results.push({paperId:id,status:"deferred"});continue;}
    const now=Date.now();
    const claim=await db.prepare(`INSERT INTO paper_publication_repair_attempts(paper_id,retry_after) VALUES(?,?)
      ON CONFLICT(paper_id) DO UPDATE SET retry_after=excluded.retry_after WHERE paper_publication_repair_attempts.retry_after<=?`)
      .bind(id,now+60000,now).run();
    if(!claim.meta.changes){results.push({paperId:id,status:"deferred"});continue;}
    let retryMs=86400000;
    try {
      if(!key&&preprint)key=await depositedDoi(lookup,preprint.slice("https://arxiv.org/abs/".length));
      let verified=key?journal(await cachedJournal(db,key),key,paper.title):null;
      if(key&&!verified){
        const response=await lookup("https://api.crossref.org/works/"+encodeURIComponent(key)) as {message?:Work}|null;
        verified=journal(response?.message,key,paper.title);
      }
      if(verified){
        const preprintDate=current?.preprintPublishedAt||((oldArxivUrl||oldArxivVenue||arxivPublicationUrl(paper.doi))?paper.published_at:null);
        const version={...verified,preprintUrl:preprint,preprintPublishedAt:preprintDate};
        await db.batch([...publicationVersionStatements(db,spaceId,id,version),
          db.prepare("DELETE FROM paper_publication_repair_attempts WHERE paper_id=?").bind(id)]);
        const saved=await db.prepare(selectVersion).bind(spaceId,id).first<Version>();
        if(saved?.journalPublishedOnline){results.push(result(id,"repaired",saved));continue;}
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
