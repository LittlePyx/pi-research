import test from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence,requiredScopeClauses} from "../lib/recommendation-scope.ts";

// Even a verbatim quote can give the wrong group credit, describe a secondary
// variable or report that an analysis was never done. Assume the model missed it.
function check(scope,title,observations) {
  const units=observations.map((text,i)=>({id:"u"+i,text}));
  const citations=units.map(({id,text})=>({evidenceId:id,quote:text}));
  const checks=requiredScopeClauses(scope).map((_,i)=>({
    criterion:i+1,verdict:"supported",...citations[0],additionalEvidence:citations.slice(1)
  }));
  assert.ok(checks.length);
  return checkScopeEvidence(scope,checks,units,title).passed;
}

test("a prior bound, refutation or missing proof cannot establish an author's guarantee",()=>{
  const accepts=s=>check("Require a randomized block Krylov method for low-rank approximation with a relative error bound.",
    "Randomized block Krylov for low-rank approximation",["We apply randomized block Krylov to low-rank approximation.",s]);
  for (const claim of ["An earlier paper proved a relative error bound.",
    "The relative error bound is not known.","Our analysis falls short of a relative error bound.",
    "A relative error bound holds only for the baseline.",
    "We refute a relative error bound for our algorithm.",
    "Deriving a relative error bound lies outside the scope of this study."])
    assert.equal(accepts(claim),false,claim);
  assert.ok(accepts("We prove a relative error bound that improves upon the baseline."));
  assert.ok(accepts("Unlike earlier work, we prove a relative error bound in expectation."));
});

test("cache bounds need a result for the study, not a baseline or numerical suggestion",()=>{
  const accepts=s=>check("找在共享广播链路上证明缓存容量和最坏传输负载的界的论文。",
    "Coded caching",["Users with cache memory receive files over a shared link.",s]);
  assert.ok(accepts("We derive an achievable worst-case load bound and compare against the previous scheme."));
  for (const claim of ["Only the baseline achieves a worst-case delivery rate bound.",
    "Experiments suggest an upper bound on the worst-case delivery load.",
    "The worst-case delivery rate bound is outside our scope.",
    "A worst-case delivery rate bound is available for an unrelated setting."])
    assert.equal(accepts(claim),false,claim);
});

test("an absent comparison differs from an observed null result and from a readout measurement",()=>{
  const accepts=s=>check("要求超导微波腔中玻色码的实际纠错实验，并比较逻辑比特的寿命或错误率。",
    "Quantum error correction",["We experimentally implement bosonic error correction for a logical qubit in a superconducting microwave cavity.",s]);
  assert.ok(accepts("We found no increase in logical lifetime relative to the uncorrected control."));
  assert.ok(accepts("The logical lifetime increased by 12% compared to the physical qubit lifetime."));
  for (const claim of ["The logical error rate gain has not been measured.",
    "We measured the logical lifetime but did not perform a comparison.",
    "No lifetime gain was evaluated.","The logical lifetime was measured without a comparison.",
    "We measured a gain of 4% in the lifetime of the readout resonator.",
    "An earlier experiment reported increased logical lifetime.",
    "An ideal implementation should increase the logical lifetime by 25%."])
    assert.equal(accepts(claim),false,claim);
});

test("season, region, proxy use and study type must not contradict a reconstruction question",()=>{
  const accepts=(...sentences)=>check("找用树轮宽度或木材密度定量重建北半球过去千年夏季气温的原始研究。","Tree-ring summer temperature reconstructions",sentences);
  assert.ok(accepts("We reconstruct Northern Hemisphere summer temperatures from 900 to 2005 using tree-ring width chronologies."));
  assert.ok(accepts("Using tree-ring widths we reconstruct summer temperature in northern Europe from 900 to 2005.",
    "We compare the result to an earlier reconstruction."));
  assert.ok(accepts("We reconstruct summer temperatures in both the Northern and Southern Hemispheres since 900 to 2005 using tree-ring widths."));
  assert.equal(accepts("We reconstruct Southern Hemisphere summer temperature from 900 to 2005 using tree-ring width series."),false);
  assert.equal(accepts("We reconstruct winter temperatures from 900 to 2005 using tree-ring width and summer temperature as a covariate."),false);
  assert.equal(accepts("We review the summer temperature reconstruction from 900 to 2005 based on tree-ring width."),false);
  for(const other of ["No tree-ring width data were included.","We compare against the published tree-ring width series.",
    "Tree-ring width was used only for validation."])
    assert.equal(accepts("Using lake sediments, we reconstruct summer temperatures from 900 to 2005.",other),false,other);
});
