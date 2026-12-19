import { fetchBoundedArxivSections } from "./arxiv-sections.ts";
import type { VerificationEvidenceUnit } from "./evidence-verification.ts";

export type EnrichedMonitorEvidence = {
  source: "abstract" | "abstract_and_arxiv_html";
  units: VerificationEvidenceUnit[];
  sectionAnchors: string[];
};

/**
 * Enriches abstract verification evidence with live bounded arXiv HTML section excerpts
 * (Introduction / Method / Experiments / Limitations) in memory only.
 * Fail-closed: returns the unmodified abstract units when arXiv HTML is unavailable,
 * non-arXiv, timed out, or fails validation. Never persists full text.
 */
export async function enrichMonitorVerificationUnits(
  input: {
    baseUnits: VerificationEvidenceUnit[];
    url?: string | null;
    doi?: string | null;
    canonicalId?: string | null;
  },
  options: {
    timeoutMs?: number;
    maxSectionChars?: number;
    maxTotalChars?: number;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<EnrichedMonitorEvidence> {
  const sections = await fetchBoundedArxivSections(
    { url: input.url, doi: input.doi, canonicalId: input.canonicalId },
    {
      timeoutMs: options.timeoutMs ?? 2500,
      maxSectionChars: options.maxSectionChars ?? 900,
      maxTotalChars: options.maxTotalChars ?? 3000,
      fetchImpl: options.fetchImpl,
    },
  );
  if (!sections || !sections.sections.length) {
    return { source: "abstract", units: input.baseUnits, sectionAnchors: [] };
  }
  const idPrefix = input.canonicalId?.trim() || sections.arxivId;
  const liveUnits: VerificationEvidenceUnit[] = sections.sections.map((section) => ({
    id: `${idPrefix}:arxiv-html:${section.key}`,
    text: `${section.anchor} ${section.excerpt}`,
  }));
  return {
    source: "abstract_and_arxiv_html",
    units: [...input.baseUnits, ...liveUnits],
    sectionAnchors: sections.sections.map((section) => section.anchor),
  };
}
