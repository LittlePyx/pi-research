import { needsAbstractRecovery, isPossiblyTruncatedAbstract, isAbstractPlaceholder } from "./abstract-integrity";
import { publisherAbstractUrl, parsePublisherAbstract } from "./publisher-abstract";
import { creatorName, parseDataCiteArxivRecords } from "./discovery/datacite";
import { arxivIdFromUrl, normalizeWorkTitle, parseArxivAtom } from "./discovery/arxiv";
import { arxivPublicationUrl, ensurePublicationVersions } from "./publication-versions";
import { ExternalSourceCooldownError, fetchExternalSource } from "./external-source-throttle";
import { publicationText } from "./publication-text";

export const ABSTRACT_BLOCK_REASON = "Abstract evidence unavailable after bounded enrichment";
export type AbstractIdentity = { doi: string | null; title: string; authors: string; url: string };
type Hit = { abstractText: string; sourceUrl: string; preprintUrl?: string };
type RelatedAbstract = Hit & { doi: string };
export type AbstractAttempt = { source: string; outcome: string; retryAt?: number };
export function parseAbstractAttempts(value: string): AbstractAttempt[] {
  try { const rows = JSON.parse(value); return Array.isArray(rows) ? rows.map(row => typeof row === "string" ? { source: row, outcome: "unknown" } : row).filter(row => row && typeof row.source === "string" && typeof row.outcome === "string") : []; } catch { return []; }
}
export type Recovery = { status: string; source_url: string; retry_at: number; attempted_json: string; result_json?: string; related?: RelatedAbstract | null };
const clean = (text: string) => publicationText(text).slice(0, 12000);
const doiKey = (value: string) => value.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim().toLowerCase();

export function matchesAbstractIdentity(paper: AbstractIdentity, record: { doi?: string | null; title: string; authors: string[]; url?: string }) {
  const expected = arxivPublicationUrl(paper.url) || arxivPublicationUrl(paper.doi);
  if (expected && record.url && arxivPublicationUrl(record.url) !== expected) return false;
  if (paper.doi && record.doi && !arxivPublicationUrl(paper.doi)) return doiKey(paper.doi) === doiKey(record.doi);
  const title = normalizeWorkTitle(paper.title);
  if (!title || title !== normalizeWorkTitle(record.title)) return false;
  const known = new Set(paper.authors.split(/[,;；、]/u).map(normalizeWorkTitle).filter(Boolean));
  const incoming = new Set(record.authors.map(name => normalizeWorkTitle(creatorName({name}))).filter(Boolean));
  const matches = [...incoming].filter(name => known.has(name) &&
    name.split(" ").filter(part => part.length >= 2).length >= 2);
  return matches.length >= (known.size > 1 && incoming.size > 1 ? 2 : 1);
}

export async function lookupAbstract(paper: AbstractIdentity, request: (url: string, source: string) => Promise<Response>, preprintOnly = false): Promise<{ hit: Hit | null; failed: boolean; attempted: string[]; diagnostics: AbstractAttempt[]; retryMs: number; related: RelatedAbstract | null }> {
  let related: RelatedAbstract | null = null;
  const attempted: string[] = []; let failed = false; let retryMs = 0;
  const diagnostics: AbstractAttempt[] = [];
  let current: AbstractAttempt | null = null;
  const attempt = async (source: string, url: string, read: (response: Response) => Promise<Hit | null>) => {
    attempted.push(source);
    const detail: AbstractAttempt = { source, outcome: "not_found" }; diagnostics.push(detail); current = detail;
    try {
      const response = await request(url, source);
      if (response.status === 404) return null;
      if (!response.ok) { detail.outcome = response.status === 429 ? "rate_limited" : "source_error"; failed = true; return null; }
      const hit = await read(response); if (hit) detail.outcome = "found"; return hit;
    } catch (error) {
      failed = true;
      if (error instanceof ExternalSourceCooldownError) {
        detail.outcome = error.lastStatus === 429 ? "rate_limited" : "cooldown";
        detail.retryAt = Date.now() + error.retryAfterSeconds * 1000;
        // Retry other providers independently; their own gates still enforce cooldowns.
        retryMs = Math.min(5 * 60000, Math.max(retryMs, error.retryAfterSeconds * 1000));
      } else detail.outcome = error instanceof Error && /timeout|abort/i.test(error.name) ? "timeout" : "source_error";
      return null;
    }
  };
  let shortHit: Hit | null = null;
  const valid = (abstractText: string, sourceUrl: string, preprintUrl?: string): Hit | null => {
    const candidate = { abstractText: clean(abstractText), sourceUrl, ...(preprintUrl ? {preprintUrl} : {}) };
    if (isAbstractPlaceholder(candidate.abstractText)) { if(current)current.outcome="placeholder"; return null; }
    if (isPossiblyTruncatedAbstract(candidate.abstractText)) { if(current)current.outcome="truncated"; return null; }
    if (current && candidate.abstractText.length > 0 && candidate.abstractText.length < 120) current.outcome = "too_short";
    if (candidate.abstractText.length >= 400) return candidate;
    if (candidate.abstractText.length >= 120 && candidate.abstractText.length > (shortHit?.abstractText.length || 0)) {
      shortHit = candidate;
      if (current) current.outcome = "short_abstract";
    }
    return null;
  };
  let hit: Hit | null = null;
  if (paper.doi && !preprintOnly) {
    const endpoint = `https://api.crossref.org/works/${encodeURIComponent(doiKey(paper.doi))}`;
    hit = await attempt("crossref", endpoint, async response => {
      const { message: row } = await response.json() as { message: { DOI: string; abstract?: string } };
      return row?.DOI && doiKey(row.DOI) === doiKey(paper.doi!) ? valid(row.abstract || "", endpoint) : null;
    });
    if (!hit) {
      const endpoint = `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doiKey(paper.doi))}`;
      hit = await attempt("openalex", endpoint, async response => {
        const row = await response.json() as { doi?: string; abstract_inverted_index?: Record<string, number[]> };
        if (!row.doi || doiKey(row.doi) !== doiKey(paper.doi!)) return null;
        const words: string[] = [];
        for (const [word, positions] of Object.entries(row.abstract_inverted_index || {})) for (const position of positions) if (Number.isInteger(position) && position >= 0 && position < 10000) words[position] = word;
        return valid(words.join(" "), endpoint);
      });
    }
  }
  const publisherUrl = !preprintOnly ? publisherAbstractUrl(paper.doi) : null;
  if (!hit && publisherUrl) {
    hit = await attempt("springer", publisherUrl, async response => {
      if (Number(response.headers.get("content-length")||0)>2000000) return null;
      const html=await response.text();
      return html.length<=2000000 ? valid(parsePublisherAbstract(html,paper.doi!),publisherUrl) : null;
    });
  }
  if (!hit && !preprintOnly) {
    const endpoint = new URL("https://api.crossref.org/works");
    endpoint.searchParams.set("query.title", paper.title); endpoint.searchParams.set("rows", "3");
    await attempt("crossref", endpoint.href, async response => {
      const payload = await response.json() as { message?: { items?: Array<{ DOI: string; title?: string[]; author?: Array<{ given?: string; family?: string }>; abstract?: string }> } };
      const matches = (payload.message?.items || []).filter(row => row.DOI && doiKey(row.DOI) !== doiKey(paper.doi || "") && normalizeWorkTitle(row.title?.[0] || "") === normalizeWorkTitle(paper.title) && (row.author?.length || 0) >= 2 && row.author!.every(author => {
        const full = normalizeWorkTitle(`${author.given || ""} ${author.family || ""}`); return full.length >= 5 && normalizeWorkTitle(paper.authors).includes(full);
      })).filter(row => {
        const text = clean(row.abstract || "");
        return text.length >= 400 && !isAbstractPlaceholder(text) && !isPossiblyTruncatedAbstract(text);
      });
      if (matches.length === 1) related = { abstractText: clean(matches[0].abstract!), sourceUrl: `https://api.crossref.org/works/${encodeURIComponent(matches[0].DOI)}`, doi: matches[0].DOI };
      return null;
    });
  }
  // One matched deposit with an incomplete formula can identify the preprint,
  // but its fragment must never be treated as the paper's evidence.
  let matchedPreprint = "";
  if (!hit) {
    const endpoint = new URL("https://api.datacite.org/dois");
    endpoint.searchParams.set("query", `prefix:10.48550 AND titles.title:"${normalizeWorkTitle(paper.title)}"`);
    endpoint.searchParams.set("page[size]", "3");
    hit = await attempt("datacite", endpoint.href, async response => {
      const records = parseDataCiteArxivRecords(await response.json(), false, {includeNotices:true});
      const rows = records.filter(row => matchesAbstractIdentity(paper, { ...row, doi: row.publishedDoi }));
      if (rows.length !== 1) {
        if (current && records.length) current.outcome = rows.length ? "ambiguous" : "identity_mismatch";
        return null;
      }
      if (rows[0].preprintNotice) {
        if (current) current.outcome = "publication_notice";
        return null;
      }
      if (isPossiblyTruncatedAbstract(rows[0].abstract))
        matchedPreprint = arxivPublicationUrl(rows[0].dataCiteDoi) || "";
      return valid(rows[0].abstract, "https://api.datacite.org/dois/" + encodeURIComponent(rows[0].dataCiteDoi),
        arxivPublicationUrl(rows[0].dataCiteDoi) || undefined);
    });
  }
  if (!hit && !diagnostics.some(entry => entry.outcome === "ambiguous" || entry.outcome === "publication_notice")) {
    const expected = arxivPublicationUrl(paper.url) || arxivPublicationUrl(paper.doi) || matchedPreprint;
    const arxivId = arxivIdFromUrl(expected);
    const endpoint = new URL("https://export.arxiv.org/api/query");
    if (arxivId) endpoint.searchParams.set("id_list", arxivId);
    else endpoint.searchParams.set("search_query", `ti:"${normalizeWorkTitle(paper.title)}"`);
    endpoint.searchParams.set("max_results", "3");
    hit = await attempt("arxiv", endpoint.href, async response => {
      const records = parseArxivAtom(await response.text());
      const rows = records.filter(row => (!expected || arxivPublicationUrl(row.url) === expected) &&
        matchesAbstractIdentity(paper, row));
      if (rows.length !== 1) {
        if (current && records.length) current.outcome = rows.length ? "ambiguous" : "identity_mismatch";
        return null;
      }
      const url = arxivPublicationUrl(rows[0].url);
      return url ? valid(rows[0].abstract, url, url) : null;
    });
  }
  return { hit: hit || shortHit, failed, attempted, diagnostics, retryMs, related };
}

export async function readAbstractRecovery(db: D1Database, spaceId: string, paperId: string) {
  const record = await db.prepare("SELECT status, source_url, retry_at, attempted_json, result_json FROM paper_abstract_recovery WHERE space_id = ? AND paper_id = ?").bind(spaceId, paperId).first<Recovery>();
  if (!record) return null;
  return { ...record, related: record.result_json ? JSON.parse(record.result_json) as RelatedAbstract : null };
}

// A per-paper lease complements the existing shared provider cooldowns.
export async function recoverPaperAbstract(db: D1Database, spaceId: string, paperId: string, preprintOnly = false, budgetMs = 24000, previousAttempts: AbstractAttempt[] = []) {
  const paper = await db.prepare(`SELECT p.doi,p.title,p.authors,p.url,i.abstract_text FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id AND i.space_id=p.space_id WHERE p.id=? AND p.space_id=?`).bind(paperId, spaceId).first<AbstractIdentity & { abstract_text: string }>();
  if (!paper || !needsAbstractRecovery(paper.abstract_text)) return readAbstractRecovery(db, spaceId, paperId);
  const existing = await readAbstractRecovery(db, spaceId, paperId);
  if (existing?.status === "found" && paper.abstract_text.trim().length >= 120 && !isPossiblyTruncatedAbstract(paper.abstract_text) && !isAbstractPlaceholder(paper.abstract_text)) return existing;
  const token = crypto.randomUUID(); const now = Date.now();
  await db.prepare("INSERT OR IGNORE INTO paper_abstract_recovery (paper_id,space_id) VALUES (?,?)").bind(paperId, spaceId).run();
  const lock = await db.prepare(`UPDATE paper_abstract_recovery SET status='searching',lock_token=?,lease_until=?,updated_at=CURRENT_TIMESTAMP WHERE paper_id=? AND space_id=? AND lease_until<=? AND retry_at<=?`).bind(token, now + 90000, paperId, spaceId, now, now).run();
  if (!lock.meta.changes) return readAbstractRecovery(db, spaceId, paperId);
  const deadline = AbortSignal.timeout(budgetMs);
  const result = await lookupAbstract(paper, (url, sourceKey) => {
    deadline.throwIfAborted();
    return fetchExternalSource(url, {
      headers: { Accept: sourceKey === "springer" ? "text/html" : sourceKey === "arxiv" ? "application/atom+xml" : "application/json" },
      signal: AbortSignal.any([deadline, AbortSignal.timeout(7000)]),
    }, { database: db, sourceKey, maxRetries: 1, maxInlineWaitMs: 600, ...(sourceKey === "arxiv" ? {successSpacingMs: 3100} : {}) });
  }, preprintOnly);
  let observedPreprint = "";
  if (result.hit?.preprintUrl) {
    await ensurePublicationVersions(db);
    const linked = await db.prepare("SELECT preprint_url FROM paper_publication_versions WHERE paper_id=? AND space_id=?")
      .bind(paperId, spaceId).first<{preprint_url:string|null}>();
    if (linked?.preprint_url && arxivPublicationUrl(linked.preprint_url) !== result.hit.preprintUrl) {
      result.hit = null;
      result.diagnostics.push({source:"arxiv",outcome:"identity_mismatch"});
    } else {
      observedPreprint = linked?.preprint_url || "";
    }
  }
  result.failed ||= previousAttempts.some(a=>["rate_limited","timeout","source_error","cooldown"].includes(a.outcome));
  const improved = result.hit && (result.hit.abstractText.length > paper.abstract_text.trim().length ||
    isAbstractPlaceholder(paper.abstract_text) || isPossiblyTruncatedAbstract(paper.abstract_text));
  const retryAt = improved && !needsAbstractRecovery(result.hit!.abstractText) ? 0 : Date.now() + Math.max(result.retryMs, result.related ? 24 * 3600000 : result.failed ? (preprintOnly?30:5) * 60000 : 6 * 3600000);
  const status = improved ? "found" : result.related ? "related_version" : result.failed ? "source_error" : "not_found";
  const statements = [];
  // Discovery can attach a version or correct an identity while an external
  // request is in flight. Recheck those fields inside the same D1 batch.
  const versionGuard = result.hit?.preprintUrl
    ? " AND NOT EXISTS(SELECT 1 FROM paper_publication_versions WHERE paper_id=? AND (space_id<>? OR COALESCE(preprint_url,'') NOT IN ('',?,?)))"
    : "";
  const versionArgs = result.hit?.preprintUrl ? [paperId,spaceId,observedPreprint,result.hit.preprintUrl] : [];
  const identityGuard = " AND EXISTS(SELECT 1 FROM monitored_papers WHERE id=? AND space_id=? AND doi IS ? AND title IS ? AND authors IS ? AND url IS ?)" + versionGuard;
  const identityArgs = [paperId,spaceId,paper.doi,paper.title,paper.authors,paper.url,...versionArgs];
  if (improved && result.hit) statements.push(db.prepare(`UPDATE paper_insights SET abstract_text=?,
    analysis_model=CASE WHEN analysis_source='deepseek_rejected' AND ever_recommended=0 AND instr(screening_reason, '${ABSTRACT_BLOCK_REASON}')>0 THEN '' ELSE analysis_model END,
    analysis_source=CASE WHEN analysis_source='deepseek_rejected' AND ever_recommended=0 AND instr(screening_reason, '${ABSTRACT_BLOCK_REASON}')>0 THEN CASE WHEN analysis_model='evidence-preflight' THEN 'metadata' ELSE 'deepseek_screened' END ELSE analysis_source END,
    screening_reason=CASE WHEN analysis_source='deepseek_rejected' AND ever_recommended=0 AND instr(screening_reason, '${ABSTRACT_BLOCK_REASON}')>0 THEN '' ELSE screening_reason END,
    updated_at=CURRENT_TIMESTAMP WHERE paper_id=? AND space_id=? AND abstract_text=?
    AND EXISTS(SELECT 1 FROM paper_abstract_recovery WHERE paper_id=? AND space_id=? AND lock_token=?)` + identityGuard)
    .bind(result.hit.abstractText, paperId, spaceId, paper.abstract_text, paperId, spaceId, token,...identityArgs));
  // Only bind a successful recovery's provenance to the exact text committed above.
  const evidenceCurrent="EXISTS(SELECT 1 FROM paper_insights WHERE paper_id=? AND space_id=? AND abstract_text=?)"+identityGuard;
  const provenanceCurrent=improved?evidenceCurrent:"1";
  const currentArgs=improved?[paperId,spaceId,result.hit!.abstractText,...identityArgs]:[];
  if (improved && result.hit?.preprintUrl) {
    statements.push(db.prepare("INSERT INTO paper_publication_versions (paper_id,space_id,preprint_url) " +
      "SELECT ?,?,? WHERE " + evidenceCurrent +
      " AND EXISTS(SELECT 1 FROM paper_abstract_recovery WHERE paper_id=? AND space_id=? AND lock_token=?) " +
      "ON CONFLICT(paper_id) DO UPDATE SET preprint_url=excluded.preprint_url " +
      "WHERE paper_publication_versions.space_id=excluded.space_id AND COALESCE(paper_publication_versions.preprint_url,'')=''")
      .bind(paperId,spaceId,result.hit.preprintUrl,...currentArgs,paperId,spaceId,token));
  }
  statements.push(db.prepare(`UPDATE paper_abstract_recovery SET status=CASE WHEN ${provenanceCurrent} THEN ? ELSE 'superseded' END,
    source_url=CASE WHEN ${provenanceCurrent} THEN ? ELSE '' END,retry_at=?,attempted_json=?,result_json=?,lock_token=NULL,lease_until=0,updated_at=CURRENT_TIMESTAMP WHERE paper_id=? AND space_id=? AND lock_token=?`)
    .bind(...currentArgs,status,...currentArgs,improved?result.hit!.sourceUrl:"", retryAt, JSON.stringify([...previousAttempts,...result.diagnostics, ...(isPossiblyTruncatedAbstract(paper.abstract_text) ? [{source: "saved_abstract", outcome: "legacy_truncated"}] : [])]), result.related ? JSON.stringify(result.related) : "", paperId, spaceId, token));
  await db.batch(statements);
  return readAbstractRecovery(db, spaceId, paperId);
}
