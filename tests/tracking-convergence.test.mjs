import test from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";

const zh="去中心化梯度跟踪允许异步更新后有什么收敛结果？";
const en="Find convergence results for asynchronous decentralized gradient tracking.";
const theorem="去中心化异步梯度跟踪有什么理论收敛保证？";
const setup="We propose asynchronous triggered gradient tracking, where each agent sends its state to neighbors at local event times.";
const rate="The triggering protocol preserves linear convergence of the algorithm.";
function check(question,body,quotes=[body],title="",source=false){
  const units=[{id:"a",text:body}];
  if(source)units.push({id:"b",text:quotes[1],sourceUrl:"https://example.test/appendix"});
  const refs=quotes.map((quote,i)=>({quote,evidenceId:source&&i===1?"b":"a"}));
  const rows=evidenceCriteria(question,true).map((_,i)=>({criterion:i+1,verdict:"supported",...refs[0],additionalEvidence:refs.slice(1)}));
  assert.ok(rows.length);
  return checkScopeEvidence(question,rows,units,title,true);
}

test("target tracking, ordinary gradient descent and a synchronous result cannot answer an asynchronous gradient tracking question",()=>{
  for(const q of [zh,en,theorem])for(const text of [
    "Cameras exchange measurements over an asynchronous decentralized network for tracking objects in three dimensions.",
    "We establish linear convergence for decentralized asynchronous stochastic gradient descent.",
    "We prove convergence of synchronous decentralized gradient tracking.",
    "We study asynchronous decentralized gradient tracking. We prove linear convergence for a separate centralized algorithm.",
    "We prove linear convergence of decentralized gradient tracking under synchronous updates and test an asynchronous baseline."
  ])assert.equal(check(q,text).passed,false,text);
});

test("the method and convergence result must be present in the cited passages",()=>{
  const doc=setup+" "+rate;
  for(const q of [zh,en]) {
    for(const snippet of [setup,rate,"linear convergence of the algorithm"]){
      assert.equal(check(q,doc,[snippet],"Asynchronous gradient tracking for distributed optimization").passed,false);
    }
    for(const quotes of [[setup,rate],[rate,setup]])assert.equal(check(q,doc,quotes).passed,true);
    assert.equal(check(q,setup,[setup,rate],"",true).passed,false);
  }
});

test("a complete statement and linked evidence of convergence survive different wordings",()=>{
  for(const text of [
    "We prove that asynchronous decentralized gradient tracking converges linearly.",
    "Our analysis establishes linear convergence of decentralized asynchronous gradient-tracking over networks.",
    "本文证明异步去中心化梯度追踪算法具有线性收敛性。"
  ])for(const q of [zh,en,theorem])assert.equal(check(q,text).passed,true,text);
  const result="We show exponential stability of the equilibrium for both triggered algorithms.";
  assert.equal(check(theorem,setup+" "+result,[result,setup]).passed,true);
});

test("conditions on attribution, the version and the nature of the evidence stay intact",()=>{
  const observed="Experiments show empirical convergence of our asynchronous distributed gradient tracking algorithm.";
  assert.equal(check(theorem,observed).passed,false);
  assert.equal(check("分布式异步梯度跟踪的实测收敛表现如何？",observed).passed,true);
  for (const head of ["We do not prove", "Prior studies prove", "We conjecture", "We aim to prove"]) {
    const text=head+" linear convergence for decentralized asynchronous gradient tracking.";
    assert.equal(check(theorem,text).passed,false,text);
    assert.equal(check(theorem,text,[text.slice(head.length+1)]).passed,false,text);
  }
  for (const interference of [
    "For a different algorithm, we prove linear convergence.",
    "We prove that our synchronous method converges linearly.",
    "A gradient descent baseline achieves linear convergence.",
    "This does not establish linear convergence for the triggering protocol."
  ])assert.equal(check(zh,setup+" "+interference,[setup,interference]).passed,false,interference);
});

test("an unrelated topic, a comparison or a negative question does not require the positive theorem",()=>{
  const text="We propose a distributed asynchronous filtering algorithm over a camera network.";
  for(const q of ["找采用异步通信的分散式网络算法。","Find decentralized filtering for camera networks.","找异步梯度跟踪不收敛的反例。","Find divergence examples for asynchronous decentralized gradient tracking."]){
    const evidence=q.includes("反例")||q.includes("divergence")?"We show that asynchronous decentralized gradient tracking can diverge on this graph.":text;
    assert.equal(check(q,evidence).passed,true,q);
  }
});


test("a topology, an update or a different convergence rate cannot be borrowed from related methods",()=>{
  for (const text of [
    "We show that asynchronous distributed gradient tracking converges over a network with one parameter server.",
    "We prove that asynchronous decentralized gradient tracking converges only when asynchronous updates are disabled.",
    "We study decentralized asynchronous gradient tracking and prove convergence for an unrelated local solver.",
    "We consider asynchronous decentralized gradient tracking. We show that the consensus iteration converges.",
    "异步去中心化梯度追踪是研究动机，本文证明标准共识迭代收敛。",
    "We prove convergence of decentralized gradient tracking and study asynchronous updates separately."
  ])assert.equal(check(zh,text).passed,false,text);
  const limited="We prove sublinear convergence for decentralized asynchronous gradient tracking.";
  assert.equal(check(zh,limited).passed,true);
  assert.equal(check("去中心化异步梯度跟踪是否具有线性收敛保证？",limited).passed,false);
  assert.equal(check("Can asynchronous decentralized gradient tracking converge linearly?",limited).passed,false);
});

test("a cropped quotation cannot convert an open question or a failed result into a guarantee",()=>{
  for(const text of [
    "We expect asynchronous decentralized gradient tracking converges linearly.",
    "No study proves convergence for decentralized asynchronous gradient tracking.",
    "That decentralized asynchronous gradient tracking converges is still an open question.",
    "It remains unclear if decentralized asynchronous gradient tracking converges.",
    "If decentralized asynchronous gradient tracking converges, our model is consistent.",
    "They prove convergence for decentralized asynchronous gradient tracking.",
    "We disprove the claim that decentralized asynchronous gradient tracking converges.",
    "尚无证据证明去中心化异步梯度跟踪算法具有线性收敛性。",
    "去中心化异步梯度跟踪不具有收敛保证。"
  ]) assert.equal(check(zh,text).passed,false,text);
  const full="We doubt that decentralized asynchronous gradient tracking converges in this case.";
  assert.equal(check(zh,full,["decentralized asynchronous gradient tracking converges"]).passed,false);
});

test("the requested empirical or theoretical result is tied to the algorithm under test",()=>{
  const result="Numerical experiments show that this method converges under bounded delays.";
  const intro="We study decentralized asynchronous gradient tracking.";
  const doc=intro+" "+result;
  assert.equal(check(theorem,doc,[intro,result]).passed,false);
  assert.equal(check("去中心化异步梯度跟踪的实测收敛表现怎么样？",doc,[intro,result]).passed,true);
  const other="We then turn to a primal-dual algorithm.";
  assert.equal(check(zh,[intro,other,result].join(" "),[intro,result]).passed,false);
  const partial="We study asynchronous gradient tracking for distributed optimization.";
  assert.equal(check(zh,partial+" "+result,[partial,result]).passed,false);
  assert.equal(check("找分布式异步梯度跟踪的收敛结果。",partial+" "+result,[partial,result]).passed,true);
});

test("an assumed convergence result or inference using convergence is not a proof of it",()=>{
  for(const s of [
    "We assume decentralized asynchronous gradient tracking converges linearly and prove a bound on runtime.",
    "We prove that the analysis of asynchronous decentralized gradient tracking uses our convergence estimate.",
    "Assuming decentralized asynchronous gradient tracking converges, we prove a communication bound.",
    "We show convergence of asynchronous decentralized gradient tracking would imply this result.",
    "We prove a bound assuming convergence of asynchronous decentralized gradient tracking.",
    "本文假设异步去中心化梯度跟踪具有线性收敛性，证明通信开销有界。"
  ])assert.equal(check(theorem,s).passed,false,s);
  for(const s of [
    "We establish that asynchronous decentralized gradient tracking converges when every worker receives messages.",
    "We prove that asynchronous decentralized gradient tracking converges for smooth and strongly convex objectives.",
    "Under standard assumptions we prove convergence of asynchronous decentralized gradient tracking."
  ])assert.equal(check(theorem,s).passed,true,s);
});
