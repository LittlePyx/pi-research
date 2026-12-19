"use client";
import { DEFAULT_PROVIDER_MODELS, type ModelProvider } from "../../lib/model-router";
import { type ManagedSpace } from "./space-management-list";
import { paperOverview } from "../../lib/paper-overview";
import { editorialPaperFigure, isMetropolitanFibrePaper } from "../../lib/editorial-paper-figure";
import type { PaperPanel } from "../../lib/workspace-navigation";
import { initializeWorkspaceSession } from "../../lib/workspace-initialization";
import type { WorkspaceSession } from "../../lib/workspace-identity";
import { useTaskBrief } from "./use-task-brief";
import { publishedBriefReading } from "../../lib/task-brief-presentation.mjs";
import { useLibrarySearch } from "./use-library-search";
import { discoveryTriggerLabel } from "./today-discovery-status";
import { type SnapshotDraft } from "./share-snapshot-dialog";
import { RecommendationMemoryLink } from "./recommendation-memory-link";
import { readSavedJson, SavedReadError, savedReadFailure } from "../../lib/saved-read";
import { workspaceFetch as fetch } from "../../lib/workspace-request";
import { sessionDraftKey, readSessionDraft, writeSessionDraft, clearSessionDraft } from "../../lib/session-draft";
import { memoryLocation, readWorkspaceLocation, researchRouteTab as resolveResearchRouteTab, routeMaterialLocation, workspaceHash, type ResearchRouteTab, type MemoryLocation, type MemorySection, type RouteMaterialLocation, type WorkspaceLocation } from "../../lib/workspace-navigation";
import { focusWorkspaceSection } from "../../lib/workspace-section-navigation";
import { supplementaryReading } from "../../lib/supplementary-reading.mjs";
import { FormEvent, lazy, useEffect, useEffectEvent, useCallback, useMemo, useRef, useState } from "react";
import { MathText } from "./math-text";
import { type InterfaceIconName } from "./interface-icon";
import type { GraphDeskPaper } from "./graph-research-desk";
import type { GraphTaskContext } from "../../lib/graph-task";
import { useRouteSelections } from "./use-route-selection";
import { useComparisonWorkspace } from "./use-comparison-workspace";
import { comparisonInputKey, readComparisonInput } from "../../lib/comparison-input";
import { paperUserStateView } from "../../lib/paper-user-state.mjs";
import type { WorkbookSource, WorkbookState } from "../../lib/research-workbook";
import { learningBrowseStep, nextReadableLearningStep } from "../../lib/learning-browse";
import type { ImportSourceKind, ResearchImportRecord, ResearchProfileAnalysis } from "../../lib/research-profile";
import { emptyResearchMapState, selectResearchRouteAttention, type ResearchDirectionRole, type ResearchMapState, type ResearchTrack, type ResearchTrackPaper } from "../../lib/research-map";
import { learningDiscoveryDelay, learningPathResultMessage, learningResourcePaperId, type LearningPathState, type LearningPathStep, type LearningResource } from "../../lib/learning-path";
import { monitorScanCompletionLabel, shouldWakeLearningQualityQueue } from "../../lib/monitor-quality-queue.mjs";
import { isDatabaseVerifiedCitationEdge, isVerifiableSimilarityNeighborEdge, paperNetworkEdgeKey, selectMultiOriginCandidates, selectVerifiableOneHopEdges, type MultiOriginIntent } from "../../lib/paper-network";
import type { ResearchNetworkCandidate, ResearchNetworkExpandResponse, ResearchNetworkSeed, ResearchNetworkSimilarityEdge } from "../../lib/research-network";
import { shouldReclaimMonitorLease } from "../../lib/monitor-follower-control.mjs";
import { shouldBlockManualMonitorStart } from "../../lib/monitor-runtime-control.mjs";
import { shanghaiDateKey, todayMonitorWakeAt } from "../../lib/monitor-automation.mjs";
import { modelConnectionFailureState, modelConnectionProblemCopy } from "../../lib/model-connection-state";
import { modelSettingsRequest } from "../../lib/model-settings-request";
import { activateModalFocus } from "../../lib/modal-focus";
import { briefPaperEntries, remainingBriefEntries, scanDisplayProgress, scanFunnel, isReadReference, resumeReading, readingQueueExclusions, nextReadingPaperId } from "../../lib/today-presentation.mjs";
import { comparisonLocation as savedComparisonLocation, readComparisonLocation } from "../../lib/workbook-continuation";
import { useWorkspaceNavigation } from "./use-workspace-navigation";
import { useComparisonTask } from "./use-comparison-task";
import { usePaperNetworkNavigation } from "./use-paper-network-navigation";
import { useActionDisclosure } from "./use-action-disclosure";
import { readingStatusLabel, researchPaperYear } from "../../lib/research-workspace-presentation";
import { buildNetworkPaperNodes, researchNetworkOriginKey, candidateBelongsToTab, isResearchNetworkExpandResponse, buildExternalNetworkPaperNodes, externalNetworkEdges, type NetworkPaperNode, type PaperDiscoveryTab } from "./paper-network-graph";
import type { Locale, ModelConnectionState, View, LibraryFilter, InboxFilter, LibraryStageFilter, LibrarySort, ResearchMapMode, PaperNetworkBuildPhase, Space, User, MonitorPaper, FeedbackRouteEvidence, ResearchSynthesis, ResearchProblemAction, ResearchProblemStage, ResearchProblemState, PreferenceSignal, ResearchNotification, MonitorStatus, MonitorState, ImportedMaterial } from "./research-app-types";
import { copy, fallbackSpaces } from "./research-app-copy";
import { formatPaperDate, monitorPaperRouteDiscovery, RecommendationSources, monitorPaperHorizonLabel, timeValue, recommendationTierLabel, historyCountsFor, monitorProgressByStatus, isMonitorScanning, monitorPhaseLabel, isModelCredentialFailure, monitorFailureMessage, startMonitorPolling, followMonitorPipeline, advanceMonitorPipeline, modelDisplayName, feedbackEffectCopy, materialNameWarning, MATERIAL_FILE_LIMIT, MATERIAL_CHAR_LIMIT, extractMaterialText, readResearchMapState, requestPaperNetworkBuildPhase } from "./research-app-support";
const PaperFigure = lazy(() => import("./paper-figure").then(module => ({ default: module.PaperFigure })));
const ACTION_NOTIFICATION_KINDS = new Set(["must_read", "route_change", "weekly_review", "reading_reminder"]);

export function useResearchAppController(user: User, demo = false) {
  const [locale, setLocale] = useState<Locale>("zh");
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
  const memoryComparisonViews = useRef(new Map<string,MemoryLocation>());
  const restoreMemoryView = useCallback((location:WorkspaceLocation)=>{
    const saved=memoryLocation(location);
    if(location.space&&(!saved.memorySection||saved.memorySection==="comparisons"))memoryComparisonViews.current.set(location.space,saved);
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
  const [newSpace, setNewSpace] = useState({ name: "", memberName: "", description: "" });
  const [selectedMonitorPaper, setSelectedMonitorPaper] = useState<MonitorPaper | null>(null);
  const updateOpenedPaperReviewStage = useCallback((paperId: string, qualityStage: "queued") => {
    setSelectedMonitorPaper(current => current?.id === paperId && current.qualityStage !== qualityStage ? { ...current, qualityStage } : current);
  }, []);


  const [scopedSynthesis, setScopedSynthesis] = useState<{scope:string;value:ResearchSynthesis|null}>({scope:'',value:null});
  const [researchSynthesisLoading, setResearchSynthesisLoading] = useState(false);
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
  const [libraryViewState,setLibraryViewState]=useState<{query:string;scope:'related'|'all';page:number;focusId:string;neighbor?:string;display?:'list'}>({query:"",scope:"related",page:1,focusId:""});
  const { workbookScrollRef, navigationScroll, inspectorReturnHash, restoredLocation: restoredLocationRef, navigationRevision, requestLocationRestore, updateWorkspaceHash, rememberCurrentLocation } = useWorkspaceNavigation(activeSpaceId, user.userId);
  const [navigationIssue, setNavigationIssue] = useState<"space" | "missing" | "paper" | null>(null);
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
  const paperNetworkNavigation = usePaperNetworkNavigation(updateWorkspaceHash);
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
  const [mapReadIssue, setMapReadIssue] = useState<"busy" | "unavailable" | null>(null);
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
  const [connectedProvider, setConnectedProvider] = useState<ModelProvider>("deepseek");
  const [independentVerificationActive, setIndependentVerificationActive] = useState(false);
  const [modelCredentialSource, setModelCredentialSource] = useState<"browser" | "server" | null>(null);
  const [modelSettingsOpen, setModelSettingsOpen] = useState(false);
  const [checkingModel, setCheckingModel] = useState(false);
  const [modelApiKey, setModelApiKey] = useState("");
  const [modelDraftProvider, setModelDraftProvider] = useState<ModelProvider>("deepseek");
  const [modelDraftName, setModelDraftName] = useState(DEFAULT_PROVIDER_MODELS.deepseek);
  const [modelDraftBaseUrl, setModelDraftBaseUrl] = useState("");
  const [modelDraftVerifier, setModelDraftVerifier] = useState("");
  const [modelSettingsError, setModelSettingsError] = useState("");
  const [askOpen, setAskOpen] = useState(false);
  const paperActions=useActionDisclosure();
  const [askContext, setAskContext] = useState<{trackId?: string; routePaperId?: string; paperId?: string}>({});
  const [askError, setAskError] = useState("");
  const askRequest = useRef(0);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [answerMode, setAnswerMode] = useState<"deepseek" | "preview" | null>(null);
  const [answerModel, setAnswerModel] = useState<string | null>(null);
  const [answerProvider, setAnswerProvider] = useState<string | null>(null);
  const [answerEvidenceDepth, setAnswerEvidenceDepth] = useState<"fulltext_sections" | "abstract_only" | null>(null);
  const [answerFullTextAnchors, setAnswerFullTextAnchors] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | { tone: "success"; message: string }>("");
  const [mobileNav, setMobileNav] = useState(false);
  const [monitor, setMonitor] = useState<MonitorState | null>(null);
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
  const [authorDraft, setAuthorDraft] = useState("");
  const [explorationDraft, setExplorationDraft] = useState<"focused" | "balanced" | "open">("balanced");
  const [savingPreferences, setSavingPreferences] = useState(false);
  const feedbackSaving = useRef(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackReceipt, setFeedbackReceipt] = useState<{spaceId:string;title:string;effect:string;paper:MonitorPaper;kind:"save"|"relevant"|"not_relevant";error?:string} | null>(null);
  const [feedbackPrompt, setFeedbackPrompt] = useState<{ paper: MonitorPaper; kind: "relevant" | "not_relevant" } | null>(null);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>("all");
  const [libraryStageFilter, setLibraryStageFilter] = useState<LibraryStageFilter>("all");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");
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
  const [savedReadingId, setSavedReadingId] = useState("");
  const [questionReadingIds,setQuestionReadingIds]=useState<{spaceId:string;ids:string[]}>({spaceId:"",ids:[]});
  const [noteDraftUnavailable, setNoteDraftUnavailable] = useState(false);
  const noteDraftKey = sessionDraftKey(user.userId, activeSpaceId, `note:${selectedMonitorPaper?.id || ""}`);
  const editPaperNote = (value: string) => {
    setPaperNoteDraft(value); setNoteSaveError("");
    setNoteDraftUnavailable(!writeSessionDraft(noteDraftKey, selectedMonitorPaper?.readingNote || "", value));
  };
  const [readingMemoryAnalyzing, setReadingMemoryAnalyzing] = useState(false);
  const [readingSaving, setReadingSaving] = useState(false);
  const readingWriteRef = useRef<object | null>(null);
  const learningPaperRequestRef = useRef(0);
  const [openingLearningResourceId, setOpeningLearningResourceId] = useState<string | null>(null);
  const [notificationsExpanded, setNotificationsExpanded] = useState(false);
  const [snapshotDraft, setSnapshotDraft] = useState<SnapshotDraft | null>(null);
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
  const routeSelectionTrackId=view==="paper-detail"&&paperReturnView==="thread-detail"&&typeof window!=="undefined"?readWorkspaceLocation(window.location.hash).track||selectedThread?.id||"":selectedThread?.id||"";
  const selectionForRoute=useRouteSelections(user.userId,activeSpace.id);
  const routeSelection=selectionForRoute(routeSelectionTrackId);
  const routeComparison = useComparisonTask(user.userId, activeSpace.id, routeSelectionTrackId, routeSelection.value, view==="thread-detail" && Boolean(selectedThread));
  const savedRouteJudgment = routeComparison.overview?.savedJudgment;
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
  },[setLibraryCollectionScope,setLibraryComparisonScope,setLibrarySearch,setLibraryFilter,setLibraryStageFilter,setInboxFilter,setLibrarySort,setLibraryTag,setLibraryPageNumber]);
  const libraryComparisonTrackId=libraryComparisonScope.spaceId===activeSpace.id?libraryComparisonScope.trackId:"";
  const librarySelection=selectionForRoute(libraryComparisonTrackId);
  const researchRouteScope=`${activeSpace.id}:${selectedThread?.id || ''}`;
  const researchProblemState=scopedProblem.scope===researchRouteScope?scopedProblem.value:null;
  const activeResearchTask=researchProblemState?.actions.find(item=>item.status==="accepted");
  const researchSynthesis=scopedSynthesis.scope===researchRouteScope?scopedSynthesis.value:null;
  useEffect(()=>{
    if(view!=="thread-detail"||researchRouteTab!=="problem"||!routeFocus||!selectedThread){
      routeFocusHandled.current="";
      return;
    }
    const key=window.location.hash;
    const location=readWorkspaceLocation(key);
    if(location.id!==selectedThread.id||location.space!==activeSpace.id||location.routeFocus!==routeFocus)return;
    if(routeFocusHandled.current===key)return;
    const canLoadProblem=!activeSpace.id.startsWith("space-")&&!activeSpace.id.startsWith("local-");
    if(canLoadProblem&&!researchProblemState&&!researchProblemError)return;
    if(routeFocus==="reading"&&canLoadProblem&&(researchProblemLoading||researchSynthesisLoading||!researchSynthesis&&!researchSynthesisError))return;
    const targets=routeFocus==="reading"?["#route-reading-link"]:["#route-current-research-action","#route-research-actions","#route-follow-up"];
    let scrollFrame=0;
    const frame=requestAnimationFrame(()=>{
      scrollFrame=requestAnimationFrame(()=>{
        if(targets.some(focusWorkspaceSection))routeFocusHandled.current=key;
      });
    });
    return()=>{cancelAnimationFrame(frame);cancelAnimationFrame(scrollFrame);};
  },[view,researchRouteTab,routeFocus,navigationRevision,selectedThread,researchProblemState,researchProblemError,researchProblemLoading,researchSynthesis,researchSynthesisLoading,researchSynthesisError,activeSpace.id]);
  const setResearchProblemState=(value:ResearchProblemState|null)=>{researchProblemTrackRef.current=researchRouteScope;setScopedProblem({scope:researchRouteScope,value});};
  const setResearchSynthesis=(value:ResearchSynthesis|null)=>setScopedSynthesis({scope:researchRouteScope,value});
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
    const query = librarySearch.trim().toLocaleLowerCase();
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
      return [paper.title, paper.authors, paper.venue,paper.doi,paper.readingNote, paper.summaryZh, paper.summaryEn, paper.whyReadZh, paper.whyReadEn]
        .join(" ").toLocaleLowerCase().includes(query);
    }).sort((first, second) => {
      if (librarySort === "newest") return timeValue(second.discoveredAt) - timeValue(first.discoveredAt);
      if (librarySort === "quality") return second.qualityScore - first.qualityScore || second.relevanceScore - first.relevanceScore;
      return (qualityStageRank[first.qualityStage || "discovered"] - qualityStageRank[second.qualityStage || "discovered"])
        || stateRank[first.userState] - stateRank[second.userState]
        || second.relevanceScore - first.relevanceScore
        || (first.qualityStage === "recommended" && second.qualityStage === "recommended" ? second.qualityScore - first.qualityScore : 0)
        || timeValue(first.firstShownAt) - timeValue(second.firstShownAt);
    });
  }, [historyPapers, inboxFilter, libraryFilter, librarySearch, librarySort, libraryStageFilter,libraryTag]);
  const taskBriefState=useTaskBrief(activeSpace.id,workspaceReady&&view==='today'&&(todaySurface==='home'||todaySurface==='discovery'&&!demo)&&navigationIssue!=='space'&&!workspaceLoadFailed&&!activeSpace.id.startsWith('space-')&&!activeSpace.id.startsWith('local-'),monitor?.lastRunAt||'',demo?undefined:todayEdition);
  const discoveryBrief=todaySurface==="discovery"&&taskBriefState.brief?.job?.trigger!=="legacy"?taskBriefState.brief:null;
  const discoveryBriefOverview=locale==="zh"?discoveryBrief?.summary.overviewZh:discoveryBrief?.summary.overviewEn;
  const editionPublishedAt=taskBriefState.archive?.editions.find(edition=>edition.id===taskBriefState.brief?.snapshotId)?.publishedAt||taskBriefState.brief?.capturedAt;
  const libraryPage=useLibrarySearch<MonitorPaper>({spaceId:activeSpace.id,collection:libraryCollection,enabled:!demo&&view==='library'&&!workspaceLoadFailed&&!activeSpace.id.startsWith('space-')&&!activeSpace.id.startsWith('local-'),q:librarySearch,filter:libraryFilter,stage:libraryStageFilter,inbox:inboxFilter,sort:librarySort,tag:libraryTag,page:libraryPageNumber,onPage:page=>{setLibraryPageNumber(page);updateWorkspaceHash({libraryPage:page},'push');},refresh:JSON.stringify([libraryRevision,monitor?.lastRunAt,monitor?.historyCounts,selectedMonitorPaper?.id,selectedMonitorPaper?.feedback,selectedMonitorPaper?.saved,selectedMonitorPaper?.readingStatus,selectedMonitorPaper?.readingNote])});
  const visibleLibraryPapers = demo?libraryPapers.slice(0,libraryVisibleCount):libraryPage.data?.papers||[];
  const libraryTotal=demo?libraryPapers.length:libraryPage.data?.total;
  const libraryCounts=demo?{...monitor?.historyCounts,total:historyPapers.length}:libraryPage.data?.counts;

  const scanIsActive = Boolean(monitor) && (manualScanRequested || isMonitorScanning(monitor?.status));
  const todayDiscoveryState: "running" | "error" | "idle" = scanIsActive ? "running" : monitor?.status === "error" ? "error" : "idle";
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
  const showTodayDiscoveryStatus = todaySurface === "home" && !demo && !todayEdition && !workspaceLoadFailed && todayDiscoveryState !== "idle";
  const todayScanRestriction = manualCooldownBlocked
    ? (locale === "zh" ? `约 ${monitor?.retryAfterMinutes} 分钟后可再扫描` : `Scan again in about ${monitor?.retryAfterMinutes} min`)
    : analysisBudgetBlocked ? (locale === "zh" ? "今日扫描额度已用完" : "Today's scan allowance is used")
      : modelConnectionState !== "connected" && modelConnectionState !== "checking"
        ? (locale === "zh" ? "连接模型后启用每日扫描" : "Connect a model to enable daily scans") : "";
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
  }, [activeSpace.id]);
  const todayBriefVisible = todaySurface==="home" && Boolean(taskBriefState.brief);
  const retryTodayRead = () => {
    if(!monitor || monitorLoadFailed) void reloadSavedMonitor();
    if(taskBriefState.error) taskBriefState.reload();
  };
  const monitorReadNotice = workspaceLoadFailed
    ? <section className="pi-content-loading" role="alert"><strong>{locale === "zh" ? "研究空间暂时未能载入" : "Workspace could not be loaded"}</strong><button type="button" onClick={() => window.location.reload()}>{locale === "zh" ? "重新载入" : "Retry loading"}</button></section>
    : monitorLoadFailed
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
  const editionPaperIds = taskBriefState.brief?.records.flatMap(record=>record.selected&&record.paperId?[record.paperId]:[])||[];
  const hasPublishedTodayBrief = !demo && Boolean(taskBriefState.brief);
  const shareEditionPapers = hasPublishedTodayBrief && !workspaceLoadFailed ? publishedBriefReading(taskBriefState.brief) : [];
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
      const key = notification.createdAt.slice(0, 10);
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
      if (savedLocale === "en" || savedLocale === "zh") setLocale(savedLocale);
    }, 0);

    initializeWorkspaceSession(demo,AbortSignal.any([abort.signal,AbortSignal.timeout(20000)]))
      .then(session=>{if(cancelled)return null;setWorkspaceSession(session);if(session?.mode==='locked'){setSpaces([]);setWorkspaceEmpty(true);setWorkspaceReady(true);return null}return fetch("/api/spaces", { signal: AbortSignal.any([abort.signal,AbortSignal.timeout(20000)]) })})
      .then(async (response) => {
        if(!response)return null;
        if (!response.ok) throw new Error("spaces unavailable");
        return response.json() as Promise<{
          spaces?: Space[];
          deletedSpaces?:Space[];deletionAvailable?:boolean;
          modelConfigured?: boolean;
          model?: string | null;
          modelCredentialSource?: "browser" | "server" | null;
        }>;
      })
      .then((data) => {
        if(!data||cancelled)return;
        if(!Array.isArray(data.spaces))throw Error('Invalid spaces response');
        setSpaces(data.spaces);setDeletedSpaces(data.deletedSpaces||[]);setSpaceDeletionEnabled(Boolean(data.deletionAvailable));setWorkspaceEmpty(!data.spaces.length);setWorkspaceReady(true);
        if (data.spaces?.length) {
          let savedSpace:string|null=null;
          try{savedSpace=window.localStorage.getItem(demo ? "pi-demo-active-space" : "pi-active-space")}catch{/* Keep owned server spaces accessible. */}
          const requestedSpace=readWorkspaceLocation(window.location.hash).space;
          setActiveSpaceId(data.spaces.find(space=>space.id===requestedSpace)?.id||data.spaces.find(space=>space.id===savedSpace)?.id||data.spaces[0].id);
          const workspaceParams=new URLSearchParams(window.location.search);
          if(!demo&&workspaceParams.get('workspace-access')==='1'){setSpaceSection('identity');setSpaceDialog(true)}
          else if(!demo&&workspaceParams.get('space-template')==='quantum-experiments'){setSpaceSection('new');setSpaceDialog(true)}
        }
        const credentialPresent = Boolean(data.modelConfigured);
        setModelConnectionState(credentialPresent ? "checking" : "unconfigured");
        setConnectedModel(data.model || null);
        setModelCredentialSource(data.modelCredentialSource || null);
        if (credentialPresent&&data.spaces.length) {
          setCheckingModel(true);
          void modelSettingsRequest("/api/model-settings?verify=1")
            .then(({ response, data: status }) => {
              if (!response.ok || !status.configured) throw new Error(status.error || "model status unavailable");
              setModelConnectionState("connected");
              setConnectedModel(status.model || null);
              if (status.provider) {
                setConnectedProvider(status.provider);
                setModelDraftProvider(status.provider);
              }
              if (status.model) setModelDraftName(status.model);
              setModelDraftBaseUrl(status.baseUrl || "");
              setModelDraftVerifier(status.verifierModel || "");
              setIndependentVerificationActive(Boolean(status.independentVerification));
              setModelCredentialSource(status.source || null);
            })
            .catch((error) => {
              setModelConnectionState(modelConnectionFailureState(error));
            })
            .finally(() => setCheckingModel(false));
        }
      })
      .catch(() => {
        if(cancelled)return;
        setSpaces(fallbackSpaces);
        setWorkspaceLoadFailed(true);
        setModelConnectionState("unavailable");
      });

    return () => {cancelled=true;abort.abort();window.clearTimeout(hydrationTimer)};
  }, [demo]);

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
    try{window.localStorage.setItem(demo ? "pi-demo-locale" : "pi-locale", locale)}catch{/* Language remains usable when storage is blocked. */}
  }, [locale, demo]);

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
    if (location.space && location.space !== activeSpace.id) { setRequestedLocation(location); setNavigationIssue("space"); return; }
    if (location.view === 'threads' && location.graph && location.graphSurface === 'routes' && (!location.graphMode || location.graphMode === 'materials')) {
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
    if(location.view==='library'||location.view==='thread-detail'||location.view==='threads'&&Boolean(location.graph))setLibraryViewState({query:location.libraryQuery||'',scope:location.libraryScope||'related',page:location.libraryPage||1,focusId:location.libraryFocus||'',neighbor:location.libraryNeighbor,display:location.libraryDisplay});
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
    let completed = false;
    if (location.from === "workbook" && location.track) setWorkbookTrackId(location.track);
    fetch(`/api/monitor?spaceId=${encodeURIComponent(activeSpace.id)}&paperId=${encodeURIComponent(location.id!)}`, { signal: abort.signal })
      .then(async response => { if (!response.ok) throw Error(); return response.json() as Promise<{ monitor?: MonitorState }>; })
      .then(data => {
        const targetId = data.monitor?.resolvedPaperId || location.id;
        const paper = data.monitor?.historyPapers?.find(item => item.id === targetId) || data.monitor?.papers?.find(item => item.id === targetId);
        if (!paper) throw Error();
        if (abort.signal.aborted) return;
        completed = true; setSelectedMonitorPaper(paper); setPaperNoteDraft(paper.readingNote || ""); setView("paper-detail"); restoreScroll();
      }).catch(() => { if (!abort.signal.aborted) { setView(location.from === "paper-detail" ? "today" : location.from || "today"); setRequestedLocation(location); setNavigationIssue("paper"); } });
    return () => { abort.abort(); if (!completed) restoredLocationRef.current = ""; };
    };
    let cleanup: (() => void) | undefined;
    const frame = requestAnimationFrame(() => { cleanup = restore(); });
    return () => { cancelAnimationFrame(frame); cleanup?.(); };
  }, [activeSpace.id, researchMap.tracks, mapLoading, mapReadSpaceId, navigationRevision, locale, selectedMonitorPaper?.id, view, navigationScroll, inspectorReturnHash, restoredLocationRef, restorePaperNetworkNavigation, restoreLibraryLocation, restoreMemoryView, setSelectedNetworkPaperId, restoreRouteListFilter, routeMaterialsKey]);

  useEffect(() => {
    if (!recoveryFocusRequested || view !== "today" || todaySurface !== "discovery" || monitor?.status !== "error") return;
    const frame = requestAnimationFrame(() => {
      if (focusWorkspaceSection("#discovery-recovery")) setRecoveryFocusRequested(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [recoveryFocusRequested, view, todaySurface, monitor?.status]);

  useEffect(() => {
    if (activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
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
  }, [activeSpace.id, learningMonitorWake, reloadSavedMonitor]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2500);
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
  }, [monitor?.retryAfterMinutes, monitor?.throttled]);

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
    void readResearchMapState(spaceId, AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]))
      .then(data => {
        if (request.signal.aborted) return;
        lastMapRead.current = {spaceId,loadedAt:Date.now(),revision:mapReadRevision};
        setResearchMap(data);
        setMapReadSpaceId(spaceId);
        setSelectedThread(current => data.tracks.find(track => track.id === current?.id) || data.tracks[0] || null);
      })
      .catch(error => {
        if (!request.signal.aborted) setMapReadIssue(error instanceof Error && error.message === "workspace_busy" ? "busy" : "unavailable");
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

  useEffect(() => {
    if (view !== "thread-detail" || researchRouteTab !== "problem" || !selectedThread
      || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    let cancelled = false;
    const spaceId = activeSpace.id;
    const trackId = selectedThread.id;
    const load = async () => {
      setResearchSynthesis(null);
      setResearchSynthesisError("");
      setResearchSynthesisLoading(true);
      try {
        const response = await fetch(`/api/research-synthesis?spaceId=${encodeURIComponent(spaceId)}&trackId=${encodeURIComponent(trackId)}`);
        const data = await response.json() as { synthesis?: ResearchSynthesis; error?: string };
        if (!response.ok || !data.synthesis) throw new Error(data.error || "synthesis unavailable");
        if (cancelled) return;
        setResearchSynthesis(data.synthesis);
        const shouldGenerate = data.synthesis.canGenerate && (data.synthesis.status === "empty" || data.synthesis.stale);
        const attemptKey = `${spaceId}:${trackId}:${data.synthesis.availableClaimCount}:${data.synthesis.updatedAt || "new"}`;
        if (!shouldGenerate || synthesisAutoAttemptRef.current.has(attemptKey)) return;
        synthesisAutoAttemptRef.current.add(attemptKey);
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
        if (!cancelled) setResearchSynthesisLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [activeSpace.id, researchRouteTab, selectedThread, view]);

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
        if (researchRouteTab !== "problem" || !autoAction || researchProblemAutoAttemptRef.current.has(attemptKey)) return;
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
  }, [activeSpace.id, locale, researchRouteTab, selectedThread, view]);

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
  }, [activeSpace.id, monitor?.papers, view]);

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
      if (document.querySelector("[data-pi-dialog]")) return;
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
  }, [view, selectedMonitorPaper, selectedThread, workbookTrackId, question]);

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
    const previous=section==="comparisons"?memoryComparisonViews.current.get(activeSpace.id):undefined;
    changeMemoryLocation({...memoryLocation(previous||{}),memorySection:section});
  };

  const navigatePrimary = (next: View) => {
    if (next === "threads") {
      setGraphReturnView("threads");
      setResearchMapMode("directions");
      navigate(next, undefined, { graph: undefined, graphFrom: undefined });
      return;
    }
    navigate(next, undefined, next === "today" ? { panel: "home" } : {});
  };

  const switchSpace = (space: Space) => {
    paperNetworkSpaceRef.current = space.id;
    learningRequestRef.current += 1;
    learningPaperRequestRef.current += 1;
    readingWriteRef.current = null;
    setReadingSaving(false);
    setReadingMemoryAnalyzing(false);
    setOpeningLearningResourceId(null);
    resetResearchNetworkExpansion([], space.id);
    setActiveSpaceId(space.id);
    // Fail closed at the workspace boundary. If the target workspace cannot be
    // loaded or initialized, no route, synthesis, or problem from the previous
    // workspace may remain visible.
    savedMonitorReadRef.current?.controller.abort();
    setMonitor(null);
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
    setResearchSynthesisLoading(false);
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
    setAnswerProvider(null);
    setAnswerEvidenceDepth(null);
    setAnswerFullTextAnchors([]);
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
    setAsking(true);
    setAskError("");
    setAnswer("");
    setAnswerMode(null);
    setAnswerModel(null);
    setAnswerProvider(null);
    setAnswerEvidenceDepth(null);
    setAnswerFullTextAnchors([]);
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, question, locale, ...askContext }),
        signal: AbortSignal.timeout(60000),
      });
      const data = await response.json().catch(() => ({})) as {
        answer?: string;
        mode?: "deepseek" | "preview";
        model?: string | null;
        provider?: string | null;
        evidenceDepth?: "fulltext_sections" | "abstract_only";
        fullTextAnchors?: string[];
        code?: string;
      };
      if (requestNumber !== askRequest.current) return;
      if (!response.ok || !data.answer) throw new Error(data.code || (response.status === 401 ? "session_expired" : "request_failed"));
      clearSessionDraft(sessionDraftKey(user.userId, activeSpace.id, "ask"), JSON.stringify({ question, context: askContext }));
      setAnswer(data.answer);
      setAnswerMode(data.mode || "preview");
      setAnswerModel(data.model || null);
      setAnswerProvider(data.provider || null);
      setAnswerEvidenceDepth(data.evidenceDepth || null);
      setAnswerFullTextAnchors(Array.isArray(data.fullTextAnchors) ? data.fullTextAnchors.filter((item): item is string => typeof item === "string") : []);
      if (data.mode === "deepseek") {
        setModelConnectionState("connected");
        setConnectedModel(data.model || connectedModel);
      }
    } catch (error) {
      if (requestNumber !== askRequest.current) return;
      const code = error instanceof Error ? error.message : "request_failed";
      const messages: Record<string, [string,string]> = {
        model_unconfigured: ["尚未配置模型，请打开模型设置。", "Configure a model in model settings."],
        credential_invalid: ["模型凭据未通过验证，请检查模型设置。", "Check the credential in model settings."],
        insufficient_balance: ["模型服务余额不足，请检查服务账户。", "The model provider reports insufficient balance."],
        daily_limit: ["今日问答额度已用完，请明天再试。", "Today's question allowance is used. Try tomorrow."],
        provider_busy: ["模型服务繁忙，请稍后重试。", "The model service is busy. Try again shortly."],
        timeout: ["本次回答超时，问题已保留，可以重试。", "The request timed out. Your question is retained; retry."],
        context_unavailable: ["对应研究材料已变化，请重新打开论文后提问。", "The research context changed. Reopen the paper and ask again."],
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
    const isCurrentSpace = () => monitorSpaceRef.current === spaceId;
    const updateMonitor = (next: MonitorState) => { if (isCurrentSpace()) setMonitor(next); };
    monitorActionRef.current.add(spaceId);
    setMonitorRequest(dailyVisit ? "automatic" : "manual");
    const stopPolling = dailyVisit ? () => undefined : startMonitorPolling(spaceId, updateMonitor, false);
    const handlePipelineFailure = (error: unknown) => {
      if (!isCurrentSpace()) return;
      const message = monitorFailureMessage(error, locale);
      setToast(message);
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
      if (!response.ok || !data.monitor) throw new Error(data.error || data.monitor?.error || data.monitor?.scanJob?.error || "scan unavailable");
      if (!dailyVisit && data.monitor.status === "idle") {
        setToast(locale === "zh" ? "当前没有可接续的候选评审。" : "No candidate review is waiting to continue.");
        return;
      }
      if (data.monitor.throttled && !dailyVisit && isCurrentSpace()) setToast(t.manualCooling);
      if (!data.monitor.throttled && !data.monitor.automationDeferred && !data.monitor.automation?.paused && isMonitorScanning(data.monitor.status)) {
        stopPolling();
        const work = data.monitor.leaseOwner && !data.monitor.alreadyRunning ? advanceMonitorPipeline : followMonitorPipeline;
        await work(spaceId, data.monitor, updateMonitor, () => !isCurrentSpace());
      }
    } catch (error) {
      handlePipelineFailure(error);
    } finally {
      stopPolling();
      monitorActionRef.current.delete(spaceId);
      if (isCurrentSpace()) setMonitorRequest(current=>current===(dailyVisit?"automatic":"manual")?null:current);
    }
  };

  const checkTodayMonitor = useEffectEvent(() => {
    if (monitoring || monitorActionRef.current.has(activeSpace.id) || monitorSpaceRef.current !== activeSpace.id) return;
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
    if (demo || view !== "today" || todaySurface === "settings" || todaySurface === "records" || todayEdition || navigationIssue || monitorLoadFailed
      || !workspaceReady || workspaceLoadFailed || (modelConnectionState !== "connected" && !(activeScanJob?.id && (modelConnectionState === "checking" || modelConnectionState === "unavailable"))) || monitoring || !monitor) return;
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
  }, [activeSpace.id, activeScanJob?.id, demo, view, todaySurface, todayEdition, navigationIssue, workspaceReady, workspaceLoadFailed, monitorLoadFailed, modelConnectionState, monitoring, monitor]);

  const openSourceSettings = () => {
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
    setSavingPreferences(true);
    let stopPolling: (() => void) | null = null;
    try {
      const response = await fetch("/api/monitor", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, priorityVenues: venueDraft !== openedVenueDraft.current ? priorityVenues : undefined, trackedAuthors, explorationMode: explorationDraft, reset, rescan }),
      });
      const data = await response.json() as { monitor?: MonitorState };
      if (!response.ok || !data.monitor) throw new Error("preference update failed");
      setMonitor(data.monitor);
      setVenueDraft((data.monitor.preferences?.priorityVenues || []).join("\n"));
      setAuthorDraft((data.monitor.preferences?.trackedAuthors || []).join("\n"));
      setSourceSettingsOpen(false);
      setToast({ tone: "success", message: reset ? (locale === "zh" ? "已恢复默认关注来源" : "Default sources restored") : t.sourcesSaved });
      if (!rescan) return;
      setMonitorRequest("manual");
      stopPolling = startMonitorPolling(activeSpace.id, setMonitor);
      const scanResponse = await fetch("/api/monitor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trigger: "manual", action: "start" }),
      });
      const scanData = await scanResponse.json() as { monitor?: MonitorState };
      if (scanData.monitor) {
        setMonitor(scanData.monitor);
        if (scanData.monitor.leaseOwner !== false && !scanData.monitor.alreadyRunning
          && !["ready", "error"].includes(scanData.monitor.status)) {
          await advanceMonitorPipeline(activeSpace.id, scanData.monitor, setMonitor);
        } else if (!["ready", "error"].includes(scanData.monitor.status)) {
          stopPolling?.();
          stopPolling = null;
          await followMonitorPipeline(activeSpace.id, scanData.monitor, setMonitor);
        }
      }
    } catch {
      setToast(locale === "zh" ? "来源设置未能完成，请重试" : "Source settings could not be updated; retry");
    } finally {
      stopPolling?.();
      if (rescan) setMonitorRequest(current=>current==="manual"?null:current);
      setSavingPreferences(false);
    }
  };

  const markNotificationsRead = async (notification?: ResearchNotification) => {
    if (!monitor || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    const readAt = new Date().toISOString();
    setMonitor((current) => current ? {
      ...current,
      notifications: (current.notifications || []).map((item) => !notification || item.id === notification.id ? { ...item, readAt: item.readAt || readAt } : item),
      unreadNotificationCount: notification ? Math.max(0, (current.unreadNotificationCount || 0) - (notification.readAt ? 0 : 1)) : 0,
    } : current);
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, notificationId: notification?.id, readAll: !notification }),
      });
      const data = await response.json() as { notifications?: ResearchNotification[]; unreadCount?: number };
      if (response.ok && data.notifications) setMonitor((current) => current ? {
        ...current, notifications: data.notifications, unreadNotificationCount: data.unreadCount || 0,
      } : current);
    } catch {
      // The next monitor refresh restores the authoritative notification state.
    }
  };

  const openResearchNotification = (notification: ResearchNotification) => {
    void markNotificationsRead(notification);
    const target = (["today", "threads", "library", "memory"] as View[]).includes(notification.actionView as View)
      ? notification.actionView as View : "today";
    if (target === "library") { setLibraryFilter("inbox"); setLibraryStageFilter("all"); setInboxFilter("all");setLibraryPageNumber(1);navigate(target,undefined,{libraryFilter:'inbox',libraryStage:undefined,libraryInbox:undefined,libraryPage:undefined});return; }
    navigate(target);
  };

  const saveFeedback = (paper: MonitorPaper, kind: "save" | "relevant" | "not_relevant" | "later", reasonCode?: string, note = "", forcedValue?: boolean) => {
    const spaceId = activeSpace.id;
    const key = spaceId + ":" + paper.id;
    const currentSaved = saved[key] ?? paper.saved;
    const value = forcedValue ?? (kind === "save" ? !currentSaved : true);
    const nextState=kind==='later'&&value?'snoozed':paperUserStateView({...paper,readingStatus:reasonCode==='duplicate_known'?'mastered':paper.readingStatus,saved:kind==='not_relevant'&&value?false:kind==='save'?value:currentSaved,feedback:kind==='relevant'||kind==='not_relevant'?(value?kind:null):paper.feedback,snoozedUntil:null});
    if (feedbackSaving.current) return;
    feedbackSaving.current = true;
    setFeedbackBusy(true);
    setFeedbackReceipt(current => forcedValue === false && current ? {...current,error:undefined} : null);
    setToast(locale === "zh" ? "正在保存反馈…" : "Saving feedback…");
    void (async () => {
      try {
        const response = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ spaceId, paperId: paper.id, kind, value, reasonCode, note }),
        });
        const result = await response.json().catch(() => ({})) as {
          effect?: { zh?: string; en?: string };
          routeEvidence?: FeedbackRouteEvidence | null;
        };
        if (!response.ok) throw new Error("feedback save failed");
        if (paperNetworkSpaceRef.current !== spaceId) return;
        setLibraryRevision(n=>n+1);
        if (kind === "save") setSaved((current) => ({ ...current, [key]: value }));
        if (kind === "not_relevant" && value) setSaved((current) => ({ ...current, [key]: false }));
        const updatePaper = (item: MonitorPaper): MonitorPaper => item.id !== paper.id ? item : {
            ...item,
            userState: nextState,
            readingStatus: reasonCode === "duplicate_known" ? "mastered" : item.readingStatus,
            saved: kind === "not_relevant" && value ? false : kind === "save" ? value : item.saved,
            feedback: kind === "relevant" || kind === "not_relevant" ? (value ? kind : null) : item.feedback,
            snoozedUntil: kind === "later" && value ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString() : null,
          };
        const taskUpdate=updatePaper(paper);
        taskBriefState.patchPaper(paper.id,{feedback:taskUpdate.feedback,saved:taskUpdate.saved,readingStatus:taskUpdate.readingStatus,snoozed:nextState==='snoozed'});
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
        setToast(feedbackEffectCopy(kind, value, reasonCode, locale));
        const authoritativeEffect = locale === "zh" ? result.effect?.zh : result.effect?.en;
        if (authoritativeEffect) setToast(authoritativeEffect);
        setFeedbackReceipt(value && kind !== "later" ? {spaceId,title:paper.title,paper:{...paper,saved:kind === "not_relevant" ? false : kind === "save" ? value : paper.saved,feedback:kind === "relevant" || kind === "not_relevant" ? kind : paper.feedback},kind,effect:authoritativeEffect || feedbackEffectCopy(kind,value,reasonCode,locale)} : null);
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
    const kind = paper.userState === "dismissed" ? "not_relevant" : paper.feedback === "relevant" ? "relevant" : "save";
    saveFeedback(paper, kind, undefined, "", false);
  };

  const updateReadingProgress = async (paper: MonitorPaper, status: MonitorPaper["readingStatus"], note = paper.readingNote || "", analyze = false) => {
    if (readingWriteRef.current) return;
    const write = {};
    readingWriteRef.current = write;
    const spaceId = activeSpace.id;
    const isCurrent = () => readingWriteRef.current === write && paperNetworkSpaceRef.current === spaceId;
    setReadingSaving(true);
    setNoteSaveError("");
    const updatePaper = (item: MonitorPaper): MonitorPaper => item.id === paper.id ? { ...item, readingStatus: status, readingNote: note,userState:paperUserStateView({...item,readingStatus:status}) } : item;
    const noteChanged = note.trim().slice(0, 3000) !== (paper.readingNote || "");
    if (analyze) setReadingMemoryAnalyzing(true);
    try {
      const response = await fetch("/api/library", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId, paperId: paper.id, status, note, analyze }),
      });
      if (!response.ok) throw new Error("reading progress update failed");
      const result = await response.json() as { memoryAnalysis?: { status?: string } | null };
      if (!isCurrent()) return;
      setLibraryRevision(n=>n+1);
      taskBriefState.patchPaper(paper.id,{readingStatus:status});
      clearSessionDraft(sessionDraftKey(user.userId, spaceId, `note:${paper.id}`), note);
      setSavedReadingId(`${spaceId}:${paper.id}`);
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
      if (analyze) {
        const refreshed = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}`).catch(() => null);
        const data = refreshed?.ok ? await refreshed.json().catch(() => null) as { monitor?: MonitorState } | null : null;
        if (!isCurrent()) return;
        if (data?.monitor) setMonitor(data.monitor);
        setToast(result.memoryAnalysis?.status === "ready"
          ? (locale === "zh" ? "阅读笔记已由 Pi 沉淀到研究记忆" : "Pi added this note to research memory")
          : result.memoryAnalysis?.status === "needs_more_context"
            ? (locale === "zh" ? "笔记已保存；再写具体一些后即可让 Pi 沉淀" : "Note saved; add more detail for Pi to synthesize it")
            : (locale === "zh" ? "笔记已保存，智能沉淀暂未完成" : "Note saved; memory synthesis is pending"));
      } else {
        setToast(locale === "zh" ? `阅读记录已保存 · ${readingStatusLabel(status, locale)}` : `Reading status updated to ${readingStatusLabel(status, locale)}`);
        if (demo || noteChanged || status!==paper.readingStatus) {
          const refreshed = await fetch('/api/monitor?spaceId=' + encodeURIComponent(spaceId)).catch(() => null);
          const data = refreshed?.ok ? await refreshed.json().catch(() => null) as {monitor?:MonitorState} | null : null;
          if (data?.monitor && isCurrent()) setMonitor(data.monitor);
        }
      }
    } catch {
      if (!isCurrent()) return;
      setNoteSaveError(locale === "zh" ? "保存失败，输入仍保留。请重试。" : "Save failed. Your input is preserved. Retry.");
    } finally {
      if (isCurrent()) {
        readingWriteRef.current = null;
        setReadingSaving(false);
        if (analyze) setReadingMemoryAnalyzing(false);
      }
    }
  };

  const openMonitorPaper = (paper: MonitorPaper, returnView: View = view === "learn" ? "learn" : view === "library" ? "library" : "today", readingFocus?: string, researchTrackId?:string) => {
    const openedPaper = { ...paper, openedAt: new Date().toISOString(), userState: paper.userState === "unseen" ? "seen" as const : paper.userState };
    setPaperReturnView(returnView);
    setWorkbookPaperFocus(readingFocus||'');
    setNoteSaveError(""); setNoteDraftUnavailable(false);
    setSelectedMonitorPaper(openedPaper);
    setPaperNoteDraft(paper.readingNote || "");
    setMonitor((current) => {
      if (!current) return current;
      const updatePaper = (item: MonitorPaper): MonitorPaper => item.id === paper.id ? openedPaper : item;
      const historyPapers = (current.historyPapers || current.papers).map(updatePaper);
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
      if (!paper) {
        const response = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}&paperId=${encodeURIComponent(paperId)}`);
        if (!response.ok) throw new Error("paper unavailable");
        const data = await response.json() as { monitor?: MonitorState };
        paper = data.monitor?.historyPapers?.find((item) => item.id === paperId);
      }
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
        const response = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}&paperId=${encodeURIComponent(paperId)}`, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error("paper unavailable");
        const data = await response.json() as { monitor?: MonitorState };
        paper = data.monitor?.historyPapers?.find(item => item.id === (data.monitor?.resolvedPaperId||paperId));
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
      const response=await fetch('/api/research-workbook?'+new URLSearchParams({spaceId,trackId:location.track,selection:'1',focus:workbookPaperFocus,paperId}),{signal:AbortSignal.timeout(20000)});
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
      if (!paper) {
        const response = await fetch(`/api/monitor?spaceId=${encodeURIComponent(spaceId)}&paperId=${encodeURIComponent(source.id)}`);
        if (!response.ok) throw new Error("paper unavailable");
        const data = await response.json() as { monitor?: MonitorState };
        paper = data.monitor?.historyPapers?.find(p => p.id === source.id);
      }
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
      if (paperNetworkSpaceRef.current === spaceId) setToast(locale === "zh" ? "路线暂未更新，请稍后重试" : "Routes could not be updated. Try again.");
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

  const askAboutResearchRoute = (thread: ResearchTrack, focus: "assessment" | "gap" | "agenda" = "assessment") => {
    askRequest.current++;
    setAsking(false);
    setAskContext({trackId:thread.id});
    setAskError("");
    setAnswer("");
    const title = locale === "zh" ? thread.titleZh : thread.titleEn;
    const focusPrompt = focus === "gap"
      ? (locale === "zh" ? `请基于当前真实论文，分析“${title}”的证据缺口，解释还缺什么证据，并给出下一步可核验的检索和阅读建议。` : `Using the current real papers, analyze the evidence gap in “${title}” and propose a verifiable next search and reading plan.`)
      : focus === "agenda"
        ? (locale === "zh" ? `请把“${title}”当前的关键机会、观察信号和证据缺口拆成一个可执行的研究议程，并明确每一步应核对哪些论文证据。` : `Turn the current opportunity, watch signal, and evidence gap for “${title}” into an actionable research agenda with paper evidence to verify at every step.`)
        : (locale === "zh" ? `请基于“${title}”路线中的真实论文解释当前判断、关键机会和主要不确定性，并明确区分已确认纳入的论文、路线参考材料与已完成书目和摘要证据核对的推荐。` : `Explain the current assessment, key opportunity, and main uncertainty for “${title}” using its real papers, separating confirmed route papers, route reference material, and recommendations that passed bibliographic and abstract evidence checks.`);
    setQuestion(focusPrompt);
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
      setToast(locale === "zh" ? "方向定位暂时无法保存" : "Could not save the direction role");
    } finally {
      setMapAction(null);
    }
  };

  const setResearchDirectionMonitoring = async (thread: ResearchTrack, monitoringStatus: "active" | "paused") => {
    if (mapAction) return;
    setMapAction(`monitoring:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, monitoringStatus }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "monitoring status update failed");
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
      setToast(monitoringStatus === "paused"
        ? (locale === "zh" ? "已暂停新的自动发现；历史、候选、推荐和阅读记录全部保留" : "New automatic discovery is paused; history, candidates, recommendations, and reading records remain")
        : (locale === "zh" ? "路线已恢复，将从下一轮继续自动发现" : "The route is active again and will rejoin automatic discovery next cycle"));
    } catch {
      setToast(locale === "zh" ? "路线运行状态暂时无法保存" : "Could not save the route monitoring status");
    } finally {
      setMapAction(null);
    }
  };

  const proposeResearchRouteEvolution = async (thread: ResearchTrack) => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`evolution-propose:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, trackId: thread.id, action: "propose-evolution" }),
      });
      const data = await response.json() as ResearchMapState & { error?: string };
      if (!response.ok) throw new Error(data.error || "route evolution proposal failed");
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
      setToast(locale === "zh" ? "路线演化提案已生成；确认前不会改变正式路线" : "Route evolution proposal created; the formal route is unchanged until confirmation");
    } catch (error) {
      setToast(error instanceof Error ? error.message : (locale === "zh" ? "当前证据还无法形成可靠的路线变化" : "The current evidence cannot support a reliable route change yet"));
    } finally {
      setMapAction(null);
    }
  };

  const decideResearchRouteEvolution = async (thread: ResearchTrack, revisionId: string, decision: "confirm" | "dismiss") => {
    if (mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`evolution-${decision}:${revisionId}`);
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
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || null);
      setToast(decision === "confirm"
        ? (locale === "zh" ? "正式路线已更新为新版本；下一轮发现将使用新的路线定义" : "The formal route is now on the new version; future discovery will use it")
        : (locale === "zh" ? "提案已驳回并保留在版本历史中" : "Proposal dismissed and retained in version history"));
    } catch (error) {
      setToast(error instanceof Error ? error.message : (locale === "zh" ? "路线版本决策暂时无法保存" : "Could not save the route version decision"));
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

  const expandResearchTrack = async (thread: ResearchTrack) => {
    if (thread.monitoringStatus === "paused" || mapAction || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(thread.id);
    const isInitialFill = ["queued", "retryable", "empty", "failed"].includes(thread.buildStatus);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, action: isInitialFill ? "hydrate" : "expand", trackId: thread.id, force: ["empty", "failed"].includes(thread.buildStatus) }),
      });
      const data = await response.json() as ResearchMapState & { reviewQueuedCount?: number; error?: string };
      if (!response.ok) throw new Error(data.error || "expand failed");
      setResearchMap(data);
      const updated = data.tracks.find((item) => item.id === thread.id) || null;
      setSelectedThread(updated);
      setToast(locale === "zh"
        ? (data.reviewQueuedCount ? `已找到 ${data.reviewQueuedCount} 篇候选，将在下一次质量评估中审阅` : "本轮没有新的候选进入质量队列，探索位置已保存")
        : (data.reviewQueuedCount ? `${data.reviewQueuedCount} candidates will be reviewed in the next quality pass` : "No new candidate entered the quality queue; the exploration position was saved"));
    } catch {
      setToast(locale === "zh" ? "继续挖掘失败，请稍后重试" : "Could not continue mining this direction");
    } finally {
      setMapAction(null);
    }
  };

  const scanResearchRouteSignal = async (thread: ResearchTrack, origin: "gap" | "problem") => {
    const hasQuery = origin === "problem"
      ? Boolean(researchProblemState?.assessment?.nextSearchQuery && !researchProblemState.assessment.stale)
      : Boolean((researchSynthesis && selectedThread?.id === thread.id ? researchSynthesis.nextSearchQuery : "") || thread.intelligence?.nextSearchQuery);
    if (thread.monitoringStatus === "paused" || mapAction || !hasQuery
      || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setMapAction(`${origin}:${thread.id}`);
    try {
      const response = await fetch("/api/research-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spaceId: activeSpace.id, action: origin === "problem" ? "expand-problem" : "expand-gap", trackId: thread.id }),
      });
      const data = await response.json() as ResearchMapState & {
        reviewQueuedCount?: number;
        routeBuildDegraded?: boolean;
        routeSourceStatuses?: Array<{ source: string; status: string; error?: string }>;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || `${origin} expansion failed`);
      setResearchMap(data);
      setSelectedThread(data.tracks.find((item) => item.id === thread.id) || thread);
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
      setToast(origin === "problem"
        ? (locale === "zh" ? "研究问题扫描暂时未完成，请先保留当前研判" : "The research-problem scan could not finish; the assessment remains saved")
        : (locale === "zh" ? "证据缺口扫描暂时未完成，请稍后重试" : "The evidence-gap scan could not finish just now"));
    } finally {
      setMapAction(null);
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
      setToast(locale === "zh" ? "方向研判暂时无法更新" : "The direction assessment could not be refreshed");
    } finally {
      setMapAction(null);
    }
  };

  const refreshResearchSynthesis = async (thread: ResearchTrack) => {
    if (researchSynthesisLoading || activeSpace.id.startsWith("space-") || activeSpace.id.startsWith("local-")) return;
    setResearchSynthesisLoading(true);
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
      setToast(locale === "zh" ? "Pi 已按最新证据重建跨论文综合" : "Pi rebuilt the cross-paper synthesis from current evidence");
    } catch (error) {
      setResearchSynthesisError(error instanceof Error ? error.message : "synthesis unavailable");
      setToast(locale === "zh" ? "跨论文综合暂时无法更新，已有研判仍可使用" : "The synthesis could not refresh; the saved assessment remains available");
    } finally {
      setResearchSynthesisLoading(false);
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
      setToast(locale === "zh" ? "研究行动暂时无法更新" : "The research action could not be updated");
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
      setToast(locale === "zh" ? "学习进度暂时无法保存" : "Could not save learning progress");
    } finally {
      if (learningRequestRef.current === requestId && paperNetworkSpaceRef.current === spaceId) setLearningAction(null);
    }
  };

  const paperReadingFocus = locale === "zh" ? selectedMonitorPaper?.readingFocusZh : selectedMonitorPaper?.readingFocusEn;
  const paperLimits = locale === "zh" ? selectedMonitorPaper?.limitationsZh : selectedMonitorPaper?.limitationsEn;
  const overviewParagraph=paperOverview(selectedMonitorPaper,locale);
  const paperFigureSource = editorialPaperFigure(selectedMonitorPaper?.doi, selectedMonitorPaper?.url);
  const todayPaperFigure = (paper:MonitorPaper,thumbnail=false) =>
    <PaperFigure key={activeSpace.id+":"+paper.id} spaceId={activeSpace.id} paperId={paper.id} demo={demo} locale={locale} defer thumbnail={thumbnail}
      savedCover={monitor?.todayCovers?.[paper.id]} initial={editorialPaperFigure(paper.doi,paper.url)} originalUrl={/^https?:\/\//i.test(paper.url)?paper.url:undefined}/>;
  const unreadRecommendations = todaySurface==="home"&&!todayEdition&&additionalTodayPapers.length>0 ? <section id="today-unread-reading" className="v2-today-more pi-unread-recommendations" aria-labelledby="today-unread-reading-title">
    <header className="pi-unread-heading"><h3 id="today-unread-reading-title">{locale === "zh" ? "其他未读推荐" : "Other unread recommendations"}</h3><span>{additionalTodayPapers.length} {locale === "zh" ? "篇" : "papers"}</span></header>
    <div className="pi-reading-list">{additionalTodayPapers.map((paper) => {
      const reason = locale === "zh" ? paper.whyReadZh : paper.whyReadEn;
      return <article key={paper.id} className="pi-recommendation-row" data-paper-impression={paper.id}>
        <div>
          <div className="pi-reading-meta"><span>{recommendationTierLabel(paper.recommendationTier || "browse", locale)}</span><span>{paper.readMinutes || 15} min</span>{paper.recommendedAt && <span>{locale === "zh" ? "推荐于 " : "Recommended "}{formatPaperDate(paper.recommendedAt, locale)}</span>}</div>
          <h3><button type="button" onClick={() => openMonitorPaper(paper)}><MathText inline>{paper.title}</MathText> <span aria-hidden="true">→</span></button></h3>
          <p className="pi-reading-bibliography">{[paper.authors,paper.venue,paper.publishedAt&&formatPaperDate(paper.publishedAt,locale)].filter(Boolean).join(" · ")}</p>
          {reason && <p className="pi-reading-reason"><MathText inline>{reason}</MathText></p>}
        </div>
        {todayPaperFigure(paper,true)}
        <footer>
          <RecommendationSources paper={paper} locale={locale}>
            <RecommendationMemoryLink locale={locale} example={demo ? paper.demoReadingContext : null} onPaper={id => void openRoutePaper(id, "today")} onMemory={() => void openRecommendationMemory()} />
          </RecommendationSources>
        </footer>
      </article>;
    })}</div>
  </section> : null;
  const paperSourceUrl = paperFigureSource?.sourceNote === "public_pdf" ? paperFigureSource.sourceUrl
    : /^https?:\/\//i.test(selectedMonitorPaper?.url || "") ? selectedMonitorPaper?.url
    : selectedMonitorPaper?.doi ? "https://doi.org/" + selectedMonitorPaper.doi : undefined;
  const paperWhyRead = (locale === "zh" ? selectedMonitorPaper?.whyReadZh : selectedMonitorPaper?.whyReadEn)?.trim();
  const paperProblemImpact = selectedMonitorPaper?.researchProblemId
    ? (locale === "zh" ? selectedMonitorPaper.researchProblemImpactZh : selectedMonitorPaper.researchProblemImpactEn)?.trim() : "";
  const paperDecision = selectedMonitorPaper?.researchProblemId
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
    if (checkingModel) return;
    setCheckingModel(true);
    setModelConnectionState("checking");
    setModelSettingsError("");
    try {
      const { response, data } = await modelSettingsRequest("/api/model-settings?verify=1");
      if (!response.ok) throw new Error(data.error || "model status unavailable");
      setModelConnectionState(data.configured ? "connected" : "unconfigured");
      setConnectedModel(data.model || null);
      if (data.provider) {
        setConnectedProvider(data.provider);
        setModelDraftProvider(data.provider);
      }
      if (data.model) setModelDraftName(data.model);
      setModelDraftBaseUrl(data.baseUrl || "");
      setModelDraftVerifier(data.verifierModel || "");
      setIndependentVerificationActive(Boolean(data.independentVerification));
      setModelCredentialSource(data.source || null);
      setToast(data.configured
        ? (locale === "zh" ? `${data.model || "模型"} 已连接` : `${data.model || "Model"} is connected`)
        : (locale === "zh" ? "当前浏览器还没有可用的 API Key" : "This browser does not have a usable API key yet"));
    } catch (error) {
      const problem = modelConnectionProblemCopy(modelConnectionFailureState(error), locale);
      const message = problem ? `${problem.title}。${problem.detail}` : (locale === "zh" ? "模型认证失败，请重新检测或更换 Key。" : "Model authentication failed. Check again or replace the key.");
      setModelConnectionState(modelConnectionFailureState(error));
      setModelSettingsError(message);
    } finally {
      setCheckingModel(false);
    }
  };

  const changeModelDraftProvider = (provider: ModelProvider) => {
    setModelDraftProvider(provider);
    setModelDraftName(DEFAULT_PROVIDER_MODELS[provider]);
    setModelDraftBaseUrl(provider === "ollama" ? "http://127.0.0.1:11434/v1" : "");
    setModelSettingsError("");
  };

  const saveModelCredential = async () => {
    const apiKey = modelApiKey.trim();
    if ((modelDraftProvider !== "ollama" && !apiKey) || checkingModel) return;
    setCheckingModel(true);
    setModelConnectionState("checking");
    setModelSettingsError("");
    try {
      const payload: Record<string, string> = { apiKey };
      if (modelDraftProvider !== "deepseek" || modelDraftName.trim() !== DEFAULT_PROVIDER_MODELS.deepseek || modelDraftBaseUrl.trim() || modelDraftVerifier.trim()) {
        payload.provider = modelDraftProvider;
        if (modelDraftName.trim()) payload.model = modelDraftName.trim();
        if (modelDraftBaseUrl.trim()) payload.baseUrl = modelDraftBaseUrl.trim();
        if (modelDraftVerifier.trim()) payload.verifierModel = modelDraftVerifier.trim();
      }
      const { response, data } = await modelSettingsRequest("/api/model-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(data.error || "Model connection failed");
      setModelConnectionState("connected");
      setConnectedProvider(data.provider || modelDraftProvider);
      setConnectedModel(data.model || modelDraftName || "deepseek-flash");
      setIndependentVerificationActive(Boolean(data.independentVerification));
      setModelCredentialSource("browser");
      setModelApiKey("");
      setToast(locale === "zh" ? "模型连接已验证并保存到当前浏览器" : "Model connection verified and saved in this browser");
    } catch (error) {
      setModelConnectionState(modelConnectionFailureState(error));
      const problem = modelConnectionProblemCopy(modelConnectionFailureState(error), locale);
      setModelSettingsError(problem ? `${problem.title}。${problem.detail}` : (locale === "zh" ? "模型认证失败，请检查输入的配置。" : "Model authentication failed. Check the entered settings."));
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
      setConnectedProvider("deepseek");
      setModelDraftProvider("deepseek");
      setModelDraftName(DEFAULT_PROVIDER_MODELS.deepseek);
      setModelDraftBaseUrl("");
      setModelDraftVerifier("");
      setIndependentVerificationActive(false);
      const { response: statusResponse, data: status } = await modelSettingsRequest("/api/model-settings?verify=1");
      if (!statusResponse.ok) throw new Error(status.error || "model status unavailable");
      setModelConnectionState(status.configured ? "connected" : "unconfigured");
      setConnectedModel(status.model || null);
      if (status.provider) setConnectedProvider(status.provider);
      setIndependentVerificationActive(Boolean(status.independentVerification));
      setModelCredentialSource(status.source || null);
      setToast(locale === "zh" ? "当前浏览器保存的 API Key 已删除" : "The browser-stored API key was removed");
    } catch (error) {
      setModelConnectionState(modelConnectionFailureState(error));
      const problem = modelConnectionProblemCopy(modelConnectionFailureState(error), locale);
      setModelSettingsError(problem ? `${problem.title}。${problem.detail}` : (locale === "zh" ? "模型认证失败，请检查配置。" : "Model authentication failed. Check your settings."));
    } finally {
      setCheckingModel(false);
    }
  };

  const modelConnectionCopy = modelConnectionProblemCopy(modelConnectionState, locale) || (modelConnectionState === "connected"
    ? { title: t.connected, detail: modelDisplayName(connectedModel), modal: locale === "zh" ? "已验证" : "Verified" }
    : modelConnectionState === "checking"
      ? { title: locale === "zh" ? "AI 模型待检测" : "AI model check pending", detail: checkingModel ? (locale === "zh" ? "正在验证当前 Key" : "Verifying the current key") : (locale === "zh" ? "正在确认连接可用性" : "Confirming availability"), modal: checkingModel ? (locale === "zh" ? "检测中" : "Checking") : (locale === "zh" ? "待检测" : "Check pending") }
      : modelConnectionState === "invalid"
        ? { title: locale === "zh" ? "AI 模型认证失败" : "AI model authentication failed", detail: locale === "zh" ? "打开重新检测或更换 Key" : "Open to check or replace key", modal: locale === "zh" ? "认证失败" : "Authentication failed" }
        : { title: t.setupRequired, detail: locale === "zh" ? "打开配置" : "Open setup", modal: locale === "zh" ? "尚未连接" : "Not connected" });
  const credentialFailureRecovered = Boolean(modelConnectionState === "connected" && monitor?.status === "error" && isModelCredentialFailure(failedScanError));
  const closeModelSettings = () => {
    setModelSettingsOpen(false);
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
  const activeDialogKind = askVisible ? "ask" : importOpen ? "import" : feedbackPrompt ? "feedback" : modelSettingsOpen ? "model" : sourceSettingsOpen ? "sources" : spaceDialog ? "space" : mobileNav ? "mobile" : null;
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

  const link=typeof window==="undefined"?null:readWorkspaceLocation(window.location.hash);
  const recoveryHash=!demo&&link?.view==="today"&&link.space?workspaceHash(link):"";
  const linkedSpace=navigationIssue==="space"?spaces.find(space=>space.id===requestedLocation?.space):undefined;
  return {
    activeLearningError,
    activeLearningLoading,
    activeLearningPathDirectionMismatch,
    activeLearningState,
    activeLearningStep,
    activeLearningTargetTrack,
    activeNav,
    activeResearchTask,
    activeScanJob,
    activeSpace,
    activeSpaceSupportsLearning,
    activityGroups,
    addMaterialFiles,
    addMultiNetworkOrigin,
    allNetworkPaperNodes,
    analysisBudgetBlocked,
    analyzeResearchImport,
    analyzingImport,
    answer,
    answerEvidenceDepth,
    answerFullTextAnchors,
    answerMode,
    answerModel,
    answerProvider,
    askAboutMonitorPaper,
    askAboutNetworkPaper,
    askAboutResearchRoute,
    askContext,
    askError,
    askVisible,
    asking,
    assessResearchProblem,
    attachCurrentAskContext,
    authorDraft,
    backgroundAutomationDeferred,
    baseScanPhase,
    briefingPick,
    canResumeActiveScan,
    changeMemoryLocation,
    changeNetworkFocus,
    changeNetworkMode,
    changeNetworkScope,
    changePaperPanel,
    changeRouteListFilter,
    changeSpaceList,
    checkingModel,
    chooseFeedbackReason,
    closeModelSettings,
    collectFromLibrary,
    collectionSave,
    compactScanAvailable,
    compareFromReading,
    comparisonPractice,
    confirmResearchProblem,
    confirmedProfile,
    connectedModel,
    connectedProvider,
    independentVerificationActive,
    modelDraftProvider,
    modelDraftName,
    modelDraftBaseUrl,
    modelDraftVerifier,
    changeModelDraftProvider,
    setModelDraftName,
    setModelDraftBaseUrl,
    setModelDraftVerifier,
    creatingSpace,
    credentialFailureRecovered,
    curateResearchTrackPaperNode,
    currentGraphTask,
    currentLearningStep,
    dailyBriefPapers,
    dailySignals,
    decideResearchNetworkCandidate,
    decideResearchRouteEvolution,
    deletedSpaces,
    demo,
    discoveryBrief,
    discoveryBriefOverview,
    displayScanElapsedSeconds,
    draftResearchProblem,
    editImportAnalysis,
    editPaperNote,
    editionPublishedAt,
    effectiveNetworkOriginCanonicalIds,
    effectiveNetworkOriginIds,
    effectiveNetworkOriginNodes,
    effectiveScanStatus,
    eligibleNetworkPaperNodes,
    excludedReadingIds,
    executeResearchProblemAction,
    expandResearchNetwork,
    expandResearchTrack,
    explicitNetworkOriginNodes,
    explorationDraft,
    exploreRoutePaper,
    externalResearchNetworkEdges,
    failedScanError,
    failedScanJob,
    feedbackBusy,
    feedbackNote,
    feedbackPrompt,
    feedbackReceipt,
    fileInputRef,
    focusRouteGraphPaper,
    folderInputRef,
    generateLearningPath,
    generateResearchNetworkFrom,
    graphCompareTrack,
    graphComparisonSelection,
    graphDeskOrigin,
    graphDeskOrigins,
    graphDeskPapers,
    graphDetailsOpen,
    graphReturnView,
    graphSurface,
    handleRouteAttention,
    hasPublishedTodayBrief,
    healthyCoverageCount,
    historyPapers,
    importDraft,
    importFiles,
    importOpen,
    importSourceKind,
    learningAction,
    learningBrowseScope,
    learningPlannerOpen,
    learningScopeDirty,
    learningTarget,
    learningTargetTrackId,
    learningTask,
    libraryCollection,
    libraryComparisonTrackId,
    libraryCounts,
    libraryFilter,
    libraryGraphPaperId,
    libraryPage,
    libraryPapers,
    librarySearch,
    librarySelection,
    librarySort,
    libraryStageFilter,
    libraryTag,
    libraryTotal,
    libraryViewState,
    linkedSpace,
    locale,
    manualCooldownBlocked,
    mapAction,
    mapLoading,
    mapReadIssue,
    mapReadSpaceId,
    markNotificationsRead,
    materialLocation,
    memoryRouteError,
    memorySection,
    memoryView,
    mobileNav,
    modelApiKey,
    modelConnectionCopy,
    modelConnectionState,
    modelCredentialSource,
    modelSettingsError,
    modelSettingsOpen,
    monitor,
    monitorLoadFailed,
    monitorReadNotice,
    monitorReadyLabel,
    monitoring,
    moreReadingCount,
    multiOriginIntent,
    navItems,
    navigate,
    navigatePrimary,
    navigationIssue,
    navigationScroll,
    networkDiscoveryNodes,
    networkDiscoveryNodesByTab,
    newSpace,
    nextReadingId,
    noteDraftKey,
    noteDraftUnavailable,
    noteSaveError,
    notificationsExpanded,
    openContextualAsk,
    openLearningResource,
    openLibraryForExploration,
    openMonitorPaper,
    openRecommendationMemory,
    openResearchImport,
    openResearchNotification,
    openResearchQuestion,
    openRouteLearningPath,
    openRoutePaper,
    openSourceSettings,
    openThread,
    openTodaySurface,
    openWorkbook,
    openWorkbookPaper,
    openingLearningResourceId,
    operationsMaxCandidates,
    organizeResearchRoutes,
    overviewParagraph,
    paperActions,
    paperDecision,
    paperDiscoveryLabels,
    paperDiscoveryTab,
    paperFigureSource,
    paperLimits,
    paperNetworkBuildPhase,
    paperNetworkContext,
    paperNetworkLoading,
    paperNetworkMode,
    paperNetworkNavigation,
    paperNetworkScope,
    paperNetworkSpaceRef,
    paperNetworkTrackId,
    paperNoteDraft,
    paperPanel,
    paperProblemImpact,
    paperQuestions,
    paperReadingFocus,
    paperReturnView,
    paperRouteImpact,
    paperSearchHorizon,
    paperSourceUrl,
    paperWhyRead,
    parsingMaterials,
    pastedMaterial,
    pendingActionNotifications,
    proposeResearchRouteEvolution,
    question,
    readableLearningStep,
    readingComparisonBusy,
    readingMemoryAnalyzing,
    readingQueueKey,
    readingSaving,
    recordMapPaperOpen,
    recordPaperEngagement,
    recoveryHash,
    refreshDirectionIntelligence,
    refreshModelStatus,
    refreshOpenedPaperReview,
    refreshPaperNetwork,
    refreshResearchSynthesis,
    remainingBrief,
    rememberCurrentLocation,
    rememberVersion,
    removeBrowserModelCredential,
    removeNetworkOrigin,
    requestLocationRestore,
    requestPaperDecision,
    requestedLocation,
    researchMap,
    researchMapMode,
    researchNetworkDecisions,
    researchNetworkError,
    researchNetworkIsPartial,
    researchNetworkLoading,
    researchNetworkResponse,
    researchProblemAction,
    researchProblemError,
    researchProblemLoading,
    researchProblemState,
    researchRouteTab,
    researchSynthesis,
    researchSynthesisError,
    researchSynthesisLoading,
    resetResearchNetworkExpansion,
    restoredOldScan,
    resumeAfterModelConnection,
    resumeAvailable,
    resumePaper,
    resumeRouteComparison,
    returnFromWorkbook,
    returnPaperToInbox,
    routeAttention,
    routeAttentionTrack,
    routeBrowseTrack,
    routeComparison,
    routeFocus,
    routeLearningOrigin,
    routeMaterialRelationIds,
    routeMaterialsKey,
    routeSelection,
    routeSelectionTrackId,
    routeStructureAction,
    runFunnel,
    runManualMonitor,
    safetyConfirmed,
    saveFeedback,
    saveImportDecision,
    saveLibraryCollection,
    saveModelCredential,
    saveSourceSettings,
    saved,
    savedReadingId,
    savedRouteJudgment,
    savingImport,
    savingPreferences,
    scanHorizonStats,
    scanIsActive,
    scanPhase,
    scanProgress,
    scanProgressLabel,
    scanResearchProblemGap,
    scanResearchRouteGap,
    scanTrigger,
    selectMemorySection,
    selectedModeNetworkRelations,
    selectedMonitorPaper,
    selectedNetworkNode,
    selectedNetworkPaperId,
    selectedRouteQuery,
    selectedThread,
    selectedThreadChanges,
    selectedVerifiableOneHopCount,
    setAskContext,
    setAskError,
    setAskOpen,
    setAuthorDraft,
    setComparisonPractice,
    setExplorationDraft,
    setFeaturedReadings,
    setFeedbackNote,
    setFeedbackPrompt,
    setFeedbackReceipt,
    setGraphDetailsOpen,
    setGraphReturnView,
    setGraphSurface,
    setImportFiles,
    setImportOpen,
    setImportSourceKind,
    setInboxFilter,
    setLearningBrowseSelection,
    setLearningPlannerOpen,
    setLearningReloadNonce,
    setLibraryComparisonScope,
    setLibraryFilter,
    setLibraryGraphPaperId,
    setLibraryPageNumber,
    setLibraryRevision,
    setLibrarySearch,
    setLibrarySort,
    setLibraryStageFilter,
    setLibraryTag,
    setLibraryViewState,
    setLibraryVisibleCount,
    setLocale,
    setMapReadRevision,
    setMaterialLocation,
    setMemoryRouteRetry,
    setMobileNav,
    setModelApiKey,
    setModelSettingsError,
    setModelSettingsOpen,
    setMultiOriginIntent,
    setNewSpace,
    setNotificationsExpanded,
    setPaperDiscoveryTab,
    setPaperNetworkMode,
    setPaperNetworkOriginCanonicalIds,
    setPastedMaterial,
    setQuestion,
    setQuestionReadingIds,
    setResearchDirectionMonitoring,
    setResearchDirectionRole,
    setResearchMap,
    setResearchMapMode,
    setResearchNetworkError,
    setResearchRouteTab,
    setSafetyConfirmed,
    setSelectedNetworkPaperId,
    setSingleNetworkOrigin,
    setSnapshotDraft,
    setSourceSection,
    setSourceSettingsOpen,
    setSpaceDialog,
    setSpaceSection,
    setSpaces,
    setVenueDraft,
    setWorkbookRefreshKey,
    setWorkbookViewState,
    setWorkspaceEmpty,
    shareEditionPapers,
    sharePaperSnapshot,
    showNetworkPaperDrawer,
    showTodayDiscoveryStatus,
    showTodayScanAction,
    showTodayScanNotice,
    snapshotDraft,
    sourceSection,
    sourceSettingsOpen,
    spaceCreateError,
    spaceDeletionEnabled,
    spaceDialog,
    spaceSection,
    spaces,
    startRecommendedResearch,
    submitQuestion,
    submitSpace,
    switchSpace,
    t,
    taskBriefState,
    toast,
    todayDiscoveryHref,
    todayDiscoveryLabel,
    todayDiscoveryState,
    todayEdition,
    todayMoreLabel,
    todayNavigationCount,
    todayReadingCandidates,
    todayScanAvailable,
    todayScanHint,
    todayScanLabel,
    todayScanRestriction,
    todayScanResumable,
    todayScanRunning,
    todaySurface,
    unreadRecommendations,
    updateLearningStep,
    updateMemorySignal,
    updateOpenedPaperReviewStage,
    updateReadingProgress,
    updateResearchProblemAction,
    updateWorkspaceHash,
    user,
    venueDraft,
    verificationInProgress,
    view,
    visibleLibraryPapers,
    workbookPaperFocus,
    workbookRefreshKey,
    workbookReturnView,
    workbookTask,
    workbookTrackId,
    workbookVersionId,
    workbookViewState,
    workspaceEmpty,
    workspaceLoadFailed,
    workspaceReady,
    workspaceSession,
  };
}

export type ResearchAppController = ReturnType<typeof useResearchAppController>;
