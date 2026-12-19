import { discoveryCalibrationSignals, domainPriority } from "./domain-coverage.mjs";
import {
  DISCOVERY_BENCHMARK_GATES,
  DISCOVERY_BENCHMARK_VERSION,
  DISCOVERY_GOLD_SETS,
  discoveryGoldSet,
} from "../../benchmarks/discovery-gold.mjs";

const DASHES = /[\u2010-\u2015\u2212]/g;
const QUOTES = /[\u2018\u2019\u201c\u201d]/g;

export function normalizeBenchmarkText(value) {
  return String(value || "")
    .normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(DASHES, "-")
    .replace(QUOTES, "'")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleTokens(value) {
  return new Set(normalizeBenchmarkText(value).split(" ").filter((token) => token.length > 1));
}

export function benchmarkTitleSimilarity(left, right) {
  const leftNormalized = normalizeBenchmarkText(left);
  const rightNormalized = normalizeBenchmarkText(right);
  if (!leftNormalized || !rightNormalized) return 0;
  if (leftNormalized === rightNormalized) return 1;
  const leftTokens = titleTokens(leftNormalized);
  const rightTokens = titleTokens(rightNormalized);
  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  const containment = intersection / Math.max(1, Math.min(leftTokens.size, rightTokens.size));
  const jaccard = intersection / Math.max(1, union);
  return Math.min(1, containment * 0.65 + jaccard * 0.35);
}

function normalizedDoi(value) {
  return String(value || "").trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, "");
}

// Similarity is useful for diagnosis, but cannot establish identity. A DOI
// conflict wins even when different articles have exactly the same title.
export function benchmarkMatch(target, candidate) {
  const known = normalizedDoi(target?.doi);
  const other = normalizedDoi(candidate?.doi);
  if (known && other) return known === other ? "doi" : "none";
  const title = normalizeBenchmarkText(candidate?.title);
  return title && [target?.title, ...target?.aliases || []].some((text) =>
    normalizeBenchmarkText(text) === title) ? "title" : "none";
}

export function buildBenchmarkReplayRecords(profileKey, { stress = false } = {}) {
  const benchmark = discoveryGoldSet(profileKey);
  if (!benchmark) return [];
  // Do not construct abstracts from topic words or annotators' explanations.
  // The stress-only option preserves the legacy adversarial source ranking.
  return [
    ...benchmark.positives.map(({ title, venue, doi, facet }, index) => ({
      title, doi, venue, expected: "relevant", expectedFacet: facet, sourceScore: stress ? 70 - index : 0,
    })),
    ...benchmark.hardNegatives.map(({ title, venue, doi }, index) => ({
      title, doi, venue, expected: "wrong_type", sourceScore: stress ? 96 - index : 0,
    })),
  ].sort((left, right) => left.doi.localeCompare(right.doi));
}

export function rankBenchmarkRecords(profileKey, records) {
  return records.map((record) => {
    const { title, abstract, abstractText, venue, sourceScore } = record;
    const signals = discoveryCalibrationSignals(profileKey, { title, abstract, abstractText, venue });
    const score = domainPriority(Number.isFinite(sourceScore) ? sourceScore : 0, signals);
    return { ...record, benchmarkSignals: signals, benchmarkScore: score };
  }).sort((a, b) => b.benchmarkScore - a.benchmarkScore ||
    normalizeBenchmarkText(a.title).localeCompare(normalizeBenchmarkText(b.title)) ||
    normalizedDoi(a.doi).localeCompare(normalizedDoi(b.doi)));
}

export function evaluateDiscoveryRanking(profileKey, records, options = {}) {
  const benchmark = discoveryGoldSet(profileKey);
  if (!benchmark) throw new Error("Unknown discovery benchmark profile: " + profileKey);
  const k = options.k ?? 10;
  if (!Number.isSafeInteger(k) || k < 1) throw new RangeError("k must be a positive integer");
  const ranked = rankBenchmarkRecords(profileKey, records);
  // Validate the complete reference pool after scoring. Omitting a missed
  // positive or duplicating an easy hit cannot improve the release result.
  const labels = new Map(buildBenchmarkReplayRecords(profileKey).map((item) => [item.doi, item]));
  const seen = new Set();
  const valid = (record) => {
    const doi = normalizedDoi(record.doi);
    const reference = labels.get(doi);
    if (!reference || seen.has(doi) || !normalizeBenchmarkText(record.title) ||
        reference.expected !== record.expected ||
        normalizeBenchmarkText(reference.title) !== normalizeBenchmarkText(record.title)) return false;
    seen.add(doi);
    return true;
  };
  const judged = ranked.map((record) => valid(record) ? labels.get(normalizedDoi(record.doi)) : null);
  const topK = judged.slice(0, k);
  const relevant = (record) => record?.expected === "relevant";
  const coveredFacets = new Set(topK.filter(relevant).map((record) => record.expectedFacet));
  const metrics = {
    recallAtK: topK.filter(relevant).length / benchmark.positives.length,
    precisionAt10: judged.slice(0, 10).filter(relevant).length / 10,
    wrongTypeRate: topK.filter((record) => record?.expected === "wrong_type").length / Math.max(1, topK.length),
    facetCoverage: coveredFacets.size / benchmark.facets.length,
    labelCoverage: seen.size / labels.size,
  };
  const gates = {
    completeReferencePool: ranked.length === labels.size && seen.size === labels.size,
    recallAtK: metrics.recallAtK >= DISCOVERY_BENCHMARK_GATES.recallAtK,
    precisionAt10: metrics.precisionAt10 >= DISCOVERY_BENCHMARK_GATES.precisionAt10,
    wrongTypeRate: metrics.wrongTypeRate <= DISCOVERY_BENCHMARK_GATES.wrongTypeRate,
    facetCoverage: metrics.facetCoverage >= DISCOVERY_BENCHMARK_GATES.facetCoverage,
  };
  return {
    profileKey,
    benchmarkVersion: DISCOVERY_BENCHMARK_VERSION,
    k,
    metrics,
    gates,
    passed: Object.values(gates).every(Boolean),
    ranked,
  };
}

export { DISCOVERY_BENCHMARK_GATES, DISCOVERY_BENCHMARK_VERSION, DISCOVERY_GOLD_SETS };
