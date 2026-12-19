import {paperUserStateView} from "../lib/paper-user-state.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as learningHelpers from "../lib/learning-path.ts";
import * as mathHelpers from "../lib/math-text.ts";
import * as publicationText from "../lib/publication-text.ts";
import { shouldWakeLearningQualityQueue } from "../lib/monitor-quality-queue.mjs";

const app = await readFile(new URL("../app/research-app.tsx", import.meta.url), "utf8");
const component = await readFile(new URL("../app/components/learning-resource-list.tsx", import.meta.url), "utf8");
const compile = (source) => ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;
const mod = { exports: {} };
const require = createRequire(import.meta.url);
const mathModule = { exports: {} };
const loadMathComponent = new Function("require", "module", "exports", compile(await readFile(new URL("../app/components/typeset-text.tsx", import.meta.url), "utf8")));
loadMathComponent((name) => name.endsWith("lib/math-text") ? mathHelpers : name.endsWith("lib/publication-text") ? publicationText : require(name), mathModule, mathModule.exports);
new Function("require", "module", "exports", compile(component))((name) => name.endsWith("lib/learning-path") ? learningHelpers : name === './math-text' ? mathModule.exports : require(name), mod, mod.exports);
const { LearningResourceList } = mod.exports;

test("formula component escapes ordinary markup and renders mathematical semantics", () => {
  const html = renderToStaticMarkup(mathModule.exports.MathText({ children: '<img src=x onerror=alert(1)> $x^2$' }));
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /<math/);
  assert.match(html, /<msup>/);
});

function render(locale, openingId = null) {
  const events = [];
  const resources = [
    { id: "monitor:paper-a", title: "Real paper", authors: "Author", url: "https://doi.org/10.123/example", source: "daily-scan" },
    { id: "track:legacy", title: "Legacy paper", url: "https://example.org/legacy" },
    { id: "monitor:unsafe", title: "Unsafe URL", url: "javascript:alert(1)" },
  ];
  const tree = LearningResourceList({ resources, locale, openingId, onOpen: (resource) => events.push(resource.id), signals: () => ["90", "unread"] });
  const buttons = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (node.type === "button") buttons.push(node);
    visit(node.props?.children);
  }
  visit(tree);
  return { html: renderToStaticMarkup(tree), buttons, events };
}

test("the production learning continuation effect respects visibility, path switches and queue wakeups", async () => {
  const marker = app.indexOf("const delay = learningDiscoveryDelay(path)");
  const start = app.lastIndexOf("  useEffect(() => {", marker);
  const end = app.indexOf("\n  }, [activeSpace.id, learningAction,", marker);
  assert.ok(start > 0 && end > marker);
  const effect = app.slice(start, app.indexOf("]);", end) + 3);
  function mount({ visible = true, action = null, fetcher, monitoring = false, monitor = null, comparisonPractice = null } = {}) {
    let cleanup, wake = 0, reload = 0;
    const timers = new Map(), states = [], calls = [];
    let sequence = 0;
    const path = { id: "path-a", status: "waiting_evidence", steps: [{ status: "pending", resources: [], discovery: { status: "pending" } }] };
    const scope = {
      useEffect: (callback) => { cleanup = callback(); }, view: "learn", researchMapMode: "papers", paperNetworkMode: "path",
      learningLoadedSpaceId: "space-a", activeSpace: { id: "space-a" }, learningLoading: false, learningAction: action,
      learningState: { path }, learningDiscoveryDelay: learningHelpers.learningDiscoveryDelay,
      monitor, monitoring, shouldWakeLearningQualityQueue, comparisonPractice,
      document: { visibilityState: visible ? "visible" : "hidden" },
      window: { setTimeout: (callback, delay) => { timers.set(++sequence, { callback, delay }); return sequence; }, clearTimeout: (id) => timers.delete(id) },
      fetch: async (_url, request) => { calls.push(JSON.parse(request.body)); return fetcher ? fetcher() : Response.json({ path, discoveryAdvance: { queuedCount: 2 } }); },
      setLearningState: (state) => states.push(state), setLearningMonitorWake: (update) => { wake = update(wake); },
      setLearningReloadNonce: (update) => { reload = update(reload); },
    };
    new Function(...Object.keys(scope), compile(effect))(...Object.values(scope));
    return { scope, timers, states, calls, stop: () => cleanup?.(), wake: () => wake, reload: () => reload,
      tick: () => { const [id, timer] = timers.entries().next().value; timers.delete(id); return timer.callback(); } };
  }
  const normal = mount();
  assert.equal([...normal.timers.values()][0].delay, 30000);
  await normal.tick();
  assert.deepEqual(normal.calls, [{ spaceId: "space-a", pathId: "path-a", action: "advance-evidence" }]);
  assert.equal(normal.wake(), 1, "new candidates wake the existing Today pipeline");
  const inFlight = mount({ monitoring: true });
  await inFlight.tick(); assert.equal(inFlight.wake(), 0, "new candidates must not cancel an ongoing pass");
  const readyPath = { id: "path-a", status: "waiting_evidence", steps: [{ status: "pending", resources: [], discovery: { status: "ready", reviewPendingCount: 2 } }] };
  const overdue = mount({ monitor: { status: "ready", nextRunAt: "2020-01-01 00:00:00" },
    fetcher: () => Response.json({ path: readyPath, discoveryAdvance: { queuedCount: 0 } }) });
  await overdue.tick(); assert.equal(overdue.wake(), 1, "persisted candidates resume after nextRunAt even without newly enqueued papers");
  const notDue = mount({ monitor: { status: "ready", nextRunAt: "2099-01-01 00:00:00" },
    fetcher: () => Response.json({ path: readyPath, discoveryAdvance: { queuedCount: 0 } }) });
  await notDue.tick(); assert.equal(notDue.wake(), 0);
  const hidden = mount({ visible: false });
  await hidden.tick(); assert.equal(hidden.calls.length, 0); assert.equal(hidden.timers.size, 1);
  hidden.stop(); assert.equal(hidden.timers.size, 0);
  assert.equal(mount({ action: "generate" }).timers.size, 0);
  assert.equal(mount({ comparisonPractice: {workbookId:'v1'} }).timers.size, 0, 'comparison exercises cannot launch the normal learning evidence pipeline');
  let finish;
  const switched = mount({ fetcher: () => new Promise((resolve) => { finish = resolve; }) });
  const pending = switched.tick(); switched.stop();
  finish(Response.json({ path: { id: "path-a" }, discoveryAdvance: { queuedCount: 2 } }));
  await pending; assert.equal(switched.states.length, 0); assert.equal(switched.wake(), 0);
  const stale = mount({ fetcher: () => Response.json({}, { status: 409 }) });
  await stale.tick(); assert.equal(stale.reload(), 1);
  const failed = mount({ fetcher: () => { throw new Error("offline"); } });
  await failed.tick(); assert.equal(failed.states.length, 0); assert.equal([...failed.timers.values()][0].delay, 60000);
});

test("learning papers expose exact internal identities and separate safe original links in both languages", () => {
  for (const locale of ["zh", "en"]) {
    const { html, buttons, events } = render(locale);
    assert.equal((html.match(/<article/g) || []).length, 3);
    assert.equal((html.match(/<a /g) || []).length, 2);
    assert.doesNotMatch(html, /javascript:/);
    assert.match(html, locale === "zh" ? /阅读与笔记/ : /Read &amp; note/);
    assert.equal(buttons.length, 2, "legacy title-only resources cannot open an unrelated paper");
    buttons[0].props.onClick();
    assert.deepEqual(events, ["monitor:paper-a"]);
    assert.ok(render(locale, "monitor:paper-a").buttons.every((button) => button.props.disabled));
  }
  assert.equal(learningHelpers.learningResourcePaperId({ id: "monitor:" }), null);
  assert.equal(learningHelpers.learningResourcePaperId({ id: "track:legacy" }), null);
});

function readingHarness(fetch) {
  const source = app.slice(app.indexOf("  const updateReadingProgress = async"), app.indexOf("  const openMonitorPaper ="));
  assert.ok(source.includes("readingWriteRef"));
  const paper = { id: "paper", readingStatus: "unread", readingNote: "original" };
  const state = { selected: paper, monitor: { papers: [paper], historyPapers: [paper] }, toast: "", noteError: "", clearedDrafts: [], reload: 0, saving: false };
  const readingWriteRef = { current: new Map() };
  const paperNetworkSpaceRef = { current: "space-a" };
  const dependencies = {
    paperUserStateView,taskBriefState:{patchPaper:()=>{}}, setLibraryRevision:()=>{}, user: { userId: "qa-user" }, sessionDraftKey: (...parts) => parts.join(":"), clearSessionDraft: (...args) => state.clearedDrafts.push(args),
    setNoteSaveError: value => { state.noteError = value; },
    setSavedReadingId: value => { state.savedReadingId = value; },
    demo:false, workspaceSession:{mode:"account"}, fetch, readingWriteRef, paperNetworkSpaceRef, activeSpace: { id: "space-a" }, locale: "en",
    view:"paper-detail",readingRefreshRef:{current:0},viewingPaper:(space,id)=>paperNetworkSpaceRef.current===space && state.selected.id===id,
    setPaperNoteDraft:update=>{state.draft=update(state.draft??paper.readingNote)}, setNoteDraftUnavailable:()=>{},
    setReadingWrites: writes => { state.saving = writes.size > 0; },
    setSelectedMonitorPaper: (update) => { state.selected = update(state.selected); },
    setMonitor: (update) => { state.monitor = typeof update === "function" ? update(state.monitor) : update; },
    setLearningReloadNonce: (update) => { state.reload = update(state.reload); },
    setToast: (value) => { state.toast = value; }, historyCountsFor: () => ({}), readingStatusLabel: (status) => status,
  };
  const update = new Function(...Object.keys(dependencies), compile(source) + "\nreturn updateReadingProgress;")(...Object.values(dependencies));
  return { state, update, paper, readingWriteRef, paperNetworkSpaceRef };
}

test("failed reading saves leave the displayed persisted state and learning path unchanged", async () => {
  const harness = readingHarness(async () => new Response("failed", { status: 500 }));
  await harness.update(harness.paper, "mastered", "new note");
  assert.equal(harness.state.selected.readingStatus, "unread");
  assert.equal(harness.state.selected.readingNote, "original");
  assert.equal(harness.state.reload, 0);
  assert.equal(harness.state.saving, false);
  assert.match(harness.state.noteError, /Save failed/);
  assert.equal(harness.state.clearedDrafts.length, 0);
  assert.equal(harness.state.savedReadingId, undefined);
});

test("reading saves are single-flight and update the learning path only after persistence", async () => {
  let finish;
  let requests = 0;
  const harness = readingHarness((url) => { if (url.startsWith("/api/monitor")) return Promise.resolve(Response.json({})); requests++; return new Promise((resolve) => { finish = resolve; }); });
  const pending = harness.update(harness.paper, "mastered", "new note");
  assert.equal(harness.state.selected.readingStatus, "unread");
  assert.equal(harness.state.saving, true);
  await harness.update(harness.paper, "read");
  assert.equal(requests, 1);
  finish(Response.json({ ok: true }));
  await pending;
  assert.equal(harness.state.selected.readingStatus, "mastered");
  assert.equal(harness.state.monitor.historyPapers[0].readingNote, "new note");
  assert.equal(harness.state.reload, 1);
  assert.equal(harness.state.clearedDrafts.length, 1);
  assert.equal(harness.state.savedReadingId, "space-a:paper");
  assert.equal(harness.state.saving, false);
});

test("a late reading response cannot alter the next workspace or clear its pending write", async () => {
  let finish;
  const harness = readingHarness(() => new Promise((resolve) => { finish = resolve; }));
  const pending = harness.update(harness.paper, "mastered", "old workspace note");
  harness.paperNetworkSpaceRef.current = "space-b";
  const newWrite = new Map([["new-paper", {}]]);
  harness.readingWriteRef.current = newWrite;
  harness.state.selected = { id: "new-paper", readingStatus: "reading" };
  finish(Response.json({ ok: true }));
  await pending;
  assert.deepEqual(harness.state.selected, { id: "new-paper", readingStatus: "reading" });
  assert.equal(harness.state.reload, 0);
  assert.equal(harness.state.toast, "");
  assert.equal(harness.readingWriteRef.current, newWrite);
});


test("two papers can save independently without an older refresh replacing the newer note or toast",async()=>{
 const waiting=Promise.withResolvers(),started=Promise.withResolvers();
 let reads=0;
 const harness=readingHarness(async(url,init)=>{
   if(url.startsWith("/api/monitor")){
     if(++reads===1){started.resolve();return waiting.promise;}
     return Response.json({monitor:{papers:[{id:"other",readingNote:"saved B"}]}});
   }
   return Response.json({ok:true,note:JSON.parse(init.body).note.trim()});
 });
 const pending=harness.update(harness.paper,"read","saved A");
 await started.promise;
 const other={id:"other",readingNote:"",readingStatus:"unread"};
 harness.state.selected=other;
 harness.state.draft=" saved B ";
 await harness.update(other,"cited"," saved B ");
 assert.equal(harness.state.draft,"saved B");
 assert.equal(harness.state.saving,true);
 waiting.resolve(Response.json({monitor:{papers:[{id:"other",readingNote:""}]}}));
 await pending;
 assert.equal(harness.state.monitor.papers[0].readingNote,"saved B");
 assert.equal(harness.state.selected.readingNote,"saved B");
 assert.equal(harness.state.savedReadingId,"space-a:other");
 assert.match(harness.state.toast,/cited/);
 assert.equal(harness.state.saving,false);
});

test("HTTP success without a save acknowledgement keeps the draft",async()=>{
 const harness=readingHarness(async()=>Response.json({ok:false}));
 await harness.update(harness.paper,"read","do not lose");
 assert.match(harness.state.noteError,/Save failed/);
 assert.equal(harness.state.selected.readingNote,"original");
 assert.equal(harness.state.clearedDrafts.length,0);
});

test("learning detail navigation returns to the path and retains original-resource fallback", () => {
  const open = app.slice(app.indexOf("  const openLearningResource ="), app.indexOf("  const shareSnapshot ="));
  assert.match(open, /readSavedPaper<MonitorPaper>\(spaceId,paperId\)/);
  assert.match(open, /paperNetworkSpaceRef\.current !== spaceId/);
  assert.match(open, /openMonitorPaper\(paper, "learn"\)/);
  assert.match(app, /navigate\(paperReturnView\)/);
  assert.match(app, /paperReturnView === "learn" \? \(comparisonPractice\?/);
  assert.match(app, /"返回原核查任务" : "Return to original check"\):t\.learn/);
  assert.match(app, /<LearningStageWorkspace step=\{activeLearningStep\}/);
});

test("supplementary history remains readable without being presented as the required stage reading", async () => {
  const tree = LearningResourceList({ resources: [{ id: "monitor:history", title: "Preserved paper", url: "https://example.org/paper" }], locale: "zh", openingId: null, onOpen: () => {}, signals: () => [], supplementary: true });
  const html = renderToStaticMarkup(tree);
  assert.match(html, /Preserved paper/);
  assert.match(html, /阅读与笔记/);
  assert.doesNotMatch(html, /现在读/);
  const stage = await readFile(new URL("../app/components/learning-stage-workspace.tsx",import.meta.url),"utf8");
  assert.match(stage, /帮助理解主题，不计入本阶段完成/);
});

test("successful note edits immediately remove only their own derived UI memory, even if refresh fails",async()=>{
 const harness=readingHarness(async url=>url.startsWith('/api/monitor')?new Response('offline',{status:503}):Response.json({ok:true}));
 harness.state.monitor.preferenceSignals=[{id:'old',sourceType:'reading_note',sourcePaperId:'paper'},{id:'explicit',sourceType:'paper_feedback',sourcePaperId:'paper'},{id:'other',sourceType:'reading_note',sourcePaperId:'another'}];
 harness.state.monitor.readingMemories=[{paperId:'paper'},{paperId:'another'}];
 await harness.update(harness.paper,'reading','changed note');
 assert.deepEqual(harness.state.monitor.preferenceSignals.map(s=>s.id),['explicit','other']);
 assert.deepEqual(harness.state.monitor.readingMemories.map(s=>s.paperId),['another']);
 assert.equal(harness.state.noteError,'');
});
