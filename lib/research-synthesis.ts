import { scopedSynthesisGap } from "./research-gap-scope.mjs";

export type ResearchSynthesisKind = "consensus" | "disagreement" | "qualification" | "method_lineage" | "evidence_gap";

type SynthesisReviewCheck = { id: string; verdict: "supported" | "unsupported"; reason: string };

export function synthesisReviewIds(statementCount: number) {
  return ["question", "overview", "changeSummary", "nextSearchQuery", ...Array.from({ length: statementCount }, (_, i) => `statement:${i}`)];
}

/** A usable audit uniquely covers every field and agrees with its own overall verdict. */
export function readSynthesisReview(raw: unknown, statementCount: number) {
  const review = raw as { verdict?: unknown; checks?: unknown } | null;
  const expected = new Set(synthesisReviewIds(statementCount));
  if (!Array.isArray(review?.checks) || review.checks.length !== expected.size) return null;
  const rejected: SynthesisReviewCheck[] = [];
  for (const check of review.checks as Array<Partial<SynthesisReviewCheck> | null>) {
    if (!check || typeof check.id !== "string" || !expected.delete(check.id)) return null;
    if (check.verdict === "unsupported") {
      rejected.push({ id: check.id, verdict: check.verdict, reason: typeof check.reason === "string" ? check.reason.slice(0, 280) : "" });
    } else if (check.verdict !== "supported") return null;
  }
  if (review.verdict !== (rejected.length ? "unsupported" : "supported")) return null;
  return { rejected };
}

export function validateSynthesisReview(raw: unknown, statementCount: number) {
  const review = readSynthesisReview(raw, statementCount);
  if (!review) throw new Error("Source review returned an incomplete result");
  if (review.rejected.length) {
    throw new Error("Synthesis did not pass independent evidence review: " + review.rejected.map(check => check.id).join(", "));
  }
}

export type ResearchSynthesisSourceClaim = {
  claimId: string;
  paperId: string;
  evidenceLevel: "metadata" | "abstract" | "fulltext";
  textHash: string;
};

export type ResearchSynthesisStatementDraft = {
  kind?: unknown;
  titleZh?: unknown;
  titleEn?: unknown;
  textZh?: unknown;
  textEn?: unknown;
  confidence?: unknown;
  sourceClaimIds?: unknown;
};

export type SanitizedResearchSynthesisStatement = {
  kind: ResearchSynthesisKind;
  titleZh: string;
  titleEn: string;
  textZh: string;
  textEn: string;
  confidence: number;
  sourceClaimIds: string[];
  sourcePaperIds: string[];
};

type SynthesisDraft = {
  questionZh: string; questionEn: string; overviewZh: string; overviewEn: string;
  changeSummaryZh: string; changeSummaryEn: string; nextSearchQuery: string;
  statements: SanitizedResearchSynthesisStatement[];
};

/** Keep only text individually approved in this exact draft's complete bilingual audit. */
export function publishableSynthesis(draft: SynthesisDraft, rawReview: unknown): SynthesisDraft {
  const review = readSynthesisReview(rawReview, draft.statements.length);
  if (!review) throw new Error("Source review returned an incomplete result");
  const blocked = new Set(review.rejected.map(item => item.id));
  const statements = draft.statements.filter((_, i) => !blocked.has(`statement:${i}`));
  const lead = statements.find(statement => statement.kind !== "evidence_gap");
  if (statements.length < 2 || new Set(statements.flatMap(s => s.sourcePaperIds)).size < 2 || !lead) {
    if (review.rejected.length) {
      const issues = review.rejected.map(item => item.id).join(", ");
      const detail = review.rejected.find(item => item.reason.trim());
      const note = detail ? "\n" + detail.id + " — " + detail.reason.replace(/\s+/g," ").trim() : "";
      throw new Error("Synthesis did not pass independent evidence review: " + issues + note);
    }
    throw new Error("Pi did not produce enough traceable cross-paper statements");
  }
  if (!blocked.size) return draft;
  const narrowed = statements.length !== draft.statements.length;
  const replaceOverview = narrowed || blocked.has("overview");
  // Dropping a finding invalidates dependent prose and discovery instructions.
  // Reuse a reviewed sentence verbatim, without introducing a new summary claim.
  return { ...draft, statements, questionZh:"", questionEn:"",
    overviewZh:replaceOverview ? lead.textZh : draft.overviewZh,
    overviewEn:replaceOverview ? lead.textEn : draft.overviewEn,
    changeSummaryZh:narrowed || replaceOverview || blocked.has("changeSummary") ? "" : draft.changeSummaryZh,
    changeSummaryEn:narrowed || replaceOverview || blocked.has("changeSummary") ? "" : draft.changeSummaryEn,
    nextSearchQuery:narrowed || blocked.has("nextSearchQuery") ? "" : draft.nextSearchQuery,
  };
}

const KINDS = new Set<ResearchSynthesisKind>(["consensus", "disagreement", "qualification", "method_lineage", "evidence_gap"]);

function clean(value: unknown, limit: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
}

function score(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(100, Math.round(parsed))) : 0;
}

export async function researchSynthesisInputRevision(claims: ResearchSynthesisSourceClaim[]) {
  const stable = [...claims]
    .sort((left, right) => left.claimId.localeCompare(right.claimId))
    .map((claim) => [claim.claimId, claim.paperId, claim.evidenceLevel, claim.textHash]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(stable)));
  return Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}

export function sanitizeResearchSynthesisStatements(
  drafts: ResearchSynthesisStatementDraft[],
  claimSources: Map<string, { paperId: string; evidenceLevel: "metadata" | "abstract" | "fulltext" }>,
) {
  const output: SanitizedResearchSynthesisStatement[] = [];
  for (const draft of drafts.slice(0, 10)) {
    const kind = clean(draft.kind, 40) as ResearchSynthesisKind;
    if (!KINDS.has(kind)) continue;
    // Subsetting an invalid citation list can change what a finding asserts.
    // Discard the affected finding before independent review.
    if (!Array.isArray(draft.sourceClaimIds) || !draft.sourceClaimIds.length || !draft.sourceClaimIds.every(
      id => typeof id === "string" && id.trim() && claimSources.has(id) && claimSources.get(id)?.evidenceLevel !== "metadata",
    )) continue;
    const sourceClaimIds = Array.from(new Set<string>(draft.sourceClaimIds));
    if (sourceClaimIds.length > 8) continue;
    const sourcePaperIds = Array.from(new Set(sourceClaimIds.map((id) => claimSources.get(id)!.paperId)));
    if ((kind === "consensus" || kind === "disagreement" || kind === "method_lineage") && sourcePaperIds.length < 2) continue;
    const titleZh = clean(draft.titleZh, 120);
    const titleEn = clean(draft.titleEn, 180);
    const textZh = clean(draft.textZh, 700);
    const textEn = clean(draft.textEn, 950);
    if (!titleZh || !titleEn || !textZh || !textEn) continue;
    const fulltextCount = sourceClaimIds.filter((id) => claimSources.get(id)?.evidenceLevel === "fulltext").length;
    const cap = fulltextCount >= 2 ? 92 : fulltextCount === 1 ? 78 : 64;
    output.push(scopedSynthesisGap({
      kind,
      titleZh,
      titleEn,
      textZh,
      textEn,
      confidence: Math.min(score(draft.confidence), kind === "evidence_gap" ? Math.min(cap, 80) : cap),
      sourceClaimIds,
      sourcePaperIds,
    }));
  }
  return output;
}

export function primaryResearchSynthesisGap<T extends { kind: ResearchSynthesisKind; confidence: number }>(statements: T[]) {
  return statements.filter((statement) => statement.kind === "evidence_gap")
    .sort((left, right) => right.confidence - left.confidence)[0] || null;
}

export function researchSynthesisDiscoveryQuery(value: unknown, statements: Array<{ kind: ResearchSynthesisKind; confidence: number }>) {
  const query = clean(value, 220);
  if (!primaryResearchSynthesisGap(statements)) return "";
  return /^[\x20-\x7E]{4,220}$/.test(query) && !/\b(?:AND|OR|NOT)\b/.test(query) ? query : "";
}
