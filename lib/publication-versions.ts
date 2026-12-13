import {journalIdentityStatements, registryIdentitiesDdl, type JournalIdentity} from "./registry-identities.ts";
import {normalizePublicationDoi,preprintDoi} from "./registry-doi.ts";
export {normalizePublicationDoi,preprintDoi} from "./registry-doi.ts";
export type PublicationVersion = {
  registryDois?: JournalIdentity[];
  // Transient hint. Only a confirmed pair contributes a persistent link.
  crossrefPeer?: string;
  journalDoi?: string | null;
  journalVenue?: string | null;
  journalUrl?: string | null;
  journalPublishedOnline?: string | null;
  journalPublishedAt?: string | null;
  preprintUrl?: string | null;
  preprintPublishedAt?: string | null;
};

type RecordMetadata = {
  doi: string | null;
  venue: string;
  url: string;
  publishedAt: string | null;
  source?: string;
  version?: PublicationVersion;
};

export const publicationVersionsDdl = [
  `CREATE TABLE IF NOT EXISTS paper_publication_versions (
    paper_id TEXT PRIMARY KEY NOT NULL REFERENCES monitored_papers(id) ON DELETE CASCADE,
    space_id TEXT NOT NULL REFERENCES research_spaces(id) ON DELETE CASCADE,
    journal_doi TEXT, journal_venue TEXT, journal_url TEXT, journal_published_online TEXT, journal_published_at TEXT,
    preprint_url TEXT, preprint_published_at TEXT)`,
  "CREATE INDEX IF NOT EXISTS idx_publication_versions_doi ON paper_publication_versions (space_id,journal_doi)",
  "CREATE INDEX IF NOT EXISTS idx_publication_versions_preprint ON paper_publication_versions (space_id,preprint_url)",
  ...registryIdentitiesDdl,
];

const initialized = new WeakMap<D1Database, Promise<void>>();
export function ensurePublicationVersions(db: D1Database) {
  const existing = initialized.get(db);
  if (existing) return existing;
  const work = db.batch(publicationVersionsDdl.map(ddl => db.prepare(ddl))).then(() => {});
  initialized.set(db, work);
  void work.catch(() => initialized.delete(db));
  return work;
}

export function arxivPublicationUrl(value?: string | null) {
  if (!value) return null;
  const doi = normalizePublicationDoi(value);
  let id = doi?.match(/^10\.48550\/arxiv\.(.+)$/i)?.[1];
  if (!id) {
    try {
      const u = new URL(value);
      if (!/^(?:www\.|export\.)?arxiv\.org$/i.test(u.hostname) || !/^https?:$/.test(u.protocol)) return null;
      id = u.pathname.match(/^\/(?:abs|pdf|html)\/(.+?)\/?$/)?.[1];
    } catch { return null; }
  }
  const clean = id?.replace(/\.pdf$/i, "").replace(/v\d+$/i, "").toLowerCase();
  return clean && /^(?:\d{4}\.\d{4,5}|[a-z][a-z.-]*\/\d{7})$/.test(clean) ? "https://arxiv.org/abs/" + clean : null;
}

export function candidateVersion(paper: RecordMetadata): PublicationVersion {
  if (paper.version) return paper.version;
  const doi = normalizePublicationDoi(paper.doi);
  const arxiv = arxivPublicationUrl(paper.url) || arxivPublicationUrl(doi);
  const repository = Boolean(arxiv || preprintDoi(doi) || /^(?:arxiv|datacite)$/i.test(paper.source || "") ||
    /^(?:arxiv|biorxiv|medrxiv|ssrn|research square)(?:\b|$)/i.test(paper.venue));
  const journalDoi = doi && !preprintDoi(doi) && (!repository || !!arxiv) ? doi : null;
  // These providers expose a repository submission and its related journal DOI;
  // its submitted date and archive category describe the preprint.
  return {
    journalDoi, journalUrl: journalDoi ? "https://doi.org/" + journalDoi : null,
    journalVenue: journalDoi && !repository ? paper.venue || null : null,
    journalPublishedAt: journalDoi && !repository ? paper.publishedAt : null,
    preprintUrl: arxiv || (repository ? paper.url || (doi ? "https://doi.org/" + doi : null) : null),
    preprintPublishedAt: repository ? paper.publishedAt : null,
  };
}

export function mergePublicationVersions(a: PublicationVersion, b: PublicationVersion): PublicationVersion {
  // Only merge observations already assigned an unambiguous work identity.
  const earlier = (x?: string | null,y?: string | null) => x && y ? (x < y ? x : y) : x || y || null;
  const journal = b.journalPublishedOnline && !a.journalPublishedOnline ? b : a;
  return {
    registryDois:[...new Map([...(a.registryDois || []),...(b.registryDois || [])].map(record=>[record.doi,record])).values()],
    journalDoi:a.journalDoi || b.journalDoi, journalVenue:journal.journalVenue || a.journalVenue || b.journalVenue,
    journalUrl:a.journalUrl || b.journalUrl, journalPublishedOnline:earlier(a.journalPublishedOnline,b.journalPublishedOnline),
    journalPublishedAt:earlier(a.journalPublishedAt,b.journalPublishedAt),
    preprintUrl:a.preprintUrl || b.preprintUrl, preprintPublishedAt:earlier(a.preprintPublishedAt,b.preprintPublishedAt),
  };
}

export function preferredPublicationFields<T extends RecordMetadata>(paper: T, version: PublicationVersion): T {
  return {...paper, version, doi:version.journalDoi || paper.doi, venue:version.journalVenue || paper.venue,
    url:version.journalUrl || version.preprintUrl || paper.url,
    publishedAt:version.journalPublishedOnline || version.journalPublishedAt || version.preprintPublishedAt || paper.publishedAt};
}

export function publicationVersionStatements(db: D1Database, spaceId: string, paperId: string, v: PublicationVersion, byCanonical = false) {
  const field = byCanonical ? "canonical_id" : "id";
  const table = "paper_publication_versions";
  const earliest = (field: string) => `COALESCE(MIN(${table}.${field},excluded.${field}),${table}.${field},excluded.${field})`;
  const statements = [
    db.prepare(`INSERT INTO ${table} (paper_id,space_id,journal_doi,journal_venue,journal_url,journal_published_online,journal_published_at,preprint_url,preprint_published_at)
      SELECT id,space_id,?,?,?,?,?,?,? FROM monitored_papers WHERE space_id=? AND ${field}=?
      ON CONFLICT(paper_id) DO UPDATE SET
        journal_doi=COALESCE(${table}.journal_doi,excluded.journal_doi),
        journal_venue=CASE WHEN excluded.journal_published_online IS NOT NULL AND ${table}.journal_published_online IS NULL
          THEN COALESCE(excluded.journal_venue,${table}.journal_venue) ELSE COALESCE(${table}.journal_venue,excluded.journal_venue) END,
        journal_url=COALESCE(${table}.journal_url,excluded.journal_url),
        journal_published_online=${earliest("journal_published_online")}, journal_published_at=${earliest("journal_published_at")},
        preprint_url=COALESCE(${table}.preprint_url,excluded.preprint_url), preprint_published_at=${earliest("preprint_published_at")}
      WHERE ${table}.space_id=excluded.space_id AND
        (${table}.journal_doi IS NULL OR excluded.journal_doi IS NULL OR ${table}.journal_doi=excluded.journal_doi)`)
      .bind(v.journalDoi || null,v.journalVenue || null,v.journalUrl || null,v.journalPublishedOnline || null,
        v.journalPublishedAt || null,v.preprintUrl || null,v.preprintPublishedAt || null,spaceId,paperId),
    db.prepare(`UPDATE monitored_papers AS p SET
      (doi,venue,url,published_at)=(SELECT COALESCE(v.journal_doi,p.doi),COALESCE(v.journal_venue,p.venue),
      COALESCE(v.journal_url,v.preprint_url,p.url),COALESCE(v.journal_published_online,v.journal_published_at,v.preprint_published_at,p.published_at)
      FROM ${table} v WHERE v.paper_id=p.id AND v.space_id=p.space_id)
      WHERE p.space_id=? AND p.${field}=? AND EXISTS (SELECT 1 FROM ${table} v WHERE v.paper_id=p.id AND v.space_id=p.space_id)`).bind(spaceId,paperId),
  ];
  return [...(v.journalDoi || v.preprintUrl ? statements : statements.slice(1)),
    ...journalIdentityStatements(db,spaceId,paperId,byCanonical,v.registryDois || [])];
}
