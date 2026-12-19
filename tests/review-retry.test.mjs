import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { readDraftReviews, ReviewDraftError } from "../lib/review-draft.ts";
import { sameReviewContext } from "../lib/review-context.ts";
import { mathematicalFactRules } from "../lib/discovery/qualified-bounds.ts";
import { coverageFactRules } from "../lib/discovery/coverage-evidence.ts";
import { resultFactRules } from "../lib/recommendation-scope.ts";

const route = readFileSync(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8");
const tree = ts.createSourceFile("monitor.ts", route, ts.ScriptTarget.Latest, true);
const fn = tree.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === "reviewCandidates");
const js = ts.transpileModule(fn.getText(tree), { compilerOptions:{target:ts.ScriptTarget.ES2022} }).outputText;

function fixture(scenario) {
  const messages=[], states=[], usages=[];
  const question="读".repeat(500)+"只接受论文自己给出的下界";
  const goal={id:"q",track_id:"t",objective:"Read and compare",question};
  const scope="二元删除信道", paper={canonicalId:"id",title:"Paper",abstractText:"Study abstract."};
  const deps={
    cleanText:s=>s, parseVenues:()=>[], directionDiscoverySignal:()=>null, domainCoveragePrompt:()=>"domain",
    shanghaiDateKey:()=>"date", routeReviewOrigins:()=>[], developmentAnalysisUnbounded:()=>false,
    usageCount:(_,scope)=>scenario==="last"&&messages.length&&scope==="monitor-space:s"?10:0,
    isNonRetryableDeepSeekError:()=>false, workspaceOverloadResponse:()=>null, setTimeout:fn=>fn(),
    MONITOR_GLOBAL_DAILY_ANALYSIS_LIMIT:10, MONITOR_WORKSPACE_DAILY_ANALYSIS_LIMIT:10, MONITOR_SPACE_DAILY_ANALYSIS_LIMIT:10,
    REVIEW_BATCH_SIZE:14, RECOMMENDATION_THRESHOLD:72, MONITOR_MODEL:"offline",
    DEEP_REVIEW_PRIMARY_TIMEOUT_MS:30000, DEEP_REVIEW_RETRY_TIMEOUT_MS:20000,
    SCOPE_EVIDENCE_RULE:"SCOPE", ABSTRACT_SCOPE_RULE:"ABSTRACT", MEASUREMENT_DRAFT_RULE:"MEASURE", mathematicalFactRules, coverageFactRules, resultFactRules,
    fetch:()=>{throw Error("unexpected network")}, readDraftReviews, ReviewDraftError, sameReviewContext,
    readReviewContext:()=>({
      activeProblems:{results:messages.length&&scenario==="removed"?[]:[goal]},
      mapTracks:{results:[{id:"t",title_zh:"方向",title_en:"Direction",summary_en:"Short"}]},
    }),
    recordUsage:async(_,scope,date,input,output)=>{
      usages.push({scope,date,input,output});
      if(scenario==="storage"&&scope==="monitor-space:s")throw Error("usage unavailable");
    },
    deepSeekFetch:async(_fetch,_url,init)=>{
      const body=JSON.parse(init.body);
      messages.push({prompt:body.messages.at(-1).content,cap:body.max_tokens});
      if(scenario==="slow")throw new DOMException("timeout","TimeoutError");
      const row={canonicalId:"id",isPaper:true,recommended:true,qualityScore:90,relevanceScore:90,whyReadZh:"not-for-retry"};
      const content=JSON.stringify({reviews:scenario==="duplicate"?[row,row]:[row]});
      return Response.json({choices:[{message:{content}}],usage:{prompt_tokens:17,completion_tokens:5}});
    },
  };
  const review=new Function(...Object.keys(deps),js+";return reviewCandidates;")(...Object.values(deps));
  const db={prepare:query=>({bind:value=>({
    first:()=>({profile_key:"math"}),
    run:()=>{assert.match(query,/UPDATE monitor_scan_jobs SET current_source/);states.push(value)},
  })})};
  const run=()=>review(db,{id:"s",name:"Space",description:scope,negativeExamples:"exclude-drift"},"anonymous:offline",[],[paper],"job","token","fixture");
  return {run,messages,states,usages,question,scope};
}

test("exactly one retry preserves a long question, exclusions, evidence rules and output caps",async()=>{
  const {run,messages,states,usages,question,scope}=fixture("incomplete");
  await assert.rejects(run(),ReviewDraftError);
  assert.deepEqual(messages.map(r=>r.cap),[2400,1800]);
  for(const {prompt} of messages) {
    for(const text of [question,scope,"exclude-drift","SCOPE","ABSTRACT","MEASURE","researchProblemId","Study abstract."])
      assert.ok(prompt.includes(text),text);
    assert.doesNotMatch(prompt,/not-for-retry/);
  }
  assert.match(messages[1].prompt,/incomplete fields.*whyReadZh/);
  assert.match(states[0],/缺少/);
  assert.equal(usages.length,6);
  assert.ok(usages.every(u=>u.input===17&&u.output===5));
});

test("a removed problem, a spent budget and failed accounting each prevent a second request",async()=>{
  for(const [kind,message] of [["removed",/directions changed/],["last",/budget reached/],["storage",/usage unavailable/]]) {
    const {run,messages}=fixture(kind);
    await assert.rejects(run(),message);
    assert.equal(messages.length,1,kind);
  }
});

test("duplicate reviews and timeouts have distinct progress and never get a third attempt",async()=>{
  for(const [kind,message,progress] of [["duplicate",/exactly once/,/一一对应/],["slow",/timeout/,/响应较慢/]]) {
    const {run,messages,states}=fixture(kind);
    await assert.rejects(run(),message);
    assert.equal(messages.length,2);
    assert.equal(states.length,1);
    assert.match(states[0],progress);
  }
});
