export type ResearchEvent =
  | { id: string; timestamp: number; type: "paper_discovered"; paperId: string; routeId?: string; horizon?: "days" | "months" | "years" }
  | { id: string; timestamp: number; type: "paper_feedback"; paperId: string; feedback: "relevant" | "not_relevant" | "later" | "save" | null; reasonCode?: string }
  | { id: string; timestamp: number; type: "reading_status_changed"; paperId: string; readingStatus: "unread" | "queued" | "reading" | "read" | "mastered" | "cited" }
  | { id: string; timestamp: number; type: "route_evidence_confirmed"; routeId: string; paperId: string; role?: string }
  | { id: string; timestamp: number; type: "route_evidence_retracted"; routeId: string; paperId: string };

export type MaterializedPaperState = {
  paperId: string;
  discoveredAt: number;
  feedback: "relevant" | "not_relevant" | "later" | "save" | null;
  reasonCode: string | null;
  readingStatus: "unread" | "queued" | "reading" | "read" | "mastered" | "cited";
};

export type MaterializedResearchSnapshot = {
  asOf: number;
  appliedEvents: number;
  papers: Record<string, MaterializedPaperState>;
  routeEvidence: Record<string, string[]>;
};

/**
 * Time-travel materializer: replays an append-only stream of research events up to
 * `asOf` (inclusive) to reconstruct historical paper states and route evidence graphs.
 */
export function materializeResearchTimeline(
  events: readonly ResearchEvent[],
  asOf = Number.POSITIVE_INFINITY,
): MaterializedResearchSnapshot {
  const ordered = [...events]
    .filter((event) => event.timestamp <= asOf)
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));

  const papers: Record<string, MaterializedPaperState> = {};
  const routeSets = new Map<string, Set<string>>();

  const ensurePaper = (paperId: string, timestamp: number) => {
    if (!papers[paperId]) {
      papers[paperId] = {
        paperId,
        discoveredAt: timestamp,
        feedback: null,
        reasonCode: null,
        readingStatus: "unread",
      };
    }
    return papers[paperId];
  };

  for (const event of ordered) {
    if (event.type === "paper_discovered") {
      ensurePaper(event.paperId, event.timestamp);
    } else if (event.type === "paper_feedback") {
      const state = ensurePaper(event.paperId, event.timestamp);
      state.feedback = event.feedback;
      state.reasonCode = event.reasonCode ?? null;
    } else if (event.type === "reading_status_changed") {
      const state = ensurePaper(event.paperId, event.timestamp);
      state.readingStatus = event.readingStatus;
    } else if (event.type === "route_evidence_confirmed") {
      ensurePaper(event.paperId, event.timestamp);
      if (!routeSets.has(event.routeId)) routeSets.set(event.routeId, new Set());
      routeSets.get(event.routeId)!.add(event.paperId);
    } else if (event.type === "route_evidence_retracted") {
      routeSets.get(event.routeId)?.delete(event.paperId);
    }
  }

  const routeEvidence: Record<string, string[]> = {};
  for (const [routeId, ids] of routeSets.entries()) {
    routeEvidence[routeId] = [...ids];
  }

  return {
    asOf: Number.isFinite(asOf) ? asOf : (ordered.at(-1)?.timestamp ?? 0),
    appliedEvents: ordered.length,
    papers,
    routeEvidence,
  };
}

export type DryRunRankingDiff = {
  k: number;
  overlapAtK: number;
  newlySurfacedIds: string[];
  droppedIds: string[];
  knownLeakCount: number;
  rankChanges: Array<{ paperId: string; baselineRank: number | null; candidateRank: number | null; delta: number | null }>;
};

/**
 * Side-effect-free dry-run ranking comparator for evaluating prompt/model/memory changes
 * against a frozen baseline ranking before deploying to production.
 */
export function diffDryRunRankings(
  baselineRanking: readonly string[],
  candidateRanking: readonly string[],
  options: { k?: number; knownIds?: readonly string[] } = {},
): DryRunRankingDiff {
  const k = Math.max(1, options.k ?? Math.max(baselineRanking.length, candidateRanking.length, 5));
  const baseTop = baselineRanking.slice(0, k);
  const candTop = candidateRanking.slice(0, k);
  const baseSet = new Set(baseTop);
  const candSet = new Set(candTop);
  const knownSet = new Set(options.knownIds || []);

  const shared = candTop.filter((id) => baseSet.has(id));
  const newlySurfacedIds = candTop.filter((id) => !baseSet.has(id));
  const droppedIds = baseTop.filter((id) => !candSet.has(id));
  const knownLeakCount = candTop.filter((id) => knownSet.has(id)).length;

  const union = Array.from(new Set([...baseTop, ...candTop]));
  const rankChanges = union.map((paperId) => {
    const baseIdx = baseTop.indexOf(paperId);
    const candIdx = candTop.indexOf(paperId);
    const baselineRank = baseIdx >= 0 ? baseIdx + 1 : null;
    const candidateRank = candIdx >= 0 ? candIdx + 1 : null;
    const delta = baselineRank !== null && candidateRank !== null ? baselineRank - candidateRank : null;
    return { paperId, baselineRank, candidateRank, delta };
  });

  return {
    k,
    overlapAtK: candTop.length ? Number((shared.length / Math.min(k, Math.max(baseTop.length, candTop.length))).toFixed(4)) : 0,
    newlySurfacedIds,
    droppedIds,
    knownLeakCount,
    rankChanges,
  };
}
