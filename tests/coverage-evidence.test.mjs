import {test} from "node:test";
import {coverageFactRules} from "../lib/discovery/coverage-evidence.ts";
import assert from "node:assert/strict";
import {sanitizeEvidenceVerificationDraft} from "../lib/evidence-verification.ts";
import {checkScopeEvidence} from "../lib/recommendation-scope.ts";

const result="Under covariate shift with bounded density ratios, weighted conformal prediction provides a finite-sample coverage guarantee.";
const contrary="The procedure does not have a coverage guarantee for unbounded density ratios under covariate shift.";
const context="We study prediction sets for an independent test sample drawn from another population.";
const en="The weighted conformal procedure restores finite-sample coverage under covariate shift with bounded density ratios.";
const zh="在协变量偏移且密度比有界时，加权共形方法可恢复有限样本覆盖保证。";
const fact="A model describes coverage.";
const audit=({english=en,chinese=zh,claim=fact,quote=result,source=result,prior=context,field="summary",languagePair=true}={})=>{
  const texts=[prior,source];
  const opts={requiredFields:[field],allowedFields:[field],requireAllFields:true,
    evidenceTexts:texts,evidenceById:new Map([["a",prior],["b",source]]),allowedEvidenceIds:new Set(["a","b"])};
  if(languagePair)opts.factDraft={[field+"Zh"]:chinese,[field+"En"]:english};
  return sanitizeEvidenceVerificationDraft({verdict:"verified",coverageScore:99,supportedFields:[field],
    supportedEvidenceIds:["a","b"],claimChecks:[{field,claimExcerpt:claim,evidenceId:"b",evidenceQuote:quote,verdict:"supported"}]},opts);
};

test("a density-ratio condition must survive in the text being published",()=>{
  for(const bad of [
    en.replace("bounded","unbounded"),en.replace("bounded","arbitrary"),en.replace("bounded","unrestricted"),
    en.replace("with bounded density ratios","without bounded density ratios"),
    en.replace("with bounded density ratios","without any restrictions on density ratios"),
    en.replace("with bounded density ratios","even when density ratios are not bounded"),
    en.replace("with bounded density ratios","with no upper bound on the density ratio"),
    en.replace("with bounded density ratios","when the density ratio need not be bounded"),
    en.replace(" with bounded density ratios",""),en.replace("bounded","lower-bounded"),
    en.replace("bounded","bounded away from zero"),
    "The finite-sample coverage guarantee does not require bounded density ratios.",
    "There is no boundedness assumption on the density ratio.",
    "The authors remove the condition that density ratios are bounded.",
    "The authors assume bounded density ratios. The guarantee also holds under unbounded density ratios.",
    "The authors give a distribution-free coverage guarantee under arbitrary covariate shift."
  ])assert.equal(audit({english:bad}).clean,false,bad);
  for(const bad of [
    zh.replace("有界","无界"),zh.replace("有界","不必有界"),zh.replace("有界","不受限"),
    zh.replace("密度比有界","无需假设密度比有界"),zh.replace("密度比有界","密度比可任意大"),
    zh.replace("有界","有正下界"),zh.replace("且密度比有界",""),
    "加权共形预测的覆盖保证不再依赖密度比有界的假设。",
    "作者取消了对密度比有界的要求。","这一保证不要求密度比有界。","密度比不存在上界时保证也成立。",
    "即便密度比无上界，仍保证有限样本覆盖率。","有限样本覆盖保证对任意协变量偏移都成立。"
  ])assert.equal(audit({chinese:bad}).clean,false,bad);
});

test("an erroneous field or audit excerpt is never rescued by another valid translation",()=>{
  for(const field of ["summary","problem","method","contribution","limitations"]){
    for(const bad of [{chinese:zh.replace("有界","无界")},{english:en.replace("bounded","unbounded")},
      {claim:en.replace("bounded","unbounded")},{claim:zh.replace("有界","无界"),languagePair:false}]){
      assert.equal(audit({field,...bad}).clean,false,field+JSON.stringify(bad));
    }
  }
});

test("the cited statement itself must supply support for the claimed condition",()=>{
  for(const [quote,source] of [[context,context],[contrary,contrary],
    ["a finite-sample coverage guarantee",result],
    ["with bounded density ratios",result],
    ["Weighted conformal prediction provides a finite-sample coverage guarantee.", "Weighted conformal prediction provides a finite-sample coverage guarantee."],
    [result,"It is false that "+result],
    [result,"Prior work conjectured the following: "+result],
    [result,"Prior studies reported a result. "+result+" This theorem is invalid."],
  ])assert.equal(audit({prior:result,quote,source}).clean,false,source+quote);
});

test("retain a bounded result in either language and neutral discussion of its scope",()=>{
  for(const change of [{},{claim:en},{claim:zh},{claim:"finite-sample coverage guarantee"},
    {english:en.replace("with bounded density ratios","when the density ratios are bounded")},
    {chinese:zh.replace("有界","有上界")},{english:"The preprint considers conformal prediction under covariate shift.",chinese:"这篇预印本研究协变量偏移下加权共形预测的有限样本覆盖保证。"},
    {field:"limitations",english:"The reported guarantee requires bounded density ratios.",chinese:"摘要中的这一覆盖保证以密度比有界为条件。"},
    {english:"The paper derives a bound when the density ratio is estimated.",chinese:"论文还讨论估计密度比时的误差界。",
      quote:result+" An error bound is given for estimated density ratios.",source:result+" An error bound is given for estimated density ratios."}
  ])assert.equal(audit(change).clean,true,JSON.stringify(change));
});

test("do not infer a restriction from other topics or global text",()=>{
 const plain="We study prediction sets. We derive finite-sample coverage guarantees for weighted conformal prediction under covariate shift.";
 const separate="We bound an error for one estimator with bounded density ratios.";
 const other="We assume bounded density ratios in a separate experiment. We report the results of a simulation.";
 const alternative="For unbounded density ratios under covariate shift, we bound expected undercoverage of a clipped predictor.";
 for(const prior of [context,separate,other,alternative])assert.equal(audit({prior,quote:plain,source:plain,english:plain,chinese:"本文研究协变量偏移下的覆盖保证。"}).clean,true);
});

test("a request about unbounded ratios cannot borrow the bounded theorem",()=>{
 const question="协变量偏移下加权共形预测有什么有限样本覆盖保证？";
 const run=(scope,quote=result)=>checkScopeEvidence(scope,[{criterion:1,verdict:"supported",evidenceId:"b",quote}],
   [{id:"a",text:context},{id:"b",text:result}],"Weighted conformal prediction under covariate shift",true);
 assert.equal(run(question).passed,true);
 for(const goal of [question.replace("协变量偏移","协变量偏移且密度比无界"),
   "Find a finite-sample coverage guarantee for weighted conformal prediction under covariate shift with unbounded density ratios."])
    assert.equal(run(goal).passed,false,goal);
 assert.equal(run(question,"a finite-sample coverage guarantee").passed,false);
});

test("a guarantee over groups cannot become a universal individual or marginal guarantee",()=>{
 const source="We derive finite-sample lower bounds on group-wise coverage and a bound on the equalized conditional coverage gap.";
 const english="The authors derive finite-sample lower bounds on group-wise coverage.";
 const chinese="作者给出分组覆盖率的有限样本下界。";
 const checked=(obj={})=>audit({english,chinese,source,quote:source,...obj});
 for(const key of ["summary","method","contribution","problem","limitations"]){
   assert.equal(checked({field:key}).clean,true,key);
   for(const bad of [
    "The authors guarantee exact finite-sample conditional coverage for each individual.",
    english.replace("group-wise","marginal"),english.replace("group-wise","unconditional"),
    english.replace("lower","upper"),english.replace("group-wise","individual"),
    "The method guarantees coverage for every person.",
    "The procedure guarantees perfect coverage for all subgroups.",
    "The procedure always achieves the target coverage in every group.",
    "The authors prove equality of conditional coverage.",
    "The paper gives finite-sample bounds on marginal coverage.",
    "The authors guarantee conditional coverage for all covariates."
   ])assert.equal(checked({field:key,english:bad}).clean,false,key+" "+bad);
   for(const bad of [
    "作者给出边际覆盖率的有限样本下界。","作者给出个体覆盖率的有限样本下界。",
    "作者给出分组覆盖率的有限样本上界。","该方法保证每个个体的精确条件覆盖率。",
    "每个样本的覆盖率都达到了目标。","每组均可保证完全覆盖。","论文证明条件覆盖率相等。"
   ])assert.equal(checked({field:key,chinese:bad}).clean,false,key+" "+bad);
 }
 assert.equal(checked({english:"The article considers conditional coverage parity across groups.",chinese:"该论文考察分组覆盖率的差异。"}).clean,true);
 assert.equal(checked({english:"The authors bound the equalized conditional coverage gap.",chinese:"作者给出条件覆盖率差距的界。"}).clean,true);
 assert.equal(checked({english:"The paper discusses marginal coverage as background.",chinese:"作者讨论了边际覆盖率的背景。"}).clean,true);
 assert.equal(checked({claim:english.replace("group-wise","marginal")}).clean,false);
 assert.equal(checked({quote:"a bound on the equalized conditional coverage gap"}).clean,false);
});

test("passive, translated and split guarantees cannot drop the density-ratio bound",()=>{
 for(const english of [
   "Finite-sample coverage is guaranteed under covariate shift.",
   "A finite-sample coverage guarantee has been proved for all shifts.",
   "The method guarantees valid finite-sample marginal coverage.",
   "They derive a finite-sample lower bound on coverage under covariate shift.",
   "Under covariate shift, finite-sample coverage follows.",
   "The finite-sample coverage guarantee holds if the density ratio is bounded from below.",
   "This method is valid even with bounded density ratios of any size and guarantees coverage in all cases.",
 ])assert.equal(audit({english}).clean,false,english);
 for(const chinese of [
   "加权共形预测在有限样本中保障覆盖率。",
   "有限样本覆盖率得到保障。",
   "在协变量偏移下可获有限样本覆盖率下界。",
   "只要密度比有界，或根本没有上界，均能保证有限样本覆盖率。",
   "在密度比有界的情形下验证覆盖率。有限样本覆盖率总能得到保障。",
 ])assert.equal(audit({chinese}).clean,false,chinese);
});

test("drafts and audits request the same coverage conditions only when applicable",()=>{
 const inputs=[result,"weighted conformal p-values to control false discoveries","协变量偏移下的共形预测"];
 for(const t of inputs){
   const draft=coverageFactRules([t,t]);
   const both=coverageFactRules([context,t],true);
   assert.equal(draft.length,1);
   assert.deepEqual(both.slice(0,1),draft);
   assert.match(draft[0],/density-ratio assumptions/);
   assert.match(both[1],/separately in additionalEvidence/);
 }
 assert.deepEqual(coverageFactRules([context,"A model under covariate shift","coverage for radio networks"],true),[]);
});
