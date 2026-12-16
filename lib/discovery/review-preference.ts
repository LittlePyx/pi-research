import { reportedResultForReview } from "./reported-results.ts";
import { queryEvidenceScorer, requestedReviewFinding } from "./query-evidence.ts";

type Horizon = "days" | "months" | "years";
type ReviewItem = {
  canonicalId: string; horizon: Horizon; directionKey: string; score: number;
  isCurrentDiscovery: boolean; isRouteOrigin: boolean; qualityQueueLane: string; evidenceReady: boolean;
  primary?: {relevanceScore: number; qualityScore: number};
  candidate: {title: string; abstractText: string; priorityVenue: boolean; verificationPending?: boolean; provenance?: {queryText?:string}[]};
};
type Plan = {
  problemQueries?: Record<Horizon,string>;
  queries: Record<Horizon,string[]>;
  topicRules?: {subject:string[]; focus:string[]}[];
};

// The existing allocator owns all reservations. Within those slots, allow at
// most one stronger match from the same direction, never at a lower screen score.
export function preferRequestedFinding<T extends ReviewItem>(
  selected: T[], pool: T[], pinned: Set<string>, scope: string, plan: Plan, supplemental = false,
) {
  if (!selected.length) return selected;
  const available = pool.filter(x => x.primary && x.evidenceReady && !x.isRouteOrigin && !x.qualityQueueLane &&
    !x.candidate.verificationPending && !pinned.has(x.canonicalId));
  const choose = (specific: boolean, horizon: Horizon, terms: string[]) =>
    specific ? reportedResultForReview(scope, terms) : requestedReviewFinding(scope, terms, plan.topicRules);
  const assessments = [new Map<Horizon, ReturnType<typeof choose>>(), new Map<Horizon, ReturnType<typeof choose>>()];
  const assessFor = (specific:boolean, horizon:Horizon, terms:string[]) => {
    const map = assessments[Number(specific)];
    if (!map.has(horizon)) map.set(horizon, choose(specific, horizon, terms));
    return map.get(horizon);
  };
  const termsFor = (horizon:Horizon) => {
    const query = plan.problemQueries?.[horizon];
    return query ? [query] : plan.queries[horizon] || [];
  };
  const atLeastAsStrong = (x:T, current:T) => x.primary && current.primary &&
    x.primary.relevanceScore >= current.primary.relevanceScore && x.primary.qualityScore >= current.primary.qualityScore &&
    (!current.candidate.priorityVenue || x.candidate.priorityVenue);
  const selectedIds = new Set(selected.map(x => x.canonicalId));
  // Try the usual first match before considering additional results from
  // the exact same search. Both passes share all reservation and score checks.
  let ordered = selected;
  for (const specific of [false,true]) {
    if (selected.length >= pool.length || ordered !== selected) break;
    for (let i = selected.length - 1; i >= 0; i--) {
      const current = selected[i], screen = current.primary;
      if (!screen || !available.includes(current)) continue;
      const horizon = current.horizon;
      const terms = termsFor(horizon);
      const assess = assessFor(specific, horizon, terms);
      if (!assess || assess(current.candidate) !== "indirect") continue;
      // With no recorded search text a branch key identifies a provider, not
      // a topic. For duplicate supplemental slots only, keep one copy of the
      // branch and require complete coverage of the same single planned query.
      const sourceOnly = (x:T) => x.directionKey.startsWith("branch:") &&
        !x.candidate.provenance?.some(p => p.queryText?.trim());
      const duplicate = !specific && supplemental && sourceOnly(current) &&
        selected.some(x => x !== current && x.directionKey === current.directionKey && available.includes(x));
      const covers = queryEvidenceScorer(terms);
      const complete = (x:T) => covers(x.candidate.title+" "+x.candidate.abstractText) === 1;
      if (specific && !/^(?:branch|topic):.+/u.test(current.directionKey)) continue;
      const matches = available.filter(x => x.horizon === horizon && x.isCurrentDiscovery === current.isCurrentDiscovery &&
        (x.directionKey === current.directionKey || (duplicate && sourceOnly(x) && complete(current) && complete(x))) &&
        assess(x.candidate) === "requested");
      if (!specific && matches.some(x => selectedIds.has(x.canonicalId))) continue;
      const best = matches.filter(x => !selectedIds.has(x.canonicalId) && atLeastAsStrong(x, current))
        .sort((a,b) => b.score - a.score || a.canonicalId.localeCompare(b.canonicalId))[0];
      if (best) {
        ordered = selected.slice();
        ordered[i] = best;
        break;
      }
    }
  }
  // The first audit may run alone. Swap at most one pair within this batch,
  // keeping every other direction and all reserved positions where they were.
  if ((plan.topicRules?.length ?? 0) > 1) return ordered;
  const findings = ordered.map(item => {
    const terms = termsFor(item.horizon);
    if (terms.length !== 1) return [];
    return [false,true].map(specific => assessFor(specific, item.horizon, terms)?.(item.candidate));
  });
  const j = findings.findIndex(labels => labels.includes("requested"));
  if (j < 1 || findings[j].includes("indirect")) return ordered;
  const later = ordered[j];
  if (!available.includes(later) || !/^(?:branch|topic):.+/u.test(later.directionKey)) return ordered;
  for (let i = 0; i < j; i++) {
    const earlier = ordered[i];
    if (earlier.horizon !== later.horizon || earlier.directionKey !== later.directionKey ||
        earlier.isCurrentDiscovery !== later.isCurrentDiscovery || !available.includes(earlier) ||
        !atLeastAsStrong(later, earlier)) continue;
    // Both judgments must come from the same test of the same question.
    if (!findings[i].some((label, k) => label === "indirect" && findings[j][k] === "requested")) continue;
    const next = ordered.slice();
    next[i] = later;
    next[j] = earlier;
    return next;
  }
  return ordered;
}
