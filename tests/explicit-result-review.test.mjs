import assert from "node:assert/strict";
import test from "node:test";
import {firstArrivalPriority} from "../lib/discovery/query-evidence.ts";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";
import {abstractEvidenceUnits} from "../lib/evidence-verification.ts";

const unitsFor=text=>abstractEvidenceUnits(text,{prefix:"test",complete:true});
function citations(q,units,main,...extra) {
  const ref=quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote))?.id});
  return evidenceCriteria(q,true).map((_,i)=>({
    criterion:i+1,verdict:"supported",...ref(main),additionalEvidence:extra.map(ref)
  }));
}
function verify(q,text,main=text,...extra) {
  const units=unitsFor(text);
  return checkScopeEvidence(q,citations(q,units,main,...extra),units,"",true).passed;
}

const graph="流式近似最大匹配的空间下界是多少？";
const graphSearch="streaming maximum matching approximation lower bound memory";
const lower="We prove a space lower bound for approximating maximum matching in graph streams.";
const estimate="求对小扩散或高佩克莱数鲁棒的对流扩散方程有限元后验误差分析。";
const estimateSearch="robust finite element convection diffusion a posteriori error estimator";
const method="We establish a posteriori error estimates for a finite element discretization of the convection-diffusion equation.";
const result="We prove reliable a posteriori error estimates with constants independent of the diffusion coefficient.";
const details=" The article discusses the notation and the details of the proof in the subsequent sections.";
const article=(...sentences)=>sentences.join(" ")+details;

test("screening preferences require an explicit result and cannot award a review verdict",()=>{
  for (const [scope,query,context,claim,other,condition] of [
    [graph,graphSearch,"",lower,lower.replace("maximum","maximal"),"限定二分图。"],
    [estimate,estimateSearch,method,result,result.replace("diffusion coefficient","mesh size"),"只接受能量范数。"]
  ]) {
    const paper={title:query,abstractText:article(context,claim)};
    const check=(s,queries,p=paper)=>firstArrivalPriority(s,queries,"selection")(p).statedResult;
    assert.equal(check(scope,[query]),claim);
    assert.equal(firstArrivalPriority(scope,[query])(paper).statedResult,undefined);
    assert.equal(check(scope,[query],{...paper,abstractText:article(context,other)}),undefined);
    assert.equal(check(scope,[query],{...paper,abstractText:context}),undefined);
    for(const mismatch of [[],[query,query],[query+" or another problem"],["rate distortion coding"]])
      assert.equal(check(scope,mismatch),undefined);
    for(const extra of [condition," 其他条件由作者决定。"," Require another theorem."])
      assert.equal(check(scope+extra,[query]),undefined);
  }
});

test("a streaming lower bound must constrain the space of the requested algorithm class",()=>{
  const setting="We study maximum matching in bounded-deletion graph streams.";
  const proof="We show that for approximating maximum matching the space complexity for deterministic and randomized algorithms is $\\tilde{\\Theta}(n + k)$.";
  assert.ok(verify(graph,article(setting,proof),proof,setting));
  assert.ok(!verify(graph,article(setting,proof),proof));
  for(const change of [
    proof.replace("is $","is unknown on graphs with $"),
    proof.replace("is $","is upper bounded by $"),
    proof.replace("deterministic and randomized","our new streaming"),
    proof.replace("deterministic and randomized","offline"),
    "We prove a time lower bound for approximating maximum matching in graph streams using linear space.",
    "We prove a lower bound on the space of a verifier that checks claims about approximating maximum matching in graph streams.",
    "We report a claim by Smith of a space lower bound for approximating maximum matching in graph streams."
  ])assert.ok(!verify(graph,article(setting,change),change,setting),change);
});

test("a condition on a graph stream cannot come from an example or from another bound",()=>{
  const one=lower.replace("graph streams","insertion-only graph streams");
  for(const extra of ["仅考虑插入流。","只允许插入。","不允许删除。","No deletions are allowed."]){
    assert.ok(verify(graph+extra,article(one),one),extra);
    assert.ok(!verify(graph+extra,article(lower),lower),extra);
  }
  const q="Find space lower bounds for streaming algorithms approximating maximum matching with approximation factor 1.5.";
  const stray="Our example attains an approximation factor 1.5.";
  assert.ok(!verify(q,article(lower,stray),lower,stray));
  assert.ok(!verify(q,lower.slice(0,-1)+", we include an example with approximation factor 1.5."));
  assert.ok(verify(q,lower.slice(0,-1)+" with approximation factor 1.5."));
  assert.ok(!verify(q,lower.slice(0,-1)+" with approximation factor 1.8."));
});

test("robustness of an estimator belongs to the cited method, equation and parameter",()=>{
  for (const q of [estimate, "求有限元后验误差分析。要求针对对流扩散方程。小扩散时要鲁棒。",
    "Find a posteriori error estimates for finite elements for convection diffusion equations. They must be robust at high Peclet number."]) {
    const good=article(method,result);
    assert.ok(verify(q,good,result,method));
    assert.ok(!verify(q,good,result));
    assert.ok(!verify(q,good,method));
    assert.ok(!verify(q,good,method,result));
    for(const other of [
      result.replace("diffusion coefficient","mesh size"),
      result.replace("independent of","dependent on"),
      result.replace("independent of","almost independent of"),
      result.replace("prove","hope to prove"),
      result.replace("with constants","with quadrature constants"),
      result.replace("with constants","and interpolation constants"),
      result.replace("with constants","for the Poisson problem with constants"),
    ]) assert.ok(!verify(q,article(method,other),other,method),other);
    for(const switchOfSubject of ["We next study a finite volume method.","We then turn to the heat equation.","我们下面换一个方程。"])
      assert.ok(!verify(q,article(method,switchOfSubject,result),result,method));
    const linked="We reconstruct the numerical solution using an averaging filter.";
    assert.ok(verify(q,article(method,linked,result),result,method));
  }
});

test("an earlier failure differs from a retraction of the present estimate",()=>{
  assert.ok(verify(estimate,article("Previous bounds depend on diffusion.",method,result),result,method));
  for(const tail of ["Our proof is flawed.","Our error estimates deteriorate as diffusion decreases.",
    "The reliability constant depends on the reciprocal of the diffusion parameter.","以上结论不成立。"])
    assert.ok(!verify(estimate,article(method,result,tail),result,method));
  const zh="本文给出对流扩散方程的有限元后验误差分析。";
  const proved="我们证明可靠的后验误差估计，常数不依赖于扩散系数。";
  assert.ok(verify(estimate,article(zh,proved),proved,zh));
  const invalid="已有研究给出了如下推测："+proved;
  assert.ok(!verify(estimate,article(zh,invalid),proved,zh));
});

test("an additional requested property has to constrain this estimator",()=>{
  const note="An example illustrates the original discrete solution.";
  const src=article(method,result,note);
  assert.ok(!verify(estimate+"必须给出原始离散解的估计。",src,result,method,note));
  assert.ok(verify(estimate+"最好考虑原始离散解。",src,result,method,note));
  const q=estimate+"要求双侧误差界。";
  assert.ok(!verify(q,src,result,method,note));
  const full="We prove reliable upper and lower a posteriori error bounds with constants that are uniform in the vanishing viscosity limit.";
  assert.ok(verify(q,article(method,full),full,method));
});
