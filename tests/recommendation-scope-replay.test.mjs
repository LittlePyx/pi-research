import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {discoveryAdmission} from '../lib/discovery/admission.ts';
import {checkScopeEvidence,evidenceCriteria,requiredScopeClauses,requiredReconstructionYears} from '../lib/recommendation-scope.ts';
const {topics,papers}=JSON.parse(readFileSync(new URL('./fixtures/scope-quality-replay.json',import.meta.url),'utf8'));

for (const paper of papers) test('archived source and scope evidence: '+paper.id,()=>{
  const topic=topics[paper.topic];
  const admitted=discoveryAdmission(topic.name,topic.scope,topic.queries,topic.topicRules ?? [])(paper);
  if (paper.expectedRelevant || paper.topic==='math') assert.equal(admitted,paper.expectedRelevant);
  // Challenge the deterministic gate with a verifier that calls every condition supported.
  // The annotation is used only by the assertion, never as input to the gate.
  const units=paper.abstractText.split(/(?<=\.)\s+/u).map((text,i)=>({id:String(i),text}));
  const checks=requiredScopeClauses(topic.scope).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:units[0].id,quote:units[0].text.slice(0,60)}));
  // Relevance is annotated independently of what the archived text proves.
  // The second Krylov abstract omits the initialization and explicit bound.
  // One temperature excerpt mentions chronologies without the proxy type.
  const firstSentenceSuffices=Boolean(paper.supportingPhrases?.some(phrase=>units[0].text.includes(phrase)));
  assert.equal(checkScopeEvidence(topic.scope,checks,units,paper.title).passed,firstSentenceSuffices);
  if (paper.supportingPhrases) {
    const additionalEvidence=paper.supportingPhrases.map(quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote)).id}));
    const supported=checks.map(c=>({...c,additionalEvidence}));
    assert.equal(checkScopeEvidence(topic.scope,supported,units,paper.title).passed,true);
  }
  assert.equal(checkScopeEvidence(topic.scope,checks.slice(1),units,paper.title).passed,false);
  assert.equal(checkScopeEvidence(topic.scope,checks.map(c=>({...c,quote:'an invented quote'})),units,paper.title).passed,false);
});
test('a low-rank method demonstrated by examples lacks the requested guarantee',()=>{
  const scope=topics.math.scope;
  const units=[{id:'a',text:'We show small block Krylov low-rank approximations empirically reduce runtime.'}];
  const checks=requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:'a',quote:units[0].text}));
  assert.equal(checkScopeEvidence(scope,checks,units,'Block Krylov for low-rank approximation').passed,false);
});
test('only an explicitly required coverage is a duration constraint',()=>{
  assert.equal(requiredReconstructionYears('重建过去千年内发生的极端事件'),0);
  assert.equal(requiredReconstructionYears('重建气温，优先覆盖过去千年'),0);
  assert.equal(requiredReconstructionYears('找至少覆盖1200年的气温重建'),1200);
});

test("a positive problem verdict still needs the right quantity in the cited result",()=>{
  function review(question,text){
    const checks=evidenceCriteria(question,true).map((_,i)=>({criterion:i+1,verdict:"supported",evidenceId:"p",quote:text}));
    assert.ok(checks.length);
    return checkScopeEvidence(question,checks,[{id:"p",text}],"",true);
  }
  const scope="要求逻辑寿命至少达到100毫秒。";
  assert.ok(review(scope,"The authors measured a logical qubit lifetime of 0.11 s.").passed);
  for(const text of [
    "A logical qubit exceeded the photon-lifetime limit by about 5%.",
    "The authors measured a logical qubit lifetime of 110 μs.",
    "They observed a 120 ms physical lifetime and a 28 ms logical lifetime.",
    "They report a 105 ms delay before reading a qubit with a logical lifetime of 28 ms.",
  ])assert.ok(review(scope,text).failures.some(s=>s.includes("logical lifetime")),text);
  const summer="We reconstructed summer temperature annually for the past 7,638 years.";
  assert.ok(review("要求逐年重建至少 2000 年的夏季气温。",summer).passed);
  for (const n of ["1 万","一万","10000","一万两千","1.2万","十万","万"])
    assert.equal(review("要求逐年重建至少 "+n+" 年的夏季气温。",summer).passed,false,n);
});

test("question paraphrases keep the measured lifetime threshold and units",()=>{
  for(const question of ["找出逻辑量子比特至少能存活100毫秒的实验。","哪些实验能让逻辑量子比特保持至少100毫秒？","Which experiments kept a logical qubit alive for 100 milliseconds or longer?","Which experiments kept a logical qubit alive for at least 100 ms?"]){
    for(const [expected,quote] of [
      [true,"We measured a logical qubit lifetime of 120 ms."],
      [true,"We measured a logical qubit lifetime of 0.10 s."],
      [false,"We measured a logical qubit lifetime of 12 ms."],
      [false,"We measured a logical qubit lifetime of 120 μs."],
      [false,"We predict a logical qubit lifetime of 120 ms in a future experiment."]]){
      const checks=evidenceCriteria(question,true).map((_,i)=>({criterion:i+1,verdict:"supported",evidenceId:"a",quote}));
      assert.equal(checkScopeEvidence(question,checks,[{id:"a",text:quote}],"",true).passed,expected,question+quote);
    }
  }
});
