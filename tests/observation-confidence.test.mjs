import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observationConfidence} from '../lib/discovery/observation-confidence.ts';
import {abstractEvidenceUnits, sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';
import {checkScopeEvidence, evidenceCriteria} from '../lib/recommendation-scope.ts';

const lead = 'Our photometry reveals a statistically significant emission signal';
const en = 'The observations confirm the detection of the emission signal.';
const zh = '本次观测确认检出了发射信号。';
const weak = 'We report a tentative detection of the signal.';
const cautious = '该信号的检出仍需独立确认。';
const ambiguous = lead+'. This detection remains tentative.';
const unitPrefix = 'This survey presents an analysis of observations from our monitoring program. ';
const unitsFor = (source) => abstractEvidenceUnits(unitPrefix+source, {prefix:'snapshot',maxChars:900,complete:true});

function excerpt(units, quote) {
  const entry = units.find(u=>u.text.includes(quote));
  assert.ok(entry, quote);
  return {evidenceId:entry.id,quote};
}

function review(source, quote, summaryEn, summaryZh, claimExcerpt = 'The observations', field = 'summary') {
  const units = unitsFor(source);
  const {evidenceId} = excerpt(units,quote);
  const evidenceById = new Map(units.map(u=>[u.id,u.text]));
  return sanitizeEvidenceVerificationDraft({
    verdict:'verified',coverageScore:100,supportedFields:[field],supportedEvidenceIds:[evidenceId],
    claimChecks:[{field,evidenceId,claimExcerpt,evidenceQuote:quote,verdict:'supported'}]
  },{allowedFields:[field],requiredFields:[field],requireAllFields:true,
    evidenceById,allowedEvidenceIds:new Set(evidenceById.keys()),evidenceTexts:[unitPrefix+source],
    factDraft:{[field+'Zh']:summaryZh,[field+'En']:summaryEn}});
}

function scope(source, quote, request = en) {
  const units = unitsFor(source);
  const data = evidenceCriteria(request,true).map((_, i) => ({
    criterion:i+1, ...excerpt(units,quote), verdict:'supported'
  }));
  assert.ok(data.length);
  return checkScopeEvidence(request,data,units,'',true).passed;
}

test('a literal excerpt and maximum verification score cannot erase the caveat in either language', () => {
  for(const field of ['summary','problem','method','contribution','limitations']) {
    for (const [enText,zhText] of [[en,zh],[en,cautious],[weak,zh]]) {
      assert.equal(review(ambiguous,lead,enText,zhText,'The observations',field).clean,false,field);
    }
    assert.equal(review(ambiguous,lead,weak,cautious,en,field).clean,false,field);
    assert.equal(review(ambiguous,lead,weak,cautious,'The observations',field).clean,true,field);
  }
});

test('check a specific question against the observation and its author qualification', () => {
  for (const suffix of ['. This finding is still tentative.', ', but this result needs confirmation.',
    '. However, we caution that this detection remains tentative.']) {
    assert.equal(scope(lead+suffix,lead),false,suffix);
  }
  assert.equal(scope(lead+'. Its physical origin remains uncertain.',lead),true);
  assert.equal(scope(lead+'. The origin of this signal remains uncertain.',lead,
    'These observations establish the physical origin of the signal.'),false);
  assert.equal(scope('我们初步检出了发射信号，仍需独立确认。','我们初步检出了发射信号',zh),false);
});

test('do not confuse incompletely understood properties or a weak signal with weak evidence', () => {
  for(const [text,quote] of [
    [lead+'. Its physical origin remains uncertain.',lead],
    [lead+'. A second signal remains unconfirmed.',lead],
    ['The measured signal is weak but detected at high confidence.','The measured signal is weak'],
    ['We detect a signal and observe a tentative correlation with observing depth.','We detect a signal'],
    ['我们明确检出了发射信号。该信号的强度仍不确定。','我们明确检出了发射信号'],
  ]) assert.equal(review(text,quote,en,zh).clean,true,text);
});

test('numerical significance cannot resolve an explicit caveat across chunks or repeated text', () => {
  const spacer=' after correcting for local systematics using an independent out-of-event comparison and additional calibration data';
  const long=lead+spacer.repeat(10);
  assert.ok(unitsFor(long+'.').length>1);
  for (const source of [long+', although the detection remains tentative.',
    long+'. This finding is still tentative.',lead+'. We checked the timing. '+ambiguous,
    ambiguous+' We checked the timing. '+lead+'.']) {
    assert.equal(scope(source,lead),false);
    assert.equal(review(source,lead,en,zh).clean,false);
  }
  assert.equal(scope(long+', although the physical origin of this signal remains uncertain.',lead),true);
  assert.equal(review(long+'.',lead,en,zh).clean,true);
});

test('a different sample cannot borrow a confident result', () => {
  const quote = 'We detect the signal in sample A';
  const source = quote+', but only tentative evidence for the signal in sample B.';
  for (const letter of ['A','B']) {
    const a = 'We detect an emission signal in sample '+letter+'.';
    const b = '样本 '+letter+' 中确认检出发射信号。';
    assert.equal(review(source,quote,a,b).clean,letter==='A');
    assert.equal(scope(source,quote,a),letter==='A');
  }
});

test('qualification follows the reported molecule, band or property', () => {
  for (const [text,firm,premature] of [
    ['We detect water and report a tentative detection of sulfur dioxide.',
      'We confirm water detection.','We confirm the detection of sulfur dioxide.'],
    ['We detect a white-light signal, but only tentative evidence for a signal in the red band.',
      'We confirm the white-light signal.', 'We confirm the red band signal.'],
    ['We detected the signal. The origin of this signal remains uncertain.',
      '本次观测检出信号。', '本次观测证实了信号的物理起源。'],
  ]) {
    const overstates = observationConfidence(text);
    assert.equal(overstates(firm,[text]),false,firm);
    assert.equal(overstates(premature,[text]),true,premature);
  }
});
