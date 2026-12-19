import test from "node:test";
import assert from "node:assert/strict";
import {sanitizeEvidenceVerificationDraft} from "../lib/evidence-verification.ts";

const first="We derive an upper bound on the capacity of the binary deletion channel, C(d) ≤ 0.47(1-d) for d ≥ 0.72.";
const next="We prove that the capacity of the binary deletion channel is at most 0.38(1-d) for d ≥ 0.93.";
function check(text,display,language="En",legacy=false) {
  const numbered=legacy?{}:{allowedEvidenceIds:new Set(["1"]),evidenceById:new Map([["1",text]])};
  return sanitizeEvidenceVerificationDraft({
    verdict:"verified",coverageScore:100,supportedFields:["contribution"],
    claimChecks:[{field:"contribution",claimExcerpt:"A new result.",verdict:"supported",evidenceQuote:text,
      ...(legacy?{}:{evidenceId:"1"})}]
  },{allowedFields:["contribution"],requireAllFields:true,...numbered,evidenceTexts:[text],
    factDraft:{["contribution"+language]:display}}).verdict;
}

test("the actual bilingual fact must preserve both coefficient and domain despite a neutral audit excerpt",()=>{
  for(const legacy of [true,false]){
    const zh="当 d ≥ 0.72 时，容量上界为 0.47(1-d)。";
    const en="When d ≥ 0.72, the upper bound on capacity is C(d) ≤ 0.47(1-d).";
    for(const [lang,claim] of [["Zh",zh],["En",en]]){
      assert.equal(check(first,claim,lang,legacy),"verified");
      assert.equal(check(first,claim.replace("d ≥ 0.72","0.72 ≤ d"),lang,legacy),"verified");
      assert.equal(check(first,claim.replace(/\bd\b/gu,"p"),lang,legacy),"verified");
      for(const bad of [
        claim.replace("0.47","0.39"),claim.replace("0.72","0.723"),claim.replace("1-d","1+d"),
        claim.replace("(1-d)",""),claim.replace("≥","≤"),claim.replace("0.47","0.72").replace("0.72","0.47"),
        lang==="En"?"The capacity upper bound is 0.47(1-d).":"容量上界为 0.47(1-d)。"
      ])assert.equal(check(first,bad,lang,legacy),"revise",bad);
    }
    assert.equal(check(first,"The work establishes a new upper bound on capacity.","En",legacy),"verified");
    assert.equal(check(first,"We give C(d) = 0.47(1-d) for d ≥ 0.72.","En",legacy),"revise");
  }
});

test("a coefficient cannot borrow the range of another result in the very same source",()=>{
  const text=first+" "+next;
  assert.equal(check(text,"For d ≥ 0.93, capacity is at most 0.38(1-d)."),"verified");
  assert.equal(check(text,"For d ≥ 0.72, capacity is at most 0.38(1-d)."),"revise");
  assert.equal(check(text,"For d ≥ 0.72, capacity is at most 0.47(1-d) and at most 0.38(1-d)."),"revise");
  assert.equal(check(text,"For d ≥ 0.72, capacity is at most 0.47(1-d). Also C(d) ≤ 0.28(1-d)."),"revise");
  assert.equal(check(text,"当 d ≥ 0.72 时，非二元删除信道容量上界为 0.47(1-d)。","Zh"),"revise");
});

test("a limit is neither a value at the opposite endpoint nor a uniform upper bound",()=>{
  const limit="We establish an upper bound $\\lim_{p\\to 1}C(p)/(1-p)\\leq 0.43$.";
  const correct="As p tends to 1, the limit of C(p)/(1-p) is at most 0.43.";
  assert.equal(check(limit,correct),"verified");
  for (const claim of [correct.replace("to 1","to 0"),correct.replace("1-p","1+p"),
    correct.replace("0.43","0.435"),"For every p, the upper bound on capacity is 0.43(1-p)."])
    assert.equal(check(limit,claim),"revise",claim);
});

test("space complexity and lower bounds cannot be promoted from a restricted algorithm class",()=>{
  const restricted="We show that every two-pass streaming algorithm that solely computes a maximal matching in the first pass and outputs a (3/5+ε)-approximation needs superlinear space.";
  const same="A space lower bound holds for two-pass streaming algorithms that solely compute a maximal matching in the first pass and give a (3/5+ε)-approximation.";
  assert.equal(check(restricted,same),"verified");
  for(const claim of [
    same.replace("solely ",""),same.replace("3/5","2/5"),
    "Every two-pass streaming matching algorithm has this space lower bound."
  ])assert.equal(check(restricted,claim),"revise");
  const cost="For constant α > 3, the space complexity of α-approximating maximum matching is \\tildeΘ(n + K).";
  assert.equal(check(cost,cost),"verified");
  for(const claim of [cost.replace(">","<"),cost.replace("+","-"),cost.replace("\\tilde","")])assert.equal(check(cost,claim),"revise");
});
