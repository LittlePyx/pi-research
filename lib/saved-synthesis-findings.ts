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
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export async function savedSynthesisFindings(database: D1Database, synthesisId: string | undefined, claims: SourceClaimRow[]) {
  const statementRows = synthesisId ? await database.prepare(
    `SELECT id, kind, title_zh, title_en, text_zh, text_en, confidence, source_claim_ids,
      source_paper_ids, position FROM research_synthesis_statements WHERE synthesis_id = ? ORDER BY position`,
  ).bind(synthesisId).all<StatementRow>() : { results: [] as StatementRow[] };
  const claimById = new Map(claims.map((claim) => [claim.claim_id, claim]));
  return statementRows.results.map((statement) => scopedSynthesisGap({
    id: statement.id,
    kind: statement.kind,
    titleZh: statement.title_zh,
    titleEn: statement.title_en,
    textZh: statement.text_zh,
    textEn: statement.text_en,
    confidence: statement.confidence,
    sourcePaperIds: parseJsonArray(statement.source_paper_ids),
    sources: parseJsonArray(statement.source_claim_ids).flatMap((claimId) => {
      const claim = claimById.get(claimId);
      return claim ? [{
        claimId,
        paperId: claim.paper_id,
        title: claim.title,
        authors: claim.authors,
        venue: claim.venue,
        publishedAt: claim.published_at,
        evidenceQuote: claim.evidence_quote,
        locator: claim.locator || claim.section_label,
        sourceUrl: claim.source_url,
        evidenceLevel: claim.evidence_level,
      }] : [];
    }),
  })).filter((statement) => statement.sources.length > 0
    && (!["consensus", "disagreement", "method_lineage"].includes(statement.kind)
      || new Set(statement.sources.map((source) => source.paperId)).size >= 2));
}
