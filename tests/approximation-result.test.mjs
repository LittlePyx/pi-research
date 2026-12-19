import {test} from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence, requiredScopeClauses} from "../lib/recommendation-scope.ts";
import {citationContext} from "../lib/discovery/citation-context.ts";

const title="Randomized block Krylov methods for low-rank approximation";
const method="We apply randomized block Krylov to low-rank approximation.";
const query="Find randomized block Krylov methods for low-rank approximation and prove a ";
const relative=query+"relative error bound.";
const formula="\\(\\|A-QQ^TA\\|_F\\leq(1+\\epsilon)\\|A-A_k\\|_F\\)";
function accepted(scope,text,fragment=text,body=false) {
  const units=[{id:"a",text:method},{id:"b",text,...(body?{sourceUrl:"https://arxiv.org/html/2001.00099#thm4"}:{})}];
  const checks=requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:"supported",
    evidenceId:"a",quote:method,additionalEvidence:[{evidenceId:"b",quote:fragment}]}));
  assert.ok(checks.length);
  return checkScopeEvidence(scope,checks,units,title).passed;
}

test("a theoretical guarantee belongs to the computed approximation, not to a hypothesis or running time",()=>{
  for(const s of [
    "A relative error bound is assumed.",
    "We use a relative error bound as an input assumption.",
    "We prove impossibility of a relative error guarantee.",
    "Experiments suggest the relative error is bounded by twice the optimum.",
    "We assume the relative error is bounded by twice the optimum.",
    "The relative error is bounded by twice the optimum plus a constant.",
    "We provide a counterexample to the relative error bound.",
    "We derive a lower bound on the relative error of all algorithms.",
    "We derive a relative error bound for solving linear systems.",
    "We measured the relative error and obtained an estimate.",
    "We prove that relative error is unbounded.",
    "Our complexity is (1+\\epsilon) matrix-vector products and we prove a runtime bound.",
    "We prove that the tolerance obeys \\(t\\leq(1+\\epsilon)\\|A\\|\\).",
    "We establish a relative error bound up to an additive term.",
    "我们证明相对误差界不成立。",
    "本文给出相对误差的下界。",
  ])assert.equal(accepted(relative,s),false,s);
  for(const s of [
    "We prove a relative error bound for our algorithm.",
    "We obtain a (1+\\varepsilon)-factor rank-k approximation.",
    "本文给出相对误差上界。",
    "We prove "+formula+".",
    "The relative approximation error is bounded by twice the optimum.",
  ])assert.equal(accepted(relative,s),true,s);
  for(const plus of [" + \\tau", " + O(\\delta)", "+\\tau\\|A\\|"]){
    assert.equal(accepted(relative,"We establish "+formula.replace("\\)",plus+"\\)")+"."),false,plus);
  }
});

test("convergence qualifications need their own matching evidence",()=>{
  const linear="We prove that the approximation converges linearly in expectation in the Frobenius norm.";
  for(const requirement of ["deterministic","superlinear","quadratic","high-probability","spectral norm","linear"])
    assert.equal(accepted(query+requirement+" convergence guarantee.",linear),requirement==="linear",requirement);
  for(const conclusion of ["We assume a convergence guarantee.","We investigate whether the convergence guarantee holds.",
    "The proof of the convergence rate contains an error."])assert.equal(accepted(query+"convergence guarantee.",conclusion),false);
  const requested="找用随机块 Krylov 计算低秩近似，并证明高概率收敛保证的论文。";
  assert.equal(accepted(requested,"We prove a convergence rate in expectation."),false);
  assert.equal(accepted(requested,"We prove a convergence rate with high probability."),true);
});

test("a distant inequality does not belong to the cited sentence in the same theorem",()=>{
  const text="Theorem 9. With probability at least \\(1-\\delta\\), the result is stable. "+
    "A separate argument is needed. ".repeat(10)+"We prove that "+formula+".";
  assert.equal(accepted(relative,text,"With probability at least",true),false);
  assert.equal(accepted(relative,text,formula,true),true);
});

test("a short phrase inside a long formula displays both sides without a partial TeX fragment",()=>{
  const quote="\\leq\\tau\\|\\exp(B)\\|";
  const display="\\[\\mathbb{E}\\|\\exp(B)-\\textsf{ALG}_{k}(s,r;\\exp(x))\\|_{\\textsf{F}}"+quote+"+(1+\\varepsilon)\\|T\\|.\\]";
  const text="If "+"the preconditions hold and ".repeat(12)+"we have "+display+" The next result does not belong here.";
  assert.equal(citationContext(text,quote),display);
  assert.equal(citationContext(text+text,quote),undefined);
});
