import {samePublisher} from "./publisher-identity.ts";
import { normalizePublicationDoi, preprintDoi } from "./registry-doi.ts";

export type JournalIdentity = {
  doi: string;
  kind: "journal-article";
  title: string;
  authors: string;
  identicalTo: string | null;
  registrant?:string; landingUrl?:string; digest?:string; byline?:string; checkedAt?:number;
};

type Relation = {id?: string; "id-type"?: string};
export function crossrefJournalIdentity(doi: string | null, type: string | undefined, title: string, authors: string, relation?: Record<string, Relation[]>, member?:string|number, landing?:string): JournalIdentity[] {
  const own = normalizePublicationDoi(doi);
  if (!own || preprintDoi(own) || type !== "journal-article" || !title || !authors) return [];
  const links = new Set((Array.isArray(relation?.["is-identical-to"]) ? relation["is-identical-to"] : [])
    .filter(item => item?.["id-type"]?.toLowerCase() === "doi").map(item => normalizePublicationDoi(item.id))
    .filter((target): target is string => !!target && target !== own && !preprintDoi(target)));
  return [{doi:own,kind:"journal-article",title,authors,registrant:member?String(member):undefined,landingUrl:landing,identicalTo:links.size > 1 ? "" : [...links][0] || null}];
}

export const registryIdentitiesDdl = [
  `CREATE TABLE IF NOT EXISTS paper_registry_dois (
    space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE,
    paper_id TEXT NOT NULL REFERENCES monitored_papers(id) ON DELETE CASCADE,
    doi TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, authors TEXT NOT NULL, identical_to TEXT,
    PRIMARY KEY(space_id,doi))`,
  "CREATE INDEX IF NOT EXISTS idx_registry_doi_target ON paper_registry_dois(space_id,identical_to)",
  `CREATE TABLE IF NOT EXISTS paper_registry_locations (
    space_id TEXT NOT NULL, doi TEXT NOT NULL, title_key TEXT NOT NULL, member TEXT NOT NULL,url TEXT NOT NULL,
    digest TEXT,byline TEXT,checked_at INTEGER,PRIMARY KEY(space_id,doi),
    FOREIGN KEY(space_id,doi) REFERENCES paper_registry_dois(space_id,doi) ON DELETE CASCADE)`,
  "CREATE INDEX IF NOT EXISTS idx_registry_title_key ON paper_registry_locations(space_id,title_key)",
];

export type StoredJournalIdentity = JournalIdentity & {paperId:string; canonicalId:string; primaryDoi:string};
type ObservedIdentity = {doi: string | null; canonicalId:string; title:string; authors:string; version?: {registryDois?:JournalIdentity[]}};
const tokens = (text:string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().split(/\s+/).filter(Boolean);
function compatible(a:JournalIdentity,b:JournalIdentity) {
  if (a.kind !== b.kind || !a.title || tokens(a.title).join(" ") !== tokens(b.title).join(" ")) return false;
  const left = new Set(tokens(a.authors)), right = new Set(tokens(b.authors));
  // A complete single-token byline (e.g. CJK name) or a majority of a multi-token
  // byline supports the registry assertion. A common surname alone is insufficient.
  const shared = [...left].filter(token => right.has(token)).length;
  return shared >= Math.min(2,Math.max(left.size,right.size)) && shared / Math.max(left.size,right.size) >= 0.6;
}

export function journalIdentityMatches<T extends ObservedIdentity>(candidates:T[], stored:StoredJournalIdentity[]) {
  const observed = new Map<string,JournalIdentity>();
  const blocked = new Set<string>();
  const peers = new Map<string,Set<string>>();
  function add(a:string,b:string) {
    const group=peers.get(a) || new Set<string>();
    group.add(b);
    peers.set(a,group);
  }
  for (const record of [...stored,...candidates.flatMap(item => item.version?.registryDois || [])]) {
    // An empty string denotes contradictory declarations. Null denotes no declaration.
    if (record.identicalTo === "") blocked.add(record.doi);
    if (record.identicalTo) {
      add(record.doi,record.identicalTo);
      add(record.identicalTo,record.doi);
    }
    const prior = observed.get(record.doi);
    if (prior && !compatible(prior,record)) blocked.add(record.doi);
    if (!prior || record.identicalTo || record.digest) observed.set(record.doi,{...prior,...record});
  }
  const hashes=new Map<string,JournalIdentity[]>();
  for(const record of observed.values()) {
    if(!record.digest || !record.byline || !record.registrant) continue;
    const key=[record.registrant,record.digest,record.byline].join("\u001f");
    const group=hashes.get(key) || [];
    for(const peer of group) if(samePublisher(record,peer)) {
      add(peer.doi,record.doi);add(record.doi,peer.doi);
    }
    group.push(record);hashes.set(key,group);
  }
  const owners=new Map(stored.map(row=>[row.doi,row]));
  return candidates.map(candidate=>{
    const doi=normalizePublicationDoi(candidate.doi);
    if (!doi) return null;
    const exact=owners.get(doi);
    const matches=peers.get(doi);
    const peer=matches?.size===1 ? [...matches][0] : null;
    const ownRecord=observed.get(doi), peerRecord=peer ? observed.get(peer) : undefined;
    if (!peer || peers.get(peer)?.size!==1 || blocked.has(doi) || blocked.has(peer) ||
        !ownRecord || !peerRecord || !(compatible(ownRecord,peerRecord) ||
          (ownRecord.digest && ownRecord.digest===peerRecord.digest && ownRecord.byline && ownRecord.byline===peerRecord.byline && samePublisher(ownRecord,peerRecord)))) {
      return exact ? {canonicalId:exact.canonicalId,doi:exact.primaryDoi} : null;
    }
    const other=owners.get(peer);
    // If both records already carry independent user state, leave each record intact.
    if (exact && other && exact.paperId !== other.paperId) return {canonicalId:exact.canonicalId,doi:exact.primaryDoi};
    const owner=exact || other;
    const primary=[doi,peer].sort()[0];
    return owner ? {canonicalId:owner.canonicalId,doi:owner.primaryDoi} : {canonicalId:"doi:"+primary,doi:primary};
  });
}

export async function storedJournalIdentities(db:D1Database,spaceId:string,candidates:ObservedIdentity[]) {
  const wanted = [...new Set(candidates.flatMap(c=>[normalizePublicationDoi(c.doi), ...(c.version?.registryDois || []).flatMap(r=>[r.doi,r.identicalTo])]).filter(Boolean))];
  if (!wanted.length) return [];
  return (await db.prepare(`SELECT r.doi,r.kind,r.title,r.authors,r.identical_to AS identicalTo,r.paper_id AS paperId,
    p.canonical_id AS canonicalId, p.doi AS primaryDoi FROM paper_registry_dois r
    JOIN monitored_papers p ON p.id=r.paper_id AND p.space_id=r.space_id
    WHERE r.space_id=? AND (r.doi IN (SELECT value FROM json_each(?2)) OR r.identical_to IN (SELECT value FROM json_each(?2)))`)
    .bind(spaceId,JSON.stringify(wanted)).all<StoredJournalIdentity>()).results;
}

export function journalIdentityStatements(db:D1Database,spaceId:string,paperId:string,byCanonical:boolean,records:JournalIdentity[]) {
  return records.flatMap(r=>[db.prepare(`INSERT INTO paper_registry_dois(space_id,paper_id,doi,kind,title,authors,identical_to)
    SELECT space_id,id,?,?,?,?,? FROM monitored_papers WHERE space_id=? AND ${byCanonical?"canonical_id":"id"}=?
    ON CONFLICT(space_id,doi) DO UPDATE SET title=excluded.title,authors=excluded.authors,
    identical_to=CASE WHEN paper_registry_dois.identical_to IS NOT NULL AND excluded.identical_to IS NOT NULL
      AND paper_registry_dois.identical_to<>excluded.identical_to THEN '' ELSE COALESCE(excluded.identical_to,paper_registry_dois.identical_to) END
    WHERE paper_registry_dois.paper_id=excluded.paper_id`).bind(r.doi,r.kind,r.title,r.authors,r.identicalTo,spaceId,paperId),
    ...(r.registrant && r.landingUrl ? [db.prepare(`INSERT INTO paper_registry_locations
      (space_id,doi,title_key,member,url,digest,byline,checked_at) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(space_id,doi) DO UPDATE SET
      digest=CASE WHEN excluded.url=paper_registry_locations.url AND excluded.member=paper_registry_locations.member
        THEN COALESCE(excluded.digest,paper_registry_locations.digest) ELSE excluded.digest END,
      byline=CASE WHEN excluded.url=paper_registry_locations.url AND excluded.member=paper_registry_locations.member
        THEN COALESCE(excluded.byline,paper_registry_locations.byline) ELSE excluded.byline END,
      checked_at=CASE WHEN excluded.url=paper_registry_locations.url THEN COALESCE(excluded.checked_at,paper_registry_locations.checked_at) ELSE excluded.checked_at END,
      url=excluded.url,member=excluded.member,title_key=excluded.title_key`)
      .bind(spaceId,r.doi,r.title.normalize("NFKC").replace(/\s+/gu,"").toLowerCase(),r.registrant,r.landingUrl,r.digest || null,r.byline || null,r.checkedAt || null)] : [])]);
}
