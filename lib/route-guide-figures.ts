import { figureDoi } from "./editorial-paper-figure.ts";
import { natureArticleUrl } from "./nature-paper-figure.ts";
import { figureArxivId, type PaperFigureLink, type PaperFigureResult } from "./paper-figure.ts";

const number = "(?:ED|S)?[1-9]\\d{0,2}[a-z]?";
const separator = "(?:[,，、–—−-]|\\band\\b|\\bto\\b|和|与|及|至|到)";
const reference = new RegExp(
  "(图|\\b(?:Supplementary\\s+|Extended Data\\s+)?Fig(?:ures?|s)?\\.?)\\s*(" + number +
  "(?:\\s*" + separator + "\\s*" + number + "(?![a-z0-9]))*)(?![a-z0-9])", "gi",
);
const citedNumber = /(?:(ED|S))?([1-9]\d{0,2})([a-z])?/gi;

export function guideFigureLabels(...texts: (string | undefined)[]): string[] {
  const labels = new Set<string>();
  for (const text of texts) {
    for (const [, marker, sequence] of (text || "").normalize("NFKC").matchAll(reference)) {
      let prefix = /^supplementary/i.test(marker) ? "S" : /^extended data/i.test(marker) ? "ED" : "";
      let previous = 0, end = 0;
      for (const match of sequence.matchAll(citedNumber)) {
        const next = Number(match[2]);
        const nextPrefix = match[1]?.toUpperCase() || prefix;
        const join = sequence.slice(end, match.index);
        if (previous && prefix === nextPrefix && /[–—−-]|\bto\b|至|到/i.test(join) && next - previous <= 20) {
          for (let n = previous + 1; n < next; n++) labels.add(prefix + n);
        }
        labels.add(nextPrefix + next);
        prefix = nextPrefix;
        previous = next;
        end = match.index + match[0].length;
      }
    }
  }
  return [...labels];
}

const verifiedLinks: Record<string, Record<string, string>> = {
  "10.1126/sciadv.adp6442": { "2": "https://pure.tudelft.nl/ws/portalfiles/portal/227592030/sciadv.adp6442.pdf#page=3" },
  "10.1038/s41567-024-02479-z": { "1": "https://arxiv.org/html/2308.08648v1#S2.F1" },
  "10.1038/s41586-024-07308-0": { "1": "https://arxiv.org/html/2309.00221v1#S0.F1" },
  "10.1038/s41566-026-01911-5": { "1": "https://arxiv.org/html/2508.17940v2#S0.F1" },
  "10.1364/opticaq.571619": {
    "2": "https://arxiv.org/html/2504.00802v1#S2.F2", "3": "https://arxiv.org/html/2504.00802v1#S2.F3",
  },
  "10.1103/2dl9-6t4n": { "1": "https://arxiv.org/html/2602.21483v1#S2.F1" },
  "10.1103/physreva.100.023849": { "1": "https://arxiv.org/html/1812.10077v2#S2.F1" },
};

export function guideFigureSource(label: string, doi: string | null, url: string, exact?: PaperFigureLink, allowAlternateEdition = true): string | undefined {
  if (exact) return exact.sourceUrl;
  const original = URL.parse(url);
  if (original?.protocol === "https:" && !original.username && !original.password &&
      /^(?:S|ED)?\d+$/.test(label) && new RegExp("(?:^|[.#])(?:F|Fig)" + label + "$", "i").test(original.hash)) return original.href;
  const canonicalDoi = figureDoi(doi, url);
  const verified = canonicalDoi && verifiedLinks[canonicalDoi]?.[label];
  if (verified && allowAlternateEdition) return verified;
  const nature = canonicalDoi && natureArticleUrl(canonicalDoi);
  if (nature && /^\d+$/.test(label)) return nature + "/figures/" + label;

  const source = URL.parse(url);
  const text = label.startsWith("ED") ? "Extended Data Figure " + label.slice(2) :
    label.startsWith("S") ? "Supplementary Figure " + label.slice(1) : "Figure " + label;
  const textAnchor = "#:~:text=" + encodeURIComponent(text) + "&text=" + encodeURIComponent(text.replace("Figure", "Fig."));
  const arxiv = figureArxivId(url, canonicalDoi);
  if (arxiv) return "https://arxiv.org/html/" + arxiv + textAnchor;
  if (!source || source.protocol !== "https:" || source.username || source.password) return undefined;
  if (source.hostname === "journals.aps.org" && /^\d+$/.test(label) &&
      /^\/[a-z][a-z0-9]+\/(?:abstract|article)\/10\.1103\/[^/]+\/?$/i.test(source.pathname)) {
    source.hash = "f" + label;
  } else if (source.pathname.endsWith(".pdf")) {
    source.hash = "search=" + encodeURIComponent('"' + text + '"');
  } else {
    source.hash = textAnchor;
  }
  return source.href;
}

export function guideOriginals(result?: PaperFigureResult | null) {
  return [result?.figure, ...(result?.moreFigures || [])].filter(figure => figure != null);
}
