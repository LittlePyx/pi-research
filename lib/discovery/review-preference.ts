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
  if (!selected.length || selected.length >= pool.length) return selected;
  const available = pool.filter(x => x.primary && x.evidenceReady && !x.isRouteOrigin && !x.qualityQueueLane &&
    !x.candidate.verificationPending && !pinned.has(x.canonicalId));
  const selectedIds = new Set(selected.map(x => x.canonicalId));
  // Try the usual first match before considering additional results from
  // the exact same search. Both passes share all reservation and score checks.
  for (const specific of [false,true]) {
    const assessments = new Map<Horizon, ReturnType<typeof requestedReviewFinding>>();
    for (let i = selected.length - 1; i >= 0; i--) {
      const current = selected[i], screen = current.primary;
      if (!screen || !available.includes(current)) continue;
      const horizon = current.horizon;
      const query = plan.problemQueries?.[horizon];
      const terms = query ? [query] : plan.queries[horizon] || [];
      if (!assessments.has(horizon)) {
        assessments.set(horizon, specific ? reportedResultForReview(scope, terms) : requestedReviewFinding(scope, terms, plan.topicRules));
      }
      const assess = assessments.get(horizon);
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
      const best = matches.filter(x => !selectedIds.has(x.canonicalId) && x.primary && x.primary.relevanceScore >= screen.relevanceScore &&
        x.primary.qualityScore >= screen.qualityScore && (!current.candidate.priorityVenue || x.candidate.priorityVenue))
        .sort((a,b) => b.score - a.score || a.canonicalId.localeCompare(b.canonicalId))[0];
      if (best) {
        const next = selected.slice();
        next[i] = best;
        return next;
      }
    }
  }
  return selected;
}
