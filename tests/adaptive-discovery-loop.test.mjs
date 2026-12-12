import {discoveryAdmission} from "../lib/discovery/admission.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

test("explicit feedback changes the next source and query budget", async () => {
  const [monitor, planning, memory] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/monitor-route-planning.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/preference-memory.ts", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /loadDiscoveryBranchScores/);
  assert.match(monitor, /adaptiveBranchScore/);
  assert.match(monitor, /COALESCE\(f\.reason_code, ''\) <> 'duplicate_known'/);
  assert.match(monitor, /prioritizeDiscoveryPlans/);
  assert.match(planning, /Math\.round\(maxPlans \* 0\.18\)/);
  assert.match(monitor, /selectPrioritizedDiscoveryPlans/);
  assert.match(monitor, /branchPerformance\.ranked/);
  assert.match(memory, /duplicate_known: \{ kind: "mastery"/);
  assert.match(memory, /mastered \? "已掌握"/);
});

test("research routes receive independent, starvation-aware exploration slots", async () => {
  const [monitor, schema, migration] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0020_sharp_susan_delgado.sql", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /routeDiscoveryQueries/);
  assert.match(monitor, /MAX\(c\.last_scanned_at\)/);
  assert.match(monitor, /monitorRouteTaskForHorizon/);
  assert.match(monitor, /sourceKey: `research-route:\$\{horizonTask\}`/);
  assert.match(monitor, /sourceKey: "research-route:gap"/);
  assert.match(monitor, /sourceKey: "research-route:network"/);
  assert.match(schema, /explorationRole/);
  assert.match(schema, /adaptiveScore/);
  assert.match(migration, /idx_monitor_coverage_space_route/);
});

test("legacy local databases self-heal before route coverage indexes are created", async () => {
  const [repository, client] = await Promise.all([
    readFile(new URL("../db/repository.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(repository, /\["route_id", "ALTER TABLE monitor_discovery_coverage ADD COLUMN route_id TEXT"\]/);
  assert.match(repository, /\["exploration_role", "ALTER TABLE monitor_discovery_coverage ADD COLUMN exploration_role TEXT NOT NULL DEFAULT 'core'"\]/);
  assert.equal((repository.match(/CREATE INDEX IF NOT EXISTS idx_monitor_coverage_space_route/g) || []).length, 1);
  assert.match(client, /研究空间尚未连接，请刷新页面后再试/);
  assert.match(client, /if \(!response\.ok \|\| !data\.monitor\) throw new Error/);
  assert.match(client, /扫描暂停，进度已保存/);
  assert.match(client, /monitorFailureMessage/);
});

test("monitoring starts immediately and advances through resumable two-pass AI stages", async () => {
  const [monitor, client, worker, schema, migration, liveChecks] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8"),
    readFile(new URL("../worker/index.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0021_lush_the_professor.sql", import.meta.url), "utf8"),
    readFile(new URL("../scripts/verify-live-sources.mjs", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /checkpoint, work_queue_json/);
  assert.match(monitor, /status: 202/);
  assert.match(monitor, /quickScreenCandidates/);
  assert.match(monitor, /QUICK_SCREEN_CONCURRENCY = 2/);
  assert.match(monitor, /thinking: \{ type: deliberate && attempt === 0 \? "enabled" : "disabled" \}/);
  assert.match(monitor, /QUICK_SCREEN_RETRY_TIMEOUT_MS = 12_000/);
  assert.match(monitor, /mode: "fast" \| "rescue"/);
  assert.match(monitor, /rescue_screening/);
  assert.match(monitor, /chooseBudgetedDeepCandidateIds/);
  assert.match(monitor, /currentCandidateIds/);
  assert.match(monitor, /selectBudgetedDeepReviewCandidates/);
  assert.match(monitor, /scan_yield_attribution/);
  assert.match(monitor, /yieldCalibration/);
  assert.match(monitor, /Previous same-domain screening funnel/);
  assert.match(monitor, /failureReasons: \{[\s\S]*\.\.\.work\.selectionFailureReasons/);
  assert.match(monitor, /fresh_yield_replan_scheduled/);
  assert.match(monitor, /formalYieldBranchAdjustment/);
  assert.match(monitor, /audit\.verification_status IN \('verified', 'revised'\)/);
  assert.match(monitor, /qualityGateUnchanged: true/);
  assert.match(monitor, /deep_review_evidence_precheck/);
  assert.match(monitor, /qualityGateUnchanged: true/);
  assert.match(monitor, /enriching_screening_abstracts/);
  assert.match(monitor, /reasoning_effort: "medium"/);
  assert.match(monitor, /DEEP_REVIEW_LIMIT = 8/);
  assert.match(monitor, /DEEP_REVIEW_RESCUE_LIMIT = 6/);
  assert.match(monitor, /DEEP_REVIEW_MAX_LIMIT/);
  assert.match(monitor, /DAILY_RECOMMENDATION_MIN_TARGET = 3/);
  assert.match(monitor, /DAILY_RECOMMENDATION_MAX_TARGET = 6/);
  assert.match(monitor, /HIGH_POTENTIAL_DRAFT_TARGET = 5/);
  assert.match(monitor, /continuous-recommendation-v17-core-evidence/);
  assert.match(monitor, /FRESH_LANE_SCREEN_LIMIT = 8/);
  assert.match(monitor, /FRESH_LANE_DEEP_REVIEW_LIMIT = 2/);
  assert.match(monitor, /selectFreshLaneScreeningCandidates/);
  assert.match(monitor, /Math\.min\(2, limit\)/);
  assert.match(monitor, /checkpoint === "fresh_deduplicating"/);
  assert.match(monitor, /continueAfterFreshLane/);
  assert.match(monitor, /fresh_lane_completed/);
  assert.match(monitor, /近 14 天优先判断已产生/);
  assert.match(monitor, /manageJobProgress = true/);
  assert.match(monitor, /lockToken, apiKey, false\)/);
  assert.match(monitor, /progress = MAX\(progress, \?\), discovered_count/);
  assert.doesNotMatch(monitor, /"continuous-recommendation-v9-verified"/);
  assert.match(monitor, /recommendationEligibility = explicitlyRestricted \? "1 = 1"/);
  assert.match(monitor, /final reconciliation and job counts still need that record/);
  assert.match(monitor, /recommendationShortfall/);
  assert.match(monitor, /目前形成 \$\{potentialRecommendations\} 篇高潜力稿/);
  assert.match(monitor, /Math\.ceil\(limit \/ 2\)/);
  assert.match(monitor, /rescueReview: true/);
  assert.match(monitor, /正在追加 \$\{rescueIds\.length\} 篇第二批评审/);
  assert.match(monitor, /formalRecommendationRescueSize/);
  assert.match(monitor, /formal_yield_rescue_started/);
  assert.match(monitor, /daily_target_reached_early/);
  assert.match(monitor, /质量门槛不变/);
  assert.match(monitor, /retryAfterMinutes: Math\.max/);
  assert.match(client, /刚才没有启动重复扫描/);
  assert.match(client, /manualCooldownBlocked/);
  assert.match(liveChecks, /name: "arXiv", status: "degraded"/);
  assert.match(liveChecks, /DataCite arXiv metadata/);
  assert.match(liveChecks, /parseDataCiteArxivRecords/);
  assert.match(liveChecks, /\[429, 500, 502, 503, 504\]/);
  assert.match(monitor, /DEEP_REVIEW_BATCH_SIZE = 1/);
  assert.match(monitor, /DEEP_REVIEW_CONCURRENCY = 2/);
  assert.match(monitor, /MONITOR_WORKSPACE_DAILY_ANALYSIS_LIMIT = 120/);
  assert.match(monitor, /MONITOR_SPACE_DAILY_ANALYSIS_LIMIT = 64/);
  assert.match(monitor, /spaceCount \+ groups\.length > MONITOR_SPACE_DAILY_ANALYSIS_LIMIT/);
  assert.match(monitor, /runIncrementalDeepReview/);
  assert.match(monitor, /Non-blocking route reconciliation failed/);
  assert.match(monitor, /row\.map_rationale_zh/);
  assert.match(monitor, /任一篇完成都会立即保存/);
  assert.match(monitor, /MONITOR_MINIMUM_NEW_SCAN_ANALYSIS_CALLS = 16/);
  assert.match(monitor, /monitor_analysis_budget_insufficient/);
  assert.match(monitor, /minimumAnalysisCallsForCheckpoint/);
  assert.match(monitor, /space\.ownerUserId/);
  assert.doesNotMatch(monitor, /const budgetRemaining = Math\.max\(0, MONITOR_SPACE_DAILY_ANALYSIS_LIMIT - automationCounters\.dailyRequests\)/);
  assert.match(monitor, /checkpointStoredPapers\(work, stored, CANDIDATE_WORK_QUEUE_LIMIT, batch\.receipts, persistedIds\)/);
  const receipts = await readFile(new URL("../lib/discovery/receipts.ts", import.meta.url), "utf8");
  assert.match(receipts, /work\.newCandidateCount\s*=\s*work\.currentCandidateIds\.length/);
  assert.match(monitor, /const earlyPublished = earlyReviews\.filter\(isPublishedRecommendation\)\.length/);
  assert.match(monitor, /recommendation_acceptance_sentinel/);
  assert.match(monitor, /model_preflight_failed/);
  assert.match(monitor, /const modelResponse = await preflightModel\(activeJob, \{[\s\S]*?leaseGeneration: resumedGeneration/);
  assert.match(monitor, /const modelResponse = await preflightModel\(\{[\s\S]*?\}, \{ lockToken, jobId, leaseGeneration \}\)/);
  assert.match(monitor, /模型连接检查未通过，扫描尚未继续/);
  assert.ok(monitor.indexOf("resumedLock = crypto.randomUUID()") < monitor.indexOf("preflightModel(activeJob"));
  assert.ok(monitor.indexOf("MONITOR_NEW_RUN_CLAIM_SQL") < monitor.indexOf("preflightModel({"));
  assert.match(monitor, /当前论文响应较慢，正在切换快速模式重试/);
  assert.match(monitor, /deferLlm/);
  assert.match(monitor, /checkpoint = 'main_complete'/);
  assert.match(monitor, /inferResumeCheckpoint/);
  assert.match(monitor, /resumeCheckpoint/);
  assert.match(monitor, /isNonRetryableDeepSeekError/);
  assert.match(client, /advanceMonitorPipeline/);
  assert.match(client, /step < 64/);
  assert.match(client, /action: "enhance"/);
  assert.match(client, /每完成一批就会立即保存/);
  assert.match(client, /从断点继续/);
  const manualMonitor = client.slice(client.indexOf("const runManualMonitor"), client.indexOf("const openSourceSettings"));
  assert.match(manualMonitor, /const work = data\.monitor\.leaseOwner[\s\S]*advanceMonitorPipeline : followMonitorPipeline/);
  assert.match(manualMonitor, /finally \{[\s\S]*stopPolling\(\);[\s\S]*monitorActionRef\.current\.delete\(spaceId\)/);
  assert.match(worker, /action: "advance"/);
  assert.match(schema, /workQueueJson/);
  assert.match(migration, /work_queue_json/);
});

test("screening refreshes stale fallback plans and enriches evidence before deep review", async () => {
  const [monitor, profiles] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/monitor/domain-profiles.ts", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /existing\.model === "deterministic-fallback"/);
  assert.match(monitor, /ON CONFLICT\(space_id, plan_date\) DO UPDATE/);
  assert.match(monitor, /0-100 scale, never decimals on a 0-1 scale/);
  assert.match(monitor, /inferModelScoreScale/);
  assert.match(monitor, /candidateScreeningPriority/);
  assert.match(monitor, /quality_score = CASE WHEN ever_recommended = 1 THEN quality_score ELSE \? END/);
  assert.match(monitor, /THEN paper_insights\.quality_score ELSE excluded\.quality_score END/);
  assert.match(monitor, /fetchSemanticScholarAbstracts/);
  assert.match(monitor, /fetchOpenAlexAbstract/);
  assert.match(monitor, /checkpoint === "enriching_abstracts"/);
  assert.match(monitor, /evidenceExcludedIds: string\[\]/);
  assert.match(monitor, /work\.evidenceExcludedIds = Array\.from\(new Set/);
  assert.match(monitor, /rescueCandidates = evidenceReadyRescueCandidates\([\s\S]*work\.evidenceExcludedIds,[\s\S]*candidateHasReviewableEvidence/);
  assert.doesNotMatch(monitor, /rawCorrectionVerification\.verdict === "insufficient" \? "insufficient" : "verified"/);
  assert.match(monitor, /minimumCoverageScore: 80/);
  assert.match(monitor, /MONITOR_REVIEW_PIPELINE_RELEASED_AT/);
  assert.match(profiles, /stochastic localization/);
  assert.match(profiles, /log-Sobolev inequality/);
  assert.match(profiles, /Probability Theory and Related Fields/);
});

test("today and its daily brief are capped at six and reranked across directions", async () => {
  const [monitor, client, styles, archiveSemantics] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../lib/discovery-archive-semantics.mjs", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /function selectDiverseItems/);
  assert.match(monitor, /groupCounts/);
  assert.match(monitor, /track_id \|\| paper\.discovery_route_id \|\| `horizon:/);
  assert.match(monitor, /rankedReviews,/);
  assert.match(monitor, /Never mention section, page, figure, or theorem numbers/);
  assert.match(monitor, /must each contain exactly \$\{records\.length\} items in the supplied paper order/);
  assert.match(client, /pi-today-legacy-brief/);
  assert.doesNotMatch(client, /pi-today-reading-tools/);
  assert.match(client, /发现渠道[\s\S]{0,100}paperDiscoveryLabels\.join/);
  assert.match(client, /routeDiscoveryPresentation/);
  assert.match(archiveSemantics, /推荐来源/);
  assert.match(archiveSemantics, /发现线索/);
  assert.match(monitor, /论文引用网络扩展/);
  assert.match(client, /发表日期[\s\S]{0,100}formatPaperDate\(selectedMonitorPaper\.publishedAt,locale\)/);
  assert.match(client, /近 14 天新论文/);
  assert.match(monitor, /重点期刊前向扫描/);
  assert.match(monitor, /重点论文引用追踪/);
  assert.equal((client.match(/kind:"daily",editionId:taskBriefState\.brief\?\.snapshotId/g) || []).length, 1);
  assert.match(styles, /\.v2-daily-brief-list/);
  assert.match(styles, /focused daily research desk/);
  assert.doesNotMatch(monitor, /reviews\.filter\(\(review\) => review\.recommended\)[\s\S]{0,220}slice\(0, 8\)/);
});

test("discovery and evidence expansion run independent upstream calls concurrently", async () => {
  const monitor = await readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8");

  const ast=ts.createSourceFile('monitor.ts',monitor,ts.ScriptTarget.Latest,true);
  const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='fetchHorizon');
  const body=ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const events=[];
  const directory=Promise.withResolvers();
  const providers=['fetchSemanticScholarHorizon','fetchOpenAlexHorizon','fetchArxivHorizon','fetchDataCiteArxivHorizon'];
  const finished=new Error('Reached citation frontier');
  const deps={
    discoveryAdmission, createCrossrefReader:()=>({metrics:{}}), publicVenueHeads:()=>()=>{},
    routeDiscoveryQueries:async()=>{events.push('search');return []},discoveryQueries:()=>[],prioritizeDiscoveryPlans:async()=>[],setScanSource:async()=>{},
    fetchOnlineJournalCandidates:()=>{events.push('directory');return directory.promise},
    ...Object.fromEntries(providers.map(name=>[name,async()=>{events.push(name);return [{}]}])),
    fetchCitationFrontier:async(_db,_space,_horizon,_now,_round,_job,count)=>{assert.equal(count,4);throw finished},
  };
  const fetchHorizon=new Function(...Object.keys(deps),body+';return fetchHorizon')(...Object.values(deps));
  const started=fetchHorizon({}, {id:'space',description:'research'}, {key:'days'}, new Date(), [], [], 'general', 0, 'job', 0);
  await new Promise(resolve=>setImmediate(resolve));
  const eventsBeforeRelease=[...events];
  directory.resolve([]);
  await assert.rejects(started,err=>err===finished);
  assert.deepEqual(eventsBeforeRelease, ['directory','search',...providers]);
  assert.match(monitor, /candidateWithinHorizon\(candidate, horizon, now\)/);
  assert.match(monitor, /const relationResults = await Promise\.all/);
});

test("the release gate exercises live sources, both research profiles, and the complete regression suite", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(packageJson.scripts["test:release"], /test:live/);
  assert.match(packageJson.scripts["test:release"], /test:discovery:live/);
  assert.match(packageJson.scripts["test:release"], /npm test/);
});

test("accepted-paper token efficiency uses private audit allocations", async () => {
  const [monitor, client] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(monitor, /acceptedCostMetrics/);
  assert.match(monitor, /reviewTokensPerAcceptedPaper/);
  assert.match(monitor, /totalTokensPerAcceptedPaper/);
  assert.match(client, /const SHOW_INTERNAL_QUALITY_UI = false/);
});

test("the model connection verifies browser keys without exposing credentials", async () => {
  const [client, styles, credentials, settingsRoute, panel] = await Promise.all([
    readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../lib/model-credentials.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/model-settings/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/model-settings-panel.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(client, /setModelSettingsOpen\(true\)/);
  assert.match(client, /type ModelConnectionState = "unconfigured" \| "checking" \| "connected" \| "invalid"/);
  assert.match(client, /\/api\/model-settings\?verify=1/);
  assert.match(client, /AI 模型待检测/);
  assert.match(client, /AI 模型认证失败/);
  assert.match(client, /saveModelCredential/);
  assert.match(panel, /type=\{visible \? "text" : "password"\}/);
  assert.match(panel, /验证并保存/);
  assert.match(client, /refreshModelStatus/);
  assert.match(client, /credentialFailureRecovered/);
  assert.match(client, /resumeAfterModelConnection/);
  assert.match(client, /正在检查模型并恢复已保存断点/);
  assert.doesNotMatch(client, /DEEPSEEK_API_KEY|\.dev\.vars/);
  assert.match(styles, /v2-model-settings/);
  assert.match(styles, /v2-model-resume-card/);
  assert.match(styles, /v2-scan-credential-restored/);
  assert.match(credentials, /HttpOnly/);
  assert.match(credentials, /SameSite=Strict/);
  assert.match(credentials, /Path=\/api/);
  assert.match(credentials, /Max-Age=/);
  assert.match(credentials, /https:\/\/api\.deepseek\.com\/models/);
  assert.match(credentials, /https:\/\/api\.deepseek\.com\/chat\/completions/);
  assert.match(credentials, /deepseek_insufficient_balance/);
  assert.match(settingsRoute, /verifyDeepSeekCredential/);
  assert.match(settingsRoute, /normalizedDeepSeekProbeError/);
  assert.match(settingsRoute, /"Set-Cookie"/);
  assert.doesNotMatch(settingsRoute, /apiKey:/);
});
