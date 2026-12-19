import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { Miniflare } from "miniflare";
import * as audit from "../lib/discovery/abstract-audit.ts";
import * as selection from "../lib/discovery/candidate-selection.mjs";
import { isMonitorRouteProvenance, monitorPaperNotDismissedSql } from "../lib/monitor-route-planning.ts";
import { publicationText } from "../lib/publication-text.ts";
import { preferRequestedFinding } from "../lib/discovery/review-preference.ts";
import { firstArrivalPriority } from "../lib/discovery/query-evidence.ts";

// Run the checkpoint itself with the real eligibility rules and allocator.
const source = readFileSync(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("route.ts", source, ts.ScriptTarget.Latest, true);
const names = ["candidateHasReviewableEvidence", "candidateScreeningPriority", "candidateDirectionKey",
  "cleanText", "normalizedResearchText", "chooseBudgetedDeepCandidateIds", "finalizeEvidenceExcludedCandidates",
  "deepSelectionOrigin", "updateDeepSelectionDiagnostics"];
const helpers = ast.statements.filter(n => ts.isFunctionDeclaration(n) && names.includes(n.name?.text)
  || ts.isVariableStatement(n) && n.declarationList.declarations.some(d => d.name.getText(ast) === "GENERIC_TERMS"));
const start = source.indexOf('} else if (job.checkpoint === "enriching_abstracts") {');
const end = source.indexOf('} else if (job.checkpoint === "deep_reviewing") {', start);
assert.ok(start > 0 && end > start);
const stage = source.slice(source.indexOf("\n", start), end);
const js = ts.transpileModule(helpers.map(f => f.getText(ast)).join("\n") + "\nasync function run(){\n" + stage + "\n}",
  {compilerOptions: {target: ts.ScriptTarget.ES2022}}).outputText;
const full = "We derive error bounds for a class of finite difference approximations to the heat equation. For regular initial data the bound is uniform in the time step.";
const candidate = (id, extra = {}) => ({
  storedPaperId: id, canonicalId: id, doi: null, url: "https://example.org/" + id, venue: "Journal",
  title: "Estimates for the heat equation " + id, authors: "Example Authors", abstractText: full,
  provenance: [{sourceKey: "crossref", channel: "topic", queryKey: "q"}],
  horizon: "days", relevanceScore: 75, qualityScore: 75, citationCount: 2, ...extra,
});
async function replay({rows, selected, goal = "Heat equation error estimates", main = rows.map(c => c.canonicalId), change = () => {}, flags = {}, screen = {}}) {
  const data = new Map(rows.map(c => [c.canonicalId, c]));
  const work = {candidateIds: main, currentCandidateIds: main, deepIds: selected, deepCompletedIds: [],
    verificationIds: [], guardedFallbackIds: [], evidenceExcludedIds: [], rawCandidateCount: rows.length,
    newCandidateCount: rows.length, freshLaneActive: true, ...flags,
    screens: rows.filter(c => screen[c.canonicalId] !== null).map(({canonicalId}) =>
      ({canonicalId, isPaper: true, relevanceScore: 80, qualityScore: 75, ...screen[canonicalId]}))};
  const events = [], prepared = [], reads = [];
  const pendingCandidateQueue = async (_, space, ids) => {
    assert.equal(space, "sandbox");
    assert.ok(ids.length <= 320);
    reads.push([...ids]);
    return [...new Set(ids)].map(id => data.get(id)).filter(Boolean);
  };
  const deps = {...audit, ...selection, isMonitorRouteProvenance, monitorPaperNotDismissedSql, publicationText, firstArrivalPriority, preferRequestedFinding, work,
    pendingCandidateQueue, space: {id:"sandbox",description:goal}, database: {}, job: {id: "job"},
    DEEP_REVIEW_MAX_LIMIT: 12, CANDIDATE_WORK_QUEUE_LIMIT: 320, DEEP_REVIEW_LIMIT: 8,
    enrichDeepReviewAbstracts: async (_, __, batch) => {
      const missing = batch.filter(c => !audit.reviewableAbstract(c.abstractText));
      change(data);
      return {requested: missing.length, enriched: 0, checks: missing.map(c => ({id:c.canonicalId, ready:false,
        attempts:[{source:"crossref",outcome:"not_found"}]}))};
    },
    recordReliabilityEvent: async (_, e) => events.push(e),
    prepareReviewSources: async (_, __, ___, ____, papers) => prepared.push(...papers.map(c => c.canonicalId)),
    saveScanWorkQueue: async () => {}, setStage: async () => {}, continueAfterFreshLane: () => {}, finalizeMain: () => {},
  };
  const api = new Function(...Object.keys(deps), js + ";return {run,finalizeEvidenceExcludedCandidates}")(...Object.values(deps));
  await api.run();
  return {work, events, prepared, data, reads, finish: db =>
    api.finalizeEvidenceExcludedCandidates(db, "sandbox", work.evidenceExcludedIds, audit.parseAbstractChecks(work.abstractChecks))};
}

test("review budget can displace a paper without falsely blocking it for missing evidence", async () => {
  const {work, events, prepared} = await replay({rows: [candidate("a"), candidate("b")], selected: ["b"],
    screen: {a: {relevanceScore: 98, qualityScore: 95}}});
  assert.deepEqual(prepared, ["a"]);
  assert.deepEqual(work.evidenceExcludedIds, []);
  assert.deepEqual(events, []);
  assert.deepEqual(selection.evidenceReadyRescueCandidates([candidate("b")], work.evidenceExcludedIds,
    c => audit.reviewableAbstract(c.abstractText)).map(c => c.canonicalId), ["b"]);
});

test("restored candidates outside the original queue survive both no-op and successful enrichment", async () => {
  for (const abstractText of [full, ""]) {
    const {work, prepared} = await replay({rows: [candidate("a"), candidate("resume", {abstractText})],
      selected: ["resume"], main: ["a"], screen: {a:{isPaper:false}},
      change: data => data.set("resume",candidate("resume"))});
    assert.deepEqual(work.deepIds, ["resume"]);
    assert.deepEqual(prepared, ["resume"]);
    assert.deepEqual(work.evidenceExcludedIds, []);
    assert.ok(work.deepSelectionOrigins.resume);
  }
});

test("out-of-queue papers still need permission and current evidence", async () => {
  const {work, prepared} = await replay({rows: [candidate("a"), candidate("weak"), candidate("unknown"),
    candidate("incomplete",{authors:""}),candidate("gone",{abstractText:""}),candidate("swapped",{abstractText:""})],
    main:["a"], selected:["weak","unknown","incomplete","gone","swapped"],
    screen:{weak:{qualityScore:8},unknown:null},
    change: data => {data.delete("gone");data.set("swapped",candidate("swapped",{abstractText:"",url:"https://example.org/other"}));}});
  assert.deepEqual(prepared, ["a"]);
  assert.deepEqual(work.evidenceExcludedIds, []);
});

test("saved audits keep their slots and only an eligible, evidence-ready fallback keeps its exception", async () => {
  const {work, prepared} = await replay({rows: [candidate("a"),candidate("check"),candidate("fallback"),
    candidate("thin",{abstractText:""})], main:["a"], selected:["check","fallback","thin"],
    flags:{deepCompletedIds:["check"],verificationIds:["check"],guardedFallbackIds:["fallback","thin"]},
    screen:{check:null,fallback:{qualityScore:30},thin:{qualityScore:30}}});
  assert.deepEqual(work.guardedFallbackIds, ["fallback"]);
  assert.deepEqual(prepared, ["check","fallback","a"]);
  assert.deepEqual(work.evidenceExcludedIds, ["thin"]);
});

test("old evidence exclusions clear after recovery and replacements count only real evidence gaps", async () => {
  const {work, events} = await replay({rows: [candidate("a"),candidate("b"),candidate("gap",{abstractText:""}),
    candidate("c"),candidate("d")], selected:["d","gap"],flags:{evidenceExcludedIds:["c"]}});
  assert.deepEqual(work.evidenceExcludedIds, ["gap"]);
  assert.deepEqual(events.map(e=>[e.kind,e.metadata.removed,e.metadata.replacements]), [["deep_review_evidence_precheck",1,1]]);
});

test("final rejection only writes a checked, unchanged and still unavailable abstract in its own space", async () => {
  const ids = ["same","late","edited","different","fetched","hold","manual","hidden","legacy","recommended"];
  const rows = ids.map(id => candidate(id,{abstractText:""}));
  const {work, data, finish} = await replay({rows, selected:ids, flags:{freshLaneActive:false}});
  assert.deepEqual(work.evidenceExcludedIds, ids);
  // Replay a pre-deployment checkpoint without a revision, a completed lookup and a different edition.
  work.abstractChecks = work.abstractChecks.map(check => check.id === "legacy"
    ? {id:"legacy",ready:false,attempts:[]} : check);
  data.set("fetched", candidate("fetched"));
  data.set("different", candidate("different",{abstractText:"",title:"A different work"}));
  const mf = new Miniflare({host:"127.0.0.1",cf:false,modules:true,d1Databases:["DB"],
    script:'export default {fetch(){return new Response("QA")}}'});
  try {
    const db = await mf.getD1Database("DB");
    await db.batch([
      db.prepare("CREATE TABLE monitored_papers(id TEXT,space_id TEXT,canonical_id TEXT,doi TEXT,title TEXT,authors TEXT,url TEXT)"),
      db.prepare("CREATE TABLE paper_publication_versions(paper_id TEXT,space_id TEXT,preprint_url TEXT,journal_doi TEXT)"),
      db.prepare("CREATE TABLE paper_feedback(paper_id TEXT,space_id TEXT,feedback TEXT)"),
      db.prepare("CREATE TABLE paper_insights(paper_id TEXT,space_id TEXT,analysis_source TEXT,abstract_text TEXT,ever_recommended INTEGER,verification_json TEXT,llm_recommended INTEGER,screening_reason TEXT,updated_at TEXT)"),
    ]);
    for(const row of [...data.values(),candidate("other",{canonicalId:"same",abstractText:""})]){
      const space = row.storedPaperId === "other" ? "other" : "sandbox";
      await db.prepare("INSERT INTO monitored_papers VALUES(?,?,?,NULL,?,?,?)")
        .bind(row.storedPaperId,space,row.canonicalId,row.title,row.authors,row.url).run();
      await db.prepare("INSERT INTO paper_insights VALUES(?,?,'deepseek_screened',?,0,'',0,'Initial','')")
        .bind(row.storedPaperId,space,row.abstractText).run();
    }
    // These changes occur after the candidate snapshot returned by pendingCandidateQueue.
    await db.batch([
      db.prepare("UPDATE paper_insights SET abstract_text=? WHERE paper_id='late'").bind(full),
      db.prepare("INSERT INTO paper_publication_versions VALUES('edited','sandbox','https://example.org/v2',NULL)"),
      db.prepare("UPDATE paper_insights SET verification_json=? WHERE paper_id='hold'").bind('{"publicationHold":true}'),
      db.prepare("UPDATE paper_insights SET analysis_source='library' WHERE paper_id='manual'"),
      db.prepare("INSERT INTO paper_feedback VALUES('hidden','sandbox','not_relevant')"),
      db.prepare("UPDATE paper_insights SET ever_recommended=1 WHERE paper_id='recommended'"),
    ]);
    await finish(db);
    await finish(db);
    const changed = (await db.prepare("SELECT paper_id,screening_reason FROM paper_insights WHERE analysis_source='deepseek_rejected'").all()).results;
    assert.deepEqual(changed,[{paper_id:"same",screening_reason:"Initial · Abstract evidence unavailable after bounded enrichment"}]);
  } finally { await mf.dispose(); }
});

test("the screening checkpoint uses the lookup edition and skips a stale negative even if no retry was written", async () => {
  const first = source.indexOf('} else if (job.checkpoint === "enriching_screening_abstracts") {');
  const next = source.indexOf('} else if (job.checkpoint === "screening") {',first);
  assert.ok(first>0 && next>first);
  const stage = source.slice(source.indexOf("\n",first), next);
  const code = ts.transpileModule("async function run(){\n"+stage+"\n}", {
    compilerOptions:{target:ts.ScriptTarget.ES2022},
  }).outputText;
  const before = ["ready","changed","saved","audit"].map(id => candidate(id,{abstractText:""}));
  const after = [candidate("ready"),candidate("changed",{title:"A revised title",abstractText:""}),
    before[2],{...before[3],verificationPending:true}];
  const work = {candidateIds:before.map(c=>c.canonicalId),screens:before,deepCompletedIds:["saved"],verificationIds:[]};
  let read = 0;
  const deps = {...audit,work,space:{id:"sandbox",description:"Example"},database:{},job:{id:"id"},
    pendingCandidateQueue:async()=>read++ ? after : before,
    enrichDeepReviewAbstracts:async()=>({requested:4,enriched:1,checks:before.map(c=>({id:c.canonicalId,attempts:[],ready:false}))}),
    deferMissingScreenEvidence:async(_,space,papers,checks,pinned)=>{
      assert.equal(space,"sandbox");
      assert.deepEqual(papers,[before[1]]);
      assert.deepEqual(checks.map(c=>c.ready),[true,false,false,false]);
      assert.deepEqual([...pinned],["saved","audit"]);
      return new Set();
    },
    prepareReviewSources:async(_,__,___,____,papers)=>assert.deepEqual(papers,[after[0]]),
    saveScanWorkQueue:async()=>{}, setStage:async name=>assert.equal(name,"screening"),
  };
  await new Function(...Object.keys(deps),code+";return run()")(...Object.values(deps));
  assert.deepEqual(work.candidateIds,["ready","saved","audit"]);
  assert.deepEqual(work.screens.map(c=>c.canonicalId),work.candidateIds);
});

test("full queues retain the last screening record and a restored review without a broad read", async () => {
  const main = Array.from({length:320},(_,i)=>"queue-"+i);
  for (const checking of [false, true]) {
    const {reads,prepared} = await replay({main,rows:[candidate(main.at(-1)),candidate("resume")],
      selected:["resume"],screen:{resume:{qualityScore:99,relevanceScore:98}},
      flags:checking ? {deepCompletedIds:["resume"],verificationIds:["resume"]} : {}});
    assert.deepEqual(reads,[main,["resume"]]);
    // A high score in the backlog cannot replace the reserved fresh slot.
    assert.deepEqual(prepared,[checking ? "resume" : main.at(-1)]);
  }
});

test("the real checkpoint keeps the same budget and restores a matching short result to deep review", async () => {
  const goal = "Find a convergence guarantee for distributed consensus on delayed switching networks.";
  const query = "distributed consensus convergence delayed switching networks";
  const rows = [candidate("long", {title:"Consensus in fixed graphs",abstractText:"We study agreement under fixed delays and present a sequence of illustrative examples. ".repeat(18)}),
    candidate("result",{title:"Distributed consensus over delayed switching networks",abstractText:
      "We analyze a decentralised protocol with explicit communication delays. We establish a convergence guarantee for distributed consensus on delayed switching networks."})];
  const pick = flags => replay({rows, goal, flags, selected:["long"]});
  assert.deepEqual((await pick({})).prepared, ["long"]);
  const planned = await pick({frozenQueryPlan:{queries:{days:[query]}}});
  assert.deepEqual(planned.prepared, ["result"]);
  assert.deepEqual(planned.work.evidenceExcludedIds, []);
  assert.equal(planned.events.length, 0);
  const pinned = await pick({frozenQueryPlan:{queries:{days:[query]}},verificationIds:["long"]});
  assert.deepEqual(pinned.prepared, ["long"]);
});

test("the evidence checkpoint brings a reported result forward in a full queue without changing membership",async()=>{
  const goal = "Find a convergence guarantee for distributed consensus on delayed switching networks.";
  const query = "distributed consensus convergence delayed switching networks";
  const rows = [candidate("comparison",{title:"Consensus in fixed graphs",
    abstractText:"We study agreement under fixed delays and present a sequence of illustrative examples. ".repeat(18)}),
    candidate("guarantee",{title:"Distributed consensus over delayed switching networks",abstractText:
      "We analyze a decentralised protocol with explicit communication delays. We establish a convergence guarantee for distributed consensus on delayed switching networks."})];
  const selected=rows.map(c=>c.canonicalId);
  const pick=flags=>replay({rows,goal,flags,selected});
  assert.deepEqual((await pick({})).work.deepIds,selected);
  const frozenQueryPlan={queries:{days:[query]}};
  const ordered=await pick({frozenQueryPlan});
  assert.deepEqual(ordered.work.deepIds,["guarantee","comparison"]);
  assert.deepEqual(ordered.prepared,ordered.work.deepIds);
  assert.deepEqual(ordered.work.evidenceExcludedIds,[]);
  assert.equal(ordered.events.length,0);
  assert.deepEqual((await pick({frozenQueryPlan,verificationIds:["comparison"]})).work.deepIds,selected);
});
