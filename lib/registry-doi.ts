export function normalizePublicationDoi(value?: string | null) {
  const doi = value?.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "").toLowerCase();
  return doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

// Keep the deposit DOI and each version DOI distinct. This only identifies
// the repository, never an equivalence or a related journal publication.
export function techRxivDoi(doi: string | null | undefined) {
  return /^10\.36227\/techrxiv\.[1-9]\d*(?:\.v[1-9]\d*)?$/i.test(doi || "");
}

// An old aggregator entry may copy this DOI into both fields. Preserve
// an independently linked formal edition when it has a different DOI.
export function primaryTechRxivDoi(paper?:{doi?:string|null; journalDoi?:string|null}|null) {
  const doi=normalizePublicationDoi(paper?.doi);
  if (!techRxivDoi(doi)) return null;
  const journal=normalizePublicationDoi(paper?.journalDoi);
  return !journal || techRxivDoi(journal) ? doi : null;
}

export function preprintDoi(doi: string | null | undefined) {
  return techRxivDoi(doi) || /^(?:10\.48550\/arxiv\.|10\.1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d+|\d{5,7})(?:v\d+)?$|10\.2139\/ssrn\.|10\.21203\/rs\.)/i.test(doi || "");
}

