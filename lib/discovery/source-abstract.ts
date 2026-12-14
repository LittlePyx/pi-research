import { publicationText } from "../publication-text.ts";
import { isAbstractPlaceholder, isPossiblyTruncatedAbstract } from "../abstract-integrity.ts";

// An index is a transcription, not a bag of words. Closing a gap or choosing
// between two words in the same position can change a result or its negation.
// A damaged record can still use the normal DOI-based recovery path.
export function openAlexTokens(index: Record<string, number[]> | null | undefined): string {
  if (!index || typeof index !== "object" || Array.isArray(index)) return "";
  const words: string[] = [];
  let count = 0, length = 0;
  for (const [word, positions] of Object.entries(index)) {
    if (!word.trim() || !Array.isArray(positions) || !positions.length) return "";
    for (const position of positions) {
      if (!Number.isInteger(position) || position < 0 || position >= 10000 || words[position] !== undefined) return "";
      length += word.length + 1;
      if (length > 120000) return "";
      words[position] = word;
      count++;
    }
  }
  return count === words.length ? words.join(" ") : "";
}

// Keep a complete source for both the independent auditor and the shared
// monitor queue. Never turn a display-length excerpt into a source abstract.
export function completeSourceAbstract(raw: string | null | undefined): string {
  const text = typeof raw === "string" ? publicationText(raw) : "";
  return text.length < 12000 && !isPossiblyTruncatedAbstract(text) && !isAbstractPlaceholder(text) ? text : "";
}
