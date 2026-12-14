import {test} from 'node:test';
import {nullFindingGuard} from '../lib/discovery/null-finding.ts';
import assert from 'node:assert/strict';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

const scope = 'Only include studies that detect Echo-Ridge correlations in observations.';
const other = 'We found strong evidence for a common noise signal in the sensor array.';
const negative = 'However, no significant evidence of the Echo–Ridge correlations was found.';
const positive = 'We detected significant Echo–Ridge correlations in the joint sample.';
const zh = '需要实测检出 Echo-Ridge 相关性。';
const zhPositive = '这项研究发现了显著的 Echo-Ridge 相关性。';
const zhNegative = '我们未发现显著的 Echo-Ridge 相关性。';

function check(request, text, quote, more = [], extra = []) {
  const units = [text, ...more].map((part, i) => ({id:'doi:10.0000/example:'+(i+1),text:part}));
  const clauses = requiredScopeClauses(request);
  assert.ok(clauses.length,request);
  const checks = clauses.map((_,i) => ({criterion:i+1, evidenceId:units[0].id,quote,verdict:'supported',additionalEvidence:extra}));
  return checkScopeEvidence(request, checks, units);
}

function verify(text, quote, assertion, summaryZh = '', summaryEn = '', more = []) {
  const field = 'summary', evidenceId = 'doi:10.0000/example:1';
  const evidenceById = new Map([text,...more].map((part,i)=>['doi:10.0000/example:'+(i+1),part]));
  return sanitizeEvidenceVerificationDraft({
    verdict:'verified',coverageScore:100,supportedFields:[field],
    claimChecks:[{field,claimExcerpt:assertion,evidenceId,evidenceQuote:quote,verdict:'supported'}],
  },{allowedFields:[field],requireAllFields:true,allowedEvidenceIds:new Set(evidenceById.keys()),
    evidenceById,evidenceTexts:[...evidenceById.values()],factDraft:{summaryZh,summaryEn}});
}

test('a clipped quote from a null finding cannot establish a required detection in either language', () => {
  for(const request of [scope,zh,'请找有 Echo–Ridge 相关性显著证据的研究。']) {
    for(const [source,quote] of [
      [negative,'Echo–Ridge correlations'],
      ['We did not detect Echo-Ridge correlations in this sample.','Echo-Ridge correlations'],
      ['Echo-Ridge correlations were not statistically significant.','Echo-Ridge correlations'],
      [zhNegative,'Echo-Ridge 相关性'],
      ['The observation ended without significant evidence for Echo-Ridge correlations.', 'Echo-Ridge correlations'],
    ]) assert.equal(check(request,source,quote).passed,false,request+' '+source);
  }
});

test('positive evidence for another observable cannot substitute for a specifically absent result',()=>{
  for(const request of [scope,zh]) {
    assert.equal(check(request,other,'common noise signal',[negative]).passed,false);
    assert.equal(check(request,other+' '+negative,'common noise signal').passed,false);
    assert.equal(check(request,other,'common noise signal',[negative,positive],
      [{evidenceId:'doi:10.0000/example:3',quote:'Echo–Ridge correlations'}]).passed,true);
  }
});

test('negations do not transfer to different observables, previously reported work or valid null results',()=>{
  const q='Echo–Ridge correlations';
  for(const otherText of [
    'No significant evidence for polarization correlations was found.',
    'We saw no significant change in the strength of Echo–Ridge correlations.',
    'Earlier studies reported no evidence for Echo–Ridge correlations.',
    'We found no evidence against Echo–Ridge correlations.',
    'We observed no significant Echo–Ridge correlations in controls.',
  ]) assert.equal(check(scope,positive,q,[otherText]).passed,true,otherText);
  assert.equal(check('Find studies reporting no evidence for Echo-Ridge correlations.',negative,q).passed,true);
  assert.equal(check('Find a measurement of Echo-Ridge correlations or an upper limit.',negative,q).passed,true);
  assert.equal(check('请找未检出 Echo-Ridge 相关性的研究。',negative,q).passed,true);
  assert.equal(check('Find studies that detect a common noise signal.',other,'common noise signal',[negative]).passed,true);
});

test('verification rejects simultaneous reversal in claim or either final language even when scores are perfect',()=>{
  const q='Echo–Ridge correlations';
  for(const claim of [zhPositive,positive]) {
    const audit = verify(negative,q,claim);
    assert.equal(audit.verdict,'revise');
    assert.equal(audit.claimChecks[0].grounded,false);
  }
  for(const [left,right] of [[zhPositive,negative],[zhNegative,positive]]) {
    const audit=verify(negative,q,negative,left,right);
    assert.equal(audit.clean,false);
    assert.equal(audit.verdict,'revise');
  }
  assert.equal(verify(negative,q,negative,zhNegative,negative).clean,true);
  assert.equal(verify(positive,q,positive,zhPositive,positive,[negative]).clean,true);
  assert.equal(verify(other,'common noise signal',other,zhPositive,positive,[negative]).clean,false);
});


test('a missing result cannot be replaced with a positive claim about a different observable',()=>{
  for(const request of ['Detect significant angular correlations.','请找检测到显著相关性的论文。']) {
    assert.equal(check(request,other,'common noise signal',[negative]).passed,false);
  }
  const statement='A pilot scheme with no prior assumptions detected Echo–Ridge correlations.';
  assert.equal(check(scope,statement,'Echo–Ridge correlations').passed,true);
  assert.equal(check(scope,'No significant difference in Echo–Ridge correlations was found. '+positive,
    'detected significant Echo–Ridge correlations').passed,true);
  assert.equal(nullFindingGuard('Earlier studies reported no evidence for Echo–Ridge correlations.')(positive,[other]),false);
});

test('a chunk boundary cannot remove a negation before a quoted phrase',()=>{
  const left='The independent analysis found no';
  const right='significant Echo–Ridge correlations in this experiment.';
  const quote='Echo–Ridge correlations';
  const units=[{id:'d:1',text:left},{id:'d:2',text:right}];
  const checks=[{criterion:1,evidenceId:'d:2',quote,verdict:'supported'}];
  assert.equal(checkScopeEvidence(scope,checks,units).passed,false);
  const raw={verdict:'verified',coverageScore:100,supportedFields:['summary'],
    claimChecks:[{field:'summary',claimExcerpt:positive,evidenceId:'d:2',evidenceQuote:quote,verdict:'supported'}]};
  const audit=sanitizeEvidenceVerificationDraft(raw,{allowedFields:['summary'],requireAllFields:true,
    allowedEvidenceIds:new Set(['d:1','d:2']),evidenceById:new Map(units.map(u=>[u.id,u.text])),
    factDraft:{summaryZh:zhPositive,summaryEn:positive},evidenceTexts:[left,right]});
  assert.equal(audit.verdict,'revise');
});

test('a missing property of an observed signal does not negate the detection',()=>{
  const request = 'Find papers that detect an acoustic signal.';
  const context = 'We detected the acoustic signal in both bands.';
  for(const text of [
    'The test found no signs of contamination in the acoustic signal.',
    'There was no measurable lag in the acoustic signal.',
    'Earlier data showed no acoustic signal.',
    'We found no prior report of the acoustic signal.',
  ]) {
    assert.equal(nullFindingGuard(text)(context,[text]),false,text);
    assert.equal(check(request,context,'the acoustic signal',[text]).passed,true,text);
  }
});

test('historical quotes also retain the surrounding negation',()=>{
  const audit = sanitizeEvidenceVerificationDraft({
    verdict:'verified',coverageScore:100,supportedFields:['summary'],
    claimChecks:[{field:'summary',claimExcerpt:positive,evidenceQuote:'Echo–Ridge correlations',verdict:'supported'}],
  },{allowedFields:['summary'],requireAllFields:true,evidenceTexts:[negative]});
  assert.equal(audit.verdict,'revise');
});
