import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const appUrl = new URL("../app/research-app.tsx", import.meta.url);
const cssUrl = new URL("../app/globals.css", import.meta.url);
const mapRouteUrl = new URL("../app/api/research-map/route.ts", import.meta.url);
const mapModelUrl = new URL("../lib/research-map.ts", import.meta.url);

test("primary pages use progressive disclosure instead of repeating internal process detail", async () => {
  const [app, css] = await Promise.all([readFile(appUrl, "utf8"), readFile(cssUrl, "utf8")]);
  const routeCards = app.slice(app.indexOf('<section className="v2-route-groups">'), app.indexOf('<RouteReferenceViews key='));

  assert.doesNotMatch(app, /<section className="v2-library-overview"/);
  assert.match(app, /SHOW_INTERNAL_QUALITY_UI && monitor\?\.queryPlan/);
  assert.match(app, /<QualityReviewStatus monitor=\{monitor\}/);
  assert.doesNotMatch(routeCards, /RoutePipelineFunnel|RouteLearningNote|v2-route-review-policy|<label><span>\{locale === "zh" \? "定位"/);
  assert.doesNotMatch(app, /<details className="v2-learning-guidance">/);
  assert.match(app, /<LearningStageWorkspace /);
  assert.match(app, /learningEvidenceLabel/);
  assert.match(app, /<details className="v2-gap-query">/);
  assert.match(css, /\.v2-gap-discovery-status/);
  assert.match(css, /@media \(max-width: 720px\)[\s\S]*\.v2-learning-now-guidance \{ grid-template-columns: 1fr/);
});

test("route workspace keeps one decision surface and moves supporting context behind calm navigation", async () => {
  const app = await readFile(appUrl, "utf8");
  const workspace = app.slice(app.indexOf('{(view === "thread-detail"'), app.indexOf('{(view === "learn"'));

  assert.doesNotMatch(workspace, /ResearchLeadDecisionPanel|v2-route-agenda-panel/);
  assert.equal(app.match(/<RouteStart /g)?.length,1);
  const materials = /researchRouteTab\s*===\s*"evidence"\s*&&\s*<section\b[\s\S]*?<\/section>/.exec(workspace)?.[0];
  assert.ok(materials, "the route materials require the evidence tab");
  assert.equal(workspace.match(/renderRouteTask\(selectedThread\)/g)?.length, 1);
  assert.match(materials, /pi-materials-supplement-toggle[\s\S]*?renderRouteTask\(selectedThread\)[\s\S]*?<RouteMaterials /,
    "load the current task between the fixed add controls and the papers");
  assert.match(workspace, /<RouteAssessment /);
  assert.match(workspace, /\(\["evidence","problem","judgment","tasks"\] as const\)\.map/);
  assert.match(workspace, /<header className="v2-route-workspace-head">[\s\S]*?pi-route-scope/);
  assert.doesNotMatch(workspace, /v2-route-summary/);
  assert.match(workspace, /<nav className="pi-route-sections"/);
  assert.match(workspace, /<RouteSecondaryLinks active=\{routeSubview\}/);
  assert.doesNotMatch(workspace, /String\(tabIndex \+ 1\)/);
  const secondaryStyles = await readFile(new URL("../app/components/route-secondary-pages.css", import.meta.url), "utf8");
  assert.match(secondaryStyles, /\.pi-route-sections \{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test("route overview cards show one summary and one state-aware action", async () => {
  const app = await readFile(appUrl, "utf8");
  const routeOverview = app.slice(app.indexOf('{(view === "threads"'), app.indexOf('{(view === "thread-detail"'));
  const routeCards = await readFile(new URL("../app/components/research-leads.tsx", import.meta.url), "utf8");
  assert.match(routeOverview, /ResearchLeads tracks=/);
  assert.match(routeCards, /routeMaterialState/);
  assert.match(routeCards, /material\.paperIds\.length/);
  assert.match(routeCards, /aria-label=\{`\$\{zh \? "进入研究："/);
  assert.equal(routeCards.match(/onOpen\(track\)/g)?.length,1);
  assert.doesNotMatch(routeCards, /onLearn\(track\)/);
  assert.doesNotMatch(routeCards, /intelligence\.assessment|heatLevel|<dl>/);
  assert.doesNotMatch(routeOverview, /<section className="v2-route-explorer-entry">/);
});

test("Today groups recommended reading and keeps scan records expandable", async () => {
  const [app, entry] = await Promise.all([readFile(appUrl, "utf8"), readFile(new URL("../app/components/research-entry.tsx", import.meta.url), "utf8")]);
  const today = app.slice(app.indexOf('{view === "today"'), app.indexOf('{(view === "threads"'));
  const scanDetails = today.slice(today.indexOf('<details className="v2-scan-details">'), today.indexOf('</details>', today.indexOf('<details className="v2-scan-details">')));

  assert.doesNotMatch(today, /v2-today-briefing|v2-daily-brief-metrics/);
  assert.match(today, /pi-today-legacy-brief/);
  assert.match(today, /v2-monitor-run-funnel/);
  assert.match(scanDetails, /v2-monitor-run-funnel[\s\S]*v2-horizon-strip[\s\S]*v2-source-profile/);
  assert.match(today, /<details className="v2-route-changes v2-route-changes-compact">/);
  const todayEntry = app.slice(app.indexOf('const todayEntry ='), app.indexOf('</DeferredWorkspacePanel>', app.indexOf('const todayEntry =')));
  assert.match(todayEntry, /view === "today"[^;]+<ResearchEntry [^>]*\bunreadRecommendations=\{unreadRecommendations\}/);
  assert.match(today, /todaySurface==="home" && todayEntry[\s\S]+pi-today-legacy-brief/);
  assert.match(today, /v2-monitor-compact[\s\S]+<QualityReviewStatus [\s\S]+todaySurface==="discovery" && todayEntry/);
  assert.doesNotMatch(today, /today-more-reading|pi-today-reading-tools/);
  assert.match(today, /discoveryBrief&&<TaskBriefEvidence/);
  assert.match(entry, /<section id="today-recommendations"[\s\S]*?<section id="today-issue-reading"[\s\S]*?\{unreadRecommendations\}/);
  assert.match(today, /!hasPublishedTodayBrief&&monitor\?\.dailyBrief&&remainingBrief.length>0/);
  assert.doesNotMatch(entry, /pi-digest-leads|pi-digest-footer/);
});

test("library and paper detail keep reading primary while management and audit stay on demand", async () => {
  const [app, css, library] = await Promise.all([
    readFile(appUrl, "utf8"),
    readFile(cssUrl, "utf8"),
    readFile(new URL("../app/components/primary-library.tsx", import.meta.url), "utf8"),
  ]);
  const reader = app.indexOf('<main className="v2-page v2-paper-detail pi-paper-workspace">');
  assert.ok(reader >= 0, "the loaded reader must have its own workspace");
  const paperDetail = app.slice(reader, app.indexOf('</main>', reader));
  const paperHead = paperDetail.slice(paperDetail.indexOf('<section className="v2-paper-head">'), paperDetail.indexOf('<div className="v2-paper-detail-grid">'));
  const toolbar=paperDetail.slice(paperDetail.indexOf('<div className="pi-paper-toolbar">'),paperDetail.indexOf('<div className="v2-paper-detail-grid">'));

  assert.match(library, /<LibraryExport /);
  assert.match(app, /<PrimaryLibrary/);
  assert.match(await readFile(new URL("../app/components/library-export.tsx",import.meta.url),"utf8"), /<details className="v2-library-export"(?=[\s>])/);
  assert.match(library, /className="pi-library-manage-button" aria-expanded=\{managing\} aria-controls=\{managementId\}/);
  assert.match(library, /className="pi-library-management" id=\{managementId\} hidden=\{!managing\}/);
  assert.match(toolbar, /PaperPanelNavigation[\s\S]*v2-paper-primary-actions/);
  assert.match(toolbar, /<details className="v2-paper-more-actions"(?=[\s>])/);
  assert.doesNotMatch(paperHead, /askAboutMonitorPaper/);
  assert.match(paperDetail, /论文速览[\s\S]*pi-reading-brief[\s\S]*阅读要点[\s\S]*适用边界[\s\S]*PaperReadingPanel panel="reading"/);
  assert.doesNotMatch(paperDetail, /pi-reading-source-note|v2-paper-analysis|为什么值得读/);
  assert.match(paperDetail, /paperPanel==="record"[\s\S]*推荐依据[\s\S]*PaperReadingPanel panel="source"/);
  assert.doesNotMatch(paperDetail, /<h2>\{isRecommendationQualityStage/);
  assert.match(paperDetail, /<PaperPanelNavigation/);
  for(const panel of ['reading','notes'])assert.ok(paperDetail.includes(`hidden={paperPanel!=="${panel}"}`));
  assert.match(paperDetail, /paperRouteImpact\?\.impact&&<RouteImpactNote paper=\{selectedMonitorPaper\}/);
  assert.match(paperDetail, /pi-paper-reading-tools/);
  assert.match(paperDetail, /paperPanel==="record"[\s\S]*pi-paper-evidence-details[\s\S]*来源与书目信息/);
  assert.doesNotMatch(paperDetail, /v2-real-signals|来源与核验|发现与评审记录/);
  assert.doesNotMatch(paperDetail, /RouteImpactNote paper=\{selectedMonitorPaper\} locale=\{locale\} detail/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.v2-paper-top \{ align-items: flex-start; flex-wrap: wrap; \}/);
});

test("research memory separates explicit and inferred evidence while collapsing profile and note detail", async () => {
  const app = await readFile(appUrl, "utf8");
  const memory = app.slice(app.indexOf('{view === "memory"'), app.indexOf('{view === "paper-detail" &&'));
  const importModal = app.slice(app.indexOf('{importOpen &&'), app.indexOf('{feedbackDialog &&'));

  assert.match(memory, /<ResearchPreferences/);
  assert.match(memory, /研究偏向/);
  assert.doesNotMatch(memory, /\["insights","笔记整理"/);
  assert.match(memory, /memorySection === "reading" && <DeferredWorkspacePanel[^\n]*<ResearchMemoryNotebook/);
  assert.match(memory, /memorySection === "reading" && confirmedProfile/);
  assert.match(memory, /className="pi-memory-profile"/);
  assert.match(memory, /pi-memory-tools/);
  assert.doesNotMatch(memory, /v2-import-safety-inline/);
  assert.match(importModal, /v2-import-warning[\s\S]*importSafetyTitle[\s\S]*v2-import-attestation/);
});

test("learning, demo, share, and modal copy keep product facts ahead of interface narration", async () => {
  const [app, demo, share] = await Promise.all([
    readFile(appUrl, "utf8"),
    readFile(new URL("../app/demo/demo-workspace.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/share/[token]/page.tsx", import.meta.url), "utf8"),
  ]);
  const learning = app.slice(app.indexOf('{(view === "learn"'), app.indexOf('{(view === "library"'));

  assert.match(app, /learnTitle: "学习路径"/);
  assert.match(learning, /<LearningPathHeader path=\{activeLearningState.path\}/);
  assert.doesNotMatch(learning, /证据驱动|Pi 正在规划|v2-learning-footer/);
  assert.match(demo, /<ResearchApp demo/);
  assert.doesNotMatch(share, /Pi · DeepSeek Pro/);
  assert.match(app, /"模型设置" : "Model settings"/);
  assert.doesNotMatch(app, /浏览器自带密钥|完善研究记忆/);
});

test("primary product copy states research content, status, and actions without interface narration", async () => {
  const app = await readFile(appUrl, "utf8");

  assert.match(app, /home:"今日快报"/);
  assert.match(app, /home:"Today’s brief"/);
  assert.match(app, /"论文扫描" : "Paper scan"/);
  assert.doesNotMatch(app, /"部分路线待补充" : "Some routes need evidence"/);
  assert.match(app, /"补充论文" : "Add papers"/);
  assert.doesNotMatch(app, /待收录与待核对材料/);
  assert.match(app, /"最近动态" : "Recent activity"/);
  assert.match(app, /"研究记忆" : "Research memory"/);
  assert.doesNotMatch(app, /今天先处理什么|为什么今天没有推荐|三个时间窗，持续向前挖掘/);
  assert.doesNotMatch(app, /看清当前研究到哪里|部分路线处于诚实降级状态|缺什么，就继续找什么/);
  assert.doesNotMatch(app, /接下来可以阅读、追踪和验证什么|读过的论文正在改变后续推荐/);
});

test("the route response exposes the latest durable evidence-gap job without its internal query or error", async () => {
  const [route, model] = await Promise.all([readFile(mapRouteUrl, "utf8"), readFile(mapModelUrl, "utf8")]);
  assert.match(route, /FROM research_gap_discovery_jobs job WHERE space_id = \?/);
  assert.match(route, /ROW_NUMBER\(\) OVER \(PARTITION BY track_id ORDER BY datetime\(created_at\) DESC, job\.rowid DESC\)/);
  assert.match(route, /gapDiscovery: \(\(\) =>/);
  assert.match(model, /export type ResearchGapDiscoveryProgress/);
  assert.match(model, /gapDiscovery: ResearchGapDiscoveryProgress \| null/);
  const publicMapping = route.slice(route.indexOf("gapDiscovery: (() =>"), route.indexOf("routeRevisions:", route.indexOf("gapDiscovery: (() =>")));
  assert.doesNotMatch(publicMapping, /queryText|error|source_status_json/);
});
