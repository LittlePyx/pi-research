import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const route = readFileSync(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("monitor.ts", route, ts.ScriptTarget.Latest, true);
function realFunction(name, deps) {
  const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  const js = ts.transpileModule(fn.getText(ast), {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText;
  return new Function(...Object.keys(deps), js + ";return " + name)(...Object.values(deps));
}
const candidate = name => ({
  canonicalId: name, title: name, abstractText: "Long and directly relevant evidence. ".repeat(16),
  doi: name, publishedAt: "2026-12-08", provenance: [], relevanceScore: 80
});

test("an eligible first arrival starts while the directory is still pending and every later result is merged", async () => {
  const directory = Promise.withResolvers();
  const openAlex = Promise.withResolvers();
  const published = Promise.withResolvers();
  const first = candidate("first"), late = candidate("late"), other = candidate("other");
  const ineligible = {...candidate("no abstract"), abstractText: ""};
  const deps = {
    createCrossrefReader: () => ({metrics: {}, trace: {}}), publicVenueHeads: () => () => {},
    setScanSource: async () => {}, routeDiscoveryQueries: async () => [], discoveryQueries: () => [],
    prioritizeDiscoveryPlans: async () => [], fetchOnlineJournalCandidates: () => directory.promise,
    fetchSemanticScholarHorizon: async () => [ineligible], fetchOpenAlexHorizon: () => openAlex.promise,
    fetchArxivHorizon: async () => [], fetchDataCiteArxivHorizon: async () => [],
    fetchCitationFrontier: async () => [], recentInEdition: () => true, shanghaiDateKey: () => "2026-12-09",
    relevanceSignals: () => ({score: 1}), discoveryCalibrationSignals: () => ({priorityBoost: 0}),
    scoreCandidate: x => ({...x, qualityScore: 82}), candidateHasReviewableEvidence: x => Boolean(x.abstractText),
    candidateScreeningPriority: x => x.qualityScore, shortlistByQueryEvidence: (items, _queries, n) => items.slice(0, n),
    normalizeWorkTitle: title => title, HORIZON_POOL_LIMITS: {days: 80}
  };
  const offers = [];
  const fetchHorizon = realFunction("fetchHorizon", deps);
  let complete = false;
  const pending = fetchHorizon({}, {id:"s",description:"topic"}, {key:"days"}, new Date("2026-12-09"), [], [], "general", 0, "job", 0, undefined,
    async (paper, timing) => { offers.push(paper.canonicalId); assert.ok(timing.firstAnyCandidateArrivalMs <= timing.firstCandidateArrivalMs); published.resolve(); }
  ).then(result => { complete = true; return result; });
  await new Promise(resolve => setImmediate(resolve));
  openAlex.resolve([first, other]);
  await published.promise;
  assert.equal(complete, false);
  directory.resolve([late, first]);
  const result = await pending;
  assert.deepEqual(offers, ["first"]);
  assert.equal(result.rawCount, 5);
  assert.deepEqual(result.candidates.map(x => x.canonicalId).sort(), ["first","late","no abstract","other"]);
  assert.ok(result.sourceTiming.allSourcesSettledMs >= result.sourceTiming.firstCandidateArrivalMs);
});

function reviewFixture({qualified = true, existing = false, spareBudget = true, audit = ["correct", "pass"]} = {}) {
  const events = [], snapshots = [];
  const work = {horizonStats:{days:{}}, currentCandidateIds:[], discoveredCandidateIds:[],
    freshLaneReviewedIds:[], verificationAttempts:{}};
  const db = {prepare: () => ({bind: () => ({run: async () => events.push("visible")})})};
  const deps = {
    MONITOR_MINIMUM_NEW_SCAN_ANALYSIS_CALLS: 3, VERIFICATION_ATTEMPT_LIMIT: 2,
    readMonitorAnalysisBudget: async () => ({available: spareBudget}),
    persistCandidatePool: async (_db, _space, [paper]) => {
      assert.deepEqual(paper.provenance, []); return {newCanonicalIds: existing ? [] : ["stored"], queuedForReviewCount: 1};
    },
    saveScanWorkQueue: async (_db, _job, queue) => snapshots.push(structuredClone(queue)),
    quickScreenCandidates: async (_db,_space,_user,[paper]) => {assert.equal(paper.canonicalId,"stored"); events.push("screen"); return {screens:[{qualified}]};},
    persistQuickScreens: async (_db,_space,screens) => screens,
    isPrimaryDeepCandidate: s => s.qualified, reviewCandidates: async (...args) => {
      assert.equal(args.at(-1), false); events.push("deep"); return [{canonicalId:"stored",verificationRetryable:true}];
    },
    hasCompleteRecommendationDraft: () => true, shanghaiDateKey: () => "2026-12-09",
    verifyRecommendationBatch: async ({researchScope, reviews}) => {
      assert.equal(researchScope,"original scope");
      const result = audit.shift(); events.push("verify:" + result);
      return [{...reviews[0], verificationRetryable:result === "correct", published:result === "pass"}];
    },
    persistReviewBatch: async (_db,_space,_job,_papers,reviews) => reviews,
    persistRecommendationAuditBatch: async (_db,_space,_job,_papers,[review]) => events.push(review.published ? "audit:pass" : "audit:other"),
    isPublishedRecommendation: x => x.published, MonitorLeaseLostError: class extends Error {},
    isNonRetryableDeepSeekError: () => false, workspaceOverloadResponse: () => false,
    recordReliabilityEvent: async () => events.push("defer"), MONITOR_MODEL:"test", monitorErrorCode: () => "error"
  };
  const timing = {discoverStartedAtMs:Date.now()};
  const run = () => realFunction("reviewFirstArrival", deps)(db,{id:"space"},"user",[],candidate("source"),work,"job","lock","key","original scope",timing, async () => {});
  return {run,events,work,timing,snapshots};
}
test("early publication waits for the original screening, draft and successful independent audit, including correction", async () => {
  const f = reviewFixture();
  await f.run();
  assert.deepEqual(f.events,["screen","deep","verify:correct","audit:other","verify:pass","audit:pass","visible"]);
  assert.equal(f.work.verificationAttempts.stored,2);
  assert.deepEqual(f.work.freshLaneReviewedIds,["stored"]);
  assert.deepEqual(f.work.currentCandidateIds,["stored"]);
  assert.ok(f.timing.firstPublishedVerificationPassedMs >= f.timing.firstPublishedVerificationStartedMs);
  assert.ok(f.snapshots.some(s => s.firstArrivalId === "stored" && !s.verificationAttempts.stored));
});
test("duplicates, tight budgets, screening rejections and unapproved audits do not publish", async () => {
  for (const [options, expected] of [
    [{existing:true}, []], [{spareBudget:false}, []], [{qualified:false}, ["screen"]],
    [{audit:["reject"]}, ["screen","deep","verify:reject","audit:other"]],
    [{audit:["correct","correct"]}, ["screen","deep","verify:correct","audit:other","verify:correct","audit:other"]]
  ]) {
    const f=reviewFixture(options); await f.run();
    assert.deepEqual(f.events,expected);
    assert.equal(f.timing.firstPublishedVerificationPassedMs,undefined);
  }
});
