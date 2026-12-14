import assert from "node:assert/strict";
import test from "node:test";
import { firstArrivalPriority, shortlistByQueryEvidence } from "../lib/discovery/query-evidence.ts";

const query = "satellite radar interferometry glacier displacement uncertainty";
const intro = "Satellite radar interferometry (SRI) is the method of interest. The task concerns glacier displacement across two seasons.";
const result = "We measured SRI uncertainty across a network of independent calibration sites.";
const assess = firstArrivalPriority(query, [query]);
const paper = (text, title = "A seasonal analysis") => ({title, abstractText: text});

test("only a paper's own explicit definition can connect a finding to a complete search", () => {
  const input = Object.freeze(paper(intro + " " + result));
  const first = assess(input);
  assert.equal(first.direct, true);
  assert.equal(first.evidence, result);
  assert.equal(input.abstractText, intro + " " + result);
  assert.equal(assess(paper(intro.replace(" (SRI)", "") + " " + result)).direct, false);
  assert.equal(assess(paper(result, intro)).direct, false);
  assert.equal(assess(paper(result + " " + intro)).direct, false);
  assert.equal(assess(input).score, first.score);
  assert.equal(shortlistByQueryEvidence([input],[query],1)[0], input);
});

test("a result cannot borrow a second term, a missing query condition or another paper's abbreviation", () => {
  assert.equal(assess(paper(intro.replace("glacier ", "") + " " + result)).direct, false);
  assert.equal(assess(paper(intro + " Uncertainty remains a challenge. We evaluated SRI and measured its cost.")).direct, false);
  const multi = firstArrivalPriority(query, [query + " airborne", "glacier displacement"]);
  assert.equal(multi(paper(intro + " " + result)).direct, false);
  assert.equal(assess(paper(intro + " " + result)).direct, true);
  assert.equal(assess(paper("An analysis of glacier displacement. " + result)).direct, false);
});

test("unrelated and ambiguous definitions, similar spellings and modified terms add no scheduling credit", () => {
  for (const extra of ["Solar radiation intensity (SRI) was the covariate.", "A competing method (SRI) is also discussed."]) {
    assert.equal(assess(paper(intro + " " + result + " " + extra)).direct,false,extra);
  }
  for (const term of ["sri", "SRI-constant-free", "SRI–free", "non-SRI", "SRI/SAR", "SRI2", "SRI_x", "xSRI"]) {
    assert.equal(assess(paper(intro + " " + result.replace("SRI",term))).direct,false,term);
  }
});

test("prior reports, contrasts, future plans, negations and brief fragments cannot gain priority from a definition", () => {
  for (const finding of [
    "Other studies measured SRI uncertainty across several locations.",
    "We discuss how earlier studies measured SRI uncertainty.",
    "We found no change in SRI uncertainty.",
    "We compared the instrument with a baseline and measured SRI uncertainty.",
    "Our future study could measure SRI uncertainty.",
    "We measured SRI uncertainty in comparison with prior experiments.",
    "We measured SRI uncertainty…",
  ]) {
    assert.equal(assess(paper(intro + " " + finding)).direct,false,finding);
  }
});

test("a complete study term in another script or topic is not synthesized from the definition", () => {
  const strict = firstArrivalPriority("研究 GPS 对冰川位移的测量", [query]);
  assert.equal(strict(paper(intro + " " + result)).direct, false);
  const second = firstArrivalPriority("相位估计", ["quantum phase estimation precision photonic circuit"]);
  const statement = "We report the precision of QPE on the second device.";
  const text = "Quantum phase estimation (QPE) is implemented on a photonic circuit. " + statement;
  assert.equal(second(paper(text)).direct, true);
  assert.equal(second(paper(text)).evidence, statement);
});
