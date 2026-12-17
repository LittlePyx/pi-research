import { parseProblemQueries } from "../../../lib/problem-query-plan";
import { cleanText } from "./candidate-normalization";
import type { ExplorationMode, Horizon, HorizonScanStats, QueryPlan, QuickScreen, ScanWorkQueue, StagedJobRow } from "./types";

export const MONITOR_PIPELINE_VERSION = "continuous-recommendation-v17-core-evidence";
export const CANDIDATE_WORK_QUEUE_LIMIT = 320;
export const FRESH_LANE_SCREEN_LIMIT = 8;
export const FRESH_LANE_DEEP_REVIEW_LIMIT = 2;
export const DEEP_REVIEW_MAX_LIMIT = 14;
export const DEEP_REVIEW_CARRYOVER_LIMIT = 2;
export const VERIFICATION_ATTEMPT_LIMIT = 3;
export const INCOMPLETE_DRAFT_REGENERATION_LIMIT = 1;
export const RESCUE_SCREEN_LIMIT = 8;

export function normalizePlannedQueries(value: unknown, limit: number) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((item) => cleanText(String(item))).filter((item) => item.length >= 4 && item.length <= 220)))
    .slice(0, limit);
}

export function emptyHorizonScanStats(): Record<Horizon, HorizonScanStats> {
  return {
    days: { rawCandidates: 0, candidates: 0, newCandidates: 0, queued: 0, completed: false },
    months: { rawCandidates: 0, candidates: 0, newCandidates: 0, queued: 0, completed: false },
    years: { rawCandidates: 0, candidates: 0, newCandidates: 0, queued: 0, completed: false },
  };
}

export function parseFrozenQueryPlan(value: unknown): QueryPlan | undefined {
  if (!value || typeof value !== "object") return undefined;
  const parsed = value as Partial<QueryPlan>;
  if (!parsed.queries || typeof parsed.queries !== "object") return undefined;
  const explorationMode: ExplorationMode = ["focused", "balanced", "open"].includes(parsed.explorationMode || "")
    ? parsed.explorationMode as ExplorationMode : "balanced";
  return {
    problemQueries: parseProblemQueries(parsed.problemQueries),
    planDate: typeof parsed.planDate === "string" ? parsed.planDate : "",
    explorationMode,
    queries: {
      days: normalizePlannedQueries(parsed.queries.days, 3),
      months: normalizePlannedQueries(parsed.queries.months, 3),
      years: normalizePlannedQueries(parsed.queries.years, 3),
    },
    rationaleZh: typeof parsed.rationaleZh === "string" ? parsed.rationaleZh : "",
    rationaleEn: typeof parsed.rationaleEn === "string" ? parsed.rationaleEn : "",
    model: typeof parsed.model === "string" ? parsed.model : "deterministic-fallback",
    error: typeof parsed.error === "string" ? parsed.error : null,
  };
}

export function parseScanWorkQueue(value: string | null | undefined): ScanWorkQueue {
  const fallback: ScanWorkQueue = {
    scanMode: "full",
    discoveredCandidateIds: [], candidateIds: [], currentCandidateIds: [],
    freshLaneActive: false, freshLaneCompleted: false, freshLaneCandidateIds: [], freshLaneReviewedIds: [], freshLaneDeferredIds: [],
    screens: [], deepIds: [], guardedFallbackIds: [], deepSelectionOrigins: {}, selectionFailureReasons: {},
    deepCompletedIds: [], rawCandidateCount: 0, newCandidateCount: 0,
    deepDeferredIds: [], evidenceExcludedIds: [], retryDeepIds: [],
    verificationIds: [], verificationCompletedIds: [], verificationDeferredIds: [],
    verificationAttempts: {}, draftRegenerationAttempts: {},
    evidenceIds: [], evidenceCompletedIds: [],
    rescueScreenIds: [], rescueScreened: false, screenFailureCount: 0, deepFailureCount: 0, verificationFailureCount: 0,
    pipelineVersion: "", horizonStats: emptyHorizonScanStats(), resumeCheckpoint: "",
  };
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value) as Partial<ScanWorkQueue>;
    const horizonStats = emptyHorizonScanStats();
    for (const horizon of ["days", "months", "years"] as Horizon[]) {
      const stored = parsed.horizonStats?.[horizon];
      if (!stored) continue;
      horizonStats[horizon] = {
        rawCandidates: Math.max(0, Number(stored.rawCandidates) || 0),
        candidates: Math.max(0, Number(stored.candidates) || 0),
        newCandidates: Math.max(0, Number(stored.newCandidates) || 0),
        queued: Math.max(0, Number(stored.queued) || 0),
        completed: stored.completed === true,
      };
    }
    return {
      scanMode: parsed.scanMode === "fresh_only" || parsed.scanMode === "quality_queue" ? parsed.scanMode : "full",
      discoveredCandidateIds: Array.isArray(parsed.discoveredCandidateIds)
        ? parsed.discoveredCandidateIds.filter((id): id is string => typeof id === "string").slice(0, CANDIDATE_WORK_QUEUE_LIMIT)
        : Array.isArray(parsed.candidateIds) ? parsed.candidateIds.filter((id): id is string => typeof id === "string").slice(0, CANDIDATE_WORK_QUEUE_LIMIT) : [],
      candidateIds: Array.isArray(parsed.candidateIds) ? parsed.candidateIds.filter((id): id is string => typeof id === "string").slice(0, CANDIDATE_WORK_QUEUE_LIMIT) : [],
      currentCandidateIds: Array.isArray(parsed.currentCandidateIds) ? parsed.currentCandidateIds.filter((id): id is string => typeof id === "string").slice(0, CANDIDATE_WORK_QUEUE_LIMIT) : [],
      freshLaneActive: parsed.freshLaneActive === true,
      freshLaneCompleted: parsed.freshLaneCompleted === true,
      freshLaneCandidateIds: Array.isArray(parsed.freshLaneCandidateIds) ? parsed.freshLaneCandidateIds.filter((id): id is string => typeof id === "string").slice(0, FRESH_LANE_SCREEN_LIMIT) : [],
      freshLaneReviewedIds: Array.isArray(parsed.freshLaneReviewedIds) ? parsed.freshLaneReviewedIds.filter((id): id is string => typeof id === "string").slice(0, FRESH_LANE_DEEP_REVIEW_LIMIT) : [],
      freshLaneDeferredIds: Array.isArray(parsed.freshLaneDeferredIds) ? parsed.freshLaneDeferredIds.filter((id): id is string => typeof id === "string").slice(0, FRESH_LANE_DEEP_REVIEW_LIMIT) : [],
      screens: Array.isArray(parsed.screens) ? parsed.screens.filter((screen): screen is QuickScreen => Boolean(screen && typeof screen.canonicalId === "string")).slice(0, CANDIDATE_WORK_QUEUE_LIMIT).map((screen) => ({
        ...screen,
        horizon: ["days", "months", "years"].includes(screen.horizon || "") ? screen.horizon : undefined,
      })) : [],
      deepIds: Array.isArray(parsed.deepIds) ? parsed.deepIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      guardedFallbackIds: Array.isArray(parsed.guardedFallbackIds) ? parsed.guardedFallbackIds.filter((id): id is string => typeof id === "string").slice(0, 2) : [],
      deepSelectionOrigins: parsed.deepSelectionOrigins && typeof parsed.deepSelectionOrigins === "object" && !Array.isArray(parsed.deepSelectionOrigins)
        ? Object.fromEntries(Object.entries(parsed.deepSelectionOrigins).filter((entry): entry is [string, "fresh" | "route" | "backlog"] =>
          Boolean(entry[0]) && ["fresh", "route", "backlog"].includes(String(entry[1]))).slice(0, DEEP_REVIEW_MAX_LIMIT))
        : {},
      selectionFailureReasons: parsed.selectionFailureReasons && typeof parsed.selectionFailureReasons === "object" && !Array.isArray(parsed.selectionFailureReasons)
        ? Object.fromEntries(Object.entries(parsed.selectionFailureReasons).filter(([reason]) => Boolean(reason)).slice(0, 20)
          .map(([reason, count]) => [reason, Math.max(0, Number(count) || 0)]))
        : {},
      deepCompletedIds: Array.isArray(parsed.deepCompletedIds) ? parsed.deepCompletedIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      deepDeferredIds: Array.isArray(parsed.deepDeferredIds) ? parsed.deepDeferredIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      evidenceExcludedIds: Array.isArray(parsed.evidenceExcludedIds) ? parsed.evidenceExcludedIds.filter((id): id is string => typeof id === "string").slice(0, CANDIDATE_WORK_QUEUE_LIMIT) : [],
      retryDeepIds: Array.isArray(parsed.retryDeepIds) ? parsed.retryDeepIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_CARRYOVER_LIMIT) : [],
      verificationIds: Array.isArray(parsed.verificationIds) ? parsed.verificationIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      verificationCompletedIds: Array.isArray(parsed.verificationCompletedIds) ? parsed.verificationCompletedIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      verificationDeferredIds: Array.isArray(parsed.verificationDeferredIds) ? parsed.verificationDeferredIds.filter((id): id is string => typeof id === "string").slice(0, DEEP_REVIEW_MAX_LIMIT) : [],
      verificationAttempts: parsed.verificationAttempts && typeof parsed.verificationAttempts === "object" && !Array.isArray(parsed.verificationAttempts)
        ? Object.fromEntries(Object.entries(parsed.verificationAttempts).filter(([id]) => id).slice(0, DEEP_REVIEW_MAX_LIMIT)
          .map(([id, count]) => [id, Math.max(0, Math.min(VERIFICATION_ATTEMPT_LIMIT, Number(count) || 0))]))
        : {},
      draftRegenerationAttempts: parsed.draftRegenerationAttempts && typeof parsed.draftRegenerationAttempts === "object" && !Array.isArray(parsed.draftRegenerationAttempts)
        ? Object.fromEntries(Object.entries(parsed.draftRegenerationAttempts).filter(([id]) => id).slice(0, DEEP_REVIEW_MAX_LIMIT)
          .map(([id, count]) => [id, Math.max(0, Math.min(INCOMPLETE_DRAFT_REGENERATION_LIMIT, Number(count) || 0))]))
        : {},
      evidenceIds: [],
      evidenceCompletedIds: [],
      rescueScreenIds: Array.isArray(parsed.rescueScreenIds) ? parsed.rescueScreenIds.filter((id): id is string => typeof id === "string").slice(0, RESCUE_SCREEN_LIMIT) : [],
      rescueScreened: parsed.rescueScreened === true,
      rawCandidateCount: Math.max(0, Number(parsed.rawCandidateCount) || 0),
      newCandidateCount: Math.max(0, Number(parsed.newCandidateCount) || 0),
      screenFailureCount: Math.max(0, Number(parsed.screenFailureCount) || 0),
      deepFailureCount: Math.max(0, Number(parsed.deepFailureCount) || 0),
      verificationFailureCount: Math.max(0, Number(parsed.verificationFailureCount) || 0),
      pipelineVersion: typeof parsed.pipelineVersion === "string" ? parsed.pipelineVersion : "",
      horizonStats,
      frozenQueryPlan: parseFrozenQueryPlan(parsed.frozenQueryPlan),
      resumeCheckpoint: typeof parsed.resumeCheckpoint === "string" ? parsed.resumeCheckpoint : "",
    };
  } catch {
    return fallback;
  }
}

export function newScanWorkQueue(): ScanWorkQueue {
  return {
    scanMode: "full",
    discoveredCandidateIds: [], candidateIds: [], currentCandidateIds: [],
    freshLaneActive: false, freshLaneCompleted: false, freshLaneCandidateIds: [], freshLaneReviewedIds: [], freshLaneDeferredIds: [],
    screens: [], deepIds: [], guardedFallbackIds: [], deepSelectionOrigins: {}, selectionFailureReasons: {},
    deepCompletedIds: [], rescueScreenIds: [], rescueScreened: false,
    deepDeferredIds: [], evidenceExcludedIds: [], retryDeepIds: [],
    verificationIds: [], verificationCompletedIds: [], verificationDeferredIds: [],
    verificationAttempts: {}, draftRegenerationAttempts: {},
    evidenceIds: [], evidenceCompletedIds: [],
    rawCandidateCount: 0, newCandidateCount: 0, screenFailureCount: 0, deepFailureCount: 0, verificationFailureCount: 0,
    pipelineVersion: MONITOR_PIPELINE_VERSION, horizonStats: emptyHorizonScanStats(), resumeCheckpoint: "",
  };
}

export const RESUMABLE_SCAN_CHECKPOINTS = new Set([
  "planning", "discovering_days", "fresh_deduplicating", "discovering_months", "discovering_years", "deduplicating",
  "enriching_screening_abstracts", "screening", "rescue_screening", "enriching_abstracts", "deep_reviewing", "verifying_recommendations", "evidence_deepening", "finalizing",
]);

export function inferResumeCheckpoint(job: Pick<StagedJobRow, "checkpoint" | "current_source">, work: ScanWorkQueue, maxHorizonReviewTotal: number) {
  if (work.resumeCheckpoint && RESUMABLE_SCAN_CHECKPOINTS.has(work.resumeCheckpoint)) return work.resumeCheckpoint;
  if (RESUMABLE_SCAN_CHECKPOINTS.has(job.checkpoint)) return job.checkpoint;
  if (work.verificationIds.length && work.verificationCompletedIds.length + work.verificationDeferredIds.length < work.verificationIds.length) return "verifying_recommendations";
  if (work.deepIds.length) {
    return work.deepCompletedIds.length || work.deepDeferredIds.length ? "deep_reviewing" : "enriching_abstracts";
  }
  if (work.rescueScreenIds.length && !work.rescueScreened) return "rescue_screening";
  if (work.screens.length || /筛选|screen/i.test(job.current_source)) return "screening";
  if (work.candidateIds.length) return work.candidateIds.length <= maxHorizonReviewTotal
    ? "screening" : "deduplicating";
  return "planning";
}

export function statusForCheckpoint(checkpoint: string) {
  if (["enriching_screening_abstracts", "screening", "rescue_screening"].includes(checkpoint)) return "screening";
  if (["enriching_abstracts", "deep_reviewing", "verifying_recommendations", "evidence_deepening", "finalizing"].includes(checkpoint)) return "deep_reviewing";
  if (checkpoint === "deduplicating" || checkpoint === "fresh_deduplicating") return "deduplicating";
  if (checkpoint.startsWith("discovering_")) return checkpoint;
  return "scanning";
}

export function monitorProgressByCheckpoint(checkpoint: string) {
  if (checkpoint === "enriching_screening_abstracts") return 54;
  if (checkpoint === "screening") return 56;
  if (checkpoint === "rescue_screening") return 72;
  if (checkpoint === "enriching_abstracts") return 76;
  if (checkpoint === "deep_reviewing") return 80;
  if (checkpoint === "verifying_recommendations") return 94;
  if (checkpoint === "evidence_deepening") return 95;
  if (checkpoint === "finalizing") return 99;
  if (checkpoint === "deduplicating") return 50;
  if (checkpoint === "fresh_deduplicating") return 23;
  if (checkpoint === "discovering_years") return 36;
  if (checkpoint === "discovering_months") return 22;
  if (checkpoint === "discovering_days") return 10;
  return 3;
}

