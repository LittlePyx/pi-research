import { publicationText } from "./publication-text.ts";
import { guideFigureLabels } from "./route-guide-figures.ts";

type Evidence = { paperId: string; sourceUrl: string; evidenceQuote: string; evidenceLevel: string; locator: string };
export type EvidenceFigure = { label: string; sourceUrl: string; cue?: string; linkOnly?: boolean };

function figureLabels(...texts: string[]) {
  return guideFigureLabels(...texts.map(text => text.replace(/(?:补充(?:材料)?图|附图)\s*/g, "Supplementary Fig. ")
    .replace(/(?:扩展数据图|Extended Data 图)\s*/gi, "Extended Data Fig. ")));
}

export function excerptFigures(source: Evidence, zh: boolean): EvidenceFigure[] {
  if (!source.evidenceQuote || source.evidenceLevel === "metadata" || !/^https:\/\//i.test(source.sourceUrl)) return [];
  const quote = publicationText(source.evidenceQuote);
  const labels = figureLabels(source.locator || "", quote);
  if (labels.length) return labels.map(label => ({ label, sourceUrl: source.sourceUrl }));
  // These two passages refer to the published deployment and stability plots.
  if (!/^https:\/\/(?:(?:www\.)?nature\.com\/articles\/s41467-022-33919-0|doi\.org\/10\.1038\/s41467-022-33919-0|pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC9576737)(?:[/?#]|$)/i.test(source.sourceUrl)) return [];
  const refs: EvidenceFigure[] = [];
  if (/\b129\s*(?:km|kilo)|\b129\s*(?:and|\+)\s*119\s*km/i.test(quote) && /\b119\s*(?:km|kilo)/i.test(quote)) {
    refs.push({label: "1", sourceUrl: source.sourceUrl, cue: zh ? "从光源向两端看，分别找到 129 公里和 119 公里的链路。" : "Trace the 129 km and 119 km links from the source to the receivers."});
  }
  if (/stable\s+detected\s+pair\s+rates\b.{0,25}\bover\s+110\s*h\b/i.test(quote)) {
    refs.push({label: "2", sourceUrl: source.sourceUrl, cue: zh ? "核对 110 小时运行记录。图中采用 114 ps 符合窗，计数约为每秒 7.7 次。" : "Check the 110-hour run. The figure uses a 114 ps coincidence window and shows around 7.7 counts per second."});
  }
  return refs;
}

export function findingFigure<T extends Evidence>(sources: T[], title: string, text: string, zh: boolean) {
  const mentioned = figureLabels(title || "", text || "");
  const candidates = sources.flatMap(source => {
    const refs = excerptFigures(source, zh);
    return refs.filter(ref => mentioned.length ? mentioned.includes(ref.label) : refs.length === 1)
      .map(ref => ({source, ref}));
  });
  // A bare figure number cannot resolve two different papers that both have that number.
  for (const label of mentioned) {
    const group = candidates.filter(entry => entry.ref.label === label);
    if (new Set(group.map(entry => entry.source.paperId)).size === 1) return group[0];
  }
  if (!mentioned.length) return candidates.find(entry => entry.ref.cue) || candidates[0];
  // The finding names a figure but the saved passage has no figure locator.
  // Offer the reader a place to check it only if the paper and edition are unambiguous.
  const first = sources[0];
  if (!candidates.length && first && /^https:\/\//i.test(first.sourceUrl) &&
      sources.every(source => source.paperId === first.paperId && source.sourceUrl === first.sourceUrl &&
        source.evidenceLevel !== "metadata" && source.evidenceQuote && !excerptFigures(source, zh).length)) {
    return {source: first, ref: {label: mentioned[0], sourceUrl: first.sourceUrl, linkOnly: true} as EvidenceFigure};
  }
}
