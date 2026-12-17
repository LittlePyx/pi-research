import type { ProblemQueries } from "../../../lib/problem-query-plan";
import type { EvidenceVerificationStatus } from "../../../lib/evidence-verification";
import type { ResearchRouteExperimentArm } from "../../../lib/research-route-experiment";
import { isMonitorRouteProvenance, monitorRouteOriginKind } from "../../../lib/monitor-route-planning";
import { cleanText } from "./candidate-normalization";

export function isPublishedRecommendation(review: PaperReview) {
  return review.recommended && !review.verificationRetryable
    && (review.verificationStatus === "verified" || review.verificationStatus === "revised");
}

export type Horizon = "days" | "months" | "years";
export type ScanTrigger = "manual" | "scheduled" | "visit";
export type CrossrefDate = { "date-parts"?: number[][] };
export type CrossrefItem = {
  DOI?: string;
  URL?: string;
  title?: string[];
  abstract?: string;
  author?: Array<{ given?: string; family?: string; name?: string }>;
  "container-title"?: string[];
  published?: CrossrefDate;
  "published-online"?: CrossrefDate;
  "published-print"?: CrossrefDate;
  "is-referenced-by-count"?: number;
  score?: number;
  type?: string;
};
export type CrossrefResponse = { message?: { items?: CrossrefItem[] } };
export type SemanticScholarPaper = {
  paperId?: string;
  externalIds?: { DOI?: string; ArXiv?: string } | null;
  title?: string;
  abstract?: string | null;
  authors?: Array<{ name?: string }>;
  venue?: string | null;
  url?: string;
  publicationDate?: string | null;
  year?: number | null;
  citationCount?: number;
};
export type SemanticScholarResponse = { data?: SemanticScholarPaper[] };
export type SemanticScholarGraphResponse = { data?: Array<{ citingPaper?: SemanticScholarPaper | null; citedPaper?: SemanticScholarPaper | null }> };
export type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  title?: string;
  display_name?: string;
  relevance_score?: number;
  publication_date?: string | null;
  cited_by_count?: number;
  authorships?: Array<{ author?: { display_name?: string } }>;
  primary_location?: { landing_page_url?: string | null; source?: { display_name?: string } | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
};
export type OpenAlexResponse = { results?: OpenAlexWork[] };
export type DeepSeekResponse = {
  choices?: Array<{ message?: { content?: string | null }; finish_reason?: string | null }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
};

export type SpaceRow = {
  id: string;
  name: string;
  description: string;
  ownerUserId: string;
  memoryContext?: string;
  positiveExamples?: string;
  negativeExamples?: string;
};
export type ExplorationMode = "focused" | "balanced" | "open";
export type PreferenceRow = { profile_key: string; priority_venues: string; tracked_authors: string; exploration_mode: string; user_modified: number };
export type QueryPlan = {
  problemQueries?: ProblemQueries;
  planDate: string;
  explorationMode: ExplorationMode;
  queries: Record<Horizon, string[]>;
  rationaleZh: string;
  rationaleEn: string;
  model: string;
  error: string | null;
};
export type RunRow = {
  status: string;
  last_run_at: string | null;
  next_run_at: string | null;
  new_count: number;
  scanned_count: number;
  discovery_round: number;
  active_job_id: string | null;
  lease_generation: number;
  lock_expires_at: string | null;
  last_trigger: string;
  last_user_activity_at: string | null;
  scheduled_runs_since_activity: number;
  automation_paused_at: string | null;
  automation_pause_reason: string;
  error: string | null;
};
export type ScanJobRow = {
  id: string;
  status: string;
  current_horizon: string;
  current_source: string;
  progress: number;
  discovered_count: number;
  new_candidate_count: number;
  duplicate_count: number;
  reviewed_count: number;
  recommended_count: number;
  rejected_count: number;
  attempt: number;
  trigger_source: string;
  resume_of_job_id: string | null;
  checkpoint: string;
  first_recommendation_at: string | null;
  request_key: string | null;
  failure_kind: string;
  failure_source: string;
  retry_count: number;
  next_retry_at: string | null;
  last_success_stage: string;
  last_success_source: string;
  started_at: string;
  completed_at: string | null;
  error: string | null;
  work_queue_json?: string;
};
export type DailyBriefRow = {
  brief_date: string;
  status: string;
  headline_zh: string;
  headline_en: string;
  overview_zh: string;
  overview_en: string;
  signals_zh: string;
  signals_en: string;
  reading_plan_zh: string;
  reading_plan_en: string;
  watchlist_zh: string;
  watchlist_en: string;
  paper_ids: string;
  metrics_json: string;
  model: string;
  error: string | null;
  updated_at: string;
};
export type WeeklyReviewRow = {
  week_key: string;
  status: string;
  title_zh: string;
  title_en: string;
  overview_zh: string;
  overview_en: string;
  gains_zh: string;
  gains_en: string;
  gaps_zh: string;
  gaps_en: string;
  next_steps_zh: string;
  next_steps_en: string;
  source_days: number;
  model: string;
  error: string | null;
  updated_at: string;
};
export type NotificationRow = {
  id: string;
  kind: string;
  priority: string;
  title_zh: string;
  title_en: string;
  body_zh: string;
  body_en: string;
  action_view: string;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
};
export type CoverageRow = {
  source_key: string;
  channel: string;
  attempt_count: number;
  candidate_count: number;
  total_candidate_count: number;
  new_candidate_count: number;
  query_text: string;
  next_cursor: number;
  zero_yield_streak: number;
  branch_status: string;
  cooldown_until: string | null;
  first_scanned_at: string | null;
  last_scanned_at: string | null;
  last_error: string | null;
};
export type PaperRow = {
  ever_recommended?: number;
  id: string;
  canonical_id: string;
  doi: string | null;
  title: string;
  authors: string;
  venue: string;
  url: string;
  published_at: string | null;
  horizon: Horizon;
  citation_count: number;
  relevance_score: number;
  discovered_at: string;
  last_recommended_at: string | null;
  abstract_text: string;
  summary_zh: string;
  summary_en: string;
  why_read_zh: string;
  why_read_en: string;
  quality_score: number;
  priority_venue: number;
  analysis_source: string;
  analysis_model: string;
  screening_reason: string;
  llm_recommended: number;
  llm_relevance_score: number;
  show_count: number;
  first_shown_at: string | null;
  last_shown_at: string | null;
  opened_at: string | null;
  snoozed_until: string | null;
  saved: number;
  feedback: string | null;
  reading_status: string;
  reading_note: string;
  proposed_recommendation_tier: string;
  recommendation_tier: string;
  read_minutes: number;
  read_depth: string;
  problem_zh: string;
  problem_en: string;
  method_zh: string;
  method_en: string;
  contribution_zh: string;
  contribution_en: string;
  limitations_zh: string;
  limitations_en: string;
  reading_focus_zh: string;
  reading_focus_en: string;
  research_questions_zh: string;
  research_questions_en: string;
  research_problem_id: string;
  problem_fit_score: number;
  uncertainty_reduction_score: number;
  actionability_score: number;
  research_problem_impact_zh: string;
  research_problem_impact_en: string;
  research_decision_zh: string;
  research_decision_en: string;
  verification_status: EvidenceVerificationStatus;
  verification_coverage_score: number;
  verification_json: string;
  track_id: string;
  discovery_provider: string;
  discovery_channels: string;
  citation_origin?: string;
  discovery_source_key: string;
  discovery_route_id: string;
  discovery_route_interaction: number;
  discovery_track_title_zh: string;
  discovery_track_title_en: string;
  discovery_route_impact_zh: string;
  discovery_route_impact_en: string;
  quality_stage: "queued" | "discovered" | "reviewed" | "reviewing" | "recommended";
};
export type Candidate = {
  canonicalId: string;
  doi: string | null;
  title: string;
  authors: string;
  venue: string;
  url: string;
  publishedAt: string | null;
  abstractText: string;
  horizon: Horizon;
  citationCount: number;
  relevanceScore: number;
  qualityScore: number;
  priorityVenue: boolean;
  source: "crossref" | "semantic_scholar" | "openalex" | "arxiv" | "datacite" | "research-route" | "research-synthesis" | "research-network";
  discoveryChannel: "topic" | "journal" | "author" | "semantic" | "preprint" | "citation";
  provenance: CandidateProvenance[];
  qualityQueueLane?: "learning" | "gap" | "route" | "";
  qualityQueueFirstSeenAt?: string | null;
  verificationPending?: boolean;
};
export type CandidateProvenance = {
  sourceKey: string;
  channel: Candidate["discoveryChannel"];
  queryKey: string;
  queryText?: string;
  routeId?: string;
  routeRevisionId?: string;
  routeVersion?: number;
  experimentArm?: ResearchRouteExperimentArm;
  appearances?: number;
};

export type RouteReviewTitle = { titleZh: string; titleEn: string };

export function routeReviewOrigins(candidate: Candidate, trackTitles: Map<string, RouteReviewTitle> = new Map()) {
  return candidate.provenance
    .filter(isMonitorRouteProvenance)
    .slice(0, 6)
    .map((entry) => {
      const title = entry.routeId ? trackTitles.get(entry.routeId) : undefined;
      return {
        routeId: entry.routeId || null,
        routeTitleZh: title?.titleZh || "",
        routeTitleEn: title?.titleEn || "",
        sourceKind: monitorRouteOriginKind(entry.sourceKey, entry.routeId) || entry.sourceKey,
        queryContext: cleanText(entry.queryText || "").slice(0, 300),
      };
    });
}

export async function loadRouteReviewTitles(database: D1Database, spaceId: string, candidates: Candidate[]) {
  const routeIds = Array.from(new Set(candidates.flatMap((candidate) => candidate.provenance.map((entry) => entry.routeId || "")).filter(Boolean))).slice(0, 30);
  if (!routeIds.length) return new Map<string, RouteReviewTitle>();
  const rows = await database.prepare(
    `SELECT id, title_zh, title_en FROM research_tracks WHERE space_id = ? AND id IN (${routeIds.map(() => "?").join(", ")})`,
  ).bind(spaceId, ...routeIds).all<{ id: string; title_zh: string; title_en: string }>();
  return new Map(rows.results.map((row) => [row.id, { titleZh: row.title_zh, titleEn: row.title_en }]));
}
export type DiscoveryQuery = {
  foundational?: boolean;
  key: string;
  query: string;
  sort: "relevance" | "is-referenced-by-count" | "published";
  rotating: boolean;
  channel: Candidate["discoveryChannel"];
  sourceKey: string;
  venue?: string;
  issn?: string;
  author?: string;
  routeId?: string;
  routeRevisionId?: string;
  routeVersion?: number;
  experimentArm?: ResearchRouteExperimentArm;
  explorationRole?: "core" | "adjacent" | "shadow";
  maxAttempts?: number;
  resultLimit?: number;
  adaptiveScore?: number;
  routeUrgency?: number;
  routeTitleEn?: string;
};
export type DiscoveryBranchScore = {
  sourceKey: string;
  queryKey: string;
  papers: number;
  accepted: number;
  dismissed: number;
  known: number;
  wrongType: number;
  engagedPapers: number;
  engagementWeight: number;
  attempts: number;
  candidates: number;
  newCandidates: number;
  deepReviewed: number;
  formalRecommended: number;
  evidenceRejected: number;
  score: number;
};
export type PaperReview = {
  canonicalId: string;
  isPaper: boolean;
  recommended: boolean;
  relevanceScore: number;
  qualityScore: number;
  summaryZh: string;
  summaryEn: string;
  whyReadZh: string;
  whyReadEn: string;
  screeningReason: string;
  trackId: string;
  mapRole: "foundation" | "milestone" | "frontier";
  mapRationaleZh: string;
  mapRationaleEn: string;
  recommendationTier: "must_read" | "browse" | "reserve";
  readMinutes: number;
  readDepth: "overview" | "focused" | "deep";
  problemZh: string;
  problemEn: string;
  methodZh: string;
  methodEn: string;
  contributionZh: string;
  contributionEn: string;
  limitationsZh: string;
  limitationsEn: string;
  readingFocusZh: string;
  readingFocusEn: string;
  researchQuestionsZh: string[];
  researchQuestionsEn: string[];
  researchProblemId: string;
  problemFitScore: number;
  uncertaintyReductionScore: number;
  actionabilityScore: number;
  researchProblemImpactZh: string;
  researchProblemImpactEn: string;
  researchDecisionZh: string;
  researchDecisionEn: string;
  verificationStatus: EvidenceVerificationStatus;
  verificationCoverageScore: number;
  verificationReport: Record<string, unknown>;
  verificationInputTokens: number;
  verificationOutputTokens: number;
  verificationRetryable: boolean;
  proposedRecommendationTier: "must_read" | "browse" | "reserve";
  evidenceLevel: "metadata" | "abstract" | "fulltext";
  evidenceStatus: "unavailable" | "queued" | "fetching" | "ready" | "partial" | "error";
  evidenceGroundedClaims: number;
  evidenceUnsupportedClaims: number;
  evidenceCoverageScore: number;
};

export function paperReviewMapRole(value: unknown): PaperReview["mapRole"] {
  return value === "foundation" || value === "milestone" ? value : "frontier";
}
export type QuickScreen = {
  canonicalId: string;
  isPaper: boolean;
  relevanceScore: number;
  qualityScore: number;
  screeningReason: string;
  horizon?: Horizon;
};
export type HorizonScanStats = {
  rawCandidates: number;
  candidates: number;
  newCandidates: number;
  queued: number;
  completed: boolean;
};
export type ScanWorkQueue = {
  scanMode: "full" | "fresh_only" | "quality_queue";
  discoveredCandidateIds: string[];
  candidateIds: string[];
  currentCandidateIds: string[];
  freshLaneActive: boolean;
  freshLaneCompleted: boolean;
  freshLaneCandidateIds: string[];
  freshLaneReviewedIds: string[];
  freshLaneDeferredIds: string[];
  screens: QuickScreen[];
  deepIds: string[];
  guardedFallbackIds: string[];
  deepSelectionOrigins: Record<string, "fresh" | "route" | "backlog">;
  selectionFailureReasons: Record<string, number>;
  deepCompletedIds: string[];
  deepDeferredIds: string[];
  evidenceExcludedIds: string[];
  retryDeepIds: string[];
  verificationIds: string[];
  verificationCompletedIds: string[];
  verificationDeferredIds: string[];
  verificationAttempts: Record<string, number>;
  draftRegenerationAttempts: Record<string, number>;
  evidenceIds: string[];
  evidenceCompletedIds: string[];
  rescueScreenIds: string[];
  rescueScreened: boolean;
  rawCandidateCount: number;
  newCandidateCount: number;
  screenFailureCount: number;
  deepFailureCount: number;
  verificationFailureCount: number;
  pipelineVersion: string;
  horizonStats: Record<Horizon, HorizonScanStats>;
  frozenQueryPlan?: QueryPlan;
  resumeCheckpoint?: string;
};
export type StagedJobRow = ScanJobRow & { work_queue_json: string };
export type DirectionDiscoverySignal = {
  opportunityEn: string;
  watchSignalEn: string;
  evidenceGapEn: string;
  nextSearchQuery: string;
  confidence: number;
  evidenceCanonicalIds: string[];
  updatedAt: string;
};
export type MapTrackContext = {
  id: string;
  title_zh: string;
  title_en: string;
  summary_en: string;
  search_queries: string;
  intelligence_json: string;
  intelligence_updated_at: string | null;
};
