import assert from "node:assert/strict";
import test from "node:test";
import {sanitizeEvidenceVerificationDraft} from "../lib/evidence-verification.ts";
import {mathematicalFactRules} from "../lib/discovery/qualified-bounds.ts";

function audit(source,display,field="summary",legacy=false) {
  const id=legacy?{}:{evidenceId:"1"};
  return sanitizeEvidenceVerificationDraft({
    coverageScore:100,verdict:"verified",supportedFields:[field],
    claimChecks:[{field,claimExcerpt:"The authors present their result.",verdict:"supported",evidenceQuote:source,...id}],
  },{
    requiredFields:[field],allowedFields:[field],requireAllFields:true,
    ...(legacy?{}:{evidenceById:new Map([["1",source]]),allowedEvidenceIds:new Set(["1"])}),
    evidenceTexts:[source],factDraft:{[field+(/[\u4e00-\u9fff]/u.test(display)?"Zh":"En")]:display},
  }).verdict;
}

const bound="For any constant $\\alpha > 5$, the space complexity of an $\\alpha$-approximation to maximum matching on bounded-deletion streams is $\\tilde\\Theta(n+L)$.";
const estimate="We derive reliable a posteriori error estimates for the difference between the weak solution and a reconstruction, with constants independent of the diffusion parameter.";

test("mathematical writing instructions follow the paper evidence and stay out of unrelated batches",()=>{
  assert.deepEqual(mathematicalFactRules(["We estimate the global mean."]),[]);
  for (const text of [bound,estimate,"论文给出了信道容量的上界。"]) {
    const rules=mathematicalFactRules(["We estimate the global mean.",text]);
    assert.equal(rules.length,1);
    assert.match(rules[0],/each language/);
    assert.match(rules[0],/strict inequalities/);
  }
});

test("the scope and operands of a space result apply to every displayed field",()=>{
  const original="For constant α > 5 the space complexity of approximating maximum matching is n+L up to polylogarithmic factors.";
  for(const legacy of [false,true]){
    for(const claim of [original,original.replace("α > 5","5 < α"),
       "当常数 α 严格大于 5 时，最大匹配近似算法的空间复杂度为 n + L，略去多对数项。"]) {
      assert.equal(audit(bound,claim,"contribution",legacy),"verified",claim);
    }
    for(const other of ["n × L","n+L²","nL","n+L and n squared","n+L/n","n+L+1"]){
      assert.equal(audit(bound,original.replace("n+L",other),"contribution",legacy),"revise",other);
    }
    for(const bad of [original.replace("constant ",""),original.replace("maximum","maximal"),
       original.replace("5","5 or α = 5"),original.replace("up to polylogarithmic factors","exactly"),
       original.replace("maximum matching","maximum matching in insertion-only streams")]){
      assert.equal(audit(bound,bad,"summary",legacy),"revise",bad);
    }
    for(const field of ["method","limitations"]) {
      assert.equal(audit(bound,"The approximation requires α ≥ 5.",field,legacy),"revise");
      assert.equal(audit(bound,"适用常数为 α 不大于 5。",field,legacy),"revise");
      assert.equal(audit(bound,"The approximation requires constant α > 5.",field,legacy),"verified");
    }
  }
});

test("the input to a reconstruction is not the object of the error estimate",()=>{
  for(const claim of [
    "The method reconstructs the original numerical solution before estimating the error of that reconstruction.",
    "There is no estimate for the raw numerical solution.",
    "估计针对重构解，并非原始数值解。",
    "对原始离散解进行重构后，估计控制重构解的误差。",
    "没有给出双侧误差界。"
  ])assert.equal(audit(estimate,claim),"verified",claim);
  for(const claim of [
    "The estimate applies to the unreconstructed numerical solution.",
    "Reconstruction is not needed for this error bound.",
    "直接给出未经处理的数值解的误差界。",
    "The authors prove local efficiency.",
    "The result gives upper and lower error bounds.",
    "误差估计不仅可靠，而且给出了下界。",
    "The bounds are uniform in mesh size and time step.",
    "The constants deteriorate as diffusion vanishes.",
    "常数还与网格无关。"
  ])assert.equal(audit(estimate,claim),"revise",claim);
  const double="We prove two-sided a posteriori bounds for the original discrete solution.";
  assert.equal(audit(double,"The authors give two-sided estimates for the original discrete solution."),"verified");
});
