import test from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence} from "../lib/recommendation-scope.ts";
import {replayQuestion} from "../lib/current-problem-evidence.ts";
import {prepareScopeEvidence} from "../lib/recommendation-scope.ts";

const request="协变量偏移下，加权共形预测有哪些有限样本覆盖保证？";
const english="What finite-sample coverage guarantees hold for weighted conformal prediction under covariate shift?";
const open="Does weighted conformal prediction have finite sample coverage guarantees under covariate shift?";
const theorem="We establish finite-sample coverage guarantees for weighted conformal prediction under covariate shift.";
const observed="In simulations we observe that weighted conformal prediction under covariate shift improves coverage with finite samples.";
const selection="Our weighted conformal method controls the false discovery rate in finite samples under covariate shift.";
const setting="We study weighted conformal prediction under covariate shift.";
const title="A study of finite-sample coverage guarantees for weighted conformal prediction under covariate shift";
function check(parts,{goal=request,abstract=parts.join(" "),name=title}={}){
 const [primary,...extra]=parts.map(quote=>({quote,evidenceId:"a"}));
 return checkScopeEvidence(goal,[{criterion:1,...primary,verdict:"supported",additionalEvidence:extra}],
  [{id:"a",text:abstract}],name,true);
}

test("selection, empirical rates, related work and incomplete quotes are not coverage guarantees",()=>{
 for(const goal of [request,english,open]){
  for(const part of [observed,selection,
   "We study whether weighted conformal prediction offers a finite-sample coverage guarantee under covariate shift.",
   "Previous work establishes finite-sample coverage guarantees for weighted conformal prediction under covariate shift.",
   "We conjecture a finite-sample coverage guarantee for weighted conformal prediction under covariate shift.",
   "In simulations weighted conformal prediction achieves finite-sample coverage under covariate shift.",
   "We establish asymptotic coverage guarantees for weighted conformal prediction under covariate shift.",
   "We establish finite-sample coverage guarantees for weighted conformal prediction under label shift.",
   theorem.replace("weighted","unweighted"),theorem.replace("weighted","non-weighted"),
   theorem.replace("coverage guarantees","guarantees for the coverage gap"),
   theorem.replace("coverage guarantees","estimates of empirical coverage"),
   theorem.replace("We establish","We seek to establish"),
   "We propose a method to restore finite-sample coverage guarantees for weighted conformal prediction under covariate shift.",
   "实验中发现协变量偏移下的加权共形预测可以改善有限样本覆盖率。"
  ])assert.equal(check([part],{goal}).passed,false,goal+" "+part);
  assert.equal(check(["finite-sample coverage guarantees"],{goal,abstract:theorem}).passed,false);
  assert.equal(check([selection],{goal,abstract:theorem+" "+selection}).passed,false);
  assert.equal(check([theorem],{goal,abstract:"It would be wrong to conclude: "+theorem}).passed,false);
  assert.equal(check([theorem],{goal,abstract:theorem+" The result was later retracted."}).passed,false);
 }
});

test("keep the authored conclusion tied to the method and shift in the quoted result",()=>{
 for(const goal of [request,english,open]){
  for(const quote of [theorem,"Under covariate shift, we prove a finite-sample marginal coverage guarantee for weighted conformal prediction.",
   "We prove finite-sample lower bounds on the coverage of weighted conformal prediction under covariate shift.",
   "我们证明了协变量偏移下加权共形预测的有限样本覆盖保证。"])
    assert.equal(check([quote],{goal}).passed,true,quote);
  const result="We prove a finite-sample coverage guarantee for this procedure.";
  for(const order of [[setting,result],[result,setting]])
    assert.equal(check(order,{goal,abstract:setting+" "+result}).passed,true);
  assert.equal(check([setting,result],{goal,abstract:setting+" We then consider another method. "+result}).passed,false);
  assert.equal(check([setting,"We prove a finite-sample coverage guarantee for a different procedure."],{goal}).passed,false);
 }
});

test("a proved negative result can answer an open question without authorizing a positive claim",()=>{
 const no="We prove that a finite-sample coverage guarantee is impossible for weighted conformal prediction under covariate shift.";
 assert.equal(check([no],{goal:open}).passed,true);
 assert.equal(check([no],{goal:request}).passed,false);
 assert.equal(check([no],{goal:english}).passed,false);
 assert.equal(check([no.replace("prove","suspect")],{goal:open}).passed,false);
});

test("coverage conditions remain specific to the question",()=>{
 const marginal=theorem.replace("coverage","marginal coverage");
 assert.equal(check([marginal],{goal:english.replace("coverage","conditional coverage")}).passed,false);
 assert.equal(check([marginal],{goal:request.replace("覆盖","条件覆盖")}).passed,false);
 assert.equal(check([marginal],{goal:request.replace("覆盖","边际覆盖")}).passed,true);
 assert.equal(check([selection],{goal:"Which error rate does weighted conformal selection control?"}).passed,true);
 assert.equal(check([observed],{goal:"Which simulations analyze coverage under covariate shift?"}).passed,true);
});

test("a prior verdict on a different error rate cannot restore a match in today's list",()=>{
 const plan=prepareScopeEvidence(request,true);
 const previous=(quote)=>({title,doi:null,url:"",verificationStatus:"verified",abstractText:quote,
   verificationJson:JSON.stringify({scopeEvidence:{passed:true},problemScopeEvidence:{passed:true,signature:"q",
     required:1,reason:"supported",checks:[{criterion:1,evidenceId:"abstract:1",quote}]}})});
 assert.ok(replayQuestion(previous(theorem),plan,"q"));
 assert.equal(replayQuestion(previous(selection),plan,"q"),undefined);
});

test("every step of a separately named procedure is present in its original order",()=>{
 const intro="We introduce Calibrated Residual Sets (CRS) to study group coverage under covariate shift.";
 const method="CRS uses importance-weighted conformal prediction to calibrate groups.";
 const detail="The method estimates group-specific quantiles using density-ratio weights.";
 const claim="We derive finite-sample lower bounds on group-wise coverage for the proposed procedure.";
 const parts=[intro,method,detail,claim];
 const abstract=parts.join(" ");
 for(const goal of [request,english,open]){
  for(const cites of [parts,[claim,intro,detail,method],[...parts].reverse()])assert.equal(check(cites,{abstract,goal}).passed,true);
  for(let i=0;i<4;i++)assert.equal(check(parts.filter((_,j)=>i!==j),{abstract,goal}).passed,false);
  for(const change of [
    [intro,method.replace("CRS","BASE"),detail,claim],
    [intro,method,detail.replace("The method","The baseline"),claim],
    [intro,method,detail,claim.replace("for the proposed procedure","for another model")],
    [intro,method,detail,claim.replace("group-wise coverage","the coverage gap")],
    [intro,method,detail,claim.replace("derive","aim to derive")],
    [intro,method,detail,claim.replace("lower bounds","upper bounds")],
    [intro,method.replace("importance-weighted","unweighted"),detail,claim],
    [intro,method,detail.replace("estimates","does not estimate"),claim]
  ])assert.equal(check(change,{goal}).passed,false,change.join(" "));
 }
 assert.equal(check(parts,{goal:english.replace("coverage","marginal coverage")}).passed,false);
 assert.equal(check(parts,{goal:english.replace("coverage","conditional coverage")}).passed,false);
});

test("a single citation cannot join results for different methods or subjects",()=>{
 const unrelated="We derive finite-sample coverage guarantees for a separate baseline.";
 for (const goal of [request,english,open]){
   for (const quote of [
    setting+" "+unrelated,
    setting+" "+"We establish finite-sample coverage guarantees for ordinary prediction sets.",
    setting.slice(0,-1)+"; "+unrelated,
    "We develop weighted conformal prediction under covariate shift, but establish finite-sample coverage guarantees only for the baseline.",
    "We derive finite-sample coverage guarantees for a different method and compare it with weighted conformal prediction under covariate shift.",
    "We review the literature on weighted conformal prediction under covariate shift. We prove finite-sample coverage guarantees for unweighted predictors.",
    "本文讨论协变量偏移下的加权共形预测。我们证明另一方法的有限样本覆盖保证。",
    "我们在协变量偏移下比较加权共形预测，但只证明基准方法的有限样本覆盖保证。",
   ])assert.equal(check([quote],{goal}).passed,false,quote);
   const wrong="We derive finite-sample coverage guarantees for this procedure, a competing baseline.";
   assert.equal(check([setting,wrong],{goal}).passed,false,wrong);
 }
});

test("a coverage guarantee refers to the procedure and the regime stated in the request",()=>{
 for(const bad of [
   "We derive finite-sample coverage guarantees for weighted conformal prediction in the absence of covariate shift.",
   "We derive finite-sample coverage guarantees for weighted conformal prediction under no covariate shift.",
   "We prove finite-sample coverage guarantees for weighted conformal prediction only before covariate shift.",
   "We derive finite-sample coverage guarantees for weighted conformal prediction outside the covariate shift setting.",
   "We show a finite-sample coverage guarantee for nonweighted conformal prediction under covariate shift.",
   "我们证明无协变量偏移时加权共形预测的有限样本覆盖保证。",
   "我们证明协变量偏移下非加权共形预测满足有限样本覆盖保证。",
 ])assert.equal(check([bad]).passed,false,bad);
});
