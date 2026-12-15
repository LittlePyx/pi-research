import {test} from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence,evidenceCriteria} from "../lib/recommendation-scope.ts";

function supports(question,statement){
 const units=[{id:"e",text:statement}];
 const quote=statement.slice(0,Math.min(statement.length,110));
 const checks=evidenceCriteria(question,true).map((_,i)=>({criterion:i+1,quote,evidenceId:"e",verdict:"supported"}));
 return checkScopeEvidence(question,checks,units,"",true).passed;
}
test("requiring exact factorization or a deterministic matrix algorithm does not admit probabilistic approximation",()=>{
 const method="We prove that our deterministic algorithm computes an exact matrix factorization.";
 const approx="We prove a relative error bound for randomized matrix approximation with high probability.";
 for(const ask of ["要求论文给出确定性算法的精确矩阵分解保证。","Require a deterministic algorithm for exact matrix factorization."]){
  assert.equal(supports(ask,method),true,ask);
  for(const text of [approx,"We give a deterministic algorithm for approximate matrix factorization.",
    "We compute an exact matrix factorization by a randomized method.",
    "Prior work provides a deterministic algorithm for exact matrix factorization.",
    "We do not prove that the deterministic algorithm computes an exact matrix factorization.",
    "Our randomized algorithm provides an exact matrix factorization while the deterministic algorithm is approximate.",
    "We ask whether a deterministic algorithm for exact matrix factorization exists.",
    "既有研究给出确定性精确矩阵分解算法。","本文只证明了随机低秩近似保证。"])
    assert.equal(supports(ask,text),false,text);
 }
 assert.equal(supports("必须精确分解矩阵。","本文给出精确矩阵分解算法。"),true);
 assert.equal(supports("要求采用确定性矩阵分解算法。","本文证明确定性算法给出矩阵分解的近似保证。"),true);
 assert.equal(supports("要求采用确定性矩阵分解算法。",approx),false);
 assert.equal(supports("Require exact or approximate matrix factorization.",approx),true);
});

test("a peak load converse, an achievable result and somebody else's proof remain different claims",()=>{
 const converse="We prove a lower bound on worst-case transmission load for every user demand.";
 const construction="We show that this scheme achieves a worst-case transmission load within a constant factor of optimal.";
 for(const ask of ["要求证明峰值传输负载的下界。","I need a converse for worst-case delivery load."]){
  for(const text of [converse,"We derive a converse for the worst-case delivery load.","我们证明最坏情况传输负载的下界。"])
   assert.equal(supports(ask,text),true,text);
  for(const text of [construction,"We prove an upper bound for peak transmission load.",
    "We achieve the known lower bound on worst-case transmission load.",
    "We prove a delay lower bound for constant transmission load.",
    "We prove a lower bound on memory for the prescribed transmission load.",
    "The previous work proved a converse on peak delivery rate.",
    "We aim to derive a lower bound for peak delivery load.",
    "We prove a lower bound for average delivery load.",
    "The transmission load is defined as the worst-case number of files.",
    "We simulate an improved peak delivery rate while the memory lower bound remains open.",
    "我们证明最坏情况传输负载的上界。","我们的方案达到了已有的峰值传输负载下界。"])
   assert.equal(supports(ask,text),false,text);
 }
 const upper="必须给出传输负载的可达界。";
 assert.equal(supports(upper,converse),false);
 assert.equal(supports(upper,construction),true);
 const either="要求证明峰值传输负载的可达界或逆界。";
 assert.equal(supports(either,converse),true);
 assert.equal(supports(either,construction),true);
 assert.equal(supports(either,"The worst-case transmission load is defined below."),false);
});
