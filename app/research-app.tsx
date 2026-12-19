"use client";
import "./workspace-theme.css";
import { routeScopeRevisionPrefix } from "../lib/research-route-evolution";
import './workspace-access.css';
import {loadResearchEntry} from "./components/load-research-entry";
import {WorkspaceWelcome} from './components/workspace-welcome';
import {WorkspaceLoading} from './components/workspace-loading';
import {WorkspacePanelBoundary} from "./components/workspace-panel-boundary";
import {WorkspaceAccess} from './components/workspace-access';
import {SpaceManagementList,type ManagedSpace} from './components/space-management-list';
import './space-management.css';
import {PaperPanelNavigation} from './components/paper-panel-navigation';
import {verifiedOverview} from '../lib/verified-overview';
import {editorialFullText, isMetropolitanFibrePaper} from '../lib/paper-source-identity';
import type {PaperPanel} from '../lib/workspace-navigation';
import {readWorkspaceStartup, type WorkspaceSpace as Space, type WorkspaceStartup} from '../lib/workspace-startup';
import type {WorkspaceSession} from '../lib/workspace-identity';
import "./today-focus.css";
import {useLiveRecommendations} from "./components/use-live-recommendations";
import {usePublicationVersions} from "./components/use-publication-versions";
import {useTaskBrief} from "./components/use-task-brief";
import {useTodayCovers} from "./components/today-figures";
import {TodayEditionPicker} from "./components/today-edition-picker";
import {TaskBriefEvidence} from "./components/brief-evidence-panel";
import {publishedBriefReading, taskBriefOverview} from "../lib/task-brief-presentation.mjs";
import {useLibrarySearch} from "./components/use-library-search";
import {librarySearchText} from "../lib/library-search-text";
import {digestOverview} from "../lib/digest-overview.mjs";
import {discoveryTriggerLabel, TodayDiscoveryStatus} from "./components/today-discovery-status";
import ShareSnapshotDialog, { type SnapshotDraft } from "./components/share-snapshot-dialog";
import "./components/share-snapshot-dialog.css";
import { RecommendationMemoryLink } from "./components/recommendation-memory-link";
import {readSavedJson,readSavedPaper,SavedReadError,savedReadFailure} from '../lib/saved-read';
import { MemoryResume } from "./components/memory-resume";
import { workspaceFetch as fetch } from "../lib/workspace-request";
import {workbookLookup} from '../lib/workbook-lookup';
import {useWorkspaceSnapshot} from "./components/use-workspace-snapshot";


import { ModelSettingsPanel } from "./components/model-settings-panel";
import { DraftRecovery } from "./components/draft-recovery";
import { sessionDraftKey, readSessionDraft, writeSessionDraft, clearSessionDraft } from "../lib/session-draft";
import { ImportProfileReview } from "./components/import-profile-review";
import "./dialog-workspace.css";
import "./navigation-workspace.css";
import { memoryLocation, readWorkspaceLocation, researchRouteTab as resolveResearchRouteTab, routeMaterialLocation, workspaceHash, type ResearchRouteTab, type ResearchRouteSubview, type MemoryLocation, type MemorySection, type RouteMaterialLocation, type WorkspaceLocation } from "../lib/workspace-navigation";
import { focusWorkspaceSection } from "../lib/workspace-section-navigation";
import "./components/research-memory-sources.css";
import { type AbstractPaperStatus } from "./components/quality-review-status";
import { supplementaryReading, fieldBriefReading } from "../lib/supplementary-reading.mjs";

import { FormEvent, type ComponentProps, type ComponentType, type DOMAttributes, type ReactNode, lazy, Suspense, useEffect, useEffectEvent, useCallback, useMemo, useRef, useState } from "react";
import { MathText } from "./components/math-text";
import { InterfaceIcon, type InterfaceIconName } from "./components/interface-icon";
import type { GraphDeskPaper } from "./components/graph-research-desk";
import type { GraphTaskContext } from "../lib/graph-task";
import {useRouteSelections} from "./components/use-route-selection";
import {useComparisonWorkspace} from "./components/use-comparison-workspace";
import {comparisonInputKey,readComparisonInput} from '../lib/comparison-input';
import {paperUserStateView} from '../lib/paper-user-state.mjs';
import "./components/graph-research-desk.css";
import { GraphTaskNavigation } from "./components/graph-task-navigation";
import { LearningStageNavigation } from "./components/learning-stage-navigation";
import { LearningSessionEntry } from "./components/learning-session-entry";
import "./learning-workspace.css";
import "./paper-workspace.css";
import "./comparison-workspace.css";
import "./memory-workspace.css";
import { usePaperArtwork } from "./components/use-paper-artwork";

import { RouteSavedJudgment, RouteSecondaryLinks, RouteSecondaryPage } from "./components/route-secondary-pages";
import "./components/problem-reading.css";
import "./components/learning-planning.css";
import { SynthesisPreparation } from "./components/synthesis-preparation";
import type { synthesisPreparation } from "../lib/synthesis-preparation";
import "./route-reading.css";
import "./product-design.css";
import type { WorkbookSource, WorkbookState } from "../lib/research-workbook";
import { learningBrowseStep, canChangeLearningStep, nextReadableLearningStep } from "../lib/learning-browse";
import type { ImportSourceKind, ResearchImportRecord, ResearchProfileAnalysis } from "../lib/research-profile";
import { emptyResearchMapState, researchRouteOperationalStatus, selectResearchRouteAttention, type ResearchDirectionRole, type ResearchMapState, type ResearchRouteAttentionKind, type ResearchTrack, type ResearchTrackPaper } from "../lib/research-map";
import { learningDiscoveryDelay, learningPathResultMessage, learningResourcePaperId, type LearningPathState, type LearningPathStep, type LearningResource } from "../lib/learning-path";
import { monitorScanCompletionLabel, shouldWakeLearningQualityQueue } from "../lib/monitor-quality-queue.mjs";
import { isDatabaseVerifiedCitationEdge, isVerifiableSimilarityNeighborEdge, paperNetworkEdgeKey, selectMultiOriginCandidates, selectVerifiableOneHopEdges, type MultiOriginIntent } from "../lib/paper-network";
import type { ResearchNetworkCandidate, ResearchNetworkExpandResponse, ResearchNetworkSeed, ResearchNetworkSimilarityEdge } from "../lib/research-network";
import { archiveQualityStagePresentation, isRecommendationQualityStage, routeDiscoveryPresentation } from "../lib/discovery-archive-semantics.mjs";
import { shouldReclaimMonitorLease } from "../lib/monitor-follower-control.mjs";
import { shouldBlockManualMonitorStart } from "../lib/monitor-runtime-control.mjs";
import { shanghaiDateKey, todayMonitorWakeAt } from "../lib/monitor-automation.mjs";
import { dateDescribesPreprint, activityDay, activityDateTime, activityTimestamp, publicationDateLabel } from "../lib/workspace-time";
import {primaryTechRxivDoi} from "../lib/registry-doi";
import type { ModelIssuer } from "../lib/model-settings-request";
import {formatAskEvidenceBadge, formatAskModelSummary, type AskEvidenceDepth} from "../lib/ask-evidence-presentation";
import { modelConnectionFailureState, modelConnectionProblemCopy } from "../lib/model-connection-state";
import { ModelSettingsRejection, modelSettingsRequest } from "../lib/model-settings-request";
import { activateModalFocus, dialogButton } from "../lib/modal-focus";
import { briefPaperEntries, remainingBriefEntries, coverageIdentity, scanDisplayProgress, scanFunnel, isReadReference, resumeReading, manualLibraryLinks, readingQueueExclusions, nextReadingPaperId } from "../lib/today-presentation.mjs";
import { TodayContinuation } from './components/today-continuation';
import { comparisonLocation as savedComparisonLocation, readComparisonLocation } from "../lib/workbook-continuation";
import { useWorkspaceNavigation } from "./components/use-workspace-navigation";
import { useComparisonTask } from "./components/use-comparison-task";
import { usePaperNetworkNavigation } from "./components/use-paper-network-navigation";
import { PrimaryLibrary } from "./components/primary-library";
import { useActionDisclosure } from "./components/use-action-disclosure";
import { learningEvidenceLabel, learningResourceSignals, learningTime, readingStatusLabel, researchPaperYear, researchRoleLabel } from "../lib/research-workspace-presentation";
import {
  buildNetworkPaperNodes,
  researchNetworkOriginKey,
  candidateBelongsToTab,
  networkCandidateFitLabel,
  currentOriginEvidenceCount,
  researchNetworkSourceLabel,
  isResearchNetworkExpandResponse,
  researchNetworkHasNoNewCandidates,
  researchNetworkIssueSummary,
  buildExternalNetworkPaperNodes,
  externalNetworkEdges,
  networkRelationLabel,
  networkEvidenceLabel,
  paperNetworkSourceNotice,
  type NetworkPaperNode,
  type PaperDiscoveryTab,
} from "./components/paper-network-graph";
// Only load tools when their own view is opened. Keep a failed transfer
// local to that panel so the rest of the workspace and its drafts survive.
function deferredPanel<P extends {locale: Locale}>(load: () => Promise<{default: ComponentType<P>}>) {
  const Panel = lazy(load);
  return function OnDemandPanel(props: P) {
    return <DeferredWorkspacePanel locale={props.locale}><Panel {...props} /></DeferredWorkspacePanel>;
  };
}

const EmailSubscription = deferredPanel(async () => ({ default: (await import("./components/email-subscription")).EmailSubscription }));
const LibraryComparisonControls = deferredPanel(async () => ({ default: (await import("./components/library-comparison-controls")).LibraryComparisonControls }));
const SelectionBar = lazy(async () => ({ default: (await import("./components/route-selection-bar")).RouteSelectionBar }));
// The tray is fixed or absent. A full-height inline placeholder above the
// library would move a paper while the reader was pressing its title.
function RouteSelectionBar(props: ComponentProps<typeof SelectionBar>) {
  const pending = <span className={props.selection.value.papers.length ? "pi-route-selection-bar pi-selection-wait" : "sr-only pi-selection-wait"}
    role="status" style={{pointerEvents:"none"}}>{props.locale==="zh" ? "正在载入比较选材栏…" : "Loading the comparison tray…"}</span>;
  return <WorkspacePanelBoundary locale={props.locale} selectionBar>
    <Suspense fallback={pending}><SelectionBar {...props}/></Suspense>
  </WorkspacePanelBoundary>;
}
const LearningStageWorkspace = deferredPanel(async () => ({ default: (await import("./components/learning-stage-workspace")).LearningStageWorkspace }));
const ResearchPreferencesPanel = deferredPanel(async () => ({ default: (await import("./components/research-preferences-panel")).ResearchPreferencesPanel }));
const ResearchMaintenance = deferredPanel(async () => ({ default: (await import("./components/research-maintenance")).ResearchMaintenance }));
const ResearchSourceSuggestions = deferredPanel(async () => ({ default: (await import("./components/research-source-suggestions")).ResearchSourceSuggestions }));
const QualityReviewStatus = deferredPanel(async () => ({ default: (await import("./components/quality-review-status")).QualityReviewStatus }));
const LearningGoalPlanner = deferredPanel(async () => ({ default: (await import("./components/learning-goal-planner")).LearningGoalPlanner }));
const LearningPathHeader = deferredPanel(async () => ({ default: (await import("./components/learning-goal-planner")).LearningPathHeader }));
const WorkbookPractice = deferredPanel(async () => ({ default: (await import("./components/workbook-practice")).WorkbookPractice }));
const RouteComparisonQuestion = deferredPanel(async () => ({ default: (await import("./components/route-materials")).RouteComparisonQuestion }));
const RouteMaterials = deferredPanel(async () => ({ default: (await import("./components/route-materials")).RouteMaterials }));
const RouteSimilarityExplorer = deferredPanel(async () => ({ default: (await import("./components/route-similarity-explorer")).RouteSimilarityExplorer }));
const CitationFlowWorkbench = deferredPanel(async () => ({ default: (await import("./components/citation-flow-workbench")).CitationFlowWorkbench }));
const AnswerMarkdown = lazy(() => import("./components/answer-markdown").then(module => ({ default: module.AnswerMarkdown })));
const GraphResearchDesk = lazy(() => import("./components/graph-research-desk").then(module => ({ default: module.GraphResearchDesk })));
const LibraryExplorer = lazy(() => import("./components/library-explorer").then(module => ({ default: module.LibraryExplorer })));
const SynthesisReading = lazy(() => import("./components/synthesis-reading").then(module => ({ default: module.SynthesisReading })));
const loadPaperReading = () => import("./components/paper-reading-content");
type PaperReadingModule = Awaited<ReturnType<typeof loadPaperReading>>;
const LazyPaperReading = lazy(loadPaperReading);
const ReadingCalendar = lazy(() => import("./components/reading-calendar").then(module => ({ default: module.ReadingCalendar })));
const ResearchEntry = lazy(() => loadResearchEntry().then(module => ({ default: module.ResearchEntry })));
const ResearchLeads = lazy(() => import("./components/research-leads").then(module => ({ default: module.ResearchLeads })));
const ResearchMemoryNotebook = lazy(() => import("./components/research-memory-notebook").then(module => ({ default: module.ResearchMemoryNotebook })));
const ResearchStart = lazy(() => import("./components/research-start").then(module => ({ default: module.ResearchStart })));
const ResearchWorkbook = lazy(() => import("./components/research-workbook").then(module => ({ default: module.ResearchWorkbook })));
const RouteReferenceViews = lazy(() => import("./components/route-reference-views").then(module => ({ default: module.RouteReferenceViews })));
const RouteStart = lazy(() => import("./components/route-start").then(module => ({ default: module.RouteStart })));
const RouteAssessment = lazy(() => import("./components/route-assessment").then(module => ({ default: module.RouteAssessment })));
const RouteDesigner = lazy(() => import("./components/route-designer").then(module => ({default:module.RouteDesigner})));
const ReadingBranch = lazy(() => import("./components/route-designer").then(module => ({default:module.ReadingBranch})));
const RevisionInvitation = lazy(() => import("./components/route-revision-invite").then(module => ({default:module.RevisionInvitation})));
const RouteEvolutionWorkbench = lazy(() => import("./components/route-evolution-workbench").then(module => ({ default: module.RouteEvolutionWorkbench })));

function DeferredWorkspacePanel({ locale, children, loadingLabel, savedContent }: { locale: "zh" | "en"; children: ReactNode; loadingLabel?: string; savedContent?: ReactNode }) {
  return <WorkspacePanelBoundary locale={locale} savedContent={savedContent}><Suspense fallback={savedContent ?? <section className="pi-deferred-surface" role="status"><span aria-hidden="true">◌</span>{loadingLabel ?? (locale === "zh" ? "正在载入工作区…" : "Loading workspace…")}</section>}>{children}</Suspense></WorkspacePanelBoundary>;
}

type Locale = "zh" | "en";
type ModelConnectionState = "unconfigured" | "checking" | "connected" | "invalid" | "configured" | ReturnType<typeof modelConnectionFailureState>;
type View = "today" | "threads" | "thread-detail" | "learn" | "library" | "memory" | "paper-detail" | "workbook";
type LibraryFilter = "inbox" | "accepted" | "all" | "dismissed";
type InboxFilter = "all" | "unseen" | "seen" | "snoozed";
type LibraryStageFilter = "all" | "evaluated";
type LibrarySort = "priority" | "newest" | "published" | "quality";
type ResearchMapMode = "directions" | "papers";
type PaperNetworkBuildPhase = "verified" | "pi" | null;
const SHOW_INTERNAL_QUALITY_UI = false;
type User = { userId: string; displayName: string; email: string; fullName: string | null };
type Localized = { zh: string; en: string };
type RouteDiscoveryKind = "route_foundation" | "route_milestone" | "route_frontier" | "route_gap" | "route_synthesis" | "route_network" | "route_version_shadow" | "route_learning" | "route_classic" | "route_search";
type RouteDiscoveryType = "route_search" | "gap" | "synthesis" | "citation_network";
type MonitorPaper = {
  savedAbstract?: string;
  journalDoi?: string | null;
  journalPublishedOnline?: string | null;
  journalPublishedAt?: string | null;
  preprintUrl?: string | null;
  preprintPublishedAt?: string | null;
  canonicalId?:string;
  comparisonEligibility?:import("../lib/comparison-eligibility").ComparisonEligibility;
  routeMembership?:{status:"included"|"excluded";category:string};
  id: string;
  doi: string | null;
  title: string;
  authors: string;
  venue: string;
  url: string;
  publishedAt: string | null;
  horizon: "days" | "months" | "years";
  citationCount: number;
  relevanceScore: number;
  discoveredAt: string;
  recommendedAt?: string | null;
  recommendationOrigin?: "current_discovery" | "backlog_review";
  summaryZh: string;
  summaryEn: string;
  demoReadingContext?: {paperId:string;evidenceZh:string;evidenceEn:string} | null;
  whyReadZh: string;
  whyReadEn: string;
  qualityScore: number;
  priorityVenue: boolean;
  analysisSource: string;
  screeningReason: string;
  discoverySources?: Array<{ key: string; labelZh: string; labelEn: string }>;
  userState: "unseen" | "seen" | "snoozed" | "accepted" | "dismissed";
  showCount: number;
  saved: boolean;
  feedback: string | null;
  firstShownAt: string | null;
  lastShownAt: string | null;
  openedAt: string | null;
  snoozedUntil: string | null;
  readingStatus: "unread" | "queued" | "reading" | "read" | "mastered" | "cited";
  readingNote: string;
  proposedRecommendationTier: "must_read" | "browse" | "reserve";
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
  // Demo fixtures have no server-side question reader.
  researchProblemId?: string;
  researchProblemImpactZh?: string;
  researchProblemImpactEn?: string;
  researchDecisionZh?: string;
  researchDecisionEn?: string;
  publicationWarning?: {zh:string; en:string};
  verificationStatus: "not_required" | "pending" | "verified" | "revised" | "degraded";
  verificationCoverageScore: number;
  verificationPhase?: "not_required" | "awaiting_audit" | "awaiting_correction" | "awaiting_recheck" | "verified" | "revised" | "withheld";
  discoveryOrigin?: {
    kind: RouteDiscoveryKind;
    trackId: string;
    trackTitleZh: string;
    trackTitleEn: string;
    sourceLabelZh: string;
    sourceLabelEn: string;
    impactZh: string;
    impactEn: string;
  } | null;
  discoveryType?: RouteDiscoveryType | null;
  discoveryTrack?: { id: string; titleZh: string; titleEn: string } | null;
  qualityStage?: "awaiting_evidence" | "queued" | "discovered" | "reviewed" | "reviewing" | "recommended" | null;
};
type FeedbackRouteEvidence = {
  status: "pending" | "confirmed" | "dismissed";
  trackId: string;
  trackTitleZh: string;
  trackTitleEn: string;
  qualityEligible: boolean;
  formal: boolean;
  changed: boolean;
};
type ResearchSynthesisSource = {
  claimId: string;
  paperId: string;
  title: string;
  authors: string;
  venue: string;
  publishedAt: string | null;
  evidenceQuote: string;
  locator: string;
  sourceUrl: string;
  evidenceLevel: "metadata" | "abstract" | "fulltext";
};
type ResearchSynthesisStatement = {
  id: string;
  kind: "consensus" | "disagreement" | "qualification" | "method_lineage" | "evidence_gap";
  titleZh: string;
  titleEn: string;
  textZh: string;
  textEn: string;
  confidence: number;
  sourcePaperIds: string[];
  sources: ResearchSynthesisSource[];
};
type ResearchSynthesis = {
  status: "empty" | "generating" | "ready" | "partial" | "error";
  questionZh: string;
  questionEn: string;
  overviewZh: string;
  overviewEn: string;
  changeSummaryZh: string;
  changeSummaryEn: string;
  nextSearchQuery: string;
  nextSearchSourceStatementId: string | null;
  confidence: number;
  sourcePaperCount: number;
  fulltextPaperCount: number;
  claimCount: number;
  availablePaperCount: number;
  availableFulltextPaperCount: number;
  availableClaimCount: number;
  preparation?: ReturnType<typeof synthesisPreparation>;
  canGenerate: boolean;
  stale: boolean;
  model: string;
  error: string | null;
  analyzedAt: string | null;
  updatedAt: string | null;
  statements: ResearchSynthesisStatement[];
};
type ResearchProblemHypothesis = {
  id: string;
  statement: string;
  rationale: string;
  status: "proposed" | "confirmed" | "rejected";
  confidence: number;
  sourceStatementIds: string[];
  position: number;
};
type ResearchProblemAssessment = {
  id: string;
  inputRevision: string;
  summaryZh: string;
  summaryEn: string;
  changeZh: string;
  changeEn: string;
  uncertaintyZh: string;
  uncertaintyEn: string;
  nextDecisionZh: string;
  nextDecisionEn: string;
  nextSearchQuery: string;
  hypothesisImpacts: Array<{ hypothesisId: string; relation: "supports" | "challenges" | "qualifies" | "method" | "gap"; explanationZh: string; explanationEn: string; confidence: number; sourceStatementIds: string[] }>;
  sourceStatementIds: string[];
  confidence: number;
  model: string;
  createdAt: string;
  stale: boolean;
};
type ResearchProblemAction = {
  id: string;
  assessmentId: string | null;
  kind: "read" | "compare" | "verify" | "search" | "decide";
  titleZh: string;
  titleEn: string;
  rationaleZh: string;
  rationaleEn: string;
  status: "proposed" | "accepted" | "done" | "dismissed";
  position: number;
  completedAt: string | null;
  updatedAt: string;
  run: null | {
    id: string;
    status: "queued" | "running" | "ready" | "failed";
    progress: number;
    stage: string;
    inputRevision: string;
    headlineZh: string;
    headlineEn: string;
    resultZh: string;
    resultEn: string;
    decisionZh: string;
    decisionEn: string;
    limitationsZh: string;
    limitationsEn: string;
    searchQuery: string;
    deliverable: {
      steps?: Array<{ titleZh: string; titleEn: string; detailZh: string; detailEn: string; paperIds: string[]; claimIds: string[] }>;
      comparisonRows?: Array<{ dimensionZh: string; dimensionEn: string; findingZh: string; findingEn: string; paperIds: string[]; claimIds: string[] }>;
    };
    sourcePaperIds: string[];
    sourceClaimIds: string[];
    sourcePapers: Array<{ id: string; title: string; authors: string; venue: string; publishedAt: string | null; url: string }>;
    model: string;
    verificationStatus: "pending" | "verified" | "revised" | "degraded";
    verificationCoverageScore: number;
    error: string | null;
    startedAt: string;
    completedAt: string | null;
    updatedAt: string;
  };
};
type ResearchProblemStage = "literature" | "theory" | "method" | "experiment" | "writing";
type ResearchProblemState = {
  problem: null | {
    id: string;
    status: "draft" | "active" | "paused" | "resolved";
    workingLanguage: "zh" | "en";
    question: string;
    objective: string;
    scope: string;
    successCriteria: string;
    stage: ResearchProblemStage;
    model: string;
    sourceRevision: string;
    confirmedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  hypotheses: ResearchProblemHypothesis[];
  assessment: ResearchProblemAssessment | null;
  actions: ResearchProblemAction[];
  evidence: { synthesisReady: boolean; statementCount: number; synthesisRevision: string; canDraft: boolean; canAssess: boolean };
};
type MonitorPreferences = {
  profileKey: string;
  profileNameZh: string;
  profileNameEn: string;
  priorityVenues: string[];
  explorationMode: "focused" | "balanced" | "open";
  trackedAuthors: string[];
  userModified: boolean;
};
type PreferenceSignal = {
  id: string;
  layer: "explicit" | "inferred";
  kind: string;
  labelZh: string;
  labelEn: string;
  evidence: string;
  confidence: number;
  effectiveConfidence: number;
  sourceType: string;
  sourcePaperId?: string | null;
  observedAt: string;
  expiresAt: string | null;
};
type ExplorationBranch = {
  id: string;
  horizon: "days" | "months" | "years";
  sourceKey: string;
  channel: string;
  queryText: string;
  nextCursor: number;
  attempts: number;
  candidates: number;
  newCandidates: number;
  discoveryYield: number;
  zeroYieldStreak: number;
  status: "exploring" | "revisit" | "cooling" | "error";
  cooldownUntil: string | null;
  firstScannedAt: string | null;
  lastScannedAt: string | null;
  error: string | null;
};
type ReadingMemory = {
  paperId: string;
  title: string;
  authors: string;
  venue: string;
  readingStatus: string;
  noteExcerpt: string;
  analysisStatus: string;
  takeawayZh: string;
  takeawayEn: string;
  methodsZh: string[];
  methodsEn: string[];
  questionsZh: string[];
  questionsEn: string[];
  connectionsZh: string[];
  connectionsEn: string[];
  topicsZh: string[];
  topicsEn: string[];
  trackId: string | null;
  model: string;
  error: string | null;
  analyzedAt: string | null;
  updatedAt: string;
};
type ResearchNotification = {
  id: string;
  kind: string;
  priority: string;
  titleZh: string;
  titleEn: string;
  bodyZh: string;
  bodyEn: string;
  actionView: string;
  paperIds?: string[];
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
};
const ACTION_NOTIFICATION_KINDS = new Set(["must_read", "route_change", "weekly_review", "reading_reminder"]);
type MonitorStatus = "idle" | "scanning" | "discovering_days" | "discovering_months" | "discovering_years" | "deduplicating" | "screening" | "deep_reviewing" | "reviewing" | "saving" | "briefing" | "ready" | "error";
type MonitorState = {
  todayCovers?:Record<string,import("../lib/paper-figure").PaperFigure>;
  status: MonitorStatus;
  lastRunAt: string | null;
  nextRunAt: string | null;
  newCount: number;
  scannedCount: number;
  knownCount: number;
  resolvedPaperId?: string;
  explorationRound?: number;
  error: string | null;
  alreadyAdvancing?: boolean;
  alreadyRunning?: boolean;
  leaseOwner?: boolean;
  leaseToken?: string | null;
  leaseGeneration?: number;
  leaseExpiresAt?: string | null;
  leaseActive?: boolean;
  advanceInFlight?: boolean;
  progressOnly?: boolean;
  idempotentReplay?: boolean;
  automationDeferred?: boolean;
  cadenceHours: number;
  lastTrigger?: string;
  automation?: {
    userEnabled?: boolean;
    dailySearchEnabled?: boolean;
    enabled: boolean;
    paused?: boolean;
    pauseReason?: "user_paused" | "unattended_runs" | "inactive" | "daily_budget" | "model_unavailable" | "space_deleted" | null;
    pauseMessageZh?: string;
    pauseMessageEn?: string;
    pausedAt?: string | null;
    lastUserActivityAt?: string | null;
    scheduledRunsSinceActivity?: number;
    pendingRecommendations?: number;
    dailyRequests?: number;
    dailyTokens?: number;
    limits?: { scheduledRunsWithoutActivity: number; inactiveDays: number; dailyRequests: number; dailyTokens: number };
    cadenceHours: number;
    schedulerCheckMinutes: number;
    errorRetryMinutes: number;
    singleRunLock: boolean;
  };
  analysisBudget?: {
    used: number;
    limit: number | null;
    remaining: number | null;
    minimumToStart: number;
    available: boolean;
    fullAvailable?: boolean;
    compactAvailable?: boolean;
    recommendedMode?: "full" | "fresh_only" | "wait";
    compactMinimum?: number;
    estimatedFullScans?: number | null;
    backgroundRemaining?: number | null;
    backgroundAvailable?: boolean;
    protectedForOtherSpaces?: number;
    resetsAt: string;
    unlimited?: boolean;
  };
  source: string;
  horizons: string[];
  preferences?: MonitorPreferences;
  papers: MonitorPaper[];
  qualityQueue?: { pendingCount: number; verificationCount: number; retryCount: number; awaitingAbstractCount: number; abstractRetryAt: number | null; observedAt: string; abstractPapers?: AbstractPaperStatus[] } | null;
  savedCandidatePapers?: MonitorPaper[];
  historyPapers?: MonitorPaper[];
  historyCounts?: { all: number; inbox: number; unseen: number; seen: number; snoozed: number; accepted: number; saved: number; dismissed: number; reading?: Record<string, number> };
  scanJob?: {
    id: string;
    status: string;
    currentHorizon: string;
    currentSource: string;
    progress: number;
    discoveredCount: number;
    reviewedCount: number;
    recommendedCount: number;
    newCandidateCount?: number;
    duplicateCount?: number;
    rejectedCount?: number;
    candidateCount?: number;
    deepCandidateCount?: number;
    deepCompletedCount?: number;
    deepDeferredCount?: number;
    verificationTargetCount?: number;
    verificationCompletedCount?: number;
    verificationPendingCount?: number;
    horizonStats?: Array<{
      horizon: "days" | "months" | "years";
      status: "pending" | "searching" | "complete";
      candidates: number | null;
      rawCandidates: number | null;
      newCandidates: number | null;
      queued: number | null;
      screened: number;
    }>;
    pipelineVersion?: string;
    scanMode?: "full" | "fresh_only" | "quality_queue";
    needsRefresh?: boolean;
    attempt?: number;
    triggerSource?: string;
    resumeOfJobId?: string | null;
    checkpoint?: string;
    failureKind?: string;
    failureSource?: string;
    retryCount?: number;
    nextRetryAt?: string | null;
    lastSuccessfulStage?: string;
    lastSuccessfulSource?: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  } | null;
  coverage?: Array<{
    sourceKey: string;
    channel: string;
    attempts: number;
    candidates: number;
    newCandidates: number;
    lastScannedAt: string | null;
    healthy: boolean;
  }>;
  queryPlan?: {
    planDate: string;
    explorationMode: string;
    queryCount: number;
    rationaleZh: string;
    rationaleEn: string;
    model: string;
    degraded: boolean;
  } | null;
  preferenceSignals?: PreferenceSignal[];
  mapChanges?: Array<{
    id: string;
    kind: string;
    titleZh: string;
    titleEn: string;
    summaryZh: string;
    summaryEn: string;
    confidence: number;
    createdAt: string;
    trackTitleZh: string;
    trackTitleEn: string;
    paperId: string;
    paperTitle: string;
  }>;
  qualityMetrics?: {
    windowDays: number;
    scans: number;
    candidates: number;
    reviewed: number;
    recommended: number;
    recommendationYield: number;
    decisions: number;
    accepted: number;
    dismissed: number;
    acceptanceRate: number;
    requests: number;
    inputTokens: number;
    outputTokens: number;
  };
  discoveryPerformance?: {
    sources: Array<{ sourceKey: string; channel: string; papers: number; accepted: number; dismissed: number; acceptanceRate: number }>;
    tracks: Array<{ trackId: string; titleZh: string; titleEn: string; papers: number; accepted: number; acceptanceRate: number }>;
  };
  operationsDashboard?: {
    periodDays: number;
    totals: { scans: number; candidates: number; newCandidates: number; duplicatesAvoided: number; reviewed: number; recommended: number; rejected: number; tokens: number; recommendationYield: number; duplicateAvoidanceRate: number; tokensPerRecommendation: number; acceptanceRate: number };
    daily: Array<{ date: string; scans: number; candidates: number; newCandidates: number; duplicatesAvoided: number; reviewed: number; recommended: number; rejected: number; tokens: number }>;
    horizons: Array<{ horizon: "days" | "months" | "years"; branches: number; attempts: number; candidates: number; newCandidates: number; cooling: number; discoveryYield: number }>;
    tiers: Record<string, number>;
    feedbackReasons: Array<{ reasonCode: string; decision: string; count: number }>;
  };
  explorationLedger?: ExplorationBranch[];
  readingMemories?: ReadingMemory[];
  dailyBrief?: {
    date: string;
    isCurrent: boolean;
    status: string;
    headlineZh: string;
    headlineEn: string;
    overviewZh: string;
    overviewEn: string;
    signalsZh: string[];
    signalsEn: string[];
    readingPlanZh: string[];
    readingPlanEn: string[];
    watchlistZh: string[];
    watchlistEn: string[];
    paperIds: string[];
    metrics: Record<string, number>;
    model: string;
    error: string | null;
    updatedAt: string;
  } | null;
  weeklyReview?: {
    weekKey: string;
    status: string;
    titleZh: string;
    titleEn: string;
    overviewZh: string;
    overviewEn: string;
    gainsZh: string[];
    gainsEn: string[];
    gapsZh: string[];
    gapsEn: string[];
    nextStepsZh: string[];
    nextStepsEn: string[];
    sourceDays: number;
    model: string;
    error: string | null;
    updatedAt: string;
  } | null;
  notifications?: ResearchNotification[];
  unreadNotificationCount?: number;
  pilotEvaluation?: {
    targetDays: number;
    elapsedDays: number;
    firstScanAt: string | null;
    complete: boolean;
    attempts: number;
    succeeded: number;
    failed: number;
    activeDays: number;
    criteria: Array<{ id: string; status: "pass" | "watch" | "waiting"; value: number; target: number }>;
    summary: { reliability: number; acceptanceRate: number; wrongTypeReports: number; continuity: number; activeHorizons: number; duplicatesAvoided: number; tokensPerRecommendation: number };
  };
  suggestedAuthors?: string[];
  cached?: boolean;
  throttled?: boolean;
  retryAfterMinutes?: number;
};
type ImportedMaterial = { name: string; text: string; chars: number; truncated: boolean };

const copy = {
  zh: {
    today: "今日",
    threads: "研究",
    learn: "学习",
    library: "论文库",
    memory: "研究记忆",
    researchRadar: "研究雷达",
    knowledge: "知识与记忆",
    currentSpace: "当前研究空间",
    switchSpace: "切换研究空间",
    newSpace: "新建研究空间",
    privateSpace: "独立空间",
    isolated: "数据与其他方向隔离",
    askPlaceholder: "向 Pi 提问，或搜索当前研究空间",
    askPi: "询问 Pi",
    connected: "AI 模型已连接",
    setupRequired: "AI 模型待配置",
    workspaceLabel: "匿名浏览器工作区",
    todayDate: "2026 年 8 月 18 日 · 星期二",
    goodMorning: "早上好",
    reviewed: "Pi 正在监控三个研究时间层级",
    matched: "每个空间超过 24 小时后，会在你首次打开时自动扫描。",
    attention: "篇为本轮新发现",
    briefTime: "主题、重点期刊与学术图谱共同发现；DeepSeek 负责筛选与撰写",
    mustRead: "必须读",
    worthReading: "值得读",
    whyYou: "为什么与你有关",
    actuallyNew: "真正的新意",
    relevantTo: "关联研究线索",
    openAnalysis: "查看完整分析",
    save: "收藏",
    saved: "已收藏",
    relevant: "接受",
    notRelevant: "不相关",
    readLater: "稍后读",
    remindLater: "将在 3 天后再次提醒",
    inbox: "待处理",
    accepted: "已接受",
    ignored: "已忽略",
    unseen: "未看过",
    seenPending: "看过未处理",
    snoozed: "稍后提醒",
    historyOverview: "阅读收件箱",
    historyPromise: "只有真正进入屏幕并停留的论文才算看过；未决定的论文会按节奏再次出现。",
    historySearch: "搜索标题、作者、期刊或论文介绍",
    sortPriority: "优先处理",
    sortNewest: "最新发现",
    sortQuality: "质量最高",
    returnPending: "回到待处理",
    nextReminder: "再次进入推荐队列",
    neverViewed: "尚未实际看到",
    decisionNeeded: "等待你的决定",
    viewAnalysis: "查看分析",
    agentNote: "Pi 的本轮判断",
    spacePulse: "空间概况",
    activeThreads: "活跃线索",
    savedPapers: "核心论文",
    memorySignals: "记忆信号",
    quietThreads: "安静的线索",
    noUpdates: "今天没有重要进展",
    quietPromise: "Pi 不会为了活跃而制造推荐。",
    recentChanges: "研究变化",
    last24h: "过去 24 小时",
    allThreads: "所有研究线索",
    threadSubtitle: "持续监测的具体科研问题，而不是关键词订阅。",
    createThread: "新建线索",
    researchQuestion: "研究问题",
    understands: "Pi 对你的理解",
    interested: "主要关注",
    lessInterested: "较少关注",
    developments: "近期进展",
    monitoring: "监测设置",
    cadence: "每日一次",
    backThreads: "返回研究线索",
    buildPath: "构建学习路径",
    learnTitle: "学习路径",
    learnIntro: "Pi 会根据当前空间的知识状态，跳过你已经掌握的内容，构建到研究前沿的最短有效路径。",
    suggested: "基于当前研究空间推荐",
    prerequisites: "先修知识",
    foundation: "基础工作",
    modern: "现代框架",
    frontier: "当前前沿",
    whyRead: "为什么读",
    readSections: "建议阅读",
    startPath: "开始这条路径",
    libraryTitle: "论文收件箱与历史",
    libraryIntro: "未处理论文会一直保留并按节奏再次提醒；接受、收藏和忽略记录也不会丢失。",
    all: "全部",
    reading: "阅读中",
    finished: "已读完",
    added: "加入时间",
    status: "状态",
    memoryTitle: "Pi 在这个空间里记住了什么",
    memoryIntro: "每个研究空间拥有独立的兴趣、知识、活动和偏好记忆。",
    interestMemory: "兴趣记忆",
    knowledgeMemory: "知识记忆",
    activityMemory: "活动记忆",
    preferenceMemory: "偏好记忆",
    isolationBoundary: "空间隔离边界",
    isolationBody: "当前空间的提问、反馈、论文和偏好只会用于当前方向。切换空间后，Pi 会加载另一套独立上下文。",
    accountNote: "可以通过此浏览器使用。连接 ChatGPT 后，可在其他设备恢复工作区。",
    paperBack: "返回今日",
    recommendation: "推荐判断",
    coreContribution: "核心贡献",
    relation: "与你研究的关系",
    suggestedReading: "如果只有 20 分钟",
    askAboutPaper: "围绕这篇论文提问",
    spaceDialogTitle: "你的研究空间",
    spaceDialogIntro: "管理研究方向、现有空间与访问方式。",
    threadsCount: "条研究线索",
    papersCount: "篇论文",
    createSpaceTitle: "创建独立研究空间",
    spaceName: "空间名称",
    memberName: "使用者名称",
    spaceScope: "研究范围",
    cancel: "取消",
    create: "创建空间",
    creating: "正在创建",
    askTitle: "询问当前研究空间",
    askScope: "Pi 只会使用当前空间的研究记忆。",
    send: "发送",
    thinking: "Pi 正在结合研究记忆分析",
    previewMode: "安全预览",
    modelAnswer: "AI 实时回答",
    askExample: "最近哪些工作改变了高斯极值问题的核心假设？",
    close: "关闭",
    feedbackSaved: "已写入当前研究空间的记忆",
    profile: "工作区与设置",
    signOut: "退出",
    liveMonitor: "DeepSeek 审核后的真实论文",
    monitorIntro: "主题、重点期刊、arXiv、OpenAlex、Semantic Scholar 与引用网络共同补充候选，DeepSeek 按研究空间逐篇判断并撰写论文介绍和适读理由。",
    daysHorizon: "近 14 天",
    monthsHorizon: "近 6 个月",
    yearsHorizon: "近 5 年",
    daysFocus: "主打最新：快速捕捉刚出现的问题、结果和方法。",
    monthsFocus: "新且高质量：兼顾时效、相关性、来源质量与早期引用信号。",
    yearsFocus: "高质量且有用：优先可复用、能指导方法或研究路线的工作。",
    autoVisit: "开启本空间自动搜索后，后台按北京时间每日检索一次。打开「今日」可接手当天任务，刷新不会重复检索。",
    lastScan: "上次扫描",
    nextScan: "下次可扫描",
    neverScanned: "尚未扫描",
    scanning: "正在扫描主题、重点期刊与论文网络",
    scanReady: "扫描完成",
    scanError: "扫描暂时失败",
    scanNow: "立即扫描",
    scanningButton: "扫描中",
    knownPapers: "篇已去重记录",
    scannedPapers: "条入选候选",
    dedupeNote: "按 DOI 或标题指纹去重；新候选才会消耗完整评审 token。已通过的论文复用原有解读，未处理时按 1、3、14 天节奏再次提醒；被淘汰的候选仅在规则变化或满 90 天后重新审核。",
    noLivePapers: "当前没有通过 DeepSeek 严格评审的论文，Pi 不会用不相关结果填满列表。",
    manualCooling: "手动扫描一小时内只执行一次，已返回缓存结果。",
    prioritySources: "重点期刊与会议",
    editSources: "设置重点来源",
    systemProvided: "Pi 自动提供",
    userCustomized: "用户已修改",
    sourceSettingsTitle: "设置重点期刊与会议",
    sourceSettingsIntro: "Pi 已根据当前研究空间识别领域并提供默认来源。每行填写一个期刊或会议；你的修改只影响当前空间。",
    detectedDomain: "Pi 识别的领域",
    venuesLabel: "重点来源（每行一个）",
    saveSources: "保存并重新扫描",
    resetSources: "恢复 Pi 默认",
    savingSources: "正在保存",
    sourcesSaved: "关注来源已保存",
    introLabel: "论文介绍",
    whySuitable: "为什么适合读",
    priorityVenueLabel: "重点来源",
    aiBrief: "DeepSeek 评审",
    metadataBrief: "等待模型评审",
    openOriginal: "打开原文",
    citations: "引用",
    qualityScore: "推荐分",
    relevanceScoreLabel: "相关分",
    noHorizonPaper: "本轮没有足够强的推荐，Pi 不会为了填满列表而凑数。",
    realBrief: "真实研究简报",
    realBriefIntro: "优先展示你尚未处理、或到期需要再次提醒的真实论文。",
    topRecommendation: "当前首要推荐",
    moreRealPapers: "更多待处理推荐",
    realPapers: "篇真实论文",
    scanCandidates: "入选候选",
    aiAnalyzed: "已由 Pi 解读",
    recentDiscoveries: "最近发现",
    publicationInfo: "论文信息",
    recommendationSignals: "推荐信号",
    sourceRecord: "来源记录",
    currentSpaceFit: "当前空间匹配",
    sharePaper: "生成单篇快照",
    importResearch: "导入 AI 项目 / 研究资料",
    importIntro: "让 Pi 从聊天记录、已发表论文和公开项目材料中提取真实关注、知识基础、未解问题，并扩展可继续研究的方向。",
    importSafetyTitle: "上传前请确认资料可以公开处理",
    importSafetyBody: "不要上传未发表稿件、投稿或审稿材料、未公开项目书、内部资料、专利前材料、个人隐私或任何涉密内容。",
    importSafetyProcess: "文件仅在本次分析中提取文本并发送给 DeepSeek；Pi 不保存原文件或原始正文。生成的画像草稿会暂存，放弃即删除，确认后才用于推荐。",
    singleFile: "选择单个或多个文件",
    folderUpload: "选择文件夹",
    pasteConversation: "也可以粘贴聊天记录",
    analyzeMaterials: "生成研究画像草稿",
    analyzingMaterials: "DeepSeek 正在分析资料",
    confirmPublic: "我确认所选资料已经公开、可合法处理，不含未发表或涉密内容。",
    importDraftTitle: "研究画像草稿",
    importDraftNote: "这是 AI 推断，尚未影响推荐。请检查、修改或删除不准确的内容，再确认写入。",
    mainDirection: "提炼后的主方向",
    profileSummary: "研究画像摘要",
    subdirectionsLabel: "子方向与长期兴趣",
    openQuestionsLabel: "关注与未解决问题",
    futureDirections: "可继续研究的相关方向",
    evidenceConfidence: "证据置信度",
    confirmProfile: "确认写入当前空间",
    discardDraft: "放弃这份草稿",
    profileConfirmed: "研究画像已写入当前空间，之后的检索与推荐会使用它",
    rawNotStored: "原文件和原始正文不会保存",
    selectedMaterials: "已选择的资料",
    noMaterials: "尚未选择文件",
    supportedFiles: "支持 PDF、DOCX、JSON、Markdown、TXT、HTML 和 CSV；最多 12 个文件。",
    suspiciousBlocked: "疑似未发表、送审或涉密文件已被阻止",
    importFailed: "资料分析失败，请检查文件后重试",
    profileSources: "画像来源",
  },
  en: {
    today: "Today",
    threads: "Research",
    learn: "Learn",
    library: "Library",
    memory: "Research Memory",
    researchRadar: "Research radar",
    knowledge: "Knowledge & memory",
    currentSpace: "Current research space",
    switchSpace: "Switch research space",
    newSpace: "New research space",
    privateSpace: "Isolated space",
    isolated: "Data is isolated from other directions",
    askPlaceholder: "Ask Pi or search this research space",
    askPi: "Ask Pi",
    connected: "AI model connected",
    setupRequired: "AI model setup required",
    workspaceLabel: "Anonymous browser workspace",
    todayDate: "Tuesday, August 18, 2026",
    goodMorning: "Good morning",
    reviewed: "Pi monitors three research horizons",
    matched: "Each space scans on its first visit after the 24-hour window expires.",
    attention: "new in this scan",
    briefTime: "Topics, priority journals, and academic graphs discover candidates; DeepSeek screens and writes every recommendation",
    mustRead: "Must read",
    worthReading: "Worth reading",
    whyYou: "Why it matters to you",
    actuallyNew: "What is actually new",
    relevantTo: "Relevant thread",
    openAnalysis: "Open full analysis",
    save: "Save",
    saved: "Saved",
    relevant: "Accept",
    notRelevant: "Not relevant",
    readLater: "Read later",
    remindLater: "Pi will remind you again in 3 days",
    inbox: "Inbox",
    accepted: "Accepted",
    ignored: "Ignored",
    unseen: "Unseen",
    seenPending: "Seen, undecided",
    snoozed: "Remind later",
    historyOverview: "Reading inbox",
    historyPromise: "A paper counts as seen only after it actually enters the viewport. Undecided papers return on a deliberate cadence.",
    historySearch: "Search title, author, venue, or brief",
    sortPriority: "Action priority",
    sortNewest: "Newest found",
    sortQuality: "Highest quality",
    returnPending: "Return to inbox",
    nextReminder: "Returns to recommendations",
    neverViewed: "Not actually viewed",
    decisionNeeded: "Waiting for your decision",
    viewAnalysis: "View analysis",
    agentNote: "Pi's scan judgment",
    spacePulse: "Space pulse",
    activeThreads: "Active threads",
    savedPapers: "Core papers",
    memorySignals: "Memory signals",
    quietThreads: "Quiet threads",
    noUpdates: "No significant updates today",
    quietPromise: "Pi will not recommend for the sake of activity.",
    recentChanges: "Research changes",
    last24h: "Past 24 hours",
    allThreads: "All research threads",
    threadSubtitle: "Specific research questions under continuous monitoring—not keyword subscriptions.",
    createThread: "New thread",
    researchQuestion: "Research question",
    understands: "What Pi understands",
    interested: "Mainly interested in",
    lessInterested: "Less interested in",
    developments: "Recent developments",
    monitoring: "Monitoring",
    cadence: "Once daily",
    backThreads: "Back to threads",
    buildPath: "Build learning path",
    learnTitle: "Learning path",
    learnIntro: "Pi uses this space's knowledge state to skip what you already know and build the shortest effective path to the frontier.",
    suggested: "Suggested from this research space",
    prerequisites: "Prerequisites",
    foundation: "Foundations",
    modern: "Modern formulation",
    frontier: "Current frontier",
    whyRead: "Why read it",
    readSections: "Read",
    startPath: "Start this path",
    libraryTitle: "Paper inbox & history",
    libraryIntro: "Unresolved papers stay available and resurface on a measured schedule; accepted, saved, and ignored records remain in history.",
    all: "All",
    reading: "Reading",
    finished: "Finished",
    added: "Added",
    status: "Status",
    memoryTitle: "What Pi remembers in this space",
    memoryIntro: "Every research space has its own interest, knowledge, activity, and preference memory.",
    interestMemory: "Interest memory",
    knowledgeMemory: "Knowledge memory",
    activityMemory: "Activity memory",
    preferenceMemory: "Preference memory",
    isolationBoundary: "Space isolation boundary",
    isolationBody: "Questions, feedback, papers, and preferences in this space are used only for this direction. Switching spaces loads a separate context.",
    accountNote: "Use this browser, or connect ChatGPT to recover your workspace on other devices.",
    paperBack: "Back to Today",
    recommendation: "Recommendation",
    coreContribution: "Core contribution",
    relation: "Relation to your research",
    suggestedReading: "If you only have 20 minutes",
    askAboutPaper: "Ask about this paper",
    spaceDialogTitle: "Your research spaces",
    spaceDialogIntro: "Manage research directions, saved spaces and workspace access.",
    threadsCount: "threads",
    papersCount: "papers",
    createSpaceTitle: "Create an isolated research space",
    spaceName: "Space name",
    memberName: "Researcher name",
    spaceScope: "Research scope",
    cancel: "Cancel",
    create: "Create space",
    creating: "Creating",
    askTitle: "Ask the current research space",
    askScope: "Pi will use only this space's research memory.",
    send: "Send",
    thinking: "Pi is analyzing against your research memory",
    previewMode: "Safe preview",
    modelAnswer: "Live AI answer",
    askExample: "Which recent works changed the core assumptions in Gaussian extremality?",
    close: "Close",
    feedbackSaved: "Saved to this research space's memory",
    profile: "Workspace & settings",
    signOut: "Sign out",
    liveMonitor: "Real papers approved by DeepSeek",
    monitorIntro: "Topics, priority journals, arXiv, OpenAlex, Semantic Scholar, and citation frontiers supply candidates; DeepSeek judges each one against this research space and writes the briefing.",
    daysHorizon: "Past 14 days",
    monthsHorizon: "Past 6 months",
    yearsHorizon: "Past 5 years",
    daysFocus: "Newest first: catch problems, results, and methods that just appeared.",
    monthsFocus: "New and high quality: balance recency, relevance, venue quality, and early citation signals.",
    yearsFocus: "High quality and useful: prioritize reusable work that guides methods or research direction.",
    autoVisit: "Enable automatic search for a daily background search on Shanghai time. Today shares the same daily run, including after refresh.",
    lastScan: "Last scan",
    nextScan: "Next eligible scan",
    neverScanned: "Not scanned yet",
    scanning: "Scanning topics, priority journals, and paper networks",
    scanReady: "Scan complete",
    scanError: "Scan temporarily failed",
    scanNow: "Scan now",
    scanningButton: "Scanning",
    knownPapers: "deduplicated papers",
    scannedPapers: "shortlisted candidates",
    dedupeNote: "Deduplicated by DOI or title fingerprint. Only new candidates consume a full review. Approved papers reuse their existing brief and resurface after 1, 3, then 14 days while unresolved; rejected candidates are reconsidered only after rules change or 90 days.",
    noLivePapers: "No paper passed DeepSeek's strict review in this scan; Pi will not fill the list with weak matches.",
    manualCooling: "Manual scans run at most once per hour; cached results were returned.",
    prioritySources: "Priority journals & conferences",
    editSources: "Set priority sources",
    systemProvided: "Provided by Pi",
    userCustomized: "Customized by user",
    sourceSettingsTitle: "Set priority journals and conferences",
    sourceSettingsIntro: "Pi inferred this space's field and supplied defaults. Enter one journal or conference per line; changes apply only to this space.",
    detectedDomain: "Field inferred by Pi",
    venuesLabel: "Priority sources (one per line)",
    saveSources: "Save and rescan",
    resetSources: "Restore Pi defaults",
    savingSources: "Saving",
    sourcesSaved: "Followed sources saved",
    introLabel: "Paper introduction",
    whySuitable: "Why it is worth reading",
    priorityVenueLabel: "Priority venue",
    aiBrief: "DeepSeek review",
    metadataBrief: "Awaiting AI review",
    openOriginal: "Open original",
    citations: "Citations",
    qualityScore: "Score",
    relevanceScoreLabel: "Relevance",
    noHorizonPaper: "No recommendation was strong enough in this window; Pi will not fill the list for appearance's sake.",
    realBrief: "Real research brief",
    realBriefIntro: "Prioritizes papers you have not handled yet or that are due to resurface.",
    topRecommendation: "Top recommendation now",
    moreRealPapers: "More pending recommendations",
    realPapers: "real papers",
    scanCandidates: "shortlisted candidates",
    aiAnalyzed: "analyzed by Pi",
    recentDiscoveries: "Recent discoveries",
    publicationInfo: "Publication information",
    recommendationSignals: "Recommendation signals",
    sourceRecord: "Source record",
    currentSpaceFit: "Current space match",
    sharePaper: "Create paper snapshot",
    importResearch: "Import AI project / research materials",
    importIntro: "Let Pi infer real interests, knowledge, unresolved questions, and promising adjacent directions from chats, published papers, and public project materials.",
    importSafetyTitle: "Confirm these materials are safe for external processing",
    importSafetyBody: "Do not upload unpublished manuscripts, submissions, reviewer material, non-public proposals, internal documents, pre-patent material, personal data, or anything confidential.",
    importSafetyProcess: "Text is extracted for this analysis and sent to DeepSeek. Pi stores neither original files nor raw text. The profile draft is held until you discard or confirm it, and affects recommendations only after confirmation.",
    singleFile: "Choose files",
    folderUpload: "Choose folder",
    pasteConversation: "Or paste conversation text",
    analyzeMaterials: "Generate profile draft",
    analyzingMaterials: "DeepSeek is analyzing the materials",
    confirmPublic: "I confirm these materials are public, lawful to process, and contain nothing unpublished or confidential.",
    importDraftTitle: "Research profile draft",
    importDraftNote: "This is an AI inference and does not affect recommendations yet. Review, edit, or remove inaccurate items before confirming.",
    mainDirection: "Refined primary direction",
    profileSummary: "Research profile summary",
    subdirectionsLabel: "Subdirections and sustained interests",
    openQuestionsLabel: "Interests and unresolved questions",
    futureDirections: "Related directions to continue exploring",
    evidenceConfidence: "Evidence confidence",
    confirmProfile: "Confirm for this space",
    discardDraft: "Discard this draft",
    profileConfirmed: "Research profile saved to this space; future discovery and recommendations will use it",
    rawNotStored: "Original files and raw text are not stored",
    selectedMaterials: "Selected materials",
    noMaterials: "No files selected yet",
    supportedFiles: "Supports PDF, DOCX, JSON, Markdown, TXT, HTML, and CSV; up to 12 files.",
    suspiciousBlocked: "A possibly unpublished, review-only, or confidential file was blocked",
    importFailed: "Material analysis failed. Check the files and try again.",
    profileSources: "Profile sources",
  },
} as const;

const fallbackSpaces: Space[] = [
  { id: "space-pending", name: "Research workspace", memberName: "", description: "", accent: "blue" },
];

function initials(value: string) {
  return value.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function focusWorkspaceContent() {
  const root = document.getElementById("workspace-content");
  const main = Array.from(root?.querySelectorAll<HTMLElement>("main") || []).find(node => node.getClientRects().length);
  const target = main?.querySelector<HTMLElement>("h1") || main || root;
  if (!target) return;
  // A permanently focusable container can scroll the button out from
  // under a WebKit click before mouseup. Focus the heading on demand.
  if (!target.hasAttribute("tabindex")) {
    target.tabIndex = -1;
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), {once: true});
  }
  target.focus({preventScroll: true});
  target.scrollIntoView({block: "center", behavior: "instant"});
}

function defaultSpaceName(name: string, locale: Locale) {
  if (locale === "en") return name;
  const names: Record<string, string> = {
    "Information Theory": "信息论",
    "Applied Mathematics": "应用数学",
    "ML Reading": "机器学习阅读",
  };
  return names[name] || name;
}

function formatMonitorDate(value: string | null, locale: Locale) {
  return value ? activityDateTime(value, locale) : copy[locale].neverScanned;
}

function formatPaperDate(value: string | null, locale: Locale) {
  return publicationDateLabel(value, locale);
}

function formatTodayDate(locale: Locale) {
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

function formatNotificationTime(value: string, locale: Locale) {
  const timestamp = activityTimestamp(value);
  if (!Number.isFinite(timestamp) || timestamp > Date.now() + 60_000) return activityDateTime(value, locale);
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (elapsedMinutes < 1) return locale === "zh" ? "刚刚" : "Just now";
  if (elapsedMinutes < 60) return locale === "zh" ? `${elapsedMinutes} 分钟前` : `${elapsedMinutes}m ago`;
  if (elapsedMinutes < 24 * 60) return locale === "zh" ? `${Math.floor(elapsedMinutes / 60)} 小时前` : `${Math.floor(elapsedMinutes / 60)}h ago`;
  return formatMonitorDate(value, locale);
}

function notificationActionLabel(kind: string, locale: Locale) {
  if (kind === "must_read") return locale === "zh" ? "开始阅读" : "Start reading";
  if (kind === "route_change") return locale === "zh" ? "查看地图" : "Open map";
  if (kind === "weekly_review") return locale === "zh" ? "查看回顾" : "Open review";
  return locale === "zh" ? "立即处理" : "Open";
}

function directionRoleLabel(role: ResearchDirectionRole, locale: Locale) {
  const labels: Record<ResearchDirectionRole, Localized> = {
    core: { zh: "主攻", en: "Core" },
    support: { zh: "辅助", en: "Support" },
    explore: { zh: "探索", en: "Explore" },
  };
  return labels[role][locale];
}

function routeDiscoveryKindLabel(paper: MonitorPaper, locale: Locale) {
  const labels: Record<RouteDiscoveryKind | RouteDiscoveryType, Localized> = {
    route_foundation: { zh: "奠基文献", en: "Foundation" },
    route_milestone: { zh: "里程碑", en: "Milestone" },
    route_frontier: { zh: "前沿进展", en: "Frontier" },
    route_gap: { zh: "证据缺口", en: "Evidence gap" },
    route_synthesis: { zh: "研究综合", en: "Research synthesis" },
    route_network: { zh: "引用网络", en: "Citation network" },
    route_version_shadow: { zh: "上一版路线对照", en: "Prior-version control" },
    route_learning: { zh: "学习路径补证", en: "Learning evidence" },
    route_classic: { zh: "经典文献补证", en: "Classical evidence" },
    route_search: { zh: "路线定向检索", en: "Route search" },
    gap: { zh: "证据缺口", en: "Evidence gap" },
    synthesis: { zh: "研究综合", en: "Research synthesis" },
    citation_network: { zh: "引用网络", en: "Citation network" },
  };
  const originLabel = locale === "zh" ? paper.discoveryOrigin?.sourceLabelZh : paper.discoveryOrigin?.sourceLabelEn;
  const kind = paper.discoveryOrigin?.kind || paper.discoveryType;
  return kind ? labels[kind][locale] : originLabel?.trim() || (locale === "zh" ? "路线发现" : "Route discovery");
}

function monitorPaperRouteDiscovery(paper: MonitorPaper, locale: Locale) {
  const origin = paper.discoveryOrigin;
  const track = paper.discoveryTrack;
  if (!origin && !(track && paper.discoveryType)) return null;
  const title = locale === "zh"
    ? (origin?.trackTitleZh || track?.titleZh)
    : (origin?.trackTitleEn || track?.titleEn);
  if (!title) return null;
  const source = locale === "zh" ? origin?.sourceLabelZh : origin?.sourceLabelEn;
  const impact = locale === "zh" ? origin?.impactZh : origin?.impactEn;
  return { title, kind: routeDiscoveryKindLabel(paper, locale), source: source || (locale === "zh" ? "研究路线供稿" : "Research-route lead"), impact: impact?.trim() || "" };
}

function RouteImpactNote({ paper, locale, detail = false }: { paper: MonitorPaper; locale: Locale; detail?: boolean }) {
  const discovery = monitorPaperRouteDiscovery(paper, locale);
  if (!discovery?.impact) return null;
  const presentation = routeDiscoveryPresentation(paper.qualityStage, locale);
  return <section className={detail ? "v2-content-section v2-route-impact-note detail" : "v2-route-impact-note"}>
    <strong><MathText inline>{presentation.impactHeading}</MathText> “<MathText inline>{discovery.title}</MathText>”</strong>
    <p>{discovery.impact}</p>
    <small>{presentation.impactFooter}</small>
  </section>;
}

function recommendationVerificationLabel(paper: MonitorPaper, locale: Locale) {
  // Older template rows use "verified" to keep selected reading in the library.
  if (paper.analysisSource === "manual_editorial") return "";
  return paper.verificationStatus === "verified"
    ? (locale === "zh" ? "推荐内容已核验" : "Recommendation verified")
    : paper.verificationStatus === "revised"
      ? (locale === "zh" ? "核验后已修订" : "Verified and revised") : "";
}

function RecommendationVerificationBadge({ paper, locale }: { paper: MonitorPaper; locale: Locale }) {
  const verificationLabel = recommendationVerificationLabel(paper, locale);
  return verificationLabel ? <span className={`v2-verification-badge ${paper.verificationStatus}`} title={locale === "zh" ? `关键表述证据覆盖 ${paper.verificationCoverageScore}%` : `${paper.verificationCoverageScore}% evidence coverage for substantive statements`}><i />{verificationLabel}</span> : null;
}

function recommendationAuditPhaseLabel(paper: MonitorPaper, locale: Locale) {
  if (paper.verificationPhase === "awaiting_correction") return locale === "zh" ? "正在核对并修正" : "Checking and correcting";
  return locale === "zh" ? "正在核对" : "Checking evidence";
}

function RecommendationSources({ paper, locale, children }: { paper: MonitorPaper; locale: Locale; children: ReactNode }) {
  const zh = locale === "zh";
  const discovery = monitorPaperRouteDiscovery(paper, locale);
  const sources = paper.discoverySources || [];
  const labels = (citation: boolean) => [...new Set(sources
    .filter(source => (source.key === "citation") === citation)
    .map(source => (zh ? source.labelZh : source.labelEn)?.trim()).filter(Boolean))];
  const channels = labels(false);
  const citations = labels(true);
  const verification = recommendationVerificationLabel(paper, locale);
  const editorial = paper.analysisSource === "manual_editorial";
  const hasDetails = editorial || discovery || channels.length > 0 || citations.length > 0 || verification;
  return <details className="pi-recommendation-sources">
    <summary>
      <span className="pi-recommendation-sources-arrow" aria-hidden="true" />
      <span>{editorial ? (zh ? "人工选编" : "Editorial selection") :
        hasDetails ? (zh ? "来源与评审" : "Sources & review") : (zh ? "推荐相关信息" : "Recommendation context")}</span>
      {verification && <span className="pi-recommendation-sources-status"><InterfaceIcon name="check" />
        {paper.verificationStatus === "revised" ? (zh ? "已核验修订" : "Verified and revised") : (zh ? "已核验" : "Verified")}
      </span>}
    </summary>
    <div className="pi-recommendation-sources-body">
      {hasDetails && <dl>
        {editorial && <div><dt>{zh ? "材料来源" : "Origin"}</dt><dd>{zh
          ? "随示例空间提供的阅读材料。研究条件和结论请对照原文核实。"
          : "Included with the sample workspace. Check the original paper for study conditions and conclusions."}</dd></div>}
        {(discovery || channels.length > 0) && <div><dt>{zh ? "发现来源" : "Discovery"}</dt>
          <dd>
            {discovery && <div className="pi-recommendation-origin"><strong>{discovery.kind}</strong><span><MathText inline>{discovery.title}</MathText></span></div>}
            {channels.length > 0 && <div className={discovery ? "pi-recommendation-source-note" : undefined}>{channels.join(zh ? "、" : ", ")}</div>}
          </dd>
        </div>}
        {citations.length > 0 && <div><dt>{zh ? "引用关系" : "Citation links"}</dt>
          <dd><ul>{citations.map(label => <li key={label}><MathText inline>{label}</MathText></li>)}</ul></dd>
        </div>}
        {verification && <div><dt>{zh ? "内容核验" : "Verification"}</dt>
          <dd><div className="pi-recommendation-verification"><span>{verification}</span>
            {paper.verificationCoverageScore > 0 && <span className="pi-recommendation-source-note">
              {zh ? `关键表述证据覆盖 ${paper.verificationCoverageScore}%` : `${paper.verificationCoverageScore}% evidence coverage for key statements`}
            </span>}
          </div></dd>
        </div>}
      </dl>}
      {children}
    </div>
  </details>;
}

function monitorPaperHorizonLabel(paper: MonitorPaper, locale: Locale) {
  if (paper.discoveryOrigin?.kind === "route_foundation") {
    return locale === "zh" ? "历史奠基文献" : "Historical foundation";
  }
  if (paper.horizon === "days") return locale === "zh" ? "近 14 天" : "Past 14 days";
  if (paper.horizon === "months") return locale === "zh" ? "近 6 个月" : "Past 6 months";
  if (paper.horizon === "years") return locale === "zh" ? "近 5 年" : "Past 5 years";
  return "";
}

function ResearchGapDiscoveryStatus({ track, locale }: { track: ResearchTrack; locale: Locale }) {
  const job = track.gapDiscovery;
  const status = job?.status || "pending";
  const title = !job
    ? (locale === "zh" ? "等待后台补证" : "Waiting for background discovery")
    : status === "running"
      ? (locale === "zh" ? "正在查找缺失文献" : "Finding missing papers")
      : status === "retryable"
        ? job?.reason === "no_candidates"
          ? (locale === "zh" ? "本轮未找到候选，正在扩大范围" : "No candidates yet; broadening the search")
          : (locale === "zh" ? "来源暂不可用，任务已保留" : "Sources are unavailable; the task is retained")
        : status === "ready"
          ? job.queuedCount > 0
            ? (locale === "zh" ? `${job.queuedCount} 篇候选已进入质量评估` : `${job.queuedCount} candidates entered quality review`)
            : (locale === "zh" ? "本轮补证完成，暂未新增候选" : "Evidence search finished with no new candidates")
          : status === "empty"
            ? (locale === "zh" ? "已完成多轮检索，暂未找到合格候选" : "Multiple searches completed without a qualified candidate")
          : status === "degraded"
            ? (locale === "zh" ? "来源持续不可用，可稍后重试" : "Sources remain unavailable; retry later")
            : status === "superseded"
              ? (locale === "zh" ? "研究判断已更新，旧任务已停止" : "The research judgment changed; the old task stopped")
              : (locale === "zh" ? "已排入后台补证" : "Queued for background discovery");
  const detail = job?.status === "retryable" && job.nextRetryAt
    ? (locale === "zh" ? `${activityDateTime(job.nextRetryAt, locale)}（北京时间）后重试` : `Retry after ${activityDateTime(job.nextRetryAt, locale)} (UTC+8)`)
    : job?.status === "running"
      ? (locale === "zh" ? `第 ${job.attemptCount} 次尝试` : `Attempt ${job.attemptCount}`)
      : job?.updatedAt
        ? formatNotificationTime(job.updatedAt, locale)
        : (locale === "zh" ? "无需手动操作" : "No action required");
  return <div className={`v2-gap-discovery-status ${status}`} role="status"><i /><span><strong>{title}</strong><small>{detail}</small></span></div>;
}

function RoutePortfolioOverview({ attentionKind, attentionTrack, locale, onAction, secondaryAction }: {
  attentionKind: ResearchRouteAttentionKind;
  attentionTrack: ResearchTrack; locale: Locale; onAction: () => void; secondaryAction?: ReactNode;
}) {
  const zh = locale === "zh";
  const reading = attentionKind === "read_material";
  const recommended = attentionKind === "today" || attentionKind === "confirm_evidence";
  const actionLabel = recommended ? (zh ? "查看推荐" : "View recommendations")
    : reading ? (zh ? "查看路线材料" : "Explore materials")
    : (zh ? "了解路线" : "Explore route");
  const body = recommended ? (zh ? "从推荐理由和摘要开始，选一篇阅读。" : "Use the rationale and abstract to choose a paper.")
    : reading ? (zh ? `已有 ${attentionTrack.papers.length} 篇材料，可对照方法和证据。` : `Compare methods and evidence across ${attentionTrack.papers.length} collected papers.`)
    : (zh ? "查看研究范围与参考材料。" : "Review the research scope and reference material.");

  return <section className="pi-route-next" aria-label={zh ? "下一步研究" : "Next research action"}>
    <div className="pi-route-next-main">
      <span className="pi-route-next-icon"><InterfaceIcon name={recommended || reading ? "reading" : "route"} /></span>
      <div className="pi-route-next-content">
        <h2><MathText inline>{zh ? attentionTrack.titleZh : attentionTrack.titleEn}</MathText></h2>
        <p>{body}</p>
      </div>
    </div>
    <div className="pi-route-next-controls">
      <button type="button" className="pi-route-next-primary" onClick={onAction}>{actionLabel}<span aria-hidden="true">→</span></button>
      {secondaryAction}
    </div>
  </section>;
}

function routeManagementAttention(track: ResearchTrack, locale: Locale) {
  if ((track.routeRevisions || []).some(revision => revision.status === "proposed" && revision.inputRevision?.startsWith(routeScopeRevisionPrefix))) return locale === "zh" ? "版本待确认" : "Version pending";
  if (["retryable", "degraded"].includes(researchRouteOperationalStatus(track))) return locale === "zh" ? "运行待恢复" : "Recovery needed";
  return "";
}

function showRouteHint(button: HTMLButtonElement) {
  delete button.dataset.hideHint;
  for (const other of button.closest(".pi-lead-actions")?.querySelectorAll<HTMLButtonElement>("button[aria-describedby]") ?? []) {
    if (other !== button) other.dataset.hideHint = "true";
  }
}

const routeHintEvents = {
  onKeyDown(event) { if (event.key === "Escape") event.currentTarget.dataset.hideHint = "true"; },
  onPointerEnter(event) { showRouteHint(event.currentTarget); },
  onFocus(event) { showRouteHint(event.currentTarget); },
} satisfies DOMAttributes<HTMLButtonElement>;

function RouteDiscoveryRecords({ locale, needsAttention, lastScan, children }: { locale: Locale; needsAttention: boolean; lastScan?: string | null; children: ReactNode }) {
  const [open, setOpen] = useState(needsAttention);
  return <details className="pi-route-records" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{locale === "zh" ? "发现记录" : "Discovery activity"}</summary>
    {open && <div>
      {lastScan && <p className="pi-route-last-scan">{locale === "zh" ? "最近查找论文" : "Last paper search"} · <time dateTime={lastScan}>{formatNotificationTime(lastScan, locale)}</time></p>}
      {children}
    </div>}
  </details>;
}

function routePaperCurationSourceLabel(paper: ResearchTrackPaper, locale: Locale) {
  if (paper.curationSource === "system_model_selection_guard") return locale === "zh" ? "Pi 选择一致性守卫" : "Pi selection consistency guard";
  if (paper.curationSource === "system_semantic_precision_guard") return locale === "zh" ? "Pi 独立语义精度守卫" : "Pi independent semantic precision guard";
  if (paper.curationSource === "user_evidence_confirmation") return locale === "zh" ? "用户证据确认" : "User evidence confirmation";
  if (paper.curationSource === "user_network_acceptance") return locale === "zh" ? "引用网络确认" : "Citation-network confirmation";
  return locale === "zh" ? "路线人工复核" : "Route curation review";
}

function timeValue(value: string | null | undefined) {
  if (!value) return 0;
  const normalized = value.includes("T") ? value : value.replace(" ", "T") + "Z";
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function recommendationTierLabel(tier: MonitorPaper["recommendationTier"], locale: Locale) {
  if (tier === "must_read") return locale === "zh" ? "今日必读" : "Must read";
  if (tier === "browse") return locale === "zh" ? "重点浏览" : "Browse";
  return locale === "zh" ? "储备线索" : "Reserve";
}

function readDepthLabel(depth: MonitorPaper["readDepth"], locale: Locale) {
  if (depth === "deep") return locale === "zh" ? "精读" : "Deep read";
  if (depth === "focused") return locale === "zh" ? "定向阅读" : "Focused read";
  return locale === "zh" ? "概览" : "Overview";
}

function explorationStatusLabel(status: ExplorationBranch["status"], locale: Locale) {
  if (status === "cooling") return locale === "zh" ? "暂时降频" : "Cooling";
  if (status === "revisit") return locale === "zh" ? "一轮完成" : "Round complete";
  if (status === "error") return locale === "zh" ? "来源异常" : "Source error";
  return locale === "zh" ? "继续深挖" : "Exploring";
}

function historyCountsFor(papers: MonitorPaper[], previous?: MonitorState["historyCounts"], before?:MonitorPaper[]):NonNullable<MonitorState['historyCounts']> {
  const recommendationPapers = papers.filter((paper) => paper.qualityStage === "recommended" || paper.qualityStage === "reviewing"
    || paper.saved || Boolean(paper.feedback) || paper.readingStatus !== "unread");
  const unresolved = recommendationPapers.filter((paper) => !["accepted", "dismissed"].includes(paper.userState));
  const next = {
    all: papers.length,
    inbox: unresolved.length,
    unseen: unresolved.filter((paper) => paper.userState === "unseen").length,
    seen: unresolved.filter((paper) => paper.userState === "seen").length,
    snoozed: unresolved.filter((paper) => paper.userState === "snoozed").length,
    accepted: recommendationPapers.filter((paper) => paper.userState === "accepted").length,
    saved: recommendationPapers.filter((paper) => paper.saved).length,
    dismissed: recommendationPapers.filter((paper) => paper.userState === "dismissed").length,
    reading: recommendationPapers.reduce<Record<string, number>>((counts, paper) => {
      const status = paper.readingStatus || "unread";
      counts[status] = (counts[status] || 0) + 1;
      return counts;
    }, {}),
  };
  if(!previous||previous.all<=papers.length||!before)return next;
  const old=historyCountsFor(before);
  const fields=['inbox','unseen','seen','snoozed','accepted','saved','dismissed'] as const;
  return {...previous,...Object.fromEntries(fields.map(key=>[key,Math.max(0,previous[key]+next[key]-old[key])])),reading:Object.fromEntries([...new Set([...Object.keys(previous.reading||{}),...Object.keys(next.reading),...Object.keys(old.reading||{})])].map(key=>[key,Math.max(0,(previous.reading?.[key]||0)+(next.reading[key]||0)-(old.reading?.[key]||0))]))};
}

const monitorProgressByStatus: Record<MonitorStatus, number> = {
  idle: 0,
  scanning: 4,
  discovering_days: 12,
  discovering_months: 24,
  discovering_years: 38,
  deduplicating: 48,
  screening: 56,
  deep_reviewing: 76,
  reviewing: 58,
  saving: 88,
  briefing: 94,
  ready: 100,
  error: 0,
};

function isMonitorScanning(status: MonitorStatus | undefined) {
  return Boolean(status && !["idle", "ready", "error"].includes(status));
}

function savedSourceScanRestriction(monitor: MonitorState, locale: Locale) {
  if (isMonitorScanning(monitor.status)) return locale === "zh" ? "已有扫描在进行" : "A scan is already running";
  if (shouldBlockManualMonitorStart(monitor)) return locale === "zh"
    ? `约 ${monitor.retryAfterMinutes} 分钟后可再扫描` : `Scan again in about ${monitor.retryAfterMinutes} min`;
  if (monitor.analysisBudget?.available === false)
    return locale === "zh" ? "今日扫描额度已用完" : "Today's scan allowance is used";
  return "";
}

function monitorPhaseLabel(status: MonitorStatus | undefined, locale: Locale) {
  const labels: Record<MonitorStatus, { zh: string; en: string }> = {
    idle: { zh: "准备扫描", en: "Preparing the scan" },
    scanning: { zh: "正在准备研究范围", en: "Preparing the research scope" },
    discovering_days: { zh: "正在检索近 14 天的新论文", en: "Searching the latest 14 days" },
    discovering_months: { zh: "正在检索近 6 个月的高质量论文", en: "Searching the latest 6 months" },
    discovering_years: { zh: "正在回溯近 5 年的重要论文", en: "Reviewing the last 5 years" },
    deduplicating: { zh: "正在去重并排除已评审记录", en: "Deduplicating previously reviewed records" },
    screening: { zh: "正在筛选候选论文", en: "Screening candidates" },
    deep_reviewing: { zh: "高潜力论文正在并行深度解读", en: "High-potential papers are being interpreted in parallel" },
    reviewing: { zh: "DeepSeek 正在逐篇筛选并撰写", en: "DeepSeek is screening and writing each brief" },
    saving: { zh: "正在保存推荐与淘汰记录", en: "Saving recommendations and rejected records" },
    briefing: { zh: "Pi 正在生成今日研究简报", en: "Pi is writing today's research brief" },
    ready: { zh: "扫描完成", en: "Scan complete" },
    error: { zh: "扫描暂时失败", en: "Scan temporarily failed" },
  };
  return labels[status || "idle"]?.[locale] || (locale === "zh" ? "扫描状态无法识别，请刷新页面查看进度" : "Unknown scan status. Refresh the page to check progress.");
}

function monitorErrorText(error: unknown) {
  return error instanceof Error ? error.message : String(error || "");
}

function isModelCredentialFailure(error: unknown) {
  return ["invalid", "balance"].includes(modelConnectionFailureState(error));
}

function monitorFailureMessage(error: unknown, locale: Locale) {
  const message = monitorErrorText(error);
  if (/deepseek_insufficient_balance|insufficient\s+balance|余额不足/i.test(message)) {
    return locale === "zh"
      ? "模型账户余额不足。候选论文和已完成的筛选进度都已保存。充值或更换可用 Key 后可以从断点继续。"
      : "The model account has insufficient balance. Your candidates and progress are saved. Top up or use another key to resume.";
  }
  if (modelConnectionFailureState(error) === "invalid") {
    return locale === "zh"
      ? "AI 模型认证失败。请检查签发平台和 Key，验证后可以从已保存的断点继续。"
      : "Model authentication failed. Check the issuer and API key, then verify the connection to resume.";
  }
  if (/monitor_analysis_budget_insufficient|budget reached/i.test(message)) {
    return locale === "zh"
      ? "今日剩余额度不足以完成下一批智能筛选，Pi 已停止重复检索。现有论文与进度都已保留，明日额度刷新后可直接继续。"
      : "Today's remaining budget cannot complete the next screening batch, so Pi stopped before repeating retrieval. Existing papers and progress are preserved for tomorrow.";
  }
  if (/timeout|aborted|temporarily unavailable|status\s*5\d\d/i.test(message)) {
    return locale === "zh" ? "DeepSeek 或论文来源暂时响应超时，当前进度已保存，可以稍后从断点继续。" : "DeepSeek or a paper source timed out. Progress is saved and can be resumed later.";
  }
  return locale === "zh" ? "本轮扫描暂停了，当前进度已经保存。可以点击“从断点继续”重试。" : "This scan paused, but its progress is saved. Select “Resume from checkpoint” to try again.";
}

function pilotCriterionLabel(id: string, locale: Locale) {
  const labels: Record<string, { zh: string; en: string }> = {
    reliability: { zh: "扫描可靠性", en: "Scan reliability" },
    paperQuality: { zh: "非论文误报", en: "Non-paper false positives" },
    usefulness: { zh: "推荐有用性", en: "Recommendation usefulness" },
    continuity: { zh: "每日持续运行", en: "Daily continuity" },
    horizons: { zh: "三层时间覆盖", en: "Three-horizon coverage" },
    deduplication: { zh: "重复分析保护", en: "Duplicate-analysis protection" },
  };
  return (labels[id] || { zh: id, en: id })[locale];
}

function routeChangeKindLabel(kind: string): { zh: string; en: string; symbol: InterfaceIconName } {
  const labels: Record<string, { zh: string; en: string; symbol: InterfaceIconName }> = {
    new_evidence: { zh: "新增证据", en: "New evidence", symbol: "add" },
    route_initialized: { zh: "新建路线", en: "Route created", symbol: "route" },
    node_added: { zh: "节点扩展", en: "Nodes added", symbol: "route" },
    evidence_refined: { zh: "证据补强", en: "Evidence refined", symbol: "document" },
  };
  return labels[kind] || { zh: "路线更新", en: "Route update", symbol: "add" };
}

function researchSynthesisKindLabel(kind: ResearchSynthesisStatement["kind"], locale: Locale) {
  const labels: Record<ResearchSynthesisStatement["kind"], Localized> = {
    consensus: { zh: "当前共识", en: "Current consensus" },
    disagreement: { zh: "真实分歧", en: "Substantive disagreement" },
    qualification: { zh: "条件差异", en: "Conditional difference" },
    method_lineage: { zh: "方法演进", en: "Method lineage" },
    evidence_gap: { zh: "证据缺口", en: "Evidence gap" },
  };
  return labels[kind][locale];
}

function startMonitorPolling(spaceId: string, onUpdate: (monitor: MonitorState) => void, immediate = true) {
  let stopped = false;
  let polling = false;
  const poll = async () => {
    if (stopped || polling || document.visibilityState === "hidden") return;
    polling = true;
    try {
      const response = await fetch("/api/monitor?spaceId=" + encodeURIComponent(spaceId), { signal: AbortSignal.timeout(20_000) });
      const data = await response.json() as { monitor?: MonitorState };
      if (!stopped && response.ok && data.monitor) onUpdate(data.monitor);
    } catch {
      // The long-running scan remains authoritative; the next poll can recover.
    } finally {
      polling = false;
    }
  };
  if (immediate) void poll();
  const timer = window.setInterval(() => void poll(), 5000);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

function pipelinePaused(monitor: MonitorState, trigger: "manual" | "visit") {
  return monitor.automation?.paused && !(trigger === "manual" && monitor.automation.pauseReason === "user_paused");
}

async function followMonitorPipeline(
  spaceId: string,
  initialMonitor: MonitorState,
  onUpdate: (monitor: MonitorState) => void,
  isCancelled: () => boolean = () => false,
  trigger: "manual" | "visit" = "manual",
): Promise<MonitorState> {
  let current = initialMonitor;
  let lastReclaimAttemptAt = 0;
  for (let step = 0; step < 400 && !isCancelled() && !["ready", "error"].includes(current.status); step += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 5000));
    if (isCancelled()||pipelinePaused(current, trigger)) break;
    try {
      const response = await fetch("/api/monitor?spaceId=" + encodeURIComponent(spaceId), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
      const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
      if (response.ok && data.monitor) {
        current = data.monitor;
        if (!isCancelled()) onUpdate(current);
      }
    } catch {
      // The elected owner remains authoritative; a later read can catch up.
    }
    if (pipelinePaused(current, trigger) || current.automationDeferred || !isMonitorScanning(current.status)) break;
    const now = Date.now();
    if (!isCancelled() && shouldReclaimMonitorLease(current, { now, lastAttemptAt: lastReclaimAttemptAt })) {
      lastReclaimAttemptAt = now;
      try {
        const response = await fetch("/api/monitor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, trigger, action: "start", jobId: current.scanJob?.id }),
          signal: AbortSignal.timeout(45_000),
        });
        const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
        if (data.monitor) {
          current = data.monitor;
          if (!isCancelled()) onUpdate(current);
        }
        if (response.ok && data.monitor?.leaseOwner && !data.monitor.alreadyRunning
          && !data.monitor.automationDeferred && !data.monitor.throttled && isMonitorScanning(data.monitor.status)) {
          return advanceMonitorPipeline(spaceId, data.monitor, onUpdate, isCancelled, trigger);
        }
      } catch {
        // A later read will retry after the bounded reclaim interval.
      }
    }
  }
  return current;
}

async function advanceMonitorPipeline(
  spaceId: string,
  initialMonitor: MonitorState,
  onUpdate: (monitor: MonitorState) => void,
  isCancelled: () => boolean = () => false,
  trigger: "manual" | "visit" = "manual",
): Promise<MonitorState> {
  let current = initialMonitor;
  let reconciledBusy = false;
  let expectedCheckpoint: string | undefined;
  for (let step = 0; step < 64 && !isCancelled(); step += 1) {
    if (["ready", "error"].includes(current.status)||pipelinePaused(current, trigger)) break;
    let response: Response;
    let data: { monitor?: MonitorState; error?: string; code?:string };
    try {
      response = await fetch("/api/monitor?progress=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId,
          action: "advance", trigger, expectedCheckpoint,
          jobId: current.scanJob?.id,
          leaseToken: current.leaseToken,
          leaseGeneration: current.leaseGeneration,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      data = await response.json().catch(() => ({})) as typeof data;
    } catch {
      if (isCancelled()) return current;
      // A disconnected response does not tell us whether the stage persisted.
      // Read the authoritative job and use the existing lease-reclaim cadence.
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled, trigger);
    }
    if (data.monitor) {
      const update = data.monitor;
      current = update.progressOnly && current.scanJob && update.scanJob?.id === current.scanJob.id
        ? {...current, ...update, automation: {...current.automation, ...update.automation} as MonitorState["automation"],
            scanJob: {...current.scanJob, ...update.scanJob}}
        : update;
      if (!isCancelled()) onUpdate(current);
    }
    expectedCheckpoint = undefined;
    if (!reconciledBusy && response.status === 503 && data.code === "workspace_busy" && current.leaseToken && current.scanJob?.id) {
      reconciledBusy = true;
      const delay = Math.max(10, Math.min(60, Number(response.headers.get("Retry-After")) || 10));
      await new Promise(resolve => window.setTimeout(resolve, delay * 1000));
      if (isCancelled()) return current;
      try {
        const check = await fetch("/api/monitor?pipeline=1&spaceId=" + encodeURIComponent(spaceId), { cache: "no-store", signal: AbortSignal.timeout(15000) });
        const saved = check.ok ? (await check.json() as {monitor?: MonitorState}).monitor : null;
        const checkpoint = saved?.scanJob?.checkpoint;
        if (saved?.scanJob?.id === current.scanJob.id && saved.leaseGeneration === current.leaseGeneration &&
            saved.leaseActive && saved.advanceInFlight === false && isMonitorScanning(saved.status) && !pipelinePaused(saved, trigger) &&
            checkpoint && (checkpoint !== current.scanJob.checkpoint || checkpoint === "fresh_deduplicating")) {
          // This local deduplication stage can be rebuilt from its frozen candidate IDs.
          // The server compares the checkpoint atomically when claiming the advance.
          current = {...current, status: saved.status, scanJob: {...current.scanJob, checkpoint}};
          expectedCheckpoint = checkpoint;
          continue;
        }
      } catch { /* An uncertain read follows the normal lease recovery path. */ }
    }
    if (response.ok) reconciledBusy = false;
    if (!data.monitor && (response.ok || response.status === 408 || response.status === 429 || response.status >= 500)) {
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled, trigger);
    }
    if (!response.ok || !data.monitor) throw new Error(data.error || data.monitor?.error || data.monitor?.scanJob?.error || "scan stage unavailable");
    // Another tab or scheduler owns this checkpoint. Stop issuing POSTs and let
    // the read-only poll follow the authoritative job instead of creating a request storm.
    if (data.monitor.alreadyAdvancing || data.monitor.leaseOwner === false) {
      return followMonitorPipeline(spaceId, current, onUpdate, isCancelled, trigger);
    }
  }
  if (!isCancelled() && current.status === "ready" && current.scanJob?.checkpoint === "main_complete") {
    void fetch("/api/monitor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spaceId, trigger, action: "enhance", jobId: current.scanJob.id }),
    }).then(async (response) => {
      const data = await response.json().catch(() => ({})) as { monitor?: MonitorState };
      if (!isCancelled() && response.ok && data.monitor) onUpdate(data.monitor);
    }).catch(() => undefined);
  }
  return current;
}

function modelDisplayName(model: string | null | undefined) {
  if (model === "deepseek-flash") return "DeepSeek V4.1 Flash";
  if (model === "deepseek-v4-pro") return "DeepSeek V4 Pro";
  if (model === "evidence-summary") return "Evidence-first";
  return model || "DeepSeek";
}

function displayQualityScore(score: number) {
  return Math.min(100, Math.max(0, Math.round(score || 0)));
}

function compactNavCount(count: number) {
  return count > 99 ? "99+" : String(Math.max(0, count));
}

function feedbackEffectCopy(kind: "save" | "relevant" | "not_relevant" | "later", value: boolean, reasonCode: string | undefined, locale: Locale) {
  const copy = !value
    ? { zh: "已撤回这项反馈；收藏、阅读记录与笔记分别保留。", en: "This feedback was withdrawn; other saved and reading records remain." }
    : kind === "later"
      ? { zh: "已推迟 3 天，不会降低研究偏好。", en: "Snoozed for three days without lowering your preferences." }
      : reasonCode === "duplicate_known"
        ? { zh: "已掌握：减少同类入门内容，继续寻找更深或更新的论文。", en: "Mastered: Pi will seek deeper or newer work instead of similar introductions." }
        : kind === "not_relevant"
          ? { zh: "已记录排除反馈，供后续检索参考；当前推荐未重新计算。", en: "Exclusion recorded for future discovery; current recommendations have not been recalculated." }
          : kind === "relevant"
            ? { zh: "已记录相关主题、方法或问题，供后续检索参考。", en: "The related topic, method, or question will guide the next scan." }
            : { zh: "已保存，并用于改进后续检索。", en: "Saved and added to future discovery guidance." };
  return locale === "zh" ? copy.zh : copy.en;
}

const materialNameWarning = /(?:confidential|do[\s_-]*not[\s_-]*distribute|under[\s_-]*review|reviewer[\s_-]*copy|unpublished|submission|draft|机密|绝密|保密|未公开|未发表|投稿稿|送审稿)/i;
const MATERIAL_FILE_LIMIT = 12;
const MATERIAL_CHAR_LIMIT = 50_000;

function readablePart(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return JSON.stringify(value);
  return "";
}

function flattenConversationJson(raw: string) {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const conversations = Array.isArray(parsed) ? parsed : [parsed];
    const output: string[] = [];
    for (const conversation of conversations) {
      if (!conversation || typeof conversation !== "object") continue;
      const record = conversation as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title : "Imported conversation";
      const mapping = record.mapping && typeof record.mapping === "object" ? record.mapping as Record<string, unknown> : null;
      if (!mapping) continue;
      const messages = Object.values(mapping).map((node) => {
        if (!node || typeof node !== "object") return null;
        const message = (node as Record<string, unknown>).message;
        if (!message || typeof message !== "object") return null;
        const value = message as Record<string, unknown>;
        const author = value.author && typeof value.author === "object" ? value.author as Record<string, unknown> : {};
        const content = value.content && typeof value.content === "object" ? value.content as Record<string, unknown> : {};
        const parts = Array.isArray(content.parts) ? content.parts.map(readablePart).filter(Boolean).join("\n") : "";
        return { role: String(author.role || "unknown"), text: parts, time: Number(value.create_time || 0) };
      }).filter((message): message is { role: string; text: string; time: number } => Boolean(message?.text)).sort((first, second) => first.time - second.time);
      if (!messages.length) continue;
      output.push(`# ${title}`, ...messages.map((message) => `${message.role.toUpperCase()}: ${message.text}`));
      if (output.join("\n").length >= MATERIAL_CHAR_LIMIT) break;
    }
    return output.length ? output.join("\n\n") : JSON.stringify(parsed, null, 2);
  } catch {
    return raw;
  }
}

async function extractPdfText(file: File) {
  const moduleUrl = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
  const pdfjs = await import(/* @vite-ignore */ moduleUrl) as {
    GlobalWorkerOptions: { workerSrc: string };
    getDocument(input: { data: ArrayBuffer }): { promise: Promise<{ numPages: number; getPage(page: number): Promise<{ getTextContent(): Promise<{ items: Array<{ str?: string; hasEOL?: boolean }> }> }> }> };
  };
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= Math.min(document.numPages, 120); pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => (item.str || "") + (item.hasEOL ? "\n" : " ")).join("").trim());
    if (pages.join("\n").length >= MATERIAL_CHAR_LIMIT) break;
  }
  return pages.join("\n\n");
}

async function loadMammoth() {
  const browser = window as typeof window & { mammoth?: { extractRawText(input: { arrayBuffer: ArrayBuffer }): Promise<{ value: string }> } };
  if (browser.mammoth) return browser.mammoth;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-pi-mammoth="true"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("DOCX parser unavailable")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/mammoth@1.11.0/mammoth.browser.min.js";
    script.dataset.piMammoth = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("DOCX parser unavailable"));
    document.head.appendChild(script);
  });
  if (!browser.mammoth) throw new Error("DOCX parser unavailable");
  return browser.mammoth;
}

async function extractMaterialText(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "";
  if (extension === "pdf") return extractPdfText(file);
  if (extension === "docx") {
    const mammoth = await loadMammoth();
    return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  const raw = await file.text();
  if (extension === "json") return flattenConversationJson(raw);
  if (extension === "html" || extension === "htm") return new DOMParser().parseFromString(raw, "text/html").body.textContent || "";
  if (["txt", "md", "markdown", "csv"].includes(extension) || file.type.startsWith("text/")) return raw;
  throw new Error("Unsupported file type");
}

async function readResearchMapState(spaceId: string, signal = AbortSignal.timeout(35_000)) {
  for (let attempt=0; ; attempt++) {
    const timeout=AbortSignal.timeout(attempt ? 20_000 : 12_000);
    let retryDelay=450;
    try {
      const response=await fetch("/api/research-map",{
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ spaceId, action: "read" }),
        signal:AbortSignal.any([signal,timeout]),cache:"no-store",
      });
      if (!response.ok) {
        if ([429,500,502,503,504].includes(response.status)) {
          const after=response.headers.get("Retry-After");
          if(after) retryDelay=Math.max(retryDelay, Number.isFinite(Number(after)) ? Number(after)*1000 : Date.parse(after)-Date.now());
          throw new Error("workspace_busy");
        }
        throw new Error([401,403,404].includes(response.status) ? "workspace_access" : "research_map_unavailable");
      }
      const data=await response.json() as ResearchMapState;
      if (!Array.isArray(data?.tracks)) throw new Error("research_map_unavailable");
      return data;
    } catch(error) {
      if(signal.aborted) throw error;
      if(attempt || retryDelay>4000 || !(timeout.aborted || error instanceof TypeError || error instanceof Error && error.message==="workspace_busy")) {
        if(timeout.aborted) throw new Error("workspace_timeout");
        throw error;
      }
      await new Promise(resolve=>setTimeout(resolve,retryDelay));
      signal.throwIfAborted();
    }
  }
}

async function requestPaperNetworkBuildPhase(spaceId: string, phase: Exclude<PaperNetworkBuildPhase, null>, force: boolean) {
  const response = await fetch("/api/research-map", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spaceId, action: "network", force, networkPhase: phase }),
  });
  const data = await response.json() as ResearchMapState & { error?: string };
  if (!response.ok) throw new Error(data.error || "paper network unavailable");
  return data;
}

function ResearchSynthesisWorkbench({
  synthesis, stage, error, locale, figureSpaceId, savedQuestion, onAsk, onEditQuestion,
  onRefresh, onRetryRead, onScanGap, onPaper, onMaterials, reviewStages,
}: {
  synthesis: ResearchSynthesis | null;
  figureSpaceId?: string;
  savedQuestion?: string;
  onAsk: () => void;
  onEditQuestion: () => void;
  stage: "reading" | "generating" | null;
  error: string;
  locale: Locale;
  onRefresh: () => void;
  onRetryRead: () => void;
  onScanGap: () => void;
  onPaper: (id: string) => void;
  onMaterials: () => void;
  reviewStages: Record<string, string|null|undefined>;
}) {
  const zh = locale === "zh";
  const ready = synthesis && !synthesis.stale && synthesis.statements.length > 0 && ["ready", "partial", "generating"].includes(synthesis.status);
  const failure = stage ? "" : error || synthesis?.error || "";
  const awaitingSummary = !stage && synthesis?.status === "generating";
  const incomplete = /^(?:Generation returned an incomplete result|Pi returned an incomplete synthesis|Pi returned an incomplete bilingual synthesis)/.test(failure);
  const reviewFailed = /^(?:Source review|Independent synthesis review|Synthesis did not pass independent)/.test(failure);
  const auditIncomplete = failure.startsWith("Source review returned an incomplete result");
  const [failureCode, reviewNote] = failure.split("\n", 2);
  const unsupportedFields = /^Synthesis did not pass independent evidence review: (.+)$/.exec(failureCode)?.[1].split(", ");
  const reviewLabels: Record<string, string> = zh
    ? { question: "研究问题", overview: "方向概览", changeSummary: "版本说明", nextSearchQuery: "补查建议" }
    : { question: "Research question", overview: "Overview", changeSummary: "Version notes", nextSearchQuery: "Follow-up search" };
  const reviewLabel = (id: string) => {
    const statement = /^statement:(\d+)$/.exec(id);
    return statement ? (zh ? `草稿第 ${Number(statement[1]) + 1} 条` : `Draft finding ${Number(statement[1]) + 1}`) : reviewLabels[id] || id;
  };
  const reviewDetails = unsupportedFields?.map(reviewLabel).join(zh ? "、" : ", ");
  const reason = /^([\w:]+) — (.+)$/.exec(reviewNote || "");
  const timedOut = failure.includes("exceeded the time limit");
  const failureMessage = !synthesis ? (zh ? "暂时无法读取已保存的小结。" : "The saved summary could not load.") :
    incomplete ? (zh ? "模型返回的内容不完整。" : "The model returned an incomplete summary.") :
      timedOut ? (zh ? (reviewFailed ? "核对论文出处超时。" : "整理论文超时。") :
        (reviewFailed ? "Source verification timed out." : "The summary timed out.")) :
      auditIncomplete ? (zh ? "出处核验回执不完整。" : "The source review did not cover every item.") :
      reviewDetails ? (zh ? "新版小结仍有内容缺少论文出处支持。" : "Some findings in the new draft still lack source support.") :
      reviewFailed ? (zh ? "小结未能完成出处核验。" : "Source verification did not complete.") :
        (zh ? "这次没有生成新的小结。" : "A new summary could not be generated.");
  return <section className="pi-assessment-synthesis" aria-label={zh ? "小结内容" : "Summary content"}>
    <div className="pi-route-synthesis-head" data-ready={Boolean(ready)}>
      {!ready && <p className="pi-route-synthesis-intro">{zh ? "看多篇论文有哪些共同发现、结论在什么条件下成立、还缺什么证据。每条都能查出处。" :
        "See what the papers agree on, which conditions matter, and what evidence is missing. Each finding links to its sources."}</p>}
      {synthesis?.stale && !stage && !awaitingSummary && <p className="pi-route-inline-status" role="status">
        {zh ? "论文材料已变化或引文不完整，旧版小结已停用。" : "The sources changed or citations are incomplete. The previous summary is no longer in use."}
      </p>}
      {awaitingSummary && <button type="button" className="pi-route-control" onClick={onRetryRead}>{zh ? "刷新进度" : "Refresh progress"}</button>}
      {synthesis?.canGenerate && !stage && !awaitingSummary && !failure && <button type="button" className="pi-route-control" onClick={onRefresh}>
        {ready ? (zh ? "更新" : "Update") : synthesis.stale ? (zh ? "重新生成论文小结" : "Regenerate summary") : (zh ? "生成论文小结" : "Summarize papers")}
      </button>}
    </div>
    {stage && <p className="pi-route-inline-status" role="status"><InterfaceIcon name="loading" />
      {stage === "reading" ? (zh ? "正在读取论文小结…" : "Loading the paper summary…") :
        (zh ? "正在整理论文并核对出处…" : "Summarizing the papers and checking sources…")}
    </p>}
    {awaitingSummary && <p className="pi-route-inline-status" role="status">{zh ? "小结正在后台生成。" : "The summary is being generated."}</p>}
    {failure && <div className="pi-route-synthesis-error">
      <div className="pi-route-synthesis-error-row">
        <p role="alert"><InterfaceIcon name="warning" /><span>{failureMessage}
          {ready && (zh ? "下面是上次保存的小结。" : " The previous summary is shown below.")}</span></p>
        {!synthesis ? <button type="button" className="pi-route-control" onClick={onRetryRead}>{zh ? "重新读取" : "Try loading again"}</button> :
          synthesis.canGenerate && !awaitingSummary && <button type="button" className="pi-route-control" onClick={onRefresh}>
            {zh ? "重试生成" : "Try generating again"}
          </button>}
      </div>
      <details><summary>{zh ? "查看错误详情" : "Error details"}</summary><p>{reviewDetails
        ? (zh ? `${reviewDetails}未通过出处核验。` : `Items that did not pass review: ${reviewDetails}.`)
        : auditIncomplete ? (zh ? "重试后仍未得到覆盖所有条目的核验结果。" : "The retry still did not return a complete review.")
        : failure}</p>{reason && unsupportedFields?.includes(reason[1]) && <p>{reviewLabel(reason[1])} · {reason[2]}</p>}</details>
    </div>}
    {ready ? <DeferredWorkspacePanel locale={locale}><SynthesisReading synthesis={synthesis} locale={locale} figureSpaceId={figureSpaceId} onScanGap={onScanGap} /></DeferredWorkspacePanel> : !stage && !awaitingSummary && synthesis && (synthesis.availablePaperCount < 2 ?
      <SynthesisPreparation reviewStages={reviewStages} papers={synthesis.preparation || []} available={synthesis.availablePaperCount}
        locale={locale} onPaper={onPaper} onMaterials={onMaterials} /> :
      !failure && !synthesis.stale && <p className="pi-route-inline-status">{zh ? "尚未生成小结。" : "No summary has been generated yet."}</p>)}
    {!synthesis && !stage && !failure && <p className="pi-route-inline-status">{zh ? "暂无已保存的小结。" : "There is no saved summary yet."}</p>}
    {stage !== "reading" && <nav className="pi-synthesis-actions" aria-label={zh ? "继续探索这条路线" : "Explore this route further"}>
      {savedQuestion && <p><strong>{zh ? "我的研究问题" : "My research question"}</strong> · <MathText inline>{savedQuestion}</MathText></p>}
      <button type="button" className="pi-route-control" onClick={onAsk}>{ready ? (zh ? "围绕这些论文追问" : "Ask about these papers") : (zh ? "围绕这条路线提问" : "Ask about this route")}</button>
      <button type="button" className="pi-route-text-action" onClick={onEditQuestion}>{savedQuestion ?
        (zh ? "编辑我的研究问题" : "Edit my research question") : (zh ? "设置我的研究问题" : "Set my research question")}</button>
    </nav>}
  </section>;
}

function researchProblemStageLabel(stage: ResearchProblemStage, locale: Locale) {
  const labels = {
    literature: { zh: "文献界定", en: "Literature framing" }, theory: { zh: "理论推导", en: "Theory" },
    method: { zh: "方法设计", en: "Method design" }, experiment: { zh: "实验验证", en: "Experiment" }, writing: { zh: "论文写作", en: "Writing" },
  };
  return labels[stage][locale];
}

function researchProblemRelationLabel(relation: ResearchProblemAssessment["hypothesisImpacts"][number]["relation"], locale: Locale) {
  const labels = {
    supports: { zh: "支持", en: "Supports" }, challenges: { zh: "挑战", en: "Challenges" },
    qualifies: { zh: "限定", en: "Qualifies" }, method: { zh: "方法支撑", en: "Method support" }, gap: { zh: "仍有缺口", en: "Evidence gap" },
  };
  return labels[relation][locale];
}

function researchEvidenceLevelLabel(level: ResearchSynthesisSource["evidenceLevel"], locale: Locale) {
  if (level === "abstract") return locale === "zh" ? "摘要证据" : "Abstract evidence";
  if (level === "metadata") return locale === "zh" ? "结构化元数据" : "Structured metadata";
  return locale === "zh" ? "已保存历史证据" : "Saved legacy evidence";
}

function ResearchStatementTrace({ statementIds, synthesis, locale, userDefined = false }: {
  statementIds: string[];
  synthesis: ResearchSynthesis | null;
  locale: Locale;
  userDefined?: boolean;
}) {
  const statementById = new Map((synthesis?.statements || []).map((statement) => [statement.id, statement]));
  const statements = Array.from(new Set(statementIds)).flatMap((id) => {
    const statement = statementById.get(id);
    return statement ? [statement] : [];
  });
  if (!statements.length) return <small className="v2-problem-trace-missing">{userDefined
    ? (locale === "zh" ? "用户定义假设 · 未绑定综合证据" : "User-defined hypothesis · no synthesis evidence linked")
    : (locale === "zh" ? "来源已变化，请重新研判" : "Sources changed; refresh the assessment")}</small>;
  const sourcePaperCount = new Set(statements.flatMap((statement) => statement.sources.map((source) => source.paperId))).size;
  return <details className="v2-problem-statement-trace"><summary>{locale === "zh"
    ? `追溯 ${statements.length} 条综合判断 · ${sourcePaperCount} 篇论文`
    : `Trace ${statements.length} synthesis statement(s) · ${sourcePaperCount} paper(s)`} ＋</summary><div>{statements.map((statement) => <article key={statement.id}><header><span>{researchSynthesisKindLabel(statement.kind, locale)}</span><strong><MathText inline>{locale === "zh" ? statement.titleZh : statement.titleEn}</MathText></strong><small>{statement.confidence}%</small></header><p><MathText>{locale === "zh" ? statement.textZh : statement.textEn}</MathText></p><footer>{statement.sources.map(source => <div className="pi-problem-source" key={source.claimId}><strong><MathText inline>{source.title}</MathText></strong><small>{researchEvidenceLevelLabel(source.evidenceLevel, locale)} · {source.locator || (locale === "zh" ? "位置待核对" : "Location needs checking")}</small>{source.evidenceQuote && <blockquote><MathText>{source.evidenceQuote}</MathText></blockquote>}{/^https?:\/\//.test(source.sourceUrl) && <a href={source.sourceUrl} target="_blank" rel="noreferrer">{locale === "zh" ? "打开来源" : "Open source"} ↗</a>}</div>)}</footer></article>)}</div></details>;
}

function researchActionStageLabel(stage: string, locale: Locale) {
  const labels: Record<string, Localized> = {
    queued: { zh: "正在排队", en: "Queued" },
    collecting_evidence: { zh: "正在整理证据", en: "Collecting evidence" },
    reasoning: { zh: "正在深入研判", en: "Reasoning" },
    verifying_sources: { zh: "正在核对来源", en: "Verifying sources" },
    ready: { zh: "研究产物已完成", en: "Deliverable ready" },
    interrupted: { zh: "上次执行已中断", en: "Previous run interrupted" },
    failed: { zh: "本次执行未完成", en: "Run failed" },
  };
  return (labels[stage] || labels.reasoning)[locale];
}

function ResearchActionRunOutput({ item, locale, busy, completed, onExecute, onDone }: {
  item: ResearchProblemAction;
  locale: Locale;
  busy: boolean;
  completed: boolean;
  onExecute: () => void;
  onDone: () => void;
}) {
  const run = item.run;
  if (!run) return <button className="v2-action-execute" type="button" disabled={busy} onClick={onExecute}>{locale === "zh" ? "让 Pi 执行" : "Ask Pi to execute"} →</button>;
  if (run.status === "queued" || run.status === "running") return <section className="v2-action-run-progress" role="status" aria-live="polite"><div><InterfaceIcon name="loading" className="pi-state-mark" /><strong>{researchActionStageLabel(run.stage, locale)}</strong><b>{Math.max(8, run.progress)}%</b></div><i><b style={{ width: `${Math.max(8, run.progress)}%` }} /></i><small>{locale === "zh" ? "执行状态已保存；离开页面后回来仍可继续查看。" : "Progress is saved and remains available after you leave this page."}</small></section>;
  if (run.status === "failed") return <section className="v2-action-run-failed"><div><strong>{researchActionStageLabel(run.stage, locale)}</strong><p>{run.error || (locale === "zh" ? "已有研究内容没有受到影响。" : "Existing research content was not affected.")}</p></div><button type="button" disabled={busy} onClick={onExecute}>{locale === "zh" ? "重新执行" : "Retry"}</button></section>;
  const steps = run.deliverable.steps || [];
  const rows = run.deliverable.comparisonRows || [];
  const trustworthy = run.verificationStatus === "verified" || run.verificationStatus === "revised";
  const verificationLabel = run.verificationStatus === "verified" ? (locale === "zh" ? "内容已逐条核验" : "Evidence verified")
    : run.verificationStatus === "revised" ? (locale === "zh" ? "核验后已自动修订" : "Verified after revision")
      : (locale === "zh" ? "证据不足，原结论未发布" : "Insufficient evidence; draft withheld");
  const zh = locale === "zh";
  const decision = zh ? run.decisionZh : run.decisionEn;
  const limitations = zh ? run.limitationsZh : run.limitationsEn;
  const result = zh ? run.resultZh : run.resultEn;
  return <section className="pi-check-result">
    <header>
      <h3><MathText inline>{(zh ? run.headlineZh : run.headlineEn) || (zh ? "核查结果" : "Check result")}</MathText></h3>
      <small data-verified={trustworthy}>{verificationLabel}</small>
    </header>
    <p><MathText>{decision || result}</MathText></p>
    {limitations && <div className="pi-check-result-limit">
      <strong>{zh ? "证据边界" : "Evidence limits"}</strong>
      <p><MathText>{limitations}</MathText></p>
    </div>}
    {(Boolean(decision && result && decision !== result) || rows.length > 0 || steps.length > 0 || run.searchQuery) &&
      <details className="pi-check-result-details">
        <summary>{zh ? "查看核查过程" : "Review the check"}</summary>
        {decision && result !== decision && <p><MathText>{result}</MathText></p>}
        {rows.length > 0 && <dl>{rows.map((row, index) => <div key={`${row.dimensionEn}:${index}`}>
          <dt><MathText inline>{zh ? row.dimensionZh : row.dimensionEn}</MathText></dt>
          <dd><MathText>{zh ? row.findingZh : row.findingEn}</MathText></dd>
        </div>)}</dl>}
        {steps.length > 0 && <ol>{steps.map((step, index) => <li key={`${step.titleEn}:${index}`}>
          <strong><MathText inline>{zh ? step.titleZh : step.titleEn}</MathText></strong>
          <p><MathText>{zh ? step.detailZh : step.detailEn}</MathText></p>
        </li>)}</ol>}
        {run.searchQuery && <code>{run.searchQuery}</code>}
      </details>}
    {run.sourcePapers.length > 0 && <details className="pi-check-result-details">
      <summary>{zh ? `查看出处 · ${run.sourcePapers.length} 篇` : `Sources · ${run.sourcePapers.length} papers`}</summary>
      <ul>{run.sourcePapers.map(paper => <li key={paper.id}>
        {/^https?:\/\//i.test(paper.url) ? <a href={paper.url} target="_blank" rel="noreferrer">
          <MathText inline>{paper.title}</MathText> ↗
        </a> : <MathText inline>{paper.title}</MathText>}
        <small>{[paper.venue, paper.publishedAt?.slice(0, 4)].filter(Boolean).join(" · ")}</small>
      </li>)}</ul>
    </details>}
    <footer>{completed ? <small>{zh ? "已保存到核查记录" : "Saved to check history"}</small> : <>
      {trustworthy && <button className="pi-research-primary" type="button" disabled={busy} onClick={onDone}>{zh ? "确认完成" : "Mark complete"}</button>}
      <button type="button" className="pi-route-text-action" disabled={busy} onClick={onExecute}>
        {trustworthy ? (zh ? "按最新证据重做" : "Rerun with latest evidence") : (zh ? "补证据后重试" : "Retry after adding evidence")}
      </button>
    </>}</footer>
  </section>;
}

function ResearchProblemWorkbench({
  state, synthesis, loading, action, error, locale, draftStorageKey, editing, onEdit, onDraft, onConfirm, onAssess, onScanProblem, onUpdateAction, onExecuteAction, onSynthesis,
}: {
  draftStorageKey: string;
  state: ResearchProblemState | null;
  synthesis: ResearchSynthesis | null;
  loading: boolean;
  action: string | null;
  error: string;
  locale: Locale;
  onDraft: () => void;
  editing: boolean;
  onEdit: () => void;
  onSynthesis: () => void;
  onConfirm: (draft: { question: string; objective: string; scope: string; successCriteria: string; stage: ResearchProblemStage; hypotheses: Array<{ statement: string; rationale: string; confidence: number; sourceStatementIds: string[] }> }) => void;
  onAssess: () => void;
  onScanProblem: () => void;
  onUpdateAction: (actionId: string, status: "accepted" | "done" | "dismissed") => void;
  onExecuteAction: (action: ResearchProblemAction) => void;
}) {
  const [draftStorageError, setDraftStorageError] = useState(false);
  const [draft, setDraft] = useState(() => ({
    question: state?.problem?.question || "",
    objective: state?.problem?.objective || "",
    scope: state?.problem?.scope || "",
    successCriteria: state?.problem?.successCriteria || "",
    stage: state?.problem?.stage || "literature" as "literature" | "theory" | "method" | "experiment" | "writing",
  }));
  const [hypotheses, setHypotheses] = useState<Array<{ statement: string; rationale: string; confidence: number; sourceStatementIds: string[] }>>(() =>
    state?.hypotheses.filter((item) => item.status !== "rejected").map((item) => ({
      statement: item.statement,
      rationale: item.rationale,
      confidence: item.confidence,
      sourceStatementIds: item.sourceStatementIds,
    })) || [],
  );
  const editDraft = (update: (previous: typeof draft) => typeof draft) => {
    const next = update(draft); setDraft(next);
    setDraftStorageError(!writeSessionDraft(draftStorageKey, JSON.stringify(state?.problem || null), JSON.stringify({ draft: next, hypotheses })));
  };
  const editHypotheses = (update: (previous: typeof hypotheses) => typeof hypotheses) => {
    const next = update(hypotheses); setHypotheses(next);
    setDraftStorageError(!writeSessionDraft(draftStorageKey, JSON.stringify(state?.problem || null), JSON.stringify({ draft, hypotheses: next })));
  };
  if (loading && !state) return <p className="pi-route-inline-status" role="status"><InterfaceIcon name="loading" />
    {locale === "zh" ? "正在读取研究问题…" : "Loading the research question…"}
  </p>;
  const active = state?.problem?.status === "active";
  const editor = <div className="pi-problem-edit v2-research-problem pi-problem-reading">
    {error && <p role="alert" className="pi-route-inline-notice">{error}</p>}
    {!active && <div className="pi-question-draft-actions">
      {state?.evidence.canDraft ?
        <button type="button" className="pi-route-text-action" disabled={Boolean(action)} onClick={onDraft}>
          {action === "draft" ? (locale === "zh" ? "正在起草…" : "Drafting…") : (locale === "zh" ? "根据材料起草问题" : "Draft from evidence")}
        </button> :
        <button type="button" className="pi-route-text-action" onClick={onSynthesis}>{locale === "zh" ? "查看现有依据" : "View current evidence"}</button>}
    </div>}
    {draftStorageError && <p role="alert">{locale === "zh" ? "草稿无法暂存，请复制保留后再离开。" : "Draft storage unavailable. Copy your work before leaving."}</p>}
    <DraftRecovery key={draftStorageKey} storageKey={draftStorageKey} current={JSON.stringify({ draft, hypotheses })} base={JSON.stringify(state?.problem || null)} locale={locale} onRestore={value => {
      try {
        const local = JSON.parse(value);
        if (local.draft && ["question", "objective", "scope", "successCriteria", "stage"].every(field => typeof local.draft[field] === "string") && Array.isArray(local.hypotheses)) {
          setDraft(local.draft);
          setHypotheses(local.hypotheses);
        }
      } catch { /* Preserve the server-backed form. */ }
    }} />
    <div className="v2-problem-editor">
      <label className="question"><span>{locale === "zh" ? "当前要回答的问题" : "Question to answer"}</span><textarea placeholder={locale === "zh" ? "明确研究对象、条件和你想回答的关系" : "Name the object, conditions and relationship you want to understand"} value={draft.question} maxLength={520} onChange={(event) => editDraft((current) => ({ ...current, question: event.target.value }))} /></label>
      <label><span>{locale === "zh" ? "研究目标" : "Objective"}</span><textarea value={draft.objective} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, objective: event.target.value }))} /></label>
      <label><span>{locale === "zh" ? "范围与边界" : "Scope and boundary"}</span><textarea value={draft.scope} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, scope: event.target.value }))} /></label>
      <label><span>{locale === "zh" ? "怎样才算推进" : "Success criterion"}</span><textarea placeholder={locale === "zh" ? "例如：完成一次有出处的条件比较，或验证一个具体边界情形" : "For example: a sourced comparison of assumptions, or a checked boundary case"} value={draft.successCriteria} maxLength={700} onChange={(event) => editDraft((current) => ({ ...current, successCriteria: event.target.value }))} /></label>
      <label className="stage"><span>{locale === "zh" ? "当前阶段" : "Current stage"}</span><select value={draft.stage} onChange={(event) => editDraft((current) => ({ ...current, stage: event.target.value as typeof current.stage }))}>{(["literature", "theory", "method", "experiment", "writing"] as const).map((stage) => <option value={stage} key={stage}>{researchProblemStageLabel(stage, locale)}</option>)}</select></label>
    </div>
    <section className="v2-problem-hypotheses">
      <header><strong>{locale === "zh" ? "待确认假设" : "Hypotheses to confirm"}</strong><small>{locale === "zh" ? "你可以直接修改；Pi 只保留提案身份" : "Edit freely; Pi keeps these as proposals until confirmation"}</small></header>
      {hypotheses.map((hypothesis, index) => <article key={index}>
        <span>H{index + 1}</span>
        <div><textarea value={hypothesis.statement} maxLength={520} onChange={(event) => editHypotheses((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, statement: event.target.value } : item))} /><p><MathText>{hypothesis.rationale}</MathText></p></div>
        <button type="button" aria-label={locale === "zh" ? `移除假设 ${index + 1}` : `Remove hypothesis ${index + 1}`} onClick={() => editHypotheses((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>
      </article>)}
      <button className="add" type="button" onClick={() => editHypotheses((current) => [...current, { statement: "", rationale: "", confidence: 0, sourceStatementIds: [] }])}>＋ {locale === "zh" ? "增加一个自己的假设" : "Add your own hypothesis"}</button>
    </section>
    <footer className="v2-problem-confirm">
      <p>{locale === "zh" ? "保存后，这个问题将用于后续核查和文献发现。" : "The saved question will guide future checks and paper discovery."}</p>
      <button type="button" disabled={Boolean(action) || !draft.question.trim() || !draft.objective.trim() || !draft.scope.trim() || !draft.successCriteria.trim()} onClick={() => onConfirm({ ...draft, hypotheses: hypotheses.filter((item) => item.statement.trim()) })}>{action === "confirm" ? (locale === "zh" ? "正在确认…" : "Confirming…") : (active ? (locale === "zh" ? "保存研究问题" : "Save research question") : (locale === "zh" ? "确认并用于研究" : "Confirm for research"))} →</button>
    </footer>
  </div>;
  if (editing) return editor;
  if (!active || !state?.problem) return <section className="pi-problem-reading pi-check-empty" id="route-research-actions">
    <h2>{locale === "zh" ? "从研究问题开始" : "Start with a research question"}</h2>
    {draft.question && <p><MathText>{draft.question}</MathText></p>}
    {error && <p role="alert" className="pi-route-inline-notice">{error}</p>}
    <p>{locale === "zh" ? "确认问题和推进标准后，就能根据现有证据安排核查。" : "Confirm a question and success criterion to plan checks from existing evidence."}</p>
    <button type="button" className="pi-research-primary" onClick={onEdit}>{locale === "zh" ? "设置研究问题" : "Set research question"}</button>
  </section>;
  const assessment = state.assessment;
  const currentAction = state.actions.find(item => item.status === "accepted") || state.actions.find(item => item.status === "proposed");
  const otherActions = state.actions.filter(item => item.id !== currentAction?.id);
  const renderAction = (item: ResearchProblemAction, current = false, inHistory = false) => (
    <article id={current?"route-current-research-action":undefined} className={`pi-problem-action-card ${item.status} ${item.run?.status || "not-run"}`} key={item.id}>
      <div className="v2-action-body"><small>{({ read: locale === "zh" ? "阅读核查" : "Read", compare: locale === "zh" ? "比较论文" : "Compare", verify: locale === "zh" ? "验证条件" : "Verify", search: locale === "zh" ? "补充检索" : "Search", decide: locale === "zh" ? "形成判断" : "Decide" })[item.kind]}</small>
        {!inHistory && <strong><MathText inline>{locale === "zh" ? item.titleZh : item.titleEn}</MathText></strong>}
        <p><MathText>{locale === "zh" ? item.rationaleZh : item.rationaleEn}</MathText></p>
        {item.status !== "proposed" && <ResearchActionRunOutput item={item} locale={locale} busy={Boolean(action)} completed={item.status === "done"} onExecute={() => onExecuteAction(item)} onDone={() => onUpdateAction(item.id, "done")} />}
      </div>
      {item.status === "proposed" && <footer><button type="button" disabled={Boolean(action)} onClick={() => onExecuteAction(item)}>{locale === "zh" ? "接受并让 Pi 执行" : "Accept & execute"}</button><button type="button" disabled={Boolean(action)} onClick={() => onUpdateAction(item.id, "dismissed")}>{locale === "zh" ? "暂不做" : "Dismiss"}</button></footer>}
    </article>
  );

  return <section className="v2-route-workspace-panel v2-research-problem active pi-problem-reading" aria-label={locale === "zh" ? "研究问题与核查" : "Research question and checks"}>
    <section className="v2-problem-actions" id="route-research-actions">
      <div className="pi-check-current-head">
        <h2>{locale === "zh" ? "当前核查" : "Current check"}</h2>
        <button type="button" className="pi-route-text-action" onClick={onEdit}>{locale === "zh" ? "编辑研究问题" : "Edit research question"}</button>
      </div>
      {currentAction ? renderAction(currentAction, true) : <p className="v2-problem-no-actions">{locale === "zh" ? "当前没有未完成的核查。可根据现有证据生成下一项。" : "There is no open check. Assess the current evidence to propose the next one."}</p>}
      <div className="pi-problem-criteria">
        <strong>{locale === "zh" ? "研究问题的推进标准" : "Success criterion for the research question"}</strong>
        <p><MathText>{state.problem.successCriteria}</MathText></p>
      </div>
      {otherActions.length > 0 && <details className="pi-problem-disclosure" name="route-check-support">
        <summary>{locale === "zh" ? "其他任务与记录" : "Other checks and records"} · {otherActions.length}</summary>
        {otherActions.map(item => <details className="pi-check-history-item" key={item.id} name="route-check-history">
          <summary><MathText inline>{locale === "zh" ? item.titleZh : item.titleEn}</MathText></summary>
          {renderAction(item, false, true)}
        </details>)}
      </details>}
    </section>
    {assessment ? <details className="pi-problem-disclosure" name="route-check-support"><summary>{locale === "zh" ? "证据对问题的影响" : "How the evidence changes the question"}</summary><section className={`v2-problem-assessment ${assessment.stale ? "stale" : ""}`}><header><div><small>{locale === "zh" ? "最新证据对问题的影响" : "LATEST EVIDENCE IMPACT"}</small><strong>{assessment.confidence}% {locale === "zh" ? "当前判断置信度" : "current confidence"}</strong></div><button type="button" disabled={Boolean(action)} onClick={onAssess}>{action === "assess" ? (locale === "zh" ? "Pi 正在研判…" : "Assessing…") : assessment.stale ? (locale === "zh" ? "按最新证据更新" : "Refresh from evidence") : (locale === "zh" ? "重新研判" : "Reassess")}</button></header><p><MathText>{locale === "zh" ? assessment.summaryZh : assessment.summaryEn}</MathText></p>{(locale === "zh" ? assessment.changeZh : assessment.changeEn) && <blockquote><b>↗</b><span><strong>{locale === "zh" ? "本次改变" : "What changed"}</strong>{locale === "zh" ? assessment.changeZh : assessment.changeEn}</span></blockquote>}<ResearchStatementTrace statementIds={assessment.sourceStatementIds} synthesis={synthesis} locale={locale} /><div><article><small>{locale === "zh" ? "最关键的不确定性" : "KEY UNCERTAINTY"}</small><p>{locale === "zh" ? assessment.uncertaintyZh : assessment.uncertaintyEn}</p></article><article><small>{locale === "zh" ? "下一项需要作出的判断" : "NEXT DECISION"}</small><p>{locale === "zh" ? assessment.nextDecisionZh : assessment.nextDecisionEn}</p></article></div>{assessment.nextSearchQuery && <section className="v2-problem-next-search"><div><small>{locale === "zh" ? "由当前研判生成的定向检索" : "TARGETED SEARCH FROM THIS ASSESSMENT"}</small><code>{assessment.nextSearchQuery}</code><p>{assessment.stale ? (locale === "zh" ? "证据已经变化，请先更新研判；旧检索不会继续供稿。" : "Evidence has changed. Refresh the assessment before this query can supply candidates.") : (locale === "zh" ? "Pi 已自动安排一次有上限的补证；此按钮可提前执行。候选进入今日共用的质量评估队列，不会直接改写路线或假设。" : "Pi has automatically scheduled one bounded evidence search; this button runs it early. Candidates enter Today's shared quality queue and do not directly rewrite the route or hypotheses.")}</p></div><button type="button" disabled={Boolean(action) || assessment.stale} onClick={onScanProblem}>{action === "scan-problem" ? (locale === "zh" ? "正在寻找论文…" : "Discovering papers…") : (locale === "zh" ? "立即提前检索" : "Run search now")} →</button></section>}</section></details> : <details className="pi-problem-disclosure" name="route-check-support">
      <summary>{locale === "zh" ? "证据对问题的影响" : "How the evidence changes the question"}</summary>
      <p>{locale === "zh" ? "暂无证据研判。" : "No evidence assessment yet."}</p>
      {state.evidence.canAssess ?
        <button type="button" className="pi-route-text-action" disabled={Boolean(action)} onClick={onAssess}>
          {action === "assess" ? (locale === "zh" ? "正在研判…" : "Assessing…") : (locale === "zh" ? "开始证据研判" : "Assess evidence")}
        </button> :
        <button type="button" className="pi-route-text-action" onClick={onSynthesis}>{locale === "zh" ? "查看研究进展" : "View research progress"}</button>}
    </details>}
    <details className="pi-problem-disclosure pi-check-context" name="route-check-support"><summary>{locale === "zh" ? "研究范围与假设" : "Scope and hypotheses"}</summary><div className="v2-problem-definition"><article><small>{locale === "zh" ? "当前目标" : "OBJECTIVE"}</small><p><MathText>{state.problem.objective}</MathText></p></article><article><small>{locale === "zh" ? "范围边界" : "SCOPE"}</small><p><MathText>{state.problem.scope}</MathText></p></article></div><section className="v2-problem-confirmed-hypotheses"><header><strong>{locale === "zh" ? "当前假设" : "Current hypotheses"}</strong><span>{state.hypotheses.filter((item) => item.status === "confirmed").length}</span></header>{state.hypotheses.filter((item) => item.status === "confirmed").map((hypothesis, index) => { const impacts = assessment?.hypothesisImpacts.filter((item) => item.hypothesisId === hypothesis.id) || []; return <article key={hypothesis.id}><span>H{index + 1}</span><div><h3><MathText inline>{hypothesis.statement}</MathText></h3><p><MathText>{hypothesis.rationale}</MathText></p><ResearchStatementTrace statementIds={hypothesis.sourceStatementIds} synthesis={synthesis} locale={locale} userDefined={!hypothesis.sourceStatementIds.length} />{impacts.map((impact) => <aside className={impact.relation} key={`${impact.hypothesisId}:${impact.relation}`}><b>{researchProblemRelationLabel(impact.relation, locale)}</b><span><MathText inline>{locale === "zh" ? impact.explanationZh : impact.explanationEn}</MathText></span><em>{impact.confidence}%</em><ResearchStatementTrace statementIds={impact.sourceStatementIds} synthesis={synthesis} locale={locale} /></aside>)}</div></article>; })}</section></details>
    {error && <div className="v2-problem-error">{error}</div>}
  </section>;
}

export default function ResearchApp({ user, demo = false, startup, initialLocale = "zh" }: {
  user: User; demo?: boolean; startup?: WorkspaceStartup; initialLocale?: Locale;
}) {
  const [locale, applyLocale] = useState<Locale>(initialLocale);
  // Only a user's choice should overwrite the preference. The initial server
  // language is rendered before the browser can restore a saved selection.
  const setLocale=(next:Locale)=>{
    applyLocale(next);
    if(demo){
      const url=new URL(window.location.href);
      if(url.searchParams.has("lang")){
        url.searchParams.set("lang",next);
        window.history.replaceState(window.history.state,"",url);
      }
    }
    try{window.localStorage.setItem(demo ? "pi-demo-locale" : "pi-locale", next)}catch{/* Storage can be disabled. */}
  };
  const [view, setView] = useState<View>("today");
  const [todaySurface,setTodaySurface]=useState<"home"|"discovery"|"settings"|"records">("home");
  const [todayEdition,setTodayEdition]=useState('');
  const openTodaySurface=(panel:"home"|"discovery"|"settings"|"records")=>navigate("today",undefined,{panel});
  const restoreTodaySurface=(panel:WorkspaceLocation["panel"])=>{
    setTodaySurface(panel==="discovery"||panel==="settings"||panel==="records"?panel:"home");
  };
  const [memoryRouteError, setMemoryRouteError] = useState(false);
  const [memoryRouteRetry, setMemoryRouteRetry] = useState(0);
  const [memoryView, setMemoryView] = useState<MemoryLocation>({});
  const memorySectionViews = useRef(new Map<string,MemoryLocation>());
  const restoreMemoryView = useCallback((location:WorkspaceLocation)=>{
    const saved=memoryLocation(location);
    if(location.space)memorySectionViews.current.set(`${location.space}:${saved.memorySection||'comparisons'}`,saved);
    setMemoryView(saved);
  },[]);
  const memorySection = memoryView.memorySection || 'comparisons';
  const [spaces, setSpaces] = useState<Space[]>(fallbackSpaces);
  const [deletedSpaces,setDeletedSpaces]=useState<Space[]>([]);
  const [spaceDeletionEnabled,setSpaceDeletionEnabled]=useState(false);
  const [workspaceReady,setWorkspaceReady] = useState(false);
  const [workspaceEmpty,setWorkspaceEmpty] = useState(false);
  const [workspaceSession,setWorkspaceSession] = useState<WorkspaceSession|null>(null);
  const [activeSpaceId, setActiveSpaceId] = useState(fallbackSpaces[0].id);
  const [spaceDialog, setSpaceDialog] = useState(false);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [spaceCreateError, setSpaceCreateError] = useState("");
  const [designInvitation,setDesignInvitation]=useState(startup?.invitation || "");
  const [newSpace, setNewSpace] = useState({ name: "", memberName: "", description: "" });
  const [selectedMonitorPaper, setSelectedMonitorPaper] = useState<MonitorPaper | null>(null);
  const [readingModule, setReadingModule] = useState<PaperReadingModule>();
  const PaperReadingPanel = readingModule?.default ?? LazyPaperReading;
  const updateOpenedPaperReviewStage = useCallback((paperId: string, qualityStage: "queued") => {
    setSelectedMonitorPaper(current => current?.id === paperId && current.qualityStage !== qualityStage ? { ...current, qualityStage } : current);
  }, []);


  const [scopedSynthesis, setScopedSynthesis] = useState<{scope:string;value:ResearchSynthesis|null}>({scope:'',value:null});
  const [researchSynthesisStage, setResearchSynthesisStage] = useState<"reading" | "generating" | null>(null);
  const [synthesisReadRevision, setSynthesisReadRevision] = useState(0);
  const [researchSynthesisError, setResearchSynthesisError] = useState("");
  const synthesisAutoAttemptRef = useRef(new Set<string>());
  const [scopedProblem, setScopedProblem] = useState<{scope:string;value:ResearchProblemState|null}>({scope:'',value:null});
  const researchProblemTrackRef=useRef('');
  const [researchProblemLoading, setResearchProblemLoading] = useState(false);
  const [researchProblemAction, setResearchProblemAction] = useState<string | null>(null);
  const [researchProblemError, setResearchProblemError] = useState("");
  const researchProblemAutoAttemptRef = useRef(new Set<string>());
  const [researchMap, setResearchMap] = useState<ResearchMapState>(() => emptyResearchMapState());
  const [mapReadSpaceId,setMapReadSpaceId] = useState('');
  const [selectedThread, setSelectedThread] = useState<ResearchTrack | null>(null);
  const [researchMapMode, setResearchMapMode] = useState<ResearchMapMode>("directions");
  const [researchRouteTab, updateResearchRouteTab] = useState<ResearchRouteTab>("evidence");
  const [routeFocus,setRouteFocus]=useState<WorkspaceLocation["routeFocus"]>();
  const routeSubview = routeFocus === "reading" ? undefined : routeFocus;
  const routeFocusHandled = useRef("");
  const [routeListFilter,setRouteListFilter]=useState({spaceId:"",query:""});
  const routeListKey=sessionDraftKey(user.userId,activeSpaceId,"route-list-filter");
  const routeMaterialsKey=useCallback((trackId:string)=>sessionDraftKey(user.userId,activeSpaceId,"route-materials:"+trackId),[user.userId,activeSpaceId]);
  const selectedRouteQuery=routeListFilter.spaceId===activeSpaceId?routeListFilter.query:"";
  const restoreRouteListFilter=useCallback((query:string|undefined)=>{
    if(query!==undefined)writeSessionDraft(routeListKey,"",query);
    setRouteListFilter({spaceId:activeSpaceId,query:query??readSessionDraft(routeListKey)?.value??""});
  },[activeSpaceId,routeListKey]);
  const changeRouteListFilter=(query:string)=>{
    setRouteListFilter({spaceId:activeSpaceId,query});
    writeSessionDraft(routeListKey,"",query);
    updateWorkspaceHash({routeQuery:query||undefined},"replace");
  };
  const [materialLocation, setMaterialLocation] = useState<RouteMaterialLocation>({});
  const setResearchRouteTab = (tab: ResearchRouteTab, routeFocus?: WorkspaceLocation["routeFocus"]) => {
    if (view === "thread-detail" && selectedThread) navigate("thread-detail", undefined, { id: selectedThread.id, tab, routeFocus });
  };
  const {workbookTask,setWorkbookTask,workbookVersionId,setWorkbookVersionId,workbookTrackId,setWorkbookTrackId,workbookReturnView,setWorkbookReturnView,workbookViewState,setWorkbookViewState,loadedWorkbookRef,beginComparison,rememberVersion}=useComparisonWorkspace(user.userId,activeSpaceId);
  const [readingComparisonBusy,setReadingComparisonBusy]=useState(false);
  const [routeLearningOrigin,setRouteLearningOrigin]=useState<string>();
  const [learningTask, setLearningTask] = useState<GraphTaskContext | undefined>();
  const [graphDetailsOpen, setGraphDetailsOpen] = useState(false);
  const [workbookPaperFocus, setWorkbookPaperFocus] = useState("");
  const [comparisonPractice, setComparisonPractice] = useState<WorkspaceLocation | null>(null);
  const [workbookRefreshKey, setWorkbookRefreshKey] = useState(0);
  const [libraryViewState,setLibraryViewState]=useState<{query:string;scope:'related'|'all';page:number;focusId:string;secondId?:string;neighbor?:string;display?:'list'}>({query:"",scope:"related",page:1,focusId:""});
  const { workbookScrollRef, navigationScroll, inspectorReturnHash, restoredLocation: restoredLocationRef, navigationRevision, requestLocationRestore: requestWorkspaceRestore, updateWorkspaceHash, rememberCurrentLocation } = useWorkspaceNavigation(activeSpaceId, user.userId);
  const requestLocationRestore = useCallback(() => {
    const next = readWorkspaceLocation(window.location.hash);
    if (next.view === "paper-detail") {
      // History updates the address before the record arrives. Retire the old
      // reader (including its notes, actions and dwell timer) in this event.
      setSelectedMonitorPaper(current =>
        current?.id === next.id && (!next.space || next.space === activeSpaceId) ? current : null);
    }
    requestWorkspaceRestore();
  }, [activeSpaceId, requestWorkspaceRestore]);
  const [navigationIssue, setNavigationIssue] = useState<"space" | "missing" | "paper" | null>(null);
  const spaceLinkBlocked = navigationIssue === "space";
  const [linkRecoveryOpen, setLinkRecoveryOpen] = useState(false);
  const [requestedLocation, setRequestedLocation] = useState<WorkspaceLocation | null>(null);
  useEffect(() => {
    if (!navigationIssue) return;
    const frame = requestAnimationFrame(() => {
      const notice = document.querySelector<HTMLElement>(".pi-navigation-notice");
      notice?.focus({ preventScroll: true }); notice?.scrollIntoView({ block: "start", behavior: "auto" });
    });
    return () => cancelAnimationFrame(frame);
  }, [navigationIssue]);
  const [libraryGraphPaperId, setLibraryGraphPaperId] = useState("");
  const [graphReturnView, setGraphReturnView] = useState<"threads" | "library" | "thread-detail">("threads");
  const [recoveryFocusRequested, setRecoveryFocusRequested] = useState(false);
  const paperNetworkNavigation = usePaperNetworkNavigation(updateWorkspaceHash,user.userId,activeSpaceId);
  const restorePaperNetworkNavigation = paperNetworkNavigation.restore;
  const graphSurface = paperNetworkNavigation.surface;
  const paperNetworkMode = paperNetworkNavigation.mode;
  const paperNetworkScope = paperNetworkNavigation.scope;
  const selectedNetworkPaperId = paperNetworkNavigation.focusId;
  const routeBrowseTrack = graphSurface==="routes" ? (
    researchMap.tracks.find(track=>track.id===paperNetworkNavigation.trackId)
    || researchMap.tracks.find(track=>track.papers.some(paper=>paper.id===selectedNetworkPaperId))
    || researchMap.tracks[0]
  ) : undefined;
  const paperNetworkTrackId = routeBrowseTrack?.id || "all";
  const setGraphSurface = paperNetworkNavigation.setSurface;
  const setPaperNetworkMode = paperNetworkNavigation.setMode;
  const setPaperNetworkScope = paperNetworkNavigation.setScope;
  const setPaperNetworkTrackId = paperNetworkNavigation.setTrackId;
  const setSelectedNetworkPaperId = paperNetworkNavigation.setFocus;
  const changeNetworkMode = paperNetworkNavigation.changeMode;
  const changeNetworkScope = paperNetworkNavigation.changeScope;
  const changeNetworkFocus = paperNetworkNavigation.changeFocus;
  const [paperDiscoveryTab, setPaperDiscoveryTab] = useState<PaperDiscoveryTab>("similar");
  const [multiOriginIntent, setMultiOriginIntent] = useState<MultiOriginIntent>("shared");
  const [paperNetworkOriginCanonicalIds, setPaperNetworkOriginCanonicalIds] = useState<string[]>([]);
  const [researchNetworkSeeds, setResearchNetworkSeeds] = useState<ResearchNetworkSeed[]>([]);
  const [researchNetworkCandidates, setResearchNetworkCandidates] = useState<ResearchNetworkCandidate[]>([]);
  const [researchNetworkSimilarityEdges, setResearchNetworkSimilarityEdges] = useState<ResearchNetworkSimilarityEdge[]>([]);
  const [researchNetworkResponse, setResearchNetworkResponse] = useState<ResearchNetworkExpandResponse | null>(null);
  const [researchNetworkDecisions, setResearchNetworkDecisions] = useState<Record<string, "accepted" | "dismissed" | "saving">>({});
  const [researchNetworkLoading, setResearchNetworkLoading] = useState(false);
  const [researchNetworkError, setResearchNetworkError] = useState("");
  const [paperNetworkLoading, setPaperNetworkLoading] = useState(false);
  const [paperNetworkBuildPhase, setPaperNetworkBuildPhase] = useState<PaperNetworkBuildPhase>(null);
  const paperNetworkSpaceRef = useRef(activeSpaceId);
  const researchNetworkContextRef = useRef({ version: 0, spaceId: activeSpaceId, originKey: "" });
  const researchNetworkExpandRequestRef = useRef(0);
  const researchNetworkDecisionSequenceRef = useRef(0);
  const researchNetworkDecisionRequestsRef = useRef(new Map<string, number>());
  const [mapLoading, setMapLoading] = useState(false);
  const [mapAction, setMapAction] = useState<string | null>(null);
  const [mapReadIssue, setMapReadIssue] = useState<"busy" | "timeout" | "access" | "unavailable" | null>(null);
  const [mapReadRevision, setMapReadRevision] = useState(0);
  const lastMapRead = useRef({ spaceId: "", loadedAt: 0, revision: -1 });
  const [learningState, setLearningState] = useState<LearningPathState>({ path: null, suggestedTarget: "", availablePaperCount: 0, waitingQualityCount: 0, model: "deepseek-flash" });
  const [learningMonitorWake, setLearningMonitorWake] = useState(0);
  const [learningTarget, setLearningTarget] = useState("");
  const [learningPlannerOpen, setLearningPlannerOpen] = useState(false);
  const [learningTargetTrackId, setLearningTargetTrackId] = useState<string | null>(null);
  const [learningScopeDirty, setLearningScopeDirty] = useState(false);
  const [learningLoading, setLearningLoading] = useState(false);
  const [learningAction, setLearningAction] = useState<string | null>(null);
  const [learningBrowseSelection, setLearningBrowseSelection] = useState<{ scope: string; stepId: string } | null>(null);
  const [learningLoadedSpaceId, setLearningLoadedSpaceId] = useState<string | null>(null);
  const [learningError, setLearningError] = useState("");
  const [learningReloadNonce, setLearningReloadNonce] = useState(0);
  const learningRequestRef = useRef(0);
  const learningIntentRef = useRef<{ spaceId: string; trackId: string; target: string } | null>(null);
  const [modelConnectionState, setModelConnectionState] = useState<ModelConnectionState>("checking");
  const [connectedModel, setConnectedModel] = useState<string | null>(null);
  const [modelCredentialSource, setModelCredentialSource] = useState<"browser" | "server" | null>(null);
  const [modelSettingsOpen, setModelSettingsOpen] = useState(false);
  const [checkingModel, setCheckingModel] = useState(false);
  const modelAvailable = modelConnectionState === "configured" || modelConnectionState === "connected";
  const [draftModelName,setDraftModelName]=useState("");
  const [draftVerifier,setDraftVerifier]=useState("");
  const [draftBaseUrl,setDraftBaseUrl]=useState("");
  const clearModelDraft=()=>{setDraftModelName("");setDraftVerifier("");setDraftBaseUrl("")};
  const [modelKeyProvider,setModelKeyProvider]=useState<ModelIssuer>("deepseek");
  const [savedProvider,setSavedProvider]=useState<ModelIssuer>("deepseek");
  const [modelApiKey, setModelApiKey] = useState("");
  const [modelSettingsError, setModelSettingsError] = useState("");
  const [askOpen, setAskOpen] = useState(false);
  const paperActions=useActionDisclosure();
  const [askContext, setAskContext] = useState<{trackId?: string; routePaperId?: string; paperId?: string; evidenceView?: "progress"}>({});
  const [askError, setAskError] = useState("");
  const [staleQuestionTrack, setStaleQuestionTrack] = useState("");
  const askRequest = useRef(0);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerMode, setAnswerMode] = useState<"deepseek" | "preview" | null>(null);
  const [answerSource,setAnswerSource]=useState<{provider?:string; evidenceDepth?:AskEvidenceDepth;fullTextAnchors?:string[]}>({});
  const answerEvidence=answerMode==="deepseek"?formatAskEvidenceBadge({...answerSource,locale}):null;
  const [answerModel, setAnswerModel] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | { tone: "success" | "error"; message: string }>("");
  const [routeNotice, setRouteNotice] = useState<{spaceId:string; trackId:string; area:"scope" | "monitoring" | "search"; message:string; error?:boolean} | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [monitor,setMonitor,currentMonitorVisit] = useWorkspaceSnapshot<MonitorState>(activeSpaceId);
  const [monitorRequest, setMonitorRequest] = useState<"reading" | "automatic" | "manual" | null>(null);
  const monitoring = monitorRequest !== null;
  const manualScanRequested = monitorRequest === "manual";
  const [workspaceLoadFailed, setWorkspaceLoadFailed] = useState(false);
  const [monitorLoadFailed, setMonitorLoadFailed] = useState(false);
  const [reloadingMonitor, setReloadingMonitor] = useState(false);
  const savedMonitorReadRef=useRef<{spaceId:string;controller:AbortController}|null>(null);
  const monitorSpaceRef = useRef<string | null>(null);
  const monitorActionRef = useRef(new Set<string>());
  const lastTodayScanCheck = useRef<{spaceId:string; time:number} | null>(null);
  const [scanElapsedSeconds, setScanElapsedSeconds] = useState(0);
  const [sourceSettingsOpen, setSourceSettingsOpen] = useState(false);
  const [sourceSection, setSourceSection] = useState("suggested");
  const [spaceSection, setSpaceSection] = useState("existing");
  const [venueDraft, setVenueDraft] = useState("");
  const openedVenueDraft = useRef("");
  const sourceEdit=useRef(0);
  const [authorDraft, setAuthorDraft] = useState("");
  const [explorationDraft, setExplorationDraft] = useState<"focused" | "balanced" | "open">("balanced");
  const [savingPreferences, setSavingPreferences] = useState(false);
  const feedbackSaving = useRef(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackReceipt, setFeedbackReceipt] = useState<{spaceId:string;title:string;effect:string;paper:MonitorPaper;kind:"save"|"relevant"|"not_relevant";withdrawal?:{reasonCode:string|null;note:string};error?:string} | null>(null);
  const [feedbackPrompt, setFeedbackPrompt] = useState<{ paper: MonitorPaper; kind: "relevant" | "not_relevant" } | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>("all");
  const [libraryStageFilter, setLibraryStageFilter] = useState<LibraryStageFilter>("all");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");
  const [libraryAddSpace,setLibraryAddSpace]=useState("");
  const [libraryRevision,setLibraryRevision]=useState(0);
  const [libraryTag,setLibraryTag]=useState("all");
  const [librarySearch, setLibrarySearch] = useState("");
  const [librarySort, setLibrarySort] = useState<LibrarySort>("priority");
  const [libraryPageNumber,setLibraryPageNumber]=useState(1);
  const [libraryVisibleCount, setLibraryVisibleCount] = useState(60);
  const [paperReturnView, setPaperReturnView] = useState<View>("today");
  const [paperNoteDraft, setPaperNoteDraft] = useState("");
  const [paperPanel,setPaperPanel]=useState<PaperPanel>("reading");
  const [noteSaveError, setNoteSaveError] = useState("");
  const [showNoteRecovery,setShowNoteRecovery]=useState(false);
  const [savedReadingId, setSavedReadingId] = useState("");
  const [questionReadingIds,setQuestionReadingIds]=useState<{spaceId:string;ids:string[]}>({spaceId:"",ids:[]});
  const [noteDraftUnavailable, setNoteDraftUnavailable] = useState(false);
  const noteDraftKey = sessionDraftKey(user.userId, activeSpaceId, `note:${selectedMonitorPaper?.id || ""}`);
  const editPaperNote = (value: string) => {
    setPaperNoteDraft(value); setNoteSaveError("");
    setNoteDraftUnavailable(!writeSessionDraft(noteDraftKey, selectedMonitorPaper?.readingNote || "", value));
  };
  const readingWriteRef = useRef(new Map<string, { analyze: boolean }>());
  const readingRefreshRef = useRef(0);
  const [readingWrites, setReadingWrites] = useState(new Map<string, { analyze: boolean }>());
  const readingSaving = readingWrites.has(selectedMonitorPaper?.id || "");
  const readingMemoryAnalyzing = !!readingWrites.get(selectedMonitorPaper?.id || "")?.analyze;
  const viewingPaper = (spaceId: string, paperId: string) => {
    const location = readWorkspaceLocation(window.location.hash);
    return location.space === spaceId && location.view === "paper-detail" && location.id === paperId;
  };
  const learningPaperRequestRef = useRef(0);
  const [openingLearningResourceId, setOpeningLearningResourceId] = useState<string | null>(null);
  const [notificationsExpanded, setNotificationsExpanded] = useState(false);
  const [markingAlerts, setMarkingAlerts] = useState("");
  const [snapshotDraft, setSnapshotDraft] = useState<SnapshotDraft | null>(null);
  if (snapshotDraft && snapshotDraft.spaceId !== activeSpaceId) setSnapshotDraft(null);
  const [researchImports, setResearchImports] = useState<ResearchImportRecord[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [importSourceKind, setImportSourceKind] = useState<ImportSourceKind>("chat");
  const [importFiles, setImportFiles] = useState<ImportedMaterial[]>([]);
  const [pastedMaterial, setPastedMaterial] = useState("");
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [parsingMaterials, setParsingMaterials] = useState(false);
  const [analyzingImport, setAnalyzingImport] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [importDraft, setImportDraft] = useState<ResearchImportRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const reportedImpressions = useRef(new Set<string>());
  const reportedEngagements = useRef(new Set<string>());
  const engagementSessionRef = useRef("");

  const t = copy[locale];
  useEffect(() => { paperNetworkSpaceRef.current = activeSpaceId; }, [activeSpaceId]);
  const activeSpace = spaces.find((space) => space.id === activeSpaceId) || spaces[0] || fallbackSpaces[0];
  const activeSpaceTitle = demo && locale === "en" && activeSpace.id === "demo-mathematics" ? "Applied mathematics · Demo"
    : demo && locale === "en" && activeSpace.id === "demo-information" ? "Information theory · Demo"
      : defaultSpaceName(activeSpace.name, locale);
  const routeSelectionTrackId=view==="paper-detail"&&paperReturnView==="thread-detail"&&typeof window!=="undefined"?readWorkspaceLocation(window.location.hash).track||selectedThread?.id||"":selectedThread?.id||"";
  const selectionForRoute=useRouteSelections(user.userId,activeSpace.id);
  const routeSelection=selectionForRoute(routeSelectionTrackId);
  const routeComparison = useComparisonTask(user.userId, activeSpace.id, routeSelectionTrackId, routeSelection.value, view==="thread-detail" && Boolean(selectedThread));
  const [libraryCollectionScope,setLibraryCollectionScope]=useState({spaceId:"",trackId:""});
  const libraryCollection=libraryCollectionScope.spaceId===activeSpace.id?libraryCollectionScope.trackId:"";
  const [collectionSave,setCollectionSave]=useState({key:"",paper:"",error:""});
  const [libraryComparisonScope,setLibraryComparisonScope]=useState({spaceId:"",trackId:""});
  const restoreLibraryLocation=useCallback((location:WorkspaceLocation)=>{
    const spaceId=location.space||"";
    setLibraryCollectionScope({spaceId,trackId:location.libraryCollection||""});
    setLibraryComparisonScope({spaceId,trackId:location.track||""});
    setLibrarySearch(location.libraryQuery||"");
    setLibraryFilter(location.libraryFilter||"all");
    setLibraryStageFilter(location.libraryStage||"all");
    setInboxFilter(location.libraryInbox||"all");
    setLibrarySort(location.librarySort||"priority");
    setLibraryTag(location.libraryTag||"all");
    setLibraryPageNumber(location.libraryPage||1);
  },[]);
  const libraryComparisonTrackId=libraryComparisonScope.spaceId===activeSpace.id?libraryComparisonScope.trackId:"";
  const librarySelection=selectionForRoute(libraryComparisonTrackId);
  const researchRouteScope=`${activeSpace.id}:${selectedThread?.id || ''}`;
  const researchProblemState=scopedProblem.scope===researchRouteScope?scopedProblem.value:null;
  const activeResearchTask=researchProblemState?.actions.find(item=>item.status==="accepted");
  const researchSynthesis=scopedSynthesis.scope===researchRouteScope?scopedSynthesis.value:null;
  useEffect(()=>{
    if(view!=="thread-detail"||!routeFocus||!selectedThread){
      routeFocusHandled.current="";
      return;
    }
    const key=window.location.hash;
    const location=readWorkspaceLocation(key);
    if(location.id!==selectedThread.id||location.space!==activeSpace.id||location.routeFocus!==routeFocus)return;
    if(routeFocusHandled.current===key)return;
    const canLoadProblem=!activeSpace.id.startsWith("space-")&&!activeSpace.id.startsWith("local-");
    if((routeFocus==="reading"||routeFocus==="tasks")&&canLoadProblem&&!researchProblemState&&!researchProblemError)return;
    if(routeFocus==="reading"&&canLoadProblem&&(researchProblemLoading||!researchSynthesis&&!researchSynthesisError))return;
    const targets=routeFocus==="reading"?["#route-reading-link"]:routeFocus==="tasks"?
      ["#route-current-research-action","#route-research-actions","#route-subpage-title"]:["#route-subpage-title"];
    let scrollFrame=0;
    const frame=requestAnimationFrame(()=>{
      scrollFrame=requestAnimationFrame(()=>{
        if(targets.some(target=>focusWorkspaceSection(target,routeFocus==="reading"))){
          if(routeFocus!=="reading")window.scrollTo({top:navigationScroll.current.get(key)||0,behavior:"auto"});
          routeFocusHandled.current=key;
        }
      });
    });
    return()=>{cancelAnimationFrame(frame);cancelAnimationFrame(scrollFrame);};
  },[view,researchRouteTab,routeFocus,navigationRevision,selectedThread,researchProblemState,researchProblemError,researchProblemLoading,researchSynthesis,researchSynthesisError,activeSpace.id,navigationScroll]);
  const setResearchProblemState=useCallback((value:ResearchProblemState|null)=>{researchProblemTrackRef.current=researchRouteScope;setScopedProblem({scope:researchRouteScope,value});},[researchRouteScope]);
  const setResearchSynthesis=useCallback((value:ResearchSynthesis|null)=>setScopedSynthesis({scope:researchRouteScope,value}),[researchRouteScope]);
  useEffect(()=>()=>{savedMonitorReadRef.current?.controller.abort()},[activeSpace.id]);
  const graphCompareTrack=graphSurface==="routes"?routeBrowseTrack?.id||"":paperNetworkNavigation.compareTrack;
  const graphComparisonSelection=selectionForRoute(graphCompareTrack);
  const currentGraphTask=graphComparisonSelection.value;
  const activeSpaceSupportsLearning = !activeSpace.id.startsWith("space-") && !activeSpace.id.startsWith("local-");
  const activeLearningReady = learningLoadedSpaceId === activeSpace.id;
  const activeLearningState: LearningPathState = activeLearningReady
    ? learningState
    : { path: null, suggestedTarget: "", availablePaperCount: 0, waitingQualityCount: 0, model: "deepseek-flash" };
  const activeLearningLoading = learningLoading || (activeSpaceSupportsLearning && !activeLearningReady);
  const activeLearningError = activeLearningReady ? learningError : "";
  const activeLearningTargetTrack = learningTargetTrackId ? researchMap.tracks.find((track) => track.id === learningTargetTrackId) || null : null;
  const activeLearningPathDirectionMismatch = Boolean(activeLearningState.path
    && (learningTargetTrackId
      ? activeLearningState.path.targetTrackId !== learningTargetTrackId
      : learningScopeDirty && activeLearningState.path.targetTrackId !== null));
  const currentLearningStep = activeLearningState.path?.steps.find((step) => step.status === "active")
    || activeLearningState.path?.steps.find((step) => step.status !== "completed") || null;
  const learningBrowseScope = `${activeSpace.id}:${activeLearningState.path?.id || ''}`;
  const activeLearningStep = learningBrowseStep(activeLearningState.path?.steps || [], currentLearningStep, learningBrowseScope, learningBrowseSelection);
  const readableLearningStep = nextReadableLearningStep(activeLearningState.path?.steps || [], activeLearningStep);
  const mapViewActive = view === "threads" || view === "thread-detail";
  const hasAutomaticRouteWork = researchMap.tracks.some(track => Number(track.automaticEvidencePendingCount) > 0);
  const rankedMonitorPapers = useMemo(
    () => {
      const tierRank: Record<MonitorPaper["recommendationTier"], number> = { must_read: 0, browse: 1, reserve: 2 };
      return [...(monitor?.papers || [])].sort((first, second) => timeValue(second.recommendedAt) - timeValue(first.recommendedAt)
        || (tierRank[first.recommendationTier || "browse"] - tierRank[second.recommendationTier || "browse"])
        || second.qualityScore - first.qualityScore || second.relevanceScore - first.relevanceScore);
    },
    [monitor?.papers],
  );
  const historyPapers = useMemo(() => monitor?.historyPapers || monitor?.papers || [], [monitor?.historyPapers, monitor?.papers]);
  const routeReadingPaperIds = useMemo(() => new Map(historyPapers.flatMap(paper =>
    paper.canonicalId ? [[paper.canonicalId.toLowerCase(), paper.id] as const] : [])), [historyPapers]);
  const todayPaperIdentity = useMemo(() => (monitor?.papers || []).map((paper) => paper.id).join("|"), [monitor?.papers]);
  const selectedMonitorPaperId = selectedMonitorPaper?.id || "";
  const engagementEventKey = (paperId: string, kind: string) => {
    if (!engagementSessionRef.current) engagementSessionRef.current = crypto.randomUUID();
    return `${engagementSessionRef.current}:${paperId}:${kind}`;
  };
  const recordPaperEngagement = (
    paper: MonitorPaper,
    kind: "detail_dwell" | "original_click" | "share" | "ask_pi",
    options: { dwellMs?: number; context?: string } = {},
  ) => {
    if (activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spaceId: activeSpace.id,
        paperId: paper.id,
        kind,
        value: true,
        eventKey: engagementEventKey(paper.id, kind),
        dwellMs: options.dwellMs || 0,
        context: options.context || "paper_detail",
      }),
    }).catch(() => undefined);
  };
  const libraryPapers = useMemo(() => {
    const query = librarySearchText(librarySearch);
    const stateRank: Record<MonitorPaper["userState"], number> = { unseen: 0, seen: 1, snoozed: 2, accepted: 3, dismissed: 4 };
    const qualityStageRank: Record<NonNullable<MonitorPaper["qualityStage"]>, number> = { recommended: 0, reviewing: 1, reviewed: 2, discovered: 3, queued: 4, awaiting_evidence: 4 };
    return historyPapers.filter((paper) => {
      const belongsToRecommendationInbox = paper.qualityStage === "recommended" || paper.qualityStage === "reviewing"
        || paper.saved || Boolean(paper.feedback) || paper.readingStatus !== "unread";
      if (libraryStageFilter === "evaluated" && !["reviewed", "reviewing", "recommended"].includes(paper.qualityStage || "")) return false;
      if (libraryFilter === "inbox" && !belongsToRecommendationInbox) return false;
      if (libraryFilter === "inbox" && ["accepted", "dismissed"].includes(paper.userState)) return false;
      if (libraryFilter === "accepted" && paper.userState !== "accepted") return false;
      if (libraryFilter === "dismissed" && paper.userState !== "dismissed") return false;
      if (libraryFilter === "inbox" && inboxFilter !== "all" && paper.userState !== inboxFilter) return false;
      if (libraryTag==="saved"&&!paper.saved)return false;
      if (libraryTag==="notes"&&!paper.readingNote.trim())return false;
      if (!query) return true;
      return [paper.title, paper.authors, paper.venue,paper.doi,paper.journalDoi,paper.url,paper.preprintUrl,paper.readingNote, paper.summaryZh, paper.summaryEn, paper.whyReadZh, paper.whyReadEn]
        .join(" ").toLocaleLowerCase().includes(query);
    }).sort((first, second) => {
      if (librarySort === "published") return timeValue(second.publishedAt) - timeValue(first.publishedAt) || timeValue(second.discoveredAt) - timeValue(first.discoveredAt);
      if (librarySort === "newest") return timeValue(second.discoveredAt) - timeValue(first.discoveredAt);
      if (librarySort === "quality") return second.qualityScore - first.qualityScore || second.relevanceScore - first.relevanceScore;
      return (qualityStageRank[first.qualityStage || "discovered"] - qualityStageRank[second.qualityStage || "discovered"])
        || stateRank[first.userState] - stateRank[second.userState]
        || second.relevanceScore - first.relevanceScore
        || (first.qualityStage === "recommended" && second.qualityStage === "recommended" ? second.qualityScore - first.qualityScore : 0)
        || timeValue(first.firstShownAt) - timeValue(second.firstShownAt);
    });
  }, [historyPapers, inboxFilter, libraryFilter, librarySearch, librarySort, libraryStageFilter,libraryTag]);
  const liveReading = useLiveRecommendations(activeSpace.id, workspaceReady && !demo && view==="today" && todaySurface==="home" && !todayEdition && !workspaceLoadFailed && navigationIssue!=="space" && !activeSpace.id.startsWith("space-") && !activeSpace.id.startsWith("local-"), isMonitorScanning(monitor?.status) ? monitor?.scanJob?.id || "" : "");
  const taskBriefState=useTaskBrief(activeSpace.id,workspaceReady&&view==='today'&&(todaySurface==='home'||todaySurface==='discovery'&&!demo)&&navigationIssue!=='space'&&!workspaceLoadFailed&&!activeSpace.id.startsWith('space-')&&!activeSpace.id.startsWith('local-'),[monitor?.lastRunAt,liveReading?.lastRunAt].join('|'),demo?undefined:todayEdition);
  const livePapers = liveReading?.jobId && liveReading.jobId !== taskBriefState.brief?.job.id ? liveReading.papers : [];
  const showingLivePapers = livePapers.length > 0;
  const discoveryBrief=todaySurface==="discovery"&&taskBriefState.brief?.job?.trigger!=="legacy"?taskBriefState.brief:null;
  const discoveryBriefOverview=locale==="zh"?discoveryBrief?.summary.overviewZh:discoveryBrief?.summary.overviewEn;
  const editionPublishedAt=taskBriefState.archive?.editions.find(edition=>edition.id===taskBriefState.brief?.snapshotId)?.publishedAt||taskBriefState.brief?.capturedAt;
  const libraryPage=useLibrarySearch<MonitorPaper>({spaceId:activeSpace.id,collection:libraryCollection,enabled:!demo&&view==='library'&&!spaceLinkBlocked&&!workspaceLoadFailed&&!activeSpace.id.startsWith('space-')&&!activeSpace.id.startsWith('local-'),q:librarySearch,filter:libraryFilter,stage:libraryStageFilter,inbox:inboxFilter,sort:librarySort,tag:libraryTag,page:libraryPageNumber,onPage:page=>{setLibraryPageNumber(page);updateWorkspaceHash({libraryPage:page},'push');},
    catalogVersion:monitor?JSON.stringify([monitor.lastRunAt,monitor.historyCounts]):undefined,
    catalogTotal:monitor?.historyCounts?.all,
    refresh:JSON.stringify([libraryRevision,selectedMonitorPaper?.id,selectedMonitorPaper?.feedback,selectedMonitorPaper?.saved,selectedMonitorPaper?.readingStatus,selectedMonitorPaper?.readingNote])});
  usePublicationVersions(activeSpace.id, [
    ...(selectedMonitorPaper ? [selectedMonitorPaper] : []),
    ...(taskBriefState.brief?.records || []), ...(libraryPage.data?.papers || []), ...historyPapers,
  ], view === "paper-detail" ? selectedMonitorPaper?.id : undefined, workspaceReady && !demo && !spaceLinkBlocked && !workspaceLoadFailed && !workspaceEmpty && !isMonitorScanning(monitor?.status), versions => {
    const apply = (paper: MonitorPaper) => {
      const version = versions.get(paper.id);
      return version ? {...paper, ...version} : paper;
    };
    setSelectedMonitorPaper(paper => paper ? apply(paper) : paper);
    setMonitor(current => current ? {...current, papers:current.papers.map(apply),
      historyPapers:current.historyPapers?.map(apply)} : current);
    setLibraryRevision(value => value + 1);
    taskBriefState.reload();
  });
  const visibleLibraryPapers = demo?libraryPapers.slice(0,libraryVisibleCount):libraryPage.data?.papers||[];
  const libraryTotals=libraryPage.countsPending?undefined:libraryPage.data;
  const libraryTotal=demo?libraryPapers.length:libraryTotals?.total;
  const libraryCounts=demo?{...monitor?.historyCounts,total:historyPapers.length}:libraryTotals?.counts;

  const scanIsActive = Boolean(monitor) && (manualScanRequested || isMonitorScanning(monitor?.status));
  const todayDiscoveryState=scanIsActive?"running":monitor?.status==="error"?"error":"idle";
  const effectiveScanStatus: MonitorStatus = manualScanRequested && !isMonitorScanning(monitor?.status) ? "scanning" : monitor?.status || "idle";
  const activeScanJob = monitor?.scanJob && !["ready", "error"].includes(monitor.scanJob.status) ? monitor.scanJob : null;
  const scanNeedsResume = Boolean(!monitoring && activeScanJob && shouldReclaimMonitorLease(monitor));
  const canResumeActiveScan = Boolean(scanNeedsResume && monitor?.analysisBudget?.available !== false);
  const verificationInProgress = Boolean(scanIsActive && activeScanJob?.checkpoint === "verifying_recommendations");
  const analysisBudgetBlocked = monitor?.analysisBudget?.available === false;
  const manualCooldownBlocked = shouldBlockManualMonitorStart(monitor);
  const backgroundAutomationDeferred = Boolean(monitor?.automationDeferred && !scanIsActive);
  const failedScanJob = monitor?.status === "error" ? monitor.scanJob || null : null;
  const failedScanError = failedScanJob?.error || monitor?.error || "";
  const resumeAvailable = Boolean(failedScanJob && (failedScanJob.candidateCount || failedScanJob.reviewedCount || failedScanJob.checkpoint === "retry_pending"));
  const compactScanAvailable = Boolean(!scanIsActive
    && monitor?.analysisBudget?.recommendedMode === "fresh_only"
    && !resumeAvailable);
  const scanProgress = scanDisplayProgress(scanIsActive, monitor?.status === "ready", monitorProgressByStatus[effectiveScanStatus], activeScanJob?.progress);
  const scanProgressLabel = verificationInProgress ? (locale === "zh" ? "核对中" : "Checking") : `${scanProgress}%`;
  const baseScanPhase = scanNeedsResume
    ? (locale === "zh" ? "已保存进度，等待接续" : "Progress saved, waiting to resume")
    : verificationInProgress ? (locale === "zh" ? "正在核对推荐依据" : "Checking recommendation evidence")
    : activeScanJob?.checkpoint === "enriching_abstracts" ? (locale === "zh" ? "补全摘要证据" : "Gathering abstract evidence")
    : manualScanRequested && resumeAvailable ? (locale === "zh" ? "正在检查模型并恢复已保存断点" : "Checking the model and restoring the saved checkpoint")
      : manualScanRequested && !isMonitorScanning(monitor?.status) ? (locale === "zh" ? "正在启动扫描" : "Starting scan")
      : monitorPhaseLabel(scanIsActive ? effectiveScanStatus : monitor?.status, locale);
  const scanPhase = scanIsActive && activeScanJob?.currentSource ? `${baseScanPhase} · ${activeScanJob.currentSource}` : baseScanPhase;
  const scanTrigger = discoveryTriggerLabel(activeScanJob, locale);
  const showTodayScanAction = !scanIsActive || canResumeActiveScan;
  const automaticSearchPaused = monitor?.automation?.userEnabled === false || monitor?.automation?.pauseReason === "model_unavailable";
  // The daily cadence is an explicit opt-in. Older spaces can still start
  // scans on visits, so they must be able to see and turn off that choice.
  const automaticSearchSelected = (monitor?.automation?.userEnabled ?? monitor?.automation?.dailySearchEnabled) === true;
  const legacySearch = automaticSearchSelected && monitor?.automation?.dailySearchEnabled === false;
  const modelHold = monitor?.automation?.pauseReason === "model_unavailable";
  const showTodayDiscoveryStatus = todaySurface === "home" && !demo && !todayEdition && !workspaceLoadFailed && todayDiscoveryState !== "idle";
  const todayScanRestriction = manualCooldownBlocked
    ? (locale === "zh" ? `约 ${monitor?.retryAfterMinutes} 分钟后可再扫描` : `Scan again in about ${monitor?.retryAfterMinutes} min`)
    : analysisBudgetBlocked ? (locale === "zh" ? "今日扫描额度已用完" : "Today's scan allowance is used")
      : !modelAvailable && modelConnectionState !== "checking"
        ? (locale === "zh" ? "连接模型后可手动扫描" : "Connect a model to scan manually") : "";
  const reloadSavedMonitor = useCallback(async () => {
    const spaceId = activeSpace.id;
    if(savedMonitorReadRef.current?.spaceId===spaceId&&!savedMonitorReadRef.current.controller.signal.aborted)return;
    savedMonitorReadRef.current?.controller.abort();
    const controller=new AbortController(),request={spaceId,controller};savedMonitorReadRef.current=request;
    setReloadingMonitor(true);
    try {
      const data = await readSavedJson('/api/monitor?spaceId=' + encodeURIComponent(spaceId),value=>{
        if(!value||typeof value!=='object'||!('monitor' in value)||!value.monitor||typeof value.monitor!=='object')throw new SavedReadError('invalid');
        return (value as {monitor:MonitorState}).monitor;
      },controller.signal,true);
      if (savedMonitorReadRef.current!==request||controller.signal.aborted||paperNetworkSpaceRef.current !== spaceId) return;
      setMonitor(data); setMonitorLoadFailed(false);
      return data;
    } catch(error) {
      if (savedMonitorReadRef.current===request&&!controller.signal.aborted&&paperNetworkSpaceRef.current === spaceId) {
        const failure=savedReadFailure(error);
        if(failure==='access'||failure==='missing')setMonitor(null);
        setMonitorLoadFailed(true);
      }
    } finally {
      if (savedMonitorReadRef.current===request){savedMonitorReadRef.current=null;setReloadingMonitor(false)}
    }
  }, [activeSpace.id,setMonitor]);
  const todayBriefVisible = todaySurface==="home" && Boolean(taskBriefState.brief);
  const retryTodayRead = () => {
    if(!monitor || monitorLoadFailed) void reloadSavedMonitor();
    if(taskBriefState.error) taskBriefState.reload();
  };
  const monitorReadNotice = monitorLoadFailed
      ? <section className="pi-content-loading" role={todayBriefVisible||monitor||reloadingMonitor?"status":"alert"}>
        <strong>{locale === "zh"
          ? reloadingMonitor?"正在重新载入…":todayBriefVisible||monitor?"论文列表暂未更新":"论文暂时未能载入"
          : reloadingMonitor?"Reconnecting…":todayBriefVisible||monitor?"The paper list could not refresh":"Papers could not be loaded"}</strong>
        <button type="button" disabled={reloadingMonitor} onClick={retryTodayRead}>{locale === "zh" ? "重新载入" : "Retry loading"}</button>
      </section>
      : !monitor && !todayBriefVisible
        ? <section className="pi-content-loading" role="status"><strong>{locale === "zh" ? "正在读取已保存的论文…" : "Loading saved papers…"}</strong></section>
        : null;
  const currentRunHasDiscovery = Boolean(activeScanJob && (activeScanJob.discoveredCount > 0
    || activeScanJob.horizonStats?.some((item) => item.candidates !== null)));
  const healthyCoverageCount = !scanIsActive || currentRunHasDiscovery
    ? monitor?.coverage?.filter((source) => source.healthy).length || 0
    : 0;
  const displayScanElapsedSeconds = scanElapsedSeconds <= 3_600 ? scanElapsedSeconds : 0;
  const restoredOldScan = scanElapsedSeconds > 3_600;
  const scanHorizonStats = (["days", "months", "years"] as const).map((horizon) => monitor?.scanJob?.horizonStats?.find((item) => item.horizon === horizon) || {
    horizon,
    status: monitor?.scanJob?.currentHorizon === horizon ? "searching" as const : "pending" as const,
    candidates: null,
    rawCandidates: null,
    newCandidates: null,
    queued: null,
    screened: 0,
  });
  const todayNavigationCount = rankedMonitorPapers.filter(paper => !isReadReference(paper)).length;
  const dailyBriefEntries = useMemo(() => briefPaperEntries(monitor?.dailyBrief?.paperIds, historyPapers), [historyPapers, monitor?.dailyBrief?.paperIds]);
  const excludedReadingIds = readingQueueExclusions(historyPapers);
  const readingQueueKey = JSON.stringify([...excludedReadingIds].sort());
  const currentQuestionReadingIds = (questionReadingIds.spaceId === activeSpace.id && activeSpaceSupportsLearning ? questionReadingIds.ids : []).filter(id => !excludedReadingIds.includes(id));
  const nextBriefEntries = dailyBriefEntries.filter(entry => !excludedReadingIds.includes(entry.paper.id));
  const dailyBriefPapers: MonitorPaper[] = nextBriefEntries.map((entry) => entry.paper);
  const resumePaper: MonitorPaper | null = resumeReading(historyPapers);
  const todayReadingCandidates = [...rankedMonitorPapers, ...historyPapers];
  const briefingPick = todayReadingCandidates.find(paper=>paper.id!==resumePaper?.id
    && paper.qualityStage==="recommended" && isMetropolitanFibrePaper(paper.doi,paper.url));
  const preferredTodayReadings = briefingPick ? [briefingPick,...todayReadingCandidates] : todayReadingCandidates;
  const [featuredReadings,setFeaturedReadings]=useState<{spaceId:string;ids:string[]}>({spaceId:"",ids:[]});
  const featuredReadingIds = [...(featuredReadings.spaceId===activeSpace.id?featuredReadings.ids:[]), ...(resumePaper && monitor && !monitorLoadFailed ? [resumePaper.id] : [])];
  const remainingBrief = remainingBriefEntries(nextBriefEntries, featuredReadingIds);
  const dailySignals = locale === "zh" ? monitor?.dailyBrief?.signalsZh : monitor?.dailyBrief?.signalsEn;
  const runFunnel = scanFunnel(monitor?.scanJob, monitor?.dailyBrief);
  const dailyBriefPaperIds = new Set(monitor?.dailyBrief?.paperIds || []);
  const editionPaperIds = showingLivePapers ? livePapers.map(paper=>paper.id) : taskBriefState.brief?.records.flatMap(record=>record.selected&&record.paperId?[record.paperId]:[])||[];
  const hasPublishedTodayBrief = !demo && Boolean(taskBriefState.brief);
  const shareEditionPapers = hasPublishedTodayBrief && !showingLivePapers && !workspaceLoadFailed ? publishedBriefReading(taskBriefState.brief) : [];
  const additionalTodayPapers: MonitorPaper[] = supplementaryReading(
    hasPublishedTodayBrief ? [...preferredTodayReadings,...dailyBriefPapers] : preferredTodayReadings,
    [...(hasPublishedTodayBrief ? [] : dailyBriefPaperIds), ...editionPaperIds, ...featuredReadingIds],
  );
  const editionReadingCount=demo&&featuredReadings.spaceId===activeSpace.id?featuredReadings.ids.length:editionPaperIds.length;
  const moreReadingCount=Math.max(0,editionReadingCount-3)+(todayEdition?0:additionalTodayPapers.length);
  const todayMoreLabel=locale==="zh"?`更多推荐 · ${moreReadingCount} 篇`:`More reading · ${moreReadingCount}`;
  const todayDiscoveryLabel=locale==="zh"?"发现进度":"Discovery progress";
  const todayDiscoveryHref=workspaceHash({view:"today",space:activeSpace.id,panel:"discovery",todayEdition:todayEdition||undefined,
    focus:!todayEdition&&todayDiscoveryState==="error"?"recovery":undefined});
  const todayScanAvailable=!todayEdition&&!demo&&!workspaceLoadFailed;
  const needsFirstModel=!modelAvailable;
  const awaitingFirstScan=todaySurface==="home"&&todayScanAvailable
    &&!scanIsActive&&!monitor?.scanJob&&!monitor?.lastRunAt&&!hasPublishedTodayBrief&&!showingLivePapers;
  const showCreatedSpace=awaitingFirstScan&&designInvitation===activeSpace.id;
  // A scan with no completed deep reviews can finish without publishing an
  // edition. Keep its status separate from any older, immutable issue.
  const lastScan=monitor?.scanJob;
  const pendingFullReviews=todayScanAvailable&&todaySurface==="home"&&todayDiscoveryState==="idle"
    &&!monitorLoadFailed&&!showingLivePapers&&!taskBriefState.loading&&!taskBriefState.error
    &&lastScan?.status==="ready"&&lastScan.id!==taskBriefState.brief?.job.id
    &&lastScan.deepCompletedCount===0&&lastScan.recommendedCount===0
    ?lastScan.deepDeferredCount||0:0;
  const firstScanDescription=needsFirstModel
    ?(workspaceSession?.mode==="account"||modelCredentialSource
      ?(locale==="zh"?"请检查模型连接。恢复后可手动开始扫描。":"Check your model connection. Start the scan when it’s ready.")
      :(locale==="zh"?"连接 ChatGPT 可使用站点 DeepSeek，无需个人密钥。也可自备密钥。设置完成后手动开始扫描。":"Connect ChatGPT to use the site’s DeepSeek without a personal key, or verify your own key. Start the scan when ready."))
    :(locale==="zh"?"扫描会用模型筛选论文。首篇通过核验后会自动显示。":"Scanning uses your model to review papers. The first verified result will appear here.");
  const todayScanRunning=todayScanAvailable&&!showTodayScanAction;
  const todayScanResumable=todayScanAvailable&&(canResumeActiveScan||resumeAvailable)&&!todayScanRunning;
  const showTodayScanNotice=showTodayDiscoveryStatus
    ?todayDiscoveryState==="error"||canResumeActiveScan:todayScanAvailable&&Boolean(todayScanRestriction);
  const todayScanLabel=todayScanRunning?(locale==="zh"?"扫描进行中":"Scan in progress")
    :todayScanResumable?(locale==="zh"?"从断点继续":"Resume saved scan"):(locale==="zh"?"扫描新文献":"Scan for papers");
  const todayScanHint=todayEdition?(locale==="zh"?"返回最新一期后可扫描":"Return to the latest edition to scan")
    :demo?(locale==="zh"?"演示空间仅供浏览":"Scanning is unavailable in the demo")
    :todayScanRunning?[baseScanPhase,scanTrigger].filter(Boolean).join(" · "):todayScanRestriction||todayScanLabel;
  const nextReadingId = nextReadingPaperId(currentQuestionReadingIds, [...dailyBriefPapers, ...additionalTodayPapers], excludedReadingIds, [selectedMonitorPaper?.id, feedbackReceipt?.spaceId === activeSpace.id ? feedbackReceipt.paper.id : undefined]);
  const pendingActionNotifications = useMemo(() => (monitor?.notifications || []).filter((notification) => ACTION_NOTIFICATION_KINDS.has(notification.kind) && !notification.readAt), [monitor?.notifications]);
  const activityGroups = useMemo(() => {
    const groups = new Map<string, { key: string; primary: ResearchNotification; recovered: boolean }>();
    for (const notification of monitor?.notifications || []) {
      if (ACTION_NOTIFICATION_KINDS.has(notification.kind)) continue;
      const key = activityDay(notification.createdAt) || notification.id;
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { key, primary: notification, recovered: notification.kind === "scan_recovered" });
        continue;
      }
      if (notification.kind === "daily_brief" || existing.primary.kind !== "daily_brief") existing.primary = notification;
      if (notification.kind === "scan_recovered") existing.recovered = true;
    }
    return Array.from(groups.values()).sort((left, right) => right.primary.createdAt.localeCompare(left.primary.createdAt));
  }, [monitor?.notifications]);
  const operationsMaxCandidates = Math.max(1, ...(monitor?.operationsDashboard?.daily || []).map((day) => day.candidates));
  const latestConfirmedImport = useMemo(() => researchImports.find((item) => item.status === "confirmed") || null, [researchImports]);
  const confirmedProfile = latestConfirmedImport?.analysis || null;

  const networkPaperNodes = useMemo(() => buildNetworkPaperNodes(researchMap), [researchMap]);
  const routeMaterialRelationIds = useMemo(()=>new Map(networkPaperNodes
    .filter(node=>selectedThread&&node.trackIds.includes(selectedThread.id))
    .map(node=>[node.paper.canonicalId.toLowerCase(),node.paper.id])),[networkPaperNodes,selectedThread]);
  const monitorReadyLabel = demo ? (locale === "zh" ? "演示样例 · 未执行扫描" : "Demo sample · no scan performed") : monitorScanCompletionLabel(monitor, locale);
  const routeAttention = useMemo(() => selectResearchRouteAttention(researchMap.tracks), [researchMap.tracks]);
  const routeAttentionTrack = useMemo(() => routeAttention
    ? researchMap.tracks.find((track) => track.id === routeAttention.trackId) || null
    : null, [researchMap.tracks, routeAttention]);
  const selectedThreadChanges = useMemo(() => {
    if (!selectedThread) return [];
    return (monitor?.mapChanges || []).filter((change) => change.trackTitleZh === selectedThread.titleZh
      || change.trackTitleEn === selectedThread.titleEn).slice(0, 5);
  }, [monitor?.mapChanges, selectedThread]);
  const rankedResearchNetworkCandidates = useMemo(() => {
    const originIds = paperNetworkOriginCanonicalIds.length
      ? paperNetworkOriginCanonicalIds
      : researchNetworkSeeds.map((seed) => seed.canonicalId);
    const visible = researchNetworkCandidates.filter((candidate) => researchNetworkDecisions[candidate.canonicalId] !== "dismissed");
    return selectMultiOriginCandidates(visible, originIds, multiOriginIntent, 36);
  }, [multiOriginIntent, paperNetworkOriginCanonicalIds, researchNetworkCandidates, researchNetworkDecisions, researchNetworkSeeds]);
  const externalNetworkPaperNodes = useMemo(() => {
    return buildExternalNetworkPaperNodes(researchMap, rankedResearchNetworkCandidates);
  }, [rankedResearchNetworkCandidates, researchMap]);
  const allNetworkPaperNodes = useMemo(
    () => Array.from(new Map([...networkPaperNodes, ...externalNetworkPaperNodes].map((node) => [node.paper.canonicalId, node])).values()),
    [externalNetworkPaperNodes, networkPaperNodes],
  );
  const eligibleNetworkPaperNodes = useMemo(
    () => allNetworkPaperNodes.filter((node) => paperNetworkTrackId === "all" || node.trackIds.includes(paperNetworkTrackId)),
    [allNetworkPaperNodes, paperNetworkTrackId],
  );
  const explicitNetworkOriginNodes = useMemo(() => {
    const nodeByCanonicalId = new Map(eligibleNetworkPaperNodes.map((node) => [node.paper.canonicalId, node]));
    return paperNetworkOriginCanonicalIds.map((canonicalId) => nodeByCanonicalId.get(canonicalId))
      .filter((node): node is NetworkPaperNode => Boolean(node)).slice(0, 3);
  }, [eligibleNetworkPaperNodes, paperNetworkOriginCanonicalIds]);
  const effectiveNetworkOriginNodes = useMemo(() => {
    if (explicitNetworkOriginNodes.length) return explicitNetworkOriginNodes;
    const strongest = [...eligibleNetworkPaperNodes].sort((left, right) => right.paper.citationCount - left.paper.citationCount)[0];
    return strongest ? [strongest] : [];
  }, [eligibleNetworkPaperNodes, explicitNetworkOriginNodes]);
  const effectiveNetworkOriginIds = useMemo(() => effectiveNetworkOriginNodes.map((node) => node.paper.id), [effectiveNetworkOriginNodes]);
  const graphDeskOrigin = effectiveNetworkOriginNodes[0];
  const graphDeskPaper = (node: NetworkPaperNode): GraphDeskPaper => {
    const links = researchMap.paperEdges.filter(e => e.kind !== "semantic" && graphDeskOrigin && ((e.sourcePaperId === graphDeskOrigin.paper.id && e.targetPaperId === node.paper.id) || (e.targetPaperId === graphDeskOrigin.paper.id && e.sourcePaperId === node.paper.id)));
    const direct = links.filter(isDatabaseVerifiedCitationEdge);
    const external = node.external?.relations.filter(r=>r.seedCanonicalId===graphDeskOrigin?.paper.canonicalId) || [];
    const relations = [
      ...direct.map(e => `${e.sourcePaperId === graphDeskOrigin?.paper.id ? (locale === "zh" ? "起点引用本文" : "Cited by starting paper") : (locale === "zh" ? "本文引用起点" : "Cites starting paper")} · ${e.evidenceSource}`),
      ...links.filter(e=>e.kind === "similarity" && e.relationKind === "bibliographic_coupling").map(()=>locale === "zh" ? "共享参考文献" : "Shared references"),
      ...external.map(r=>`${r.kind === "reference" ? (locale === "zh" ? "起点引用本文" : "Cited by starting paper") : r.kind === "citation" ? (locale === "zh" ? "本文引用起点" : "Cites starting paper") : (locale === "zh" ? "来源推荐线索 · 尚未确认引用" : "Provider recommendation · citation unconfirmed")} · ${r.evidenceSource}`),
    ];
    return {id:node.paper.id,canonicalId:node.paper.canonicalId,title:node.paper.title,authors:node.paper.authors,url:node.paper.url,year:researchPaperYear(node.paper),external:Boolean(node.external),abstractText:node.external?.abstractText || "",relations:[...new Set(relations)],direct:Boolean(direct.length || external.some(r=>r.kind!=="recommendation"))};
  };
  const graphDeskOrigins = eligibleNetworkPaperNodes.filter(n=>!n.external).map(graphDeskPaper);
  const graphDeskPapers = allNetworkPaperNodes.filter(n=>n.paper.canonicalId!==graphDeskOrigin?.paper.canonicalId).map(graphDeskPaper).filter(p=>p.relations.length>0);
  const effectiveNetworkOriginCanonicalIds = useMemo(() => effectiveNetworkOriginNodes.map((node) => node.paper.canonicalId), [effectiveNetworkOriginNodes]);
  const researchNetworkIsPartial = Boolean(researchNetworkResponse && (researchNetworkResponse.externalUnavailable
    || Object.values(researchNetworkResponse.sourceStatus).some((status) => status === "partial" || status === "unavailable")));
  const selectedNetworkNode = useMemo(
    () => allNetworkPaperNodes.find((node) => node.paper.id === selectedNetworkPaperId) || null,
    [allNetworkPaperNodes, selectedNetworkPaperId],
  );
  const showNetworkPaperDrawer = Boolean(selectedNetworkNode && paperNetworkMode === "similarity");
  const externalResearchNetworkEdges = useMemo(
    () => externalNetworkEdges(allNetworkPaperNodes, externalNetworkPaperNodes, researchNetworkSimilarityEdges),
    [allNetworkPaperNodes, externalNetworkPaperNodes, researchNetworkSimilarityEdges],
  );
  const selectedNetworkRelations = useMemo(
    () => selectedNetworkNode ? [...researchMap.paperEdges, ...externalResearchNetworkEdges]
      .filter((edge) => edge.sourcePaperId === selectedNetworkNode.paper.id || edge.targetPaperId === selectedNetworkNode.paper.id)
      .sort((left, right) => right.confidence - left.confidence) : [],
    [externalResearchNetworkEdges, researchMap.paperEdges, selectedNetworkNode],
  );
  const selectedModeNetworkRelations = useMemo(() => selectedNetworkRelations.filter(edge=>edge.kind !== "semantic").filter((edge) => paperNetworkMode === "citations"
    ? isDatabaseVerifiedCitationEdge(edge)
    : paperNetworkMode === "similarity" && edge.kind === "similarity" && edge.relationKind === "bibliographic_coupling").slice(0, 6), [paperNetworkMode, selectedNetworkRelations]);
  const selectedVerifiableOneHopCount = useMemo(() => selectedNetworkNode
    ? new Set(selectVerifiableOneHopEdges(selectedNetworkRelations, selectedNetworkNode.paper.id).map(paperNetworkEdgeKey)).size
    : 0, [selectedNetworkNode, selectedNetworkRelations]);
  const networkDiscoveryNodesByTab = useMemo(() => {
    const originIds = new Set(effectiveNetworkOriginIds);
    const citationEdges = researchMap.paperEdges.filter(isDatabaseVerifiedCitationEdge);
    const similarityEvidenceEdges = [...researchMap.paperEdges, ...externalResearchNetworkEdges]
      .filter(isVerifiableSimilarityNeighborEdge);
    const strictJointIntent = paperNetworkScope === "multi-seed" && multiOriginIntent !== "union" && originIds.size >= 2;
    const hasJointEvidence = (node: NetworkPaperNode) => originIds.has(node.paper.id) || new Set(Array.from(originIds).filter((originId) => similarityEvidenceEdges.some((edge) => (edge.sourcePaperId === originId && edge.targetPaperId === node.paper.id) || (edge.targetPaperId === originId && edge.sourcePaperId === node.paper.id)))).size >= 2;
    const matchesInternalLineage = (node: NetworkPaperNode, tab: PaperDiscoveryTab) => {
      if (tab === "similar") return true;
      if (tab === "prior") return citationEdges.some((edge) => originIds.has(edge.sourcePaperId) && edge.targetPaperId === node.paper.id);
      return citationEdges.some((edge) => originIds.has(edge.targetPaperId) && edge.sourcePaperId === node.paper.id);
    };
    const result = { similar: [] as NetworkPaperNode[], prior: [] as NetworkPaperNode[], derivative: [] as NetworkPaperNode[] };
    for (const tab of ["similar", "prior", "derivative"] as PaperDiscoveryTab[]) {
      result[tab] = eligibleNetworkPaperNodes.filter((node) => (!strictJointIntent || hasJointEvidence(node))
        && (node.external ? candidateBelongsToTab(node.external, tab) : matchesInternalLineage(node, tab)))
        .sort((left, right) => Number(Boolean(right.external)) - Number(Boolean(left.external))
          || (right.external?.score || 0) - (left.external?.score || 0)
          || right.paper.citationCount - left.paper.citationCount);
    }
    return result;
  }, [effectiveNetworkOriginIds, eligibleNetworkPaperNodes, externalResearchNetworkEdges, multiOriginIntent, paperNetworkScope, researchMap.paperEdges]);
  const networkDiscoveryNodes = networkDiscoveryNodesByTab[paperDiscoveryTab];
  const paperNetworkContext = useMemo(() => {
    if (paperNetworkMode === "citations") return {
      title: locale === "zh" ? "箭头表示知识流向" : "Arrows show knowledge flow",
      body: locale === "zh" ? "被引工作 → 后续引用它的工作" : "cited work → later work that cites it",
    };
    if (paperNetworkScope === "multi-seed") return {
      title: multiOriginIntent === "shared"
        ? (locale === "zh" ? "共同邻居" : "Shared neighbors")
        : multiOriginIntent === "bridge" ? (locale === "zh" ? "跨域桥接" : "Cross-domain bridges") : (locale === "zh" ? "分别探索" : "Explore each origin"),
      body: multiOriginIntent === "shared"
        ? (locale === "zh" ? "仅展示与至少 2 个当前起点分别存在独立关系证据的候选；没有证据时不会退回并集。" : "Only candidates with independent relation evidence to at least two active origins are shown; no union fallback is used.")
        : multiOriginIntent === "bridge"
          ? (locale === "zh" ? "仅在至少 2 个当前起点都有独立关系证据时，突出真正的跨域桥接工作。" : "Bridge papers require independent relation evidence to at least two active origins.")
          : (locale === "zh" ? "为每个种子保留公平配额，便于比较各自独有邻域。" : "Preserving a fair quota around each origin for comparison."),
    };
    if (paperNetworkScope === "one-hop") return {
      title: locale === "zh" ? `${selectedVerifiableOneHopCount} 条可核验一跳关系` : `${selectedVerifiableOneHopCount} verifiable one-hop relations`,
      body: locale === "zh" ? "只保留文献耦合或数据库核验的引用发现关系；没有加入推荐发现线索或 Pi 推断关系。" : "Only bibliographic coupling or database-verified citation discovery remains; recommendation leads and Pi inferences are not included.",
    };
    return {
      title: locale === "zh" ? "点击只查看，不会改变图谱" : "Select to inspect without changing the graph",
      body: locale === "zh" ? "需要缩小范围时，再单独使用“聚焦邻域”；相似图不显示引用箭头。" : "Use Focus neighborhood only when needed; citation arrows stay out of the similarity map.",
    };
  }, [locale, multiOriginIntent, paperNetworkMode, paperNetworkScope, selectedVerifiableOneHopCount]);

  function resetResearchNetworkExpansion(originCanonicalIds: string[] = [], spaceId = paperNetworkSpaceRef.current) {
    researchNetworkContextRef.current = {
      version: researchNetworkContextRef.current.version + 1,
      spaceId,
      originKey: researchNetworkOriginKey(originCanonicalIds),
    };
    researchNetworkExpandRequestRef.current += 1;
    researchNetworkDecisionRequestsRef.current.clear();
    setResearchNetworkSeeds([]);
    setResearchNetworkCandidates([]);
    setResearchNetworkSimilarityEdges([]);
    setResearchNetworkResponse(null);
    setResearchNetworkDecisions({});
    setResearchNetworkLoading(false);
    setResearchNetworkError("");
  }

  function setSingleNetworkOrigin(node: NetworkPaperNode) {
    resetResearchNetworkExpansion([node.paper.canonicalId]);
    setPaperNetworkOriginCanonicalIds([node.paper.canonicalId]);
    setPaperNetworkMode("similarity");
    setPaperDiscoveryTab("similar");
    setSelectedNetworkPaperId(node.paper.id);
    setPaperNetworkScope("all");
  }

  function focusRouteGraphPaper(node:NetworkPaperNode, mode?:"similarity"|"citations") {
    if(effectiveNetworkOriginNodes[0]?.paper.canonicalId!==node.paper.canonicalId) {
      resetResearchNetworkExpansion([node.paper.canonicalId]);
      setPaperNetworkOriginCanonicalIds([node.paper.canonicalId]);
    }
    setSelectedNetworkPaperId(node.paper.id);
    setLibraryViewState(current=>({...current,neighbor:undefined}));
    if(mode){
      setPaperNetworkMode(mode);
      setPaperNetworkScope("all");
      if(routeBrowseTrack)setPaperNetworkTrackId(routeBrowseTrack.id);
    }
    updateWorkspaceHash({graphFocus:node.paper.id,libraryNeighbor:undefined,
      ...(mode?{graphMode:mode,graphScope:undefined,graphTrack:routeBrowseTrack?.id}:{}),
    },"push");
  }

  function addMultiNetworkOrigin(node: NetworkPaperNode) {
    const baseCanonicalIds = explicitNetworkOriginNodes.length
      ? explicitNetworkOriginNodes.map((origin) => origin.paper.canonicalId)
      : effectiveNetworkOriginNodes.map((origin) => origin.paper.canonicalId);
    const nextCanonicalIds = Array.from(new Set([...baseCanonicalIds, node.paper.canonicalId])).slice(0, 3);
    resetResearchNetworkExpansion(nextCanonicalIds);
    setPaperNetworkOriginCanonicalIds(nextCanonicalIds);
    setPaperNetworkMode("similarity");
    setPaperDiscoveryTab("similar");
    setMultiOriginIntent("shared");
    setSelectedNetworkPaperId(null);
    setPaperNetworkScope("multi-seed");
  }

  function removeNetworkOrigin(canonicalId: string) {
    const remainingCanonicalIds = paperNetworkOriginCanonicalIds.filter((id) => id !== canonicalId);
    resetResearchNetworkExpansion(remainingCanonicalIds);
    setPaperNetworkOriginCanonicalIds(remainingCanonicalIds);
    if (remainingCanonicalIds.length < 2 && paperNetworkScope === "multi-seed") {
      const remaining = eligibleNetworkPaperNodes.find((node) => node.paper.canonicalId === remainingCanonicalIds[0]);
      setSelectedNetworkPaperId(remaining?.paper.id || null);
      setPaperNetworkScope(remaining ? "one-hop" : "all");
    } else if (selectedNetworkNode?.paper.canonicalId === canonicalId) {
      setSelectedNetworkPaperId(null);
      if (paperNetworkScope === "one-hop") setPaperNetworkScope("all");
    }
  }

  async function expandResearchNetwork(originCanonicalIds = effectiveNetworkOriginNodes.map((node) => node.paper.canonicalId), force = false, preserveMode = false) {
    const origins = Array.from(new Set(originCanonicalIds)).filter(Boolean).slice(0, 3);
    if (!origins.length) return;
    const spaceId = paperNetworkSpaceRef.current;
    const originKey = researchNetworkOriginKey(origins);
    if (researchNetworkContextRef.current.spaceId !== spaceId || researchNetworkContextRef.current.originKey !== originKey) {
      resetResearchNetworkExpansion(origins, spaceId);
    }
    const contextVersion = researchNetworkContextRef.current.version;
    const requestId = ++researchNetworkExpandRequestRef.current;
    const requestIsCurrent = () => researchNetworkExpandRequestRef.current === requestId
      && researchNetworkContextRef.current.version === contextVersion
      && researchNetworkContextRef.current.spaceId === spaceId
      && researchNetworkContextRef.current.originKey === originKey
      && paperNetworkSpaceRef.current === spaceId;
    setResearchNetworkLoading(true);
    setResearchNetworkResponse(null);
    setResearchNetworkError("");
    if (!preserveMode) setPaperNetworkMode("similarity");
    setPaperDiscoveryTab("similar");
    setPaperNetworkOriginCanonicalIds(origins);
    setPaperNetworkScope(origins.length >= 2 ? "multi-seed" : "all");
    try {
      const response = await fetch("/api/research-network", {
        method: "POST",
        signal: AbortSignal.timeout(120_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "expand", spaceId, originCanonicalIds: origins, limit: 36, force }),
      });
      const data = await response.json() as unknown;
      if (isResearchNetworkExpandResponse(data)) {
        if (!requestIsCurrent()) return;
        if (!response.ok && data.status === "rate_limited") {
          setResearchNetworkResponse(data);
          if (data.candidates.length) {
            setResearchNetworkSeeds(data.seeds);
            setResearchNetworkCandidates(data.candidates);
            setResearchNetworkSimilarityEdges(data.similarityEdges);
          }
          return;
        }
        setResearchNetworkSeeds(data.seeds);
        setResearchNetworkCandidates(data.candidates);
        setResearchNetworkSimilarityEdges(data.similarityEdges);
        setResearchNetworkResponse(data);
        setResearchNetworkDecisions({});
        return;
      }
      const errorMessage = data && typeof data === "object" && "error" in data && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error : "research network unavailable";
      throw new Error(errorMessage);
    } catch {
      if (requestIsCurrent()) setResearchNetworkError(locale === "zh"
        ? "本次外部发现未能完成，现有图谱没有变化；请稍后再试。"
        : "External discovery could not complete. The current map is unchanged; please try again later.");
    } finally {
      if (requestIsCurrent()) setResearchNetworkLoading(false);
    }
  }

  async function generateResearchNetworkFrom(node: NetworkPaperNode) {
    setSingleNetworkOrigin(node);
    await expandResearchNetwork([node.paper.canonicalId], true);
  }

  async function decideResearchNetworkCandidate(candidate: ResearchNetworkCandidate, action: "accept" | "dismiss") {
    if (researchNetworkDecisions[candidate.canonicalId] === "saving") return;
    const spaceId = paperNetworkSpaceRef.current;
    const contextVersion = researchNetworkContextRef.current.version;
    const requestId = ++researchNetworkDecisionSequenceRef.current;
    researchNetworkDecisionRequestsRef.current.set(candidate.canonicalId, requestId);
    const requestIsCurrent = () => researchNetworkDecisionRequestsRef.current.get(candidate.canonicalId) === requestId
      && researchNetworkContextRef.current.version === contextVersion
      && researchNetworkContextRef.current.spaceId === spaceId
      && paperNetworkSpaceRef.current === spaceId;
    setResearchNetworkDecisions((current) => ({ ...current, [candidate.canonicalId]: "saving" }));
    setResearchNetworkError("");
    try {
      const response = await fetch("/api/research-network", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, candidateId: candidate.id, action }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || "candidate decision failed");
      if (!requestIsCurrent()) return;
      setResearchNetworkDecisions((current) => ({ ...current, [candidate.canonicalId]: action === "accept" ? "accepted" : "dismissed" }));
      if (action === "accept") {
        try {
          const nextMap = await readResearchMapState(spaceId);
          if (requestIsCurrent()) {
            setResearchMap(nextMap);
            setResearchNetworkCandidates((current) => current.filter((item) => item.id !== candidate.id));
          }
        } catch {
          // The accepted paper remains durable; the next map visit retries the read.
        }
      }
      if (requestIsCurrent() && action === "dismiss" && selectedNetworkNode?.paper.canonicalId === candidate.canonicalId) setSelectedNetworkPaperId(null);
    } catch (error) {
      if (requestIsCurrent()) {
        setResearchNetworkDecisions((current) => { const next = { ...current }; delete next[candidate.canonicalId]; return next; });
        setResearchNetworkError(error instanceof Error ? error.message : "candidate decision failed");
      }
    }
  }

  useEffect(() => {
    if (paperNetworkScope !== "multi-seed" || explicitNetworkOriginNodes.length >= 2) return;
    const fallback = explicitNetworkOriginNodes[0] || effectiveNetworkOriginNodes[0];
    const timer = window.setTimeout(() => {
      setSelectedNetworkPaperId(fallback?.paper.id || null);
      setPaperNetworkScope(fallback ? "one-hop" : "all");
    }, 0);
    return () => window.clearTimeout(timer);
  }, [effectiveNetworkOriginNodes, explicitNetworkOriginNodes, paperNetworkScope, setPaperNetworkScope, setSelectedNetworkPaperId]);

  useEffect(() => {
    let cancelled=false;
    const abort=new AbortController();
    const hydrationTimer = window.setTimeout(() => {
      let savedLocale:string|null=null;
      try{savedLocale = window.localStorage.getItem(demo ? "pi-demo-locale" : "pi-locale")}catch{/* Server identity works without local storage. */}
      const previewLocale=demo ? new URL(window.location.href).searchParams.get("lang") : null;
      if (previewLocale==="zh" || previewLocale==="en") applyLocale(previewLocale);
      else if (savedLocale === "en" || savedLocale === "zh") applyLocale(savedLocale);
    }, 0);

    (startup ? Promise.resolve(startup) : readWorkspaceStartup(demo, abort.signal))
      .then(({session, data}) => {
        if(cancelled)return;
        if(session?.signedOut){window.location.replace("/signed-out");return}
        setWorkspaceSession(session);
        setSpaces(data.spaces);setDeletedSpaces(data.deletedSpaces||[]);setSpaceDeletionEnabled(Boolean(data.deletionAvailable));setWorkspaceEmpty(!data.spaces.length);setWorkspaceReady(true);
        if (data.spaces?.length) {
          let savedSpace:string|null=null;
          try{savedSpace=window.localStorage.getItem(demo ? "pi-demo-active-space" : "pi-active-space")}catch{/* Keep owned server spaces accessible. */}
          const initialLocation=readWorkspaceLocation(window.location.hash);
          const requestedSpace=initialLocation.space;
          // Start the confirmed destination and all its filters together.
          // A transient Today view would request an unrelated brief and resume card.
          if(data.spaces.some(space=>space.id===requestedSpace)){
            if(initialLocation.view === "paper-detail") setView("paper-detail");
            if(initialLocation.view === "library"){
              restoreLibraryLocation(initialLocation);
              setView("library");
            }
          }
          if(requestedSpace&&!data.spaces.some(space=>space.id===requestedSpace)){
            setRequestedLocation(initialLocation);
            setNavigationIssue("space");
          }
          setActiveSpaceId(data.spaces.find(space=>space.id===requestedSpace)?.id||data.spaces.find(space=>space.id===savedSpace)?.id||data.spaces[0].id);
          const workspaceParams=new URLSearchParams(window.location.search);
          if(requestedSpace&&!data.spaces.some(space=>space.id===requestedSpace)){
            setLinkRecoveryOpen(!demo&&workspaceParams.get('workspace-access')==='1');
          }
          else if(!demo&&workspaceParams.get('workspace-access')==='1'){setSpaceSection('identity');setSpaceDialog(true)}
          else if(!demo&&workspaceParams.get('space-template')==='quantum-experiments'){setSpaceSection('new');setSpaceDialog(true)}
        }
        // Loading a saved workspace must never run an inference. Report the
        // issuer supplied with the directory until the user tests or uses it.
        const credentialPresent = Boolean(data.modelConfigured);
        setModelConnectionState(credentialPresent ? "configured" : "unconfigured");
        setConnectedModel(data.model || null);
        setModelCredentialSource(data.modelCredentialSource || null);
        if (credentialPresent&&data.provider){setModelKeyProvider(data.provider);setSavedProvider(data.provider)}
      })
      .catch(() => {
        if(cancelled)return;
        setSpaces(fallbackSpaces);
        setWorkspaceLoadFailed(true);
        setModelConnectionState("unavailable");
      });

    return () => {cancelled=true;abort.abort();window.clearTimeout(hydrationTimer)};
  }, [demo,startup,restoreLibraryLocation]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

  useEffect(() => {
    window.addEventListener("popstate", requestLocationRestore);
    window.addEventListener("hashchange", requestLocationRestore);
    return () => { window.removeEventListener("popstate", requestLocationRestore); window.removeEventListener("hashchange", requestLocationRestore); };
  }, [requestLocationRestore]);

  useEffect(() => {
    const restore = () => {
    let hash = window.location.hash;
    const key = activeSpace.id + hash;
    if (restoredLocationRef.current === key || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let location = readWorkspaceLocation(hash);
    if (location.space && location.space !== activeSpace.id) {
      restoredLocationRef.current = "";
      setRequestedLocation(location);
      setNavigationIssue("space");
      return;
    }
    if (location.view === 'memory' && new URLSearchParams(hash.split('?')[1]).get('section') === 'insights') {
      hash = workspaceHash({...location,space:activeSpace.id,tab:undefined});
      window.history.replaceState(window.history.state,'',hash);
    } else if (location.view === 'threads' && location.graph && location.graphSurface === 'routes' && (!location.graphMode || location.graphMode === 'materials')) {
      const target = location.graphTrack || researchMap.tracks.find(item=>item.papers.some(paper=>paper.id===location.graphFocus))?.id || researchMap.tracks[0]?.id;
      if (!target && (mapLoading || mapReadSpaceId !== activeSpace.id)) return;
      location = target ? {view:'thread-detail',id:target,tab:'evidence',space:activeSpace.id,...routeMaterialLocation(location)} : {view:'threads',space:activeSpace.id};
      hash = workspaceHash(location);
      window.history.replaceState(window.history.state,'',hash);
    } else if (location.graphMode === 'path') {
      location = {...location,graphMode:'citations'};
      hash = workspaceHash(location);
      window.history.replaceState(window.history.state,'',hash);
    } else if (location.view==='thread-detail'&&location.tab==='evidence'&&(location.libraryQuery||location.libraryPage||location.libraryScope)) {
      location={...location,materialQuery:location.materialQuery||location.libraryQuery,materialPage:location.materialPage||location.libraryPage,
        materialGroup:location.materialGroup||(location.libraryScope==='all'?'library':undefined),libraryQuery:undefined,libraryPage:undefined,libraryScope:undefined};
      hash=workspaceHash(location);
      window.history.replaceState(window.history.state,'',hash);
    }
    if(location.view==="threads"&&location.graph==="all"&&location.graphSurface!=="routes"&&!location.libraryFocus){
      location=location.returnTo&&location.graphFrom==="library"?readWorkspaceLocation(location.returnTo):{
        view:"library",space:activeSpace.id,track:location.graphCompareTrack,libraryQuery:location.libraryQuery,libraryPage:location.libraryPage,
      };
      hash=workspaceHash(location);
      window.history.replaceState(window.history.state,"",hash);
    } else if(location.view==="thread-detail"&&location.tab==="evidence"&&location.materialGroup==="library"){
      const origin=workspaceHash({...location,space:activeSpace.id,materialGroup:undefined,materialQuery:undefined,materialPage:undefined});
      location={view:"library",space:activeSpace.id,track:location.id,libraryCollection:location.id,from:"thread-detail",
        libraryQuery:location.materialQuery,libraryPage:location.materialPage,returnTo:origin};
      hash=workspaceHash(location);
      window.history.replaceState(window.history.state,"",hash);
    }
    const track = researchMap.tracks.find(item => item.id === (location.view === "thread-detail" ? location.id : location.track));
    if (location.view === "thread-detail" && !track) { setView("threads"); if (!mapLoading && mapReadSpaceId === activeSpace.id) { setRequestedLocation(location); setNavigationIssue("missing"); } return; }
    setNavigationIssue(null);
    if (location.view === 'learn') setComparisonPractice(location.workbookId && location.track ? location : null);
    else if (location.view === 'paper-detail' && location.from === 'learn') {
      const practice = location.returnTo ? readWorkspaceLocation(location.returnTo) : null;
      setComparisonPractice(practice?.view === 'learn' && practice.space === activeSpace.id && practice.workbookId && practice.track ? practice : null);
    }
    if (location.view === 'learn') {
      const routeOrigin=!location.workbookId&&location.from==="thread-detail"?location.returnTo:undefined;
      setRouteLearningOrigin(routeOrigin);
      if(routeOrigin)setLearningPlannerOpen(true);
      if(!location.workbookId&&location.track){
        const intent=learningIntentRef.current;
        const target=track?(locale==="zh"?track.titleZh:track.titleEn):intent?.spaceId===activeSpace.id&&intent.trackId===location.track?intent.target:"";
        learningIntentRef.current={spaceId:activeSpace.id,trackId:location.track,target};
        setLearningTargetTrackId(location.track);
        setLearningTarget(target);
      }
    }
    if (!location.space) { hash = workspaceHash({ ...location, space: activeSpace.id }); window.history.replaceState(null, "", hash); }
    restoredLocationRef.current = activeSpace.id + hash;
    if (track) setSelectedThread(track);
    if (location.step && location.path) setLearningBrowseSelection({ scope: `${activeSpace.id}:${location.path}`, stepId: location.step });
    else if (location.view === "learn") setLearningBrowseSelection(null);
    updateResearchRouteTab(resolveResearchRouteTab(location.tab));
    setRouteFocus(location.routeFocus);
    if(location.view==="thread-detail"&&location.id){
      setMaterialLocation(routeMaterialLocation(location));
      writeSessionDraft(routeMaterialsKey(location.id),"",hash);
    }
    if(location.view==="threads"&&!location.graph) restoreRouteListFilter(location.routeQuery);
    setPaperPanel(location.paperPanel||"reading");
    setRecoveryFocusRequested(location.focus === "recovery");
    if(location.view==='memory')restoreMemoryView({...location,space:activeSpace.id});
    if(location.view==='library'||location.view==='thread-detail'||location.view==='threads'&&Boolean(location.graph))setLibraryViewState({query:location.libraryQuery||'',scope:location.libraryScope||'related',page:location.libraryPage||1,focusId:location.libraryFocus||'',secondId:location.graphSecond,neighbor:location.libraryNeighbor,display:location.libraryDisplay});
    if(location.view==='library')restoreLibraryLocation({...location,space:activeSpace.id});
    if (location.graph) { setResearchMapMode("papers"); setLibraryGraphPaperId(location.graph === "all" ? "" : location.graph); setGraphReturnView(location.graphFrom || "threads");restorePaperNetworkNavigation(location);setGraphDetailsOpen(false); }
    else if (location.view === "threads") {setResearchMapMode("directions");setSelectedNetworkPaperId(null);}
    const returnLocation=location.returnTo?readWorkspaceLocation(location.returnTo):null;
    const libraryOrigin=location.view==="library"?location:returnLocation?.view==="library"?returnLocation:returnLocation?.view==="workbook"&&returnLocation.returnTo?readWorkspaceLocation(returnLocation.returnTo):null;
    if(libraryOrigin?.view==="library"&&libraryOrigin.space===activeSpace.id)setLibraryComparisonScope({spaceId:activeSpace.id,trackId:libraryOrigin.track||""});
    const comparisonLocation = location.view === "workbook" ? location : location.view === "paper-detail" && location.from === "workbook" && location.returnTo ? readWorkspaceLocation(location.returnTo) : null;
    if (comparisonLocation?.view === "workbook" && loadedWorkbookRef.current !== `${activeSpace.id}:${comparisonLocation.id}:${comparisonLocation.workbookId || ''}`) {
      loadedWorkbookRef.current = '';
      setWorkbookVersionId(comparisonLocation.workbookId || "");
      if (comparisonLocation.workbookId) setWorkbookTask(undefined);
      else setWorkbookTask(readComparisonInput(comparisonInputKey(user.userId,activeSpace.id,comparisonLocation.id!),activeSpace.id));
    }
    if (location.view === "workbook") { setWorkbookTrackId(location.id!); setWorkbookReturnView(location.from || "threads");setWorkbookViewState({panel:location.workbookPanel||'evidence',focus:location.workbookFocus||'',dimension:location.workbookDimension||''}); }
    const restoreScroll = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      // The inspector owns its original trigger and scroll position on close.
      if(inspectorReturnHash.current!==hash&&!(location.view==='workbook'&&(!location.workbookPanel||location.workbookPanel==='evidence')&&location.workbookDimension)&&!(location.view==='memory'&&location.memoryFocus)&&!(location.view==="today"&&location.panel==="reading"&&!navigationScroll.current.has(hash))&&!location.routeFocus)window.scrollTo({ top: navigationScroll.current.get(hash) || 0, behavior: "auto" });
    }));
    if(location.view==="today"&&location.panel==="reading"&&!navigationScroll.current.has(hash))requestAnimationFrame(()=>requestAnimationFrame(()=>{
      document.querySelector("#today-recommendations, .pi-today-legacy-brief")
        ?.scrollIntoView({block:"start"});
    }));
    if (location.view === "today" || location.from === "today") restoreTodaySurface(location.panel);
    if (location.view === "today") setTodayEdition(location.todayEdition||"");
    if (location.view !== "paper-detail") { setView(location.view); restoreScroll(); return; }
    setPaperReturnView(location.from || "today");
    setWorkbookPaperFocus(location.readingFocus || "");
    if(view==="paper-detail"&&selectedMonitorPaper?.id===location.id){restoreScroll();return;}
    const abort = new AbortController();
    let completed = false, disposed = false;
    const isTarget = () => !disposed && window.location.hash === hash && activeSpace.id === paperNetworkSpaceRef.current;
    if (location.from === "workbook" && location.track) setWorkbookTrackId(location.track);
    const record = readSavedPaper<MonitorPaper>(activeSpace.id, location.id!, abort.signal);
    // A paper link already names a confirmed workspace. Overlap just the
    // public code with this read. Only a matching record can load its text.
    let prepared: PaperReadingModule | undefined;
    if (!document.hidden && isTarget()) {
      void loadPaperReading().then(module => { prepared = module; }).catch(() => { /* The reader boundary handles a failed import. */ });
    }
    record.then(paper => {
        const targetId = paper.id;
        if (!isTarget() || abort.signal.aborted) return;
        if (targetId !== location.id) {
          // A merged record can still be reached through its old link.
          hash = workspaceHash({ ...location, id: targetId });
          window.history.replaceState(window.history.state, "", hash);
          restoredLocationRef.current = activeSpace.id + hash;
        }
        completed = true;
        setNoteSaveError(""); setNoteDraftUnavailable(false); setShowNoteRecovery(false);
        // Use an already resolved component without suspending. Never
        // switch the component under a reader that has already mounted.
        if (prepared) setReadingModule(prepared);
        setSelectedMonitorPaper(paper); setPaperNoteDraft(paper.readingNote || "");
        setView("paper-detail"); restoreScroll();
      }).catch(() => {
        if (!isTarget()) return;
        completed = true;
        setView(location.from === "paper-detail" ? "today" : location.from || "today");
        setRequestedLocation(location); setNavigationIssue("paper");
      });
    return () => {
      disposed = true;
      abort.abort();
      if (!completed && restoredLocationRef.current === activeSpace.id + hash) restoredLocationRef.current = "";
    };
    };
    let cleanup: (() => void) | undefined;
    const frame = requestAnimationFrame(() => { cleanup = restore(); });
    return () => { cancelAnimationFrame(frame); cleanup?.(); };
  }, [activeSpace.id, researchMap.tracks, mapLoading, mapReadSpaceId, navigationRevision, locale, selectedMonitorPaper?.id, view, navigationScroll, inspectorReturnHash, restoredLocationRef, restorePaperNetworkNavigation, restoreLibraryLocation, restoreMemoryView, setSelectedNetworkPaperId, restoreRouteListFilter, routeMaterialsKey, user.userId, loadedWorkbookRef, setWorkbookReturnView, setWorkbookTask, setWorkbookTrackId, setWorkbookVersionId, setWorkbookViewState]);

  useEffect(() => {
    if (!recoveryFocusRequested || view !== "today" || todaySurface !== "discovery" || monitor?.status !== "error") return;
    const frame = requestAnimationFrame(() => {
      if (focusWorkspaceSection("#discovery-recovery")) setRecoveryFocusRequested(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [recoveryFocusRequested, view, todaySurface, monitor?.status]);

  useEffect(() => {
    if (spaceLinkBlocked || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    let stopPolling: () => void = () => undefined;
    const read = async () => {
      const data = await reloadSavedMonitor();
      if (cancelled || !data) return;
      stopPolling();
      if(isMonitorScanning(data.status))stopPolling=startMonitorPolling(activeSpace.id,next=>{
        if(!cancelled)setMonitor(next);
        if(!isMonitorScanning(next.status))stopPolling();
      },false);
    };
    const timer = window.setTimeout(() => {
      if (monitorSpaceRef.current !== activeSpace.id) setMonitor(null);
      monitorSpaceRef.current = activeSpace.id;
      setMonitorRequest(current=>current??"reading");
      setMonitorLoadFailed(false);
      // Load saved data first. Only the latest Today view can request a daily start.
      void read().finally(() => {if(!cancelled)setMonitorRequest(current=>current==="reading"?null:current);});
    }, 0);
    window.addEventListener("online",read);
    return () => {
      cancelled = true;
      savedMonitorReadRef.current?.controller.abort();
      stopPolling();
      window.clearTimeout(timer);
      window.removeEventListener("online",read);
    };
  }, [activeSpace.id, learningMonitorWake, reloadSavedMonitor, spaceLinkBlocked, setMonitor]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), typeof toast !== "string" && toast.tone === "error" ? 9000 : 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!monitor?.throttled || !monitor.retryAfterMinutes) return;
    const timer = window.setTimeout(() => {
      setMonitor((current) => current?.throttled
        ? { ...current, throttled: false, retryAfterMinutes: 0 }
        : current);
    }, monitor.retryAfterMinutes * 60_000);
    return () => window.clearTimeout(timer);
  }, [monitor?.retryAfterMinutes, monitor?.throttled, setMonitor]);

  useEffect(() => {
    const startedAt = activeScanJob?.startedAt;
    if (!startedAt) {
      const resetTimer = window.setTimeout(() => setScanElapsedSeconds(0), 0);
      return () => window.clearTimeout(resetTimer);
    }
    const update = () => setScanElapsedSeconds(Math.max(1, Math.floor((Date.now() - timeValue(startedAt)) / 1000)));
    const initialTimer = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 1000);
    return () => { window.clearTimeout(initialTimer); window.clearInterval(timer); };
  }, [activeScanJob?.id, activeScanJob?.startedAt]);

  useEffect(() => {
    if (view !== "memory" || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setResearchImports([]);
      setImportDraft(null);
      fetch("/api/research-imports?spaceId=" + encodeURIComponent(activeSpace.id))
        .then(async (response) => {
          const data = await response.json() as { imports?: ResearchImportRecord[] };
          if (!response.ok) throw new Error("imports unavailable");
          return data;
        })
        .then((data) => { if (!cancelled) setResearchImports(data.imports || []); })
        .catch(() => undefined);
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [view, activeSpace.id]);

  useEffect(() => {
    if (view !== "memory" || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    void readResearchMapState(activeSpace.id).then(data => {
      if (!cancelled) { setResearchMap(data); setMemoryRouteError(false); }
    }).catch(() => { if (!cancelled) setMemoryRouteError(true); });
    return () => { cancelled = true; };
  }, [view, activeSpace.id, memoryRouteRetry]);

  useEffect(() => {
    if (!mapViewActive || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const spaceId = activeSpace.id;
    const previous = lastMapRead.current;
    if (previous.spaceId === spaceId && previous.revision === mapReadRevision && Date.now() - previous.loadedAt < 30_000) return;
    const request = new AbortController();
    setMapLoading(true);
    setMapReadIssue(null);
    void readResearchMapState(spaceId, request.signal)
      .then(data => {
        if (request.signal.aborted) return;
        lastMapRead.current = {spaceId,loadedAt:Date.now(),revision:mapReadRevision};
        setResearchMap(data);
        setMapReadSpaceId(spaceId);
        setSelectedThread(current => data.tracks.find(track => track.id === current?.id) || data.tracks[0] || null);
      })
      .catch(error => {
        if (!request.signal.aborted) setMapReadIssue(error instanceof Error
          ? error.message==="workspace_busy" ? "busy" : error.message==="workspace_timeout" ? "timeout" :
            error.message==="workspace_access" ? "access" : "unavailable" : "unavailable");
      })
      .finally(() => { if (!request.signal.aborted) setMapLoading(false); });
    return () => request.abort();
  }, [activeSpace.id, mapViewActive, mapReadRevision]);

  useEffect(() => {
    if (demo || !mapViewActive || !hasAutomaticRouteWork || mapReadSpaceId !== activeSpace.id) return;
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function checkRouteCandidates() {
      let nextAt = Date.now() + 120_000;
      try {
        if (!document.hidden) {
          const response = await fetch("/api/research-maintenance", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ spaceId: activeSpace.id }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(140_000)]),
          });
          if (response.ok && !request.signal.aborted) {
            const result = await response.json() as { nextAt?: number };
            if (!request.signal.aborted) setMapReadRevision(revision => revision + 1);
            if (result.nextAt && result.nextAt > Date.now()) nextAt = result.nextAt;
          }
        }
      } catch { /* The scheduled route pass can retry. */ }
      if (!request.signal.aborted) timer = setTimeout(checkRouteCandidates, Math.max(15_000, nextAt - Date.now()));
    }
    void checkRouteCandidates();
    return () => { request.abort(); clearTimeout(timer); };
  }, [activeSpace.id, demo, hasAutomaticRouteWork, mapReadSpaceId, mapViewActive]);

  const selectedResearchRouteId = selectedThread?.id;
  useEffect(() => {
    if (view !== "thread-detail" || researchRouteTab !== "problem" || !selectedResearchRouteId
      || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    const spaceId = activeSpace.id;
    const trackId = selectedResearchRouteId;
    const load = async () => {
      setResearchSynthesisError("");
      setResearchSynthesisStage("reading");
      try {
        const response = await fetch(`/api/research-synthesis?spaceId=${encodeURIComponent(spaceId)}&trackId=${encodeURIComponent(trackId)}`);
        const data = await response.json() as { synthesis?: ResearchSynthesis; error?: string };
        if (!response.ok || !data.synthesis) throw new Error(data.error || "synthesis unavailable");
        if (cancelled) return;
        setResearchSynthesis(data.synthesis);
        const repairPreviousOutput = data.synthesis.status === "error" && data.synthesis.error === "Pi returned an incomplete synthesis";
        const shouldGenerate = data.synthesis.canGenerate && !data.synthesis.stale && (data.synthesis.status === "empty" || repairPreviousOutput);
        const attemptKey = `${spaceId}:${trackId}:${data.synthesis.availableClaimCount}:${data.synthesis.updatedAt || "new"}`;
        if (!shouldGenerate || synthesisAutoAttemptRef.current.has(attemptKey)) return;
        synthesisAutoAttemptRef.current.add(attemptKey);
        setResearchSynthesisStage("generating");
        const generateResponse = await fetch("/api/research-synthesis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, trackId }),
        });
        const generated = await generateResponse.json() as { synthesis?: ResearchSynthesis; error?: string; modelRequired?: boolean };
        if (!generateResponse.ok || !generated.synthesis) throw new Error(generated.error || "synthesis generation failed");
        if (!cancelled) setResearchSynthesis(generated.synthesis);
      } catch (error) {
        if (!cancelled) setResearchSynthesisError(error instanceof Error ? error.message : "synthesis unavailable");
      } finally {
        if (!cancelled) setResearchSynthesisStage(null);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [activeSpace.id, researchRouteTab, selectedResearchRouteId, view, synthesisReadRevision, setResearchSynthesis]);

  useEffect(() => {
    if (view !== "thread-detail" || !selectedThread
      || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    const spaceId = activeSpace.id;
    const trackId = selectedThread.id;
    const run = async () => {
      setResearchProblemLoading(true);
      setResearchProblemError("");
      try {
        const response = await fetch(`/api/research-problem?spaceId=${encodeURIComponent(spaceId)}&trackId=${encodeURIComponent(trackId)}`);
        const data = await response.json() as { problemState?: ResearchProblemState; error?: string };
        if (!response.ok || !data.problemState) throw new Error(data.error || "research problem unavailable");
        if (cancelled) return;
        setResearchProblemState(data.problemState);
        researchProblemTrackRef.current=`${spaceId}:${trackId}`;
        const autoAction = !data.problemState.problem && data.problemState.evidence.canDraft ? "draft"
          : data.problemState.problem?.status === "active" && data.problemState.evidence.canAssess
            && (!data.problemState.assessment || data.problemState.assessment.stale) ? "assess" : null;
        const attemptKey = `${spaceId}:${trackId}:${autoAction || "none"}:${data.problemState.problem?.updatedAt || "new"}:${data.problemState.evidence.synthesisRevision}`;
        if (researchRouteTab !== "problem" || routeFocus === "judgment" || !autoAction || researchProblemAutoAttemptRef.current.has(attemptKey)) return;
        researchProblemAutoAttemptRef.current.add(attemptKey);
        setResearchProblemAction(autoAction);
        const generatedResponse = await fetch("/api/research-problem", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, trackId, action: autoAction, workingLanguage: locale }),
        });
        const generated = await generatedResponse.json() as { problemState?: ResearchProblemState; error?: string };
        if (!generatedResponse.ok || !generated.problemState) throw new Error(generated.error || "research problem generation failed");
        if (!cancelled) setResearchProblemState(generated.problemState);
      } catch (error) {
        if (!cancelled) setResearchProblemError(error instanceof Error ? error.message : "research problem unavailable");
      } finally {
        if (!cancelled) { setResearchProblemLoading(false); setResearchProblemAction(null); }
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [activeSpace.id, locale, researchRouteTab, routeFocus, selectedThread, view, setResearchProblemState]);

  useEffect(()=>{
    if(view!=="learn"||comparisonPractice||!learningTargetTrackId)return;
    const intent=learningIntentRef.current;
    if(!intent||intent.spaceId!==activeSpace.id||intent.trackId!==learningTargetTrackId||intent.target)return;
    const controller=new AbortController();
    void readResearchMapState(activeSpace.id,AbortSignal.any([controller.signal,AbortSignal.timeout(20_000)])).then(data=>{
      if(controller.signal.aborted||learningIntentRef.current!==intent)return;
      const route=data.tracks.find(item=>item.id===intent.trackId);
      if(!route)return;
      const target=locale==="zh"?route.titleZh:route.titleEn;
      learningIntentRef.current={...intent,target};
      setLearningTarget(target);
    }).catch(()=>undefined);
    return()=>controller.abort();
  },[view,comparisonPractice,learningTargetTrackId,activeSpace.id,locale]);

  useEffect(() => {
    const needsLearningPath = view === "learn" && !comparisonPractice;
    if (!needsLearningPath || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLearningLoading(true);
      setLearningError("");
      fetch("/api/learning-path?spaceId=" + encodeURIComponent(activeSpace.id))
        .then(async (response) => {
          const data = await response.json() as LearningPathState & { error?: string };
          if (!response.ok) throw new Error(data.error || "learning path unavailable");
          return data;
        })
        .then((data) => {
          if (cancelled) return;
          setLearningState(data);
          const pendingIntent = learningIntentRef.current;
          if (pendingIntent?.spaceId === activeSpace.id) {
            setLearningTarget(pendingIntent.target);
            setLearningTargetTrackId(pendingIntent.trackId);
          } else {
            setLearningTarget(data.path?.target || data.suggestedTarget);
            setLearningTargetTrackId(data.path?.targetTrackId || null);
            setLearningScopeDirty(false);
          }
          setLearningLoadedSpaceId(activeSpace.id);
        })
        .catch(() => {
          if (cancelled) return;
          setLearningState({ path: null, suggestedTarget: "", availablePaperCount: 0, waitingQualityCount: 0, model: "deepseek-flash" });
          const pendingIntent = learningIntentRef.current;
          if (pendingIntent?.spaceId === activeSpace.id) {
            setLearningTarget(pendingIntent.target);
            setLearningTargetTrackId(pendingIntent.trackId);
          } else {
            setLearningTarget("");
            setLearningTargetTrackId(null);
            setLearningScopeDirty(false);
          }
          setLearningLoadedSpaceId(activeSpace.id);
          setLearningError(locale === "zh" ? "当前空间的学习路径没有载入，已停止显示旧空间内容。" : "The path for this space did not load, so content from the previous space is hidden.");
        })
        .finally(() => { if (!cancelled) setLearningLoading(false); });
    }, 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [activeSpace.id, learningReloadNonce, locale, view, comparisonPractice]);

  useEffect(() => {
    const needsLearningPath = view === "learn" && !comparisonPractice;
    if (!needsLearningPath || learningLoadedSpaceId !== activeSpace.id || learningLoading || learningAction) return;
    const path = learningState.path;
    const delay = learningDiscoveryDelay(path);
    if (!path || delay === null) return;
    let cancelled = false;
    let timer: number;
    const run = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") { timer = window.setTimeout(run, 30_000); return; }
      try {
        const response = await fetch("/api/learning-path", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId: activeSpace.id, pathId: path.id, action: "advance-evidence" }),
        });
        const data = await response.json() as LearningPathState & { discoveryAdvance?: { queuedCount?: number } };
        if (cancelled) return;
        if (response.ok && data.path?.id === path.id) {
          setLearningState(data);
          // Reuse Today's existing leased pipeline; never approve or confirm here.
          if (!monitoring && ((data.discoveryAdvance?.queuedCount || 0) > 0
            || shouldWakeLearningQualityQueue({ path: data.path, monitor: { status: monitor?.status, nextRunAt: monitor?.nextRunAt }, monitoring }))) {
            setLearningMonitorWake((value) => value + 1);
          }
          return;
        }
        if (response.status === 409) { setLearningReloadNonce((value) => value + 1); return; }
      } catch { /* Keep the visible path and retry later; do not clear history. */ }
      if (!cancelled) timer = window.setTimeout(run, 60_000);
    };
    timer = window.setTimeout(run, delay);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [activeSpace.id, learningAction, learningLoadedSpaceId, learningLoading, learningState.path, monitor?.status, monitor?.nextRunAt, monitoring, paperNetworkMode, researchMapMode, view, comparisonPractice]);

  useEffect(() => {
    if (view !== "today" || !monitor?.papers.length || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const dwellTimers = new Map<Element, number>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const paperId = entry.target.getAttribute("data-paper-impression");
        if (!paperId) continue;
        const key = activeSpace.id + ":" + paperId;
        const existingTimer = dwellTimers.get(entry.target);
        if ((!entry.isIntersecting || entry.intersectionRatio < 0.55) && existingTimer) {
          window.clearTimeout(existingTimer);
          dwellTimers.delete(entry.target);
          continue;
        }
        if (!entry.isIntersecting || entry.intersectionRatio < 0.55 || existingTimer || reportedImpressions.current.has(key)) continue;
        const timer = window.setTimeout(() => {
          dwellTimers.delete(entry.target);
          if (document.visibilityState !== "visible" || reportedImpressions.current.has(key)) return;
          reportedImpressions.current.add(key);
          const shownAt = new Date().toISOString();
          setMonitor((current) => {
            if (!current) return current;
            const updatePaper = (paper: MonitorPaper): MonitorPaper => paper.id === paperId ? {
              ...paper,
              userState: paper.userState === "unseen" ? "seen" : paper.userState,
              showCount: paper.showCount + 1,
              firstShownAt: paper.firstShownAt || shownAt,
              lastShownAt: shownAt,
            } : paper;
            const historyPapers = (current.historyPapers || current.papers).map(updatePaper);
            return { ...current, papers: current.papers.map(updatePaper), historyPapers, historyCounts: historyCountsFor(historyPapers,current.historyCounts,current.historyPapers||current.papers) };
          });
          fetch("/api/feedback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ spaceId: activeSpace.id, paperId, kind: "shown", value: true }),
          }).catch(() => reportedImpressions.current.delete(key));
        }, 1400);
        dwellTimers.set(entry.target, timer);
      }
    }, { threshold: [0.55] });
    const elements = document.querySelectorAll("[data-paper-impression]");
    elements.forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      dwellTimers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [activeSpace.id, monitor?.papers, view, setMonitor]);

  useEffect(() => {
    if (view !== "today" || !todayPaperIdentity || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const dwellTimers = new Map<Element, number>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const paperId = entry.target.getAttribute("data-paper-impression");
        if (!paperId) continue;
        const key = `${activeSpace.id}:${paperId}:engaged_view`;
        const existingTimer = dwellTimers.get(entry.target);
        if ((!entry.isIntersecting || entry.intersectionRatio < 0.55) && existingTimer) {
          window.clearTimeout(existingTimer);
          dwellTimers.delete(entry.target);
          continue;
        }
        if (!entry.isIntersecting || entry.intersectionRatio < 0.55 || existingTimer || reportedEngagements.current.has(key)) continue;
        const timer = window.setTimeout(() => {
          dwellTimers.delete(entry.target);
          if (document.visibilityState !== "visible" || reportedEngagements.current.has(key)) return;
          reportedEngagements.current.add(key);
          fetch("/api/feedback", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              spaceId: activeSpace.id,
              paperId,
              kind: "engaged_view",
              value: true,
              eventKey: engagementEventKey(paperId, "engaged_view"),
              dwellMs: 8_000,
              context: "today",
            }),
          }).catch(() => reportedEngagements.current.delete(key));
        }, 8_000);
        dwellTimers.set(entry.target, timer);
      }
    }, { threshold: [0.55] });
    const elements = document.querySelectorAll("[data-paper-impression]");
    elements.forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      dwellTimers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [activeSpace.id, todayPaperIdentity, view]);

  useEffect(() => {
    if (view !== "paper-detail" || !selectedMonitorPaperId || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const paperId = selectedMonitorPaperId;
    const key = `${activeSpace.id}:${paperId}:detail_dwell`;
    if (reportedEngagements.current.has(key)) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState !== "visible" || reportedEngagements.current.has(key)) return;
      reportedEngagements.current.add(key);
      if (!engagementSessionRef.current) engagementSessionRef.current = crypto.randomUUID();
      fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: activeSpace.id,
          paperId,
          kind: "detail_dwell",
          value: true,
          eventKey: `${engagementSessionRef.current}:${paperId}:detail_dwell`,
          dwellMs: 12_000,
          context: "paper_detail",
        }),
      }).catch(() => reportedEngagements.current.delete(key));
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [activeSpace.id, selectedMonitorPaperId, view]);

  const attachCurrentAskContext = () => {
    const context = view === "paper-detail" && selectedMonitorPaper ? { paperId: selectedMonitorPaper.id } : view === "thread-detail" && selectedThread ? { trackId: selectedThread.id } : view === "workbook" && workbookTrackId ? { trackId: workbookTrackId } : {};
    setAskContext(context);
    if (question.trim()) writeSessionDraft(sessionDraftKey(user.userId, activeSpace.id, "ask"), "", JSON.stringify({ question, context }));
    setAskOpen(true);
  };

  const openContextualAsk = () => { if (!question.trim()) attachCurrentAskContext(); else setAskOpen(true); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (spaceLinkBlocked || document.querySelector("[data-pi-dialog]")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!question.trim()) setAskContext(view === "paper-detail" && selectedMonitorPaper ? { paperId: selectedMonitorPaper.id } : view === "thread-detail" && selectedThread ? { trackId: selectedThread.id } : view === "workbook" && workbookTrackId ? { trackId: workbookTrackId } : {});
        setAskOpen(true);
      }
      if (event.key === "Escape") {
        setAskOpen(false);
        setSpaceDialog(false);
        setSourceSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, selectedMonitorPaper, selectedThread, workbookTrackId, question, spaceLinkBlocked]);

  const navigate = (next: View, workbookTarget = workbookTrackId, target: Partial<WorkspaceLocation> = {}, preserveScroll = false) => {
    rememberCurrentLocation();
    if(next==='paper-detail')setPaperPanel(target.paperPanel||'reading');
    setNavigationIssue(null);
    navigationScroll.current.set(window.location.hash, window.scrollY);
    const returning = view === "paper-detail" || view === "workbook" || (view === "thread-detail" && next === "threads" && !target.graph) || (view === "threads" && next === graphReturnView && graphReturnView !== "threads") || (view === "library" && next === "thread-detail" && Boolean(libraryCollection));
    const currentLocation = readWorkspaceLocation(window.location.hash);
    const origin = currentLocation.returnTo ? readWorkspaceLocation(currentLocation.returnTo) : null;
    const returnLocation = returning && origin?.view === next && origin.space === activeSpace.id && (!target.id||target.id===origin.id) ? origin : null;
    const location: WorkspaceLocation = {
      view: next, space: activeSpace.id,
      ...(next==="paper-detail"?{paperPanel:"reading" as PaperPanel}:{}),
      panel: next === "today" ? (returning ? currentLocation.panel || todaySurface : undefined) : next === "paper-detail" && view === "today" ? currentLocation.panel || todaySurface : undefined,
      id: next === "workbook" ? workbookTarget || undefined : next === "thread-detail" ? selectedThread?.id : next === "paper-detail" ? selectedMonitorPaper?.id : undefined,
      tab: next === "thread-detail" || next === "paper-detail" ? researchRouteTab : undefined,
      routeQuery: next === "threads" && !target.graph ? readSessionDraft(routeListKey)?.value || undefined : undefined,
      track: next === "library" ? libraryComparisonTrackId || undefined : next === "paper-detail" && view === "library" ? libraryComparisonTrackId || undefined : next === "paper-detail" ? (view === "workbook" ? workbookTarget || undefined : selectedThread?.id) : undefined,
      from: next === "paper-detail" ? view : next === "workbook" ? workbookReturnView : undefined,
      graph: (next === "threads" || next === "paper-detail" && view === "threads") && researchMapMode === "papers" ? libraryGraphPaperId || "all" : undefined,
      graphFrom: (next === "threads" || next === "paper-detail" && view === "threads") && researchMapMode === "papers" && graphReturnView !== "threads" ? graphReturnView : undefined,
      graphMode:next==='threads'&&researchMapMode==='papers'?paperNetworkMode:undefined,
      graphSurface:next==='threads'&&researchMapMode==='papers'?graphSurface:undefined,
      graphScope:next==='threads'&&researchMapMode==='papers'?paperNetworkScope:undefined,
      graphTrack:next==='threads'&&researchMapMode==='papers'?paperNetworkTrackId:undefined,
      graphFocus:next==='threads'&&researchMapMode==='papers'?selectedNetworkPaperId||undefined:undefined,
      graphCompareTrack:next==='threads'&&researchMapMode==='papers'?graphCompareTrack||undefined:undefined,
      graphSecond:next==='threads'&&researchMapMode==='papers'&&graphSurface==='library'?libraryViewState.secondId:undefined,
      libraryNeighbor:next==='threads'&&researchMapMode==='papers'?libraryViewState.neighbor:undefined,
      libraryDisplay:next==='threads'&&researchMapMode==='papers'?libraryViewState.display:undefined,
      libraryQuery:next==='library'?librarySearch||undefined:next==='thread-detail'||next==='threads'&&researchMapMode==='papers'?libraryViewState.query||undefined:undefined,
      libraryScope:next==='library'||next==='thread-detail'||next==='threads'&&researchMapMode==='papers'?libraryViewState.scope:undefined,
      libraryPage:next==='library'?libraryPageNumber:next==='thread-detail'||next==='threads'&&researchMapMode==='papers'?libraryViewState.page:undefined,
      libraryFocus:next==='library'||next==='thread-detail'||next==='threads'&&researchMapMode==='papers'?libraryViewState.focusId||undefined:undefined,
      libraryFilter:next==='library'?libraryFilter:undefined,
      libraryStage:next==='library'?libraryStageFilter:undefined,
      libraryInbox:next==='library'?inboxFilter:undefined,
      librarySort:next==='library'?librarySort:undefined,
      libraryTag:next==='library'?libraryTag as WorkspaceLocation['libraryTag']:undefined,
      workbookPanel:next==='workbook'?workbookViewState.panel:undefined,
      workbookFocus:next==='workbook'?workbookViewState.focus||undefined:undefined,
      workbookDimension:next==='workbook'?workbookViewState.dimension||undefined:undefined,
      step: (next === "learn" || next === "paper-detail" && view === "learn") && learningBrowseSelection?.scope.startsWith(`${activeSpace.id}:`) ? learningBrowseSelection.stepId : undefined,
      path: (next === "learn" || next === "paper-detail" && view === "learn") && learningBrowseSelection?.scope.startsWith(`${activeSpace.id}:`) ? learningBrowseSelection.scope.slice(activeSpace.id.length + 1) : undefined,
      ...(next==='thread-detail'&&currentLocation.view==='thread-detail'&&currentLocation.id===(target.id||selectedThread?.id)?materialLocation:{}),
      ...(['paper-detail','workbook'].includes(next) && view !== 'paper-detail' ? { returnTo: window.location.hash } : {}),
      ...(returnLocation || {}),
      ...target,
    };
    const hash = returnLocation && Object.keys(target).length === 0 ? currentLocation.returnTo! : workspaceHash(location);
    if (next === 'learn') {
      setComparisonPractice(location.workbookId && location.track ? location : null);
      setRouteLearningOrigin(!location.workbookId&&location.from==="thread-detail"?readWorkspaceLocation(hash).returnTo:undefined);
    }
    rememberCurrentLocation(hash);
    if (window.location.hash !== hash) window.history.pushState({ piView: next }, "", hash);
    restoredLocationRef.current = returnLocation ? "" : activeSpace.id + hash;
    if(next === "today"){restoreTodaySurface(location.panel);setTodayEdition((returnLocation&&Object.keys(target).length===0?returnLocation:location).todayEdition||"");}
    if(next === 'memory')restoreMemoryView(location);
    if(next === 'library')restoreLibraryLocation(location);
    if(next === "thread-detail"){
      updateResearchRouteTab(resolveResearchRouteTab(location.tab));
      setRouteFocus(location.routeFocus);
      setMaterialLocation(routeMaterialLocation(location));
      if(location.id)writeSessionDraft(routeMaterialsKey(location.id),"",hash);
    }
    if(next === "threads"&&!location.graph)restoreRouteListFilter(location.routeQuery);
    setRecoveryFocusRequested(location.focus === "recovery");
    if(next!=="library")setLibraryAddSpace("");
    setView(next); setMobileNav(false);
    const top = preserveScroll ? window.scrollY : returning ? navigationScroll.current.get(hash) || (next === "workbook" ? workbookScrollRef.current : 0) : 0;
    navigationScroll.current.set(hash, top);
    if(!(next==='memory'&&location.memoryFocus)&&!location.routeFocus)requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top, behavior: "auto" })));
  };

  const changeMemoryLocation = (patch: MemoryLocation) => {
    const next={...memoryView,...patch};
    restoreMemoryView({view:"memory",space:activeSpace.id,...next});
    updateWorkspaceHash(patch,'push');
  };
  const selectMemorySection = (section:MemorySection) => {
    if(section===memorySection)return;
    const previous=memorySectionViews.current.get(`${activeSpace.id}:${section}`);
    changeMemoryLocation({...memoryLocation(previous||{}),memorySection:section});
  };

  const navigatePrimary = (next: View) => {
    if (next === "threads") {
      setDesignInvitation("");
      setGraphReturnView("threads");
      setResearchMapMode("directions");
      navigate(next, undefined, { graph: undefined, graphFrom: undefined });
      return;
    }
    navigate(next, undefined, next === "today" ? { panel: "home" } : {});
  };

  const switchSpace = (space: Space) => {
    if(space.id===activeSpaceId){setSpaceDialog(false);return;}
    setLibraryAddSpace("");
    paperNetworkSpaceRef.current = space.id;
    learningRequestRef.current += 1;
    learningPaperRequestRef.current += 1;
    readingWriteRef.current.clear();
    setReadingWrites(new Map());
    setNoteSaveError(""); setNoteDraftUnavailable(false); setShowNoteRecovery(false);
    setOpeningLearningResourceId(null);
    resetResearchNetworkExpansion([], space.id);
    setActiveSpaceId(space.id);
    // Fail closed at the workspace boundary. If the target workspace cannot be
    // loaded or initialized, no route, synthesis, or problem from the previous
    // workspace may remain visible.
    savedMonitorReadRef.current?.controller.abort();
    setMonitor(null);
    monitorSpaceRef.current = null;
    setSavingPreferences(false);
    setSourceSettingsOpen(false);
    setVenueDraft("");
    setAuthorDraft("");
    setMonitorLoadFailed(false);
    setReloadingMonitor(false);
    setMonitorRequest(null);
    setResearchMap(emptyResearchMapState());
    setMapReadSpaceId("");
    lastMapRead.current = {spaceId:"",loadedAt:0,revision:-1};
    setMapLoading(false);
    setMapReadIssue(null);
    setMapAction(null);
    setSelectedThread(null);
    setResearchSynthesis(null);
    setResearchSynthesisStage(null);
    setResearchSynthesisError("");
    setResearchProblemState(null);
    setResearchProblemLoading(false);
    setResearchProblemAction(null);
    setResearchProblemError("");
    setResearchMapMode("directions");
    setGraphReturnView("threads");
    setRecoveryFocusRequested(false);
    updateResearchRouteTab("problem");
    setPaperNetworkLoading(false);
    setPaperNetworkBuildPhase(null);
    setSelectedNetworkPaperId(null);
    setPaperNetworkScope("all");
    setPaperDiscoveryTab("similar");
    setMultiOriginIntent("shared");
    setPaperNetworkTrackId("all");
    setPaperNetworkOriginCanonicalIds([]);
    setLearningState({ path: null, suggestedTarget: "", availablePaperCount: 0, waitingQualityCount: 0, model: "deepseek-flash" });
    setLearningTarget("");
    setLearningTargetTrackId(null);
    setLearningScopeDirty(false);
    learningIntentRef.current = null;
    setLearningLoadedSpaceId(null);
    setLearningError("");
    setLearningLoading(false);
    setLearningAction(null);
    try{window.localStorage.setItem(demo ? "pi-demo-active-space" : "pi-active-space", space.id)}catch{/* The active server space remains usable. */}
    setSpaceDialog(false);
    navigationScroll.current.clear();
    navigate("today", null, { space: space.id });
    setAnswer("");
    setAnswerModel(null);
    askRequest.current++;
    setAsking(false);
    setAskContext({});
    setAskError("");
    setQuestion("");
    setSelectedMonitorPaper(null);
    setWorkbookTrackId(null);
    setComparisonPractice(null);
    loadedWorkbookRef.current = '';
    setWorkbookPaperFocus("");
  };

  const submitSpace = async (event: FormEvent | null, quantum = false) => {
    event?.preventDefault();
    if (demo || creatingSpace || (!quantum && !newSpace.name.trim())) return;
    setCreatingSpace(true);
    setSpaceCreateError("");
    try {
      const response = await fetch("/api/spaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(quantum ? {template:"quantum-experiments"} : newSpace), preferredLocale: locale }),
      });
      if (!response.ok) throw new Error("create failed");
      const data = await response.json() as { space: Space };
      if (!data.space?.id) throw new Error("invalid space response");
      setSpaces((current) => [...current.filter(space=>space.id!==data.space.id), data.space]);
      setWorkspaceEmpty(false);
      setNewSpace({ name: "", memberName: "", description: "" });
      if(quantum){
        const url=new URL(window.location.href);
        if(url.searchParams.has("space-template")){
          url.searchParams.delete("space-template");
          window.history.replaceState(window.history.state,"",url);
        }
      }
      switchSpace(data.space);
      if(!quantum)setDesignInvitation(data.space.id);
    } catch {
      const refreshed = await fetch('/api/spaces', { signal: AbortSignal.timeout(10_000) }).catch(() => null);
      const data = refreshed?.ok ? await refreshed.json().catch(() => null) as { spaces?: Space[] } | null : null;
      if (data?.spaces?.length) setSpaces(data.spaces);
      setSpaceCreateError(locale === "zh" ? "暂未确认空间创建成功，填写内容已保留。请先在「切换空间」中检查是否已创建，再决定是否重试。" : "Space creation could not be confirmed. Your input is preserved. Check Switch space for an existing result before retrying.");
    } finally {
      setCreatingSpace(false);
    }
  };

  const changePaperPanel=(panel:PaperPanel)=>{
    navigationScroll.current.set(window.location.hash,window.scrollY);
    setPaperPanel(panel);
    const location=readWorkspaceLocation(window.location.hash);
    window.history.pushState(null,"",workspaceHash({...location,paperPanel:panel}));
  };

  const changeSpaceList=(space:ManagedSpace,removed:boolean)=>{
    if(removed){
      const remaining=spaces.filter(row=>row.id!==space.id);
      setSpaces(current=>current.filter(row=>row.id!==space.id));setDeletedSpaces(current=>[...current.filter(row=>row.id!==space.id),space]);
      if(space.id===(readWorkspaceLocation(window.location.hash).space||activeSpace.id)){switchSpace(remaining[0]||fallbackSpaces[0]);setWorkspaceEmpty(!remaining.length)}
    }else{
      setDeletedSpaces(current=>current.filter(row=>row.id!==space.id));setSpaces(current=>[...current.filter(row=>row.id!==space.id),space]);setWorkspaceEmpty(false);switchSpace(space);
    }
  };

  const submitQuestion = async (event?: FormEvent) => {
    event?.preventDefault();
    if (demo || !question.trim() || asking) return;
    const requestNumber = ++askRequest.current;
    setStaleQuestionTrack("");
    setAsking(true);
    setAskError("");
    setAnswer("");
    setAnswerMode(null);
    setAnswerModel(null);
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, question, locale, ...askContext }),
        signal: AbortSignal.timeout(60000),
      });
      const data = await response.json().catch(() => ({})) as { provider?:string; evidenceDepth?: AskEvidenceDepth; fullTextAnchors?: string[]; answer?: string; mode?: "deepseek" | "preview"; model?: string | null; code?: string };
      if (requestNumber !== askRequest.current) return;
      if (!response.ok || !data.answer) throw new Error(data.code || (response.status === 401 ? "session_expired" : "request_failed"));
      clearSessionDraft(sessionDraftKey(user.userId, activeSpace.id, "ask"), JSON.stringify({ question, context: askContext }));
      setAnswer(data.answer);
      setAnswerMode(data.mode || "preview");
      setAnswerSource({provider:data.provider,evidenceDepth:data.evidenceDepth,fullTextAnchors:data.fullTextAnchors});
      setAnswerModel(data.model || null);
      if (data.mode === "deepseek") {
        setModelConnectionState("connected");
        setConnectedModel(data.model || connectedModel);
      }
    } catch (error) {
      if (requestNumber !== askRequest.current) return;
      const code = error instanceof Error ? error.message : "request_failed";
      const changedSummary = code === "context_unavailable" && askContext.evidenceView === "progress";
      if (changedSummary && askContext.trackId === selectedResearchRouteId) {
        setStaleQuestionTrack(askContext.trackId || "");
        setResearchSynthesis(null);
        setSynthesisReadRevision(value => value + 1);
      }
      const messages: Record<string, [string,string]> = {
        model_unconfigured: ["尚未配置模型，请打开模型设置。", "Configure a model in model settings."],
        credential_invalid: ["模型凭据未通过验证，请检查模型设置。", "Check the credential in model settings."],
        insufficient_balance: ["模型服务余额不足，请检查服务账户。", "The model provider reports insufficient balance."],
        daily_limit: ["今日问答额度已用完，请明天再试。", "Today's question allowance is used. Try tomorrow."],
        provider_busy: ["模型服务繁忙，请稍后重试。", "The model service is busy. Try again shortly."],
        timeout: ["本次回答超时，问题已保留，可以重试。", "The request timed out. Your question is retained; retry."],
        context_unavailable: changedSummary
          ? ["论文小结的依据已变化。问题已保留，请回到研究进展核对最新材料。", "The sources behind this summary changed. Your question is saved here. Check the latest research progress."]
          : ["对应研究材料已变化，请重新打开论文后提问。", "The research context changed. Reopen the paper and ask again."],
        session_expired: ["当前会话已失效，请刷新页面后重试。", "Your session expired. Refresh and retry."],
        empty_response: ["模型没有返回可显示的回答，请重试。", "The model returned no answer. Please retry."],
      };
      setAskError((messages[code] || (error instanceof Error && error.name === "TimeoutError" ? messages.timeout : ["这次回答未完成，问题已保留，请重试。", "The answer could not be completed. Your question is retained; retry."]))[locale === "zh" ? 0 : 1]);
      setAnswerMode(null);
    } finally {
      if (requestNumber === askRequest.current) setAsking(false);
    }
  };

  const runManualMonitor = async (reviewPending = false, dailyVisit = false, resumeJobId?: string) => {
    const spaceId = activeSpace.id;
    if (demo || monitoring || monitorActionRef.current.has(spaceId) || (!dailyVisit && !reviewPending && !resumeJobId && manualCooldownBlocked)) return;
    if (activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) {
      setToast(locale === "zh" ? "研究空间尚未连接，请刷新页面后再试" : "The research space is not connected yet. Refresh the page and try again.");
      return;
    }
    const isCurrentSpace = () => currentMonitorVisit() && monitorSpaceRef.current === spaceId;
    const updateMonitor = (next: MonitorState) => { if (isCurrentSpace()) setMonitor(next); };
    if(!dailyVisit && modelConnectionState==="unconfigured" && !modelCredentialSource){
      setModelSettingsError(locale==="zh"?`扫描尚未开始。${firstScanDescription}`:`Scan has not started. ${firstScanDescription}`);setModelSettingsOpen(true);return;
    }
    monitorActionRef.current.add(spaceId);
    setMonitorRequest(dailyVisit ? "automatic" : "manual");
    const stopPolling = dailyVisit ? () => undefined : startMonitorPolling(spaceId, updateMonitor, false);
    const handlePipelineFailure = (error: unknown) => {
      if (!isCurrentSpace()) return;
      const message = monitorFailureMessage(error, locale);
      setToast(message);
      if(!dailyVisit && monitorErrorText(error)==="model_connection_required"){setModelConnectionState("unconfigured");setModelSettingsOpen(true);return}
      if (isModelCredentialFailure(error)) {
        setModelConnectionState(modelConnectionFailureState(error));
        setModelSettingsError(message);
        setMobileNav(false);
        if (!dailyVisit) setModelSettingsOpen(true);
      }
    };
    try {
      const response = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dailyVisit ? { spaceId, trigger: "visit", action: "start", ...(resumeJobId ? { jobId: resumeJobId } : { dailyVisit: true }) }
          : { spaceId, force: true, trigger: "manual", action: "start", ...(resumeJobId ? { jobId: resumeJobId } : {}), ...(reviewPending ? { reviewPending: true } : {}) }),
        signal: AbortSignal.timeout(45_000),
      });
      const data = await response.json().catch(() => ({})) as { monitor?: MonitorState; error?: string };
      if (data.monitor) updateMonitor(data.monitor);
      if (!response.ok && (data as {code?:string}).code==="model_connection_required")throw new Error("model_connection_required");
      if (!response.ok || !data.monitor) throw new Error(data.error || data.monitor?.error || data.monitor?.scanJob?.error || "scan unavailable");
      if (data.monitor.scanJob && isCurrentSpace()) setDesignInvitation(current=>current===spaceId?"":current);
      if (!dailyVisit && data.monitor.status === "idle") {
        if (isCurrentSpace()) setToast(locale === "zh" ? "当前没有可接续的候选评审。" : "No candidate review is waiting to continue.");
        return;
      }
      if (data.monitor.throttled && !dailyVisit && isCurrentSpace()) setToast(t.manualCooling);
      if (!data.monitor.throttled && !data.monitor.automationDeferred && !pipelinePaused(data.monitor, dailyVisit ? "visit" : "manual") && isMonitorScanning(data.monitor.status)) {
        stopPolling();
        const work = data.monitor.leaseOwner && !data.monitor.alreadyRunning ? advanceMonitorPipeline : followMonitorPipeline;
        await work(spaceId, data.monitor, updateMonitor, () => !isCurrentSpace(), dailyVisit ? "visit" : "manual");
      }
    } catch (error) {
      handlePipelineFailure(error);
    } finally {
      stopPolling();
      monitorActionRef.current.delete(spaceId);
      if (isCurrentSpace()) setMonitorRequest(current=>current===(dailyVisit?"automatic":"manual")?null:current);
    }
  };

  const canAddPaper=!demo&&!workspaceLoadFailed&&activeSpaceSupportsLearning;
  const manualPaperButton=canAddPaper&&<button type="button" onClick={()=>{
    setDesignInvitation("");
    navigatePrimary("library");
    setLibraryAddSpace(activeSpace.id);
  }}>{locale==="zh"?"添加已有论文":"Add a paper"}</button>;
  const firstScanButton=<button type="button" className="pi-first-primary"
    aria-describedby="pi-first-context"
    {...(needsFirstModel?dialogButton:{})}
    disabled={modelConnectionState==="checking"||(!needsFirstModel&&(!monitor||monitorLoadFailed||monitoring||analysisBudgetBlocked||manualCooldownBlocked))}
    onClick={()=>{if(needsFirstModel){setMobileNav(false);setModelSettingsOpen(true)}else void runManualMonitor()}}>
    {modelConnectionState==="checking"?(locale==="zh"?"正在检查模型":"Checking model"):
      needsFirstModel?(locale==="zh"?"设置扫描模型":"Set up a model"):(locale==="zh"?"开始首次扫描":"Start first scan")}</button>;
  const firstScanPrompt=showCreatedSpace?null:
    awaitingFirstScan&&monitor&&!monitorLoadFailed&&monitor.automation?.dailySearchEnabled===true&&todayDiscoveryState==="idle"&&modelAvailable
      ?{notice:<p className="pi-digest-empty">{locale==="zh"?"自动搜索已开启。首篇通过核验后会在这里显示。":"Automatic search is on. The first verified paper will appear here."}</p>}:
    awaitingFirstScan&&monitor&&!monitorLoadFailed&&!automaticSearchSelected&&todayDiscoveryState==="idle"
      ?{manualPapers:manualLibraryLinks(historyPapers, excludedReadingIds),actions:<div className="pi-digest-empty pi-review-result pi-first-return">
        <div className="pi-return-actions">
          {firstScanButton}
          {manualPaperButton}
        </div>
        <p id="pi-first-context">{firstScanDescription}</p>
      </div>}:undefined;

  const checkTodayMonitor = useEffectEvent(() => {
    if (monitoring || monitorActionRef.current.has(activeSpace.id) || monitorSpaceRef.current !== activeSpace.id) return;
    // An older tab may observe a phase introduced by a newer worker.
    // Do not turn an unknown phase into a visit-triggered scan.
    if (!monitor || !Object.hasOwn(monitorProgressByStatus, monitor.status)) return;
    const location = readWorkspaceLocation(window.location.hash);
    if (location.view !== "today" || location.panel === "settings" || location.panel === "records" || location.todayEdition || (location.space && location.space !== activeSpace.id)) return;
    const now = Date.now();
    const last = lastTodayScanCheck.current;
    const due = todayMonitorWakeAt(monitor, now);
    if (due === null || due > now || (last?.spaceId === activeSpace.id && now - last.time < 15_000)) return;
    lastTodayScanCheck.current = {spaceId:activeSpace.id, time:now};
    void runManualMonitor(false, true, activeScanJob?.id);
  });

  useEffect(() => {
    if (monitor?.automation?.userEnabled === false || demo || view !== "today" || todaySurface === "settings" || todaySurface === "records" || todayEdition || navigationIssue || monitorLoadFailed
      || !workspaceReady || workspaceLoadFailed || (!modelAvailable && !(activeScanJob?.id && (modelConnectionState === "checking" || modelConnectionState === "unavailable"))) || monitoring || !monitor) return;
    if (!Object.hasOwn(monitorProgressByStatus, monitor.status)) return;
    let timer: number;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      const next = todayMonitorWakeAt(monitor, now);
      const midnight = Date.parse(shanghaiDateKey(new Date(now + 86_400_000)) + "T00:00:00+08:00");
      const last = lastTodayScanCheck.current;
      const lowerBound = last?.spaceId === activeSpace.id ? last.time + 15_000 : now;
      timer = window.setTimeout(() => {
        checkTodayMonitor();
        // A visibility wake or a no-op response can leave the same saved state.
        if (document.visibilityState === "visible" && !monitorActionRef.current.has(activeSpace.id)) schedule();
      }, Math.max(250, lowerBound - now, Math.min(next ?? midnight, midnight) - now));
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", schedule); };
  }, [activeSpace.id, activeScanJob?.id, demo, view, todaySurface, todayEdition, navigationIssue, workspaceReady, workspaceLoadFailed, monitorLoadFailed, modelConnectionState, modelAvailable, monitoring, monitor]);

  const setAutomaticSearch = async (enabled: boolean) => {
    if (savingPreferences || monitorSpaceRef.current !== activeSpace.id) return;
    const spaceId = activeSpace.id;
    setSavingPreferences(true);
    try {
      const response = await fetch("/api/monitor", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, autoSearchEnabled: enabled }),
        signal: AbortSignal.timeout(50_000),
      });
      const data = await response.json() as { monitor?: MonitorState; code?:string };
      if (!currentMonitorVisit() || monitorSpaceRef.current !== spaceId) return;
      if (data.code === "connect_required") { setSpaceSection("identity");setSpaceDialog(true);return; }
      if (!response.ok || !data.monitor || data.monitor.automation?.userEnabled !== enabled) throw new Error(data.code || "setting_save_failed");
      setMonitor(data.monitor);
      if (enabled) setToast(locale === "zh" ? "本空间自动搜索已开启" : "Automatic search is on for this space");
      else setToast(locale === "zh" ? "本空间自动搜索已关闭，仍可手动扫描" : "Automatic search is off. You can still scan manually.");
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      const message = modelConnectionFailureState(code) === "balance"
        ? (locale === "zh" ? "后台模型余额仍不足。补充余额后可在这里恢复自动搜索。" : "The background model still has insufficient credit. Add credit, then resume here.")
        : code === "background_model_unavailable" ? (locale === "zh" ? "后台模型尚未配置，暂时无法恢复自动搜索。" : "Configure the background model before resuming automatic search.")
        : (locale === "zh" ? "自动搜索设置保存失败，请重试" : "Could not save automatic search. Try again.");
      if (currentMonitorVisit() && monitorSpaceRef.current === spaceId) setToast({tone:"error", message});
    } finally {
      if(currentMonitorVisit())setSavingPreferences(false);
    }
  };

  const openSourceSettings = () => {
    sourceEdit.current++;
    setSourceSection("suggested");
    openedVenueDraft.current = (monitor?.preferences?.priorityVenues || []).join("\n");
    setVenueDraft(openedVenueDraft.current);
    setAuthorDraft((monitor?.preferences?.trackedAuthors || []).join("\n"));
    setExplorationDraft(monitor?.preferences?.explorationMode || "balanced");
    setSourceSettingsOpen(true);
  };

  const saveSourceSettings = async (reset = false, rescan = false) => {
    if (savingPreferences || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const priorityVenues = venueDraft.split(/\r?\n/).map((venue) => venue.trim()).filter(Boolean);
    const trackedAuthors = authorDraft.split(/\r?\n/).map((author) => author.trim()).filter(Boolean);
    if (!reset && !priorityVenues.length) return;
    const revision=sourceEdit.current;
    setSavingPreferences(true);
    try {
      const response = await fetch("/api/monitor", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId:activeSpace.id, priorityVenues:venueDraft!==openedVenueDraft.current?priorityVenues:undefined,
          trackedAuthors, explorationMode:explorationDraft, reset }),
        signal:AbortSignal.timeout(45_000),
      });
      const data = await response.json() as { monitor?: MonitorState };
      if(!currentMonitorVisit())return;
      if (!response.ok || !data.monitor) throw new Error("preference update failed");
      setMonitor(data.monitor);
      openedVenueDraft.current=(data.monitor.preferences?.priorityVenues||[]).join("\n");
      if(revision===sourceEdit.current){
        setSourceSettingsOpen(false);
        setToast({ tone:"success", message:reset?(locale==="zh"?"已恢复默认关注来源":"Default sources restored"):t.sourcesSaved });
      }else{
        setToast(locale==="zh"?"已保存上次提交的来源。新修改仍待保存。":"Previous sources saved. Save your latest changes separately.");
      }
      if(rescan){
        // Another tab or a scheduled scan may have used the allowance while
        // this editor was open. Check the server's new state after saving.
        const reason=savedSourceScanRestriction(data.monitor,locale);
        if(reason)setToast(locale==="zh"?`关注来源已保存。${reason}。`:`Followed sources saved. ${reason}.`);
        else void runManualMonitor();
      }
    } catch {
      if(currentMonitorVisit())setToast({tone:"error",message:locale==="zh"?"未能确认来源已保存，请检查后重试":"Could not confirm the save. Check the sources and try again."});
    } finally {
      if(currentMonitorVisit())setSavingPreferences(false);
    }
  };

  const markNotificationsRead = async (notification?: ResearchNotification) => {
    const spaceId=activeSpace.id;
    const active=()=>monitorSpaceRef.current===spaceId && paperNetworkSpaceRef.current===spaceId;
    if (!monitor || !active() || spaceId.startsWith("space-") || spaceId.startsWith("local-")) return;
    const notificationIds=notification ? undefined : pendingActionNotifications.map(n=>n.id);
    if (notificationIds && !notificationIds.length) return;
    const explicit=!notification || (notification.paperIds?.length||0)>1;
    if (explicit) setMarkingAlerts(spaceId);
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH", signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, notificationId: notification?.id, notificationIds, readAll: !notification }),
      });
      if (!response.ok) throw new Error("Notification receipt failed");
      const data = await response.json() as {notifications?:ResearchNotification[]};
      if (!Array.isArray(data.notifications)) throw new Error("Missing notification receipt");
      // Open the paper immediately. Dismiss the alert only after acknowledgement
      // and never replace the current list with another visit's old suggestions.
      const seen = new Map(data.notifications.filter(n=>n.readAt).map(n=>[n.id,n.readAt]));
      setMonitor(current=>{
        if (!current || !active()) return current;
        const notifications=(current.notifications||[]).map(n=>n.readAt || !seen.has(n.id) ? n : {...n,readAt:seen.get(n.id) || n.readAt});
        return {...current,notifications,unreadNotificationCount:notifications.filter(n=>!n.readAt).length};
      });
    } catch {
      if(active()) setToast({tone:"error",message:locale==="zh"
        ?"未能确认提醒已读，请稍后重试。":"Could not confirm the read receipt. Please try again."});
    } finally {
      if(explicit)setMarkingAlerts(current=>current===spaceId ? "" : current);
    }
  };

  const priorityPaper=(id:string)=>{
    const paper=(monitor?.historyPapers||monitor?.papers||[]).find(p=>p.id===id);
    if (paper?.qualityStage==="recommended" && paper.recommendationTier==="must_read" && !paper.publicationWarning) return paper;
  };
  const openResearchNotification = (notification: ResearchNotification,paperId?:string) => {
    if (monitorSpaceRef.current!==activeSpace.id || paperNetworkSpaceRef.current!==activeSpace.id) return;
    if (notification.kind==="must_read") {
      const paper=priorityPaper(paperId||notification.entityId||"");
      if (!paper) {
        setToast({tone:"error",message:locale==="zh"?"论文列表已变化，请刷新提醒。":"The paper list changed. Refresh the alerts."});
        return;
      }
      // Opening any one title must not dismiss the rest of its edition.
      if (!paperId) void markNotificationsRead(notification);
      openMonitorPaper(paper,"today");
      return;
    }
    void markNotificationsRead(notification);
    const target = (["today", "threads", "library", "memory"] as View[]).includes(notification.actionView as View)
      ? notification.actionView as View : "today";
    if (target === "library") { setLibraryFilter("inbox"); setLibraryStageFilter("all"); setInboxFilter("all");setLibraryPageNumber(1);navigate(target,undefined,{libraryFilter:'inbox',libraryStage:undefined,libraryInbox:undefined,libraryPage:undefined});return; }
    navigate(target);
  };

  const saveFeedback = (paper: MonitorPaper, kind: "save" | "relevant" | "not_relevant" | "later", reasonCode?: string, note = "", forcedValue?: boolean, withdrawal?: {reasonCode:string|null;note:string}) => {
    const spaceId = activeSpace.id;
    const key = spaceId + ":" + paper.id;
    const currentSaved = saved[key] ?? paper.saved;
    const value = forcedValue ?? (kind === "save" ? !currentSaved : true);
    if (feedbackSaving.current) return;
    feedbackSaving.current = true;
    setFeedbackBusy(true);
    setFeedbackReceipt(current => forcedValue === false && current ? {...current,error:undefined} : null);
    void (async () => {
      try {
        const response = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, paperId: paper.id, kind, value, reasonCode, note, withdrawal }),
        });
        const result = await response.json() as {
          ok?: boolean;
          code?: string;
          paperState?: Pick<MonitorPaper, "readingStatus" | "feedback" | "snoozedUntil"> & { saved: number | boolean };
          effect?: { zh?: string; en?: string };
          routeEvidence?: FeedbackRouteEvidence | null;
        };
        const conflict = response.status === 409 && result.code === "feedback_changed" && !!result.paperState;
        if (!conflict && (!response.ok || result.ok !== true)) throw new Error("feedback save failed");
        if (paperNetworkSpaceRef.current !== spaceId) return;
        setLibraryRevision(n=>n+1);
        // Older tabs can receive a different current decision when they withdraw.
        const confirmed = result.paperState;
        const bookmark = confirmed ? !!confirmed.saved
          : kind === "not_relevant" && value ? false : kind === "save" ? value : currentSaved;
        if (confirmed || kind === "save" || (kind === "not_relevant" && value)) {
          setSaved(current => ({ ...current, [key]: bookmark }));
        }
        const updatePaper = (item: MonitorPaper): MonitorPaper => {
          if (item.id !== paper.id) return item;
          const updated = {
            ...item, saved: bookmark,
            readingStatus: reasonCode === "duplicate_known" && value ? "mastered" as const : item.readingStatus,
            feedback: confirmed ? confirmed.feedback : kind === "relevant" || kind === "not_relevant" ? (value ? kind : null) : item.feedback,
            snoozedUntil: confirmed ? confirmed.snoozedUntil : kind === "later" && value
              ? new Date(Date.now() + 3 * 86_400_000).toISOString() : kind === "later" || value ? null : item.snoozedUntil,
          };
          return { ...updated, userState: paperUserStateView(updated) };
        };
        const taskUpdate = updatePaper(paper);
        const nextState = taskUpdate.userState;
        taskBriefState.patchPaper(paper.id,{
          feedback:taskUpdate.feedback, saved:taskUpdate.saved,
          ...(value && reasonCode === "duplicate_known" ? {readingStatus:taskUpdate.readingStatus} : {}),
          snoozed:!!taskUpdate.snoozedUntil && Date.parse(taskUpdate.snoozedUntil)>Date.now(),
        });
        setSelectedMonitorPaper(current => current ? updatePaper(current) : current);
        setMonitor((current) => {
          if (!current) return current;
          const historyPapers = (current.historyPapers || current.papers).map(updatePaper);
          return {
            ...current,
            papers: ["accepted", "dismissed", "snoozed"].includes(nextState) ? current.papers.filter((item) => item.id !== paper.id) : current.papers.map(updatePaper),
            historyPapers,
            historyCounts: historyCountsFor(historyPapers,current.historyCounts,current.historyPapers||current.papers),
          };
        });
        setFeedbackPrompt(null); setFeedbackNote("");
        const message = conflict
          ? (locale === "zh" ? "这篇论文的判断已更新，已保留最新判断。" : "The feedback changed. Your newer decision is still saved.")
          : (locale === "zh" ? result.effect?.zh : result.effect?.en) || feedbackEffectCopy(kind, value, reasonCode, locale);
        setToast(message);
        setFeedbackReceipt(value && kind !== "later" ? {
          spaceId, title:paper.title, paper:taskUpdate, kind, effect:message,
          withdrawal:kind === "save" ? undefined : {reasonCode:reasonCode || null, note:note.trim().slice(0,500)},
        } : null);
        if (result.routeEvidence?.changed) {
          const refreshedMap = await readResearchMapState(spaceId).catch(() => null);
          if (refreshedMap && paperNetworkSpaceRef.current === spaceId) {
            setResearchMap(refreshedMap);
            setSelectedThread((current) => refreshedMap.tracks.find((track) => track.id === current?.id)
              || refreshedMap.tracks.find((track) => track.id === result.routeEvidence?.trackId)
              || refreshedMap.tracks[0] || null);
          }
        }
        if (reasonCode || !value) {
          const refreshed = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}`).catch(() => null);
          const data = refreshed?.ok ? await refreshed.json().catch(() => null) as { monitor?: MonitorState } | null : null;
          if (data?.monitor && paperNetworkSpaceRef.current === spaceId) setMonitor(data.monitor);
        }
      } catch {
        if (paperNetworkSpaceRef.current === spaceId) {
          const message = locale === "zh" ? "未能确认反馈保存，请重试。" : "Could not confirm the save. Please retry.";
          setToast(message); setFeedbackReceipt(current => current ? {...current,error:message} : current);
        }
      } finally {
        feedbackSaving.current = false;
        setFeedbackBusy(false);
      }
    })();
  };

  const openRecommendationMemory = async () => {
    const spaceId = activeSpace.id;
    try {
      const response = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}`);
      if (!response.ok) throw new Error();
      const data = await response.json() as {monitor?:MonitorState};
      if (!data.monitor) throw new Error();
      if (paperNetworkSpaceRef.current !== spaceId) return;
      setMonitor(data.monitor); navigate("memory", undefined, {memorySection:'preferences'}); setFeedbackReceipt(null);
    } catch { if (paperNetworkSpaceRef.current === spaceId) {
      const message = locale === "zh" ? "偏向暂未读取，请重试。已保存的反馈仍然保留。" : "Could not load interests. Your saved feedback is retained; please retry.";
      setToast(message); setFeedbackReceipt(current => current ? {...current,error:message} : current);
    } }
  };

  const requestPaperDecision = (paper: MonitorPaper, kind: "relevant" | "not_relevant") => {
    if (feedbackSaving.current) return;
    setFeedbackNote("");
    setFeedbackPrompt({ paper, kind });
  };

  const chooseFeedbackReason = (reasonCode: string) => {
    if (!feedbackPrompt) return;
    saveFeedback(feedbackPrompt.paper, feedbackPrompt.kind, reasonCode, feedbackNote);
  };

  const memorySpaceRef = useRef(activeSpace.id);
  useEffect(() => { memorySpaceRef.current = activeSpace.id; }, [activeSpace.id]);
  const updateMemorySignal = async (signal: PreferenceSignal, active: boolean) => {
    const spaceId = activeSpace.id;
    try {
      const response = await fetch("/api/preference-signals", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spaceId, signalId: signal.id, active }) });
      if (!response.ok) return false;
      if (memorySpaceRef.current === spaceId) setMonitor(current => current ? { ...current, preferenceSignals: [...(current.preferenceSignals || []).filter(item => item.id !== signal.id), ...(active ? [signal] : [])] } : current);
      return true;
    } catch { return false; }
  };

  const returnPaperToInbox = (paper: MonitorPaper) => {
    const kind = paper.feedback === "not_relevant" || paper.feedback === "relevant" ? paper.feedback : "save";
    if (kind === "save" && !paper.saved) return;
    saveFeedback(paper, kind, undefined, "", false);
  };

  const updateReadingProgress = async (paper: MonitorPaper, status: MonitorPaper["readingStatus"], note = paper.readingNote || "", analyze = false) => {
    if (readingWriteRef.current.has(paper.id)) return;
    const write = { analyze };
    readingWriteRef.current.set(paper.id, write);
    setReadingWrites(new Map(readingWriteRef.current));
    const spaceId = activeSpace.id;
    const isCurrent = () => paperNetworkSpaceRef.current === spaceId && readingWriteRef.current.get(paper.id) === write;
    const ownsReader = () => viewingPaper(spaceId, paper.id);
    if (ownsReader()) setNoteSaveError("");
    try {
      const response = await fetch("/api/library", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, paperId: paper.id, status, note, analyze }),
      });
      if (!response.ok) throw new Error("reading progress update failed");
      const result = await response.json() as { ok?: boolean; note?: string; memoryAnalysis?: { status?: string } | null };
      if (result?.ok !== true) throw new Error("reading progress was not confirmed");
      if (!isCurrent()) return;
      const savedNote = typeof result.note === "string" ? result.note : note.trim().slice(0, 3000);
      const noteChanged = savedNote !== (paper.readingNote || "");
      const updatePaper = (item: MonitorPaper): MonitorPaper => item.id === paper.id ? {
        ...item, readingStatus: status, readingNote: savedNote, userState: paperUserStateView({ ...item, readingStatus: status })
      } : item;
      const refresh = ++readingRefreshRef.current;
      setLibraryRevision(n=>n+1);
      taskBriefState.patchPaper(paper.id,{readingStatus:status});
      clearSessionDraft(sessionDraftKey(user.userId, spaceId, `note:${paper.id}`), note);
      if (ownsReader()) {
        setPaperNoteDraft(current => current === note || current === (paper.readingNote || "") ? savedNote : current);
        setNoteDraftUnavailable(false);
        setSavedReadingId(`${spaceId}:${paper.id}`);
      }
      if(ownsReader()&&!demo&&workspaceSession?.mode==='browser'&&noteChanged&&savedNote){
        try{if(!localStorage.getItem("pi-note-recovery-shown")){setShowNoteRecovery(true);localStorage.setItem("pi-note-recovery-shown","1")}}catch{setShowNoteRecovery(true)}
      }
      setSelectedMonitorPaper((current) => current?.id === paper.id ? updatePaper(current) : current);
      setMonitor((current) => {
        if (!current) return current;
        const papers = current.papers.map(updatePaper);
        const historyPapers = (current.historyPapers || current.papers).map(updatePaper);
        return { ...current, papers, historyPapers, historyCounts: historyCountsFor(historyPapers,current.historyCounts,current.historyPapers||current.papers),
          preferenceSignals: noteChanged ? current.preferenceSignals?.filter(signal => signal.sourceType !== "reading_note" || signal.sourcePaperId !== paper.id) : current.preferenceSignals,
          readingMemories: noteChanged ? current.readingMemories?.filter(memory => memory.paperId !== paper.id) : current.readingMemories };
      });
      setLearningReloadNonce((current) => current + 1);
      if (analyze || demo || noteChanged || status !== paper.readingStatus) {
        const refreshed = await fetch("/api/monitor?spaceId=" + encodeURIComponent(spaceId), { signal: AbortSignal.timeout(15_000) }).catch(() => null);
        const data = refreshed?.ok ? await refreshed.json().catch(() => null) as { monitor?: MonitorState } | null : null;
        if (!isCurrent()) return;
        if (data?.monitor && refresh === readingRefreshRef.current) setMonitor(data.monitor);
      }
      if (!ownsReader() && view === "paper-detail") return;
      if (analyze) {
        setToast(result.memoryAnalysis?.status === "ready"
          ? (locale === "zh" ? "阅读笔记已由 Pi 沉淀到研究记忆" : "Pi added this note to research memory")
          : result.memoryAnalysis?.status === "needs_more_context"
            ? (locale === "zh" ? "笔记已保存；再写具体一些后即可让 Pi 沉淀" : "Note saved; add more detail for Pi to synthesize it")
            : (locale === "zh" ? "笔记已保存，智能沉淀暂未完成" : "Note saved; memory synthesis is pending"));
      } else {
        setToast(locale === "zh" ? `阅读记录已保存 · ${readingStatusLabel(status, locale)}` : `Reading status updated to ${readingStatusLabel(status, locale)}`);
      }
    } catch {
      if (!isCurrent()) return;
      if (ownsReader()) {
        setNoteSaveError(locale === "zh" ? "保存失败，输入仍保留。请重试。" : "Save failed. Your input is preserved. Retry.");
      } else {
        setToast(locale === "zh" ? `未能确认《${paper.title}》的阅读记录已保存。请返回该论文核对。` : `Could not confirm the save for “${paper.title}”. Reopen the paper to check it.`);
      }
    } finally {
      if (isCurrent()) {
        readingWriteRef.current.delete(paper.id);
        setReadingWrites(new Map(readingWriteRef.current));
      }
    }
  };

  const openMonitorPaper = (paper: MonitorPaper, returnView: View = view === "learn" ? "learn" : view === "library" ? "library" : "today", readingFocus?: string, researchTrackId?:string) => {
    const openedPaper = { ...paper, openedAt: new Date().toISOString(), userState: paper.userState === "unseen" ? "seen" as const : paper.userState };
    setPaperReturnView(returnView);
    setWorkbookPaperFocus(readingFocus||'');
    setNoteSaveError(""); setNoteDraftUnavailable(false); setShowNoteRecovery(false);
    setSelectedMonitorPaper(openedPaper);
    setPaperNoteDraft(paper.readingNote || "");
    setMonitor((current) => {
      if (!current) return current;
      const updatePaper = (item: MonitorPaper): MonitorPaper => item.id === paper.id ? openedPaper : item;
      const historyPapers = (current.historyPapers || current.papers).map(updatePaper);
      // Saving and reading can share a document with Today. A new manual
      // record is missing from its pre-save history, even after opening it.
      // Never infer a higher total from a partial page of an existing library.
      if (returnView === "library" && paper.analysisSource === "library" &&
          paper.qualityStage === "discovered" && current.historyCounts?.all === historyPapers.length &&
          !historyPapers.some(item => item.id === paper.id)) historyPapers.unshift(openedPaper);
      return { ...current, papers: current.papers.map(updatePaper), historyPapers, historyCounts: historyCountsFor(historyPapers,current.historyCounts,current.historyPapers||current.papers) };
    });
    fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        spaceId: activeSpace.id,
        paperId: paper.id,
        kind: "open",
        value: true,
        eventKey: engagementEventKey(paper.id, "detail_open"),
        context: returnView,
      }),
    }).catch(() => undefined);
    navigate("paper-detail", workbookTrackId, { id: paper.id, from: returnView, readingFocus, ...(researchTrackId?{track:researchTrackId}:{}) });
  };

  const showPaperLoadError = (paperId: string, from: View) => {
    setRequestedLocation({ view: "paper-detail", id: paperId, space: activeSpace.id, from, track: from === "workbook" ? workbookTrackId || undefined : selectedThread?.id, tab: researchRouteTab });
    setNavigationIssue("paper");
  };

  const refreshOpenedPaperReview = async () => {
    const spaceId=activeSpace.id,paperId=selectedMonitorPaper?.id;
    if(!paperId)return;
    const response=await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}&paperId=${encodeURIComponent(paperId)}`,{signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error("Review refresh unavailable");
    const data=await response.json() as {monitor?:MonitorState};
    const paper=data.monitor?.historyPapers?.find(item=>item.id===paperId);
    if(!paper||!data.monitor)throw Error("Updated review missing");
    if(paperNetworkSpaceRef.current!==spaceId)return;
    setMonitor(data.monitor);
    setSelectedMonitorPaper(current=>current?.id===paperId?{...paper,readingNote:current.readingNote,readingStatus:current.readingStatus}:current);
  };

  const openLearningResource = async (resource: LearningResource) => {
    const paperId = learningResourcePaperId(resource);
    if (!paperId || openingLearningResourceId) return;
    const spaceId = activeSpace.id;
    const requestId = ++learningPaperRequestRef.current;
    setOpeningLearningResourceId(resource.id);
    try {
      let paper = historyPapers.find((item) => item.id === paperId);
      if (!paper) paper=await readSavedPaper<MonitorPaper>(spaceId,paperId);
      if (requestId !== learningPaperRequestRef.current || paperNetworkSpaceRef.current !== spaceId) return;
      if (!paper) throw new Error("paper unavailable");
      openMonitorPaper(paper, "learn");
    } catch {
      if (requestId === learningPaperRequestRef.current && paperNetworkSpaceRef.current === spaceId) {
        showPaperLoadError(paperId, "learn");
      }
    } finally {
      if (requestId === learningPaperRequestRef.current && paperNetworkSpaceRef.current === spaceId) setOpeningLearningResourceId(null);
    }
  };

  const openRoutePaper = async (paperId: string, returnView: View = "thread-detail", task?:{trackId:string;question:string}) => {
    const spaceId = activeSpace.id;
    const originHash=window.location.hash;
    const requestId = ++learningPaperRequestRef.current;
    try {
      let paper = historyPapers.find(item => item.id === paperId);
      if (!paper) {
        setToast(locale === "zh" ? "正在读取这篇论文…" : "Loading this paper…");
        paper=await readSavedPaper<MonitorPaper>(spaceId,paperId);
      }
      if (paperNetworkSpaceRef.current !== spaceId || learningPaperRequestRef.current !== requestId) return;
      if (!paper) throw new Error("paper unavailable");
      const route=task?researchMap.tracks.find(t=>t.id===task.trackId):returnView==='thread-detail'?selectedThread:null;
      let problem=researchProblemTrackRef.current===`${spaceId}:${route?.id}`?researchProblemState?.problem:undefined;
      if(route&&!task?.question&&researchProblemTrackRef.current!==`${spaceId}:${route.id}`){
        const response=await fetch(`/api/research-problem?spaceId=${encodeURIComponent(spaceId)}&trackId=${encodeURIComponent(route.id)}`,{signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw Error('research question unavailable');
        const data=await response.json() as {problemState?:ResearchProblemState};
        if(!data.problemState)throw Error('research question unavailable');
        problem=data.problemState.problem;
      }
      if(paperNetworkSpaceRef.current!==spaceId||learningPaperRequestRef.current!==requestId||window.location.hash!==originHash)return;
      const question=task?.question||(route?(problem?.status==='active'?problem.question:locale==='zh'?route.titleZh:route.titleEn):'');
      if(route)setSelectedThread(route);
      openMonitorPaper(paper, returnView, question.slice(0,1000)||undefined, task?.trackId||route?.id);
    } catch {
      if (paperNetworkSpaceRef.current === spaceId && learningPaperRequestRef.current === requestId) showPaperLoadError(paperId, returnView);
    }
  };

  const openResearchQuestion=async(trackId:string)=>{
    const spaceId=activeSpace.id;
    try{
      let route=researchMap.tracks.find(t=>t.id===trackId);
      if(!route){const data=await readResearchMapState(spaceId);if(paperNetworkSpaceRef.current!==spaceId)return;setResearchMap(data);route=data.tracks.find(t=>t.id===trackId);}
      if(!route)throw Error();
      openThread(route,'problem');
    }catch{setToast(locale==='zh'?'原研究问题暂未载入，已有阅读和输入仍保留。':'The original question could not load. Reading and input are preserved.');}
  };

  const openWorkbook = (trackId: string, task?: GraphTaskContext, origin?:{view:View;hash:string}, workbookId = "",
    destination?:Pick<WorkspaceLocation,"workbookPanel"|"workbookFocus"|"workbookDimension">) => {
    if(!beginComparison(trackId,task,workbookId,origin?.view||view))setToast(locale==='zh'?'无法暂存比较选择，请保留当前页面。':'Selection storage unavailable; keep this page open.');
    const panel=destination?.workbookPanel||"evidence",focus=destination?.workbookFocus,dimension=destination?.workbookDimension;
    if(destination)setWorkbookViewState({panel,focus:focus||"",dimension:dimension||""});
    navigate("workbook", trackId, { from: origin?.view||view, ...(origin?{returnTo:origin.hash}:{}), workbookId: workbookId || undefined,
      workbookPanel:panel,workbookFocus:focus,workbookDimension:dimension });
  };

  const resumeRouteComparison=(trackId:string,workbookId:string,check:boolean)=>{
    const saved=savedComparisonLocation(readComparisonLocation(user.userId,activeSpace.id,trackId),activeSpace.id)?.workbook;
    const target=check?{workbookPanel:"task" as const}:saved?.workbookId===workbookId?saved:undefined;
    openWorkbook(trackId,undefined,undefined,workbookId,target);
  };

  const returnFromPractice=(focusResults=false)=>{
    if(!comparisonPractice?.track || !comparisonPractice.workbookId)return;
    const {track,workbookId}=comparisonPractice;
    const origin=comparisonPractice.returnTo?readWorkspaceLocation(comparisonPractice.returnTo):null;
    const target:WorkspaceLocation=origin?.view==="workbook"&&origin.space===activeSpace.id&&origin.id===track&&
      (!origin.workbookId||origin.workbookId===workbookId) ? origin :
      {view:"workbook",id:track,space:activeSpace.id,workbookPanel:"task",from:"today",returnTo:workspaceHash({view:"today",space:activeSpace.id})};
    const panel=focusResults?"task":target.workbookPanel||"evidence";
    const focus=focusResults?"practice-results":target.workbookFocus;
    // Commit the visible panel with the address. The hidden workbook may
    // finish refreshing before the next animation frame. Keep local edits
    // on an already mounted version and pin cold returns to the saved ID.
    if(loadedWorkbookRef.current!==`${activeSpace.id}:${track}:${workbookId}`){
      loadedWorkbookRef.current="";
      setWorkbookTask(undefined);
      setWorkbookVersionId(workbookId);
    }
    setWorkbookTrackId(track);
    setWorkbookReturnView(target.from||"threads");
    setWorkbookViewState({panel,focus:focus||"",dimension:target.workbookDimension||""});
    navigate("workbook",track,{
      ...target,from:target.from||"threads",returnTo:target.returnTo,workbookId,
      workbookPanel:panel,workbookFocus:focus,workbookDimension:target.workbookDimension,
    });
  };

  const returnFromWorkbook=async()=>{
    if(workbookReturnView!=="thread-detail"){navigate(workbookReturnView);return;}
    const hash=window.location.hash,spaceId=activeSpace.id;
    const location=readWorkspaceLocation(hash);
    const origin=location.returnTo?readWorkspaceLocation(location.returnTo):null;
    const trackId=origin?.view==="thread-detail"&&origin.space===spaceId?origin.id:workbookTrackId;
    try{
      let route=researchMap.tracks.find(t=>t.id===trackId);
      if(!route){
        const map=await readResearchMapState(spaceId);
        if(paperNetworkSpaceRef.current!==spaceId||window.location.hash!==hash)return;
        route=map.tracks.find(t=>t.id===trackId);
        if(!route)throw Error();
        setResearchMap(map);
      }
      setSelectedThread(route);
      navigate("thread-detail",workbookTrackId,{id:route.id,tab:origin?.tab||"start"});
    }catch{setToast(locale==='zh'?'原路线暂未载入，已保存的比较仍保留，请重试返回。':'The original route could not load. Your saved comparison is preserved; retry returning.');}
  };

  const compareFromReading=async()=>{
    const hash=window.location.hash,location=readWorkspaceLocation(hash),spaceId=activeSpace.id,paperId=selectedMonitorPaper?.id;
    if(!location.track||!paperId||readingComparisonBusy)return;
    setReadingComparisonBusy(true);
    try{
      const response=await fetch(...workbookLookup({spaceId,trackId:location.track,mode:'selection',
        canonicalIds:[],focus:workbookPaperFocus,paperId},AbortSignal.timeout(20000)));
      if(!response.ok)throw Error();
      const data=await response.json() as {workbook:WorkbookState};
      if(paperNetworkSpaceRef.current!==spaceId||window.location.hash!==hash)return;
      const source=data.workbook.candidates.find(s=>s.id===paperId);
      if(!source){setToast(locale==='zh'?'这篇论文尚不符合比较所需的摘要核验条件，阅读与笔记仍可继续。':'This paper is not eligible for evidence comparison yet. Reading and notes remain available.');return;}
      const prior=routeSelectionTrackId===location.track?routeSelection.value.papers:[];
      const present=prior.some(p=>p.canonicalId.toLowerCase()===source.canonicalId.toLowerCase());
      if(!present&&prior.length>=3){setToast(locale==='zh'?'已选三篇论文，请先移除一篇再加入当前论文。':'Three papers selected. Remove one before adding this paper.');return;}
      const papers=present?prior:[...prior,{canonicalId:source.canonicalId,title:source.title}];
      const question=routeSelectionTrackId===location.track?routeSelection.value.question||workbookPaperFocus:workbookPaperFocus;
      if(routeSelectionTrackId===location.track)routeSelection.change({spaceId,question,papers});
      const origin=location.returnTo?readWorkspaceLocation(location.returnTo):null;
      const from=origin?.space===spaceId&&['thread-detail','today'].includes(origin.view)?origin.view:paperReturnView;
      openWorkbook(location.track,{spaceId,question,papers},{view:from,hash:location.returnTo||workspaceHash({view:from,space:spaceId,id:from==='thread-detail'?location.track:undefined,tab:location.tab})});
    }catch{setToast(locale==='zh'?'比较材料暂未载入，阅读内容和输入仍保留，请重试。':'Comparison sources could not load. Your reading and input are preserved; retry.');}
    finally{setReadingComparisonBusy(false)}
  };

  const openWorkbookPaper = async (source: WorkbookSource, focus: string, returnView: 'workbook' | 'learn' = 'workbook') => {
    const spaceId = activeSpace.id;
    const requestId = ++learningPaperRequestRef.current;
    try {
      let paper = historyPapers.find(p => p.id === source.id);
      if (!paper) paper=await readSavedPaper<MonitorPaper>(spaceId,source.id);
      if (paperNetworkSpaceRef.current !== spaceId || learningPaperRequestRef.current !== requestId) return;
      if (!paper) throw new Error("paper unavailable");
      workbookScrollRef.current = window.scrollY;
      setWorkbookPaperFocus(focus); openMonitorPaper(paper, returnView, focus);
    } catch {
      if (paperNetworkSpaceRef.current === spaceId && learningPaperRequestRef.current === requestId) showPaperLoadError(source.id, returnView);
    }
  };

  const sharePaperSnapshot = (paper: MonitorPaper) => {
    if (demo || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setSnapshotDraft({ spaceId: activeSpace.id, kind: "paper", papers: [{ id: paper.id, title: paper.title }] });
  };

  const openResearchImport = () => {
    const savedDraft = researchImports.find((item) => item.status === "draft") || null;
    setImportDraft(savedDraft);
    if (savedDraft) setImportSourceKind(savedDraft.sourceKind);
    setImportFiles([]);
    setPastedMaterial("");
    setSafetyConfirmed(false);
    setImportOpen(true);
  };

  const addMaterialFiles = async (list: FileList | null) => {
    if (!list?.length || parsingMaterials) return;
    setParsingMaterials(true);
    let blocked = false;
    try {
      const next = [...importFiles];
      for (const file of Array.from(list).slice(0, Math.max(0, MATERIAL_FILE_LIMIT - next.length))) {
        const relativeName = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        if (materialNameWarning.test(relativeName)) {
          blocked = true;
          continue;
        }
        if (next.some((item) => item.name === relativeName && item.chars === file.size)) continue;
        try {
          const extracted = (await extractMaterialText(file)).replace(/\r\n?/g, "\n").trim();
          if (!extracted) continue;
          next.push({ name: relativeName.slice(0, 180), text: extracted.slice(0, MATERIAL_CHAR_LIMIT), chars: extracted.length, truncated: extracted.length > MATERIAL_CHAR_LIMIT });
        } catch {
          // Unsupported or unreadable files are skipped; the visible list remains authoritative.
        }
      }
      setImportFiles(next.slice(0, MATERIAL_FILE_LIMIT));
      if (blocked) setToast(t.suspiciousBlocked);
    } finally {
      setParsingMaterials(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (folderInputRef.current) folderInputRef.current.value = "";
    }
  };

  const analyzeResearchImport = async () => {
    if (analyzingImport || !safetyConfirmed) return;
    const pasted = pastedMaterial.trim();
    const files = [...importFiles.map(({ name, text }) => ({ name, text }))];
    if (pasted) files.push({ name: locale === "zh" ? "粘贴的聊天记录.txt" : "pasted-conversation.txt", text: pasted.slice(0, MATERIAL_CHAR_LIMIT) });
    if (!files.length) return;
    setAnalyzingImport(true);
    try {
      const response = await fetch("/api/research-imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, sourceKind: importSourceKind, files, safetyConfirmed: true, locale }),
      });
      const data = await response.json() as { import?: ResearchImportRecord | null; error?: string };
      if (!response.ok || !data.import) throw new Error(data.error || "import failed");
      setResearchImports((current) => [data.import!, ...current.filter((item) => item.id !== data.import!.id)]);
      setImportFiles([]);
      setPastedMaterial("");
      setSafetyConfirmed(false);
      if (data.import.status === "confirmed") {
        setImportOpen(false);
        setToast(t.profileConfirmed);
      } else {
        setImportDraft(data.import);
      }
    } catch (error) {
      const message = error instanceof Error && error.message && error.message !== "import failed" ? error.message : t.importFailed;
      setToast(message);
    } finally {
      setAnalyzingImport(false);
    }
  };

  const editImportAnalysis = (update: (analysis: ResearchProfileAnalysis) => ResearchProfileAnalysis) => {
    setImportDraft((current) => current ? { ...current, analysis: update(current.analysis) } : current);
  };

  const saveImportDecision = async (action: "confirm" | "discard") => {
    if (!importDraft || savingImport) return;
    setSavingImport(true);
    try {
      const response = await fetch("/api/research-imports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, importId: importDraft.id, action, analysis: importDraft.analysis }),
      });
      const data = await response.json() as { import?: ResearchImportRecord | null; error?: string };
      if(!currentMonitorVisit())return;
      if (!response.ok || !data.import) throw new Error(data.error || "save failed");
      setResearchImports((current) => action === "discard" ? current.filter((item) => item.id !== data.import!.id) : [data.import!, ...current.filter((item) => item.id !== data.import!.id)]);
      if (action === "confirm") {
        void fetch(`/api/monitor?spaceId=${encodeURIComponent(activeSpace.id)}`)
          .then((monitorResponse) => monitorResponse.json() as Promise<{ monitor?: MonitorState }>)
          .then((monitorData) => { if (monitorData.monitor) setMonitor(monitorData.monitor); })
          .catch(() => undefined);
      }
      setImportDraft(null);
      setImportOpen(false);
      setToast(action === "confirm" ? t.profileConfirmed : locale === "zh" ? "画像草稿已放弃" : "Profile draft discarded");
    } catch {
      setToast(t.importFailed);
    } finally {
      setSavingImport(false);
    }
  };

  const askAboutMonitorPaper = (paper: MonitorPaper) => {
    askRequest.current++;
    setAsking(false);
    setAskContext({paperId:paper.id});
    setAskError("");
    setAnswer("");
    recordPaperEngagement(paper, "ask_pi", { context: "paper_detail" });
    setQuestion(locale === "zh" ? `请结合当前研究空间分析这篇论文：${paper.title}` : `Analyze this paper in the context of the current research space: ${paper.title}`);
    setAskOpen(true);
  };

  const organizeResearchRoutes = async (action: "initialize" | "structure") => {
    if (mapAction || !activeSpaceSupportsLearning) return;
    const spaceId = activeSpace.id;
    setMapAction(action);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spaceId, action }),
      });
      if (!response.ok) throw new Error("Unable to organize routes");
      const data = await response.json() as ResearchMapState;
      if (paperNetworkSpaceRef.current === spaceId) setResearchMap(data);
    } catch {
      if (paperNetworkSpaceRef.current === spaceId) setToast({tone:"error", message:locale === "zh" ? "路线暂未更新，请稍后重试" : "Routes could not be updated. Try again."});
    } finally {
      if (paperNetworkSpaceRef.current === spaceId) setMapAction(null);
    }
  };

  const openThread = (thread: ResearchTrack, tab: ResearchRouteTab | "gaps" = "evidence", routeFocus?: WorkspaceLocation["routeFocus"]) => {
    setSelectedThread(thread);
    if (selectedThread?.id !== thread.id) setResearchProblemState(null);
    setResearchSynthesis(null);
    const remembered = readSessionDraft(routeMaterialsKey(thread.id))?.value;
    const materials = remembered ? routeMaterialLocation(readWorkspaceLocation(remembered)) : {};
    navigate("thread-detail", undefined, { ...materials, id: thread.id, tab:resolveResearchRouteTab(tab), routeFocus, libraryQuery:undefined, libraryScope:undefined, libraryPage:undefined, libraryFocus:undefined, ...(tab==="gaps"?{materialSearch:true as const}:{}) });
    void fetch("/api/research-map", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ spaceId: activeSpace.id, action: "activity", trackId: thread.id, activityKind: "track_opened" }),
    }).catch(() => undefined);
  };

  const openLibraryForExploration = () => {
    const origin = readWorkspaceLocation(window.location.hash);
    if (origin.graphFrom === "library" && origin.returnTo) {
      navigate("library");
      return;
    }
    navigate("library", undefined, {
      track: origin.graphCompareTrack || origin.graphTrack || libraryComparisonTrackId || undefined,
      libraryQuery: origin.libraryQuery,
      libraryPage: origin.libraryPage,
    });
  };

  const collectFromLibrary = (trackId:string) => {
    const origin=readWorkspaceLocation(window.location.hash);
    navigate("library", undefined, {track:trackId,libraryCollection:trackId,from:"thread-detail",returnTo:window.location.hash,
      libraryQuery:origin.materialQuery,libraryPage:undefined,libraryFilter:"all",libraryStage:undefined,libraryTag:undefined,libraryInbox:undefined});
  };

  const saveLibraryCollection = async (paper:MonitorPaper,status:"included"|"excluded",category:string) => {
    const spaceId=activeSpace.id,trackId=libraryCollection,key=spaceId+":"+trackId;
    setCollectionSave({key,paper:paper.id,error:""});
    try {
      const response=await fetch("/api/library-catalog",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({spaceId,trackId,paperId:paper.id,status,category})});
      if(!response.ok)throw new Error("Unable to save material");
      setLibraryRevision(value=>value+1);
      setCollectionSave(current=>current.key===key?{key,paper:"",error:""}:current);
    } catch {
      setCollectionSave(current=>current.key===key?{key,paper:"",error:locale==="zh"?"材料状态暂未保存，请重试。":"Could not save the paper. Try again."}:current);
    }
  };

  const exploreRoutePaper = (track:ResearchTrack, paperId:string) => {
    const target:Partial<WorkspaceLocation> = {graph:'all',graphFrom:'thread-detail',graphSurface:'routes',graphMode:'citations',
      graphTrack:track.id,graphFocus:paperId,graphScope:undefined,libraryFocus:undefined,libraryNeighbor:undefined,
      returnTo:window.location.hash};
    restorePaperNetworkNavigation({...target,view:'threads'});
    setLibraryGraphPaperId('');
    setGraphReturnView('thread-detail');
    setResearchMapMode('papers');
    setGraphDetailsOpen(false);
    resetResearchNetworkExpansion([]);
    setPaperNetworkOriginCanonicalIds([]);
    setLibraryViewState({query:'',scope:'related',page:1,focusId:''});
    navigate('threads',workbookTrackId,target);
  };

  const recordMapPaperOpen = (threadId: string) => {
    void fetch("/api/research-map", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ spaceId: activeSpace.id, action: "activity", trackId: threadId, activityKind: "paper_opened" }),
    }).catch(() => undefined);
  };

  const refreshPaperNetwork = async (refreshMode: "all" | "verified" | "pi" = "verified") => {
    if (paperNetworkLoading || researchMap.paperNetwork.paperCount < 2) return;
    const spaceId = activeSpace.id;
    let failedPhase: Exclude<PaperNetworkBuildPhase, null> = refreshMode === "pi" ? "pi" : "verified";
    setPaperNetworkLoading(true);
    try {
      if (refreshMode !== "pi") {
        setPaperNetworkBuildPhase("verified");
        const verified = await requestPaperNetworkBuildPhase(spaceId, "verified", true);
        if (paperNetworkSpaceRef.current !== spaceId) return;
        setResearchMap(verified);
      }
      if (refreshMode !== "verified") {
        failedPhase = "pi";
        setPaperNetworkBuildPhase("pi");
        const curated = await requestPaperNetworkBuildPhase(spaceId, "pi", true);
        if (paperNetworkSpaceRef.current !== spaceId) return;
        setResearchMap(curated);
      }
      setToast(refreshMode === "verified"
        ? (locale === "zh" ? "已核验当前论文库中的真实引用" : "Verified citations in the current paper library")
        : refreshMode === "pi"
          ? (locale === "zh" ? "Pi 已重新分析论文关系" : "Pi re-analyzed the paper relationships")
          : (locale === "zh" ? "论文网络已根据当前真实论文更新" : "The paper network now reflects the current real papers"));
    } catch {
      if (paperNetworkSpaceRef.current === spaceId) {
        setResearchMap((current) => ({ ...current, paperNetwork: { ...current.paperNetwork, status: "partial", error: `${failedPhase === "verified" ? "citation" : "pi"}: network request interrupted` } }));
        setToast(locale === "zh" ? "论文关系暂时无法更新，已有节点仍可浏览" : "Relationships could not refresh; existing nodes remain available");
      }
    } finally {
      if (paperNetworkSpaceRef.current === spaceId) {
        setPaperNetworkBuildPhase(null);
        setPaperNetworkLoading(false);
      }
    }
  };

  const askAboutNetworkPaper = (node: NetworkPaperNode) => {
    askRequest.current++;
    setAsking(false);
    setAskContext({trackId:node.track.id,routePaperId:node.paper.id});
    setAskError("");
    setAnswer("");
    setQuestion(locale === "zh"
      ? `请结合当前研究空间，解释《${node.paper.title}》在“${node.track.titleZh}”发展路线中的位置，以及它与前后代表论文的关键关系。`
      : `Explain where “${node.paper.title}” sits in the “${node.track.titleEn}” development route and its key relationships to representative work before and after it.`);
    setAskOpen(true);
  };

  const askAboutResearchRoute = (thread: ResearchTrack, focus: "assessment" | "gap" | "agenda" | "follow-up" = "assessment") => {
    askRequest.current++;
    setAsking(false);
    const followUp = focus === "follow-up" && !researchSynthesis?.stale && Boolean(researchSynthesis?.statements.length);
    setAskContext({trackId:thread.id, ...(followUp ? { evidenceView: "progress" as const } : {})});
    setAskError("");
    setAnswer("");
    const title = locale === "zh" ? thread.titleZh : thread.titleEn;
    const focusPrompt = focus === "gap"
      ? (locale === "zh" ? `请基于当前真实论文，分析“${title}”的证据缺口，解释还缺什么证据，并给出下一步可核验的检索和阅读建议。` : `Using the current real papers, analyze the evidence gap in “${title}” and propose a verifiable next search and reading plan.`)
      : focus === "agenda"
        ? (locale === "zh" ? `请把“${title}”当前的关键机会、观察信号和证据缺口拆成一个可执行的研究议程，并明确每一步应核对哪些论文证据。` : `Turn the current opportunity, watch signal, and evidence gap for “${title}” into an actionable research agenda with paper evidence to verify at every step.`)
        : (locale === "zh" ? `请基于“${title}”路线中的真实论文解释当前判断、关键机会和主要不确定性，并明确区分已确认纳入的论文、路线参考材料与已完成书目和摘要证据核对的推荐。` : `Explain the current assessment, key opportunity, and main uncertainty for “${title}” using its real papers, separating confirmed route papers, route reference material, and recommendations that passed bibliographic and abstract evidence checks.`);
    if (!(followUp && staleQuestionTrack === thread.id && askContext.trackId === thread.id)) {
      setQuestion(focus === "follow-up" ? "" : focusPrompt);
    }
    setStaleQuestionTrack("");
    setAskOpen(true);
  };

  const openRouteLearningPath = (thread: Pick<ResearchTrack, "id" | "titleZh" | "titleEn">, task?: GraphTaskContext) => {
    setLearningTask(task);
    setLearningPlannerOpen(true);
    const target = locale === "zh" ? thread.titleZh : thread.titleEn;
    learningIntentRef.current = { spaceId: activeSpace.id, trackId: thread.id, target };
    setLearningTarget(target);
    setLearningTargetTrackId(thread.id);
    setLearningScopeDirty(false);
    navigate("learn",undefined,{track:thread.id,...(view==="thread-detail"&&researchRouteTab==="problem"&&selectedThread?.id===thread.id?
      {from:"thread-detail" as const,returnTo:workspaceHash({...readWorkspaceLocation(window.location.hash),routeFocus:"reading"})}:{})});
  };

  const startRecommendedResearch = (track: Pick<ResearchTrack, "id" | "titleZh" | "titleEn">, task: GraphTaskContext) => {
    if (task.spaceId !== activeSpace.id) return;
    openRouteLearningPath(track, task);
    void readResearchMapState(task.spaceId).then(data => {
      if (paperNetworkSpaceRef.current === task.spaceId) setResearchMap(data);
    }).catch(() => {});
  };

  const setResearchDirectionRole = async (thread: ResearchTrack, userRole: ResearchDirectionRole) => {
    if (mapAction) return;
    setMapAction(`role:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, userRole }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "role update failed");
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
    } catch {
      setToast({tone:"error", message:locale === "zh" ? "方向定位暂时无法保存" : "Could not save the direction role"});
    } finally {
      setMapAction(null);
    }
  };

  const setResearchDirectionMonitoring = async (thread: ResearchTrack, monitoringStatus: "active" | "paused") => {
    if (mapAction) return;
    setMapAction(`monitoring:${thread.id}`);
    setRouteNotice(null);
    try {
      const response = await fetch("/api/research-map", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, monitoringStatus }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "monitoring status update failed");
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setResearchMap(data);
      setSelectedThread(current => current?.id === thread.id ? data.tracks.find(item => item.id === thread.id) || current : current);
    } catch {
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"monitoring", error:true, message:locale === "zh" ? "每日扫描设置未能保存，请重试。" : "Could not save the daily scan setting. Try again."});
    } finally {
      if (paperNetworkSpaceRef.current === activeSpace.id) setMapAction(null);
    }
  };

  const proposeResearchRouteEvolution = async (thread: ResearchTrack) => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`evolution-propose:${thread.id}`);
    setRouteNotice(null);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, action: "propose-evolution" }),
      });
      const data = await response.json() as ResearchMapState & { error?: string; routeScopeRetained?: boolean; cached?: boolean };
      if (!response.ok) throw new Error(data.error || "route evolution proposal failed");
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setResearchMap(data);
      setSelectedThread(current => current?.id === thread.id ? data.tracks.find(item => item.id === thread.id) || current : current);
      if (data.routeScopeRetained || data.cached) setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"scope",
        message:data.routeScopeRetained ? (locale === "zh" ? "已评估，建议继续沿当前方向阅读。" : "Scope reviewed. Keep the current direction.") :
          (locale === "zh" ? "当前建议已涵盖最新证据。" : "This suggestion covers the latest evidence.")});
    } catch {
      setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"scope", error:true, message:locale === "zh" ? "此次评估未完成，可重新评估。" : "The review could not finish. Try reviewing again."});
    } finally {
      setMapAction(null);
    }
  };

  const decideResearchRouteEvolution = async (thread: ResearchTrack, revisionId: string, decision: "confirm" | "dismiss") => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`evolution-${decision}:${revisionId}`);
    setRouteNotice(null);
    try {
      const response = await fetch("/api/research-map", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: activeSpace.id,
          trackId: thread.id,
          revisionId,
          action: decision === "confirm" ? "confirm-evolution" : "dismiss-evolution",
        }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "route evolution decision failed");
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setResearchMap(data);
      setSelectedThread(current => current?.id === thread.id ? data.tracks.find(item => item.id === thread.id) || current : current);
      setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"scope", message:decision === "confirm"
        ? (locale === "zh" ? "已采用新版本，下次发现将使用新范围。" : "New scope adopted for the next discovery run.")
        : (locale === "zh" ? "已保留当前路线。" : "Current direction kept.")});
    } catch {
      setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"scope", error:true, message:locale === "zh" ? "这次选择未能保存，请重新评估后再试。" : "Could not save this decision. Review the scope and try again."});
    } finally {
      setMapAction(null);
    }
  };

  const curateResearchTrackPaperNode = async (thread: ResearchTrack, paper: ResearchTrackPaper, status: "active" | "deactivated") => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`curate:${paper.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceId: activeSpace.id,
          action: "curate-paper",
          trackId: thread.id,
          paperId: paper.id,
          curationStatus: status,
          curationReasonCode: status === "deactivated" ? "off_topic" : "restored",
        }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "route paper curation failed");
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
      setToast(status === "deactivated"
        ? (locale === "zh" ? "节点已停用；历史与审计记录保留，后续不再作为活跃路线证据供稿" : "Node deactivated. History and audit records remain; it no longer supplies the active route.")
        : (locale === "zh" ? "节点已恢复；路线将保持部分可用，直到下一次补充完成" : "Node restored. The route remains partial until the next refresh completes."));
    } catch (error) {
      setToast(error instanceof Error ? error.message : (locale === "zh" ? "路线节点状态暂时无法更新" : "Could not update the route node"));
    } finally {
      setMapAction(null);
    }
  };

  const expandResearchTrack = async (thread: ResearchTrack, fromList = false) => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(thread.id);
    if (fromList) setRouteNotice(null);
    const report = (message: string, error = false) => {
      if (fromList) setRouteNotice({spaceId:activeSpace.id, trackId:thread.id, area:"search", message, error});
      else setToast(error ? {tone:"error", message} : message);
    };
    const isInitialFill = ["queued", "retryable", "empty", "failed"].includes(thread.buildStatus);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, action: isInitialFill ? "hydrate" : "expand", trackId: thread.id, oneOff: true, force: isInitialFill }),
      });
      const data = await response.json() as ResearchMapState & { reviewQueuedCount?: number; addedCount?: number; routeSourceStatuses?: {status:string}[]; error?: string };
      if (!response.ok) throw new Error(data.error || "expand failed");
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setResearchMap(data);
      const updated = data.tracks.find((item) => item.id === thread.id) || null;
      setSelectedThread(current => current?.id === thread.id ? updated || current : current);
      const zh = locale === "zh";
      if (data.reviewQueuedCount) report(zh ? `找到 ${data.reviewQueuedCount} 篇待评估论文。` : `${data.reviewQueuedCount} papers queued for review.`);
      else if (data.addedCount) report(zh ? `已补充 ${data.addedCount} 篇路线材料。` : `Added ${data.addedCount} papers to this route.`);
      else if (data.routeSourceStatuses?.some(source => source.status === "failed")) report(zh ? "部分来源暂不可用，本次未找到新论文，可稍后再查。" : "Some sources were unavailable. No new papers were found. Try again later.", true);
      else report(zh ? "查找完成，本次没有新论文。" : "Search complete. No new papers this time.");
    } catch {
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      report(locale === "zh" ? "本次查找未完成，请稍后再试。" : "Could not finish this search. Try again.", true);
    } finally {
      if (paperNetworkSpaceRef.current === activeSpace.id) setMapAction(null);
    }
  };

  const scanResearchRouteSignal = async (thread: ResearchTrack, origin: "gap" | "problem") => {
    const hasQuery = origin === "problem"
      ? Boolean(researchProblemState?.assessment?.nextSearchQuery && !researchProblemState.assessment.stale)
      : Boolean((researchSynthesis && selectedThread?.id === thread.id ? researchSynthesis.nextSearchQuery : "") || thread.intelligence?.nextSearchQuery);
    if (mapAction || !hasQuery
      || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`${origin}:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, action: origin === "problem" ? "expand-problem" : "expand-gap", trackId: thread.id, oneOff: true }),
      });
      const data = await response.json() as ResearchMapState & {
        reviewQueuedCount?: number;
        routeBuildDegraded?: boolean;
        routeSourceStatuses?: Array<{ source: string; status: string; error?: string }>;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || `${origin} expansion failed`);
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setResearchMap(data);
      setSelectedThread(current => current?.id === thread.id ? data.tracks.find(item => item.id === thread.id) || current : current);
      const queued = data.reviewQueuedCount || 0;
      const degraded = Boolean(data.routeBuildDegraded || data.routeSourceStatuses?.some((source) => source.status === "failed"));
      setToast(degraded
        ? queued
          ? locale === "zh"
            ? `${queued} 篇候选已进入共享质量队列；部分来源暂不可用，已有结果仍保留`
            : `${queued} candidates entered the shared quality queue; some sources are unavailable and existing results remain`
          : locale === "zh"
            ? "部分论文来源暂不可用，本轮尚未补齐证据；这不代表没有合适论文，已有记录已保留，可稍后重试"
            : "Some paper sources are unavailable, so this pass did not close the gap. This is not a no-paper result; existing records remain available for retry"
        : origin === "problem"
          ? locale === "zh"
            ? (queued ? `围绕研究问题发现的 ${queued} 篇候选已进入共享质量队列` : "健康来源已完成检索，本轮没有新的研究问题候选；检索位置已保存")
            : (queued ? `${queued} research-problem candidates entered the shared quality queue` : "Healthy sources completed the search with no new research-problem candidates; the search position was saved")
          : locale === "zh"
            ? (queued ? `沿缺口发现的 ${queued} 篇候选已进入共享质量队列，将在下一轮审阅` : "健康来源已完成检索，本轮没有新的缺口候选；检索位置已保存")
            : (queued ? `${queued} gap candidates entered the shared queue for the next review pass` : "Healthy sources completed the search with no new gap candidates; the search position was saved"));
    } catch {
      if (paperNetworkSpaceRef.current !== activeSpace.id) return;
      setToast(origin === "problem"
        ? (locale === "zh" ? "研究问题扫描暂时未完成，请先保留当前研判" : "The research-problem scan could not finish; the assessment remains saved")
        : (locale === "zh" ? "证据缺口扫描暂时未完成，请稍后重试" : "The evidence-gap scan could not finish just now"));
    } finally {
      if (paperNetworkSpaceRef.current === activeSpace.id) setMapAction(null);
    }
  };

  const scanResearchRouteGap = (thread: ResearchTrack) => scanResearchRouteSignal(thread, "gap");
  const scanResearchProblemGap = (thread: ResearchTrack) => scanResearchRouteSignal(thread, "problem");

  const refreshDirectionIntelligence = async (thread: ResearchTrack) => {
    if (thread.monitoringStatus === "paused" || mapAction || !thread.papers.length) return;
    setMapAction(`interpret:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, action: "interpret", trackId: thread.id }),
      });
      const data = await response.json() as ResearchMapState & {
        error?: string;
        intelligenceAdvance?: { status?: "idle" | "ready" | "retryable" | "superseded" };
      };
      if (!response.ok) throw new Error(data.error || "direction interpretation failed");
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
      setToast(data.intelligenceAdvance?.status === "ready"
        ? (locale === "zh" ? "Pi 已基于当前证据更新方向研判" : "Pi refreshed the direction assessment from current evidence")
        : (locale === "zh" ? "本次研判已进入重试，旧研判继续保留" : "The refresh will retry; the saved assessment remains available"));
    } catch {
      setToast({tone:"error", message:locale === "zh" ? "方向研判暂时无法更新" : "The direction assessment could not be refreshed"});
    } finally {
      setMapAction(null);
    }
  };

  const refreshResearchSynthesis = async (thread: ResearchTrack) => {
    if (researchSynthesisStage || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setResearchSynthesisStage("generating");
    setResearchSynthesisError("");
    try {
      const response = await fetch("/api/research-synthesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, force: true }),
      });
      const data = await response.json() as { synthesis?: ResearchSynthesis; error?: string; modelRequired?: boolean };
      if (!response.ok || !data.synthesis) throw new Error(data.error || "synthesis generation failed");
      setResearchSynthesis(data.synthesis);
    } catch (error) {
      setResearchSynthesisError(error instanceof Error ? error.message : "synthesis unavailable");
    } finally {
      setResearchSynthesisStage(null);
    }
  };

  const draftResearchProblem = async () => {
    if (!selectedThread || researchProblemAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setResearchProblemAction("draft");
    setResearchProblemError("");
    try {
      const response = await fetch("/api/research-problem", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: selectedThread.id, action: "draft", workingLanguage: locale }),
      });
      const data = await response.json() as { problemState?: ResearchProblemState; error?: string };
      if (!response.ok || !data.problemState) throw new Error(data.error || "research problem draft failed");
      setResearchProblemState(data.problemState);
    } catch (error) {
      setResearchProblemError(error instanceof Error ? error.message : "research problem draft failed");
    } finally { setResearchProblemAction(null); }
  };

  const confirmResearchProblem = async (draft: { question: string; objective: string; scope: string; successCriteria: string; stage: ResearchProblemStage; hypotheses: Array<{ statement: string; rationale: string; confidence: number; sourceStatementIds: string[] }> }) => {
    if (!selectedThread || researchProblemAction) return;
    setResearchProblemAction("confirm");
    setResearchProblemError("");
    try {
      const response = await fetch("/api/research-problem", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: selectedThread.id, action: "confirm", workingLanguage: locale, ...draft }),
      });
      const data = await response.json() as { problemState?: ResearchProblemState; error?: string };
      if (!response.ok || !data.problemState) throw new Error(data.error || "research problem confirmation failed");
      setResearchProblemState(data.problemState);
      setResearchProblemAction("assess");
      const assessmentResponse = await fetch("/api/research-problem", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: selectedThread.id, action: "assess" }),
      });
      const assessmentData = await assessmentResponse.json() as { problemState?: ResearchProblemState; error?: string };
      if (!assessmentResponse.ok || !assessmentData.problemState) throw new Error(assessmentData.error || "initial research assessment failed");
      setResearchProblemState(assessmentData.problemState);
      setToast(locale === "zh" ? "研究问题已确认，并开始指导今日发现" : "The research problem is confirmed and now guides discovery");
    } catch (error) {
      setResearchProblemError(error instanceof Error ? error.message : "research problem confirmation failed");
    } finally { setResearchProblemAction(null); }
  };

  const assessResearchProblem = async () => {
    if (!selectedThread || researchProblemAction) return;
    setResearchProblemAction("assess");
    setResearchProblemError("");
    try {
      const response = await fetch("/api/research-problem", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: selectedThread.id, action: "assess" }),
      });
      const data = await response.json() as { problemState?: ResearchProblemState; error?: string };
      if (!response.ok || !data.problemState) throw new Error(data.error || "research problem assessment failed");
      setResearchProblemState(data.problemState);
      setToast(locale === "zh" ? "Pi 已按最新证据更新问题研判" : "Pi updated the problem assessment from current evidence");
    } catch (error) {
      setResearchProblemError(error instanceof Error ? error.message : "research problem assessment failed");
    } finally { setResearchProblemAction(null); }
  };

  const updateResearchProblemAction = async (actionId: string, status: "accepted" | "done" | "dismissed") => {
    if (!selectedThread || researchProblemAction) return;
    setResearchProblemAction(`action:${actionId}`);
    try {
      const response = await fetch("/api/research-problem", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: selectedThread.id, actionId, status }),
      });
      const data = await response.json() as { problemState?: ResearchProblemState; error?: string };
      if (!response.ok || !data.problemState) throw new Error(data.error || "research action update failed");
      setResearchProblemState(data.problemState);
    } catch {
      setToast({tone:"error", message:locale === "zh" ? "研究行动暂时无法更新" : "The research action could not be updated"});
    } finally { setResearchProblemAction(null); }
  };

  const executeResearchProblemAction = async (item: ResearchProblemAction) => {
    if (!selectedThread || researchProblemAction) return;
    const trackId = selectedThread.id;
    setResearchProblemAction(`execute:${item.id}`);
    setResearchProblemError("");
    let pollTimer: number | null = null;
    const refreshActionState = async () => {
      const response = await fetch(`/api/research-problem?spaceId=${encodeURIComponent(activeSpace.id)}&trackId=${encodeURIComponent(trackId)}`);
      const data = await response.json() as { problemState?: ResearchProblemState };
      if (response.ok && data.problemState) setResearchProblemState(data.problemState);
    };
    try {
      if (item.status === "proposed") {
        const acceptResponse = await fetch("/api/research-problem", {
          method: "PATCH", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId: activeSpace.id, trackId, actionId: item.id, status: "accepted" }),
        });
        const accepted = await acceptResponse.json() as { problemState?: ResearchProblemState; error?: string };
        if (!acceptResponse.ok || !accepted.problemState) throw new Error(accepted.error || "research action acceptance failed");
        setResearchProblemState(accepted.problemState);
      }
      pollTimer = window.setInterval(() => { void refreshActionState(); }, 1400);
      const response = await fetch("/api/research-actions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId, actionId: item.id, force: Boolean(item.run) }),
      });
      const data = await response.json() as { runId?: string; kind?: ResearchProblemAction["kind"]; searchQuery?: string; error?: string };
      if (!response.ok || !data.runId) throw new Error(data.error || "research action execution failed");
      let queued = 0;
      if (item.kind === "search" && data.searchQuery) {
        const discoveryResponse = await fetch("/api/research-map", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId: activeSpace.id, trackId, action: "expand-action", actionRunId: data.runId }),
        });
        const discoveryData = await discoveryResponse.json() as ResearchMapState & { reviewQueuedCount?: number; error?: string };
        if (discoveryResponse.ok) {
          queued = discoveryData.reviewQueuedCount || 0;
          setResearchMap(discoveryData);
          setSelectedThread(discoveryData.tracks.find((track) => track.id === trackId) || selectedThread);
        } else {
          setToast(locale === "zh" ? "检索方案已完成；外部候选发现可稍后重试" : "The search plan is ready; external discovery can be retried later");
        }
      }
      await refreshActionState();
      setToast(item.kind === "read"
        ? (locale === "zh" ? "阅读计划已完成，选中的论文已进入阅读队列" : "The reading plan is ready and selected papers entered your queue")
        : item.kind === "search"
          ? (locale === "zh" ? `定向检索已执行，${queued} 篇候选进入质量队列` : `Targeted discovery ran; ${queued} candidates entered quality review`)
          : (locale === "zh" ? "Pi 已完成这项研究行动，并保留全部来源" : "Pi completed the action and retained its sources"));
    } catch (error) {
      await refreshActionState().catch(() => undefined);
      setResearchProblemError(error instanceof Error ? error.message : "research action execution failed");
    } finally {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      setResearchProblemAction(null);
    }
  };

  const generateLearningPath = async (targetOverride?: string, trackIdOverride: string | null | undefined = undefined, previewId?: string) => {
    const target = targetOverride?.trim() || learningTarget.trim();
    if (learningAction || (!target && !previewId) || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const spaceId = activeSpace.id;
    const targetTrackId = trackIdOverride === undefined ? learningTargetTrackId : trackIdOverride;
    const requestId = ++learningRequestRef.current;
    setLearningAction("generate");
    setLearningError("");
    try {
      const response = await fetch("/api/learning-path", {
        method: "POST",
        signal: AbortSignal.timeout(270_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(previewId ? { spaceId, action: "commit-preview", previewId } : { spaceId, target, trackId: targetTrackId, goal: activeLearningState.path?.learningGoal, background: activeLearningState.path?.learnerBackground }),
      });
      const data = await response.json() as LearningPathState & { error?: string };
      if (!response.ok || !data.path) throw new Error(data.error || "path generation failed");
      if (learningRequestRef.current !== requestId || paperNetworkSpaceRef.current !== spaceId) return;
      setLearningState(data);
      setLearningTarget(data.path.target);
      setLearningTargetTrackId(data.path.targetTrackId);
      setLearningScopeDirty(false);
      learningIntentRef.current = data.path.targetTrackId ? { spaceId, trackId: data.path.targetTrackId, target: data.path.target } : null;
      setLearningLoadedSpaceId(spaceId);
      setToast(learningPathResultMessage(data.path, locale));
      setLearningPlannerOpen(false);
    } catch (error) {
      if (learningRequestRef.current !== requestId || paperNetworkSpaceRef.current !== spaceId) return;
      setLearningError(locale === "zh" ? "Pi 没有完成这次重新规划；已保存的旧路径不会被覆盖。" : "Pi did not finish this replan; the saved path was not replaced.");
      setToast(error instanceof Error && error.message ? error.message : locale === "zh" ? "学习路径生成失败，请稍后重试" : "Could not build the learning path");
    } finally {
      if (learningRequestRef.current === requestId && paperNetworkSpaceRef.current === spaceId) setLearningAction(null);
    }
  };

  const updateLearningStep = async (step: LearningPathStep) => {
    const path = activeLearningState.path;
    if (!path || learningAction) return;
    const spaceId = activeSpace.id;
    const requestId = ++learningRequestRef.current;
    setLearningAction(step.id);
    setLearningError("");
    try {
      const response = await fetch("/api/learning-path", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, pathId: path.id, stepId: step.id, completed: step.status !== "completed" }),
      });
      const data = await response.json() as LearningPathState & { error?: string };
      if (!response.ok || !data.path) throw new Error(data.error || "progress update failed");
      if (learningRequestRef.current !== requestId || paperNetworkSpaceRef.current !== spaceId) return;
      setLearningState(data);
      setLearningLoadedSpaceId(spaceId);
      setToast(step.status === "completed" ? (locale === "zh" ? "已恢复为待学习" : "Returned to the learning queue") : (locale === "zh" ? "进度已保存到当前研究空间" : "Progress saved to this research space"));
    } catch {
      if (learningRequestRef.current !== requestId || paperNetworkSpaceRef.current !== spaceId) return;
      setLearningError(locale === "zh" ? "进度没有保存成功；当前显示仍以服务器中的已保存版本为准。" : "Progress was not saved; the view still reflects the last saved server version.");
      setToast({tone:"error", message:locale === "zh" ? "学习进度暂时无法保存" : "Could not save learning progress"});
    } finally {
      if (learningRequestRef.current === requestId && paperNetworkSpaceRef.current === spaceId) setLearningAction(null);
    }
  };

  const paperReadingFocus = locale === "zh" ? selectedMonitorPaper?.readingFocusZh : selectedMonitorPaper?.readingFocusEn;
  const paperLimits = locale === "zh" ? selectedMonitorPaper?.limitationsZh : selectedMonitorPaper?.limitationsEn;

  const artwork = usePaperArtwork(view === "paper-detail" ||
    (view === "today" && todaySurface === "home" && additionalTodayPapers.length > 0));
  const PaperFigure = artwork?.PaperFigure;
  const overviewParagraph = selectedMonitorPaper && (artwork
    ? artwork.paperOverview(selectedMonitorPaper,locale)
    : verifiedOverview(selectedMonitorPaper,locale));
  const paperFigureSource = view === "paper-detail" ? artwork?.editorialPaperFigure(selectedMonitorPaper?.doi, selectedMonitorPaper?.url) : null;
  const originalFullText = editorialFullText(selectedMonitorPaper?.doi, selectedMonitorPaper?.url);
  const showTodayCovers = view==="today" && todaySurface==="home" && !demo;
  const todayCovers = useTodayCovers(activeSpace.id, showTodayCovers ? editionPaperIds[0] : undefined,
    showTodayCovers ? [...editionPaperIds, ...(todayEdition?[]:additionalTodayPapers.map(paper=>paper.id))] : []);
  const todayPaperFigure = (paper:MonitorPaper) =>
    PaperFigure && <Suspense fallback={null}><PaperFigure key={activeSpace.id+":"+paper.id} spaceId={activeSpace.id} paperId={paper.id} demo={demo} locale={locale} defer thumbnail today
      coversReady={todayCovers.readyFor(paper.id)} savedCover={todayCovers.covers?.[paper.id]||monitor?.todayCovers?.[paper.id]} initial={artwork?.editorialPaperFigure(paper.doi,paper.url)} originalUrl={/^https?:\/\//i.test(paper.url)?paper.url:undefined}/></Suspense>;
  const curatedReading = additionalTodayPapers.every(paper => paper.analysisSource === "manual_editorial");
  const unreadRecommendations = todaySurface==="home"&&!todayEdition&&additionalTodayPapers.length>0 ? <section id="today-unread-reading" className="v2-today-more pi-unread-recommendations" aria-labelledby="today-unread-reading-title">
    <header className="pi-unread-heading"><h2 id="today-unread-reading-title">{curatedReading
      ? (locale === "zh" ? "选编阅读" : "Curated reading")
      : (locale === "zh" ? "其他未读推荐" : "Other unread recommendations")}</h2><span>{additionalTodayPapers.length} {locale === "zh" ? "篇" : "papers"}</span></header>
    {curatedReading && <p className="pi-curated-note">{locale === "zh"
      ? "这些论文随示例空间提供，扫描前也可以阅读并做笔记。"
      : "These papers came with the sample workspace. Read and annotate them even before your first scan."}</p>}
    <div className="pi-reading-list">{additionalTodayPapers.map((paper) => {
      const reason = locale === "zh" ? paper.whyReadZh : paper.whyReadEn;
      return <article key={paper.id} className="pi-recommendation-row" data-paper-impression={paper.id}>
        <div>
          <div className="pi-reading-meta"><span>{recommendationTierLabel(paper.recommendationTier || "browse", locale)}</span><span>{paper.readMinutes || 15} min</span>{paper.recommendedAt && <span>{locale === "zh" ? "推荐于 " : "Recommended "}{formatPaperDate(paper.recommendedAt, locale)}</span>}</div>
          <h3><button type="button" onClick={() => openMonitorPaper(paper)}><MathText inline>{paper.title}</MathText> <span aria-hidden="true">→</span></button></h3>
          <p className="pi-reading-bibliography">{[paper.authors,paper.venue,paper.publishedAt&&formatPaperDate(paper.publishedAt,locale)].filter(Boolean).join(" · ")}</p>
          {reason && <p className="pi-reading-reason"><MathText inline>{reason}</MathText></p>}
        </div>
        {todayPaperFigure(paper)}
        <footer>
          <RecommendationSources paper={paper} locale={locale}>
            <RecommendationMemoryLink locale={locale} example={demo ? paper.demoReadingContext : null} onPaper={id => void openRoutePaper(id, "today")} onMemory={() => void openRecommendationMemory()} />
          </RecommendationSources>
        </footer>
      </article>;
    })}</div>
  </section> : null;
  const preprintDateOnly = dateDescribesPreprint(selectedMonitorPaper);
  const journalLabel = !preprintDateOnly && !/\b(?:proceedings|workshop|conference|symposium|congress)\b/iu.test(selectedMonitorPaper?.venue||"");
  const repositoryDoi = primaryTechRxivDoi(selectedMonitorPaper);
  const selectedSnoozed = Date.parse(selectedMonitorPaper?.snoozedUntil || "") > Date.now();
  const paperSourceUrl = repositoryDoi ? "https://doi.org/" + repositoryDoi
    : selectedMonitorPaper?.journalDoi ? "https://doi.org/" + selectedMonitorPaper.journalDoi
    : originalFullText ? originalFullText
    : /^https?:\/\//i.test(selectedMonitorPaper?.url || "") ? selectedMonitorPaper?.url
    : selectedMonitorPaper?.doi ? "https://doi.org/" + selectedMonitorPaper.doi : undefined;
  const preprintLabel = /^https?:\/\/(?:www\.|export\.)?arxiv\.org\//i.test(selectedMonitorPaper?.preprintUrl || "")
    ? "arXiv" : locale === "zh" ? "预印本" : "Preprint";
  // Library imports open on the source text. Their figure lookup is optional
  // and should not displace the first paragraph when it finishes.
  const importedPaper = !demo && selectedMonitorPaper?.analysisSource==="library";
  const showFigureFirst = demo ? Boolean(paperFigureSource?.figure) : !importedPaper && paperFigureSource?.status !== "no_figure";
  const readerFigure = view === "paper-detail" && selectedMonitorPaper && (
    <div className="pi-paper-lead" key={`figures:${activeSpace.id}:${selectedMonitorPaper.id}`} {...(importedPaper?{id:"pi-import-figures",tabIndex:-1,role:"region","aria-label":locale==="zh"?"论文图表与来源":"Figures and sources"}:{})}>
      {PaperFigure ? <DeferredWorkspacePanel locale={locale}><PaperFigure key={`${activeSpace.id}:${selectedMonitorPaper.id}`} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} demo={demo} detail paperTitle={selectedMonitorPaper.title} originalUrl={paperSourceUrl} initial={paperFigureSource}/></DeferredWorkspacePanel>
        : artwork === null ? <p role="status">{locale === "zh" ? "图表暂未载入，可以继续阅读正文或查看原文。" : "Figures could not load. You can still read the text or open the original."}</p> : null}
    </div>
  );
  const paperWhyRead = (locale === "zh" ? selectedMonitorPaper?.whyReadZh : selectedMonitorPaper?.whyReadEn)?.trim();
  const paperProblemImpact = demo && selectedMonitorPaper?.researchProblemId
    ? (locale === "zh" ? selectedMonitorPaper.researchProblemImpactZh : selectedMonitorPaper.researchProblemImpactEn)?.trim() : "";
  const paperDecision = demo && selectedMonitorPaper?.researchProblemId
    ? (locale === "zh" ? selectedMonitorPaper.researchDecisionZh : selectedMonitorPaper.researchDecisionEn)?.trim() : "";
  const paperQuestions = (locale === "zh" ? selectedMonitorPaper?.researchQuestionsZh : selectedMonitorPaper?.researchQuestionsEn) || [];
  const paperRouteImpact = selectedMonitorPaper && monitorPaperRouteDiscovery(selectedMonitorPaper, locale);
  const paperDiscoveryLabels = [...new Set((selectedMonitorPaper?.discoverySources || []).map(source=>locale==="zh"?source.labelZh:source.labelEn).filter(Boolean))];
  const paperSearchHorizon = selectedMonitorPaper&&(paperDiscoveryLabels.length>0||selectedMonitorPaper.discoveryOrigin?.kind==="route_foundation")
    ? monitorPaperHorizonLabel(selectedMonitorPaper,locale) : "";
  const navItems: Array<{ id: View; label: string; mark: InterfaceIconName }> = [
    { id: "today", label: t.today, mark: "today" },
    { id: "threads", label: t.threads, mark: "route" },
    { id: "learn", label: t.learn, mark: "reading" },
    { id: "library", label: t.library, mark: "library" },
    { id: "memory", label: t.memory, mark: "notes" },
  ];
  const activeNav = view === "workbook" || (view === "paper-detail" && ["workbook", "thread-detail"].includes(paperReturnView)) ? "threads" : view === "paper-detail" ? paperReturnView : view === "thread-detail" ? "threads" : view;
  const refreshModelStatus = async () => {
    if (checkingModel || modelApiKey.trim()) return;
    setCheckingModel(true);
    setModelConnectionState("checking");
    setModelSettingsError("");
    try {
      const { response, data } = await modelSettingsRequest("/api/model-settings?verify=1");
      if (!response.ok || data.configured && data.verified === false) throw new Error(data.error || "model status unavailable");
      setModelConnectionState(data.configured ? "connected" : "unconfigured");
      setConnectedModel(data.model || null);
      setModelCredentialSource(data.source || null);
      if(data.provider){setModelKeyProvider(data.provider);setSavedProvider(data.provider)}
      setToast(data.configured
        ? (locale === "zh" ? "模型连接已验证" : "Model connection verified")
        : (locale === "zh" ? "当前浏览器还没有可用的 API Key" : "This browser does not have a usable API key yet"));
    } catch (error) {
      const problem = modelConnectionProblemCopy(modelConnectionFailureState(error), locale, savedProvider);
      const message = problem ? `${problem.title}。${problem.detail}` : (locale === "zh" ? "模型认证失败，请重新检测或更换 Key。" : "Model authentication failed. Check again or replace the key.");
      setModelConnectionState(modelConnectionFailureState(error));
      setModelSettingsError(message);
    } finally {
      setCheckingModel(false);
    }
  };

  const saveModelCredential = async () => {
    const apiKey = modelApiKey.trim();
    if ((!apiKey && modelKeyProvider!=="ollama") || checkingModel) return;
    setCheckingModel(true);
    if (!modelCredentialSource) setModelConnectionState("checking");
    setModelSettingsError("");
    try {
      const { response, data } = await modelSettingsRequest("/api/model-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey,provider:modelKeyProvider,model:draftModelName,verifierModel:draftVerifier,baseUrl:draftBaseUrl }),
      });
      if (!response.ok) throw new Error(data.error || "DeepSeek connection failed");
      setModelConnectionState("connected");
      setConnectedModel(data.model || "deepseek-flash");
      setModelCredentialSource("browser");
      setModelKeyProvider(modelKeyProvider);
      setSavedProvider(modelKeyProvider);
      setModelApiKey("");
      setToast(locale === "zh" ? "API Key 已验证并保存到当前浏览器" : "The API key was verified and saved in this browser");
    } catch (error) {
      const failure = modelConnectionFailureState(error);
      const kept = Boolean(modelCredentialSource) && error instanceof ModelSettingsRejection;
      if (!kept) setModelConnectionState(failure);
      const problem = modelConnectionProblemCopy(failure, locale, modelKeyProvider);
      const zh = locale === "zh";
      const message = problem ? problem.title + (zh ? "。" : ". ") + problem.detail :
        (zh ? "未能验证新 Key。" : "The new key could not be verified.");
      setModelSettingsError(kept ? (zh ? "新 Key 未保存，原连接设置已保留。" : "New key not saved. Previous settings retained. ") + message : message);
    } finally {
      setCheckingModel(false);
    }
  };

  const removeBrowserModelCredential = async () => {
    if (checkingModel) return;
    setCheckingModel(true);
    setModelConnectionState("checking");
    setModelSettingsError("");
    try {
      const { response, data } = await modelSettingsRequest("/api/model-settings", { method: "DELETE" });
      if (!response.ok) throw new Error(data.error || "Could not remove the key");
      setModelApiKey("");
      setModelCredentialSource(null);
      setConnectedModel(null);
      setToast(locale === "zh" ? "当前浏览器保存的 API Key 已删除" : "The browser-stored API key was removed");
      const { response: statusResponse, data: status } = await modelSettingsRequest("/api/model-settings");
      if (!statusResponse.ok) throw new Error(status.error || "model status unavailable");
      setModelConnectionState(status.configured ? "configured" : "unconfigured");
      setConnectedModel(status.model || null);
      setModelCredentialSource(status.source || null);
      if(status.provider){setModelKeyProvider(status.provider);setSavedProvider(status.provider)}
    } catch (error) {
      setModelConnectionState(modelConnectionFailureState(error));
      const problem = modelConnectionProblemCopy(modelConnectionFailureState(error), locale);
      setModelSettingsError(problem ? `${problem.title}。${problem.detail}` : (locale === "zh" ? "模型认证失败，请检查配置。" : "Model authentication failed. Check your settings."));
    } finally {
      setCheckingModel(false);
    }
  };

  const modelConnectionCopy = modelConnectionProblemCopy(modelConnectionState, locale, modelCredentialSource?savedProvider:modelKeyProvider) || (modelConnectionState === "connected"
    ? { title: t.connected, detail: modelDisplayName(connectedModel), modal: locale === "zh" ? "已验证" : "Verified" }
    : modelConnectionState === "configured"
      ? { title: locale === "zh" ? "模型已配置" : "Model configured", detail: modelDisplayName(connectedModel), modal: locale === "zh" ? "已配置" : "Configured" }
      : modelConnectionState === "checking"
      ? { title: locale === "zh" ? "AI 模型待检测" : "AI model check pending", detail: checkingModel ? (locale === "zh" ? "正在验证当前 Key" : "Verifying the current key") : (locale === "zh" ? "正在确认连接可用性" : "Confirming availability"), modal: checkingModel ? (locale === "zh" ? "检测中" : "Checking") : (locale === "zh" ? "待检测" : "Check pending") }
        : { title: t.setupRequired, detail: locale === "zh" ? "打开配置" : "Open setup", modal: locale === "zh" ? "尚未连接" : "Not connected" });
  const routeModel = {
    checking:modelConnectionState==="checking", needsSetup:modelConnectionState==="unconfigured",
    onSetup:(missing=false)=>{
      if (missing) {
        setModelCredentialSource(null);
        setModelConnectionState("unconfigured");
        setModelSettingsError(locale==="zh"?"尚未生成路线建议，输入已保留。连接后可继续。":"No suggestions were generated. Connect a model to continue with your draft.");
      }
      setMobileNav(false);
      setModelSettingsOpen(true);
    },
  };
  const credentialFailureRecovered = Boolean(modelConnectionState === "connected" && monitor?.status === "error" && isModelCredentialFailure(failedScanError));
  const closeModelSettings = () => {
    setModelSettingsOpen(false);
    clearModelDraft();
    if(modelCredentialSource)setModelKeyProvider(savedProvider);
    setModelApiKey("");
    setModelSettingsError("");
  };
  const resumeAfterModelConnection = () => {
    closeModelSettings();
    window.setTimeout(() => void runManualMonitor(), 0);
  };
  const handleRouteAttention = () => {
    if (!routeAttention || !routeAttentionTrack) return;
    if (["today", "confirm_evidence"].includes(routeAttention.kind)) navigate("today");
    else if (routeAttention.kind === "evidence_gap") openThread(routeAttentionTrack, "gaps");
    else if (routeAttention.kind === "read_material") openThread(routeAttentionTrack, "evidence");
    else openThread(routeAttentionTrack);
  };

  const routeStructureAction = !demo && activeSpaceSupportsLearning && researchMap.needsStructure ? (
    <button type="button" className="pi-route-structure-action" disabled={Boolean(mapAction)}
      aria-busy={mapAction === "structure" || undefined} onClick={() => void organizeResearchRoutes("structure")}>
      {mapAction === "structure" ? (locale === "zh" ? "正在整理…" : "Organizing…") : (locale === "zh" ? "整理路线关系" : "Organize route connections")}
    </button>
  ) : null;

  const askVisible = askOpen && !importOpen && !feedbackPrompt && !modelSettingsOpen && !sourceSettingsOpen && !spaceDialog && !mobileNav;
  const activeDialogKind = spaceLinkBlocked ? null : askVisible ? "ask" : importOpen ? "import" : feedbackPrompt ? "feedback" : modelSettingsOpen ? "model" : sourceSettingsOpen ? "sources" : spaceDialog ? "space" : mobileNav ? "mobile" : null;
  const closeActiveDialogRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    closeActiveDialogRef.current = () => {
    if (activeDialogKind === "ask") setAskOpen(false);
    else if (activeDialogKind === "import") { if (!analyzingImport && !savingImport) setImportOpen(false); }
    else if (activeDialogKind === "feedback") setFeedbackPrompt(null);
    else if (activeDialogKind === "model") { setModelSettingsOpen(false); setModelApiKey(""); setModelSettingsError(""); }
    else if (activeDialogKind === "sources") setSourceSettingsOpen(false);
    else if (activeDialogKind === "space") setSpaceDialog(false);
    else setMobileNav(false);
    };
  }, [activeDialogKind, analyzingImport, savingImport]);
  useEffect(() => {
    if (!activeDialogKind) return;
    const dialog = document.querySelector<HTMLElement>(`[data-pi-dialog='${activeDialogKind}']`);
    if (!dialog) return;
    const restoreFocus = activateModalFocus(dialog, () => closeActiveDialogRef.current(), document.querySelector<HTMLElement>(".v2-mobile-menu"));
    if (activeDialogKind === "ask" && window.matchMedia("(min-width: 1101px)").matches) {
      dialog.querySelector("textarea")?.focus({ preventScroll: true });
    }
    return restoreFocus;
  }, [activeDialogKind]);

  if(!workspaceReady)return <WorkspaceLoading locale={locale} failed={workspaceLoadFailed}/>;
  const link=typeof window==="undefined"?null:readWorkspaceLocation(window.location.hash);
  const recoveryHash=!demo&&link?.view==="today"&&link.space?workspaceHash(link):"";
  if(workspaceReady&&workspaceEmpty)return <WorkspaceWelcome locale={locale} onLocale={setLocale} session={workspaceSession} demo={demo} returnHash={recoveryHash} deletedSpaces={deletedSpaces} onRestored={space=>changeSpaceList(space,false)} onCreated={(space,seeded)=>{setSpaces(current=>[...current,space]);setWorkspaceEmpty(false);switchSpace(space);if(!seeded)setDesignInvitation(space.id)}}/>;
  if(spaceLinkBlocked){
    const linkedSpace=spaces.find(space=>space.id===requestedLocation?.space);
    const zh=locale==="zh";
    return <main className="pi-workspace-welcome pi-link-recovery">
      <header><div className="pi-welcome-brand"><span className="pi-welcome-mark" aria-hidden="true"/><strong>Pi Research</strong></div></header>
      <section className="pi-navigation-notice" role="alert" tabIndex={-1}>
        <h1>{linkedSpace?(zh?"打开另一个研究空间":"Open another workspace"):(zh?"当前工作区无法访问这个链接":"This link is unavailable in your current workspace")}</h1>
        <p>{linkedSpace?(zh?`切换到「${linkedSpace.name}」后即可打开此链接。`:`Switch to “${linkedSpace.name}” to open this link.`):
          (zh?"不同浏览器可能使用不同的工作区。请用原账号登录或恢复已连接的工作区。":"Different browsers may use different workspaces. Sign in with the original account or restore the connected workspace.")}</p>
        {linkedSpace?<button type="button" onClick={()=>{
          if(!requestedLocation)return;
          const destination=workspaceHash(requestedLocation);
          switchSpace(linkedSpace);
          window.history.replaceState(null,"",destination);
          requestLocationRestore();
        }}>{zh?"切换并打开链接":"Switch and open link"}</button>:!demo&&<button type="button" aria-expanded={linkRecoveryOpen}
          onClick={()=>setLinkRecoveryOpen(open=>!open)}>{zh?"访问与恢复":"Access & recovery"}</button>}
        <button type="button" onClick={()=>navigate("today")}>{zh?"返回当前空间":"Return to current workspace"}</button>
      </section>
      {!demo&&!linkedSpace&&linkRecoveryOpen&&requestedLocation&&<div className="pi-link-access">
        <WorkspaceAccess session={workspaceSession} locale={locale} returnHash={workspaceHash(requestedLocation)}/>
      </div>}
    </main>;
  }
  const mapReadNotice = mapReadIssue && <section className="pi-content-loading" role="alert">
              <strong>{mapReadIssue === "busy" ? (locale === "zh" ? "研究数据暂时繁忙" : "Research storage is busy") : mapReadIssue==="timeout" ? (locale==="zh"?"读取路线超时":"Loading routes timed out") : mapReadIssue==="access" ? (locale==="zh"?"当前会话无法读取这个空间":"This session cannot access this space") : (locale === "zh" ? "研究路线暂未载入" : "Research routes could not load")}</strong>
              <button type="button" onClick={() => setMapReadRevision(value => value + 1)}>{locale === "zh" ? "重试读取路线" : "Retry loading routes"}</button>
            </section>;
  // Create the event handlers at the workspace level so rendering a route
  // never has to invoke a callback that reads or changes navigation state.
  const routeActions = {
    compare:(context:GraphTaskContext)=>{if(selectedThread)openWorkbook(selectedThread.id,context)},
    resume:(id:string,check:boolean)=>{if(selectedThread)resumeRouteComparison(selectedThread.id,id,check)},
    ask:()=>{if(selectedThread)askAboutResearchRoute(selectedThread,"follow-up")},
    searchGap:()=>{if(selectedThread)void scanResearchRouteGap(selectedThread)},
    searchProblem:()=>{if(selectedThread)void scanResearchProblemGap(selectedThread)},
    judgment:()=>{
      const saved=routeComparison.overview?.savedJudgment;
      if(selectedThread&&saved)openWorkbook(selectedThread.id,undefined,undefined,saved.id,{workbookPanel:"evidence"});
    },
    propose:()=>{if(selectedThread)void proposeResearchRouteEvolution(selectedThread)},
    decide:(id:string,decision:"confirm"|"dismiss")=>{if(selectedThread)void decideResearchRouteEvolution(selectedThread,id,decision)},
  };
  const renderRouteTask = (thread: ResearchTrack, compact = false) => <DeferredWorkspacePanel locale={locale}>
    <RouteStart key={thread.id} task={routeComparison} selection={routeSelection} locale={locale} compact={compact}
      question={researchProblemState?.problem?.status==="active"?researchProblemState.problem.question:undefined}
      taskTitle={activeResearchTask?locale==="zh"?activeResearchTask.titleZh:activeResearchTask.titleEn:undefined}
      onMaterials={()=>{
        if(researchRouteTab!=="evidence")setResearchRouteTab("evidence");
        requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".pi-materials-search input")?.focus()));
      }}
      onTasks={()=>setResearchRouteTab("problem","tasks")}
      onCompare={routeActions.compare}
      onResume={routeActions.resume}/>
  </DeferredWorkspacePanel>;
  const currentRouteNotice = routeNotice?.spaceId === activeSpace.id && routeNotice.trackId === selectedThread?.id ? routeNotice : null;
  const renderDiscoverySwitch = (track: ResearchTrack, inList = false) => {
    const zh = locale === "zh";
    const active = track.monitoringStatus !== "paused";
    const saving = mapAction === `monitoring:${track.id}`;
    const label = zh ? "每日扫描" : "Daily scan";
    const hintId = `scan-help-${inList ? "list" : "detail"}-${track.id}`;
    const notice = routeNotice?.area === "monitoring" && routeNotice.spaceId === activeSpace.id && routeNotice.trackId === track.id ? routeNotice : null;
    return <div className="pi-discovery-control">
      <button type="button" className="pi-discovery-switch" role="switch"
        aria-label={inList ? `${label} · ${zh ? track.titleZh : track.titleEn}` : label}
        aria-checked={active} aria-busy={saving || undefined} disabled={Boolean(mapAction)}
        aria-describedby={hintId}
        {...routeHintEvents}
        onClick={() => void setResearchDirectionMonitoring(track, active ? "paused" : "active")}>
        <InterfaceIcon name={saving ? "loading" : "today"} />
        <i aria-hidden="true" />
      </button>
      <span className="pi-scan-hint" id={hintId} role="tooltip">{zh ? "开启后，每日扫描会按这条路线找论文。关闭后，仍可手动查找一次。" : "Include this route when scanning for papers each day. When off, you can still search this route once."}</span>
      {!inList && notice && <p role="alert" className="pi-route-inline-notice">{notice.message}</p>}
    </div>;
  };
  const renderRouteListActions = (track: ResearchTrack) => {
    const zh = locale === "zh";
    const searching = mapAction === track.id;
    const hintId = `search-once-help-${track.id}`;
    const result = routeNotice && routeNotice.area !== "scope" && routeNotice.spaceId === activeSpace.id && routeNotice.trackId === track.id ? routeNotice : null;
    return <>
      <div className="pi-lead-actions">
        <div className="pi-discovery-control">
          <button type="button" className="pi-lead-search" disabled={Boolean(mapAction)} aria-busy={searching || undefined}
            aria-label={zh ? `查找一次 · ${track.titleZh}` : `Search once · ${track.titleEn}`}
            aria-describedby={hintId} {...routeHintEvents} onClick={() => void expandResearchTrack(track, true)}>
            <InterfaceIcon name={searching ? "loading" : "search"} />
          </button>
          <span className="pi-scan-hint" id={hintId} role="tooltip">{zh ? "为这条路线查找一次论文" : "Search for papers on this route once"}</span>
        </div>
        {renderDiscoverySwitch(track, true)}
      </div>
      {result && <p className="pi-lead-search-result" role={result.error ? "alert" : "status"}>{result.message}</p>}
    </>;
  };
  const renderRouteSubview = (thread: ResearchTrack, page: ResearchRouteSubview) => {
    const zh = locale === "zh";

    const saved = routeComparison.overview?.savedJudgment;
    const open = (next: ResearchRouteSubview) => setResearchRouteTab("problem", next);
    let content: ReactNode;
    if (page === "judgment") {
      content = <div id="route-synthesis-details">
        <ResearchSynthesisWorkbench
          synthesis={researchSynthesis} stage={researchSynthesisStage} error={researchSynthesisError} locale={locale} figureSpaceId={demo ? undefined : activeSpace.id}
          savedQuestion={researchProblemState?.problem?.status === "active" ? researchProblemState.problem.question : undefined}
          onAsk={routeActions.ask} onEditQuestion={() => open("question")}
          reviewStages={Object.fromEntries(historyPapers.map(paper => [paper.id, paper.qualityStage]))}
          onMaterials={() => setResearchRouteTab("evidence")} onPaper={id => void openRoutePaper(id)}
          onRefresh={() => void refreshResearchSynthesis(thread)} onRetryRead={() => setSynthesisReadRevision(value => value + 1)}
          onScanGap={routeActions.searchGap} />
        {saved?.decision && <RouteSavedJudgment saved={saved} locale={locale}
          onOpen={routeActions.judgment} />}
      </div>;
    } else if (page === "tasks" || page === "question") {
      content = <div id="route-problem-details">
        <ResearchProblemWorkbench
          key={`${thread.id}:${researchProblemState?.problem?.id || "empty"}:${researchProblemState?.problem?.updatedAt || "pending"}`}
          draftStorageKey={sessionDraftKey(user.userId, activeSpace.id, `problem:${thread.id}`)}
          state={researchProblemState} synthesis={researchSynthesis} loading={researchProblemLoading}
          action={researchProblemAction || (mapAction === `problem:${thread.id}` ? "scan-problem" : null)}
          error={researchProblemError} locale={locale} editing={page === "question"}
          onEdit={() => open("question")} onSynthesis={() => open("judgment")}
          onDraft={() => void draftResearchProblem()} onConfirm={draft => void confirmResearchProblem(draft)}
          onAssess={() => void assessResearchProblem()} onScanProblem={routeActions.searchProblem}
          onUpdateAction={(id, status) => void updateResearchProblemAction(id, status)}
          onExecuteAction={item => void executeResearchProblemAction(item)} />
      </div>;
    } else if (page === "related") {
      content = <DeferredWorkspacePanel locale={locale}>
        <RouteReferenceViews selectedTrack={thread} mode="connections" tracks={researchMap.tracks} edges={researchMap.edges}
          locale={locale} onPaper={id => void openRoutePaper(id)} onMaterials={track => openThread(track, "evidence")} />
      </DeferredWorkspacePanel>;
    } else {
      content = <div className="pi-route-manage-content">
          <section className="pi-route-manage-setting">
            <div><h2>{zh ? "路线定位" : "Route role"}</h2>
              <p>{zh ? "影响每日扫描查找这条路线的频率与推荐优先级。" : "Sets the priority and frequency of this route in daily scans."}</p></div>
            <div className="pi-route-role-options" role="group" aria-label={zh ? "设置方向定位" : "Set direction role"}>
              {(["core", "support", "explore"] as ResearchDirectionRole[]).map(role =>
                <button type="button" key={role} aria-pressed={thread.userRole === role} disabled={Boolean(mapAction)}
                  onClick={() => void setResearchDirectionRole(thread, role)}>{directionRoleLabel(role, locale)}</button>)}
            </div>
          </section>
          <DeferredWorkspacePanel locale={locale}>
            <RouteEvolutionWorkbench track={thread} locale={locale} action={mapAction} formatNotificationTime={formatNotificationTime}
              notice={currentRouteNotice?.area === "scope" ? currentRouteNotice : undefined}
              onPaper={id=>void openRoutePaper(id,"thread-detail")} onPropose={routeActions.propose} onDecision={routeActions.decide} />
          </DeferredWorkspacePanel>
          <RouteDiscoveryRecords key={thread.id} locale={locale} lastScan={thread.discoveryEffect?.lastScannedAt} needsAttention={["retryable","degraded"].includes(researchRouteOperationalStatus(thread))}>
            {selectedThreadChanges.length > 0 && <section>
              <h3>{zh ? "最近动态" : "Recent activity"}</h3>
              <section className="v2-route-change-log">{selectedThreadChanges.map(change => <article key={change.id}>
                <InterfaceIcon name={routeChangeKindLabel(change.kind).symbol} />
                <div>
                  <small>{formatNotificationTime(change.createdAt, locale)}</small>
                  <strong><MathText inline>{change.kind === "new_evidence" ? change.paperTitle : (zh ? change.titleZh : change.titleEn)}</MathText></strong>
                  <p><MathText>{zh ? change.summaryZh : change.summaryEn}</MathText></p>
                </div>
              </article>)}</section>
            </section>}
            <ResearchMaintenance key={activeSpace.id + thread.id} spaceId={activeSpace.id} trackId={thread.id} locale={locale}
              onReviewFinished={() => setMapReadRevision(value => value + 1)} />
          </RouteDiscoveryRecords>
        </div>;
    }
    return <RouteSecondaryPage page={page} locale={locale}>{content}</RouteSecondaryPage>;
  };
  // Keep one keyed entry across Today panels. Its asynchronously expanding
  // query history belongs below the discovery controls, away from active taps.
  const todayEntry = view === "today" && !workspaceLoadFailed && activeSpaceSupportsLearning && (todaySurface==="home"||todaySurface==="discovery") &&
    <DeferredWorkspacePanel key="today-entry" locale={locale} loadingLabel={todaySurface==="home"&&!demo?(locale==="zh"?"正在读取已发布快报…":"Loading the published edition…"):undefined}>
      <ResearchEntry pendingFullReviews={pendingFullReviews}
        firstScanPrompt={firstScanPrompt} scanState={todayDiscoveryState} unreadRecommendations={unreadRecommendations} livePapers={livePapers} liveJobId={liveReading?.jobId || undefined}
        todayCovers={todayCovers} published={!demo&&todaySurface==="home"} archived={Boolean(todayEdition)} briefLoading={todaySurface==="home"&&!showingLivePapers&&taskBriefState.loading}
        discoveryNoticeVisible={showTodayDiscoveryStatus} fieldDescription={activeSpace.description} bibliography={historyPapers}
        taskBrief={todaySurface==="home"&&!showingLivePapers?taskBriefState.brief:null}
        taskBriefError={todaySurface==="home"&&!showingLivePapers&&taskBriefState.error} retryTaskBrief={monitorLoadFailed?undefined:taskBriefState.reload}
        overview={todaySurface==="home"&&!showingLivePapers&&taskBriefState.brief?taskBriefOverview(taskBriefState.brief,locale):digestOverview(monitor?.dailyBrief,historyPapers,locale)} searchPapers={historyPapers}
        onLibrary={()=>{setLibraryFilter("all");setLibraryStageFilter("all");setLibrarySearch("");setLibraryPageNumber(1);navigate("library",undefined,{libraryQuery:undefined,libraryFilter:undefined,libraryStage:undefined,libraryInbox:undefined,librarySort:undefined,libraryTag:undefined,libraryPage:undefined});}}
        mode={todaySurface} onFeaturedReadings={ids=>setFeaturedReadings(current=>current.spaceId===activeSpace.id&&current.ids.join("|")===ids.join("|")?current:{spaceId:activeSpace.id,ids})}
        fallbackPapers={fieldBriefReading([...(briefingPick?[briefingPick]:[]),...dailyBriefPapers,...todayReadingCandidates],excludedReadingIds,8).map(p=>({id:p.id,title:p.title,whyZh:p.whyReadZh||"",whyEn:p.whyReadEn||"",focusZh:p.readingFocusZh||"",focusEn:p.readingFocusEn||"",checkZh:p.limitationsZh||"",checkEn:p.limitationsEn||"",contributionZh:p.contributionZh||"",contributionEn:p.contributionEn||""}))}
        key={`entry:${activeSpace.id}`} spaceId={activeSpace.id} spaceName={activeSpace.name} locale={locale} demo={demo}
        resume={monitor && !monitorLoadFailed ? resumePaper : null} onProgress={() => openTodaySurface("discovery")} excludedReadingIds={excludedReadingIds}
        refreshKey={`${monitor?.lastRunAt}:${monitor?.newCount}:${readingQueueKey}`} scanStatus={scanIsActive ? scanPhase : monitor?.status === "error" ? monitorFailureMessage(failedScanError, locale) : ""}
        blocked={!monitor || monitorLoadFailed ? (locale === "zh" ? "先载入空间内容，再开始检索。" : "Load workspace content before searching.") : scanIsActive ? (locale === "zh" ? "当前扫描进行中，新问题用于后续新扫描。" : "A scan is running; the new question applies to a future new scan.") : analysisBudgetBlocked ? (locale === "zh" ? "今日额度已用完，问题已保留。" : "Today's budget is exhausted; your question is saved.") : manualCooldownBlocked ? (locale === "zh" ? "扫描暂在冷却期，稍后可继续。" : "Discovery is cooling down; continue later.") : resumeAvailable ? (locale === "zh" ? "当前有待恢复的扫描，请先在下方从断点继续；新问题用于之后的新扫描。" : "Resume the saved scan below first. The new question applies to a subsequent new scan.") : ""}
        onDiscover={() => void runManualMonitor()} onRead={(id,task) => void openRoutePaper(id, "today",task)}
        onReadingList={ids=>setQuestionReadingIds(current=>current.spaceId===activeSpace.id && current.ids.join("|")===ids.join("|") ? current : {spaceId:activeSpace.id,ids})}
        onSaved={() => { setLibraryRevision(n=>n+1); void readResearchMapState(activeSpace.id).then(data => { if(paperNetworkSpaceRef.current === activeSpace.id)setResearchMap(data); }).catch(() => {}); }} onRoute={id => void openResearchQuestion(id)} />
    </DeferredWorkspacePanel>;
  return (
    <div className="v2-app pi-workspace pi-product">
      <a className="pi-skip-link" href="#workspace-content" onClick={event => { event.preventDefault(); focusWorkspaceContent(); }}>{locale === "zh" ? "跳到主要内容" : "Skip to content"}</a>
      <div className={"v2-sidebar " + (mobileNav ? "open" : "")} data-pi-dialog={mobileNav ? "mobile" : undefined} role={mobileNav ? "dialog" : "complementary"} aria-modal={mobileNav ? true : undefined} aria-label={locale === "zh" ? "功能导航" : "Workspace navigation"} tabIndex={-1}>
        <div className="v2-logo"><span className="v2-product-mark"><img
          src="/pi-research-mark.png" width={38} height={32} alt="Pi Research logo" fetchPriority="high" decoding="async"
          srcSet="/_next/image?url=%2Fpi-research-mark.png&amp;w=48&amp;q=75 1x, /_next/image?url=%2Fpi-research-mark.png&amp;w=96&amp;q=75 2x"
        /></span><div><strong>Pi Research</strong><small>RESEARCH AGENT</small></div><button type="button" aria-label={t.close} onClick={() => setMobileNav(false)}>×</button></div>
        <button className="v2-space-switch" type="button" {...dialogButton}
          aria-label={locale === "zh" ? `切换或管理研究空间 · ${activeSpaceTitle}` : `Switch or manage workspaces · ${activeSpaceTitle}`}
          title={activeSpaceTitle} onClick={() => { setMobileNav(false); setSpaceDialog(true); }}>
          <span className={"v2-space-avatar " + activeSpace.accent}>{initials(activeSpaceTitle)}</span>
          <span><small>{locale === "zh" ? "切换或管理空间" : "Workspaces"}</small><strong>{activeSpaceTitle}</strong></span>
          <b>⌄</b>
        </button>
        <nav className="v2-nav" aria-label={locale === "zh" ? "主导航" : "Primary navigation"}>
          <p>{t.researchRadar}</p>
          {navItems.slice(0, 2).map((item) => (
            <button type="button" key={item.id} className={activeNav === item.id ? "active" : ""} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => navigatePrimary(item.id)}>
              <InterfaceIcon name={item.mark} />{item.label}{item.id === "today" && Boolean(todayNavigationCount) && <b>{Math.min(99, todayNavigationCount)}</b>}
            </button>
          ))}
          <p>{t.knowledge}</p>
          {navItems.slice(2).map((item) => (
            <button type="button" key={item.id} className={activeNav === item.id ? "active" : ""} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => navigatePrimary(item.id)}>
              <InterfaceIcon name={item.mark} />{item.label}{item.id === "library" && Boolean(monitor?.knownCount) && <b title={locale === "zh" ? `${monitor?.knownCount} 篇已发现论文` : `${monitor?.knownCount} discovered papers`}>{compactNavCount(monitor?.knownCount ?? historyPapers.length)}</b>}
            </button>
          ))}
        </nav>

        <div className="v2-sidebar-bottom">
          {!demo&&<button type="button" className="v2-demo-entry" {...dialogButton} onClick={()=>{setMobileNav(false);setSpaceSection("identity");setSpaceDialog(true)}}><InterfaceIcon name="workspace"/><strong>{locale==="zh"?"账号与退出":"Account & sign out"}</strong><b>›</b></button>}
          {demo ? <button type="button" className="v2-demo-entry" onClick={() => window.location.assign("/")}><InterfaceIcon name="workspace" /><strong>{locale === "zh" ? "返回正式工作区" : "Back to workspace"}</strong><b>↗</b></button> : <a className="v2-demo-entry" href="/demo"><InterfaceIcon name="demo" /><strong>{locale === "zh" ? "演示空间" : "Demo workspace"}</strong><b>↗</b></a>}
          <button className={`v2-openai-state ${modelConnectionState}`} type="button" {...dialogButton} onClick={() => { setMobileNav(false); setModelSettingsOpen(true); }} aria-label={locale === "zh" ? "打开 AI 模型设置" : "Open AI model settings"}><i /><span><strong>{demo ? (locale === "zh" ? "演示模式" : "Demo mode") : modelAvailable ? modelConnectionCopy.detail : modelConnectionCopy.title}</strong><small>{demo ? (locale === "zh" ? "查看模型设置" : "View model settings") : modelConnectionState === "connected" ? (locale === "zh" ? "模型设置 · 已连接" : "Model settings · Connected") : modelConnectionState === "configured" ? (locale === "zh" ? "模型设置 · 已配置" : "Model settings · Configured") : modelConnectionCopy.detail}</small></span><b>›</b></button>
        </div>
      </div>

      <div className="v2-main" id="workspace-content">
        {navigationIssue && <section className="pi-navigation-notice" role="alert" tabIndex={-1}>
          <strong>{navigationIssue==="missing"?(locale==="zh"?"暂时找不到这条研究路线":"This research route is unavailable"):(locale==="zh"?"论文暂时无法读取":"This paper could not be loaded")}</strong>
          <p>{locale==="zh"?"已有内容保留，你可以重试或返回当前空间。":"Saved content is preserved. Retry or return to your workspace."}</p>
          <button type="button" onClick={()=>{
            if(navigationIssue==="missing")navigate("threads");
            else if(requestedLocation){window.history.pushState(null,"",workspaceHash(requestedLocation));requestLocationRestore();}
          }}>{navigationIssue==="missing"?(locale==="zh"?"查看路线总览":"View routes"):(locale==="zh"?"重试":"Retry")}</button>
          <button type="button" onClick={()=>navigate("today")}>{locale==="zh"?"返回当前空间":"Return to current workspace"}</button>
        </section>}

        <header className="v2-topbar">
          <button className="v2-mobile-menu" type="button" aria-label={locale === "zh" ? "菜单" : "Menu"} aria-expanded={mobileNav} {...dialogButton} onClick={() => setMobileNav(true)}>≡</button>
          <div className="v2-breadcrumb"><span>{activeSpaceTitle}</span><b>/</b><strong>{navItems.find((item) => item.id === activeNav)?.label}</strong>{["paper-detail", "thread-detail", "workbook"].includes(view) && <><b>/</b><span className="pi-breadcrumb-detail"><MathText inline>{view === "paper-detail" ? (locale === "zh" ? "论文详情" : "Paper details") : view === "workbook" ? (locale === "zh" ? "论文比较" : "Paper comparison") : (locale === "zh" ? selectedThread?.titleZh : selectedThread?.titleEn)}</MathText></span></>}</div>
          <div className="v2-top-actions">
            {demo && <span className="pi-demo-label">{locale === "zh" ? "演示" : "Demo"}</span>}
            <button className="v2-ask-trigger v2-command-trigger" type="button" aria-label={t.askPi} title={`${t.askPi} · Ctrl+K / ⌘K`} {...dialogButton} onClick={openContextualAsk}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M8 9h8M8 13h5"/></svg><span className="v2-command-copy"><strong>{t.askPi}</strong></span><kbd aria-hidden="true">Ctrl K</kbd></button>
            {pendingActionNotifications.length > 0 && <button className="v2-alert-link" type="button" aria-label={`${locale === "zh" ? "待处理研究提醒" : "Pending research alerts"}: ${pendingActionNotifications.length}`} onClick={() => openTodaySurface("records")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/></svg><span>{locale === "zh" ? "提醒" : "Alerts"}</span><b>{pendingActionNotifications.length > 99 ? "99+" : pendingActionNotifications.length}</b></button>}
            <div className="v2-language" role="group" aria-label={locale === "zh" ? "界面语言" : "Interface language"}><button className={locale === "zh" ? "active" : ""} aria-pressed={locale === "zh"} type="button" onClick={() => setLocale("zh")}>中文</button><button className={locale === "en" ? "active" : ""} aria-pressed={locale === "en"} type="button" onClick={() => setLocale("en")}>EN</button></div>
          </div>
        </header>

        {view === "today" && (
          <main className={`v2-page v2-today pi-editorial-today pi-focus-today pi-today-${todaySurface}`}>

            {showCreatedSpace&&<aside className="pi-first-scan" aria-label={locale==="zh"?"首次扫描":"First scan"}>
              <strong>{locale==="zh"?"研究空间已创建":"Workspace created"}</strong>
              <div className="pi-first-actions">
                {firstScanButton}
                <button type="button" onClick={()=>{setDesignInvitation("");navigatePrimary("threads")}}>{locale==="zh"?"设计第一条研究路线":"Design your first research route"}</button>
                {manualPaperButton}
                <button type="button" onClick={()=>setDesignInvitation("")}>{locale==="zh"?"先逛逛":"Explore first"}</button>
              </div>
              {workspaceSession?.mode!=="account"&&<button type="button" className="pi-first-identity"
                {...dialogButton} onClick={()=>{setSpaceSection("identity");setSpaceDialog(true)}}>{locale==="zh"?"仅此浏览器可访问 · 连接账号":"Browser access only · connect account"}</button>}
              {/* Neither a connection change nor a delayed preference may move an active button. */}
              <p id="pi-first-context">{firstScanDescription}
                {monitor?.automation?.userEnabled===false&&(locale==="zh"?" 自动搜索已关闭。":" Automatic search is off.")}</p>
            </aside>}
            {todaySurface!=="home"&&monitorReadNotice}
            <section className="pi-home-heading">
              <div className="pi-today-heading-copy">
                <h1>{locale==="zh"?({home:"今日快报",discovery:"发现进度",settings:"今日设置",records:"研究提醒"}[todaySurface]):({home:"Today’s brief",discovery:"Discovery",settings:"Today settings",records:"Research alerts"}[todaySurface])}</h1>
                {todaySurface==="home" && !showingLivePapers && editionPublishedAt
                  ? <p className="pi-today-edition-meta"><time dateTime={editionPublishedAt}>{locale==="zh"?"发布于 ":"Published "}{formatMonitorDate(editionPublishedAt,locale)}</time>{taskBriefState.archive?.changes&&(taskBriefState.archive.changes.added>0||taskBriefState.archive.changes.removed>0)&&<span>{locale==="zh"?`较上期新增 ${taskBriefState.archive.changes.added} 篇，移出 ${taskBriefState.archive.changes.removed} 篇`:`${taskBriefState.archive.changes.added} added, ${taskBriefState.archive.changes.removed} removed`}</span>}</p>
                  : <p>{formatTodayDate(locale)}</p>}
              </div>
              <nav className="pi-today-navigation" aria-label={locale==="zh"?"今日工具":"Today tools"}>
                {(todaySurface==="home"||todaySurface==="discovery"&&!demo&&!workspaceLoadFailed&&Boolean(taskBriefState.archive?.editions.length))&&
                  <TodayEditionPicker key={activeSpace.id} locale={locale} value={todayEdition}
                    compact={todaySurface==="home"} disabled={demo||workspaceLoadFailed||!taskBriefState.archive?.editions.length}
                    editions={(taskBriefState.archive?.editions||[]).filter(item=>showingLivePapers||item.id!==taskBriefState.archive?.currentId||todayEdition===item.id).map(item=>({
                      id:item.id,date:formatMonitorDate(item.publishedAt,locale),
                      source:item.trigger==="manual"?(locale==="zh"?"手动扫描":"Manual scan"):item.trigger==="visit"?(locale==="zh"?"自动扫描":"Automatic scan"):undefined,
                    }))}
                    onChange={id=>{if(id!==todayEdition)navigate("today",undefined,{panel:todaySurface,todayEdition:id||undefined});}}/>}
                {todaySurface!=="home"&&<a href={workspaceHash({view:"today",space:activeSpace.id,todayEdition:todaySurface==="discovery"?todayEdition||undefined:undefined})}>{locale==="zh"?"返回今日":"Back to Today"}</a>}
                {todaySurface==="home"?<div className="pi-today-tool-buttons">
                  <a className="pi-today-tool pi-more-reading-jump" role={moreReadingCount ? undefined : "link"} aria-label={todayMoreLabel} title={todayMoreLabel}
                    aria-disabled={!moreReadingCount||undefined}
                    href={moreReadingCount?workspaceHash({view:"today",space:activeSpace.id,panel:"reading",todayEdition:todayEdition||undefined}):undefined}
                    onClick={event=>{if(moreReadingCount&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey&&focusWorkspaceSection("#today-recommendations"))event.preventDefault();}}>
                    <InterfaceIcon name="list" />
                    <span className="pi-today-tool-caption" aria-hidden="true">{locale==="zh"?"更多":"More"}</span>
                    {moreReadingCount>0&&<span className="pi-today-more-count" aria-hidden="true">{compactNavCount(moreReadingCount)}</span>}
                  </a>
                  <a className="pi-today-tool" href={todayDiscoveryHref} aria-label={todayDiscoveryLabel} title={todayDiscoveryLabel}>
                    <InterfaceIcon name="activity" />
                    <span className="pi-today-tool-caption" aria-hidden="true">{locale==="zh"?"进度":"Progress"}</span>
                  </a>
                  <a className="pi-today-tool" href={workspaceHash({view:"today",space:activeSpace.id,panel:"settings"})}
                    aria-label={locale==="zh"?"设置":"Settings"} title={locale==="zh"?"设置":"Settings"}>
                    <InterfaceIcon name="settings" />
                    <span className="pi-today-tool-caption" aria-hidden="true">{locale==="zh"?"设置":"Settings"}</span>
                  </a>
                  <button className="pi-today-tool" type="button" {...dialogButton} disabled={!shareEditionPapers.length}
                    aria-label={locale==="zh"?"分享本期":"Share edition"} title={locale==="zh"?"分享本期":"Share edition"}
                    onClick={()=>setSnapshotDraft({spaceId:activeSpace.id,kind:"daily",editionId:taskBriefState.brief?.snapshotId,papers:shareEditionPapers})}>
                    <InterfaceIcon name="share" />
                    <span className="pi-today-tool-caption" aria-hidden="true">{locale==="zh"?"分享":"Share"}</span>
                  </button>
                  <button className="pi-today-tool pi-today-scan-button" type="button"
                    aria-label={todayScanLabel} title={todayScanHint} data-running={todayScanRunning||undefined}
                    aria-describedby={todayScanAvailable&&(showTodayDiscoveryStatus||todayScanRestriction)?"today-scan-status":undefined}
                    disabled={!todayScanAvailable||!showTodayScanAction||!monitor||monitoring||analysisBudgetBlocked||(!canResumeActiveScan&&manualCooldownBlocked)}
                    onClick={()=>void runManualMonitor(false,false,canResumeActiveScan?activeScanJob?.id:undefined)}>
                    <InterfaceIcon name={todayScanRunning?"loading":todayScanResumable?"clock":"refresh"} />
                    <span className="pi-today-tool-caption" aria-hidden="true">{todayScanResumable?(locale==="zh"?"继续":"Resume")
                      :todayScanRunning?(locale==="zh"?"进行中":"Scan…"):(locale==="zh"?"扫描":"Scan")}</span>
                  </button>
                </div>:<>
                  {todaySurface==="settings"&&<a href={workspaceHash({view:"today",space:activeSpace.id,panel:"discovery"})}>{todayDiscoveryLabel}</a>}
                  {todaySurface==="discovery"&&<a href={workspaceHash({view:"today",space:activeSpace.id,panel:"settings"})}>{locale==="zh"?"设置":"Settings"}</a>}
                </>}
              </nav>
              {todaySurface==="home"&&(showTodayDiscoveryStatus||showTodayScanNotice)&&
                <div className={showTodayScanNotice?"pi-today-scan-status":"v2-sr-only"} id="today-scan-status">
                  {showTodayDiscoveryStatus?<TodayDiscoveryStatus balanceFailure={modelConnectionFailureState(failedScanError)==="balance"} autoSearchOff={automaticSearchPaused} state={todayDiscoveryState} phase={baseScanPhase} trigger={scanTrigger} locale={locale}/>
                    :todayScanAvailable&&todayScanRestriction&&<span title={todayScanRestriction}>{todayScanRestriction}</span>}
                  {showTodayDiscoveryStatus && todayDiscoveryState==="error" && automaticSearchPaused && <button type="button" className="pi-resume-search"
                    disabled={savingPreferences || !workspaceSession || !monitor}
                    onClick={()=>{if(workspaceSession?.mode==="account")void setAutomaticSearch(true);else{setSpaceSection("identity");setSpaceDialog(true)}}}>
                    {savingPreferences?(locale==="zh"?"正在恢复…":"Resuming…"):workspaceSession?.mode==="account"?(locale==="zh"?"恢复自动搜索":"Resume automatic search"):(locale==="zh"?"连接账号以恢复自动搜索":"Connect an account to resume automatic search")}
                  </button>}
                </div>}
            </section>

            {todaySurface==="home"&&(demo||monitorLoadFailed)&&monitorReadNotice}
            {!demo&&!workspaceLoadFailed&&todaySurface==="home"&&!todayEdition&&!activeSpace.id.startsWith("local-")&&!activeSpace.id.startsWith("space-")&&
              <Suspense fallback={null}><RevisionInvitation key={activeSpace.id} spaceId={activeSpace.id} locale={locale}
                onReview={id=>navigate("thread-detail",undefined,{id,space:activeSpace.id,tab:"problem",routeFocus:"manage"})}/></Suspense>}
            {todaySurface==="home" && todayEntry}
            {todaySurface==="home"&&!demo&&!workspaceLoadFailed&&!resumePaper&&<TodayContinuation key={`${user.userId}:${activeSpace.id}`} userId={user.userId} spaceId={activeSpace.id} locale={locale} showUnavailable={!monitorLoadFailed&&!taskBriefState.error} onResume={hash=>{navigationScroll.current.set(window.location.hash,window.scrollY);window.location.hash=hash;setMobileNav(false);}}/>}

            {todaySurface==="home"&&!todayEdition&&!showingLivePapers&&!workspaceLoadFailed&&!taskBriefState.loading&&!hasPublishedTodayBrief&&monitor?.dailyBrief&&remainingBrief.length>0&&
                <section className="pi-today-legacy-brief" aria-labelledby="today-legacy-brief-title">
                  <header>
                    <h2 id="today-legacy-brief-title">{locale==="zh"?"其他入选论文":"Other selected papers"}</h2>
                    <time dateTime={monitor.dailyBrief.date}>{monitor.dailyBrief.date}</time>
                  </header>
                  <ul>{remainingBrief.map(({paper,briefIndex})=><li key={paper.id}>
                    <h3><button type="button" onClick={()=>void openRoutePaper(paper.id,"today")}><MathText inline>{paper.title}</MathText> <span aria-hidden="true">→</span></button></h3>
                    {dailySignals?.[briefIndex]&&<p><MathText inline>{dailySignals[briefIndex]}</MathText></p>}
                  </li>)}</ul>
                </section>}


            {todaySurface === "settings" && !demo && !workspaceLoadFailed && <section className="v2-monitor-panel">
              <label><input type="checkbox" role="switch" checked={automaticSearchSelected} aria-describedby="pi-automatic-search-state"
                disabled={!monitor?.automation || savingPreferences || (!automaticSearchSelected && workspaceSession?.mode!=="account")}
                onChange={event => void setAutomaticSearch(event.target.checked)} /> {locale === "zh" ? "本空间自动搜索" : "Automatic search for this space"}</label>
              <small id="pi-automatic-search-state" role="status">
                {!monitor?.automation ? (locale==="zh"?"暂时无法确认自动搜索状态":"Checking automatic search settings")
                : modelHold ? (locale==="zh"?"后台模型不可用，自动搜索已暂停。恢复前不会重试。":"Automatic search is paused because the background model is unavailable. It will not retry until resumed.")
                : !automaticSearchSelected ? (locale==="zh"?"自动搜索已关闭，仍可手动扫描。":"Automatic search is off. Manual scans are available.")
                : monitor.automation.paused ? (locale==="zh"?monitor.automation.pauseMessageZh||"自动搜索已暂停。":monitor.automation.pauseMessageEn||"Automatic search is paused.")
                : legacySearch ? (locale==="zh"?"沿用旧版自动搜索设置。打开「今日」可能启动检索并消耗模型额度。":"Legacy automatic search is enabled. Opening Today can start a search and use model credits.")
                : (locale==="zh"?"按北京时间每日检索一次，关闭页面后继续。":"Searches daily on Shanghai time, even with this page closed.")}
              </small>
              {workspaceSession?.mode==="account" && (modelHold || legacySearch) &&
                <button type="button" disabled={savingPreferences} onClick={()=>void setAutomaticSearch(true)}>
                  {modelHold?(locale==="zh"?"恢复自动搜索":"Resume automatic search"):(locale==="zh"?"改为每日检索":"Switch to daily search")}
                </button>}
              {workspaceSession?.mode!=="account"&&<button {...dialogButton} onClick={()=>{setSpaceSection("identity");setSpaceDialog(true)}}>{locale==="zh"?"连接账号以开启后台搜索":"Connect an account for background search"}</button>}
            </section>}
            {todaySurface==="settings" && !workspaceLoadFailed && activeSpaceSupportsLearning && <ResearchMaintenance key={`maintenance:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} />}
            {todaySurface==="settings" && !workspaceLoadFailed && activeSpaceSupportsLearning && <EmailSubscription key={`email:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} />}

            {todaySurface==="discovery" && monitor?.weeklyReview && <details className={`v2-weekly-review ${monitor.weeklyReview.status}`}>
              <summary><span><p className="v2-kicker">7D {locale === "zh" ? "阶段研究回顾" : "RESEARCH REVIEW"}</p><strong><MathText inline>{locale === "zh" ? monitor.weeklyReview.titleZh : monitor.weeklyReview.titleEn}</MathText></strong><small>{locale === "zh" ? `来自 ${monitor.weeklyReview.sourceDays} 天真实记录` : `Based on ${monitor.weeklyReview.sourceDays} days of real activity`}</small></span><b>＋</b></summary>
              <div className="v2-weekly-review-body"><p><MathText>{locale === "zh" ? monitor.weeklyReview.overviewZh : monitor.weeklyReview.overviewEn}</MathText></p><div><article><h3>{locale === "zh" ? "已经获得" : "What advanced"}</h3><ul>{(locale === "zh" ? monitor.weeklyReview.gainsZh : monitor.weeklyReview.gainsEn).map((item) => <li key={item}>{item}</li>)}</ul></article><article><h3>{locale === "zh" ? "仍有缺口" : "Remaining gaps"}</h3><ul>{(locale === "zh" ? monitor.weeklyReview.gapsZh : monitor.weeklyReview.gapsEn).map((item) => <li key={item}>{item}</li>)}</ul></article><article><h3>{locale === "zh" ? "下一步行动" : "Next moves"}</h3><ol>{(locale === "zh" ? monitor.weeklyReview.nextStepsZh : monitor.weeklyReview.nextStepsEn).map((item) => <li key={item}>{item}</li>)}</ol></article></div></div>
            </details>}

            <div className="v2-research-utilities">
            {todaySurface==="discovery"&&<section className="v2-monitor-panel v2-monitor-compact">
              <div className="v2-monitor-head">
                <div className="v2-monitor-intro"><p className="v2-kicker">{locale === "zh" ? "论文发现" : "PAPER DISCOVERY"}</p><h2>{locale === "zh" ? "论文扫描" : "Paper scan"}</h2><p>{locale === "zh" ? "近 14 天 · 近 6 个月 · 近 5 年" : "14 days · 6 months · 5 years"}</p></div>
                <div className="v2-monitor-actions">
                  <span className={"v2-monitor-status " + (scanIsActive ? "scanning" : monitor?.status || "idle")}><i />{!monitor ? (locale === "zh" ? "正在读取已有内容" : "Loading saved content") : scanIsActive ? scanPhase : monitor?.status === "error" ? t.scanError : monitor?.status === "ready" ? monitorReadyLabel : t.neverScanned}</span>
                  <button className="secondary" type="button" {...dialogButton} onClick={openSourceSettings} disabled={!monitor?.preferences || scanIsActive}>{t.editSources}</button>
<button type="button" onClick={() => void runManualMonitor(false,false,canResumeActiveScan?activeScanJob?.id:undefined)} title={demo ? "演示不执行扫描" : undefined} disabled={demo || !monitor || monitoring || analysisBudgetBlocked || (!canResumeActiveScan && (scanIsActive || manualCooldownBlocked))}>{canResumeActiveScan ? (locale === "zh" ? "从断点继续" : "Resume saved scan") : scanIsActive ? `${t.scanningButton} ${scanProgressLabel}` : analysisBudgetBlocked ? (locale === "zh" ? "明日额度刷新后继续" : "Resume after tomorrow's reset") : manualCooldownBlocked ? (locale === "zh" ? `约 ${monitor?.retryAfterMinutes || 1} 分钟后可再扫描` : `Scan again in about ${monitor?.retryAfterMinutes || 1} min`) : resumeAvailable ? (locale === "zh" ? "从断点继续" : "Resume") : compactScanAvailable ? (locale === "zh" ? "扫描近 14 天" : "Scan latest 14 days") : monitor?.scanJob?.needsRefresh ? (locale === "zh" ? "用新版重新扫描" : "Rescan with new method") : t.scanNow}</button>
                </div>
              </div>
              {monitor?.automation?.pauseReason==="model_unavailable"&&<p role="status">{locale==="zh"?"模型余额或服务不可用，自动发现已暂停。你可以继续阅读已保存论文。":"Model credit or service unavailable. Automatic discovery is paused. Your saved papers remain readable."} <a href="/demo">{locale==="zh"?"体验演示":"Explore demo"}</a></p>}
              {!demo&&monitor?.analysisBudget?.remaining!=null&&<p>{locale==="zh"?"今日可用扫描分析次数":"Scan analyses available today"} · {monitor.analysisBudget.remaining} <a href={locale==="zh"?"/privacy":"/privacy?lang=en"}>{locale==="zh"?"试用规则":"Trial rules"}</a></p>}
              {analysisBudgetBlocked && !scanIsActive && <div className="v2-scan-budget-note"><InterfaceIcon name="clock" /><p>{locale === "zh" ? "今天的完整扫描额度已用完；Pi 会在刷新后继续，现有论文、偏好与断点均已保留。" : "Today's full-scan budget is exhausted. Pi will continue after the reset; papers, preferences, and checkpoints are preserved."}</p></div>}
              {backgroundAutomationDeferred && !analysisBudgetBlocked && <div className="v2-scan-budget-note" role="status"><InterfaceIcon name="clock" /><p>{locale === "zh" ? "无人操作的后台扫描已待机以控制费用；你现在仍可手动扫描，已有候选、论文与进度都会保留。" : "Unattended background scanning is on standby to control cost. You can still scan manually now, and existing candidates, papers, and progress are preserved."}</p></div>}
              {compactScanAvailable && !manualCooldownBlocked && <div className="v2-scan-budget-note" role="status"><span>↗</span><p>{locale === "zh" ? "今天适合先看最新变化：本轮只扫描近 14 天并完成最多 2 篇严格判断；半年和五年窗口会在额度刷新后自动继续，论文与偏好不会丢失。" : "Start with the newest changes today: this pass scans the latest 14 days and strictly evaluates up to two papers. Six-month and five-year horizons continue after the reset, with papers and preferences preserved."}</p></div>}
              {manualCooldownBlocked && !scanIsActive && <div className="v2-scan-cooldown-note" role="status"><InterfaceIcon name="clock" /><div><strong>{locale === "zh" ? "刚才没有启动重复扫描" : "A duplicate scan was not started"}</strong><p>{locale === "zh" ? `上次扫描仍在费用保护期，约 ${monitor?.retryAfterMinutes || 1} 分钟后可再次运行；现有推荐、论文库和进度都没有变化。` : `The previous scan is still inside its cost-protection window. Try again in about ${monitor?.retryAfterMinutes || 1} minutes; recommendations, library papers, and progress remain unchanged.`}</p></div></div>}
              {monitor?.scanJob?.needsRefresh && !scanIsActive && !compactScanAvailable && <div className="v2-scan-upgrade-note"><InterfaceIcon name="refresh" className="pi-state-mark" /><div><strong>{locale === "zh" ? "当前结果来自旧版筛选方法" : "These results use the previous screening method"}</strong><p>{locale === "zh" ? "新版会先完成近 14 天新论文的优先判断，再继续半年与五年补读；按研究方向保留名额，质量门槛不变。此次升级重扫不受本小时冷却限制。" : "The new method decides on papers from the latest 14 days first, then continues with six-month and five-year catch-up. Research directions keep protected slots and the quality gate is unchanged. This upgrade rescan bypasses the hourly cooldown."}</p></div></div>}
              {monitor?.status === "error" && credentialFailureRecovered && (
                <div className="v2-scan-credential-restored" role="status"><span>✓</span><div><strong>{locale === "zh" ? "模型连接已恢复，扫描断点仍在" : "Model connection restored; checkpoint preserved"}</strong><p>{locale === "zh" ? "无需重新检索候选；使用上方“从断点继续”即可恢复。" : "Candidates will not be retrieved again; use Resume above to continue."}</p></div></div>
              )}
              {monitor?.status === "error" && !credentialFailureRecovered && (
                <details id="discovery-recovery" className={`v2-scan-failure ${isModelCredentialFailure(failedScanError) ? "credential" : ""}`} role="alert">
                  <summary>
                    <span>!</span>
                    <strong>{locale === "zh" ? "扫描暂停，进度已保存" : "Scan paused; progress saved"}</strong>
                    {failedScanJob && <small>{locale === "zh"
                      ? `${failedScanJob.discoveredCount || 0} 候选 · ${failedScanJob.reviewedCount || 0}/${failedScanJob.candidateCount || 0} 已筛选`
                      : `${failedScanJob.discoveredCount || 0} candidates · ${failedScanJob.reviewedCount || 0}/${failedScanJob.candidateCount || 0} screened`}</small>}
                    <b>{locale === "zh" ? "查看原因" : "Details"}<i>＋</i></b>
                  </summary>
                  <div>
                    <p>{monitorFailureMessage(failedScanError, locale)}</p>
                    {failedScanJob?.nextRetryAt && monitor?.automation?.userEnabled !== false && !monitor?.automation?.paused && !isModelCredentialFailure(failedScanError) && <small>{locale === "zh"
                      ? `Pi 会在 ${formatMonitorDate(failedScanJob.nextRetryAt, locale)} 后自动重试；也可以稍后手动从断点继续。`
                      : `Pi will retry automatically after ${formatMonitorDate(failedScanJob.nextRetryAt, locale)}; you can also resume the checkpoint later.`}</small>}
                    {isModelCredentialFailure(failedScanError) && <button className="secondary" type="button" {...dialogButton} onClick={() => { setModelSettingsError(monitorFailureMessage(failedScanError, locale)); setModelSettingsOpen(true); }}>{locale === "zh" ? "检查 Key" : "Check key"}</button>}
                  </div>
                </details>
              )}
              {scanIsActive && (
                <div className="v2-scan-progress" role="status" aria-live="polite" aria-label={`${scanPhase} ${scanProgressLabel}`}>
                  <div><span>{scanPhase}</span><strong>{scanProgressLabel}</strong></div>
                  <i><b style={{ width: `${scanProgress}%` }} /></i>
                  <small>
                    {scanTrigger && <>{scanTrigger} · </>}
                    {activeScanJob?.discoveredCount || 0} {locale === "zh" ? "条候选" : "candidates"}
                    {["screening", "deep_reviewing", "reviewing"].includes(effectiveScanStatus) && <> · {activeScanJob?.reviewedCount || 0}{activeScanJob?.candidateCount ? ` / ${activeScanJob.candidateCount}` : ""} {locale === "zh" ? "篇已筛选保存" : "screened and saved"}</>}
                    {effectiveScanStatus === "deep_reviewing" && !verificationInProgress && <> · {activeScanJob?.deepCompletedCount || 0} {locale === "zh" ? "篇深度解读已保存" : "deep interpretations saved"}</>}
                    {verificationInProgress && <> · {activeScanJob?.verificationCompletedCount || 0} / {activeScanJob?.verificationTargetCount || 0} {locale === "zh" ? "篇证据已核对" : "evidence checks complete"}</>}
                    {verificationInProgress && Boolean(activeScanJob?.verificationPendingCount) && <> · {activeScanJob?.verificationPendingCount} {locale === "zh" ? "篇待处理" : "remaining"}</>}
                    {effectiveScanStatus === "deep_reviewing" && Boolean(activeScanJob?.deepDeferredCount) && <> · {activeScanJob?.deepDeferredCount} {locale === "zh" ? "篇已延后，不阻塞本轮" : "deferred without blocking this scan"}</>}
                    {healthyCoverageCount > 0 && <> · {healthyCoverageCount} {locale === "zh" ? "类来源正常" : "source groups healthy"}</>}
                    {displayScanElapsedSeconds > 0 && <> · {locale === "zh" ? "本轮用时 " : "Scan elapsed "}{displayScanElapsedSeconds < 60 ? `${displayScanElapsedSeconds}s` : `${Math.floor(displayScanElapsedSeconds / 60)}m ${displayScanElapsedSeconds % 60}s`}</>}
                    {locale === "zh" ? " · 上次推荐仍可继续阅读" : " · Previous recommendations remain readable"}
                  </small>
                  {["screening", "deep_reviewing"].includes(effectiveScanStatus) && <em className="v2-resume-note">✓ {locale === "zh" ? "每完成一批就会立即保存；推荐出现后可先阅读，无需等待整轮结束" : "Each completed batch is saved immediately. You can start reading before the full scan finishes."}</em>}
                  {activeScanJob?.resumeOfJobId && <em className="v2-resume-note">↻ {locale === "zh" ? `正在从已保存检查点续跑 · 第 ${activeScanJob.attempt || 2} 次尝试` : `Resuming from a saved checkpoint · attempt ${activeScanJob.attempt || 2}`}</em>}
                  {restoredOldScan && !activeScanJob?.resumeOfJobId && <em className="v2-resume-note">↻ {locale === "zh" ? "已从旧任务的保存断点恢复，不沿用中断期间的耗时" : "Restored from an older checkpoint; inactive time is not counted."}</em>}
                </div>
              )}
              <div className="v2-monitor-meta"><button className="v2-inbox-summary" type="button" onClick={() => { setLibraryFilter("inbox"); setLibraryStageFilter("all"); setInboxFilter("all");setLibraryPageNumber(1); navigate("library",undefined,{libraryFilter:'inbox',libraryStage:undefined,libraryInbox:undefined,libraryPage:undefined}); }}><span>{monitor?.historyCounts?.inbox || 0} {locale === "zh" ? "篇待你查看" : "papers for you to review"}</span><small>{monitor?.historyCounts?.unseen || 0} {t.unseen} · {locale === "zh" ? "未处理内容会保留" : "Unresolved papers stay here"}</small><b>→</b></button>
              <details className="v2-scan-details">
                <summary>{locale === "zh" ? "扫描范围与来源" : "Scan scope & sources"}<b>＋</b></summary>
                <p>{monitor?.scanJob ? (locale === "zh" ? "最近任务" : "Latest task") : (locale === "zh" ? "本简报" : "This brief")}</p><dl className="v2-monitor-run-funnel"><div><dt>{locale === "zh" ? "候选" : "Candidates"}</dt><dd>{runFunnel.scanned ?? "—"}</dd></div><div><dt>{locale === "zh" ? "筛选" : "Screened"}</dt><dd>{runFunnel.screened ?? "—"}</dd></div><div><dt>{locale === "zh" ? "深评" : "Deep review"}</dt><dd>{runFunnel.deepReviewed ?? "—"}</dd></div><div><dt>{locale === "zh" ? "入选" : "Selected"}</dt><dd>{runFunnel.recommended ?? "—"}</dd></div></dl>
                <div className="v2-horizon-strip" aria-label={locale === "zh" ? "本轮三个时间窗的实际检索状态" : "Actual retrieval status for the three horizons"}>
                  {scanHorizonStats.map((item) => {
                    const label = item.horizon === "days" ? t.daysHorizon : item.horizon === "months" ? t.monthsHorizon : t.yearsHorizon;
                    const purpose = item.horizon === "days"
                      ? (locale === "zh" ? "捕捉最新变化" : "Newest changes")
                      : item.horizon === "months" ? (locale === "zh" ? "新且质量高" : "Recent and high quality")
                        : (locale === "zh" ? "核心、代表性成果" : "Durable representative work");
                    const statusLabel = item.status === "searching" ? (locale === "zh" ? "检索中" : "Searching") : item.status === "complete" ? (locale === "zh" ? "已检索" : "Searched") : (locale === "zh" ? "待检索" : "Pending");
                    return <article className={item.status} key={item.horizon}><header><span><i />{label}</span><b>{statusLabel}</b></header><strong>{item.candidates === null ? purpose : `${item.candidates} ${locale === "zh" ? "篇候选" : "candidates"}`}</strong><small>{item.candidates === null ? (locale === "zh" ? "下次扫描会显示实际候选和入筛数量" : "The next scan will show retrieved and queued counts") : (locale === "zh" ? `${item.newCandidates || 0} 篇本轮新发现 · ${item.queued || 0} 篇进入筛选` : `${item.newCandidates || 0} new this run · ${item.queued || 0} queued`)}</small></article>;
                  })}
                </div>
                <div className="v2-source-profile"><div><span>{t.detectedDomain}</span><strong>{locale === "zh" ? monitor?.preferences?.profileNameZh : monitor?.preferences?.profileNameEn}</strong><em>{monitor?.preferences?.userModified ? t.userCustomized : t.systemProvided}</em></div><div><span>{t.prioritySources}</span><p>{monitor?.preferences?.priorityVenues.slice(0, 6).map((venue) => <i key={venue}>{venue}</i>)}</p></div>{Boolean(monitor?.preferences?.trackedAuthors?.length) && <div><span>{locale === "zh" ? "追踪作者" : "Tracked authors"}</span><p>{monitor?.preferences?.trackedAuthors.slice(0, 6).map((author) => <i key={author}>{author}</i>)}</p></div>}</div>
                {SHOW_INTERNAL_QUALITY_UI && monitor?.queryPlan && <div className="v2-query-plan"><InterfaceIcon name="search" className="pi-state-mark" /><div><strong>{locale === "zh" ? "研究线索驱动的今日检索" : "Today's route-guided discovery"} · {monitor.queryPlan.queryCount} {locale === "zh" ? "组查询" : "queries"}</strong><p><MathText>{locale === "zh" ? monitor.queryPlan.rationaleZh : monitor.queryPlan.rationaleEn}</MathText></p></div></div>}
                <dl className="v2-monitor-metrics">
                  <div><dt>{t.lastScan}</dt><dd>{formatMonitorDate(monitor?.lastRunAt || null, locale)}</dd></div>
                  <div><dt>{t.nextScan}</dt><dd>{monitor?.automation?.paused ? (locale === "zh" ? "等待你处理后恢复" : "Waiting for your return") : formatMonitorDate(monitor?.nextRunAt || null, locale)}</dd></div>
                  <div>
                    <dt>{locale === "zh" ? "自动监控" : "Automatic monitoring"}</dt>
                    <dd title={locale === "zh" ? monitor?.automation?.pauseMessageZh : monitor?.automation?.pauseMessageEn}>
                      {monitor?.automation?.paused
                        ? `${locale === "zh" ? "已待机" : "On standby"} · ${monitor.automation.pauseReason === "daily_budget" ? (locale === "zh" ? "今日预算已用完" : "daily budget used") : monitor.automation.pauseReason === "model_unavailable" ? (locale === "zh" ? "模型待恢复" : "model unavailable") : monitor.automation.pauseReason === "user_paused" ? (locale==="zh"?"等待你开启自动搜索":"enable automatic search to resume") : monitor.automation.pauseReason === "space_deleted" ? (locale === "zh" ? "手动扫描后恢复" : "manual scan required") : (locale === "zh" ? "下次打开后恢复" : "resumes next visit")}`
                        : `${locale === "zh" ? "每日继续发现" : "Daily discovery"} · ${monitor?.automation?.pendingRecommendations || 0} ${locale === "zh" ? "篇待浏览" : "to browse"}`}
                    </dd>
                  </div>
                  <div><dt>{locale === "zh" ? "上次触发" : "Last trigger"}</dt><dd>{monitor?.lastTrigger === "scheduled" ? (locale === "zh" ? "后台定时" : "Scheduled") : monitor?.lastTrigger === "manual" ? (locale === "zh" ? "手动深挖" : "Manual deep dive") : (locale === "zh" ? "打开时补扫" : "Catch-up on visit")}</dd></div>
                  <div><dt>{locale === "zh" ? "持续探索轮次" : "Exploration round"}</dt><dd>#{monitor?.explorationRound || 0}</dd></div>
                  <div><dt>{monitor?.knownCount || 0} {t.knownPapers}</dt><dd>{monitor?.scannedCount || 0} {t.scannedPapers}</dd></div>
                </dl>
                {SHOW_INTERNAL_QUALITY_UI && monitor?.qualityMetrics && <dl className="v2-quality-metrics"><div><dt>{locale === "zh" ? "7日入选率" : "7-day selection yield"}</dt><dd>{monitor.qualityMetrics.recommendationYield}%</dd></div><div><dt>{locale === "zh" ? "用户接受率" : "User acceptance"}</dt><dd>{monitor.qualityMetrics.acceptanceRate}%</dd></div><div><dt>{locale === "zh" ? "候选 / 深度评审" : "Candidates / reviewed"}</dt><dd>{monitor.qualityMetrics.candidates} / {monitor.qualityMetrics.reviewed}</dd></div><div><dt>{locale === "zh" ? "7日智能用量" : "7-day AI usage"}</dt><dd>{Math.round((monitor.qualityMetrics.inputTokens + monitor.qualityMetrics.outputTokens) / 1000)}k tokens</dd></div></dl>}
                {SHOW_INTERNAL_QUALITY_UI && Boolean(monitor?.discoveryPerformance?.sources.length) && <div className="v2-discovery-performance"><header><strong>{locale === "zh" ? "发现来源表现" : "Discovery performance"}</strong><small>{locale === "zh" ? "依据真实入选与反馈持续调整" : "Updated from real selections and feedback"}</small></header>{monitor?.discoveryPerformance?.sources.slice(0, 6).map((source) => <div key={`${source.channel}:${source.sourceKey}`}><span>{source.sourceKey.replace(/_/g, " ")}</span><i>{source.channel}</i><b>{source.papers}</b><em>{source.acceptanceRate}%</em></div>)}</div>}
                {SHOW_INTERNAL_QUALITY_UI && Boolean(monitor?.discoveryPerformance?.tracks.length) && <div className="v2-track-performance"><span>{locale === "zh" ? "研究方向命中" : "Research-track fit"}</span><div>{monitor?.discoveryPerformance?.tracks.slice(0, 6).map((track) => <i key={track.trackId}><b><MathText inline>{locale === "zh" ? track.titleZh : track.titleEn}</MathText></b><small>{track.papers} {locale === "zh" ? "篇" : "papers"} · {track.acceptanceRate}%</small></i>)}</div></div>}
                {!!monitor?.coverage?.length && <div className="v2-coverage-ledger"><span>{locale === "zh" ? "探索覆盖" : "Discovery coverage"}</span><div>{monitor.coverage.slice(0, 8).map((source) => <i className={source.healthy ? "healthy" : "degraded"} key={coverageIdentity(source)} title={source.channel}><b />{source.sourceKey.replace(/_/g, " ")}<small>+{source.newCandidates}</small></i>)}</div></div>}
                <p>{t.autoVisit}</p>
              </details>
              </div>
            </section>}

            {!workspaceLoadFailed&&discoveryBrief&&<TaskBriefEvidence key={discoveryBrief.snapshotId} spaceId={activeSpace.id}
              brief={discoveryBrief} locale={locale} demo={demo} onRead={id=>void openRoutePaper(id,"today")}
              overview={discoveryBriefOverview&&<MathText inline>{discoveryBriefOverview}</MathText>}/>}

            {todaySurface==="records"&&<section id="today-reminders" className="pi-today-alerts" aria-label={locale==="zh"?"待处理提醒":"Pending alerts"}>
              {pendingActionNotifications.length>0?<><header>
                <h2>{locale==="zh"?`${pendingActionNotifications.length} 条未读`:`${pendingActionNotifications.length} unread`}</h2>
                <button type="button" disabled={markingAlerts===activeSpace.id} onClick={()=>void markNotificationsRead()}>
                  {markingAlerts===activeSpace.id ? (locale==="zh"?"正在保存…":"Saving…") : (locale==="zh"?"全部标为已读":"Mark all as read")}
                </button>
              </header>
              <ul>{pendingActionNotifications.map(notification=>{
                const group=notification.kind==="must_read" && (notification.paperIds?.length||0)>1;
                return <li key={notification.id}>
                <div><small>{formatNotificationTime(notification.createdAt,locale)}</small>
                  <h3><MathText inline>{locale==="zh"?notification.titleZh:notification.titleEn}</MathText></h3>
                  {group ? <div className="pi-alert-papers">
                    {notification.paperIds?.map(id=>{
                      const paper=priorityPaper(id);
                      return paper ? <button type="button" key={id} aria-label={paper.title}
                        onClick={()=>openResearchNotification(notification,id)}>
                        <MathText inline>{paper.title}</MathText><span aria-hidden="true">→</span>
                      </button> : null;
                    })}
                  </div> : <p><MathText>{locale==="zh"?notification.bodyZh:notification.bodyEn}</MathText></p>}
                </div>
                {group ? <button type="button" disabled={markingAlerts===activeSpace.id} onClick={()=>void markNotificationsRead(notification)}>
                  {locale==="zh"?"标为已读":"Mark as read"}
                </button> : <button type="button" onClick={()=>openResearchNotification(notification)}>{notificationActionLabel(notification.kind,locale)} →</button>}
              </li>})}</ul></>:<p role="status">{locale==="zh"?"暂无未读提醒":"No unread alerts"}</p>}
            </section>}
              {todaySurface==="discovery" && <> {Boolean(activityGroups.length) && <details className="v2-activity-log" open={notificationsExpanded} onToggle={(event) => setNotificationsExpanded(event.currentTarget.open)}><summary><span><strong>{locale === "zh" ? "Pi 运行记录" : "Pi activity"}</strong><small>{locale === "zh" ? "扫描和恢复信息，不计入待处理" : "Scan activity, not an action item"}</small></span><b>{notificationsExpanded ? (locale === "zh" ? "收起" : "Close") : (locale === "zh" ? "查看" : "View")} ＋</b></summary><div>{activityGroups.slice(0, 7).map((activity) => <article key={activity.key}><span>✓</span><div><strong>{locale === "zh" ? "扫描完成" : "Scan complete"}{activity.recovered ? (locale === "zh" ? " · 已从断点续跑" : " · resumed from checkpoint") : ""}</strong><p><MathText>{locale === "zh" ? activity.primary.bodyZh : activity.primary.bodyEn}</MathText></p><small>{formatNotificationTime(activity.primary.createdAt, locale)}</small></div><button type="button" onClick={() => openTodaySurface("discovery")}>{locale === "zh" ? "扫描详情" : "Scan details"} →</button></article>)}</div></details>} </>}
            </div>
            {todaySurface==="discovery"&&<QualityReviewStatus monitor={monitor} locale={locale} phase={scanPhase} failureMessage={monitorFailureMessage(failedScanError, locale)} formatTime={formatMonitorDate} onOpenPaper={id => void openRoutePaper(id, "today")} onContinueReview={() => void runManualMonitor(true)} reviewDisabled={demo || !monitor || scanIsActive || monitoring || analysisBudgetBlocked} />}
            {todaySurface==="discovery" && todayEntry}

            {SHOW_INTERNAL_QUALITY_UI && monitor?.pilotEvaluation && <section className="v2-pilot-evaluation"><header><div><p className="v2-kicker warm">{locale === "zh" ? "7 天真实试运行" : "7-DAY LIVE PILOT"}</p><h2>{monitor.pilotEvaluation.complete ? (locale === "zh" ? "试运行周期已完成" : "Pilot period complete") : (locale === "zh" ? `第 ${monitor.pilotEvaluation.elapsedDays || 0} / 7 天` : `Day ${monitor.pilotEvaluation.elapsedDays || 0} of 7`)}</h2></div><strong>{monitor.pilotEvaluation.succeeded}/{monitor.pilotEvaluation.attempts}<small>{locale === "zh" ? "成功扫描" : "successful scans"}</small></strong></header><div>{monitor.pilotEvaluation.criteria.map((criterion) => <article className={criterion.status} key={criterion.id}><span>{criterion.status === "pass" ? "✓" : criterion.status === "watch" ? "!" : "·"}</span><div><strong>{pilotCriterionLabel(criterion.id, locale)}</strong><small>{criterion.id === "paperQuality" ? (locale === "zh" ? `${criterion.value} 次错误类型反馈` : `${criterion.value} wrong-type reports`) : criterion.id === "horizons" ? `${criterion.value}/3` : criterion.id === "deduplication" ? (locale === "zh" ? `${criterion.value} 次重复已避免` : `${criterion.value} duplicates avoided`) : `${criterion.value}%`}</small></div><b>{criterion.status === "pass" ? (locale === "zh" ? "达标" : "Pass") : criterion.status === "watch" ? (locale === "zh" ? "观察" : "Watch") : (locale === "zh" ? "等待数据" : "Waiting")}</b></article>)}</div><footer><span><MathText inline>{locale === "zh" ? `可靠性 ${monitor.pilotEvaluation.summary.reliability}% · 接受率 ${monitor.pilotEvaluation.summary.acceptanceRate}% · 每篇有效推荐约 ${monitor.pilotEvaluation.summary.tokensPerRecommendation || 0} token` : `${monitor.pilotEvaluation.summary.reliability}% reliability · ${monitor.pilotEvaluation.summary.acceptanceRate}% acceptance · ${monitor.pilotEvaluation.summary.tokensPerRecommendation || 0} tokens per useful recommendation`}</MathText></span></footer></section>}

            {todaySurface==="discovery" && SHOW_INTERNAL_QUALITY_UI && monitor?.operationsDashboard && <section className="v2-operations-dashboard"><header><div><p className="v2-kicker">{locale === "zh" ? "发现质量" : "DISCOVERY QUALITY"}</p><h2>{locale === "zh" ? "每次扫描是否真的带来新的、有用的论文" : "Whether each scan finds genuinely new, useful work"}</h2></div><small>{locale === "zh" ? `近 ${monitor.operationsDashboard.periodDays} 天真实运行数据` : `Last ${monitor.operationsDashboard.periodDays} days of real activity`}</small></header><div className="v2-operations-metrics"><article><span>{locale === "zh" ? "新候选" : "New candidates"}</span><strong>{monitor.operationsDashboard.totals.newCandidates}</strong><small>{monitor.operationsDashboard.totals.candidates} {locale === "zh" ? "篇独立候选" : "unique candidates"}</small></article><article><span>{locale === "zh" ? "去重节省" : "Duplicates avoided"}</span><strong>{monitor.operationsDashboard.totals.duplicatesAvoided}</strong><small>{monitor.operationsDashboard.totals.duplicateAvoidanceRate}% {locale === "zh" ? "无需重复交给 LLM" : "kept away from the LLM"}</small></article><article><span>{locale === "zh" ? "深审入选率" : "Review yield"}</span><strong>{monitor.operationsDashboard.totals.recommendationYield}%</strong><small>{monitor.operationsDashboard.totals.recommended} / {monitor.operationsDashboard.totals.reviewed} {locale === "zh" ? "篇入选" : "selected"}</small></article><article><span>{locale === "zh" ? "用户接受率" : "Acceptance"}</span><strong>{monitor.operationsDashboard.totals.acceptanceRate}%</strong><small>{monitor.operationsDashboard.totals.tokensPerRecommendation ? `${Math.round(monitor.operationsDashboard.totals.tokensPerRecommendation / 100) / 10}k token / ${locale === "zh" ? "推荐" : "recommendation"}` : (locale === "zh" ? "等待更多反馈" : "Awaiting feedback")}</small></article></div><div className="v2-operations-body"><div className="v2-scan-trend"><h3>{locale === "zh" ? "每日发现趋势" : "Daily discovery trend"}</h3>{monitor.operationsDashboard.daily.length ? monitor.operationsDashboard.daily.map((day) => <div key={day.date}><time>{day.date.slice(5)}</time><i><b style={{ width: `${Math.max(3, day.candidates / operationsMaxCandidates * 100)}%` }} /></i><span>+{day.newCandidates}</span><em>{day.recommended} {locale === "zh" ? "入选" : "selected"}</em></div>) : <p>{locale === "zh" ? "完成第一轮新版本扫描后，这里会开始记录趋势。" : "Trend data will appear after the first scan on this version."}</p>}</div><div className="v2-horizon-performance"><h3>{locale === "zh" ? "三层覆盖效率" : "Three-horizon efficiency"}</h3>{monitor.operationsDashboard.horizons.map((item) => <article key={item.horizon}><span>{item.horizon === "days" ? t.daysHorizon : item.horizon === "months" ? t.monthsHorizon : t.yearsHorizon}</span><strong>{item.discoveryYield}%</strong><small>{item.branches} {locale === "zh" ? "条分支" : "branches"} · {item.cooling} {locale === "zh" ? "条降频" : "cooling"}</small></article>)}</div></div>{Boolean(monitor.explorationLedger?.length) && <details className="v2-exploration-ledger"><summary><span><b>{locale === "zh" ? "持续探索账本" : "Continuous exploration ledger"}</b><small>{locale === "zh" ? "Pi 记录每条检索分支的位置；低收益分支自动降频，之后再回访。" : "Pi remembers each branch position, cools low-yield paths, and revisits them later."}</small></span><strong>{monitor.explorationLedger?.length} →</strong></summary><div>{monitor.explorationLedger?.slice(0, 16).map((branch) => <article className={branch.status} key={`${branch.horizon}:${branch.id}`}><header><span>{branch.horizon === "days" ? t.daysHorizon : branch.horizon === "months" ? t.monthsHorizon : t.yearsHorizon} · {branch.channel}</span><b>{explorationStatusLabel(branch.status, locale)}</b></header><p>{branch.queryText || branch.sourceKey.replace(/_/g, " ")}</p><footer><span>{locale === "zh" ? "游标" : "cursor"} {branch.nextCursor}</span><span>{branch.attempts} {locale === "zh" ? "轮" : "rounds"}</span><span>{branch.newCandidates}/{branch.candidates} {locale === "zh" ? "新发现" : "new"}</span><strong>{branch.discoveryYield}%</strong></footer></article>)}</div></details>}</section>}

            {todaySurface==="discovery" && !!monitor?.mapChanges?.length && <details className="v2-route-changes v2-route-changes-compact"><summary><span><strong>{locale === "zh" ? "研究路线变化" : "Research route changes"}</strong><small>{monitor.mapChanges.length} {locale === "zh" ? "项更新" : "updates"}</small></span><b>＋</b></summary><div>{monitor.mapChanges.slice(0, 3).map((change) => { const kind = routeChangeKindLabel(change.kind); return <article key={change.id}><InterfaceIcon name={kind.symbol} /><div><small><MathText inline>{locale === "zh" ? change.trackTitleZh : change.trackTitleEn}</MathText> · {locale === "zh" ? kind.zh : kind.en}{change.kind === "new_evidence" ? ` · ${change.confidence}%` : ""}</small><h3><MathText inline>{change.kind === "new_evidence" ? change.paperTitle : locale === "zh" ? change.titleZh : change.titleEn}</MathText></h3><p><MathText>{locale === "zh" ? change.summaryZh : change.summaryEn}</MathText></p></div></article>; })}</div><footer><button type="button" onClick={() => navigate("threads")}>{locale === "zh" ? "查看研究路线" : "Open research routes"} →</button></footer></details>}



          </main>
        )}

        {(view === "threads" || view === "paper-detail" && paperReturnView === "threads" || view === "workbook" && workbookReturnView === "threads" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "threads") && (
          <main hidden={view !== "threads"} className={`v2-page v2-map-page ${researchMapMode === "directions" ? "pi-leads-page" : "pi-graph-explorer-page"}`}>
            {researchMapMode === "directions" ? <div className="pi-route-list-heading">
              <h1>{locale === "zh" ? "研究路线" : "Research routes"}</h1>
            {!demo && view==="threads" && !mapReadIssue && mapReadSpaceId===activeSpace.id &&
              <DeferredWorkspacePanel locale={locale}><RouteDesigner model={routeModel} key={user.userId+":"+activeSpace.id} userId={user.userId} spaceId={activeSpace.id}
                first={!researchMap.tracks.length} name={activeSpace.name} description={activeSpace.description} locale={locale}
                onCreated={id=>{setMapReadRevision(v=>v+1);void openResearchQuestion(id)}} /></DeferredWorkspacePanel>}
            </div> : <header className="v2-page-head v2-map-head v2-route-page-head">
              <h1>{locale === "zh" ? "文献探索" : "Literature explorer"}</h1>
              <div className="v2-map-head-actions"><button className="v2-route-back-overview" type="button" onClick={() => { setResearchMapMode("directions"); setSelectedNetworkPaperId(null); if (graphReturnView !== "threads") navigate(graphReturnView); else navigate("threads", workbookTrackId, { graph: undefined }); }}>{graphReturnView === "library" ? (locale === "zh" ? "← 返回论文库" : "← Back to library") : graphReturnView === "thread-detail" ? (locale === "zh" ? "← 返回路线材料" : "← Back to route materials") : (locale === "zh" ? "← 返回路线总览" : "← Back to route overview")}</button></div>
            </header>}
            {researchMapMode==="papers"&&researchMap.tracks.length>0&&<label className="pi-explorer-scope">
              <span>{locale==="zh"?"探索范围":"Explore papers from"}</span>
              <select value={routeBrowseTrack?.id||""} onChange={event=>{
                if(!event.target.value){openLibraryForExploration();return;}
                paperNetworkNavigation.changeTrack(event.target.value);
                setPaperNetworkOriginCanonicalIds([]);
                resetResearchNetworkExpansion([]);
                setGraphDetailsOpen(false);
                setLibraryViewState(current=>({...current,neighbor:undefined}));
              }}>
                <option value="">{locale==="zh"?"论文库焦点":"Library focus"}</option>
                {researchMap.tracks.map(track=><option key={track.id} value={track.id}><MathText plain>{locale==="zh"?track.titleZh:track.titleEn}</MathText></option>)}
              </select>
            </label>}
            {researchMapMode === "papers" && graphSurface === "library" && <DeferredWorkspacePanel locale={locale}>
              <LibraryExplorer spaceId={activeSpace.id} locale={locale} active={view==="threads"}
                graphMode={paperNetworkMode} onGraphMode={changeNetworkMode} onLibrary={openLibraryForExploration}
                controlledSelection={graphCompareTrack?graphComparisonSelection:undefined}
                location={{focusId:libraryViewState.focusId||libraryGraphPaperId||undefined,secondId:libraryViewState.secondId,neighbor:libraryViewState.neighbor,display:libraryViewState.display}}
                onStateChange={(state,history)=>{
                  setLibraryViewState(current=>({...current,...state,focusId:"focusId" in state?state.focusId||"":current.focusId}));
                  updateWorkspaceHash({ ...("focusId" in state?{libraryFocus:state.focusId}:{}),
                    ...("secondId" in state?{graphSecond:state.secondId}:{}),...("neighbor" in state?{libraryNeighbor:state.neighbor}:{}),...("display" in state?{libraryDisplay:state.display}:{}) },history);
                }} onOpen={id => void openRoutePaper(id,"threads")} />
            </DeferredWorkspacePanel>}
            {researchMapMode === "papers" && graphSurface==="library" && <LibraryComparisonControls graph spaceId={activeSpace.id} trackId={graphCompareTrack} locale={locale} selection={graphComparisonSelection} onTrack={paperNetworkNavigation.changeCompareTrack} onResearch={()=>navigatePrimary("threads")} />}
            {view==="threads" && researchMapMode==="papers" && graphCompareTrack && currentGraphTask.papers.length>0 &&
              <RouteSelectionBar userId={user.userId} spaceId={activeSpace.id} trackId={graphCompareTrack} locale={locale} selection={graphComparisonSelection} requireQuestion
                onMaterials={()=>document.querySelector('.pi-library-citation-start, .pi-route-evidence-map, .pi-library-explorer')?.scrollIntoView({block:'start'})}
                onCompare={()=>openWorkbook(graphCompareTrack,currentGraphTask,{view:"threads",hash:window.location.hash})}
                onResume={id=>openWorkbook(graphCompareTrack,undefined,{view:"threads",hash:window.location.hash},id)} />
            }
            <section className="pi-route-graph-legacy" hidden={researchMapMode === "papers" && graphSurface !== "routes"}>
            {mapReadNotice}
            {mapLoading && mapReadSpaceId !== activeSpace.id ? (
              <section className="v2-map-loading" role="status"><InterfaceIcon name="loading" className="pi-state-mark" /><strong>{locale === "zh" ? "正在读取研究路线…" : "Loading research routes…"}</strong></section>
            ) : researchMap.tracks.length ? (
              <>
                {researchMapMode === "directions" ? <>
                  <DeferredWorkspacePanel locale={locale}><ResearchLeads tracks={researchMap.tracks} locale={locale} query={selectedRouteQuery} onQuery={changeRouteListFilter} onOpen={openThread} routeActions={demo ? undefined : renderRouteListActions} /></DeferredWorkspacePanel>

                  {routeAttention && routeAttentionTrack
                    ? <RoutePortfolioOverview attentionKind={routeAttention.kind} attentionTrack={routeAttentionTrack} locale={locale}
                        onAction={handleRouteAttention} secondaryAction={routeStructureAction} />
                    : routeStructureAction}
                </> : routeBrowseTrack && <section className="pi-route-material-workbench">
                  {view==="threads"&&<RouteComparisonQuestion key={activeSpace.id+":"+routeBrowseTrack.id}
                    source={{spaceId:activeSpace.id,trackId:routeBrowseTrack.id}} locale={locale}
                    selection={graphComparisonSelection} showEditor={currentGraphTask.papers.length>0} />}
                  <GraphTaskNavigation mode={paperNetworkMode} onMode={changeNetworkMode} locale={locale} />
                  <section className="pi-route-evidence-map" aria-label={locale==="zh"?"论文关系":"Paper relations"}>
                    {eligibleNetworkPaperNodes.some(node=>!node.external)&&<div className="pi-route-evidence-picker">
                      <label>{locale==="zh"?"焦点论文":"Focus paper"}<select
                        value={eligibleNetworkPaperNodes.some(node=>!node.external&&node.paper.id===selectedNetworkPaperId)?selectedNetworkPaperId||"":graphDeskOrigin?.paper.id||""}
                        onChange={event=>{const node=eligibleNetworkPaperNodes.find(item=>item.paper.id===event.target.value);if(node)focusRouteGraphPaper(node);}}>
                        {eligibleNetworkPaperNodes.filter(node=>!node.external).map(node=><option key={node.paper.id} value={node.paper.id}><MathText plain>{node.paper.title}</MathText></option>)}
                      </select></label>
                    </div>}
                    {view==="threads"&&<>{paperNetworkMode==="similarity"?<RouteSimilarityExplorer nodes={eligibleNetworkPaperNodes}
                      edges={[...researchMap.paperEdges,...externalResearchNetworkEdges]} focusId={selectedNetworkPaperId||graphDeskOrigin?.paper.id||null}
                      neighborId={libraryViewState.neighbor?.startsWith("route-similar:")?libraryViewState.neighbor.slice(14):""}
                      locale={locale} selection={graphCompareTrack?graphComparisonSelection:undefined} onOpen={id=>void openRoutePaper(id,"threads")}
                      onNeighbor={id=>{const neighbor="route-similar:"+id;setLibraryViewState(current=>({...current,neighbor}));updateWorkspaceHash({libraryNeighbor:neighbor},"push");}}
                      onFocus={id=>{const node=eligibleNetworkPaperNodes.find(item=>item.paper.id===id);if(node)focusRouteGraphPaper(node);}} />
                      : <CitationFlowWorkbench map={researchMap} spaceId={activeSpace.id} trackFilter={paperNetworkTrackId}
                        locale={locale} demo={demo} selectedPaperId={selectedNetworkPaperId} onSelect={changeNetworkFocus}
                        selection={graphCompareTrack?graphComparisonSelection:undefined} onRead={id=>void openRoutePaper(id,"threads")}
                        onAgenda={()=>openThread(routeBrowseTrack,"problem","tasks")} />}</>}
                    {paperNetworkMode==="similarity"&&<div className="pi-route-evidence-actions">
                      <button type="button" onClick={()=>void refreshPaperNetwork("verified")} disabled={paperNetworkLoading||researchMap.paperNetwork.paperCount<2}>
                        {paperNetworkLoading?(locale==="zh"?"核验中…":"Verifying…"):(locale==="zh"?"核验路线关系":"Verify route links")}
                      </button>
                      <button type="button" onClick={()=>void expandResearchNetwork(undefined, true)} disabled={researchNetworkLoading||!effectiveNetworkOriginNodes.length}>
                        {researchNetworkLoading?(locale==="zh"?"检索中…":"Searching…"):(locale==="zh"?"检索更多论文":"Discover more papers")}
                      </button>
                    </div>}
                  </section>
                  {paperNetworkMode === "similarity" && <>
                  <details className="pi-graph-secondary"><summary>{locale==="zh"?"检索与摘要核对":"Discovery and abstract review"}</summary><DeferredWorkspacePanel locale={locale}><GraphResearchDesk key={`${activeSpace.id}:${paperNetworkTrackId}:${graphDeskOrigin?.paper.canonicalId || ""}`} spaceId={activeSpace.id} mode={paperNetworkMode} papers={graphDeskPapers} origins={graphDeskOrigins} originId={graphDeskOrigin?.paper.id || ""} context={currentGraphTask} onContext={value=>{if(graphCompareTrack)graphComparisonSelection.change(value)}} locale={locale} expanding={researchNetworkLoading} discoveryNotice={researchNetworkError || (researchNetworkResponse?.status === "partial" || researchNetworkResponse?.status === "unavailable" || researchNetworkResponse?.status === "rate_limited" ? (locale === "zh" ? "部分来源尚未完成，已有结果仍可查看。具体情况见下方来源与运行状态。" : "Some sources are incomplete; available results remain usable. See source status below.") : "")} onOrigin={id=>{const node=eligibleNetworkPaperNodes.find(n=>n.paper.id===id);if(node)setSingleNetworkOrigin(node);}} onFocus={id=>{changeNetworkFocus(id);setGraphDetailsOpen(true);}} onExpand={()=>void expandResearchNetwork(undefined,true,true)} comparisonEnabled={Boolean(graphCompareTrack)} /></DeferredWorkspacePanel></details>
                  <details className="pi-graph-diagnostics"><summary>{locale === "zh" ? "检索来源与运行状态" : "Sources and processing status"}</summary>
                    <div className="v2-paper-network-filters">{paperNetworkMode === "similarity" && <div className="v2-paper-network-scope" role="group" aria-label={locale === "zh" ? "网络范围" : "Network scope"}><button type="button" className={paperNetworkScope === "all" ? "active" : ""} onClick={() => changeNetworkScope("all")}>{locale === "zh" ? "完整图谱" : "Full graph"}</button><button type="button" className={paperNetworkScope === "one-hop" ? "active" : ""} disabled={!selectedNetworkPaperId} onClick={() => changeNetworkScope("one-hop")}>{locale === "zh" ? "可核验一跳" : "Verified one-hop"}</button>{explicitNetworkOriginNodes.length >= 2 && <button type="button" className={paperNetworkScope === "multi-seed" ? "active" : ""} onClick={() => changeNetworkScope("multi-seed")}>{locale === "zh" ? "联合种子" : "Multi-origin"}</button>}</div>}</div>
                  {paperNetworkMode === "similarity" && <div className={`v2-paper-network-context ${paperNetworkMode} ${paperNetworkScope}`}><strong><MathText inline>{paperNetworkContext.title}</MathText></strong><span><MathText inline>{paperNetworkContext.body}</MathText></span></div>}
                  {paperNetworkMode === "similarity" && <><div className="v2-network-origin-bar"><span>{locale === "zh" ? "起始论文" : "Origin papers"}<b>{effectiveNetworkOriginNodes.length}/3</b></span><div>{effectiveNetworkOriginNodes.map((node, index) => <span className="v2-network-origin-chip" key={node.paper.canonicalId}><button className="v2-network-origin-select" type="button" aria-pressed={selectedNetworkPaperId === node.paper.id} onClick={() => changeNetworkFocus(node.paper.id)}><b>{index + 1}</b><span><MathText inline>{node.paper.title}</MathText></span></button>{explicitNetworkOriginNodes.length > 0 && <button className="v2-network-origin-remove" type="button" onClick={() => removeNetworkOrigin(node.paper.canonicalId)} aria-label={locale === "zh" ? `移除种子：${node.paper.title}` : `Remove origin: ${node.paper.title}`}>×</button>}</span>)}</div><small>{locale === "zh" ? "金环只表示起始论文；深绿外环表示当前聚焦。点击只查看，生成新图是独立操作。" : "Gold rings only mark origins; a dark-green outer ring marks the current focus. Selection only inspects; rebuilding is separate."}</small></div>{explicitNetworkOriginNodes.length >= 2 && <div className="v2-multi-origin-intents" role="group" aria-label={locale === "zh" ? "多种子意图" : "Multi-origin intent"}>{(["shared", "union"] as MultiOriginIntent[]).map((intent) => <button type="button" key={intent} className={multiOriginIntent === intent ? "active" : ""} onClick={() => { setMultiOriginIntent(intent); changeNetworkScope("multi-seed"); }}>{intent === "shared" ? (locale === "zh" ? "共同邻居" : "Shared neighbors") : intent === "bridge" ? (locale === "zh" ? "跨域桥接" : "Bridges") : (locale === "zh" ? "分别探索" : "Explore each origin")}</button>)}</div>}</>}
                  {(paperNetworkLoading || researchMap.paperNetwork.status === "building") && <div className="v2-paper-network-progress" role="status"><span><i /></span><div><strong>{paperNetworkBuildPhase === "pi" ? (locale === "zh" ? "真实关系已可浏览" : "Verified links are ready") : (locale === "zh" ? "正在核验真实引用" : "Verifying real citations")}</strong><p>{paperNetworkBuildPhase === "pi" ? (locale === "zh" ? `Pi 正在逐条补充语义关系；当前已有 ${researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount} 条真实关系。建议阅读顺序由已保存的学习路径独立维护。` : `Pi is adding semantic links; ${researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount} verified links are already visible. Reading order is maintained by the saved learning path.`) : (locale === "zh" ? "真实引用与文献耦合一旦核验完成，就会先出现在图上。" : "Verified citations and coupling links will appear before Pi analysis finishes.")}</p></div></div>}
                  {!paperNetworkLoading && ["partial", "error"].includes(researchMap.paperNetwork.status) && (() => { const notice = paperNetworkSourceNotice(researchMap.paperNetwork, locale); return notice ? <div className="v2-paper-network-note" role="status"><span /><div><strong><MathText inline>{notice.title}</MathText></strong><p><MathText>{notice.body}</MathText></p></div><button type="button" onClick={() => void refreshPaperNetwork("verified")}>{notice.action}</button></div> : null; })()}
                  {paperNetworkMode === "similarity" && researchNetworkLoading && <div className="v2-paper-network-progress v2-external-network-progress" role="status"><span><i /></span><div><strong>{locale === "zh" ? "正在围绕起始论文寻找新邻域" : "Discovering a new neighborhood around the origins"}</strong><p>{locale === "zh" ? "现有图谱仍可浏览；候选返回后会作为浅色节点加入。" : "The current graph remains usable; candidates will arrive as lightweight ghost nodes."}</p></div></div>}
                  {paperNetworkMode === "similarity" && researchNetworkResponse && (() => {
                    const issueSummary = researchNetworkIssueSummary(researchNetworkResponse, locale);
                    const savedDatabaseRelationCount = researchMap.paperNetwork.citationEdgeCount + researchMap.paperNetwork.similarityEdgeCount;
                    const batchCandidateCount = researchNetworkResponse.candidates.length;
                    const directEvidenceCandidateCount = researchNetworkResponse.candidates.filter((candidate) => candidate.relations.some((relation) => relation.kind === "citation" || relation.kind === "reference")).length;
                    const batchHasNoNewCandidates = researchNetworkHasNoNewCandidates(researchNetworkResponse);
                    const discoveryUnavailable = researchNetworkResponse.status === "unavailable";
                    const emptyPartialBatch = researchNetworkResponse.status === "partial" && batchCandidateCount === 0;
                    const discoveryTitle = researchNetworkResponse.status === "rate_limited" ? (locale === "zh" ? "来源短暂限流，已保留本批结果" : "Source temporarily rate-limited; this batch is preserved") : discoveryUnavailable ? (locale === "zh" ? "本次来源暂不可用" : "Sources are unavailable for this discovery") : batchHasNoNewCandidates ? (locale === "zh" ? "本轮没有新的可推荐论文" : "No new papers to recommend in this pass") : emptyPartialBatch ? (locale === "zh" ? "本批部分来源完成" : "Some sources completed for this batch") : researchNetworkResponse.stale ? (locale === "zh" ? "本批使用过期缓存，建议刷新" : "This batch uses stale cache; refresh recommended") : researchNetworkResponse.cached ? (locale === "zh" ? "本批复用仍有效的发现缓存" : "This batch reused a valid discovery cache") : researchNetworkIsPartial ? (locale === "zh" ? "本批部分来源完成" : "Some sources completed for this batch") : (locale === "zh" ? "本批外部发现已完成" : "External discovery completed for this batch");
                    const candidateEvidenceSummary = batchCandidateCount > 0 ? (locale === "zh" ? `${directEvidenceCandidateCount}/${batchCandidateCount} 篇候选有直接引用 / 参考文献证据` : `${directEvidenceCandidateCount}/${batchCandidateCount} candidates have direct citation / reference evidence`) : batchHasNoNewCandidates ? (locale === "zh" ? "已完成当前起点周边检查，现有图谱保持不变" : "The neighborhood was checked; the current map is unchanged") : (locale === "zh" ? "本批暂无可用候选" : "No usable candidates in this batch");
                    const similaritySummary = researchNetworkResponse.similarityEdges.length > 0 ? (locale === "zh" ? `${researchNetworkResponse.similarityEdges.length} 条可计算关系` : `${researchNetworkResponse.similarityEdges.length} computable links`) : (locale === "zh" ? "暂无可计算关系" : "No computable links yet");
                    return <div className={`v2-research-network-source-state ${researchNetworkResponse.stale ? "stale" : batchHasNoNewCandidates ? "empty" : researchNetworkIsPartial ? "partial" : "ready"}`} role="status">
                      <section className="v2-research-network-saved-state">
                        <small>{locale === "zh" ? "已保存研究地图" : "Saved research map"}</small>
                        <strong>{locale === "zh" ? `地图累计 ${savedDatabaseRelationCount} 条数据库关系` : `${savedDatabaseRelationCount} database links saved in the map`}</strong>
                        <span>{locale === "zh" ? `${researchMap.paperNetwork.paperCount} 篇已收录论文` : `${researchMap.paperNetwork.paperCount} papers in the map`}</span>
                      </section>
                      <section className="v2-research-network-current-state">
                        <div><small>{locale === "zh" ? "本次外部发现" : "This external discovery"}</small><strong>{discoveryTitle}</strong><span><MathText inline>{candidateEvidenceSummary}</MathText></span></div>
                        <dl><div><dt>Semantic Scholar</dt><dd>{researchNetworkSourceLabel(researchNetworkResponse.sourceStatus.semanticScholar, locale)}</dd></div>{researchNetworkResponse.sourceStatus.openAlex !== "not_attempted" && <div><dt>OpenAlex</dt><dd>{researchNetworkSourceLabel(researchNetworkResponse.sourceStatus.openAlex, locale)}</dd></div>}<div><dt>{locale === "zh" ? "相似性" : "Similarity"}</dt><dd><MathText>{similaritySummary}</MathText></dd></div></dl>
                      </section>
                      {issueSummary && <p className="v2-research-network-issue"><MathText>{issueSummary}</MathText></p>}
                    </div>;
                  })()}
                  {paperNetworkMode === "similarity" && researchNetworkError && <div className="v2-paper-network-note" role="status"><span /><div><strong>{locale === "zh" ? "外部论文发现暂时不可用" : "External discovery is temporarily unavailable"}</strong><p>{researchNetworkError}</p></div><button type="button" onClick={() => setResearchNetworkError("")}>{locale === "zh" ? "关闭" : "Dismiss"}</button></div>}
                  </details>
                  <details className="pi-graph-secondary" open={graphDetailsOpen} onToggle={event=>setGraphDetailsOpen(event.currentTarget.open)}><summary>{locale==="zh"?"发现候选与论文详情":"Discovery candidates and paper details"}</summary>
                  <div className={`v2-paper-network-stage ${paperNetworkMode === "similarity" ? "discovery-mode" : "analysis-mode"} ${showNetworkPaperDrawer ? "has-drawer" : ""}`}>
                    {paperNetworkMode === "similarity" && <aside className="v2-paper-discovery-list" aria-label={locale === "zh" ? "论文发现列表" : "Paper discovery list"}>
                      <div className="v2-paper-discovery-tabs" role="group" aria-label={locale === "zh" ? "发现类型" : "Discovery type"}>{(["similar", "prior", "derivative"] as PaperDiscoveryTab[]).map((tab) => <button type="button" key={tab} aria-pressed={paperDiscoveryTab === tab} className={paperDiscoveryTab === tab ? "active" : ""} onClick={() => setPaperDiscoveryTab(tab)}><span>{tab === "similar" ? (locale === "zh" ? "相似论文" : "Similar") : tab === "prior" ? (locale === "zh" ? "前置奠基" : "Prior") : (locale === "zh" ? "后续发展" : "Derivative")}</span><b>{networkDiscoveryNodesByTab[tab].length}</b></button>)}</div>
                      <div className="v2-paper-discovery-scroll">{networkDiscoveryNodes.length ? networkDiscoveryNodes.map((node) => { const candidate = node.external; const decision = candidate ? researchNetworkDecisions[candidate.canonicalId] : undefined; const origin = effectiveNetworkOriginIds.includes(node.paper.id); const evidenceCount = candidate ? currentOriginEvidenceCount(candidate, effectiveNetworkOriginCanonicalIds) : 0; return <article key={node.paper.id} className={`${selectedNetworkPaperId === node.paper.id ? "selected" : ""} ${candidate ? "ghost" : "saved"}`}><button type="button" className="v2-paper-discovery-select" onClick={() => changeNetworkFocus(node.paper.id)}><span>{origin ? (locale === "zh" ? "起点" : "Origin") : candidate ? decision === "accepted" ? (locale === "zh" ? "已收录" : "Added") : (locale === "zh" ? "待收录" : "Candidate") : (locale === "zh" ? "地图内" : "In map")}</span><strong><MathText inline>{node.paper.title}</MathText></strong><small>{[node.paper.authors, researchPaperYear(node.paper), node.paper.venue].filter(Boolean).join(" · ")}</small>{candidate && <em>{networkCandidateFitLabel(candidate.score, locale)} · {locale === "zh" ? `${evidenceCount} 个当前起点有独立关系证据` : `${evidenceCount} active origin(s) with independent relation evidence`}</em>}</button>{candidate && decision !== "accepted" && <footer><button type="button" disabled={decision === "saving"} onClick={() => void decideResearchNetworkCandidate(candidate, "accept")}>{decision === "saving" ? "…" : (locale === "zh" ? "收录" : "Add")}</button><button type="button" disabled={decision === "saving"} onClick={() => void decideResearchNetworkCandidate(candidate, "dismiss")}>{locale === "zh" ? "忽略" : "Dismiss"}</button></footer>}</article>; }) : <div className="v2-paper-discovery-empty"><strong>{researchNetworkResponse && researchNetworkHasNoNewCandidates(researchNetworkResponse) ? (locale === "zh" ? "本轮没有新的可推荐论文" : "No new papers to recommend in this pass") : paperDiscoveryTab === "prior" ? (locale === "zh" ? "暂无共同前置工作" : "No common prior works yet") : paperDiscoveryTab === "derivative" ? (locale === "zh" ? "暂无共同后续工作" : "No common derivative works yet") : (locale === "zh" ? "尚未发现外部候选" : "No external candidates yet")}</strong><p>{researchNetworkResponse && researchNetworkHasNoNewCandidates(researchNetworkResponse) ? (locale === "zh" ? "Pi 已检查当前起点周边；现有图谱和历史论文不会因此丢失。" : "Pi checked the current neighborhood; saved map papers remain available.") : (locale === "zh" ? "可以从起始论文继续发现，现有论文不会丢失。" : "Discover from an origin; saved papers remain intact.")}</p></div>}</div>
                    </aside>}
                    {showNetworkPaperDrawer && selectedNetworkNode && <aside className="v2-paper-network-drawer" aria-label={locale === "zh" ? "论文详情" : "Paper details"}>
                      <button className="v2-paper-drawer-close" type="button" onClick={() => changeNetworkFocus(null)} aria-label={t.close}>×</button>
                      <p className="v2-kicker">{selectedNetworkNode.external ? (locale === "zh" ? "外部候选 · 尚未收入地图" : "External candidate · not in map") : researchRoleLabel(selectedNetworkNode.paper.role, locale)} · {researchPaperYear(selectedNetworkNode.paper)}</p>
                      <div className="v2-paper-drawer-state"><span className="focused">{locale === "zh" ? "当前聚焦" : "Current focus"}</span>{effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) && <span className="origin">{locale === "zh" ? "起始论文" : "Origin paper"}</span>}{paperNetworkScope === "one-hop" && <span>{selectedVerifiableOneHopCount} {locale === "zh" ? "条可核验一跳" : "verified one-hop"}</span>}</div>
                      <h2><MathText inline>{selectedNetworkNode.paper.title}</MathText></h2>
                      <small>{[selectedNetworkNode.paper.authors, selectedNetworkNode.paper.venue, `${selectedNetworkNode.paper.citationCount} ${t.citations}`].filter(Boolean).join(" · ")}</small>
                      <div className="v2-paper-drawer-copy"><b>{t.introLabel}</b><p><MathText>{locale === "zh" ? selectedNetworkNode.paper.summaryZh : selectedNetworkNode.paper.summaryEn}</MathText></p><b>{locale === "zh" ? "路线位置" : "Place in the route"}</b><p><MathText>{locale === "zh" ? selectedNetworkNode.paper.rationaleZh : selectedNetworkNode.paper.rationaleEn}</MathText></p></div>
                      {selectedNetworkNode.external && <div className="v2-paper-candidate-decision"><span>{networkCandidateFitLabel(selectedNetworkNode.external.score, locale)} · {locale === "zh" ? `${currentOriginEvidenceCount(selectedNetworkNode.external, effectiveNetworkOriginCanonicalIds)} 个当前起点有独立关系证据` : `${currentOriginEvidenceCount(selectedNetworkNode.external, effectiveNetworkOriginCanonicalIds)} active origin(s) with independent relation evidence`}</span><div><button type="button" disabled={researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "saving" || researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "accepted"} onClick={() => void decideResearchNetworkCandidate(selectedNetworkNode.external!, "accept")}>{researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "accepted" ? (locale === "zh" ? "已收录" : "Added") : (locale === "zh" ? "收录到地图" : "Add to map")}</button><button type="button" disabled={researchNetworkDecisions[selectedNetworkNode.external.canonicalId] === "saving"} onClick={() => void decideResearchNetworkCandidate(selectedNetworkNode.external!, "dismiss")}>{locale === "zh" ? "忽略" : "Dismiss"}</button></div></div>}
                      {selectedModeNetworkRelations.length > 0 && <div className="v2-paper-drawer-relations"><b>{locale === "zh" ? "关键关系" : "Key relationships"}</b>{selectedModeNetworkRelations.map((edge) => { const outgoingCitation = edge.kind === "citation" && edge.sourcePaperId === selectedNetworkNode.paper.id; const otherId = edge.sourcePaperId === selectedNetworkNode.paper.id ? edge.targetPaperId : edge.sourcePaperId; const other = allNetworkPaperNodes.find((node) => node.paper.id === otherId); if (!other) return null; const relationLabel = edge.kind === "citation" ? outgoingCitation ? (locale === "zh" ? "本论文引用了" : "This paper cites") : (locale === "zh" ? "后续论文引用了本论文" : "Later paper cites this work") : networkRelationLabel(edge, locale); return <button type="button" key={edge.id} onClick={() => changeNetworkFocus(other.paper.id)}><span>{relationLabel} · {networkEvidenceLabel(edge, locale)}</span><strong><MathText inline>{other.paper.title}</MathText></strong><small>{locale === "zh" ? edge.relationshipZh : edge.relationshipEn}</small></button>; })}</div>}
                      {paperNetworkMode === "similarity" && <div className="v2-paper-origin-actions"><button type="button" className={paperNetworkScope === "one-hop" ? "active" : ""} onClick={() => changeNetworkScope(paperNetworkScope === "one-hop" ? "all" : "one-hop")}>{paperNetworkScope === "one-hop" ? (locale === "zh" ? "返回完整图谱" : "Back to full graph") : (locale === "zh" ? "查看可核验一跳" : "View verified one-hop")}</button><button type="button" onClick={() => void generateResearchNetworkFrom(selectedNetworkNode)} disabled={researchNetworkLoading || Boolean(selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted")}>{selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted" ? (locale === "zh" ? "收录后可生成新图" : "Add before rebuilding") : (locale === "zh" ? "以此生成新图" : "Build new graph from this")}</button><button type="button" onClick={() => addMultiNetworkOrigin(selectedNetworkNode)} disabled={effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) || explicitNetworkOriginNodes.length >= 3 || Boolean(selectedNetworkNode.external && researchNetworkDecisions[selectedNetworkNode.external.canonicalId] !== "accepted")}>{effectiveNetworkOriginIds.includes(selectedNetworkNode.paper.id) ? (locale === "zh" ? "已是起点" : "Already an origin") : (locale === "zh" ? "加入联合种子" : "Add as origin")}</button></div>}
                      <footer><a href={selectedNetworkNode.paper.url || (selectedNetworkNode.paper.doi ? "https://doi.org/" + selectedNetworkNode.paper.doi : "#")} target="_blank" rel="noreferrer" onClick={() => recordMapPaperOpen(selectedNetworkNode.track.id)}>{t.openOriginal} ↗</a><button type="button" onClick={() => askAboutNetworkPaper(selectedNetworkNode)}>{locale === "zh" ? "让 Pi 解释" : "Ask Pi"}</button></footer>
                    </aside>}
                  </div>
                  </details>
                  </>}
                </section>}
              </>
            ) : mapReadIssue || (!demo && researchMapMode==="directions") ? null : <section className="v2-map-empty"><InterfaceIcon name="route" className="pi-state-mark" />
              <h2>{locale === "zh" ? "还没有研究路线" : "No research routes yet"}</h2>
              <p>{locale === "zh" ? "从一个研究问题开始，也可以按当前研究空间生成路线。" : "Start from a research question or generate routes for this workspace."}</p>
              <button type="button" onClick={() => navigatePrimary("today")}>{locale === "zh" ? "从研究问题开始" : "Start with a question"}</button>
              {!demo && <button type="button" disabled={Boolean(mapAction)} onClick={() => void organizeResearchRoutes("initialize")}>{mapAction === "initialize" ? (locale === "zh" ? "正在生成…" : "Generating…") : (locale === "zh" ? "生成研究路线" : "Generate research routes")}</button>}
            </section>}
            </section>
          </main>
        )}

        {!demo && libraryComparisonTrackId && (view === "library" || view === "paper-detail" && paperReturnView === "library") && <RouteSelectionBar userId={user.userId} onResumeDraft={draft=>openWorkbook(libraryComparisonTrackId,draft,{view:"library",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash})} onResume={id=>openWorkbook(libraryComparisonTrackId,undefined,{view:"library",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash},id)} requireQuestion key={`library:${user.userId}:${activeSpace.id}:${libraryComparisonTrackId}`} spaceId={activeSpace.id} trackId={libraryComparisonTrackId} locale={locale} selection={librarySelection} onMaterials={()=>{if(view!=="library")navigate("library");else{const input=document.querySelector<HTMLInputElement>(".v2-library-toolbar input");input?.scrollIntoView({block:"center"});input?.focus();}}} onCompare={()=>{const location=readWorkspaceLocation(window.location.hash);const origin=view==="paper-detail"?location.returnTo:window.location.hash;openWorkbook(libraryComparisonTrackId,librarySelection.value,{view:"library",hash:origin||workspaceHash({view:"library",space:activeSpace.id,track:libraryComparisonTrackId})});}} />}
        {routeSelectionTrackId && (view === "paper-detail" && paperReturnView === "thread-detail") && <RouteSelectionBar userId={user.userId} showSavedWithoutSelection={false} onResumeDraft={draft=>openWorkbook(routeSelectionTrackId,draft,{view:"thread-detail",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash})} onResume={id=>openWorkbook(routeSelectionTrackId,undefined,{view:"thread-detail",hash:readWorkspaceLocation(window.location.hash).returnTo||window.location.hash},id)} key={`${user.userId}:${activeSpace.id}:${routeSelectionTrackId}:${view}`} spaceId={activeSpace.id} trackId={routeSelectionTrackId} locale={locale} selection={routeSelection} onMaterials={()=>navigate("thread-detail")} onCompare={()=>{const location=readWorkspaceLocation(window.location.hash);const origin=view==="paper-detail"?location.returnTo:window.location.hash;openWorkbook(routeSelectionTrackId,routeSelection.value,{view:"thread-detail",hash:origin||workspaceHash({view:"thread-detail",space:activeSpace.id,id:routeSelectionTrackId,tab:"evidence"})});}} />}
        {(view === "thread-detail" || view === "paper-detail" && paperReturnView === "thread-detail" || view === "workbook" && workbookReturnView === "thread-detail" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "thread-detail") && (
          <main hidden={view !== "thread-detail"} className="v2-page v2-detail-page v2-map-detail v2-route-workspace">
            <button className="v2-back" type="button" onClick={() => navigatePrimary("threads")}>← {locale === "zh" ? "返回路线列表" : "Back to research routes"}</button>
            {selectedThread ? <>
              <header className="v2-route-workspace-head">
                <div className="pi-route-head-meta">
                  <p className="v2-kicker">{activeSpaceTitle}</p>
                  {!demo && renderDiscoverySwitch(selectedThread)}
                </div>
                <h1><MathText inline>{locale==="zh"?selectedThread.titleZh:selectedThread.titleEn}</MathText></h1>
                {(locale==="zh"?selectedThread.summaryZh:selectedThread.summaryEn)&&
                  <p className="pi-route-scope"><MathText inline>{locale==="zh"?selectedThread.summaryZh:selectedThread.summaryEn}</MathText></p>}
              </header>

              <div className="pi-route-surface-bar">
                <nav className="pi-route-sections" aria-label={locale==="zh"?"路线工作台":"Route workspace"}>
                  {(["evidence","problem","judgment","tasks"] as const).map(item=>{
                    const selected=routeSubview ? routeSubview===item || routeSubview==="question" && item==="tasks" : researchRouteTab===item;
                    const label=item==="evidence" ? (locale==="zh"?"材料":"Materials") : item==="problem" ? (locale==="zh"?"阅读指南":"Reading guide")
                      : item==="judgment" ? (locale==="zh"?"研究进展":"Research progress") : (locale==="zh"?"下一步研究":"Next steps");
                    return <button type="button" key={item} aria-current={selected?"page":undefined}
                      onClick={()=>{if(item==="evidence"||item==="problem")setResearchRouteTab(item);else setResearchRouteTab("problem",item)}}>{label}</button>;
                  })}
                </nav>
              <RouteSecondaryLinks active={routeSubview} locale={locale}
                attention={routeManagementAttention(selectedThread, locale)}
                related={researchMap.edges.some(edge => {
                  const other = edge.sourceTrackId === selectedThread.id ? edge.targetTrackId :
                    edge.targetTrackId === selectedThread.id ? edge.sourceTrackId : null;
                  return other && other !== selectedThread.id && researchMap.tracks.some(track => track.id === other);
                })}
                onOpen={page => setResearchRouteTab(researchRouteTab, page)} />
              </div>
              {routeSubview ? renderRouteSubview(selectedThread, routeSubview) : <>
              {researchRouteTab==="problem"&&<DeferredWorkspacePanel locale={locale}><RouteAssessment key={selectedThread.id}
                track={selectedThread} locale={locale} figureSpaceId={demo ? undefined : activeSpace.id} history={routeReadingPaperIds}
                question={researchProblemState?.problem?.status==="active"?researchProblemState.problem.question:undefined}
                overview={routeComparison.overview} continuation={routeComparison.continuation} failed={routeComparison.failed}
                synthesis={researchSynthesis}
                onPaper={(id,question)=>void openRoutePaper(id,"thread-detail",{trackId:selectedThread.id,question})}
                onMaterials={()=>setResearchRouteTab("evidence")} onReadBasics={()=>openRouteLearningPath(selectedThread)}
                onEditQuestion={()=>setResearchRouteTab("problem","question")}
                onCompare={context=>openWorkbook(selectedThread.id,context)}
                onResume={(id,check)=>openWorkbook(selectedThread.id,undefined,undefined,id,{workbookPanel:check?"task":"evidence"})} onRetry={routeComparison.retry}>
                {(activeResearchTask||routeSelection.value.papers.length>0||routeComparison.draft)?renderRouteTask(selectedThread,true):null}
              </RouteAssessment></DeferredWorkspacePanel>}

              {researchRouteTab === "evidence" && <section className="v2-route-workspace-panel v2-route-evidence-panel pi-route-material-workbench" aria-labelledby="route-materials-title">
                <header>
                  <h2 id="route-materials-title">{locale === "zh" ? "路线材料" : "Route materials"}</h2>
                  <button type="button" className="pi-materials-supplement-toggle" aria-expanded={Boolean(materialLocation.materialSearch)}
                    aria-controls="route-materials-supplement" onClick={()=>{
                    const value=materialLocation.materialSearch?undefined:true;
                    setMaterialLocation(current=>({...current,materialSearch:value}));
                    updateWorkspaceHash({materialSearch:value},"replace");
                    writeSessionDraft(routeMaterialsKey(selectedThread.id),"",window.location.hash);
                  }}>
                    <InterfaceIcon name="add" />{locale === "zh" ? "补充论文" : "Add papers"}
                  </button>
                </header>
                <div id="route-materials-supplement" className="pi-materials-supplement-body"
                  key={activeSpace.id+":"+selectedThread.id} hidden={!materialLocation.materialSearch}>
                    {!demo && <p>{selectedThread.monitoringStatus === "paused"
                      ? (locale === "zh" ? "这条路线的每日扫描已关闭，仍可手动查找一次。" : "This route is outside the daily scan. A manual search runs once.")
                      : (locale === "zh" ? "从论文库选入论文、去 arXiv 搜索，或让 Pi 现在按路线查找一次。" : "Add papers from the library, search arXiv, or ask Pi to search this route once now.")}</p>}
                    {!demo && <button type="button" className="pi-material-library-link"
                      disabled={Boolean(mapAction)} onClick={() => void expandResearchTrack(selectedThread)}>
                      <InterfaceIcon name="search" />{mapAction === selectedThread.id ? (locale === "zh" ? "正在查找…" : "Searching…") : (locale === "zh" ? "按路线查找一次" : "Search this route once")}
                    </button>}
                    <button type="button" className="pi-material-library-link" onClick={()=>collectFromLibrary(selectedThread.id)}>
                      <InterfaceIcon name="library" />{locale === "zh" ? "从论文库补充" : "Add from the library"}
                    </button>
                    <form className="pi-route-paper-search" action="https://arxiv.org/search/" method="get" target="_blank" rel="noopener noreferrer">
                      <label>{locale==="zh"?"论文标题或英文关键词":"Title or English keywords"}
                        <input name="query" type="search" required maxLength={250} defaultValue={selectedThread.titleEn||selectedThread.titleZh}/>
                      </label>
                      <input name="searchtype" type="hidden" value="all"/>
                      <button type="submit">{locale==="zh"?"在 arXiv 搜索":"Search arXiv"}</button>
                    </form>
                    {!demo && !selectedThread.intelligence?.nextSearchQuery && selectedThread.papers.length > 0 &&
                      <button type="button" className="pi-route-text-action" disabled={Boolean(mapAction) || selectedThread.monitoringStatus === "paused"}
                        onClick={() => void refreshDirectionIntelligence(selectedThread)}>{locale === "zh" ? "更新定向检索建议" : "Refresh search suggestions"}</button>}
                    {selectedThread.intelligence?.nextSearchQuery&&<details className="v2-gap-query">
                      <summary>{locale==="zh"?"按证据缺口检索":"Search for missing evidence"}</summary>
                      <p><MathText>{locale==="zh"?selectedThread.intelligence.evidenceGapZh:selectedThread.intelligence.evidenceGapEn}</MathText></p>
                      <code>{selectedThread.intelligence.nextSearchQuery}</code>
                      {selectedThread.gapDiscovery&&<ResearchGapDiscoveryStatus track={selectedThread} locale={locale}/>}
                      <button type="button" onClick={()=>void scanResearchRouteGap(selectedThread)} disabled={Boolean(mapAction)}>
                        {mapAction==="gap:"+selectedThread.id?(locale==="zh"?"正在检索…":"Searching…"):(locale==="zh"?"检索并送入评估":"Search and queue for review")}
                      </button>
                    </details>}
                </div>
                {/* Keep the add controls above the task. Its lazy fallback and
                    the loaded question can have very different heights. */}
                {renderRouteTask(selectedThread)}
                {view==="thread-detail"&&routeSelection.value.papers.length>0&&<RouteComparisonQuestion
                  key={activeSpace.id+":"+selectedThread.id} locale={locale} selection={routeSelection}/>}
                {routeSelection.value.papers.length>0&&<details className="pi-route-picked">
                  <summary>{locale==="zh"?"查看已选论文":"Review selected papers"} · {routeSelection.value.papers.length}/3</summary>
                  <ul>{routeSelection.value.papers.map(paper=><li key={paper.canonicalId}>
                    <span><MathText inline>{paper.title}</MathText></span>
                    <button type="button" aria-label={(locale==="zh"?"移除 ":"Remove ")+paper.title} onClick={()=>routeSelection.toggle(paper)}>{locale==="zh"?"移除":"Remove"}</button>
                  </li>)}</ul>
                </details>}
                <RouteMaterials key={activeSpace.id+":"+selectedThread.id} spaceId={activeSpace.id} track={selectedThread}
                  locale={locale} selection={routeSelection} location={materialLocation} active={view==="thread-detail"}
                  onLocation={(patch,history)=>{
                    setMaterialLocation(current=>({...current,...patch}));
                    updateWorkspaceHash(patch,history);
                    writeSessionDraft(routeMaterialsKey(selectedThread.id),"",window.location.hash);
                  }}
                  onRead={id=>void openRoutePaper(id)}
                  onLibrary={()=>collectFromLibrary(selectedThread.id)} onSaved={()=>setMapReadRevision(value=>value+1)}
                  onRelations={id=>exploreRoutePaper(selectedThread,id)} relationPaperIds={routeMaterialRelationIds}
                  onDeactivate={paper=>void curateResearchTrackPaperNode(selectedThread,paper,"deactivated")} curationBusy={Boolean(mapAction)} demo={demo}/>
                {(selectedThread.deactivatedPapers || []).length > 0 && <details className="v2-route-deactivated-nodes"><summary><span><small>{locale === "zh" ? "保留在审计历史中" : "RETAINED IN AUDIT HISTORY"}</small><strong>{locale === "zh" ? "已停用路线节点" : "Deactivated route nodes"}</strong></span><b>{selectedThread.deactivatedPapers?.length || 0}</b></summary><div>{(selectedThread.deactivatedPapers || []).map((paper) => <article key={paper.id}><header><span>{locale === "zh" ? "不参与路线供稿" : "Excluded from active route supply"}</span><small>{paper.curationUpdatedAt ? formatNotificationTime(paper.curationUpdatedAt, locale) : ""}</small></header><h3><MathText inline>{paper.title}</MathText></h3><p>{locale === "zh" ? paper.curationReasonZh : paper.curationReasonEn}</p><footer><span>{routePaperCurationSourceLabel(paper, locale)} · {(paper.curationEvidence || []).length} {locale === "zh" ? "条审计证据" : "audit signals"}</span><button type="button" disabled={Boolean(mapAction)} onClick={() => void curateResearchTrackPaperNode(selectedThread, paper, "active")}>{mapAction === `curate:${paper.id}` ? "…" : (locale === "zh" ? "恢复节点" : "Restore node")}</button></footer></article>)}</div></details>}
              </section>}


              {!demo && researchRouteTab==="problem" && <Suspense fallback={null}><ReadingBranch model={routeModel} key={activeSpace.id+":"+selectedThread.id}
                spaceId={activeSpace.id} userId={user.userId} trackId={selectedThread.id} locale={locale}
                name={locale==="zh"?selectedThread.titleZh:selectedThread.titleEn}
                papers={historyPapers.filter(p=>["read","mastered","cited"].includes(p.readingStatus)&&p.canonicalId&&
                  selectedThread.papers.some(entry=>entry.curationStatus!=="deactivated"&&entry.canonicalId.toLowerCase()===p.canonicalId!.toLowerCase()))}
                onCreated={id=>{setMapReadRevision(v=>v+1);void openResearchQuestion(id)}}/></Suspense>}
              </>}

            </> : mapReadIssue ? mapReadNotice : <section className="v2-map-loading"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在载入研究路线" : "Loading the research route"}</strong></div></section>}
          </main>
        )}

        {(view === "learn" || view === "paper-detail" && paperReturnView === "learn" || view === "workbook" && workbookReturnView === "learn" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "learn") && (
          <main hidden={view !== "learn" || Boolean(comparisonPractice)} className="v2-page v2-learn-page">
            <header className="v2-page-head"><div><h1>{t.learnTitle}</h1><p className="pi-page-purpose">{locale === "zh" ? "确定学习目标，按阶段阅读与练习，完成后再推进下一步。" : "Set your goal, work through reading and exercises, then move to the next stage."}</p></div></header>
            {routeLearningOrigin&&<a className="v2-back" href={routeLearningOrigin}>{locale==="zh"?"返回路线工作台":"Back to route workspace"}</a>}
            {activeLearningState.path?.targetTrackId && <div className="pi-study-path-links">{!routeLearningOrigin&&<a href={workspaceHash({view:"thread-detail",id:activeLearningState.path.targetTrackId,tab:"problem",space:activeSpace.id})}>{locale==="zh"?"返回所属研究路线":"Back to research route"}</a>}<button type="button" onClick={() => openWorkbook(activeLearningState.path!.targetTrackId!)}>{locale === "zh" ? "比较论文与学习练习" : "Paper comparison & exercise"}</button></div>}
            {activeLearningStep && <LearningSessionEntry step={activeLearningStep} locale={locale} openingId={openingLearningResourceId} onOpen={resource => void openLearningResource(resource)} />}
            <LearningGoalPlanner onRead={id => void openRoutePaper(id, "learn")} key={`${activeSpace.id}:${activeLearningState.path?.id || "new"}:${learningTargetTrackId || "custom"}:${learningTarget}:${JSON.stringify(learningTask || null)}`} spaceId={activeSpace.id} tracks={learningTargetTrackId && !researchMap.tracks.some(t => t.id === learningTargetTrackId) ? [...researchMap.tracks, {id:learningTargetTrackId,titleZh:learningTarget,titleEn:learningTarget}] : researchMap.tracks} target={learningTarget} trackId={learningTargetTrackId} path={activeLearningState.path} taskContext={learningTask?.spaceId === activeSpace.id ? learningTask : undefined} locale={locale} open={learningPlannerOpen || !activeLearningState.path || activeLearningPathDirectionMismatch} onOpen={setLearningPlannerOpen} onCommit={id => generateLearningPath(undefined, undefined, id)} busy={Boolean(learningAction) || activeLearningLoading} />
            {activeLearningLoading ? <section className="v2-learning-loading" role="status"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{locale === "zh" ? "正在载入学习路径" : "Loading the learning path"}</strong><i><b /></i></div></section> : activeLearningError && !activeLearningState.path ? <div className="v2-learning-empty error" role="alert"><InterfaceIcon name="warning" className="pi-state-mark" /><h2>{locale === "zh" ? "学习路径载入失败" : "Learning path failed to load"}</h2><p>{activeLearningError}</p><button type="button" onClick={() => setLearningReloadNonce((current) => current + 1)}>{locale === "zh" ? "重新载入" : "Retry"} →</button></div> : activeLearningState.path ? (
              <section className="v2-learning-path">
                {activeLearningState.path.model === "evidence-structure-v1" && <p role="status">{learningPathResultMessage(activeLearningState.path, locale)} <button type="button" disabled={Boolean(learningAction)} onClick={() => setLearningPlannerOpen(true)}>{locale === "zh" ? "重试规划" : "Retry planning"}</button></p>}
                {activeLearningPathDirectionMismatch && <div className="v2-reading-order-warning direction" role="status"><span>↔</span><p><MathText>{!learningTargetTrackId && learningScopeDirty ? (locale === "zh" ? `下面的旧路径限定于“${activeLearningState.path.target}”；你已切换为从全空间论文中规划。重新规划前，旧进度不会被冒充为全空间结果。` : `The saved path below is scoped to “${activeLearningState.path.target}”; you have switched to planning from the full workspace. Existing progress will not be presented as a workspace-wide result before replanning.`) : (locale === "zh" ? `下面是此前保存的“${activeLearningState.path.target}”路径；你现在准备规划“${activeLearningTargetTrack?.titleZh || learningTarget}”。点击重新规划前，旧进度不会被冒充为当前范围。` : `The path below was saved for “${activeLearningState.path.target}”; you are now preparing “${activeLearningTargetTrack?.titleEn || learningTarget}”. Existing progress will not be presented as the selected scope before replanning.`)}</MathText></p><button type="button" disabled={Boolean(learningAction)} onClick={() => setLearningPlannerOpen(true)}>{learningTargetTrackId ? (locale === "zh" ? "按当前方向重新规划" : "Replan this direction") : (locale === "zh" ? "按全空间重新规划" : "Replan across the workspace")}</button></div>}
                {activeLearningError && <div className="v2-reading-order-warning" role="status"><span>!</span><p>{locale === "zh" ? "上次更新没有完成；下面仍是当前空间中已保存的版本。" : "The last update did not finish; the saved version for this space remains below."} {activeLearningError}</p><button type="button" onClick={() => setLearningReloadNonce((current) => current + 1)}>{locale === "zh" ? "重新载入" : "Reload"}</button></div>}

                <LearningPathHeader path={activeLearningState.path} locale={locale} busy={Boolean(learningAction)} onAdjust={() => { setLearningPlannerOpen(true); document.getElementById("learning-goal-planner")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} onRefresh={() => void generateLearningPath(activeLearningState.path!.target, activeLearningState.path!.targetTrackId)} />
                <div className="pi-study-layout">
                <LearningStageNavigation steps={activeLearningState.path.steps} selectedId={activeLearningStep?.id} currentId={currentLearningStep?.id} locale={locale} label={learningEvidenceLabel} onSelect={(stepId) => { setLearningBrowseSelection({ scope: learningBrowseScope, stepId }); navigate("learn", workbookTrackId, { step: stepId, path: activeLearningState.path?.id }, true); }} />
                <div className="pi-study-session">
                {readableLearningStep && <aside className="pi-study-available"><strong>{locale === "zh" ? "当前阶段的材料还在准备，可以先浏览已有阅读" : "This stage is waiting for materials; another reading is available"}</strong><button type="button" onClick={() => { setLearningBrowseSelection({ scope: learningBrowseScope, stepId: readableLearningStep.id }); navigate("learn", workbookTrackId, { step: readableLearningStep.id, path: activeLearningState.path?.id }, true); }}><MathText inline>{locale === "zh" ? readableLearningStep.titleZh : readableLearningStep.titleEn}</MathText> →</button></aside>}
                {activeLearningStep && currentLearningStep && activeLearningStep.id !== currentLearningStep.id && <p className="pi-learning-browse-note">{locale === "zh" ? "查看本阶段材料，不改变学习进度。" : "Browsing these materials does not change your progress."}<button type="button" onClick={() => { setLearningBrowseSelection(null); navigate("learn", workbookTrackId, { step: undefined, path: undefined }, true); }}>{locale === "zh" ? "返回当前进度" : "Back to current progress"}</button></p>}
                {activeLearningStep && <LearningStageWorkspace step={activeLearningStep} locale={locale} openingId={openingLearningResourceId} onOpen={resource => void openLearningResource(resource)} signals={learningResourceSignals} canComplete={canChangeLearningStep(activeLearningStep, currentLearningStep)} busy={Boolean(learningAction)} onComplete={() => void updateLearningStep(activeLearningStep)} duration={learningTime(activeLearningStep.estimatedMinutes, locale)} />}
                </div></div>
              </section>
            ) : <section className="v2-learning-empty"><InterfaceIcon name="reading" className="pi-state-mark" /><h2>{locale === "zh" ? "还没有学习路径" : "No learning path yet"}</h2><p>{locale === "zh" ? "输入研究方向，生成分阶段阅读计划。缺少可靠论文的阶段会保留为空。" : "Enter a direction to build a staged reading plan. Stages without reliable papers remain empty."}</p></section>}
          </main>
        )}

        {(view === "library" || view === "paper-detail" && paperReturnView === "library" || view === "workbook" && workbookReturnView === "library" || view === "paper-detail" && paperReturnView === "workbook" && workbookReturnView === "library") && (
          <PrimaryLibrary
            userId={user.userId}
            visible={view === "library"}
            comparisonSelection={demo?undefined:librarySelection}
            comparisonTrackId={libraryComparisonTrackId}
            collection={libraryCollection?{pending:collectionSave.key===activeSpace.id+":"+libraryCollection?collectionSave.paper:"",
              error:collectionSave.key===activeSpace.id+":"+libraryCollection?collectionSave.error:"",
              onSave:(paper,status,category)=>void saveLibraryCollection(paper,status,category),
              onBack:()=>{const origin=readWorkspaceLocation(window.location.hash).returnTo;if(origin)navigate("thread-detail");else{
                window.location.hash=workspaceHash({view:"thread-detail",id:libraryCollection,tab:"evidence",space:activeSpace.id});
              }}
            }:undefined}
            comparisonControls={demo?undefined:<LibraryComparisonControls spaceId={activeSpace.id} trackId={libraryComparisonTrackId} locale={locale} selection={librarySelection} onTrack={trackId=>{setLibraryComparisonScope({spaceId:activeSpace.id,trackId});updateWorkspaceHash({track:trackId||undefined},"push");}} onResearch={()=>navigatePrimary("threads")} />}
            demo={demo}
            locale={locale}
            spaceId={activeSpace.id}
            spaceName={activeSpaceTitle}
            monitorReadNotice={monitorLoadFailed||demo?monitorReadNotice:null}
            labels={t}
            filter={libraryFilter}
            allFilterActive={libraryFilter === "all" && libraryStageFilter === "all"}
            sort={librarySort}
            tag={libraryTag as "all" | "saved" | "notes"}
            search={librarySearch}
            counts={libraryCounts}
            papers={visibleLibraryPapers}
            total={libraryTotal}
            page={libraryPage}
            readingSaving={readingWrites.size > 0}
            remainingDemoCount={Math.max(0, libraryPapers.length - visibleLibraryPapers.length)}
            onFilter={(filter) => {
              setLibraryFilter(filter);
              setLibraryStageFilter("all");
              if (filter === "inbox") setInboxFilter("all");
              setLibraryPageNumber(1);
              updateWorkspaceHash({
                libraryFilter: filter === "all" ? undefined : filter,
                libraryStage: undefined,
                libraryInbox: undefined,
                libraryPage: undefined,
              }, "push");
            }}
            onSearch={(query, history) => {
              setLibrarySearch(query);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryQuery: query || undefined, libraryPage: undefined }, history);
            }}
            onSort={(sort) => {
              setLibrarySort(sort);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ librarySort: sort === "priority" ? undefined : sort, libraryPage: undefined }, "push");
            }}
            onTag={(tag) => {
              setLibraryTag(tag);
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryTag: tag === "all" ? undefined : tag, libraryPage: undefined }, "push");
            }}
            onClearAll={() => {
              setLibrarySearch("");
              setLibraryFilter("all");
              setLibraryStageFilter("all");
              setInboxFilter("all");
              setLibraryTag("all");
              setLibraryPageNumber(1);
              updateWorkspaceHash({ libraryQuery: undefined, libraryFilter: undefined, libraryStage: undefined, libraryInbox: undefined, libraryTag: undefined, libraryPage: undefined }, "push");
            }}
            onOpen={openMonitorPaper}
            onLibraryAdded={libraryPage.confirmEntry}
            canAdd={canAddPaper}
            adding={libraryAddSpace===activeSpace.id}
            onAdding={open=>setLibraryAddSpace(open?activeSpace.id:"")}
            onExploreGraph={(paper,intent) => {
              const mode=paperNetworkNavigation.libraryMode(intent);
              setLibraryGraphPaperId(paper.id);
              setLibraryViewState(current=>({...current,focusId:paper.id,secondId:undefined,neighbor:undefined,display:undefined}));
              paperNetworkNavigation.setCompareTrack(libraryComparisonTrackId||'');
              setGraphSurface("library");
              setPaperNetworkMode(mode);
              setGraphReturnView("library");
              setResearchMapMode("papers");
              navigate("threads", workbookTrackId, { graph: paper.id, graphMode: mode, graphSecond:undefined, graphSurface: undefined, graphFrom: "library", graphCompareTrack:libraryComparisonTrackId||undefined, libraryFocus: paper.id, libraryNeighbor:undefined,libraryDisplay:undefined,returnTo: window.location.hash });
            }}
            onReadingStatus={(paper, status) => void updateReadingProgress(paper, status)}
            onRelevant={(paper) => requestPaperDecision(paper, "relevant")}
            onLater={(paper) => saveFeedback(paper, "later")}
            onNotRelevant={(paper) => requestPaperDecision(paper, "not_relevant")}
            onReturnInbox={returnPaperToInbox}
            onCancelSnooze={paper=>saveFeedback(paper,"later",undefined,"",false)}
            onShare={demo ? undefined : sharePaperSnapshot}
            onLoadMore={() => setLibraryVisibleCount((count) => count + 60)}
          />
        )}
        {view === "memory" && (
          <main className="v2-page pi-memory-workspace">
            <section className="v2-page-head"><h1>{locale === "zh" ? "研究记忆" : "Research memory"}</h1><div className="pi-memory-tools"><button type="button" {...dialogButton} onClick={openResearchImport}>{locale === "zh" ? "补充资料" : "Add context"}</button><button type="button" {...dialogButton} onClick={openSourceSettings} disabled={!monitor?.preferences}>{locale === "zh" ? "关注来源" : "Sources"}</button></div></section>
            <nav className="pi-memory-nav" aria-label={locale==="zh"?"研究记忆分类":"Research memory sections"}>
              {([
                ["comparisons","比较记录","Saved comparisons"],["reading","阅读笔记","Reading notes"],
                ["preferences","研究偏向","Research interests"],
              ] as const).map(([section,zhLabel,enLabel])=><button type="button" key={section}
                aria-current={memorySection===section?"page":undefined}
                onClick={()=>selectMemorySection(section)}>{locale==="zh"?zhLabel:enLabel}</button>)}
            </nav>

            {memorySection !== "preferences" && memoryRouteError && <p role="alert">{locale === "zh" ? "路线关联暂未载入，笔记仍可阅读。" : "Route links are unavailable; your notes remain accessible."}<button onClick={() => setMemoryRouteRetry(n => n + 1)}>{locale === "zh" ? "重试" : "Retry"}</button></p>}
            {memorySection === "comparisons" && <MemoryResume key={activeSpace.id} spaceId={activeSpace.id} locale={locale} routes={researchMap.tracks.map(track => ({ id:track.id,title:locale === "zh" ? track.titleZh : track.titleEn }))} location={memoryView} onLocationChange={changeMemoryLocation} />}
            {memorySection === "reading" && <DeferredWorkspacePanel locale={locale}><ResearchMemoryNotebook key={activeSpace.id} routes={researchMap.tracks.map(track => ({title:locale === "zh" ? track.titleZh : track.titleEn,paperIds:track.papers.map(paper => paper.id)}))} location={memoryView} onLocationChange={changeMemoryLocation} spaceId={activeSpace.id} locale={locale} onOpenPaper={id => void openRoutePaper(id, "memory")} onLibrary={() => navigate("library")} onQuestion={(title, followup) => { setQuestion(locale === "zh" ? `基于论文“${title}”的阅读笔记，我想继续研究：${followup}。请区分已有依据和待验证假设。` : `From my reading note on “${title}”, explore: ${followup}. Separate evidence from hypotheses.`); setAskOpen(true); }} /></DeferredWorkspacePanel>}
            {memorySection === "reading" && <details className="pi-memory-calendar"><summary>{locale === "zh" ? "按日期回看阅读" : "Browse reading dates"}</summary><DeferredWorkspacePanel locale={locale}><ReadingCalendar key={`memory-calendar:${activeSpace.id}`} spaceId={activeSpace.id} locale={locale} onPaper={id => void openRoutePaper(id, "memory")} /></DeferredWorkspacePanel></details>}
            {memorySection === "reading" && confirmedProfile && <details className="pi-memory-profile">
              <summary>{locale === "zh" ? "已确认的资料画像" : "Confirmed research profile"}</summary>
              <p>{locale === "zh" ? "Pi 根据你确认的研究资料整理，下列条目可查看依据。" : "Pi’s interpretation of the materials you confirmed, with supporting sources."}</p>
              {([{title: locale === "zh" ? "知识与方法" : "Knowledge and methods", items: confirmedProfile.knowledge}, {title: locale === "zh" ? "继续研究的问题" : "Questions to pursue", items: confirmedProfile.openQuestions}]).map(group => <section className="pi-memory-profile-group" key={group.title}><h3><MathText inline>{group.title}</MathText></h3>{group.items.length ? group.items.map((item, index) => <article key={index}><h4>{locale === "zh" ? item.labelZh : item.labelEn}</h4><p>{locale === "zh" ? item.evidenceZh : item.evidenceEn}</p></article>) : <p>{locale === "zh" ? "后续确认的资料会在这里形成积累。" : "Insights from future confirmed materials will appear here."}</p>}</section>)}
                {confirmedProfile.researchOpportunities.length > 0 && <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "可探索的方向" : "Directions to explore"}</h3><p>{locale === "zh" ? "Pi 提出的研究建议，需要进一步验证。" : "Suggestions from Pi for further investigation."}</p>{confirmedProfile.researchOpportunities.map((item, index) => <article key={index}><h4><MathText inline>{locale === "zh" ? item.titleZh : item.titleEn}</MathText></h4><p><MathText>{locale === "zh" ? item.rationaleZh : item.rationaleEn}</MathText></p><ul>{(locale === "zh" ? item.startingPointsZh : item.startingPointsEn).map(point => <li key={point}>{point}</li>)}</ul>{item.evidenceFiles.length > 0 && <small>{locale === "zh" ? "资料来源：" : "Sources: "}{item.evidenceFiles.join(" · ")}</small>}</article>)}</section>}
              <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "关注的研究主题" : "Research interests"}</h3>{[...confirmedProfile.subdirections, ...confirmedProfile.interests].map((item, index) => <article key={index}><h4>{locale === "zh" ? item.labelZh : item.labelEn}</h4><p>{locale === "zh" ? item.evidenceZh : item.evidenceEn}</p></article>)}</section>
                <section className="pi-memory-profile-group"><h3>{locale === "zh" ? "画像资料来源" : "Profile sources"}</h3>{confirmedProfile.sourceAssessments.map((source, index) => <article key={index}><h4>{source.fileName}</h4><small>{source.used ? (locale === "zh" ? "用于当前画像" : "Used in this profile") : (locale === "zh" ? "未用于当前画像" : "Not used in this profile")}</small><p><MathText>{locale === "zh" ? source.reasonZh : source.reasonEn}</MathText></p></article>)}</section>
            </details>}
            {memorySection === "preferences" && <div className="pi-memory-preferences">
<ResearchPreferencesPanel key={activeSpace.id} spaceId={activeSpace.id} locale={locale} demo={demo} onToggle={updateMemorySignal} onRecords={() => selectMemorySection('reading')} onPaper={id => void openRoutePaper(id, "memory")} />
              <p className="pi-memory-scope">{locale === "zh" ? "这些记录仅用于当前研究空间。" : "These records belong to this research space."}<button type="button" {...dialogButton} onClick={() => setSpaceDialog(true)}>{t.switchSpace} →</button></p>
            </div>}
            <footer className="v2-lab-attribution"><span>{locale === "zh" ? "研究团队" : "Research team"}</span><img
              src="/pi-lab-logo.png" width={78} height={25} alt="P&amp;I Lab" loading="lazy" decoding="async"
              srcSet="/_next/image?url=%2Fpi-lab-logo.png&amp;w=96&amp;q=75 1x, /_next/image?url=%2Fpi-lab-logo.png&amp;w=256&amp;q=75 2x"
            /></footer>
          </main>
        )}

        {comparisonPractice?.workbookId&&comparisonPractice.track&&<div hidden={view!=="learn"}><WorkbookPractice active={view==="learn"} key={`${activeSpace.id}:${comparisonPractice.workbookId}`} userId={user.userId} spaceId={activeSpace.id} trackId={comparisonPractice.track} workbookId={comparisonPractice.workbookId} practiceId={comparisonPractice.practiceId} locale={locale} onSaved={()=>setWorkbookRefreshKey(n=>n+1)} onSelect={practiceId=>{setComparisonPractice(current=>current?{...current,practiceId}:current);if(readWorkspaceLocation(window.location.hash).view==="learn")updateWorkspaceHash({practiceId},"replace");}} onOpenPaper={(source,focus)=>void openWorkbookPaper(source,focus,"learn")} onBack={returnFromPractice}/></div>}
        {workbookTrackId && <div hidden={view !== "workbook"}><DeferredWorkspacePanel locale={locale}><ResearchWorkbook active={view === "workbook"} refreshKey={workbookRefreshKey} onStartPractice={practiceId=>{const current=readWorkspaceLocation(window.location.hash);if(current.workbookId)navigate("learn",undefined,{workbookId:current.workbookId,track:workbookTrackId||undefined,practiceId,from:"workbook",returnTo:window.location.hash});}} initialWorkbookId={workbookVersionId} onWorkbookChange={id=>{rememberVersion(workbookTrackId,id);const current=readWorkspaceLocation(window.location.hash);if(current.view==="workbook"&&current.id===workbookTrackId)updateWorkspaceHash({workbookId:id},"replace");}} userId={user.userId} key={`${activeSpace.id}:${workbookTrackId}:${JSON.stringify(workbookTask || null)}`} taskContext={workbookTask?.spaceId === activeSpace.id ? workbookTask : undefined} spaceId={activeSpace.id} trackId={workbookTrackId} locale={locale} initialDimension={workbookViewState.dimension} onDimensionChange={dimension=>{setWorkbookViewState(current=>({...current,dimension}));updateWorkspaceHash({workbookDimension:dimension||undefined},'replace');}} initialPanel={workbookViewState.panel} initialFocus={workbookViewState.focus} onViewChange={(panel,focus,history)=>{const back=updateWorkspaceHash({workbookPanel:panel,workbookFocus:focus||undefined},history);if(!back)setWorkbookViewState(current=>({...current,panel,focus}));return back;}} onOpenPaper={(source, focus) => void openWorkbookPaper(source, focus)} onBack={() => void returnFromWorkbook()} /></DeferredWorkspacePanel></div>}

        {view === "paper-detail" && !selectedMonitorPaper && (
          <main className="v2-page v2-paper-detail">
            <p role="status">{locale === "zh" ? "正在打开论文…" : "Opening paper…"}</p>
          </main>
        )}
        {view === "paper-detail" && selectedMonitorPaper && (
          <main className="v2-page v2-paper-detail pi-paper-workspace">
            <button className="v2-back" type="button" onClick={() => navigate(paperReturnView)}>← {paperReturnView === "thread-detail" ? (locale === "zh" ? "返回原路线" : "Return to original route") : paperReturnView === "workbook" ? (locale === "zh" ? "返回原比较项与学习任务" : "Return to comparison and learning task") : paperReturnView === "memory" ? t.memory : paperReturnView === "threads" ? t.threads : paperReturnView === "learn" ? (comparisonPractice?(locale === "zh" ? "返回原核查任务" : "Return to original check"):t.learn) : paperReturnView === "library" ? t.library : t.paperBack}</button>
            {(paperReturnView === "workbook"||paperReturnView==="learn"&&Boolean(comparisonPractice)) && <p className="pi-workbook-error"><strong>{locale === "zh" ? "当前核查：" : "Current check: "}</strong><MathText>{workbookPaperFocus}</MathText></p>}
            {['thread-detail','today'].includes(paperReturnView)&&workbookPaperFocus&&<aside className="pi-paper-study-context"><details><summary><strong>{locale==='zh'?'当前研究问题':'Current research question'}</strong><span>{workbookPaperFocus}</span></summary><p><MathText inline>{workbookPaperFocus}</MathText></p></details><button type="button" disabled={readingComparisonBusy} onClick={()=>void compareFromReading()}>{readingComparisonBusy?(locale==='zh'?'正在核对材料…':'Checking sources…'):(locale==='zh'?'选择论文开始比较':'Choose papers to compare')} →</button></aside>}
            <section className="v2-paper-head"><div className="v2-paper-top"><span className={`v2-tier-badge ${selectedMonitorPaper.qualityStage === "recommended" ? selectedMonitorPaper.recommendationTier || "browse" : selectedMonitorPaper.qualityStage === "reviewing" ? "reserve" : "browse"}`}>{selectedMonitorPaper.publicationWarning ? (locale === "zh" ? "暂停推荐" : "Recommendation paused") : demo ? (locale === "zh" ? "演示文献" : "Sample paper") : selectedMonitorPaper.analysisSource === "manual_editorial" ? (locale === "zh" ? "人工选编" : "Editorial selection") : selectedMonitorPaper.qualityStage === "recommended" ? recommendationTierLabel(selectedMonitorPaper.recommendationTier || "browse", locale) : selectedMonitorPaper.qualityStage === "reviewing" ? recommendationAuditPhaseLabel(selectedMonitorPaper, locale) : archiveQualityStagePresentation(selectedMonitorPaper.analysisSource==="library"?"library":selectedMonitorPaper.qualityStage, locale).label}</span>{isRecommendationQualityStage(selectedMonitorPaper.qualityStage) && <span>{readDepthLabel(selectedMonitorPaper.readDepth || "focused", locale)} · {selectedMonitorPaper.readMinutes || 15} min</span>}</div><h1><MathText inline>{selectedMonitorPaper.title}</MathText></h1><p>{selectedMonitorPaper.authors}</p>
              <small>
                {selectedMonitorPaper.venue && <span>{selectedMonitorPaper.venue}</span>}{" "}
                <span className="pi-paper-date">{preprintDateOnly && (locale === "zh" ? "预印本 · " : "Preprint · ")}{formatPaperDate(selectedMonitorPaper.publishedAt,locale)}</span>
              </small>
              {selectedMonitorPaper.publicationWarning && <p role="status" className="pi-publication-warning"><strong>{selectedMonitorPaper.publicationWarning[locale]}</strong></p>}
            </section>
            {paperReturnView === "learn" && activeLearningState.path && (() => {
              const steps = activeLearningState.path.steps;
              const belongs = (step: LearningPathStep) => [...step.resources, ...(step.supplementaryResources || [])].some(resource => learningResourcePaperId(resource) === selectedMonitorPaper.id);
              const step = (activeLearningStep && belongs(activeLearningStep) ? activeLearningStep : steps.find(belongs));
              if (!step) return null;
              const focus = step.guidanceStatus === "grounded" && step.resources.some(resource => learningResourcePaperId(resource) === selectedMonitorPaper.id) ? (locale === "zh" ? step.readFocusZh : step.readFocusEn) : "";
              return <aside className="pi-paper-study-context"><span>{activeLearningState.path.target} / <MathText inline>{locale === "zh" ? step.titleZh : step.titleEn}</MathText></span>{focus && <p><strong>{locale === "zh" ? "本次阅读重点：" : "Reading focus: "}</strong><MathText inline>{focus}</MathText></p>}<button type="button" onClick={() => navigate("learn")}>{locale === "zh" ? "返回学习阶段" : "Return to stage"} →</button></aside>;
            })()}
            <div className="pi-paper-toolbar"><PaperPanelNavigation locale={locale} value={paperPanel} onChange={changePaperPanel}/><div className="v2-paper-primary-actions">{paperSourceUrl ? <a className="v2-original-link" href={paperSourceUrl} target="_blank" rel="noreferrer" onClick={() => recordPaperEngagement(selectedMonitorPaper, "original_click", { context: "paper_detail" })}>{repositoryDoi ? (locale === "zh" ? "预印本 · DOI" : "Preprint · DOI") : selectedMonitorPaper.journalDoi ? (journalLabel ? (locale === "zh" ? "期刊原文 · DOI" : "Journal · DOI") : (locale === "zh" ? "正式版 · DOI" : "Published · DOI")) : t.openOriginal}</a> : <span className="pi-no-source">{locale==="zh" ? "暂无原文链接" : "Source link unavailable"}</span>}{selectedMonitorPaper.preprintUrl && selectedMonitorPaper.preprintUrl !== paperSourceUrl && <a className="pi-preprint-link" href={selectedMonitorPaper.preprintUrl} target="_blank" rel="noreferrer" aria-label={preprintLabel === "arXiv" ? (locale === "zh" ? "arXiv 预印本" : "arXiv preprint") : preprintLabel}>{preprintLabel}</a>}<button type="button" className="pi-paper-bookmark" aria-label={t.save} aria-pressed={Boolean(saved[activeSpace.id + ":" + selectedMonitorPaper.id] ?? selectedMonitorPaper.saved)} title={(saved[activeSpace.id + ":" + selectedMonitorPaper.id] ?? selectedMonitorPaper.saved) ? (locale === "zh" ? "取消收藏" : "Remove bookmark") : t.save} disabled={feedbackBusy} onClick={() => saveFeedback(selectedMonitorPaper, "save")}><InterfaceIcon name="bookmark" /></button><details className="v2-paper-more-actions" key={selectedMonitorPaper.id} {...paperActions.details}><summary aria-label={locale === "zh" ? "更多操作" : "More actions"} title={locale === "zh" ? "更多操作" : "More actions"}><InterfaceIcon name="more" /></summary><div className="pi-action-list">{selectedMonitorPaper.feedback && <button disabled={feedbackBusy} type="button" onClick={() => { paperActions.close(true); returnPaperToInbox(selectedMonitorPaper); }}>{locale === "zh" ? "撤回相关性判断" : "Withdraw relevance feedback"}</button>}<button type="button" onClick={() => { paperActions.close(true); requestPaperDecision(selectedMonitorPaper, "relevant"); }}>{locale === "zh" ? "标记与我相关" : "Mark relevant to me"}</button><button type="button" onClick={() => { paperActions.close(true); saveFeedback(selectedMonitorPaper, "later", undefined, "", !selectedSnoozed); }}>◷ {selectedSnoozed ? (locale==="zh"?"取消推迟":"Cancel snooze") : t.readLater}</button><button type="button" onClick={() => { paperActions.close(true); requestPaperDecision(selectedMonitorPaper, "not_relevant"); }}>× {t.notRelevant}</button>{!demo&&<button type="button" onClick={() => { paperActions.close(true); sharePaperSnapshot(selectedMonitorPaper); }}>{t.sharePaper}</button>}</div></details></div></div>
            <div className="v2-paper-detail-grid">
              <div className="pi-paper-panel" hidden={paperPanel!=="reading"}>
                {overviewParagraph && <section className="pi-paper-overview" aria-labelledby="pi-paper-overview-title">
                  <h2 id="pi-paper-overview-title">{locale==="zh"?"论文速览":"Paper at a glance"}</h2>
                  <p><MathText inline>{overviewParagraph}</MathText></p>
                </section>}
                {showFigureFirst && readerFigure}
                {paperPanel === "reading" && <div className="pi-paper-reading-guide">
                  {(paperReadingFocus?.trim() || paperLimits?.trim()) && <section className="pi-reading-brief" aria-labelledby="pi-reading-brief-title">
                    <h2 id="pi-reading-brief-title">{locale === "zh" ? "阅读要点" : "Reading pointers"}</h2>
                    <dl>
                      {paperReadingFocus?.trim() && <div><dt>{locale === "zh" ? "先看" : "Start with"}</dt><dd><MathText inline>{paperReadingFocus}</MathText></dd></div>}
                      {paperLimits?.trim() && <div><dt>{locale === "zh" ? "适用边界" : "Limits"}</dt><dd><MathText inline>{paperLimits}</MathText></dd></div>}
                    </dl>
                  </section>}
                  <DeferredWorkspacePanel locale={locale} loadingLabel={locale==="zh"?"正在载入摘要与来源…":"Loading abstract and sources…"}
                    key={`${activeSpace.id}:${selectedMonitorPaper.id}`}
                    savedContent={selectedMonitorPaper.savedAbstract ? <section className="pi-paper-abstract" data-saved-preview="true">
                      <h2>{locale==="zh"?"已保存的摘要":"Saved abstract"}</h2>
                      <p><MathText>{selectedMonitorPaper.savedAbstract}</MathText></p>
                    </section> : undefined}>
                    <PaperReadingPanel panel="reading" demo={demo} paperUrl={selectedMonitorPaper.url} doi={selectedMonitorPaper.doi} savedAbstract={selectedMonitorPaper.savedAbstract} figureTarget={importedPaper?"pi-import-figures":undefined} showReview={false} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} stage={selectedMonitorPaper.qualityStage} reason={selectedMonitorPaper.screeningReason} onReviewStage={updateOpenedPaperReviewStage} onReviewUpdated={demo ? undefined : refreshOpenedPaperReview} />
                  </DeferredWorkspacePanel>
                </div>}
                {!showFigureFirst && readerFigure}

              </div>

              <div className="pi-paper-panel" hidden={paperPanel!=="notes"}><section className="pi-paper-reading-tools"><header><h2>{locale === "zh" ? "我的笔记" : "My notes"}</h2></header><aside className="v2-detail-aside v2-real-detail-aside"><p className="v2-kicker">{locale === "zh" ? "阅读工作台" : "READING WORKBENCH"}</p><label className="v2-reading-field"><span>{locale === "zh" ? "阅读状态" : "Reading status"}</span><select disabled={readingSaving} value={selectedMonitorPaper.readingStatus || "unread"} onChange={(event) => void updateReadingProgress(selectedMonitorPaper, event.target.value as MonitorPaper["readingStatus"], paperNoteDraft)}><option value="unread">{readingStatusLabel("unread", locale)}</option><option value="queued">{readingStatusLabel("queued", locale)}</option><option value="reading">{readingStatusLabel("reading", locale)}</option><option value="read">{readingStatusLabel("read", locale)}</option><option value="mastered">{readingStatusLabel("mastered", locale)}</option><option value="cited">{readingStatusLabel("cited", locale)}</option></select></label><DraftRecovery key={noteDraftKey} storageKey={noteDraftKey} current={paperNoteDraft} base={selectedMonitorPaper.readingNote || ""} locale={locale} onRestore={editPaperNote} /><label className="v2-reading-field"><span>{locale === "zh" ? "我的阅读笔记" : "My reading note"}</span><textarea disabled={readingSaving} value={paperNoteDraft} maxLength={3000} onChange={(event) => editPaperNote(event.target.value)} placeholder={locale === "zh" ? "记录可复用的方法、疑问或与自己项目的连接…" : "Capture reusable methods, questions, or links to your work…"} /></label><small className="v2-memory-hint">{demo ? (locale === "zh" ? "修改后，原示例整理会失效；演示不生成新的整理。" : "Editing invalidates preset insights; the demo does not generate new ones.") : (locale === "zh" ? "保存笔记后即可在研究记忆中找到；选择让 Pi 整理，会进一步提取方法与疑问。" : "Saved notes appear in research memory. Ask Pi to organize them when you want methods and questions extracted.")}</small><p className="pi-save-state" role="status"><MathText>{noteSaveError || (readingSaving ? (locale === "zh" ? "正在保存…" : "Saving…") : paperNoteDraft !== (selectedMonitorPaper.readingNote || "") ? (locale === "zh" ? "有未保存修改" : "Unsaved changes") : (locale === "zh" ? "与已保存内容一致" : "Matches saved content"))}</MathText>{noteDraftUnavailable && (locale === "zh" ? " · 本标签页无法暂存，请保存后再离开。" : " · Draft storage unavailable. Save before leaving.")}</p>{!paperNoteDraft && selectedMonitorPaper.readingNote && <button type="button" disabled={readingSaving} onClick={() => editPaperNote(selectedMonitorPaper.readingNote)}>{locale === "zh" ? "撤销清空" : "Undo clearing"}</button>}{showNoteRecovery&&workspaceSession?.mode==='browser'&&<p role="status">{locale==="zh"?"笔记已保存在云端，目前仅此浏览器可访问。":"Note saved in the cloud. Access is currently limited to this browser."} <button type="button" onClick={()=>{setShowNoteRecovery(false);setSpaceSection("identity");setSpaceDialog(true)}}>{locale==="zh"?"连接账号以便找回":"Connect for recovery"}</button></p>}<div className="pi-note-actions"><button type="button" disabled={readingSaving || paperNoteDraft === (selectedMonitorPaper.readingNote || "")} onClick={() => void updateReadingProgress(selectedMonitorPaper, selectedMonitorPaper.readingStatus || "queued", paperNoteDraft)}>{readingSaving && !readingMemoryAnalyzing ? (locale === "zh" ? "正在保存…" : "Saving…") : (locale === "zh" ? "保存笔记" : "Save note")}</button><button className="v2-save-note" type="button" title={demo ? (locale === "zh" ? "演示仅提供预设整理" : "Only preset insights are available in the demo") : undefined} disabled={demo || readingSaving || readingMemoryAnalyzing || !paperNoteDraft.trim()} onClick={() => void updateReadingProgress(selectedMonitorPaper, selectedMonitorPaper.readingStatus || "queued", paperNoteDraft, true)}>{readingMemoryAnalyzing ? (locale === "zh" ? "正在整理…" : "Synthesizing…") : (locale === "zh" ? "保存并让 Pi 整理" : "Save and organize with Pi")}</button></div><button type="button" onClick={() => askAboutMonitorPaper(selectedMonitorPaper)}>{t.askAboutPaper} →</button></aside></section>
                {savedReadingId === `${activeSpace.id}:${selectedMonitorPaper.id}` && !noteSaveError && !readingSaving && paperNoteDraft === (selectedMonitorPaper.readingNote || "") && <section className="pi-after-reading" aria-label={locale === "zh" ? "读后下一步" : "After reading"}><h2>{locale === "zh" ? "记录已保存，接下来" : "Saved. Next step"}</h2><p>{locale === "zh" ? "笔记与反馈供后续发现参考，当前推荐没有重新计算。" : "Notes and feedback can inform future discovery. Current recommendations have not been recalculated."}</p><div>{nextReadingId && <button type="button" onClick={() => void openRoutePaper(nextReadingId, "today")}>{locale === "zh" ? "继续下一篇推荐" : "Next recommended paper"} →</button>}<button type="button" onClick={openLibraryForExploration}>{locale === "zh" ? "选择材料进行比较" : "Choose papers to compare"}</button><button type="button" onClick={() => void openRecommendationMemory()}>{locale === "zh" ? "检查研究偏向" : "Review research interests"}</button></div></section>}
                {selectedMonitorPaper.qualityStage === "recommended" && paperReturnView !== "learn" && <DeferredWorkspacePanel locale={locale}><ResearchStart key={activeSpace.id+selectedMonitorPaper.id} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale} onRead={() => {changePaperPanel("reading");requestAnimationFrame(()=>document.querySelector(".pi-paper-overview")?.scrollIntoView({behavior:"smooth"}));}} onStart={startRecommendedResearch} /></DeferredWorkspacePanel>}

              </div>
              {paperPanel==="record" && <div className="pi-paper-panel pi-paper-evidence">
                {/* A saved excerpt can arrive during a click. Keep the disclosure above the changing content. */}
                <details className="pi-paper-evidence-details">
                  <summary>{locale==="zh"?"来源与书目信息":"Discovery and bibliographic details"}</summary>
                  <dl>
                    <div><dt>{locale==="zh"?"评审状态":"Review state"}</dt><dd>
                      {selectedMonitorPaper.publicationWarning ? (locale==="zh"?"暂停推荐":"Recommendation paused")
                        : demo ? (locale==="zh"?"演示文献，未运行自动评审":"Sample paper · No automated review")
                        : selectedMonitorPaper.analysisSource==="manual_editorial" ? (locale==="zh"?"人工选编":"Editorial selection")
                        : selectedMonitorPaper.qualityStage==="recommended" ? (locale==="zh"?"已入选推荐":"Selected for recommendation")
                        : selectedMonitorPaper.qualityStage==="reviewing" ? (locale==="zh"?"评审进行中":"Review in progress")
                          : archiveQualityStagePresentation(selectedMonitorPaper.analysisSource==="library"?"library":selectedMonitorPaper.qualityStage,locale).label}
                      {selectedMonitorPaper.verificationCoverageScore>0&&<RecommendationVerificationBadge paper={selectedMonitorPaper} locale={locale}/>}
                    </dd></div>
                    {paperDiscoveryLabels.length>0&&<div><dt>{locale==="zh"?"发现渠道":"Discovery channel"}</dt><dd>{paperDiscoveryLabels.join(locale==="zh"?"、":", ")}</dd></div>}
                    {paperSearchHorizon&&<div><dt>{locale==="zh"?"检索时间范围":"Discovery horizon"}</dt><dd>{paperSearchHorizon}</dd></div>}
                    {selectedMonitorPaper.venue&&<div><dt>{preprintDateOnly ? (locale==="zh"?"预印本平台":"Repository") : (locale==="zh"?"期刊与会议":"Venue")}</dt><dd>{selectedMonitorPaper.venue}</dd></div>}
                    {selectedMonitorPaper.publishedAt&&<div><dt>{preprintDateOnly ? (locale==="zh"?"预印本提交":"Preprint submitted") : selectedMonitorPaper.journalPublishedOnline ? (locale==="zh"?(journalLabel?"期刊上线":"线上发表"):"Published online") : (locale==="zh"?"发表日期":"Published")}</dt><dd>{formatPaperDate(selectedMonitorPaper.publishedAt,locale)}</dd></div>}
                    {preprintDateOnly&&!repositoryDoi&&selectedMonitorPaper.journalDoi&&<div><dt>{locale==="zh"?"正式版日期":"Publication date"}</dt><dd>{locale==="zh"?"暂未核实":"Unconfirmed"}</dd></div>}
                    {!preprintDateOnly&&selectedMonitorPaper.preprintUrl&&selectedMonitorPaper.preprintUrl!==paperSourceUrl&&selectedMonitorPaper.preprintPublishedAt&&<div><dt>{locale==="zh"?"预印本提交":"Preprint submitted"}</dt><dd>{formatPaperDate(selectedMonitorPaper.preprintPublishedAt,locale)}</dd></div>}
                    {selectedMonitorPaper.doi&&<div><dt>DOI</dt><dd><a href={"https://doi.org/"+selectedMonitorPaper.doi} target="_blank" rel="noreferrer">{selectedMonitorPaper.doi} ↗</a></dd></div>}
                    {selectedMonitorPaper.citationCount>0&&<div><dt>{t.citations}</dt><dd>{selectedMonitorPaper.citationCount}</dd></div>}
                    {selectedMonitorPaper.qualityStage==="recommended"&&selectedMonitorPaper.qualityScore>0&&
                      <div><dt>{t.qualityScore}</dt><dd>{displayQualityScore(selectedMonitorPaper.qualityScore)}</dd></div>}
                  </dl>
                  {selectedMonitorPaper.screeningReason&&!selectedMonitorPaper.screeningReason.startsWith("Independent evidence gate withheld")&&selectedMonitorPaper.qualityStage!=="recommended"&&<p><MathText>{selectedMonitorPaper.screeningReason}</MathText></p>}
                </details>
                {(paperWhyRead || paperProblemImpact || paperDecision || paperQuestions.length>0 || paperRouteImpact?.impact) && <section className="pi-paper-evidence-section">
                  <h2>{selectedMonitorPaper.qualityStage==="recommended" ? (locale==="zh"?"推荐依据":"Why it was selected") : (locale==="zh"?"相关依据":"Relevance")}</h2>
                  {paperWhyRead&&<p><MathText inline>{paperWhyRead}</MathText></p>}
                  {(paperProblemImpact||paperDecision)&&<dl>
                    {paperProblemImpact&&<div><dt>{locale==="zh"?"与研究问题的关系":"Research question"}</dt><dd><MathText inline>{paperProblemImpact}</MathText></dd></div>}
                    {paperDecision&&<div><dt>{locale==="zh"?"读后核对":"Check after reading"}</dt><dd><MathText inline>{paperDecision}</MathText></dd></div>}
                  </dl>}
                  {paperRouteImpact?.impact&&<RouteImpactNote paper={selectedMonitorPaper} locale={locale}/>}
                  {paperQuestions.length>0&&<details><summary>{locale==="zh"?"后续可查的问题":"Questions to pursue"}</summary>
                    <ul>{paperQuestions.map(question=><li key={question}><MathText inline>{question}</MathText></li>)}</ul>
                  </details>}
                  {demo&&selectedMonitorPaper.demoReadingContext&&<RecommendationMemoryLink locale={locale} example={selectedMonitorPaper.demoReadingContext} onPaper={id=>void openRoutePaper(id,"memory")} onMemory={()=>void openRecommendationMemory()}/>}
                </section>}
                <DeferredWorkspacePanel locale={locale} loadingLabel={locale==="zh"?"正在读取原文依据…":"Loading source evidence…"}>
                  <PaperReadingPanel panel="source" key={`${activeSpace.id}:${selectedMonitorPaper.id}`} spaceId={activeSpace.id} paperId={selectedMonitorPaper.id} locale={locale}
                    originalUrl={paperSourceUrl} figureLink={paperFigureSource?.linkedFigures?.[0]||paperFigureSource?.figure||undefined}/>
                </DeferredWorkspacePanel>
              </div>}
            </div>
          </main>
        )}
      </div>

      {snapshotDraft?.spaceId === activeSpace.id && <ShareSnapshotDialog draft={snapshotDraft} locale={locale}
        onClose={()=>setSnapshotDraft(null)}
        onCreated={()=>{
          if(snapshotDraft.kind==="paper"&&selectedMonitorPaper?.id===snapshotDraft.papers[0]?.id)
            recordPaperEngagement(selectedMonitorPaper,"share",{context:"paper_detail"});
        }}/>}
      {spaceDialog && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="space" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.spaceDialogTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setSpaceDialog(false)} />
          <div className="v2-space-modal">
            <div className="v2-modal-head"><div><h2>{t.spaceDialogTitle}</h2><p>{t.spaceDialogIntro}</p></div><button type="button" aria-label={t.close} onClick={() => setSpaceDialog(false)}>×</button></div>
            <nav className="pi-dialog-nav" aria-label={locale === "zh" ? "空间管理" : "Manage spaces"}>{[["existing", "切换空间", "Switch space"], ["new", "新建空间", "New space"], ["deleted", "已删除", "Deleted"], ["identity", "访问与恢复", "Access & recovery"]].map(([id, zh, en]) => <button type="button" key={id} aria-pressed={spaceSection === id} onClick={() => setSpaceSection(id)}>{locale === "zh" ? zh : en}{id==='deleted'&&deletedSpaces.length>0?` (${deletedSpaces.length})`:''}</button>)}</nav>
            {spaceSection==='identity'&&<WorkspaceAccess session={workspaceSession} locale={locale} demo={demo} returnHash={recoveryHash}/>}
            <div className="v2-space-list" hidden={spaceSection !== "existing"}>
              <SpaceManagementList spaces={spaces} activeId={activeSpace.id} locale={locale} available={spaceDeletionEnabled} onSelect={switchSpace} onChanged={changeSpaceList}/>
            </div>
            <div className="v2-space-list" hidden={spaceSection!=='deleted'}><SpaceManagementList spaces={deletedSpaces} locale={locale} removed available={spaceDeletionEnabled} onChanged={changeSpaceList}/></div>
            <form className="v2-new-space-form" hidden={spaceSection !== "new"} onSubmit={submitSpace}>
              <p className="v2-kicker">{t.createSpaceTitle}</p>
              {spaceCreateError && <p role="alert" className="pi-space-create-error">{spaceCreateError}</p>}
              {!demo&&<div className="pi-quantum-template">
                <p>{locale==="zh"?"量子实验论文与阅读线索，可加入你的空间。":"Add curated quantum experiments and reading notes to your workspace."}</p>
                <button type="button" disabled={creatingSpace} onClick={()=>void submitSpace(null,true)}>{locale==="zh"?"添加「量子物理实验」空间":"Add Quantum Physics Experiments"}</button>
              </div>}
              <div><label><span>{t.spaceName}</span><input required value={newSpace.name} onChange={(event) => setNewSpace((current) => ({ ...current, name: event.target.value }))} placeholder={locale === "zh" ? "例如：量子信息" : "e.g. Quantum Information"} /></label><label><span>{t.memberName}</span><input value={newSpace.memberName} onChange={(event) => setNewSpace((current) => ({ ...current, memberName: event.target.value }))} placeholder={user.displayName} /></label></div>
              <label><span>{t.spaceScope}</span><textarea value={newSpace.description} onChange={(event) => setNewSpace((current) => ({ ...current, description: event.target.value }))} placeholder={locale === "zh" ? "可以先写一个大领域，也可以写具体问题" : "Start with a broad topic or a specific question."} /></label>
              <div className="v2-form-actions"><button type="button" onClick={() => setSpaceDialog(false)}>{t.cancel}</button><button type="submit" title={demo ? "请返回正式工作区创建空间" : undefined} disabled={demo || creatingSpace || !newSpace.name.trim()}>{creatingSpace ? t.creating : t.create} →</button></div>
            </form>
          </div>
        </div>
      )}

      {sourceSettingsOpen && monitor?.preferences && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="sources" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.sourceSettingsTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setSourceSettingsOpen(false)} />
          <div className="v2-source-settings">
            <div className="v2-modal-head"><div><p className="v2-kicker">{t.prioritySources}</p><h2>{locale === "zh" ? "关注来源" : "Followed sources"}</h2><p>{activeSpaceTitle} · {monitor.preferences.userModified ? (locale === "zh" ? "使用你保存的关注名单" : "Using your saved selection") : (locale === "zh" ? "已按研究方向自动启用" : "Applied automatically for your research direction")}</p></div><button type="button" aria-label={t.close} onClick={() => setSourceSettingsOpen(false)}>×</button></div>
            <form onSubmit={(event) => { event.preventDefault(); void saveSourceSettings(false); }}>
              <nav className="pi-dialog-nav" aria-label={locale === "zh" ? "来源设置" : "Source settings"}>{[["suggested", "建议来源", "Suggestions"], ["manual", "来源与作者", "Sources & authors"], ["range", "探索范围", "Exploration"]].map(([id, zh, en]) => <button type="button" key={id} aria-pressed={sourceSection === id} onClick={() => setSourceSection(id)}>{locale === "zh" ? zh : en}</button>)}</nav>
              <div hidden={sourceSection !== "suggested"}>
              <ResearchSourceSuggestions key={activeSpace.id} spaceId={activeSpace.id} locale={locale} demo={demo} followed={monitor.preferences.priorityVenues} selected={venueDraft.split(/\r?\n/).map(s => s.trim()).filter(Boolean)} onChange={titles => {sourceEdit.current++;setVenueDraft(titles.join("\n"))}} onOpenPaper={id => { setSourceSettingsOpen(false); void openRoutePaper(id, view === "paper-detail" ? paperReturnView : view); }} /></div>
              <fieldset hidden={sourceSection !== "range"} className="v2-exploration-mode"><legend>{locale === "zh" ? "每日探索强度" : "Daily exploration range"}</legend><div>{(["focused", "balanced", "open"] as const).map((mode) => <button type="button" key={mode} aria-pressed={explorationDraft === mode} className={explorationDraft === mode ? "active" : ""} onClick={() => {sourceEdit.current++;setExplorationDraft(mode)}}><strong>{mode === "focused" ? (locale === "zh" ? "聚焦" : "Focused") : mode === "balanced" ? (locale === "zh" ? "平衡" : "Balanced") : (locale === "zh" ? "开放" : "Open")}</strong><small>{mode === "focused" ? (locale === "zh" ? "紧贴核心方向" : "Core directions only") : mode === "balanced" ? (locale === "zh" ? "核心＋相邻线索" : "Core + adjacent leads") : (locale === "zh" ? "主动跨方向探索" : "Broader cross-field search")}</small></button>)}</div></fieldset>
              <section hidden={sourceSection !== "manual"} className="pi-source-manual"><label><span>{locale === "zh" ? "已选择的来源（可补充或直接编辑）" : "Selected sources (add or edit directly)"}</span><textarea value={venueDraft} onChange={(event) => {sourceEdit.current++;setVenueDraft(event.target.value)}} rows={10} /></label>
              <label><span>{locale === "zh" ? "持续追踪的作者（每行一位）" : "Tracked authors (one per line)"}</span><textarea value={authorDraft} onChange={(event) => {sourceEdit.current++;setAuthorDraft(event.target.value)}} rows={5} placeholder={locale === "zh" ? "例如：Terence Tao" : "e.g. Terence Tao"} /></label>
              {Boolean(monitor.suggestedAuthors?.length) && <div className="v2-author-suggestions"><span>{locale === "zh" ? "根据已接受论文建议" : "Suggested from accepted papers"}</span><div>{monitor.suggestedAuthors?.slice(0, 10).map((author) => <button type="button" key={author} onClick={() => {sourceEdit.current++;setAuthorDraft((current) => Array.from(new Set([...current.split(/\r?\n/).filter(Boolean), author])).join("\n"))}}>＋ {author}</button>)}</div></div>}
              </section>
              {!demo && (scanIsActive||todayScanRestriction) && <p role="status">{savedSourceScanRestriction(monitor,locale)||todayScanRestriction}</p>}
              <div className="v2-source-settings-actions"><button type="button" onClick={() => void saveSourceSettings(true)} disabled={savingPreferences}>{t.resetSources}</button><button type="button" title={demo ? (locale === "zh" ? "演示不执行扫描" : "Scanning is unavailable in the demo") : undefined} disabled={demo || savingPreferences || !venueDraft.trim() || scanIsActive || monitoring || manualCooldownBlocked || analysisBudgetBlocked || modelConnectionState==="checking"} onClick={() => void saveSourceSettings(false, true)}>{locale === "zh" ? "保存并扫描" : "Save and scan"}</button><button type="submit" disabled={savingPreferences || !venueDraft.trim()}>{savingPreferences ? t.savingSources : (locale === "zh" ? "保存关注来源" : "Save sources")} →</button></div>
            </form>
          </div>
        </div>
      )}

      {modelSettingsOpen && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="model" tabIndex={-1} role="dialog" aria-modal="true" aria-label={locale === "zh" ? "AI 模型设置" : "AI model settings"}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={closeModelSettings} />
          <ModelSettingsPanel title={locale === "zh" ? "模型设置" : "Model settings"} locale={locale} demo={demo}
            model={modelDisplayName(connectedModel || "deepseek-flash")} status={modelConnectionCopy.modal} connected={modelConnectionState === "connected"}
            modelName={draftModelName} verifier={draftVerifier} baseUrl={draftBaseUrl} onModel={setDraftModelName} onVerifier={setDraftVerifier} onBaseUrl={setDraftBaseUrl}
            provider={modelKeyProvider} onProvider={provider=>{clearModelDraft();setModelKeyProvider(provider);setModelApiKey("");setModelSettingsError("")}} onConnect={workspaceSession?.mode==="account"?undefined:()=>{closeModelSettings();setSpaceSection("identity");setSpaceDialog(true)}}
            credentialSource={modelCredentialSource} busy={checkingModel} apiKey={modelApiKey} error={modelSettingsError}
            recovered={credentialFailureRecovered} recoveryDetail={locale === "zh" ? `${monitor?.scanJob?.discoveredCount || 0} 篇候选和 ${monitor?.scanJob?.reviewedCount || 0}/${monitor?.scanJob?.candidateCount || 0} 篇筛选进度均已保留。` : `${monitor?.scanJob?.discoveredCount || 0} candidates and ${monitor?.scanJob?.reviewedCount || 0}/${monitor?.scanJob?.candidateCount || 0} screening progress retained.`}
            onClose={closeModelSettings} onCheck={() => void refreshModelStatus()} onKey={value => { setModelApiKey(value); setModelSettingsError(""); }}
            onSave={() => void saveModelCredential()} onRemove={() => void removeBrowserModelCredential()} onResume={resumeAfterModelConnection} />
        </div>
      )}

      {feedbackPrompt && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="feedback" tabIndex={-1} role="dialog" aria-modal="true" aria-label={locale === "zh" ? "反馈原因" : "Feedback reason"}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setFeedbackPrompt(null)} />
          <div className="v2-feedback-reason">
            <div className="v2-modal-head"><div><p className="v2-kicker">{locale === "zh" ? "偏好反馈" : "PREFERENCE FEEDBACK"}</p><h2>{feedbackPrompt.kind === "relevant" ? (locale === "zh" ? "为什么适合？" : "Why is this useful?") : (locale === "zh" ? "为什么不适合？" : "Why is this not useful?")}</h2><p><MathText>{feedbackPrompt.paper.title}</MathText></p></div><button type="button" aria-label={t.close} onClick={() => setFeedbackPrompt(null)}>×</button></div>
            <label><span>{locale === "zh" ? "可选：补充一句具体原因" : "Optional: add a specific note"}</span><textarea disabled={feedbackBusy} value={feedbackNote} maxLength={500} onChange={(event) => setFeedbackNote(event.target.value)} placeholder={locale === "zh" ? "例如：这个证明策略正好可用于我正在处理的边界情形。" : "For example: this proof strategy fits the boundary case I am working on."} /></label>
            <div className="v2-feedback-options">{(feedbackPrompt.kind === "relevant" ? [
              ["topic_fit", "主题正好相关", "Strong topic fit"], ["method_fit", "方法值得借鉴", "Useful method"], ["solves_question", "回应了我的问题", "Addresses my question"], ["foundational", "是重要基础工作", "Important foundation"], ["surprising", "带来新方向或反直觉结果", "Surprising new direction"],
            ] : [
              ["topic_drift", "偏离我的研究范围", "Outside my scope"], ["too_shallow", "内容太浅或增量太小", "Too shallow or incremental"], ["weak_evidence", "证据或方法不够可靠", "Weak evidence or method"], ["duplicate_known", "内容很好，但我已掌握", "Valuable, but already mastered"], ["wrong_type", "不是我需要的论文类型", "Wrong kind of paper"],
            ]).map(([code, zh, en]) => <button type="button" key={code} disabled={feedbackBusy} onClick={() => chooseFeedbackReason(code)}><span>{feedbackPrompt.kind === "relevant" ? "＋" : "—"}</span><strong>{locale === "zh" ? zh : en}</strong><b>→</b></button>)}</div>

            <small>{feedbackPrompt.kind === "relevant" && (feedbackPrompt.paper.discoveryOrigin || feedbackPrompt.paper.discoveryTrack)
              ? (locale === "zh"
                ? "确认后，已通过质量核验的论文会按最终证据归属加入对应路线，并触发路线重新判断。"
                : "After confirmation, a quality-verified paper is assigned to its evidence-supported route and triggers reassessment.")
              : (locale === "zh" ? "选择后会写入当前研究空间；明确反馈不会与其他研究方向混用。" : "Your choice is stored only in this research space.")}</small>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="v2-modal pi-dialog-workspace" data-pi-dialog="import" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.importResearch}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => { if (!analyzingImport && !savingImport) setImportOpen(false); }} />
          <div className="v2-import-modal">
            <div className="v2-modal-head"><div><p className="v2-kicker">{activeSpaceTitle} · {t.privateSpace}</p><h2>{importDraft ? t.importDraftTitle : t.importResearch}</h2><p>{importDraft ? t.importDraftNote : (demo ? (locale === "zh" ? "演示可预览导入界面；分析资料请前往正式工作区。" : "Preview importing here; analyze materials in your workspace.") : (locale === "zh" ? "选择资料，生成草稿，再审阅确认。" : "Choose materials, generate a draft, then review and confirm."))}</p></div><button type="button" aria-label={t.close} disabled={analyzingImport || savingImport} onClick={() => setImportOpen(false)}>×</button></div>

            {!importDraft ? <div className="v2-import-body">
              <section className="v2-import-warning"><b>!</b><div><h3>{t.importSafetyTitle}</h3><p>{t.importSafetyBody}</p><small>{t.importSafetyProcess}</small></div></section>

              <div className="v2-import-kind" role="group" aria-label={locale === "zh" ? "资料类型" : "Material type"}>
                {(["chat", "published_paper", "public_project", "mixed"] as ImportSourceKind[]).map((kind) => <button type="button" key={kind} aria-pressed={importSourceKind === kind} className={importSourceKind === kind ? "active" : ""} onClick={() => setImportSourceKind(kind)}>{kind === "chat" ? (locale === "zh" ? "AI 项目 / 聊天" : "AI project / chats") : kind === "published_paper" ? (locale === "zh" ? "已发表论文" : "Published papers") : kind === "public_project" ? (locale === "zh" ? "公开项目材料" : "Public project material") : (locale === "zh" ? "混合资料" : "Mixed materials")}</button>)}
              </div>

              <div className="v2-import-pickers">
                <input ref={fileInputRef} hidden type="file" multiple accept=".pdf,.docx,.json,.md,.markdown,.txt,.html,.htm,.csv" onChange={(event) => void addMaterialFiles(event.target.files)} />
                <input ref={(node) => { folderInputRef.current = node; if (node) { node.setAttribute("webkitdirectory", ""); node.setAttribute("directory", ""); } }} hidden type="file" multiple onChange={(event) => void addMaterialFiles(event.target.files)} />
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={parsingMaterials || importFiles.length >= MATERIAL_FILE_LIMIT}><span>□</span><strong>{t.singleFile}</strong><small>PDF · DOCX · JSON · MD · TXT</small></button>
                <button type="button" onClick={() => folderInputRef.current?.click()} disabled={parsingMaterials || importFiles.length >= MATERIAL_FILE_LIMIT}><span>▦</span><strong>{t.folderUpload}</strong><small>{locale === "zh" ? "逐个提取可读文件" : "Extract readable files"}</small></button>
              </div>
              <p className="v2-import-support">{parsingMaterials ? (locale === "zh" ? "正在浏览器中提取文本…" : "Extracting text in your browser…") : t.supportedFiles}</p>

              <section className="v2-import-file-list"><div><h3>{t.selectedMaterials}</h3><span>{importFiles.length}/{MATERIAL_FILE_LIMIT}</span></div>{importFiles.length ? importFiles.map((file, index) => <div key={`${file.name}-${index}`}><span>□</span><p><strong>{file.name}</strong><small>{file.chars.toLocaleString()} {locale === "zh" ? "字符" : "characters"}{file.truncated ? ` · ${locale === "zh" ? "已截取" : "trimmed"}` : ""}</small></p><button type="button" aria-label={locale === "zh" ? "移除文件" : "Remove file"} onClick={() => setImportFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button></div>) : <p>{t.noMaterials}</p>}</section>

              <label className="v2-import-paste"><span>{t.pasteConversation}</span><textarea value={pastedMaterial} maxLength={MATERIAL_CHAR_LIMIT} onChange={(event) => setPastedMaterial(event.target.value)} placeholder={locale === "zh" ? "粘贴与当前研究空间有关的部分；先删除个人信息和不应外发的内容。" : "Paste only the part relevant to this space; remove personal or non-shareable content first."} /></label>

              <div className="v2-import-attestation"><input id="pi-import-safety" type="checkbox" aria-label={t.confirmPublic} checked={safetyConfirmed} onChange={(event) => setSafetyConfirmed(event.target.checked)} /><label htmlFor="pi-import-safety"><strong>{t.confirmPublic}</strong><small>{t.rawNotStored}</small></label></div>
              <div className="v2-import-actions"><button type="button" disabled={analyzingImport || parsingMaterials} onClick={() => setImportOpen(false)}>{t.cancel}</button><button type="button" onClick={() => void analyzeResearchImport()} title={demo ? (locale === "zh" ? "请在正式工作区分析资料" : "Analyze materials in your workspace") : undefined} disabled={demo || analyzingImport || parsingMaterials || !safetyConfirmed || (!importFiles.length && !pastedMaterial.trim())}>{analyzingImport ? t.analyzingMaterials : t.analyzeMaterials} →</button></div>
              {analyzingImport && <div className="v2-import-progress" role="status" aria-live="polite"><InterfaceIcon name="loading" className="pi-state-mark" /><div><strong>{t.analyzingMaterials}</strong><small>{locale === "zh" ? "正在整理研究方向、已有知识与开放问题。" : "Organizing research directions, existing knowledge, and open questions."}</small><i><b /></i></div></div>}
            </div> : <div className="v2-profile-draft">
              <p className="pi-review-meta">{t.rawNotStored} · {importDraft.fileNames.length} {locale === "zh" ? "个来源" : "sources"} · {modelDisplayName(importDraft.analysisModel)}</p>
              <ImportProfileReview key={importDraft.id} draft={importDraft} locale={locale} disabled={savingImport} onEdit={editImportAnalysis} />
              <div className="v2-import-actions"><button type="button" onClick={() => void saveImportDecision("discard")} disabled={savingImport}>{t.discardDraft}</button><button type="button" onClick={() => void saveImportDecision("confirm")} disabled={savingImport || !importDraft.analysis.researchOpportunities.length}>{savingImport ? t.savingSources : t.confirmProfile} →</button></div>
            </div>}
          </div>
        </div>
      )}

      {askVisible && (
        <div className="v2-modal v2-ask-modal" data-pi-dialog="ask" tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.askTitle}>
          <button className="v2-modal-backdrop" type="button" aria-label={t.close} onClick={() => setAskOpen(false)} />
          <div className="v2-ask-panel">
            <div className="v2-modal-head"><div><p className="v2-kicker">{activeSpaceTitle} · {t.privateSpace}</p><h2>{t.askTitle}</h2><p>{t.askScope}</p></div><button type="button" aria-label={t.close} onClick={() => setAskOpen(false)}>×</button></div>
            {demo && <p className="pi-demo-action-note">演示可试写问题和切换上下文；发送需返回正式工作区，演示不调用模型。</p>}
            <DraftRecovery key={sessionDraftKey(user.userId, activeSpace.id, "ask")} storageKey={sessionDraftKey(user.userId, activeSpace.id, "ask")} current={JSON.stringify({ question, context: askContext })} base="" locale={locale} onRestore={value => { try { const draft = JSON.parse(value); if (typeof draft.question === "string" && draft.context && Object.entries(draft.context).every(([key, id]) => key === "evidenceView" ? id === "progress" : ["paperId", "trackId", "routePaperId"].includes(key) && typeof id === "string")) { setQuestion(draft.question); setAskContext(draft.context); } } catch { setAskError(locale === "zh" ? "草稿暂时无法读取" : "Draft unavailable"); } }} /><form onSubmit={submitQuestion}><textarea aria-label={locale === "zh" ? "向 Pi 提问" : "Your question for Pi"} value={question} onChange={(event) => { setQuestion(event.target.value); if (!writeSessionDraft(sessionDraftKey(user.userId, activeSpace.id, "ask"), "", JSON.stringify({ question: event.target.value, context: askContext }))) setAskError(locale === "zh" ? "无法暂存问题，请在离开前复制保留。" : "Draft storage unavailable. Copy your question before leaving."); }} placeholder={t.askExample} /><div><span className={"v2-space-avatar tiny " + activeSpace.accent}>{initials(activeSpace.name)}</span><small>{activeSpaceTitle} · {activeSpace.memberName}</small><button type="submit" disabled={demo || !question.trim() || asking}>{asking ? "···" : t.send + " ↑"}</button></div></form>
            {asking && <div className="v2-thinking"><InterfaceIcon name="loading" className="pi-state-mark" /><p>{t.thinking}<i><b /><b /><b /></i></p></div>}
            {(askContext.trackId || askContext.paperId) && <p className="pi-ask-context">{locale === "zh" ? "当前关联：" : "Attached: "}<MathText>{askContext.paperId ? (historyPapers.find(paper => paper.id === askContext.paperId)?.title || (selectedMonitorPaper?.id === askContext.paperId ? selectedMonitorPaper.title : (locale === "zh" ? "所选论文" : "Selected paper"))) : (() => { const route = researchMap.tracks.find(track => track.id === askContext.trackId); const paper = route?.papers.find(item => item.id === askContext.routePaperId); return paper?.title || (route ? locale === "zh" ? route.titleZh : route.titleEn : locale === "zh" ? "所选路线" : "Selected route"); })()}</MathText> <button type="button" disabled={asking} onClick={attachCurrentAskContext}>{locale === "zh" ? "改用当前页面" : "Use current page"}</button> <button type="button" disabled={asking} onClick={() => setAskContext({})}>{locale === "zh" ? "移除" : "Remove"}</button></p>}
            {askError && <div className="pi-ask-error" role="alert"><p>{askError}</p>
              {staleQuestionTrack && askContext.evidenceView === "progress" && staleQuestionTrack === selectedResearchRouteId && view === "thread-detail" && researchRouteTab === "problem"
                ? <button type="button" onClick={() => setAskOpen(false)}>{locale === "zh" ? "返回研究进展" : "Back to research progress"}</button>
                : <button type="button" disabled={asking} onClick={() => void submitQuestion()}>{locale === "zh" ? "重新回答" : "Retry"}</button>}
            </div>}
            {answer && <div className="v2-answer"><div><InterfaceIcon name="synthesis" className="pi-state-mark" /><p className="v2-kicker">{answerMode === "deepseek" ? t.modelAnswer : t.previewMode}</p><small>{answerMode === "deepseek" ? formatAskModelSummary({provider:answerSource.provider,model:modelDisplayName(answerModel || connectedModel),locale}) : t.setupRequired}</small></div>{answerEvidence&&<p className="pi-ask-evidence-depth" role="status">{answerEvidence.label} {answerEvidence.detail}</p>}<Suspense fallback={<p role="status">{locale === "zh" ? "正在排版回答…" : "Formatting answer…"}</p>}><AnswerMarkdown>{answer}</AnswerMarkdown></Suspense><div><i />{t.isolated}</div></div>}
            {!answer && !asking && !askError && <div className="v2-ask-suggestions">{[t.askExample, locale === "zh" ? "这篇论文与我收藏的结果有什么直接关系？" : "How does this paper relate to results I saved?", locale === "zh" ? "这个方向最近真正改变了什么？" : "What actually changed in this field recently?"].map((item) => <button type="button" key={item} onClick={() => setQuestion(item)}>↗ {item}</button>)}</div>}
          </div>
        </div>
      )}

      {mobileNav && <button className="v2-mobile-backdrop" type="button" aria-label={t.close} onClick={() => setMobileNav(false)} />}
      {feedbackReceipt?.spaceId === activeSpace.id && <aside className="pi-feedback-receipt" role="status"><button className="pi-receipt-close" aria-label={locale === "zh" ? "关闭反馈回执" : "Close feedback receipt"} onClick={() => setFeedbackReceipt(null)}>×</button><strong>{locale === "zh" ? "反馈已记录" : "Feedback saved"}</strong><p><MathText>{feedbackReceipt.title}</MathText></p><small>{feedbackReceipt.effect}</small>{feedbackReceipt.error && <p role="alert">{feedbackReceipt.error}</p>}<div className="pi-receipt-actions">{nextReadingId && nextReadingId !== feedbackReceipt.paper.id && <button type="button" onClick={() => {setFeedbackReceipt(null);void openRoutePaper(nextReadingId,"today");}}>{locale === "zh" ? "继续下一篇推荐" : "Next recommended paper"} →</button>}<button disabled={feedbackBusy} onClick={() => saveFeedback(feedbackReceipt.paper, feedbackReceipt.kind, undefined, "", false, feedbackReceipt.withdrawal)}>{feedbackBusy ? (locale === "zh" ? "保存中…" : "Saving…") : (locale === "zh" ? (feedbackReceipt.kind === "save" ? "撤销收藏" : "撤回判断") : "Withdraw feedback")}</button><button onClick={() => void openRecommendationMemory()}>{locale === "zh" ? "查看研究偏向" : "View research interests"} →</button></div></aside>}
      {toast && !feedbackReceipt && <aside className="v2-toast" data-tone={typeof toast === "string" ? "info" : toast.tone}>
        {typeof toast !== "string" && <InterfaceIcon name={toast.tone === "error" ? "warning" : "check"} />}
        <span role={typeof toast !== "string" && toast.tone === "error" ? "alert" : "status"}>{typeof toast === "string" ? toast : toast.message}</span>
        <button type="button" aria-label={locale === "zh" ? "关闭提示" : "Dismiss notification"} onClick={() => setToast("")}>×</button>
      </aside>}
    </div>
  );
}

