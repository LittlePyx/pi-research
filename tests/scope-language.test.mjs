import assert from "node:assert/strict";
import test from "node:test";
import { requiredScopeClauses, checkScopeEvidence } from "../lib/recommendation-scope.ts";
import { positiveResearchScope } from "../lib/discovery/admission.ts";

test("an explicit request cannot pass the scope check with no evidence, in either language",()=>{
  for (const text of [
    "Find papers on graph sparsifiers with deterministic algorithms.",
    "Please list papers reporting replicable experiments on graph coloring.",
    "Only papers with proofs of correctness.", "Prefer open access; only papers with proofs.",
    "How do we test the hypothesis?", "Do graphs with bounded degree admit such a coloring?",
    "No more than 5% error on the held-out set.", "I want field measurements.",
    "推荐有严格上界的压缩算法论文。","我只看有实地数据的研究，最好开源。",
    "想看包含可重复实验的图着色文章。","请列出有实测误差的论文。","优先近五年，但必须给出误差界。",
    "候选方法不能超过 1.5 秒，不能低于 95% 准确率。"
  ]) {
    assert.ok(requiredScopeClauses(text).length,text);
    assert.equal(checkScopeEvidence(text,[],[]).passed,false,text);
  }
  for(const topic of ["推荐系统","图论","信息论","Applied physics","Recommendation systems","A confusing topic",
    "Prefer open access.", "偏好开放获取；最好五年内。", "不排除实验研究，优先公开数据。",
    "Do not exclude a study just because it is open access."]) {
    assert.deepEqual(requiredScopeClauses(topic),[],topic);
  }
});

test("explicit exclusions are checked but cannot erase later requirements or become search targets",()=>{
  for(const [text,include,exclude] of [
    ["Exclude simulation-only papers. Require a proof of the estimator.",/proof/i,/simulation/i],
    ["Omit mathematical proofs; show me field observations.",/field/i,/proof/i],
    ["Find papers on variance, excluding surveys, and report confidence intervals.",/interval/i,/survey/i],
    ["Find A, B or C, but not D.",/C/,/\bD\b/],
    ["排除无关综述；找有实地数据的研究。",/实地/u,/综述/u],
    ["推荐实地数据，不要综述；必须测量雨量。",/雨量/u,/综述/u],
    ["排除只测量叶面积的论文，要求比较树高。",/树高/u,/叶面积/u],
    ["不要只靠数值模拟，须有实验对照。",/实验对照/u,/数值/u],
    ["不接受纯理论文章，只收录有实测数据的论文。",/实测/u,/理论/u]
  ]){
    assert.match(positiveResearchScope(text),include);
    assert.doesNotMatch(positiveResearchScope(text),exclude);
    const criteria=requiredScopeClauses(text);
    assert.ok(criteria.some(c=>exclude.test(c)),text);
    assert.ok(criteria.some(c=>include.test(c)),text);
  }
});

test("preferences cannot hide the required part, and alternatives, decimals and abbreviations stay together",()=>{
  for(const [text,expected] of [
    ["I prefer rich data, but only experiments with open evaluation.","but only experiments with open evaluation."],
    ["Prefer a public benchmark, and require a comparison against controls.","and require a comparison against controls."],
    ["Ideally open access but must provide bounds.","but must provide bounds."],
    ["优先开放获取，且必须含有误差界。","且必须含有误差界"],
    ["必须有结论，最好给出代码。","必须有结论"],
    ["Prefer open access; only papers with proofs.","only papers with proofs."]
  ])assert.deepEqual(requiredScopeClauses(text),[expected]);
  for(const text of ["Find data from the U.S. Arctic with a 2.5 °C threshold.",
    "Only actual observations, i.e. data taken in the field.", "Use a bound of 1.5 or 2.5 and at least 1,000 samples.",
    "Require memory below 1.5 GB or latency below 3.2 ms, not necessarily both."]){
    assert.deepEqual(requiredScopeClauses(text),[text]);
  }
});

test("a repeated fragment cannot identify a sentence, but a unique verbatim claim can",()=>{
  const scope="Find articles proving the estimate.";
  const result="We proved the estimate in the full parameter range.";
  const text="Others proved the estimate only in one dimension. "+result;
  const check=quote=>checkScopeEvidence(scope,[{criterion:1,verdict:"supported",evidenceId:"a",quote}],[{id:"a",text}]);
  assert.equal(check("proved the estimate").passed,false);
  assert.equal(check(result).passed,true);
});
