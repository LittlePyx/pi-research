import { researchProblemInputRevision } from "./research-problem.ts";
import { independentPapers, publicationBlocked, routeVerifiedAbstractClaims } from "./verified-abstract-claims.ts";
import { researchSynthesisDiscoveryQuery, researchSynthesisInputRevision } from "./research-synthesis.ts";
import { savedSynthesisFindings } from "./saved-synthesis-findings.ts";

export type SourceClaimRow = {
  claim_id: string;
  paper_id: string;
  canonical_id: string;
  title: string;
  authors: string;
  venue: string;
  published_at: string | null;
  claim_kind: string;
  claim_zh: string;
  claim_en: string;
  evidence_quote: string;
  section_label: string;
  locator: string;
  source_url: string;
  confidence: number;
  evidence_level: "metadata" | "abstract" | "fulltext";
  text_hash: string;
  abstract_context?: string;
};

export async function sourceClaims(database: D1Database, spaceId: string, trackId: string) {
  const [result, audited] = await Promise.all([database.prepare(
    `SELECT DISTINCT claim.id AS claim_id, paper.id AS paper_id, paper.canonical_id, paper.title, paper.authors,
      paper.venue, paper.published_at, claim.kind AS claim_kind, claim.claim_zh, claim.claim_en,
      claim.evidence_quote, claim.section_label, claim.locator, claim.source_url, claim.confidence,
      document.evidence_level, document.text_hash, COALESCE(i.abstract_text, '') AS abstract_context,
      COALESCE(i.verification_json, '') AS verification_json
     FROM paper_evidence_claims claim
     JOIN paper_evidence_documents document ON document.id = claim.document_id AND document.space_id = claim.space_id AND document.paper_id = claim.paper_id
     JOIN monitored_papers paper ON paper.id = claim.paper_id AND paper.space_id = claim.space_id
     LEFT JOIN paper_insights i ON i.paper_id = paper.id AND i.space_id = paper.space_id
     WHERE claim.space_id = ? AND claim.grounded = 1 AND document.status IN ('ready', 'partial')
      AND document.evidence_level IN ('abstract','fulltext') AND trim(document.text_hash) != '' AND trim(claim.evidence_quote) != ''
      AND NOT EXISTS (SELECT 1 FROM paper_feedback f WHERE f.space_id = claim.space_id AND f.paper_id = claim.paper_id AND f.feedback = 'not_relevant')
      AND (document.evidence_level = 'fulltext' OR (COALESCE(i.ever_recommended,0) = 0 AND COALESCE(i.abstract_text,'') = ''))
      AND (
       EXISTS (SELECT 1 FROM research_map_evidence_proposals proposal
        WHERE proposal.space_id = claim.space_id AND proposal.paper_id = claim.paper_id
         AND proposal.track_id = ? AND proposal.status = 'confirmed')
       OR (
        EXISTS (SELECT 1 FROM research_track_papers route_paper
         WHERE route_paper.space_id = claim.space_id AND route_paper.track_id = ?
          AND route_paper.curation_status = 'active'
          AND (route_paper.canonical_id = paper.canonical_id
           OR (COALESCE(route_paper.doi, '') != '' AND lower(route_paper.doi) = lower(COALESCE(paper.doi, '')))))
        AND (
         EXISTS (SELECT 1 FROM paper_feedback feedback WHERE feedback.space_id = claim.space_id
          AND feedback.paper_id = claim.paper_id AND (feedback.saved = 1 OR feedback.feedback = 'relevant'))
         OR EXISTS (SELECT 1 FROM paper_reading_progress progress WHERE progress.space_id = claim.space_id
          AND progress.paper_id = claim.paper_id AND progress.status IN ('reading','read','mastered','cited'))
        )
       )
      )
     ORDER BY CASE document.evidence_level WHEN 'fulltext' THEN 0 ELSE 1 END,
      paper.published_at DESC, claim.position, claim.id LIMIT 40`,
  ).bind(spaceId, trackId, trackId).all<SourceClaimRow & { verification_json: string }>(),
  routeVerifiedAbstractClaims(database, spaceId, trackId)]);

  const auditedPapers = new Set(audited.map(c => c.paper_id));
  const documents = result.results.filter(c => !auditedPapers.has(c.paper_id)
    && !publicationBlocked(c.title, c.abstract_context || "", c.verification_json));
  return independentPapers([...audited, ...documents]);
}

/** The quote id survives edits outside the quote. The revision also binds the
 * complete abstract, review and document versions. Never trust an id alone. */
export async function currentSynthesisEvidence(database: D1Database, spaceId: string, trackId: string,
  saved: { id: string; input_revision: string; next_search_query?: string } | null, available?: SourceClaimRow[]) {
  if (!saved?.id || !saved.input_revision) return null;
  const claims = available ?? await sourceClaims(database, spaceId, trackId);
  if (new Set(claims.map(c => c.paper_id)).size < 2) return null;
  const revision = await researchSynthesisInputRevision(claims.map(c => ({
    claimId: c.claim_id, paperId: c.paper_id, evidenceLevel: c.evidence_level, textHash: c.text_hash,
  })));
  if (revision !== saved.input_revision) return null;
  const findings = await savedSynthesisFindings(database, saved.id, claims, { spaceId, trackId, revision });
  if (!findings.length) return null;
  return { claims, findings, nextSearchQuery: researchSynthesisDiscoveryQuery(saved.next_search_query || "", findings) };
}

export function sourceAbstracts(claims: SourceClaimRow[]) {
  return Object.fromEntries(claims.filter(c => c.evidence_level === "abstract" && c.abstract_context)
    .map(c => [c.paper_id, c.abstract_context]));
}

type SynthesisSignal = {
  id: string; track_id: string; input_revision: string; overview_en: string; next_search_query: string; confidence: number;
};

/** Include invalid rows as null so cached plans can distinguish an unavailable
 * assessment from a track that never had a synthesis. No cross-request cache. */
export async function currentSynthesisSignals(database: D1Database, spaceId: string) {
  const candidates = await database.prepare(
    `SELECT s.id, s.track_id, s.input_revision, s.overview_en, s.next_search_query, s.confidence
      FROM research_syntheses s JOIN research_tracks t ON t.id = s.track_id AND t.space_id = s.space_id
      WHERE s.space_id = ? AND s.status IN ('ready','partial') AND COALESCE(t.monitoring_status,'active') = 'active'
      ORDER BY CASE t.user_role WHEN 'core' THEN 0 WHEN 'support' THEN 1 ELSE 2 END,
        t.interaction_score DESC, t.depth_score DESC, s.track_id`,
  ).bind(spaceId).all<SynthesisSignal>();
  const signals = new Map<string, SynthesisSignal | null>();
  for (const row of candidates.results) signals.set(row.track_id, null);
  // Keep verification bounded on large spaces. A skipped row cannot supply a signal.
  await Promise.all(candidates.results.slice(0, 10).map(async row => {
    const current = await currentSynthesisEvidence(database, spaceId, row.track_id, row);
    if (current) signals.set(row.track_id, { ...row, next_search_query: current.nextSearchQuery });
  }));
  return signals;
}

/** Rebuilding a summary does not refresh an older problem assessment. Keep
 * the user-confirmed problem available, but exclude dependent guidance until
 * the current evidence, hypotheses and problem all match the assessment. */
export async function currentProblemAssessment(database: D1Database, spaceId: string, trackId: string,
  problemId: string, knownRevision?: string) {
  const saved = await database.prepare(
    `SELECT a.id, a.input_revision, p.updated_at, s.id AS synthesis_id, s.input_revision AS synthesis_revision
     FROM research_problems p
     JOIN research_syntheses s ON s.space_id = p.space_id AND s.track_id = p.track_id AND s.status IN ('ready','partial')
     JOIN research_problem_assessments a ON a.space_id = p.space_id AND a.track_id = p.track_id AND a.problem_id = p.id
     WHERE p.space_id = ? AND p.track_id = ? AND p.id = ? AND p.status = 'active'
     ORDER BY a.created_at DESC, a.rowid DESC LIMIT 1`,
  ).bind(spaceId, trackId, problemId).first<{ id: string; input_revision: string; updated_at: string;
    synthesis_id: string; synthesis_revision: string }>();
  if (!saved?.synthesis_revision || (knownRevision !== undefined && knownRevision !== saved.synthesis_revision)) return null;
  const hypotheses = await database.prepare(
    "SELECT id, statement, status, updated_at FROM research_problem_hypotheses WHERE problem_id = ? ORDER BY position",
  ).bind(problemId).all<{ id: string; statement: string; status: string; updated_at: string }>();
  const revision = await researchProblemInputRevision({
    problemUpdatedAt: saved.updated_at, synthesisRevision: saved.synthesis_revision,
    hypotheses: hypotheses.results.map(h => ({ id: h.id, statement: h.statement, status: h.status, updatedAt: h.updated_at })),
  });
  if (revision !== saved.input_revision) return null;
  if (!knownRevision && !await currentSynthesisEvidence(database, spaceId, trackId, {
    id: saved.synthesis_id, input_revision: saved.synthesis_revision,
  })) return null;
  return saved.id;
}

