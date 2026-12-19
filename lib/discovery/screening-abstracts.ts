import { reviewableAbstract } from "./abstract-audit.ts";

const omission = " […] ";
const excerptLength = 1400 + omission.length + 800;

function excerpt(text: string) {
  if (text.length <= 2200) return text;
  const head = text.slice(0, 1400).replace(/[\uD800-\uDBFF]$/, "");
  const tail = text.slice(-800).replace(/^[\uDC00-\uDFFF]/, "");
  return head + omission + tail;
}

// Reuse unused space in the original request. Limit extra abstract text to
// 20% even when many records are short. These are characters, not tokens.
function spare(texts: string[]) {
  const used = texts.reduce((sum, text) => sum + text.length, 0);
  return Math.min(excerptLength * texts.length - used, Math.floor(used / 5));
}

export function screeningAbstracts(papers: readonly {abstractText: string}[], fast: boolean) {
  const abstracts = papers.map(paper => excerpt(paper.abstractText));
  let remaining = spare(abstracts);
  // A fast timeout can retry the first half. Its excerpts must still fit
  // that smaller request without losing a condition shown on the first try.
  const retryCount = fast ? Math.ceil(papers.length / 2) : 0;
  let retryRemaining = spare(abstracts.slice(0, retryCount));
  const options = papers.flatMap(({abstractText}, index) => {
    if (abstractText.length <= 2200 || abstractText.length >= 12000 || !reviewableAbstract(abstractText)) return [];
    return [{index, extra: abstractText.length - abstracts[index].length}];
  });

  // Finish as many abstracts as possible. Never replace one excerpt with
  // a different partial passage, reorder papers or alter the source record.
  options.sort((a, b) => a.extra - b.extra);
  for (const {index, extra} of options) {
    if (extra > remaining || (index < retryCount && extra > retryRemaining)) continue;
    abstracts[index] = papers[index].abstractText;
    remaining -= extra;
    if (index < retryCount) retryRemaining -= extra;
  }
  return abstracts;
}
