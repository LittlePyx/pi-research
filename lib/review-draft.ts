import { recommendationDraftMissingFields } from "./recommendation-draft.mjs";
import { inferModelScoreScale, normalizeModelScore } from "./discovery/model-score.ts";

type Draft = {
  canonicalId?: string;
  isPaper?: boolean;
  recommended?: boolean;
  relevanceScore?: number;
  qualityScore?: number;
};

export class ReviewDraftError extends Error {
  retryHint: string;
  progress: string;

  constructor(reason: "format" | "records" | "fields", missing: string[] = []) {
    super(reason === "fields" ? "DeepSeek returned an incomplete recommended review" :
      reason === "records" ? "DeepSeek did not review each candidate exactly once" : "DeepSeek returned malformed review JSON");
    // Never copy a model response, identifier or parser exception into a new prompt.
    this.retryHint = reason === "fields"
      ? "Fix incomplete fields for record numbers in input order: " + missing.join(" / ") + ". Do not fill gaps with unsupported claims."
      : reason === "records" ? "Return exactly one review per supplied canonicalId, with no duplicates or other IDs."
      : "The previous response was not usable JSON. Return the full reviews array and no other text.";
    this.progress = reason === "fields" ? "解读缺少必要内容，正在重新核对这篇论文" :
      reason === "records" ? "评审结果与论文未能一一对应，正在重新核对" : "评审格式有误，正在重试这篇论文";
  }
}

function parseContent(content: unknown): unknown {
  if (typeof content !== "string") throw new ReviewDraftError("format");
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* Report a fixed message below. */ }
    }
    throw new ReviewDraftError("format");
  }
}

// Check identity before inferring a score scale. Even an unrelated extra row
// could otherwise change how a fractional score is interpreted.
export function readDraftReviews<T extends Draft>(content: unknown, ids: string[], threshold: number) {
  const data = parseContent(content) as {reviews?: T[]} | null;
  if (!Array.isArray(data?.reviews)) throw new ReviewDraftError("format");
  const byId = new Map<string,T>();
  for (const item of data.reviews) {
    const id = item?.canonicalId;
    if (!id || !ids.includes(id) || byId.has(id)) throw new ReviewDraftError("records");
    if (typeof item.isPaper !== "boolean" || typeof item.recommended !== "boolean") throw new ReviewDraftError("format");
    byId.set(id, item);
  }
  if (byId.size !== ids.length) throw new ReviewDraftError("records");
  const reviews = ids.map(id => byId.get(id)!);
  const scale = inferModelScoreScale(reviews);
  const incomplete: string[] = [];
  reviews.forEach((item, index) => {
    if (!item.isPaper || !item.recommended || normalizeModelScore(item.relevanceScore, scale) < threshold ||
        normalizeModelScore(item.qualityScore, scale) < 65) return;
    const fields = recommendationDraftMissingFields(item);
    if (fields.length) incomplete.push((index + 1) + " (" + fields.join(", ") + ")");
  });
  if (incomplete.length) throw new ReviewDraftError("fields", incomplete);
  return {reviews, scale};
}
