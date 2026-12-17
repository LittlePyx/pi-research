import { catalogSource, normalizeSourceTitle } from "../../../lib/research-source-plan";
import { researchGapQuestion } from "../../../lib/research-gap-scope.mjs";
import { parseArxivAtom } from "../../../lib/discovery/arxiv";
import { parseDataCiteArxivRecords } from "../../../lib/discovery/datacite";
import { crossrefPublicationDate } from "../../../lib/discovery/crossref";
import { getDomainProfile } from "./domain-profiles";
import type {
  Candidate, CrossrefItem, DirectionDiscoverySignal, Horizon,
  OpenAlexWork, SemanticScholarPaper, SpaceRow,
} from "./types";

const DIRECTION_INTELLIGENCE_MAX_AGE_MS = 45 * 24 * 60 * 60 * 1000;
const PAPER_TYPES = new Set(["journal-article", "proceedings-article", "posted-content"]);
export const GENERIC_TERMS = new Set([
  "about", "after", "against", "analysis", "and", "applied", "are", "based", "between", "current", "for", "from", "into", "its", "modern",
  "new", "paper", "research", "study", "theory", "through", "toward", "towards", "under", "using", "via", "with", "work", "方向", "研究", "理论", "问题",
]);
const NON_PAPER_TITLES = /^(introduction|editorial|preface|foreword|contents|index)$/i;
const NON_PAPER_PHRASES = /(publication information|information for authors|instructions for authors|author information|table of contents|editorial board|front matter|back matter|issue information|journal masthead)/i;

export function databaseTime(value: string | null | undefined) {
  if (!value) return 0;
  return Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z");
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function dateBefore(now: Date, days: number) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function cleanText(value: string) {
  return value.replace(/<[^>]*>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

export function directionDiscoverySignal(value: string, updatedAt: string | null = null): DirectionDiscoverySignal | null {
  try {
    const parsed = JSON.parse(value || "{}") as Record<string, unknown>;
    const evidenceCanonicalIds = Array.isArray(parsed.evidenceCanonicalIds)
      ? parsed.evidenceCanonicalIds.map((item) => cleanText(String(item))).filter(Boolean).slice(0, 12)
      : [];
    const confidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0)));
    const updatedAtMs = updatedAt ? databaseTime(updatedAt) : 0;
    const isFresh = updatedAtMs > 0 && Date.now() - updatedAtMs <= DIRECTION_INTELLIGENCE_MAX_AGE_MS;
    if (confidence < 60 || !evidenceCanonicalIds.length || !isFresh) return null;
    const signal = {
      opportunityEn: cleanText(String(parsed.opportunityEn || "")).slice(0, 700),
      watchSignalEn: cleanText(String(parsed.watchSignalEn || "")).slice(0, 700),
      evidenceGapEn: researchGapQuestion(parsed.evidenceGapEn, parsed.gapSubjectEn, "en"),
      nextSearchQuery: cleanText(String(parsed.nextSearchQuery || "")).slice(0, 220),
      confidence,
      evidenceCanonicalIds,
      updatedAt: updatedAt!,
    };
    return signal.nextSearchQuery || signal.evidenceGapEn || signal.watchSignalEn || signal.opportunityEn ? signal : null;
  } catch {
    return null;
  }
}

export function publicationDate(item: CrossrefItem) {
  return crossrefPublicationDate(item);
}

export function parseVenues(value: string) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function parseResearchProblemHypotheses(value: string) {
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => item && typeof item === "object"
      && typeof item.id === "string" && typeof item.statement === "string"
      && typeof item.status === "string" && typeof item.updatedAt === "string"
      ? [{ id: item.id, statement: item.statement, status: item.status, updatedAt: item.updatedAt }] : []);
  } catch {
    return [];
  }
}

export function sanitizeRetiredFulltextCopy(value: string) {
  return value
    .replace(/并为\s*\d+\s*篇高潜力论文补强原文证据，/g, "并完成书目与摘要证据核对，")
    .replace(/全文证据门槛/g, "推荐证据核对门槛")
    .replace(/全文证据/g, "书目与摘要证据")
    .replace(/开放全文/g, "可核验来源")
    .replace(/full[- ]text evidence/gi, "verifiable evidence")
    .replace(/open full text/gi, "verifiable sources")
    .replace(/full[- ]text bar/gi, "bibliographic and abstract evidence bar");
}

export function parseSanitizedBriefList(value: string) {
  return parseVenues(value).map(sanitizeRetiredFulltextCopy);
}

export function normalizeVenue(value: string) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function focusTerms(space: SpaceRow) {
  return cleanText(`${space.description || space.name} ${space.memoryContext || ""}`)
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((term) => term.length >= 3 && !GENERIC_TERMS.has(term));
}

export function normalizedResearchText(value: string) {
  return ` ${cleanText(value).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
}

export function termMatchCount(haystack: string, terms: string[]) {
  return new Set(terms.filter((term) => haystack.includes(` ${term} `))).size;
}

export function relevanceSignals(title: string, space: SpaceRow, profileKey: string) {
  const haystack = normalizedResearchText(title);
  const focusedMatches = termMatchCount(haystack, focusTerms(space));
  const matchedKeywords = getDomainProfile(profileKey).keywords.filter((keyword) => {
    const normalized = normalizedResearchText(keyword).trim();
    return normalized.length >= 3 && haystack.includes(` ${normalized} `);
  });
  const strongProfileMatches = matchedKeywords.filter((keyword) => /[\s-]/.test(keyword.trim())).length;
  const singleProfileMatches = matchedKeywords.length - strongProfileMatches;
  return {
    focusedMatches,
    strongProfileMatches,
    singleProfileMatches,
    score: focusedMatches + strongProfileMatches * 3 + singleProfileMatches,
  };
}

export function isResearchPaper(title: string) {
  const normalized = cleanText(title);
  return normalized.length >= 12 && !NON_PAPER_TITLES.test(normalized) && !NON_PAPER_PHRASES.test(normalized);
}

export function isPriorityVenue(venue: string, priorityVenues: string[]) {
  const normalized = normalizeVenue(venue);
  if (!normalized) return false;
  return priorityVenues.some((priority) => {
    if (catalogSource(priority)) return normalizeSourceTitle(venue) === normalizeSourceTitle(priority);
    const target = normalizeVenue(priority);
    return target.length > 5 && (normalized.includes(target) || target.includes(normalized));
  });
}

export function scoreCandidate(candidate: Omit<Candidate, "qualityScore" | "priorityVenue">, priorityVenues: string[], now: Date) {
  const priorityVenue = isPriorityVenue(candidate.venue, priorityVenues);
  const published = candidate.publishedAt ? Date.parse(candidate.publishedAt) : now.getTime();
  const ageDays = Math.max(0, Math.round((now.getTime() - published) / (24 * 60 * 60 * 1000)));
  const relevance = Math.min(40, Math.log1p(candidate.relevanceScore) * 9);
  const citations = Math.min(70, Math.log1p(candidate.citationCount) * 13);
  let qualityScore: number;
  if (candidate.horizon === "days") {
    qualityScore = 115 - Math.min(55, ageDays * 3.5) + relevance * 0.45 + citations * 0.2 + (priorityVenue ? 18 : 0);
  } else if (candidate.horizon === "months") {
    qualityScore = 38 + Math.max(0, 28 - ageDays * 0.12) + relevance * 0.8 + citations * 0.65 + (priorityVenue ? 42 : 0);
  } else {
    qualityScore = 30 + relevance * 0.35 + citations + (priorityVenue ? 48 : 0) + (candidate.abstractText ? 8 : 0);
  }
  return { ...candidate, priorityVenue, qualityScore: Math.max(0, Math.round(qualityScore)) };
}

export async function titleFingerprint(title: string) {
  const normalized = title.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return "title:" + Array.from(new Uint8Array(digest)).map((value) => value.toString(16).padStart(2, "0")).join("");
}

export async function normalizeItem(item: CrossrefItem, horizon: Horizon): Promise<Omit<Candidate, "qualityScore" | "priorityVenue"> | null> {
  const title = cleanText(item.title?.[0] || "");
  if (!title || !PAPER_TYPES.has(item.type || "") || !isResearchPaper(title)) return null;
  const doi = item.DOI?.trim().toLowerCase() || null;
  const authors = (item.author || []).slice(0, 8).map((author) => {
    return cleanText(author.name || [author.given, author.family].filter(Boolean).join(" "));
  }).filter(Boolean).join(", ");
  const venue = cleanText(item["container-title"]?.[0] || "");
  return {
    canonicalId: doi ? "doi:" + doi : await titleFingerprint(title),
    doi,
    title,
    authors,
    venue,
    url: item.URL || (doi ? "https://doi.org/" + doi : ""),
    publishedAt: publicationDate(item),
    abstractText: cleanText(item.abstract || "").slice(0, 12000),
    horizon,
    citationCount: Math.max(0, Math.round(item["is-referenced-by-count"] || 0)),
    relevanceScore: Math.max(0, Math.round(item.score || 0)),
    source: "crossref",
    discoveryChannel: "topic",
    provenance: [],
  };
}

export async function normalizeSemanticScholarItem(item: SemanticScholarPaper, horizon: Horizon): Promise<Omit<Candidate, "qualityScore" | "priorityVenue"> | null> {
  const title = cleanText(item.title || "");
  if (!title || !isResearchPaper(title)) return null;
  const doi = item.externalIds?.DOI?.trim().toLocaleLowerCase() || null;
  const publishedAt = item.publicationDate || (item.year ? `${item.year}-01-01` : null);
  return {
    canonicalId: doi ? "doi:" + doi : await titleFingerprint(title),
    doi,
    title,
    authors: (item.authors || []).slice(0, 8).map((author) => cleanText(author.name || "")).filter(Boolean).join(", "),
    venue: cleanText(item.venue || ""),
    url: item.externalIds?.ArXiv ? "https://arxiv.org/abs/" + item.externalIds.ArXiv
      : item.url || (doi ? "https://doi.org/" + doi : ""),
    publishedAt,
    abstractText: cleanText(item.abstract || "").slice(0, 12000),
    horizon,
    citationCount: Math.max(0, Math.round(item.citationCount || 0)),
    relevanceScore: 0,
    source: "semantic_scholar",
    discoveryChannel: "semantic",
    provenance: [],
  };
}

export function openAlexAbstract(index: Record<string, number[]> | null | undefined) {
  if (!index) return "";
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(index)) for (const position of positions) words.push([position, word]);
  return cleanText(words.sort((left, right) => left[0] - right[0]).map((entry) => entry[1]).join(" ")).slice(0, 12000);
}

export async function normalizeOpenAlexItem(item: OpenAlexWork, horizon: Horizon): Promise<Omit<Candidate, "qualityScore" | "priorityVenue"> | null> {
  const title = cleanText(item.display_name || item.title || "");
  if (!title || !isResearchPaper(title)) return null;
  const doi = item.doi?.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim().toLocaleLowerCase() || null;
  return {
    canonicalId: doi ? "doi:" + doi : await titleFingerprint(title),
    doi,
    title,
    authors: (item.authorships || []).slice(0, 8).map((authorship) => cleanText(authorship.author?.display_name || "")).filter(Boolean).join(", "),
    venue: cleanText(item.primary_location?.source?.display_name || ""),
    url: item.primary_location?.landing_page_url || item.doi || item.id || "",
    publishedAt: item.publication_date || null,
    abstractText: openAlexAbstract(item.abstract_inverted_index),
    horizon,
    citationCount: Math.max(0, Math.round(item.cited_by_count || 0)),
    relevanceScore: Math.max(0, Math.round(item.relevance_score || 0)),
    source: "openalex",
    discoveryChannel: "semantic",
    provenance: [],
  };
}

export async function normalizeArxivItem(item: ReturnType<typeof parseArxivAtom>[number], horizon: Horizon): Promise<Omit<Candidate, "qualityScore" | "priorityVenue"> | null> {
  const title = cleanText(item.title);
  if (!title || !isResearchPaper(title)) return null;
  const doi = item.doi?.trim().toLocaleLowerCase() || null;
  return {
    canonicalId: doi ? "doi:" + doi : "arxiv:" + item.arxivId.toLocaleLowerCase(),
    doi,
    title,
    authors: item.authors.slice(0, 8).map(cleanText).filter(Boolean).join(", "),
    venue: item.primaryCategory ? `arXiv · ${item.primaryCategory}` : "arXiv",
    url: item.url || `https://arxiv.org/abs/${item.arxivId}`,
    publishedAt: item.publishedAt,
    abstractText: cleanText(item.abstract).slice(0, 12000),
    horizon,
    citationCount: 0,
    relevanceScore: 0,
    source: "arxiv",
    discoveryChannel: "preprint",
    provenance: [],
  };
}

export async function normalizeDataCiteArxivItem(item: ReturnType<typeof parseDataCiteArxivRecords>[number], horizon: Horizon): Promise<Omit<Candidate, "qualityScore" | "priorityVenue"> | null> {
  const title = cleanText(item.title);
  if (!title || !isResearchPaper(title) || !item.abstract.trim()) return null;
  const doi = item.publishedDoi?.trim().toLocaleLowerCase() || null;
  return {
    canonicalId: doi ? "doi:" + doi : "arxiv:" + item.arxivId.toLocaleLowerCase(),
    doi,
    title,
    authors: item.authors.slice(0, 8).map(cleanText).filter(Boolean).join(", "),
    venue: item.primaryCategory ? `arXiv · ${item.primaryCategory}` : "arXiv",
    url: item.url || `https://arxiv.org/abs/${item.arxivId}`,
    publishedAt: item.publishedAt,
    abstractText: cleanText(item.abstract).slice(0, 12000),
    horizon,
    citationCount: item.citationCount,
    relevanceScore: 0,
    source: "datacite",
    discoveryChannel: "preprint",
    provenance: [],
  };
}

export function asciiOnly(value: string) {
  return Array.from(value).every((character) => (character.codePointAt(0) || 0) <= 127);
}

export function rotatedSlice(items: string[], round: number, size: number) {
  if (!items.length) return [];
  const start = (round * size) % items.length;
  return Array.from({ length: Math.min(size, items.length) }, (_, index) => items[(start + index) % items.length]);
}
