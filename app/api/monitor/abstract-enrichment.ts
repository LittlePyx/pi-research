import { recoverPaperAbstract } from "../../../lib/abstract-recovery";
import { arxivIdFromUrl } from "../../../lib/discovery/arxiv";
import { fetchExternalSource } from "../../../lib/external-source-throttle";
import { fetchSemanticScholar } from "../../../lib/semantic-scholar";
import { cleanText, openAlexAbstract } from "./candidate-normalization";
import type { Candidate, OpenAlexResponse, SemanticScholarPaper } from "./types";

const MONITOR_SEMANTIC_SCHOLAR_DAILY_LIMIT = 90;

export function monitorSemanticScholarFetch(database: D1Database, spaceId: string, endpoint: URL, init: RequestInit, scopeKey: string) {
  return fetchSemanticScholar(endpoint, init, {
    database,
    spaceId,
    scopeKey,
    feature: "monitor",
    featureDailyLimit: MONITOR_SEMANTIC_SCHOLAR_DAILY_LIMIT,
    maxRetries: 1,
  });
}

export function semanticScholarIdentifier(candidate: Candidate) {
  if (candidate.doi) return `DOI:${candidate.doi}`;
  const arxivId = candidate.canonicalId.startsWith("arxiv:")
    ? candidate.canonicalId.slice("arxiv:".length)
    : arxivIdFromUrl(candidate.url);
  return arxivId ? `ARXIV:${arxivId}` : "";
}

export async function fetchSemanticScholarAbstracts(database: D1Database, spaceId: string, candidates: Candidate[]) {
  const identified = candidates.map((candidate) => ({ candidate, identifier: semanticScholarIdentifier(candidate) }))
    .filter((entry) => Boolean(entry.identifier));
  const abstracts = new Map<string, string>();
  if (!identified.length) return abstracts;
  try {
    const endpoint = new URL("https://api.semanticscholar.org/graph/v1/paper/batch");
    endpoint.searchParams.set("fields", "paperId,externalIds,abstract");
    const response = await monitorSemanticScholarFetch(database, spaceId, endpoint, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
      body: JSON.stringify({ ids: identified.map((entry) => entry.identifier) }),
      signal: AbortSignal.timeout(18_000),
    }, `abstracts:${identified.length}`);
    if (!response.ok) return abstracts;
    const records = await response.json() as Array<SemanticScholarPaper | null>;
    records.forEach((record, index) => {
      const abstractText = cleanText(record?.abstract || "").slice(0, 12000);
      if (abstractText && identified[index]) abstracts.set(identified[index].candidate.canonicalId, abstractText);
    });
  } catch {
    // OpenAlex is attempted below for unresolved DOI records.
  }
  return abstracts;
}

export async function fetchOpenAlexAbstracts(database: D1Database, candidates: Candidate[]) {
  const byDoi = new Map(candidates.filter((candidate) => candidate.doi).map((candidate) => [candidate.doi!.toLocaleLowerCase(), candidate]));
  const abstracts = new Map<string, string>();
  const dois = Array.from(byDoi.keys());
  const chunks = Array.from({ length: Math.ceil(dois.length / 20) }, (_, index) => dois.slice(index * 20, (index + 1) * 20));
  await Promise.all(chunks.map(async (chunk) => {
    if (!chunk.length) return;
    try {
      const endpoint = new URL("https://api.openalex.org/works");
      endpoint.searchParams.set("filter", `doi:${chunk.map((doi) => `https://doi.org/${doi}`).join("|")}`);
      endpoint.searchParams.set("select", "doi,abstract_inverted_index");
      endpoint.searchParams.set("per-page", String(chunk.length));
      endpoint.searchParams.set("mailto", "pi-research@qiudao-pika.chatgpt.site");
      const response = await fetchExternalSource(endpoint, {
        headers: { Accept: "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
        signal: AbortSignal.timeout(15_000),
      }, { database, sourceKey: "openalex" });
      if (!response.ok) return;
      const data = await response.json() as OpenAlexResponse;
      for (const item of data.results || []) {
        const doi = item.doi?.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim().toLocaleLowerCase();
        const candidate = doi ? byDoi.get(doi) : null;
        const abstractText = openAlexAbstract(item.abstract_inverted_index);
        if (candidate && abstractText) abstracts.set(candidate.canonicalId, abstractText);
      }
    } catch {
      // Missing enrichment evidence is handled by the downstream evidence gate.
    }
  }));
  return abstracts;
}

export async function fetchCrossrefAbstracts(database: D1Database, candidates: Candidate[]) {
  const abstracts = new Map<string, string>();
  // One deadline for the whole fallback, not a fresh timeout for every DOI.
  // All requests still use the shared source cooldown and lease.
  const signal = AbortSignal.timeout(15_000);
  for (const candidate of candidates) {
    if (signal.aborted) break;
    const doi = candidate.doi?.trim().toLocaleLowerCase();
    if (!doi) continue;
    try {
      const response = await fetchExternalSource(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
        headers: { Accept: "application/json", "User-Agent": "PiResearch/1.0 (mailto:pi-research@qiudao-pika.chatgpt.site)" },
        signal,
      }, { database, sourceKey: "crossref", maxRetries: 1 });
      if (!response.ok) {
        if (response.status === 404) continue;
        break;
      }
      const data = await response.json() as { message?: { DOI?: string; abstract?: string } };
      if (data.message?.DOI?.trim().toLocaleLowerCase() !== doi) continue;
      const abstractText = cleanText(data.message.abstract || "").slice(0, 12000);
      if (abstractText) abstracts.set(candidate.canonicalId, abstractText);
    } catch {
      // A shared source outage must not erase successful earlier DOI lookups.
      break;
    }
  }
  return abstracts;
}

export async function enrichDeepReviewAbstracts(database: D1Database, spaceId: string, candidates: Candidate[]) {
  const missing = candidates.filter((candidate) => candidate.abstractText.trim().length < 400);
  if (!missing.length) return { requested: 0, enriched: 0 };
  const abstracts = await fetchSemanticScholarAbstracts(database, spaceId, missing);
  const unresolved = missing.filter((candidate) => (abstracts.get(candidate.canonicalId)?.trim().length || 0) < 400 && candidate.doi);
  const openAlexAbstracts = await fetchOpenAlexAbstracts(database, unresolved);
  const mergeAbstracts = (incoming: Map<string, string>) => {
    for (const [canonicalId, abstractText] of incoming) {
      if (abstractText.trim().length > (abstracts.get(canonicalId)?.trim().length || 0)) abstracts.set(canonicalId, abstractText);
    }
  };
  mergeAbstracts(openAlexAbstracts);
  const crossrefMissing = missing.filter((candidate) => (abstracts.get(candidate.canonicalId)?.trim().length || 0) < 400 && candidate.doi);
  if (crossrefMissing.length) mergeAbstracts(await fetchCrossrefAbstracts(database, crossrefMissing));
  const statements = Array.from(abstracts.entries()).map(([canonicalId, abstractText]) => database.prepare(
    `UPDATE paper_insights SET abstract_text = CASE WHEN length(?) > length(abstract_text) THEN ? ELSE abstract_text END,
     updated_at = CURRENT_TIMESTAMP WHERE space_id = ? AND paper_id = (
       SELECT id FROM monitored_papers WHERE space_id = ? AND canonical_id = ? LIMIT 1
     )`,
  ).bind(abstractText, abstractText, spaceId, spaceId, canonicalId));
  for (let start = 0; start < statements.length; start += 70) await database.batch(statements.slice(start, start + 70));
  let recovered = 0;
  for (const candidate of missing.filter(item => (abstracts.get(item.canonicalId)?.length || 0) < 400).slice(0, 1)) {
    const row = await database.prepare("SELECT id FROM monitored_papers WHERE space_id=? AND canonical_id=? LIMIT 1").bind(spaceId, candidate.canonicalId).first<{ id: string }>();
    if (row && (await recoverPaperAbstract(database, spaceId, row.id, true))?.status === "found") recovered++;
  }
  return { requested: missing.length, enriched: abstracts.size + recovered };
}

