import test from "node:test";
import { preferRequestedFinding } from "../lib/discovery/review-preference.ts";
import assert from "node:assert/strict";
import { requestedReviewFinding } from "../lib/discovery/query-evidence.ts";

const query="weighted conformal prediction covariate shift finite sample coverage";
const ask="协变量偏移下，加权共形预测有哪些有限样本覆盖保证？";
const title="Weighted conformal prediction for a shifted target sample";
const intro="We investigate the validity of weighted prediction sets under a sampling change. ";
const theorem="We prove a finite-sample coverage guarantee for weighted conformal prediction under covariate shift with a known ratio.";
const first="We derive three results on calibration. ";
const numbered="Under covariate shift with overlap, weighted conformal prediction restores finite-sample marginal coverage guarantees (Theorem 2).";
const match=(text,goal=ask,q=query,t=title)=>requestedReviewFinding(goal,[q])?.({title:t,abstractText:text});

test("explicit requests for finite sample coverage can locate an authored guarantee in one sentence",()=>{
 for(const goal of [ask,"加权共形预测在协变量偏移下有什么有限样本覆盖率保证？",
  "在协变量偏移下请找有有限样本覆盖保证的加权共形预测论文。",
  "协变量偏移下的加权共形预测有什么有限样本覆盖保证？只给经验覆盖率的不算。",
  "What finite-sample coverage guarantees hold for weighted conformal prediction under covariate shift?"]) {
  assert.equal(match(intro+theorem,goal),"requested",goal);
  assert.equal(match(first+numbered,goal),"requested",goal);
 }
});

test("open questions, omitted restrictions and unrelated searches stay in the normal order",()=>{
 for(const goal of ["协变量偏移下加权共形预测是否有有限样本覆盖保证？",
  "加权共形预测在协变量偏移下真的有有限样本覆盖保证吗？", "请找没有有限样本覆盖保证的协变量偏移下加权共形预测方法。",
  "Does weighted conformal prediction have finite sample coverage guarantees under covariate shift?",
  "What if weighted conformal prediction has no finite-sample coverage guarantee under covariate shift?",
  "有什么有限样本覆盖保证？","协变量偏移下共形预测有什么有限样本覆盖保证？",ask+"还要有条件覆盖。",ask+"不要只给边际覆盖。",ask+"只看2025年的。",
  ask.replace("有限样本","分组有限样本"),ask.replace("加权","不加权"),ask.replace("覆盖","覆盖缺口"),
  ask.replace("协变量","标签"),ask.replace("有什么","是否").replace("有哪些","有无"),ask+"给出失效反例。"]) {
  assert.equal(match(intro+theorem,goal),undefined,goal);
 }
 for(const q of [query+" iid",query.replace("weighted","unweighted"),query.replace("covariate","concept"),query+" OR classification",query.replace("finite sample","")]){
  assert.equal(match(intro+theorem,ask,q),undefined,q);
 }
});

test("an attribution, empirical coverage and scope fragments cannot donate a theorem",()=>{
 for(const text of [
  first+"Earlier work shows the following. "+numbered,first+"The paper of Lee et al. proves the following. "+numbered,
  intro+"Prior work states that we prove a finite-sample coverage guarantee for weighted conformal prediction under covariate shift.",
  intro+"We prove a finite-sample coverage guarantee for conformal prediction under covariate shift. Weighted conformal prediction is a baseline.",
  intro+theorem.replace("under covariate shift","under label shift. We evaluate coverage under covariate shift"),
  intro+theorem.replace("coverage guarantee","error bound on the coverage gap"),intro+theorem.replace("weighted","unweighted"),
  intro+theorem.replace("prove","cannot prove"),intro+theorem+" The proof has since been withdrawn.",
  intro+theorem+" A counterexample invalidates our main result.",intro+theorem+" The theorem does not hold in general.",
  first+numbered.replace("restores","may restore"),first+numbered.replace("weighted","non-weighted"),numbered,
  intro+"We measure 93% empirical coverage of weighted conformal prediction under covariate shift from finite samples."
 ])assert.notEqual(match(text),"requested",text);
 assert.notEqual(match(intro+theorem,ask,query,"Correction to "+title),"requested");
});

test("preserve possible answers and distinguish empirical rates or another error target",()=>{
 const coverage="We measure worst-region coverage from 0.34 to 0.82 in simulations with a calibration sample. The intervals widen at the most difficult sites.";
 const selection="We introduce weighted conformal selection, a procedure that controls the false discovery rate in finite samples under covariate shift.";
 assert.equal(match(coverage),"indirect");
 assert.equal(match(selection,ask,query,"Selective inference using conformal methods"),"indirect");
 for(const text of [coverage+" We also derive a coverage bound.",selection+" Prediction sets also have finite sample coverage.",
  intro+"The confidence sets we construct have finite-sample guarantees that hold for any regression model.",
  intro+"We prove that no finite-sample coverage guarantee is possible for this class of methods.",
  intro+"We derive finite-sample lower bounds for weighted group-wise coverage under covariate shift.",
  intro+"We give a counterexample using simulated data in which coverage falls from 0.90 to 0.45."])
   assert.equal(match(text),undefined,text);
});

test("one aligned bilingual rule must cover the topic and any required setting",()=>{
 const aligned={subject:["conformal prediction","共形预测"],focus:["有限样本覆盖保证","finite sample coverage"],context:["covariate shift","协变量偏移"]};
 const result=topics=>requestedReviewFinding(ask,[query],topics)?.({title,abstractText:intro+theorem});
 assert.equal(result([aligned]),"requested");
 assert.equal(result([{...aligned,context:[]}]),"requested");
 for(const topics of [[aligned,aligned],[{...aligned,focus:[]}],[{...aligned,context:["label shift"]}],[{...aligned,focus:["empirical accuracy"]}],[{...aligned,subject:["weighted test loss"]}]])
  assert.equal(result(topics),undefined);
});

test("protect a first pair and all reservations when another weighted result remains in the pool",()=>{
 const plan={queries:{days:[query]}};
 const item=(canonicalId,abstractText,extra={})=>({
  canonicalId,horizon:"days",directionKey:"branch:papers",isCurrentDiscovery:true,
  score:10,isRouteOrigin:false,qualityQueueLane:"",evidenceReady:true,
  primary:{relevanceScore:81,qualityScore:76},candidate:{title,abstractText,priorityVenue:false},...extra,
 });
 const empirical=item("observed","We measure worst-region coverage from 0.34 to 0.82 in simulations with a calibration sample. The intervals widen at the most difficult sites.");
 const other=item("other",intro+"We report uncertainty in a finite set of prediction models.");
 const retained=item("retained",intro+"We derive a bound on the coverage gap under general joint distribution shift.");
 const finding=item("theorem",intro+theorem);
 const choose=(selected,proposed=finding,options={},pinned=new Set())=>preferRequestedFinding(
  selected,selected.includes(proposed)?selected:[...selected,proposed],pinned,ask,plan,options.last
 ).map(x=>x.canonicalId);
 const pair=[empirical,other];
 const regular=[...pair,retained];
 assert.deepEqual(choose(pair),["observed","other"]);
 assert.deepEqual(choose([empirical,finding]),["theorem","observed"]);
 assert.deepEqual(choose(pair,finding,{last:true}),["theorem","other"]);
 assert.deepEqual(choose(regular),["theorem","other","retained"]);
 for(const extra of [{horizon:"months"},{isRouteOrigin:true},{qualityQueueLane:"new"},{evidenceReady:false},{isCurrentDiscovery:false},
  {candidate:{...finding.candidate,verificationPending:true}},
  {primary:{qualityScore:74,relevanceScore:88}},{primary:{qualityScore:78,relevanceScore:80}},{directionKey:"branch:else"}]){
  assert.deepEqual(choose(regular,{...finding,...extra}),["observed","other","retained"]);
 }
 assert.deepEqual(choose(regular,finding,{},new Set(["observed"])),["observed","other","retained"]);
});

// Independent controls for scope, attribution and retractions. An
// ineligible sentence stays in its usual position for scientific review.
test("a mention of somebody else's result is not the paper's guarantee",()=>{
 for(const text of [
  "We summarize an earlier study. "+first+numbered,
  "We quote a theorem from a paper by Smith. "+theorem,
  "Smith and Chen (2022) state the following. "+theorem,
  "We review the proof in a textbook. "+theorem,
  "We reproduce a claim from Smith (2021). "+theorem,
  "In Smith's article, three results are established. "+numbered,
  "We explain why several results are established in the literature. "+numbered,
  "A textbook lists the following results. "+first+numbered,
  first+numbered.replace("(Theorem 2)","according to Smith (Theorem 2)"),
  first+numbered.replace("(Theorem 2)","as reported by Chen (Theorem 2)"),
  intro+theorem.replace("with a known ratio.","as stated by Smith (2020).")
 ])assert.equal(match(text),undefined,text);
});

test("do not promote a conditional quote, unsupported premise or correction",()=>{
 for(const text of [
  intro+theorem+" This claim is incorrect.",
  intro+theorem+" The theorem is false.",
  intro+theorem+" The original proof contains a gap.",
  intro+theorem+" Our proof is flawed.",
  intro+theorem+" These results have been superseded.",
  intro+theorem+" We retract this claim.",
  intro+theorem.replace("with a known ratio.","is false."),
  intro+theorem.replace("with a known ratio.","is unattainable in general."),
  intro+theorem.replace("with a known ratio.","requires unsupported conditions."),
  intro+theorem.replace("with a known ratio.","assuming an oracle that is unavailable."),
  first+numbered.replace("(Theorem 2)","is a misconception (Theorem 2)"),
  first+numbered.replace("with overlap","with no valid proof"),
  first+numbered.replace("restores","might restore"),
  first+numbered+" A numerical example contradicts this conclusion.",
  first+numbered+" We have found an error in Theorem 2."
 ])assert.equal(match(text),undefined,text);
});

test("other coverage statements keep their place even when selection is also discussed",()=>{
 const selection="We introduce weighted conformal selection, a procedure that controls the false discovery rate in finite samples under covariate shift.";
 for(const next of [
  " Our method also constructs valid prediction regions.",
  " We also derive finite-sample bounds on missed targets.",
  " We identify a counterexample to the above result.",
  " We provide a separate theorem for weighted conformal prediction."
 ])assert.equal(match(selection+next,ask,query,"Selective inference using conformal methods"),undefined,next);
});

test("plain bilingual requests and an alternative order of the same proved claim",()=>{
 const inverted="Under covariate shift with a bounded density ratio, we establish a finite-sample marginal coverage guarantee for weighted conformal prediction.";
 const other="We establish finite-sample coverage guarantees for weighted conformal prediction under covariate shift.";
 for(const goal of [ask,"请列出协变量偏移下加权共形预测的有限样本覆盖保证。",
   "What finite-sample coverage guarantees does weighted conformal prediction provide under covariate shift?",
   "Which finite-sample coverage guarantees hold for weighted conformal prediction under covariate shift?"]) {
  for(const text of [other,inverted])assert.equal(match(intro+text,goal),"requested",goal+" "+text);
 }
 for(const text of [inverted.replace("bounded","misspecified"),inverted.replace("under","without").replace("Under","Without"),inverted.replace("weighted","unweighted"),inverted.replace("we establish","we do not establish")])assert.equal(match(intro+text),undefined,text);
});

test("a limitation of other tests does not change the error target of conformal selection",()=>{
 const selection="We introduce weighted conformal selection, a procedure that controls the false discovery rate in finite samples under covariate shift.";
 const title="Selective inference with weighted conformal p-values";
 const other="The dependent values cannot be used with our ordinary multiple testing rule. ";
 assert.equal(match(other+selection,ask,query,title),"indirect");
 for(const body of [selection+" We cannot prove its validity.",selection+" Other prediction regions have valid coverage.",
   "We cannot show that the selection procedure controls the false discovery rate in finite samples for this distribution.",
   selection+" A counterexample invalidates this claim."])
   assert.equal(match(body,ask,query,title),undefined,body);
});

test("a statistical error rate is not notice of an erroneous theorem",()=>{
 const title="Model-free selective inference under covariate shift";
 const selection="We introduce weighted conformal selection, a procedure that controls the false discovery rate in finite samples under covariate shift.";
 const other="A decision rule can control Type-I error in screening a collection of candidates. ";
 assert.equal(match(other+selection,ask,query,title),"indirect");
 for(const body of [selection+" There is an error in the theorem.",selection+" We found an error in our proof.",selection+" There was an error in the original analysis."])
  assert.equal(match(body,ask,query,title),undefined,body);
});

