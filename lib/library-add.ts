import {preprintOriginStatement} from "./abstract-origin.ts";
import {compatibleBylines} from "./discovery/work-byline.ts";
import {lookupPublicRecord} from "./library-lookup.ts";
import {LibraryLookupError,type LibraryRecord} from "./library-record.ts";
import type {LibraryEntry,LibraryLookupResult,LibraryReference} from "./library-reference.ts";
import {ensurePublicationVersions,publicationVersionStatements} from "./publication-versions.ts";
import {researchEvidenceHorizon} from "./research-map-evidence";
import {spaceDeletionAvailable} from "./space-deletion";

const activeSpace = " AND NOT EXISTS (SELECT 1 FROM research_space_deletions d WHERE d.space_id=s.id)";

// Only identifiers verified against the registry can suppress a second copy.
// A title and byline match can suggest opening an existing paper instead.
function identity(ref:LibraryReference,record?:LibraryRecord){
  const preprintUrl=record?.version.preprintUrl || ref.url;
  const doi=ref.kind==="doi" ? ref.id : "10.48550/arxiv."+ref.id;
  const dois=[...new Set([doi,record?.version.journalDoi].filter(Boolean))];
  const canonical=[...dois.map(value=>"doi:"+value),...(ref.kind==="arxiv"?["arxiv:"+ref.id]:[])];
  return {keys:JSON.stringify(canonical),dois:JSON.stringify(dois),preprintUrl};
}

function duplicate(ref:LibraryReference,record?:LibraryRecord){
  const {keys,dois,preprintUrl}=identity(ref,record);
  return {
    condition:`(
        p.canonical_id IN (SELECT value FROM json_each(?))
        OR lower(p.doi) IN (SELECT value FROM json_each(?))
        OR p.url=?
        OR EXISTS (SELECT 1 FROM paper_publication_versions v
          WHERE v.space_id=s.id AND v.paper_id=p.id AND
           (v.journal_doi IN (SELECT value FROM json_each(?)) OR v.preprint_url=?))
        OR EXISTS (SELECT 1 FROM paper_registry_dois r
          WHERE r.space_id=s.id AND r.paper_id=p.id AND r.doi IN (SELECT value FROM json_each(?))))`,
    values:[keys,dois,ref.url,dois,preprintUrl,dois],
  };
}

async function confirmation(spaceId:string,record:LibraryRecord,similar?:LibraryEntry) {
  const input=JSON.stringify([spaceId,record,similar?.paperId]);
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function addLibraryPaper(
  db:D1Database,scope:{spaceId:string;owner:string},ref:LibraryReference,fingerprint?:string,
):Promise<LibraryLookupResult>{
  const {spaceId,owner}=scope;
  const ownerArgs=[spaceId,owner];
  const ownerScope="s.id=? AND s.owner_user_id=?"+(await spaceDeletionAvailable(db)?activeSpace:"");
  const owned=()=>db.prepare(`SELECT s.id FROM research_spaces s WHERE ${ownerScope}`).bind(...ownerArgs).first();
  if(!await owned())return {kind:"error",code:"space"};
  await ensurePublicationVersions(db);
  const find=async(record?:LibraryRecord)=>{
    const check=duplicate(ref,record);
    const matches=await db.prepare(`SELECT p.id AS paperId,p.title FROM research_spaces s
      JOIN monitored_papers p ON p.space_id=s.id WHERE ${ownerScope} AND ${check.condition} LIMIT 2`)
      .bind(...ownerArgs,...check.values).all<LibraryEntry>();
    if(matches.results.length>1)throw new LibraryLookupError("ambiguous");
    return matches.results[0];
  };
  const known=await find();
  if(known)return {kind:"existing",entry:known};
  const record=await lookupPublicRecord(db,ref);
  const linked=record.version.journalDoi && record.version.preprintUrl ? await find(record) : null;
  if(linked)return {kind:"existing",entry:linked};
  const {title,authors,venue,url,publishedAt,abstractText,provider,version}=record;
  const candidates=await db.prepare(`SELECT p.id AS paperId,p.title,p.authors,p.published_at AS publishedAt
    FROM research_spaces s JOIN monitored_papers p ON p.space_id=s.id
    WHERE ${ownerScope} AND lower(trim(p.title))=lower(?) ORDER BY p.id LIMIT 8`)
    .bind(...ownerArgs,title).all<LibraryEntry & {authors:string;publishedAt:string|null}>();
  const matches=candidates.results.filter(other=>compatibleBylines(authors,other.authors)
    && (!publishedAt || !other.publishedAt || Math.abs(Number(publishedAt.slice(0,4))-Number(other.publishedAt.slice(0,4)))<=2));
  const similar=matches.length===1?{paperId:matches[0].paperId,title:matches[0].title}:undefined;
  const signature=await confirmation(spaceId,record,similar);
  if(fingerprint!==signature){
    return {kind:"preview",preview:{title,authors,venue,url,publishedAt,provider,hasAbstract:!!abstractText,
      ...(provider==="Crossref" && version.preprintUrl ? {preprintUrl:version.preprintUrl} : {}),
      relatedDoi:ref.kind==="arxiv"?version.journalDoi||undefined:undefined},
      fingerprint:signature,similar,changed:!!fingerprint};
  }

  // All inserts target the fresh ID. A concurrent save must never overwrite
  // a review, a reading note, or a publication version in another record.
  const paperId=crypto.randomUUID(),check=duplicate(ref,record);
  // A manually entered arXiv record may also carry a publisher DOI.
  // Attribute its own text in the same transaction as the new paper.
  const origin=ref.kind==="arxiv" && version.preprintUrl && abstractText
    ? await preprintOriginStatement(db,spaceId,paperId,abstractText,version.preprintUrl)
    : undefined;
  const [created]=await db.batch([
    db.prepare(`INSERT INTO monitored_papers
      (id,space_id,canonical_id,doi,title,authors,venue,url,published_at,source,horizon)
      SELECT ?,s.id,?,?,?,?,?,?,?,?,? FROM research_spaces s
       WHERE ${ownerScope} AND NOT EXISTS (SELECT 1 FROM monitored_papers p WHERE p.space_id=s.id AND ${check.condition})
      ON CONFLICT(space_id,canonical_id) DO NOTHING`)
      .bind(paperId,record.canonicalId,record.doi,title,authors,venue,url,publishedAt,"library-"+provider.toLowerCase(),
        researchEvidenceHorizon(publishedAt),...ownerArgs,...check.values),
    db.prepare(`INSERT INTO paper_insights (paper_id,space_id,abstract_text,analysis_source)
      SELECT id,space_id,?,'library' FROM monitored_papers WHERE id=? AND space_id=?`)
      .bind(abstractText,paperId,spaceId),
    ...publicationVersionStatements(db,spaceId,paperId,version,false),
    ...(origin?[origin]:[]),
  ]);
  if(created.meta.changes)return {kind:"saved",entry:{paperId,title}};
  const existing=await find(record);
  return existing?{kind:"existing",entry:existing}:{kind:"error",code:"space"};
}
