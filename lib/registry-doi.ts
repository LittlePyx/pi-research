export function normalizePublicationDoi(value?: string | null) {
  const doi = value?.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "").toLowerCase();
  return doi && /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

export function preprintDoi(doi: string | null | undefined) {
  return /^(?:10\.48550\/arxiv\.|10\.1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d+|\d{5,7})(?:v\d+)?$|10\.2139\/ssrn\.|10\.21203\/rs\.)/i.test(doi || "");
}

