import { selectAgedProvenanceFairCandidates, selectBalancedByGroup } from "../../../lib/discovery/candidate-selection.mjs";
import { isMonitorRouteProvenance, monitorRouteOriginKind } from "../../../lib/monitor-route-planning";
import { GENERIC_TERMS, cleanText, normalizedResearchText } from "./candidate-normalization";
import type { Candidate, Horizon } from "./types";

const VERIFICATION_BATCH_SIZE = 3;
const HORIZON_REVIEW_LIMITS: Record<Horizon, number> = { days: 12, months: 16, years: 28 };

export function candidateScreeningPriority(candidate: Candidate, includeAbstract = true) {
  const deterministicFit = Math.min(105, Math.log1p(Math.max(0, candidate.relevanceScore)) * 19);
  const abstractEvidence = includeAbstract ? Math.min(26, candidate.abstractText.length / 60) : 0;
  const metadataQuality = Math.min(100, Math.max(0, candidate.qualityScore)) * 0.2;
  const citationEvidence = Math.min(12, Math.log1p(Math.max(0, candidate.citationCount)) * 2.5);
  const sourceDiversity = Math.min(8, new Set(candidate.provenance.map((entry) => entry.channel)).size * 2);
  return deterministicFit + abstractEvidence + metadataQuality + citationEvidence + sourceDiversity;
}

export function candidateDirectionKey(candidate: Candidate) {
  const routed = candidate.provenance.find((entry) => entry.routeId);
  if (routed?.routeId) return `route:${routed.routeId}`;
  const haystack = normalizedResearchText(`${candidate.title} ${candidate.abstractText} ${candidate.venue}`);
  for (const provenance of candidate.provenance) {
    const matchedTerms = cleanText(provenance.queryText || "").toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((term) => term.length >= 4 && !GENERIC_TERMS.has(term) && haystack.includes(` ${term} `))
      .slice(0, 3);
    if (matchedTerms.length) return `topic:${matchedTerms.join("+")}`;
  }
  const branch = candidate.provenance[0];
  return branch ? `branch:${branch.sourceKey}:${branch.queryKey}` : `channel:${candidate.discoveryChannel}`;
}

export function selectHorizonScreeningCandidates(candidates: Candidate[], limit: number) {
  if (limit <= 0) return [];
  const ranked = [...candidates].sort((left, right) => candidateScreeningPriority(right) - candidateScreeningPriority(left));
  const evidenceGapLimit = Math.min(Math.max(1, Math.round(limit * 0.2)), candidates.filter((candidate) => candidate.abstractText.trim().length < 120).length);
  const primary = selectBalancedByGroup(ranked, candidateDirectionKey, Math.max(0, limit - evidenceGapLimit));
  const primaryIds = new Set(primary.map((candidate) => candidate.canonicalId));
  const evidenceGaps = candidates
    .filter((candidate) => candidate.abstractText.trim().length < 120 && !primaryIds.has(candidate.canonicalId))
    .sort((left, right) => candidateScreeningPriority(right, false) - candidateScreeningPriority(left, false));
  const seeded = [...primary, ...selectBalancedByGroup(evidenceGaps, candidateDirectionKey, evidenceGapLimit)];
  const seededIds = new Set(seeded.map((candidate) => candidate.canonicalId));
  const remaining = ranked.filter((candidate) => !seededIds.has(candidate.canonicalId));
  return [...seeded, ...selectBalancedByGroup(remaining, candidateDirectionKey, Math.max(0, limit - seeded.length))];
}

export function researchLeadLane(candidate: Candidate) {
  const kinds = new Set(candidate.provenance.map((entry) => monitorRouteOriginKind(entry.sourceKey, entry.routeId)).filter(Boolean));
  if (kinds.has("route_gap") || kinds.has("route_network")) return "open-question-or-network";
  if (kinds.has("route_foundation") || kinds.has("route_milestone") || kinds.has("route_frontier") || kinds.has("route_learning") || kinds.has("route_classic")) return "route-structure";
  if (kinds.has("route_version_shadow")) return "prior-version-control";
  return "route-directed-search";
}

export function selectResearchLeadScreeningCandidates(candidates: Candidate[], limit: number) {
  if (!limit) return [];
  const ranked = selectHorizonScreeningCandidates(candidates, candidates.length);
  const aged = selectAgedProvenanceFairCandidates(ranked, {
    limit: Math.min(2, limit),
    canonicalId: (candidate) => candidate.canonicalId,
    lane: (candidate) => candidate.qualityQueueLane || "",
    firstSeenAt: (candidate) => candidate.qualityQueueFirstSeenAt,
  });
  const agedIds = new Set(aged.map((candidate) => candidate.canonicalId));
  const fill = selectBalancedByGroup(
    ranked.filter((candidate) => !agedIds.has(candidate.canonicalId)),
    researchLeadLane,
    limit - aged.length,
  );
  return [...aged, ...fill];
}

export function selectFreshLaneScreeningCandidates(candidates: Candidate[], limit: number) {
  // The newest-paper lane is small, so reserve independent screening positions
  // for route gaps/networks, route structure, and directed route searches before
  // generic queries can fill the batch.
  // Every reserved paper still passes the same LLM and evidence gates later.
  const routeCandidates = selectResearchLeadScreeningCandidates(
    candidates.filter((candidate) => candidate.provenance.some(isMonitorRouteProvenance)),
    Math.min(3, limit),
  );
  const reservedIds = new Set(routeCandidates.map((candidate) => candidate.canonicalId));
  const fill = selectHorizonScreeningCandidates(
    candidates.filter((candidate) => !reservedIds.has(candidate.canonicalId)),
    Math.max(0, limit - routeCandidates.length),
  );
  return [...routeCandidates, ...fill].slice(0, limit);
}

export function selectUnseenReviewBatch(candidates: Candidate[]) {
  const selected: Candidate[] = [];
  for (const horizon of ["days", "months", "years"] as Horizon[]) {
    selected.push(...selectHorizonScreeningCandidates(
      candidates.filter((candidate) => candidate.horizon === horizon),
      HORIZON_REVIEW_LIMITS[horizon],
    ));
  }
  return selected;
}

export function selectCurrentAndBacklogReviewBatch(candidates: Candidate[], currentCandidateIds: Iterable<string>) {
  const currentIds = new Set(currentCandidateIds);
  const selected: Candidate[] = [];
  for (const horizon of ["days", "months", "years"] as Horizon[]) {
    const limit = HORIZON_REVIEW_LIMITS[horizon];
    const currentBudget = Math.max(1, Math.round(limit * 0.72));
    const horizonCandidates = candidates.filter((candidate) => candidate.horizon === horizon);
    // Route-origin discoveries share the exact same screening and recommendation
    // gates. Two source-balanced screening slots per non-empty horizon prevent
    // route gaps, network expansion, or foundational leads from being crowded
    // out by a large generic backlog before the model can judge their fit.
    const routeCandidates = selectResearchLeadScreeningCandidates(
      horizonCandidates.filter((candidate) => candidate.provenance.some(isMonitorRouteProvenance)),
      Math.min(2, limit),
    );
    const routeIds = new Set(routeCandidates.map((candidate) => candidate.canonicalId));
    // Continue one bounded verification batch before ranking new discoveries.
    // Existing route reservations and the horizon's total size remain intact.
    const verificationCandidates = horizonCandidates
      .filter((candidate) => candidate.verificationPending && !routeIds.has(candidate.canonicalId))
      .slice(0, Math.min(VERIFICATION_BATCH_SIZE, limit - routeCandidates.length));
    const reserved = [...routeCandidates, ...verificationCandidates];
    const reservedIds = new Set(reserved.map((candidate) => candidate.canonicalId));
    const current = selectHorizonScreeningCandidates(
      horizonCandidates.filter((candidate) => currentIds.has(candidate.canonicalId) && !reservedIds.has(candidate.canonicalId)),
      Math.min(limit - reserved.length, Math.max(0, currentBudget - reserved.filter((candidate) => currentIds.has(candidate.canonicalId)).length)),
    );
    const currentSelected = new Set(current.map((candidate) => candidate.canonicalId));
    const backlog = selectHorizonScreeningCandidates(
      horizonCandidates.filter((candidate) => !currentIds.has(candidate.canonicalId)
        && !currentSelected.has(candidate.canonicalId) && !reservedIds.has(candidate.canonicalId)),
      limit - current.length - reservedIds.size,
    );
    const seeded = [...reserved, ...current, ...backlog];
    const seededIds = new Set(seeded.map((candidate) => candidate.canonicalId));
    const fill = selectHorizonScreeningCandidates(horizonCandidates.filter((candidate) => !seededIds.has(candidate.canonicalId)), limit - seeded.length);
    selected.push(...seeded, ...fill);
  }
  return selected;
}

