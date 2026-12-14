import { planAbstractUpdates } from "./abstract-origin.ts";
import { compatibleManuscriptMetadata } from "./discovery/preprint-abstract.ts";
import { registeredJournal } from "./discovery/registered-editions.ts";
import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "./abstract-integrity.ts";
import {verifyPublisherGroups} from "./publisher-identity.ts";
import { reviewableAbstract } from "./discovery/abstract-audit.ts";
import { journalIdentityMatches, storedJournalIdentities, type StoredJournalIdentity } from "./registry-identities.ts";
import { arxivPublicationUrl, candidateVersion, ensurePublicationVersions, mergePublicationVersions, preferredPublicationFields, preprintDoi, publicationVersionStatements, type PublicationVersion } from "./publication-versions.ts";
import { bylineSignature, compatibleBylines } from "./discovery/work-byline.ts";
export type MonitorCandidateHorizon = "days" | "months" | "years";
export type MonitorCandidateChannel = "topic" | "journal" | "author" | "semantic" | "preprint" | "citation";

export type MonitorCandidateProvenance = {
  sourceKey: string;
  channel: MonitorCandidateChannel;
  queryKey: string;
  queryText?: string;
  routeId?: string;
  appearances?: number;
};

export type MonitorCandidateInput = {
  version?: PublicationVersion;
  canonicalId: string;
  doi: string | null;
  title: string;
  authors: string;
  venue: string;
  url: string;
  publishedAt: string | null;
  abstractText: string;
  abstractPreprintUrl?: string;
  horizon: MonitorCandidateHorizon;
  citationCount: number;
  relevanceScore: number;
  qualityScore: number;
  priorityVenue: boolean;
  source: string;
  provenance: MonitorCandidateProvenance[];
};

export type MonitorCandidateQueueResult = {
  candidateCount: number;
  newCandidateCount: number;
  newCanonicalIds: string[];
  queuedForReviewCount: number;
  reviewingCount: number;
  recommendedCount: number;
  alreadyReviewedCount: number;
  canonicalIds: string[];
};

type QueueOptions = {
  /** Resolve provider IDs to the canonical rows actually used by this scan. */
  persistedIds?: Map<string,string>;
  /** Route/network discovery records its query scope here so later review keeps track provenance. */
  recordDiscoveryCoverage?: boolean;
};

type PersistedPaperRow = {
  id: string;
  canonical_id: string;
};

type ExistingIdentityRow = PersistedPaperRow & {
  doi: string | null;
  title: string;
  authors: string;
  published_at: string | null;
  url: string; venue: string; source: string;
  journal_doi: string | null; preprint_url: string | null; journal_venue: string | null; journal_url: string | null;
  journal_published_at: string | null; journal_published_online: string | null; preprint_published_at: string | null;
};

type InsightStageRow = {
  canonical_id: string;
  analysis_source: string;
  analysis_model: string;
  llm_recommended: number;
};

const MAX_BATCH_SIZE = 70;
const TITLE_IDENTITY_LOOKUP_BATCH_SIZE = 16;
const TITLE_IDENTITY_LOOKUP_TOKEN_LIMIT = 160;
const TITLE_IDENTITY_LOOKUP_TOKENS_PER_TITLE = 2;

/**
 * Current route-pipeline workload plus the durable history of recommendations
 * that originated from a route. Explicitly dismissed papers leave the live
 * queue immediately, while recommendation audit history remains intact.
 */
export const RESEARCH_ROUTE_REVIEW_QUEUE_COUNTS_SQL = `WITH queue_counts AS (
  SELECT coverage.route_id AS track_id,
   COUNT(DISTINCT CASE WHEN (i.analysis_source = 'metadata' OR i.analysis_model = '')
    AND i.analysis_source NOT IN ('deepseek_screened', 'deepseek_verification_pending') THEN cs.paper_id END) AS queued_count,
   COUNT(DISTINCT CASE WHEN i.analysis_source IN ('deepseek_screened', 'deepseek_verification_pending') THEN cs.paper_id END) AS reviewing_count,
   MAX(cs.last_seen_at) AS last_queued_at
  FROM monitor_candidate_sources cs
  JOIN monitored_papers p ON p.id = cs.paper_id AND p.space_id = cs.space_id
  JOIN paper_insights i ON i.paper_id = p.id AND i.space_id = p.space_id
  JOIN monitor_discovery_coverage coverage ON coverage.space_id = cs.space_id AND coverage.horizon = p.horizon
   AND coverage.source_key = cs.source_key AND coverage.query_key = cs.query_key
  WHERE cs.space_id = ? AND COALESCE(coverage.route_id, '') <> ''
   AND NOT EXISTS (
    SELECT 1 FROM research_track_papers inactive_route_paper
    WHERE inactive_route_paper.space_id = cs.space_id
     AND inactive_route_paper.track_id = coverage.route_id
     AND inactive_route_paper.canonical_id = p.canonical_id
     AND inactive_route_paper.curation_status = 'deactivated'
   )
   AND NOT EXISTS (
    SELECT 1 FROM paper_feedback dismissed
    WHERE dismissed.space_id = cs.space_id AND dismissed.paper_id = cs.paper_id
     AND dismissed.feedback = 'not_relevant'
   )
  GROUP BY coverage.route_id
 ), latest_recommended AS (
  SELECT * FROM (
   SELECT audit.*,
    ROW_NUMBER() OVER (PARTITION BY audit.space_id, audit.paper_id ORDER BY audit.reviewed_at DESC, audit.rowid DESC) AS audit_rank
   FROM recommendation_audit_events audit
   WHERE audit.space_id = ?
  ) WHERE audit_rank = 1 AND recommended = 1
 ), recommended_counts AS (
  SELECT json_extract(origin.value, '$.routeId') AS track_id,
   COUNT(DISTINCT audit.paper_id) AS recommended_count
  FROM latest_recommended audit
  JOIN json_each(audit.provenance_json) origin
  WHERE json_extract(origin.value, '$.routeId') IS NOT NULL
   AND json_extract(origin.value, '$.originKind') IN
    ('route_foundation', 'route_milestone', 'route_frontier', 'route_gap', 'route_synthesis', 'route_network', 'route_version_shadow', 'route_learning', 'route_classic', 'route_search')
  GROUP BY json_extract(origin.value, '$.routeId')
 ), track_ids AS (
  SELECT track_id FROM queue_counts UNION SELECT track_id FROM recommended_counts
 )
 SELECT track_ids.track_id,
  COALESCE(queue_counts.queued_count, 0) AS queued_count,
  COALESCE(queue_counts.reviewing_count, 0) AS reviewing_count,
  COALESCE(recommended_counts.recommended_count, 0) AS recommended_count,
  queue_counts.last_queued_at
 FROM track_ids
 LEFT JOIN queue_counts ON queue_counts.track_id = track_ids.track_id
 LEFT JOIN recommended_counts ON recommended_counts.track_id = track_ids.track_id`;

/**
 * Workspace-wide route funnel counts. Every paper is counted once even when
 * the same discovery supports several routes; per-route attribution remains
 * available through RESEARCH_ROUTE_REVIEW_QUEUE_COUNTS_SQL.
 */
export const RESEARCH_ROUTE_PORTFOLIO_COUNTS_SQL = `WITH route_candidates AS (
  SELECT DISTINCT cs.space_id, cs.paper_id, i.analysis_source, i.analysis_model
  FROM monitor_candidate_sources cs
  JOIN monitored_papers p ON p.id = cs.paper_id AND p.space_id = cs.space_id
  JOIN paper_insights i ON i.paper_id = p.id AND i.space_id = p.space_id
  JOIN monitor_discovery_coverage coverage ON coverage.space_id = cs.space_id AND coverage.horizon = p.horizon
   AND coverage.source_key = cs.source_key AND coverage.query_key = cs.query_key
  WHERE cs.space_id = ? AND COALESCE(coverage.route_id, '') <> ''
   AND NOT EXISTS (
    SELECT 1 FROM research_track_papers inactive_route_paper
    WHERE inactive_route_paper.space_id = cs.space_id
     AND inactive_route_paper.track_id = coverage.route_id
     AND inactive_route_paper.canonical_id = p.canonical_id
     AND inactive_route_paper.curation_status = 'deactivated'
   )
   AND NOT EXISTS (
    SELECT 1 FROM paper_feedback dismissed
    WHERE dismissed.space_id = cs.space_id AND dismissed.paper_id = cs.paper_id
     AND dismissed.feedback = 'not_relevant'
   )
 ), latest_audits AS (
  SELECT * FROM (
   SELECT audit.*,
    ROW_NUMBER() OVER (PARTITION BY audit.space_id, audit.paper_id ORDER BY audit.reviewed_at DESC, audit.rowid DESC) AS audit_rank
   FROM recommendation_audit_events audit WHERE audit.space_id = ?
  ) WHERE audit_rank = 1
 ), route_recommended AS (
  SELECT DISTINCT audit.space_id, audit.paper_id
  FROM latest_audits audit JOIN json_each(audit.provenance_json) origin
  WHERE audit.recommended = 1 AND COALESCE(json_extract(origin.value, '$.routeId'), '') <> ''
   AND json_extract(origin.value, '$.originKind') IN
    ('route_foundation', 'route_milestone', 'route_frontier', 'route_gap', 'route_synthesis', 'route_network', 'route_version_shadow', 'route_learning', 'route_classic', 'route_search')
 )
 SELECT
  (SELECT COUNT(*) FROM route_candidates) AS discovered_count,
  (SELECT COUNT(*) FROM route_candidates
   WHERE (analysis_source = 'metadata' OR analysis_model = '')
    AND analysis_source NOT IN ('deepseek_screened', 'deepseek_verification_pending')) AS queued_count,
  (SELECT COUNT(*) FROM route_candidates
   WHERE analysis_source IN ('deepseek_screened', 'deepseek_verification_pending')) AS reviewing_count,
  (SELECT COUNT(*) FROM route_candidates candidate WHERE EXISTS (
   SELECT 1 FROM recommendation_audit_events review
   WHERE review.space_id = candidate.space_id AND review.paper_id = candidate.paper_id AND review.is_paper = 1
  )) AS deep_reviewed_count,
  (SELECT COUNT(*) FROM route_recommended) AS recommended_count,
  (SELECT COUNT(*) FROM route_recommended recommendation WHERE EXISTS (
   SELECT 1 FROM paper_feedback feedback
   WHERE feedback.space_id = recommendation.space_id AND feedback.paper_id = recommendation.paper_id
    AND (feedback.feedback = 'relevant' OR feedback.saved = 1)
  )) AS accepted_count,
  (SELECT COUNT(DISTINCT proposal.paper_id) FROM research_map_evidence_proposals proposal
   WHERE proposal.space_id = ? AND proposal.status = 'confirmed') AS confirmed_evidence_count,
  (SELECT COUNT(DISTINCT proposal.paper_id) FROM research_map_evidence_proposals proposal
   WHERE proposal.space_id = ? AND proposal.status = 'pending') AS pending_evidence_count`;

/**
 * User-facing route health is derived from the durable discovery ledger and
 * formal recommendation history. It intentionally excludes token, failure,
 * and model-audit details: researchers need to know whether a route is
 * producing useful reading, not how the internal machinery is graded.
 */
export const RESEARCH_ROUTE_DISCOVERY_EFFECT_SQL = `WITH route_coverage AS (
  SELECT * FROM monitor_discovery_coverage
  WHERE space_id = ? AND COALESCE(route_id, '') <> ''
 ), coverage_effects AS (
  SELECT route_id AS track_id,
   SUM(attempt_count) AS attempt_count,
   SUM(CASE WHEN source_key = 'research-route:frontier'
     OR (source_key LIKE 'crossref:route:%' AND source_key NOT LIKE 'crossref:route-gap:%' AND horizon IN ('days', 'months'))
     THEN attempt_count ELSE 0 END) AS frontier_attempts,
   SUM(CASE WHEN source_key = 'research-route:foundation'
     OR (source_key LIKE 'crossref:route:%' AND source_key NOT LIKE 'crossref:route-gap:%' AND horizon = 'years')
     THEN attempt_count ELSE 0 END) AS foundation_attempts,
   SUM(CASE WHEN source_key = 'research-route:gap' OR source_key LIKE 'crossref:route-gap:%'
     THEN attempt_count ELSE 0 END) AS gap_attempts,
   SUM(CASE WHEN source_key = 'research-route:network'
     OR (channel = 'citation' AND source_key LIKE 'semantic_scholar:%')
     THEN attempt_count ELSE 0 END) AS network_attempts,
   MAX(last_scanned_at) AS last_scanned_at
  FROM route_coverage GROUP BY route_id
 ), route_candidates AS (
  SELECT DISTINCT coverage.space_id, coverage.route_id AS track_id, candidate.paper_id
  FROM route_coverage coverage
  JOIN monitor_candidate_sources candidate ON candidate.space_id = coverage.space_id
   AND candidate.source_key = coverage.source_key AND candidate.query_key = coverage.query_key
  JOIN monitored_papers paper ON paper.id = candidate.paper_id AND paper.space_id = candidate.space_id
   AND paper.horizon = coverage.horizon
 ), latest_audits AS (
  SELECT * FROM (
   SELECT audit.*,
    ROW_NUMBER() OVER (PARTITION BY audit.space_id, audit.paper_id ORDER BY audit.reviewed_at DESC, audit.rowid DESC) AS audit_rank
   FROM recommendation_audit_events audit WHERE audit.space_id = ?
  ) WHERE audit_rank = 1
 ), route_reviews AS (
  SELECT candidate.track_id,
   COUNT(DISTINCT candidate.paper_id) AS discovered_count,
   COUNT(DISTINCT CASE WHEN EXISTS (
    SELECT 1 FROM recommendation_audit_events review
    WHERE review.space_id = candidate.space_id
     AND review.paper_id = candidate.paper_id AND review.is_paper = 1
   ) THEN candidate.paper_id END) AS deep_reviewed_count
  FROM route_candidates candidate GROUP BY candidate.track_id
 ), recommended_routes AS (
  SELECT DISTINCT audit.space_id, audit.paper_id, json_extract(origin.value, '$.routeId') AS track_id
  FROM latest_audits audit JOIN json_each(audit.provenance_json) origin
  WHERE audit.recommended = 1 AND COALESCE(json_extract(origin.value, '$.routeId'), '') <> ''
   AND json_extract(origin.value, '$.originKind') IN
    ('route_foundation', 'route_milestone', 'route_frontier', 'route_gap', 'route_synthesis', 'route_network', 'route_version_shadow', 'route_learning', 'route_classic', 'route_search')
 ), route_outcomes AS (
  SELECT recommendation.track_id,
   COUNT(DISTINCT recommendation.paper_id) AS recommended_count,
   COUNT(DISTINCT CASE WHEN feedback.feedback = 'relevant' OR feedback.saved = 1 THEN recommendation.paper_id END) AS accepted_count
  FROM recommended_routes recommendation
  LEFT JOIN paper_feedback feedback ON feedback.paper_id = recommendation.paper_id
   AND feedback.space_id = recommendation.space_id
  GROUP BY recommendation.track_id
 ), track_ids AS (
  SELECT track_id FROM coverage_effects UNION SELECT track_id FROM route_reviews UNION SELECT track_id FROM route_outcomes
 )
 SELECT track_ids.track_id,
  COALESCE(coverage.attempt_count, 0) AS attempt_count,
  COALESCE(coverage.frontier_attempts, 0) AS frontier_attempts,
  COALESCE(coverage.foundation_attempts, 0) AS foundation_attempts,
  COALESCE(coverage.gap_attempts, 0) AS gap_attempts,
  COALESCE(coverage.network_attempts, 0) AS network_attempts,
  COALESCE(reviews.discovered_count, 0) AS discovered_count,
  COALESCE(reviews.deep_reviewed_count, 0) AS deep_reviewed_count,
  COALESCE(outcomes.recommended_count, 0) AS recommended_count,
  COALESCE(outcomes.accepted_count, 0) AS accepted_count,
  coverage.last_scanned_at
 FROM track_ids
 LEFT JOIN coverage_effects coverage ON coverage.track_id = track_ids.track_id
 LEFT JOIN route_reviews reviews ON reviews.track_id = track_ids.track_id
 LEFT JOIN route_outcomes outcomes ON outcomes.track_id = track_ids.track_id`;

function boundedScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function normalizedDoi(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase() || "";
}

function normalizedTitleKey(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function boundedTitleLookupTokens(value: string) {
  // Provider metadata can contain an unbroken, oversized title token. D1
  // rejects oversized LIKE patterns, so identity prefetch uses bounded literal
  // substrings and leaves the exact title/author/year decision to JavaScript.
  return Array.from(new Set(value.split(/\s+/).filter(Boolean)))
    .sort((left, right) => right.length - left.length)
    .slice(0, TITLE_IDENTITY_LOOKUP_TOKENS_PER_TITLE)
    .map((token) => token.slice(0, TITLE_IDENTITY_LOOKUP_TOKEN_LIMIT));
}

function publicationYear(value: string | null | undefined) {
  return value?.match(/\b(19|20)\d{2}\b/)?.[0] || "";
}

export function compatibleResearchWorkMetadata(
  left: Pick<MonitorCandidateInput, "title" | "authors" | "publishedAt">,
  right: Pick<MonitorCandidateInput, "title" | "authors" | "publishedAt">,
) {
  if (normalizedTitleKey(left.title) !== normalizedTitleKey(right.title)) return false;
  const leftYear = publicationYear(left.publishedAt);
  const rightYear = publicationYear(right.publishedAt);
  if (leftYear && rightYear && leftYear !== rightYear) return false;
  return compatibleBylines(left.authors,right.authors);
}

function researchTitleFamilyToken(value: string) {
  if (/^(.+?)iz(?:ation|ations|ed|es|ing)$/.test(value)) {
    return value.replace(/^(.+?)iz(?:ation|ations|ed|es|ing)$/, "$1ize");
  }
  if (value.length >= 6 && value.endsWith("ies")) return `${value.slice(0, -3)}y`;
  if (value.length >= 6 && value.endsWith("s") && !value.endsWith("ss")) return value.slice(0, -1);
  return value;
}

function researchTitleFamilyTokens(value: string) {
  return Array.from(new Set(normalizedTitleKey(value).split(/\s+/).filter(Boolean).map(researchTitleFamilyToken)));
}

/**
 * Conservative version-family matching for a single discovery surface. This
 * is deliberately not used as the global canonical identity: it can keep a
 * reviewed preprint/published-title variant from consuming another protected
 * learning-gap slot without merging or deleting either historical record.
 */
export function likelySameResearchWork(
  left: Pick<MonitorCandidateInput, "doi" | "title" | "authors" | "publishedAt">,
  right: Pick<MonitorCandidateInput, "doi" | "title" | "authors" | "publishedAt">,
) {
  const leftDoi = normalizedDoi(left.doi);
  const rightDoi = normalizedDoi(right.doi);
  if (leftDoi && rightDoi && leftDoi !== rightDoi) return false;
  if (compatibleResearchWorkMetadata(left, right)) return true;

  const leftYear = publicationYear(left.publishedAt);
  const rightYear = publicationYear(right.publishedAt);
  if (leftYear && rightYear && Math.abs(Number(leftYear) - Number(rightYear)) > 1) return false;
  if (!compatibleBylines(left.authors,right.authors)) return false;

  const leftTokens = researchTitleFamilyTokens(left.title);
  const rightTokens = researchTitleFamilyTokens(right.title);
  if (Math.min(leftTokens.length, rightTokens.length) < 6) return false;
  const discriminators = (tokens: string[]) => tokens.filter((token) => /^(?:\d+|i{1,3}|iv|v|vi{0,3}|ix|x)$/.test(token)).sort();
  if (discriminators(leftTokens).join("|") !== discriminators(rightTokens).join("|")) return false;
  const rightSet = new Set(rightTokens);
  const intersection = leftTokens.filter((token) => rightSet.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return intersection / union >= 0.86 && intersection / Math.min(leftTokens.length, rightTokens.length) >= 0.9;
}

export function researchWorkIdentitySignature(candidate: Pick<MonitorCandidateInput, "title" | "authors" | "publishedAt">) {
  const title = normalizedTitleKey(candidate.title);
  const authors = bylineSignature(candidate.authors);
  return `${title}\u001f${authors}\u001f${publicationYear(candidate.publishedAt) || "unknown-year"}`;
}

async function sharedCanonicalId(candidate: MonitorCandidateInput) {
  const doi = normalizedDoi(candidate.doi);
  if (doi && !preprintDoi(doi)) return `doi:${doi}`;
  // Distinct arXiv records can have identical titles, authors and years.
  // A matched historical row still keeps its original ID and reading state.
  const preprint=arxivPublicationUrl(candidateVersion(candidate).preprintUrl) || arxivPublicationUrl(doi);
  if (preprint) return "arxiv:"+preprint.slice("https://arxiv.org/abs/".length);
  if (doi) return `doi:${doi}`;
  const fallback=bylineSignature(candidate.authors)==="unknown-author" ? candidate.url || candidate.canonicalId : "";
  const signature=researchWorkIdentitySignature(candidate)+(fallback?"\u001f"+fallback:"");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(signature));
  return "title:" + Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}

function versionCompatible(a: MonitorCandidateInput, b: MonitorCandidateInput) {
  const left = candidateVersion(a), right = candidateVersion(b);
  // A specific registered counterpart takes precedence over a title resemblance.
  if (left.crossrefPeer && right.journalDoi && left.preprintUrl && !left.journalDoi && left.crossrefPeer!==right.journalDoi) return false;
  if (right.crossrefPeer && left.journalDoi && right.preprintUrl && !right.journalDoi && right.crossrefPeer!==left.journalDoi) return false;
  if (left.journalDoi && right.journalDoi && left.journalDoi !== right.journalDoi) return false;
  if (left.preprintUrl && right.preprintUrl && left.preprintUrl !== right.preprintUrl && !(left.journalDoi && left.journalDoi === right.journalDoi)) return false;
  if (!((left.preprintUrl && right.journalDoi) || (right.preprintUrl && left.journalDoi))) return compatibleResearchWorkMetadata(a,b);
  if (left.journalDoi && left.journalDoi === right.journalDoi) return true;
  const aYear = Number(publicationYear(a.publishedAt)), bYear = Number(publicationYear(b.publishedAt));
  return normalizedTitleKey(a.title) === normalizedTitleKey(b.title) && aYear>0 && bYear>0 && Math.abs(aYear-bYear) <= 2 &&
    compatibleBylines(a.authors,b.authors);
}

function coalesceBatchWorkIdentities(candidates: MonitorCandidateInput[]) {
  const publishedLinks = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const {preprintUrl,journalDoi} = candidateVersion(candidate);
    if (!preprintUrl || !journalDoi) continue;
    const dois = publishedLinks.get(preprintUrl) || new Set<string>();
    dois.add(journalDoi);
    publishedLinks.set(preprintUrl,dois);
  }
  const byTitle = new Map<string, MonitorCandidateInput[]>();
  for (const candidate of candidates) {
    const titleKey = normalizedTitleKey(candidate.title);
    const group = byTitle.get(titleKey) || [];
    group.push(candidate);
    byTitle.set(titleKey, group);
  }
  const groups = new Map<MonitorCandidateInput,Set<MonitorCandidateInput>>();
  function peers(item:MonitorCandidateInput) {
    const cached=groups.get(item);
    if (cached) return cached;
    const group=byTitle.get(normalizedTitleKey(item.title)) || [];
    const matches=new Set(group.filter(peer=>peer===item || versionCompatible(item,peer)));
    groups.set(item,matches);
    return matches;
  }
  return candidates.map((candidate) => {
    const version = candidateVersion(candidate);
    if (version.preprintUrl && !version.journalDoi) {
      const linked = publishedLinks.get(version.preprintUrl);
      if (linked?.size === 1) return {...candidate, canonicalId:"doi:"+[...linked][0]};
    }
    if (candidate.doi && (!version.preprintUrl || version.journalDoi)) return candidate;
    const matches=peers(candidate);
    if (matches.size===1) return candidate;
    const compatible=Array.from(matches);
    // A third, less specific record must never join conflicting bylines,
    // distinct preprints or competing DOIs through a chain of title matches.
    if (compatible.some(entry=>peers(entry).size!==matches.size ||
      compatible.some(peer=>!peers(entry).has(peer)))) return candidate;
    const doiCanonicals = Array.from(new Set(compatible
      .map(entry => candidateVersion(entry).journalDoi || (!candidateVersion(entry).preprintUrl && normalizedDoi(entry.doi))).filter(Boolean).map(doi => `doi:${doi}`)));
    // A unique DOI discovered in the same batch is the strongest identity. If
    // multiple distinct DOI records share a title, keep them separate rather
    // than guessing which one owns the provider-only record.
    if (doiCanonicals.length === 1 && new Set(compatible.map(entry=>candidateVersion(entry).preprintUrl).filter(Boolean)).size <= 1) return { ...candidate, canonicalId: doiCanonicals[0] };
    if (candidate.doi) return candidate;
    const providerCanonicals = Array.from(new Set(compatible.filter((entry) => !entry.doi).map((entry) => entry.canonicalId))).sort();
    return providerCanonicals.length ? { ...candidate, canonicalId: providerCanonicals[0] } : candidate;
  });
}

async function existingRowsForTitles(database: D1Database, spaceId: string, candidates: MonitorCandidateInput[]) {
  const titleLookups = Array.from(new Set(candidates.map((candidate) => normalizedTitleKey(candidate.title)).filter(Boolean)));
  const rows = new Map<string, ExistingIdentityRow>();
  for (let start = 0; start < titleLookups.length; start += TITLE_IDENTITY_LOOKUP_BATCH_SIZE) {
    const chunk = titleLookups.slice(start, start + TITLE_IDENTITY_LOOKUP_BATCH_SIZE);
    const tokenGroups = chunk.map(boundedTitleLookupTokens).filter((tokens) => tokens.length > 0);
    const clauses = tokenGroups.map((tokens) => `(${tokens.map(() => "instr(lower(title), ?) > 0").join(" AND ")})`);
    const parameters = tokenGroups.flat();
    if (!clauses.length) continue;
    const result = await database.prepare(
      `SELECT p.id, canonical_id, doi, title, authors, published_at, url, venue, source, v.journal_doi, v.preprint_url, v.journal_venue, v.journal_url, v.journal_published_at, v.journal_published_online, v.preprint_published_at
       FROM monitored_papers p LEFT JOIN paper_publication_versions v ON v.paper_id=p.id AND v.space_id=p.space_id
       WHERE p.space_id = ? AND (${clauses.join(" OR ")})`,
    ).bind(spaceId, ...parameters).all<ExistingIdentityRow>();
    for (const row of result.results) rows.set(row.id, row);
  }
  const versions = candidates.map(candidateVersion);
  const dois = JSON.stringify([...new Set(versions.map(v => v.journalDoi).filter(Boolean))]);
  const preprints = JSON.stringify([...new Set(versions.map(v => v.preprintUrl).filter(Boolean))]);
  if (dois !== "[]" || preprints !== "[]") {
    const linked = await database.prepare(`SELECT p.id,p.canonical_id,p.doi,p.title,p.authors,p.published_at,p.url,p.venue,p.source,v.journal_doi,v.preprint_url,v.journal_venue,v.journal_url,v.journal_published_at,v.journal_published_online,v.preprint_published_at
      FROM paper_publication_versions v JOIN monitored_papers p ON p.id=v.paper_id AND p.space_id=v.space_id
      WHERE v.space_id=? AND (v.journal_doi IN (SELECT value FROM json_each(?)) OR v.preprint_url IN (SELECT value FROM json_each(?)))`)
      .bind(spaceId,dois,preprints).all<ExistingIdentityRow>();
    for (const row of linked.results) rows.set(row.id,row);
  }
  return Array.from(rows.values());
}

function reuseExistingWorkIdentities(candidates: MonitorCandidateInput[], existingRows: ExistingIdentityRow[], observedOnly?: Set<string>) {
  const rowsByTitle = new Map<string, ExistingIdentityRow[]>();
  for (const row of existingRows) {
    const titleKey = normalizedTitleKey(row.title);
    const group = rowsByTitle.get(titleKey) || [];
    group.push(row);
    rowsByTitle.set(titleKey, group);
  }
  return candidates.map((candidate) => {
    const version = candidateVersion(candidate);
    const storedVersion = (row: ExistingIdentityRow) => row.journal_doi || row.preprint_url ? {
        journalDoi:row.journal_doi,journalVenue:row.journal_venue,journalUrl:row.journal_url,
        journalPublishedAt:row.journal_published_at,journalPublishedOnline:row.journal_published_online,
        preprintUrl:row.preprint_url,preprintPublishedAt:row.preprint_published_at,
      } : candidateVersion({doi:row.doi,venue:row.venue,url:row.url,publishedAt:row.published_at,source:row.source});
    const asExisting = (row: ExistingIdentityRow) => {
      const previous = storedVersion(row);
      const archive=manuscriptUrl(candidate);
      // A journal arriving after a preprint requires the same cross-check
      // as the opposite order. A proposed DOI alone cannot rewrite a paper
      // that already has a reader, notes or a decision attached to it.
      const previousDraft=arxivPublicationUrl(previous.preprintUrl);
      const wasManuscript=previousDraft && (/^(?:library-)?(?:arxiv|datacite)$/i.test(row.source)||arxivPublicationUrl(row.url))
        && !previous.journalPublishedAt && !previous.journalVenue;
      // A previously recorded relationship can identify a repeat visit
      // without authorising any change to the saved text, review or byline.
      const linkedDraftOnly = version.preprintUrl && !version.journalDoi &&
        previous.journalDoi && previous.journalDoi===normalizedDoi(row.doi) &&
        previous.preprintUrl===version.preprintUrl;
      if(linkedDraftOnly && !archive) {
        observedOnly?.add(row.canonical_id);
        return null;
      }
      if(wasManuscript && !archive && version.journalDoi) {
        if(version.preprintUrl && arxivPublicationUrl(version.preprintUrl)!==previousDraft)return null;
        if(!compatibleManuscriptMetadata(row,candidate)){
          const authors=bylineSignature(row.authors);
          if(previous.journalDoi===version.journalDoi && row.canonical_id==="arxiv:"+previousDraft.slice("https://arxiv.org/abs/".length) &&
            authors!=="unknown-author" && authors===bylineSignature(candidate.authors)) observedOnly?.add(row.canonical_id);
          return null;
        }
      }
      const manuscriptOnly=archive && previous.journalDoi && previous.journalDoi===normalizedDoi(row.doi);
      if(manuscriptOnly && (
        (previous.preprintUrl && arxivPublicationUrl(previous.preprintUrl)!==archive) ||
        !compatibleManuscriptMetadata(row,candidate)))return null;
      // Keep the stored journal citation when the feed rediscovers only the draft.
      const content = manuscriptOnly
        ? {...candidate,title:row.title,authors:row.authors,venue:row.venue,source:row.source,url:row.url}
        : candidate;
      return preferredPublicationFields({...content,canonicalId:row.canonical_id},mergePublicationVersions(previous,version));
    };
    const linked = existingRows.filter(row => (!row.journal_doi || !version.journalDoi || row.journal_doi === version.journalDoi) &&
      ((version.journalDoi && row.journal_doi === version.journalDoi) || (version.preprintUrl && row.preprint_url === version.preprintUrl)));
    if (linked.length === 1) return asExisting(linked[0]);
    const rows = (rowsByTitle.get(normalizedTitleKey(candidate.title)) || []).filter(row => {
      const stored={...candidate, doi:row.doi,version:storedVersion(row),url:row.url,venue:row.venue,source:row.source,
        title:row.title,authors:row.authors,publishedAt:row.published_at};
      if (!versionCompatible(candidate,stored)) return false;
      if (row.canonical_id===candidate.canonicalId || (candidate.doi && normalizedDoi(row.doi)===normalizedDoi(candidate.doi))) return true;
      return !candidates.some(peer=>peer!==candidate && normalizedTitleKey(peer.title)===normalizedTitleKey(candidate.title)
        && versionCompatible(peer,stored) && !versionCompatible(peer,candidate));
    });
    const exact = rows.find((row) => row.canonical_id === candidate.canonicalId);
    if (exact) return asExisting(exact);
    const candidateDoi = normalizedDoi(candidate.doi);
    const sameDoi = candidateDoi && rows.find((row) => normalizedDoi(row.doi) === candidateDoi);
    if (sameDoi) return asExisting(sameDoi);
    const noDoiRows = rows.filter((row) => !normalizedDoi(row.doi) || preprintDoi(row.doi));
    const existingDois = new Set(rows.map((row) => normalizedDoi(row.doi)).filter(doi => doi && !preprintDoi(doi)));
    if (candidateDoi && !preprintDoi(candidateDoi)) {
      // Upgrade a prior provider-only discovery in place without changing its
      // paper ID or losing review/feedback state. A conflicting DOI blocks the
      // title fallback so genuinely distinct DOI works remain separate.
      if (!existingDois.size && noDoiRows.length === 1) return asExisting(noDoiRows[0]);
      return candidate;
    }
    if (noDoiRows.length === 1) return asExisting(noDoiRows[0]);
    if (existingDois.size === 1 && rows.length === 1) return asExisting(rows[0]);
    return candidate;
  });
}

// A DOI asserted by an arXiv feed is a proposed link. Never let it
// replace an independently retrieved journal record without a cross-check.
function manuscriptUrl(item: MonitorCandidateInput) {
  return arxivPublicationUrl(item.url) || arxivPublicationUrl(item.doi) ||
    (/^(?:arxiv|datacite)$/i.test(item.source) ? arxivPublicationUrl(item.version?.preprintUrl) : null);
}

function consistentManuscripts(candidates:MonitorCandidateInput[]) {
  const byWork=new Map<string,MonitorCandidateInput[]>();
  const byManuscript=new Map<string,Set<string>>();
  for(const item of candidates){
    const group=byWork.get(item.canonicalId)||[];
    group.push(item);
    byWork.set(item.canonicalId,group);
    const archive=manuscriptUrl(item);
    if(archive&&item.version?.journalDoi){
      const editions=byManuscript.get(archive)||new Set<string>();
      editions.add(item.version.journalDoi);
      byManuscript.set(archive,editions);
    }
  }
  return candidates.filter(item=>{
    const archive=manuscriptUrl(item);
    if(!archive)return true;
    if((byManuscript.get(archive)?.size||0)>1)return false;
    const group=byWork.get(item.canonicalId)!;
    return group.every(peer=>{
      if(peer===item)return true;
      const linked=arxivPublicationUrl(peer.version?.preprintUrl);
      if(linked&&linked!==archive)return false;
      return !!manuscriptUrl(peer)||!peer.version?.journalDoi||compatibleManuscriptMetadata(peer,item);
    });
  });
}

function representative(a:MonitorCandidateInput,b:MonitorCandidateInput){
  const [journal,draft]=manuscriptUrl(a)?[b,a]:[a,b];
  if(!manuscriptUrl(journal)&&candidateVersion(journal).journalDoi&&manuscriptUrl(draft)){
    if(reviewableAbstract(journal.abstractText)||!reviewableAbstract(draft.abstractText))return journal;
    return {...journal,abstractText:draft.abstractText,abstractPreprintUrl:manuscriptUrl(draft)!};
  }
  // A prior pass may already have attached a draft to journal metadata.
  if(!a.abstractPreprintUrl&&b.abstractPreprintUrl&&reviewableAbstract(a.abstractText))return a;
  if(!b.abstractPreprintUrl&&a.abstractPreprintUrl&&reviewableAbstract(b.abstractText))return b;
  return b.abstractText.length>a.abstractText.length?b:a;
}

function uniqueCandidates(candidates: MonitorCandidateInput[]) {
  const byCanonicalId = new Map<string, MonitorCandidateInput>();
  for (const candidate of consistentManuscripts(candidates)) {
    const canonicalId = candidate.canonicalId.trim();
    if (!canonicalId || !candidate.title.trim()) continue;
    const current = byCanonicalId.get(canonicalId);
    if (!current) {
      byCanonicalId.set(canonicalId, { ...candidate, canonicalId });
      continue;
    }
    const provenance = new Map<string, MonitorCandidateProvenance>();
    for (const entry of [...current.provenance, ...candidate.provenance]) {
      const key = `${entry.sourceKey}\u001f${entry.queryKey}`;
      if (!entry.sourceKey.trim() || !entry.queryKey.trim() || provenance.has(key)) continue;
      provenance.set(key, entry);
    }
    const version = mergePublicationVersions(candidateVersion(current), candidateVersion(candidate));
    byCanonicalId.set(canonicalId, preferredPublicationFields({
      ...representative(current,candidate),
      canonicalId,
      doi: current.doi || candidate.doi,
      citationCount: Math.max(current.citationCount, candidate.citationCount),
      relevanceScore: Math.max(current.relevanceScore, candidate.relevanceScore),
      qualityScore: Math.max(current.qualityScore, candidate.qualityScore),
      priorityVenue: current.priorityVenue || candidate.priorityVenue,
      provenance: Array.from(provenance.values()),
    }, version));
  }
  return Array.from(byCanonicalId.values());
}

function reuseRegistryDois<T extends MonitorCandidateInput>(inputs:T[], stored:StoredJournalIdentity[]):T[] {
  const matches=journalIdentityMatches(inputs,stored);
  return inputs.map((candidate,index)=>{
    const match=matches[index];
    if (!match || (match.doi===candidate.doi && match.canonicalId===candidate.canonicalId)) return candidate;
    const version={...candidateVersion(candidate),journalDoi:match.doi,journalUrl:"https://doi.org/"+match.doi};
    return {...preferredPublicationFields(candidate,version),canonicalId:match.canonicalId};
  });
}

// Map each paired deposit to the journal before the usual DOI merge. Keep
// both query trails, but never let the length of a preprint select its
// abstract as the evidence of a different, peer-reviewed edition.
function pairRegisteredEditions<T extends MonitorCandidateInput & {version:PublicationVersion}>(batch:T[]):T[] {
  const peers=new Map<string,T>();
  const conflicts=new Set<string>();
  for(const candidate of batch){
    const {doi,version}=candidate;
    if(!doi || !version.crossrefPeer)continue;
    const previous=peers.get(doi);
    if(previous && previous.version.crossrefPeer!==version.crossrefPeer)conflicts.add(doi);
    if(!previous || candidate.abstractText.length>previous.abstractText.length)peers.set(doi,candidate);
  }
  if(!peers.size)return batch;
  const pairs=new Map<string,T>();
  for(const journal of peers.values()){
    const target=journal.version.crossrefPeer;
    if(!journal.doi || !target || conflicts.has(journal.doi) || conflicts.has(target))continue;
    const preprint=peers.get(target);
    if(!journal.version.journalDoi || !preprint)continue;
    const paired=registeredJournal(journal,preprint);
    if(paired){
      pairs.set(target,paired);
      pairs.set(journal.doi,paired);
    }
  }
  if(!pairs.size)return batch;
  return batch.map(candidate=>{
    const primary=candidate.doi && pairs.get(candidate.doi);
    return primary ? {...primary,provenance:candidate.provenance} : candidate;
  });
}

export async function coalesceDiscoveredPublications<T extends MonitorCandidateInput>(inputs: T[]): Promise<T[]> {
  // A contradictory DOI/link pair is not evidence for either article.
  const consistent=inputs.filter(input=>{
    const archiveIds=[input.doi,input.url,input.version?.preprintUrl].map(arxivPublicationUrl).filter(Boolean);
    return new Set(archiveIds).size<=1;
  });
  const normalized = await Promise.all(consistent.map(async candidate => ({
    ...candidate, version:candidateVersion(candidate), canonicalId:await sharedCanonicalId(candidate),
    ...(manuscriptUrl(candidate)&&reviewableAbstract(candidate.abstractText)
      ?{abstractPreprintUrl:manuscriptUrl(candidate)!}:{}),
    // A longer broken registry fragment must not displace a complete abstract.
    abstractText: isAbstractPlaceholder(candidate.abstractText || "") || isPossiblyTruncatedAbstract(candidate.abstractText || "")
      ? "" : candidate.abstractText,
  })));
  // Input subtypes carry discovery-channel data through the selected representative.
  return uniqueCandidates(coalesceBatchWorkIdentities(reuseRegistryDois(pairRegisteredEditions(normalized),[]))).map(candidate =>
    preferredPublicationFields(candidate,candidateVersion(candidate))) as T[];
}

export async function resolvePublicationIdentities<T extends MonitorCandidateInput>(db: D1Database, spaceId: string, inputs: T[], persistedIds?:Map<string,string>, observedOnly?:Set<string>): Promise<T[]> {
  const [registry,locations]=await Promise.all([
    storedJournalIdentities(db,spaceId,inputs),
    verifyPublisherGroups(db,spaceId,inputs.flatMap(input=>input.version?.registryDois || [])),
  ]);
  const linked=reuseRegistryDois(inputs,[...registry,...locations]);
  const rows=await existingRowsForTitles(db,spaceId,linked);
  const resolved=reuseExistingWorkIdentities(linked,rows,observedOnly);
  // Both transforms above preserve input order. Capture identities before
  // uniqueCandidates collapses a journal and preprint to one stored work.
  if (persistedIds) resolved.forEach((item,i)=>{if(item)persistedIds.set(inputs[i].canonicalId,item.canonicalId)});
  return uniqueCandidates(resolved.filter((item):item is MonitorCandidateInput=>!!item)) as T[];
}

async function existingCanonicalIds(database: D1Database, spaceId: string, canonicalIds: string[]) {
  const existing = new Set<string>();
  for (let start = 0; start < canonicalIds.length; start += MAX_BATCH_SIZE) {
    const chunk = canonicalIds.slice(start, start + MAX_BATCH_SIZE);
    const rows = await database.prepare(
      `SELECT canonical_id FROM monitored_papers WHERE space_id = ? AND canonical_id IN (${chunk.map(() => "?").join(", ")})`,
    ).bind(spaceId, ...chunk).all<{ canonical_id: string }>();
    for (const row of rows.results) existing.add(row.canonical_id);
  }
  return existing;
}

/**
 * Adds discoveries from every product surface to the same persistent review
 * pool used by the daily monitor. It never marks a paper recommended and never
 * writes formal research-map evidence. Existing DeepSeek decisions are kept.
 */
export async function enqueueMonitorCandidates(
  database: D1Database,
  spaceId: string,
  inputs: MonitorCandidateInput[],
  options: QueueOptions = {},
): Promise<MonitorCandidateQueueResult> {
  if (inputs.length) await ensurePublicationVersions(database);
  const batchCoalesced = await coalesceDiscoveredPublications(inputs);
  const observedOnly=new Set<string>();
  const candidates = await resolvePublicationIdentities(database,spaceId,batchCoalesced,options.persistedIds,observedOnly);
  if (!candidates.length) return {
    candidateCount: observedOnly.size,
    newCandidateCount: 0,
    newCanonicalIds: [],
    queuedForReviewCount: 0,
    reviewingCount: 0,
    recommendedCount: 0,
    alreadyReviewedCount: 0,
    canonicalIds: [...observedOnly],
  };

  const canonicalIds = candidates.map((candidate) => candidate.canonicalId);
  for(const id of canonicalIds)observedOnly.delete(id);
  const existingIds = await existingCanonicalIds(database, spaceId, canonicalIds);
  const candidateByCanonicalId = new Map(candidates.map((candidate) => [candidate.canonicalId, candidate]));
  const paperIds = new Map<string, string>();

  for (let start = 0; start < candidates.length; start += MAX_BATCH_SIZE) {
    const chunk = candidates.slice(start, start + MAX_BATCH_SIZE);
    await database.batch(chunk.flatMap((candidate) => [database.prepare(
      `INSERT INTO monitored_papers
       (id, space_id, canonical_id, doi, title, authors, venue, url, published_at, source, horizon, citation_count, relevance_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(space_id, canonical_id) DO UPDATE SET
        doi = COALESCE(monitored_papers.doi, excluded.doi), title = excluded.title, authors = excluded.authors,
        venue = excluded.venue, url = excluded.url, published_at = COALESCE(excluded.published_at, monitored_papers.published_at),
        source = CASE WHEN monitored_papers.source IN ('arxiv','datacite','library-arxiv','library-datacite') AND excluded.source NOT IN ('arxiv','datacite')
          AND excluded.doi IS NOT NULL THEN excluded.source ELSE monitored_papers.source END,
        horizon = excluded.horizon, last_seen_at = CURRENT_TIMESTAMP,
        citation_count = MAX(monitored_papers.citation_count, excluded.citation_count),
        relevance_score = MAX(monitored_papers.relevance_score, excluded.relevance_score)`,
    ).bind(
      crypto.randomUUID(), spaceId, candidate.canonicalId, candidate.doi, candidate.title, candidate.authors,
      candidate.venue, candidate.url, candidate.publishedAt, candidate.source, candidate.horizon,
      Math.max(0, Math.round(candidate.citationCount || 0)), boundedScore(candidate.relevanceScore),
    ), ...publicationVersionStatements(database,spaceId,candidate.canonicalId,candidateVersion(candidate),true)]));
    const rows = await database.prepare(
      `SELECT id, canonical_id FROM monitored_papers WHERE space_id = ? AND canonical_id IN (${chunk.map(() => "?").join(", ")})`,
    ).bind(spaceId, ...chunk.map((candidate) => candidate.canonicalId)).all<PersistedPaperRow>();
    for (const row of rows.results) paperIds.set(row.canonical_id, row.id);
  }

  const updates = await planAbstractUpdates(database,spaceId,candidates.flatMap(item=>{
    const paperId=paperIds.get(item.canonicalId);
    return paperId&&item.abstractText&&arxivPublicationUrl(item.version?.preprintUrl)
      ?[{paperId,abstractText:item.abstractText,abstractPreprintUrl:item.abstractPreprintUrl,journal:!!item.version?.journalDoi}]:[];
  }));
  const insightStatements = Array.from(paperIds.entries()).flatMap(([canonicalId, paperId]) => {
    const candidate = candidateByCanonicalId.get(canonicalId);
    if (!candidate) return [];
    const update=updates.get(paperId);
    return [database.prepare(
      `INSERT INTO paper_insights (paper_id, space_id, abstract_text, quality_score, priority_venue, analysis_source)
       VALUES (?, ?, ?, ?, ?, 'metadata')
       ON CONFLICT(paper_id) DO UPDATE SET
        abstract_text = CASE WHEN (CASE WHEN ?=1 THEN paper_insights.abstract_text=?
          ELSE LENGTH(excluded.abstract_text) > LENGTH(paper_insights.abstract_text) END)
         THEN excluded.abstract_text ELSE paper_insights.abstract_text END,
        quality_score = MAX(paper_insights.quality_score, excluded.quality_score),
        priority_venue = MAX(paper_insights.priority_venue, excluded.priority_venue),
        analysis_source = CASE WHEN paper_insights.analysis_source IN ('route-gap','library') THEN 'metadata' ELSE paper_insights.analysis_source END,
        analysis_model = CASE WHEN paper_insights.analysis_source = 'route-gap' THEN '' ELSE paper_insights.analysis_model END,
        llm_recommended = CASE WHEN paper_insights.analysis_source = 'route-gap' THEN 0 ELSE paper_insights.llm_recommended END,
        updated_at = CURRENT_TIMESTAMP
       WHERE paper_insights.analysis_source IN ('metadata', 'route-gap', 'library')`,
    ).bind(paperId, spaceId, candidate.abstractText, boundedScore(candidate.qualityScore), candidate.priorityVenue ? 1 : 0,
      update?1:0,update?.expected??null),
    // Keep pending reviews intact. Only an evidence hold can be reopened by
    // richer metadata, and it must go through screening from the beginning.
    database.prepare(
      `UPDATE paper_insights SET abstract_text = ?,
        analysis_model=CASE WHEN analysis_source='deepseek_rejected' THEN '' ELSE analysis_model END,
        screening_reason=CASE WHEN analysis_source='deepseek_rejected' THEN '' ELSE screening_reason END,
        analysis_source=CASE WHEN analysis_source='deepseek_rejected' THEN 'metadata' ELSE analysis_source END
       WHERE paper_id = ? AND space_id = ?
        AND (analysis_source IN ('deepseek_screened', 'deepseek_verification_pending')
          OR (analysis_source='deepseek_rejected' AND ?=1 AND length(trim(COALESCE(abstract_text,'')))<120
            AND instr(screening_reason,'Abstract evidence unavailable after bounded enrichment')>0))
        AND COALESCE(ever_recommended, 0) = 0
        AND LENGTH(TRIM(?)) > LENGTH(TRIM(COALESCE(abstract_text, '')))
        AND (?=0 OR abstract_text=?)
        AND NOT EXISTS (
         SELECT 1 FROM paper_feedback dismissed
         WHERE dismissed.space_id = paper_insights.space_id AND dismissed.paper_id = paper_insights.paper_id
          AND dismissed.feedback = 'not_relevant'
        )`,
    ).bind(candidate.abstractText, paperId, spaceId, reviewableAbstract(candidate.abstractText) ? 1 : 0, candidate.abstractText,
        update?1:0,update?.expected??null),
      ...(update?.record?[update.record]:[])];
  });
  for (let start = 0; start < insightStatements.length; start += MAX_BATCH_SIZE) {
    await database.batch(insightStatements.slice(start, start + MAX_BATCH_SIZE));
  }

  const provenanceRows = Array.from(paperIds.entries()).flatMap(([canonicalId, paperId]) => {
    const candidate = candidateByCanonicalId.get(canonicalId);
    if (!candidate) return [];
    const unique = new Map<string, MonitorCandidateProvenance>();
    for (const entry of candidate.provenance) {
      const sourceKey = entry.sourceKey.trim();
      const queryKey = entry.queryKey.trim();
      if (!sourceKey || !queryKey) continue;
      unique.set(`${sourceKey}\u001f${queryKey}`, { ...entry, sourceKey, queryKey });
    }
    return Array.from(unique.values()).map((entry) => ({ canonicalId, paperId, candidate, entry }));
  });
  const sourceStatements = provenanceRows.map(({ paperId, entry }) => database.prepare(
    `INSERT INTO monitor_candidate_sources (id, space_id, paper_id, source_key, channel, query_key, appearances)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(paper_id, source_key, query_key) DO UPDATE SET
      appearances = monitor_candidate_sources.appearances + excluded.appearances, last_seen_at = CURRENT_TIMESTAMP`,
  ).bind(
    crypto.randomUUID(), spaceId, paperId, entry.sourceKey, entry.channel, entry.queryKey,
    Math.max(1, Math.round(entry.appearances || 1)),
  ));
  for (let start = 0; start < sourceStatements.length; start += MAX_BATCH_SIZE) {
    await database.batch(sourceStatements.slice(start, start + MAX_BATCH_SIZE));
  }

  if (options.recordDiscoveryCoverage) {
    const coverageGroups = new Map<string, {
      horizon: MonitorCandidateHorizon;
      entry: MonitorCandidateProvenance;
      canonicalIds: Set<string>;
    }>();
    for (const { canonicalId, candidate, entry } of provenanceRows) {
      const key = `${candidate.horizon}\u001f${entry.sourceKey}\u001f${entry.queryKey}`;
      const current = coverageGroups.get(key) || { horizon: candidate.horizon, entry, canonicalIds: new Set<string>() };
      current.canonicalIds.add(canonicalId);
      coverageGroups.set(key, current);
    }
    const coverageStatements = Array.from(coverageGroups.values()).map(({ horizon, entry, canonicalIds: branchIds }) => {
      const newCandidateCount = Array.from(branchIds).filter((id) => !existingIds.has(id)).length;
      return database.prepare(
        `INSERT INTO monitor_discovery_coverage
         (id, space_id, horizon, source_key, channel, query_key, query_text, route_id, exploration_role,
          adaptive_score, attempt_count, candidate_count, total_candidate_count, new_candidate_count,
          branch_status, first_scanned_at, last_scanned_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'core', 70, 1, ?, ?, ?, 'revisit', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT(space_id, horizon, source_key, query_key) DO UPDATE SET
          channel = excluded.channel,
          query_text = CASE WHEN excluded.query_text <> '' THEN excluded.query_text ELSE monitor_discovery_coverage.query_text END,
          route_id = COALESCE(excluded.route_id, monitor_discovery_coverage.route_id),
          adaptive_score = MAX(monitor_discovery_coverage.adaptive_score, excluded.adaptive_score),
          attempt_count = monitor_discovery_coverage.attempt_count + 1,
          candidate_count = excluded.candidate_count,
          total_candidate_count = monitor_discovery_coverage.total_candidate_count + excluded.total_candidate_count,
          new_candidate_count = monitor_discovery_coverage.new_candidate_count + excluded.new_candidate_count,
          zero_yield_streak = CASE WHEN excluded.candidate_count > 0 THEN 0 ELSE monitor_discovery_coverage.zero_yield_streak + 1 END,
          branch_status = 'revisit', first_scanned_at = COALESCE(monitor_discovery_coverage.first_scanned_at, CURRENT_TIMESTAMP),
          last_scanned_at = CURRENT_TIMESTAMP, last_error = NULL, updated_at = CURRENT_TIMESTAMP`,
      ).bind(
        crypto.randomUUID(), spaceId, horizon, entry.sourceKey, entry.channel, entry.queryKey,
        (entry.queryText || "").trim().slice(0, 500), entry.routeId?.trim() || null,
        branchIds.size, branchIds.size, newCandidateCount,
      );
    });
    for (let start = 0; start < coverageStatements.length; start += MAX_BATCH_SIZE) {
      await database.batch(coverageStatements.slice(start, start + MAX_BATCH_SIZE));
    }
  }

  const stageRows: InsightStageRow[] = [];
  for (let start = 0; start < canonicalIds.length; start += MAX_BATCH_SIZE) {
    const chunk = canonicalIds.slice(start, start + MAX_BATCH_SIZE);
    const rows = await database.prepare(
      `SELECT p.canonical_id, i.analysis_source, i.analysis_model, i.llm_recommended
       FROM monitored_papers p JOIN paper_insights i ON i.paper_id = p.id AND i.space_id = p.space_id
       WHERE p.space_id = ? AND p.canonical_id IN (${chunk.map(() => "?").join(", ")})
        AND NOT EXISTS (
         SELECT 1 FROM paper_feedback dismissed
         WHERE dismissed.space_id = p.space_id AND dismissed.paper_id = p.id
          AND dismissed.feedback = 'not_relevant'
        )`,
    ).bind(spaceId, ...chunk).all<InsightStageRow>();
    stageRows.push(...rows.results);
  }
  const queuedForReviewCount = stageRows.filter((row) => (row.analysis_source === "metadata" || !row.analysis_model)
    && !["deepseek_screened", "deepseek_verification_pending"].includes(row.analysis_source)).length;
  const reviewingCount = stageRows.filter((row) => ["deepseek_screened", "deepseek_verification_pending"].includes(row.analysis_source)).length;
  const recommendedCount = stageRows.filter((row) => row.analysis_source === "deepseek" && Boolean(row.llm_recommended)).length;
  const alreadyReviewedCount = stageRows.filter((row) => row.analysis_source === "deepseek" || row.analysis_source === "deepseek_rejected").length;
  if (queuedForReviewCount + reviewingCount > 0) {
    // Route, gap, network, and synthesis discoveries can arrive after the
    // daily source scan. Wake a terminal monitor run without disturbing an
    // in-flight lease or a deliberately paused inactive workspace.
    await database.batch([
      database.prepare(
        `INSERT OR IGNORE INTO monitor_runs
         (id, space_id, status, next_run_at, last_trigger, last_user_activity_at, updated_at)
         VALUES (?, ?, 'idle', CURRENT_TIMESTAMP, 'visit', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      ).bind(crypto.randomUUID(), spaceId),
      database.prepare(
        `UPDATE monitor_runs SET next_run_at = CASE
          WHEN next_run_at IS NULL OR datetime(next_run_at) > CURRENT_TIMESTAMP THEN CURRENT_TIMESTAMP
          ELSE next_run_at END,
         updated_at = CURRENT_TIMESTAMP
         WHERE space_id = ? AND status IN ('idle', 'ready', 'error') AND automation_paused_at IS NULL AND auto_search_enabled IS NOT 0`,
      ).bind(spaceId),
    ]);
  }
  const newCanonicalIds = canonicalIds.filter(id => !existingIds.has(id));
  return {
    candidateCount: candidates.length + observedOnly.size,
    newCandidateCount: newCanonicalIds.length,
    newCanonicalIds,
    queuedForReviewCount,
    reviewingCount,
    recommendedCount,
    alreadyReviewedCount,
    canonicalIds: [...canonicalIds,...observedOnly],
  };
}
