import { scopedSynthesisGap } from "./research-gap-scope.mjs";
import type { ResearchSynthesisKind } from "./research-synthesis";
import type { SourceClaimRow } from "./route-research-evidence";

type StatementRow = {
  id: string;
  kind: ResearchSynthesisKind;
  title_zh: string;
  title_en: string;
  text_zh: string;
  text_en: string;
  confidence: number;
  source_claim_ids: string;
  source_paper_ids: string;
  position: number;
};
function parseJsonArray(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every(item => typeof item === "string" && item.trim())
      ? parsed as string[] : [];
  } catch {
    return [];
  }
}

/** A saved overview was reviewed as a whole. Never silently drop an unresolved
 * citation or reuse the overview after losing a statement's source. */
export async function savedSynthesisFindings(database: D1Database, synthesisId: string, claims: SourceClaimRow[],
  scope: { spaceId: string; trackId: string; revision: string }) {
  const statementRows = await database.prepare(
    `SELECT s.id, s.kind, s.title_zh, s.title_en, s.text_zh, s.text_en, s.confidence, s.source_claim_ids,
      s.source_paper_ids, s.position FROM research_synthesis_statements s
     JOIN research_syntheses h ON h.id = s.synthesis_id AND h.space_id = s.space_id AND h.track_id = s.track_id
     WHERE h.id = ? AND h.space_id = ? AND h.track_id = ? AND h.input_revision = ? ORDER BY s.position`,
  ).bind(synthesisId, scope.spaceId, scope.trackId, scope.revision).all<StatementRow>();
  const claimById = new Map(claims.map((claim) => [claim.claim_id, claim]));
  const findings = [];
  for (const statement of statementRows.results) {
    const ids = parseJsonArray(statement.source_claim_ids);
    const paperIds = parseJsonArray(statement.source_paper_ids);
    const sources = [];
    for (const claimId of ids) {
      const claim = claimById.get(claimId);
      if (!claim?.evidence_quote?.trim() || !["abstract", "fulltext"].includes(claim.evidence_level)) return [];
      sources.push({
        claimId, paperId: claim.paper_id, title: claim.title, authors: claim.authors,
        venue: claim.venue, publishedAt: claim.published_at, evidenceQuote: claim.evidence_quote,
        locator: claim.locator || claim.section_label, sourceUrl: claim.source_url, evidenceLevel: claim.evidence_level,
      });
    }
    const cited = new Set(sources.map(source => source.paperId));
    if (!cited.size || cited.size !== paperIds.length || new Set(paperIds).size !== paperIds.length
      || paperIds.some(id => !cited.has(id)) || new Set(ids).size !== ids.length) return [];
    if (["consensus", "disagreement", "method_lineage"].includes(statement.kind) && cited.size < 2) return [];
    findings.push(scopedSynthesisGap({
      id: statement.id, kind: statement.kind, titleZh: statement.title_zh, titleEn: statement.title_en,
      textZh: statement.text_zh, textEn: statement.text_en, confidence: statement.confidence,
      sourcePaperIds: paperIds, sources,
    }));
  }
  if (findings.length < 2 || new Set(findings.flatMap(item => item.sourcePaperIds)).size < 2) return [];
  return findings;
}
