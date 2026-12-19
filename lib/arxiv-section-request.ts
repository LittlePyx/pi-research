import { fetchExternalSource } from "./external-source-throttle";

// Share the existing arXiv HTML quota across article reading, Ask, scans and figures.
export function arxivSectionFetch(database: D1Database): typeof fetch {
  return (url, init) => fetchExternalSource(String(url), init ?? {}, {
    database, sourceKey: "arxiv-figure-html", maxRetries: 1,
    maxInlineWaitMs: 3100, successSpacingMs: 3000,
  });
}
