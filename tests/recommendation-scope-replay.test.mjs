import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {discoveryAdmission} from '../lib/discovery/admission.ts';
import {checkScopeEvidence,requiredScopeClauses,requiredReconstructionYears} from '../lib/recommendation-scope.ts';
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
