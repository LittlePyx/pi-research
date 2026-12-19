import { arxivPublicationUrl } from "./publication-versions.ts";
import { reviewableAbstract } from "./discovery/abstract-audit.ts";
import { initializeOnce } from "./request-local.ts";

// Avoid re-running the full schema bootstrap on established workspaces.
// Store a reference to this exact text, never another copy of an abstract.
const ensureOrigins=initializeOnce(async(db:D1Database)=>{
  await db.prepare("CREATE TABLE IF NOT EXISTS paper_abstract_origins ("+
    "paper_id TEXT PRIMARY KEY REFERENCES monitored_papers(id) ON DELETE CASCADE,"+
    "space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE,"+
    "preprint_url TEXT NOT NULL, revision TEXT NOT NULL)").run();
});

async function revisionOf(text:string) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}

export async function preprintOriginStatement(db:D1Database,spaceId:string,paperId:string,
  abstract:string,source:string,lease?:string) {
  const url=arxivPublicationUrl(source);
  if(!url||!abstract.trim())return;
  await ensureOrigins(db);
  const guard=lease?"AND EXISTS(SELECT 1 FROM paper_abstract_recovery r WHERE r.space_id=i.space_id AND r.paper_id=i.paper_id AND r.lock_token=?) ":"";
  return db.prepare(
    "INSERT INTO paper_abstract_origins (paper_id,space_id,preprint_url,revision) "+
    "SELECT i.paper_id,i.space_id,v.preprint_url,? FROM paper_insights i "+
    "JOIN paper_publication_versions v ON v.space_id=i.space_id AND v.paper_id=i.paper_id "+
    "WHERE i.paper_id=? AND i.space_id=? AND i.abstract_text=? AND v.preprint_url=? "+guard+
    "ON CONFLICT(paper_id) DO UPDATE SET preprint_url=excluded.preprint_url, revision=excluded.revision "+
    "WHERE paper_abstract_origins.space_id=excluded.space_id"
  ).bind(await revisionOf(abstract),paperId,spaceId,abstract,url,...(lease?[lease]:[]));
}

export function recoveryManuscript(source?:string) {
  if(!source)return;
  const landing=arxivPublicationUrl(source);
  if(landing)return landing;
  const record=/^https:\/\/api\.datacite\.org\/dois\/([^?#]+)$/i.exec(source);
  if(record)try{return arxivPublicationUrl(decodeURIComponent(record[1]))||undefined}catch{return}
}

export async function readPreprintOrigin(db:D1Database,spaceId:string,paperId:string,
  text:string,preprintUrl?:string|null,registered?:string) {
  const url=arxivPublicationUrl(preprintUrl);
  if(!url||!text)return;
  await ensureOrigins(db);
  const row=await db.prepare(
    "SELECT revision FROM paper_abstract_origins WHERE space_id=? AND paper_id=? AND preprint_url=?"
  ).bind(spaceId,paperId,url).first<{revision:string}>();
  // Only accept a legacy recovery when its explicit arXiv identifier agrees.
  // A later edition with changed text must not inherit the old attribution.
  if(!row)return registered===url?url:undefined;
  return row.revision===await revisionOf(text)?url:undefined;
}

type VersionedText={paperId:string;abstractText:string;abstractPreprintUrl?:string;journal?:boolean};
type SourceUpdate={expected:string|null;record?:D1PreparedStatement};

// Only a previously attributed manuscript may give way to a shorter journal
// abstract. An incoming draft may fill a gap but never overwrite a usable
// unattributed abstract. Recheck the observed text in the actual UPDATE.
export async function planAbstractUpdates(db:D1Database,spaceId:string,items:VersionedText[]) {
  const updates=new Map<string,SourceUpdate>();
  if(!items.length)return updates;
  await ensureOrigins(db);
  const saved=await db.prepare(
    "SELECT i.paper_id,i.abstract_text,v.preprint_url,o.revision FROM paper_insights i "+
    "JOIN paper_publication_versions v ON v.space_id=i.space_id AND v.paper_id=i.paper_id "+
    "LEFT JOIN paper_abstract_origins o ON o.space_id=i.space_id AND o.paper_id=i.paper_id AND o.preprint_url=v.preprint_url "+
    "WHERE i.space_id=? AND i.paper_id IN (SELECT value FROM json_each(?))"
  ).bind(spaceId,JSON.stringify(items.map(x=>x.paperId)))
   .all<{paper_id:string;abstract_text:string;preprint_url:string|null;revision:string|null}>();
  const prior=new Map(saved.results.map(row=>[row.paper_id,row]));
  await Promise.all(items.map(async item=>{
    const {paperId,abstractText,abstractPreprintUrl}=item;
    const existing=prior.get(paperId);
    const before=existing?.abstract_text||"";
    const fromDraft=existing?.revision&&existing.revision===await revisionOf(before);
    if(abstractPreprintUrl){
      const usable=reviewableAbstract(abstractText);
      const fill=usable&&(!reviewableAbstract(before)||fromDraft&&abstractText.length>before.length);
      if(!fill||existing&&arxivPublicationUrl(existing.preprint_url)!==abstractPreprintUrl){
        updates.set(paperId,{expected:null});
        return;
      }
      updates.set(paperId,{expected:before,record:await preprintOriginStatement(db,spaceId,paperId,abstractText,abstractPreprintUrl)});
    }else if(item.journal&&fromDraft&&reviewableAbstract(abstractText)){
      updates.set(paperId,{expected:before});
    }
  }));
  return updates;
}
