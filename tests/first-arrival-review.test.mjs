import {supplementTopics} from "../lib/problem-query-plan.ts";
import {crossrefEditionPeer} from "../lib/discovery/registered-editions.ts";
import {partitionPreprintNotices} from '../lib/discovery/preprint-integrity.ts';
import {discoveryAdmission,promisingTitle} from "../lib/discovery/admission.ts";
import { domainPriority } from "../lib/discovery/domain-coverage.mjs";
import {discoveryReceipts} from "../lib/discovery/receipts.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import {crossrefJournalIdentity} from "../lib/registry-identities.ts";
import {arxivPublicationUrl, preprintDoi} from "../lib/publication-versions.ts";
import {crossrefOnlineDate,crossrefPublicationDate,isConferenceChapter} from "../lib/discovery/crossref.ts";
import { createFirstArrivalQueue, firstArrivalPriority } from "../lib/discovery/query-evidence.ts";

const route = readFileSync(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("monitor.ts", route, ts.ScriptTarget.Latest, true);
function realFunction(name, deps) {
  const fn = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  const js = ts.transpileModule(fn.getText(ast), {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText;
  return new Function(...Object.keys(deps), js + ";return " + name)(...Object.values(deps));
}
const candidate = name => ({
  canonicalId: name, title: name, abstractText: "We measured polymer conductivity and found improved conductivity in the polymer. ".repeat(7),
  doi: name, publishedAt: "2026-12-08", provenance: [], relevanceScore: 80
});

test("an eligible first arrival starts while the directory is still pending and every later result is merged", async () => {
  const directory = Promise.withResolvers();
  const openAlex = Promise.withResolvers();
  const published = Promise.withResolvers();
  const first = candidate("first"), late = candidate("late"), other = candidate("other");
  const ineligible = {...candidate("no abstract"), abstractText: ""};
  const deps = {
    coalesceDiscoveredPublications: async items => [...new Map(items.map(item=>[item.canonicalId,item])).values()],
    supplementTopics, partitionPreprintNotices, discoveryAdmission, promisingTitle, discoveryReceipts, createFirstArrivalQueue, firstArrivalPriority, createCrossrefReader: () => ({metrics: {}, trace: {}}), publicVenueHeads: () => () => {},
    setScanSource: async () => {}, routeDiscoveryQueries: async () => [], discoveryQueries: () => [],
    prioritizeDiscoveryPlans: async () => [], fetchOnlineJournalCandidates: () => directory.promise,
    fetchSemanticScholarHorizon: async () => [ineligible], fetchOpenAlexHorizon: () => openAlex.promise,
    fetchArxivHorizon: async () => [], fetchDataCiteArxivHorizon: async () => [],
    fetchCitationFrontier: async () => [], recentInEdition: () => true, shanghaiDateKey: () => "2026-12-09",
    domainPriority, relevanceSignals: () => ({score: 1}), discoveryCalibrationSignals: () => ({priorityBoost: 0}),
    scoreCandidate: x => ({...x, qualityScore: 82}), candidateHasReviewableEvidence: x => Boolean(x.abstractText),
    candidateScreeningPriority: x => x.qualityScore, shortlistByQueryEvidence: (items, _queries, n) => items.slice(0, n),
    normalizeWorkTitle: title => title, HORIZON_POOL_LIMITS: {days: 80}
  };
  const offers = [];
  const fetchHorizon = realFunction("fetchHorizon", deps);
  let complete = false;
  const pending = fetchHorizon({}, {id:"s",description:"polymer conductivity"}, {key:"days"}, new Date("2026-12-09"), [], [], "general", 0, "job", 0, undefined,
    async (paper, timing) => { offers.push(paper.canonicalId); assert.ok(timing.firstAnyCandidateArrivalMs <= timing.firstCandidateArrivalMs); published.resolve(); }
  ).then(result => { complete = true; return result; });
  await new Promise(resolve => setImmediate(resolve));
  const withdrawal={...candidate("held"),title:"WITHDRAWN: Improved polymer conductivity"};
  openAlex.resolve([withdrawal, first, other]);
  await published.promise;
  assert.equal(complete, false);
  directory.resolve([late, first]);
  const result = await pending;
  assert.deepEqual(offers, ["first"]);
  assert.equal(result.rawCount, 6);
  assert.ok(result.receipts.rows.some(row=>row[3]==="publication_hold" && row[5]==="held"));
  assert.deepEqual(result.candidates.map(x => x.canonicalId).sort(), ["first","late","other"]);
  assert.ok(result.sourceTiming.allSourcesSettledMs >= result.sourceTiming.firstCandidateArrivalMs);
});

function reviewFixture({qualified = true, existing = false, spareBudget = true, audit = ["correct", "pass"]} = {}) {
  const events = [], snapshots = [];
  const work = {horizonStats:{days:{}}, currentCandidateIds:[], discoveredCandidateIds:[],
    freshLaneReviewedIds:[], screens:[], verificationAttempts:{}};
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

test("a pending first audit hands the slot to the strongest subsequent arrival before the source window closes", async () => {
  const first = Promise.withResolvers(), second = Promise.withResolvers();
  const calls = [];
  const queue = createFirstArrivalQueue(p => p, async paper => {
    calls.push(paper);
    if (calls.length === 1) { await first.promise; return "next"; }
    second.resolve(); return "stop";
  }, 2);
  queue.offer([{item:"first",priority:4}]);
  queue.offer([{item:"related",priority:3}, {item:"first",priority:10}]);
  queue.offer([{item:"direct",priority:7}]);
  assert.deepEqual(calls,["first"]);
  first.resolve();
  await second.promise;
  await queue.settle();
  queue.offer([{item:"third",priority:8}]);
  assert.deepEqual(calls,["first","direct"]);
});

test("frozen query terms in future plans alone cannot occupy the early review slots", () => {
  for (const [query, direct, indirect] of [
    ["polymer conductivity pressure", "We measured polymer conductivity under pressure and found a 15% increase.", "We discuss durability. Future work could measure polymer conductivity under pressure."],
    ["kernel convergence bound", "We prove a tighter kernel convergence bound for dependent samples.", "Kernel convergence bounds are an open question. We provide historical context."],
    ["TESS transit radial velocity mass", "We determined the mass of the TESS transit planet using radial velocity data.", "We examined TESS transit candidates for radial velocity follow-up. Future work could measure mass."]
  ]) {
    const assess=firstArrivalPriority(query,[query]);
    const strong=assess({title:query,abstractText:direct}), weak=assess({title:query,abstractText:indirect});
    assert.equal(strong.direct,true);
    assert.equal(weak.direct,false);
    assert.ok(strong.score > weak.score);
  }
});

test("Crossref records keep an explicit online date and a repository DOI remains a preprint", async () => {
  const normalize = realFunction("normalizeItem", {crossrefEditionPeer,cleanText: s=>s, PAPER_TYPES:new Set(["journal-article","posted-content"]),
    isResearchPaper:()=>true, publicationDate:crossrefPublicationDate, crossrefOnlineDate, preprintDoi, arxivPublicationUrl, crossrefJournalIdentity,isConferenceChapter});
  const item = {title:["Work"], DOI:"10.1234/published", type:"journal-article", "container-title":["Journal"],
    "published-print":{"date-parts":[[2026,10,1]]}, "published-online":{"date-parts":[[2026,12,8]]}};
  const journal = await normalize(item,"days");
  assert.equal(journal.version.journalPublishedOnline, "2026-12-08");
  assert.equal(journal.publishedAt, "2026-12-08");
  const uncertain = await normalize({...item,"published-online":{"date-parts":[[2026,12]]}},"months");
  assert.equal(uncertain.version.journalPublishedOnline, null);
  const digitized=await normalize({...item,"published-print":{"date-parts":[[1948,7]]}},"years");
  assert.equal(digitized.version.journalPublishedOnline,null);
  assert.equal(digitized.publishedAt,"1948-07");
  const repository = await normalize({...item,type:"posted-content",DOI:"10.48550/arXiv.2612.12345"},"months");
  assert.equal(repository.version.journalDoi,undefined);
  assert.equal(preprintDoi("10.1101/gad.123456"),false);
  assert.equal(preprintDoi("10.1101/2024.01.02.123456"),true);
  assert.equal(repository.version.preprintUrl,"https://arxiv.org/abs/2612.12345");
  const chapter={...item,type:"book-chapter",author:[{family:"Sample"}],title:["An analysis of random iterative algorithms"],
    "container-title":["Proceedings of the Annual Symposium on Algorithms"]};
  assert.equal((await normalize(chapter,"years")).version.journalDoi,"10.1234/published");
  for(const changed of [{DOI:""},{author:[]},{"container-title":["Algorithms handbook"]},{"container-title":["Proceedings of the Society"]},{title:["Preface to the annual symposium"]}])
    assert.equal(await normalize({...chapter,...changed},"years"),null);
});
