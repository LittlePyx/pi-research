import {test} from 'node:test';
import {nullFindingGuard} from '../lib/discovery/null-finding.ts';
import assert from 'node:assert/strict';
import {checkScopeEvidence,requiredScopeClauses,evidenceCriteria} from '../lib/recommendation-scope.ts';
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

test('an explicit request for a null result needs the paper’s own cited non-detection',()=>{
  const ask='找未检出赫林斯唐斯角相关的观测研究。';
  const absent='We did not detect Hellings–Downs correlations in our observations.';
  const detected='We confirm a common-spectrum process with Hellings–Downs spatial correlations.';
  const context='So far, no convincing evidence for the expected Hellings–Downs correlations has been found.';
  for (const [line,quote] of [
    [detected,detected], [detected,'Hellings–Downs spatial correlations'],
    [context,context], [context+' '+detected,detected],
    ['Other studies reported no evidence of Hellings–Downs correlations.','Hellings–Downs correlations'],
    ['The data show no bias in the Hellings–Downs correlations.','Hellings–Downs correlations'],
  ]){
    assert.equal(matchesProblem(ask,line,quote),false,line);
    assert.equal(verify(line,quote,absent).clean,false,line);
  }
  assert.equal(matchesProblem(ask,absent),true);
  assert.equal(verify(detected,detected,detected,'我们没有探测到赫林斯唐斯角相关。',detected).clean,false);
  assert.equal(verify(absent,absent,absent).clean,true);
  assert.equal(nullFindingGuard(context)(context,[context]),false);
});

test('the cited result must be negative for the specified subject and sample',()=>{
  const miss='We did not detect Echo–Ridge correlations in sample A.';
  const found='We detected Echo–Ridge correlations in sample B.';
  const both=miss+' '+found;
  for(const quote of [miss,found,both]){
    assert.equal(matchesProblem('Find non-detection of Echo-Ridge correlations in sample A.',both,quote),quote!==found);
    assert.equal(matchesProblem('Find non-detection of Echo-Ridge correlations in sample B.',both,quote),false);
    assert.equal(matchesProblem('Find non-detection of Delta peaks.',both,quote),false);
  }
  assert.equal(matchesProblem('是否检出 Echo-Ridge 相关性？未检出也收。',found),true);
  assert.equal(matchesProblem('Find observations without a firm detection of Echo-Ridge correlations.',miss),true);
});

test('a passive null statement can answer a simple translated request but not extra conditions',()=>{
  const text='The secondary eclipse signal was not detected.';
  assert.equal(matchesProblem('找未检出次食信号的研究。',text),true);
  for(const noun of ['次食深度','红外次食','两次次食','50 ppm 以上的次食信号','KELT-9b 次食信号']){
    assert.equal(matchesProblem('找未检出'+noun+'的研究。',text),false,noun);
  }
  for(const source of [
    'Spurious secondary eclipse signals were not detected.',
    'The model showed no secondary eclipse signals.',
    'The secondary eclipse in control data was not detected.',
    'No secondary eclipse signal was seen in the training set.',
    'Others reported no evidence of the secondary eclipse.',
    'No measurable delay in the secondary eclipse signal was found.',
  ])assert.equal(matchesProblem('找未检出次食信号的研究。',source),false,source);
});

test('non-detection does not supply a missing band, depth cut or measured upper limit',()=>{
  const q='找未检出深度大于 5.5 ppm 的次食信号的研究。';
  const direct='We did not detect a secondary eclipse deeper than 5.5 ppm.';
  assert.equal(matchesProblem(q,direct),true);
  for(const passage of [
    direct.replace('5.5','55'), direct.replace('5.5','50.5'), direct.replace('deeper than','below'),
    direct.replace('ppm','days'),direct.replace('deeper than','at least'),
    'We did not detect a secondary eclipse. The primary transit depth was above 5.5 ppm.',
    'We measured noise above 5.5 ppm but did not detect a secondary eclipse.',
  ])assert.equal(matchesProblem(q,passage),false,passage);
  const limit='找未检出次食信号且给出上限的论文。';
  const bare='We did not detect a secondary eclipse.';
  assert.equal(matchesProblem(limit,bare),false);
  assert.equal(matchesProblem(limit,bare+' We place an upper limit of 181 ppm on the eclipse depth.'),true);
  assert.equal(matchesProblem(limit,bare+' We place an upper limit of 181 ppm on the primary depth.'),false);
  const infrared='找未检出近红外次食信号的观测研究。';
  assert.equal(matchesProblem(infrared,bare),false);
  assert.equal(matchesProblem(infrared,'We did not detect a secondary eclipse in our near-infrared observations.'),true);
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

// A saved problem is checked even when its only condition is implied.
function matchesProblem(request, text, quote = text) {
  const unit = {id:'fixture:1',text};
  const wanted = evidenceCriteria(request,true);
  assert.ok(wanted.length>0,request);
  const citations = wanted.map((_,i)=>({criterion:i+1,evidenceId:unit.id,quote,verdict:'supported'}));
  return checkScopeEvidence(request,citations,[unit],"",true).passed;
}

test('a reported common process cannot stand in for an absent spatial pattern or eclipse',()=>{
  for(const [noun,zhNoun] of [
    ['Hellings–Downs spatial correlations','赫林斯唐斯角相关'],
    ['secondary eclipse signal','次食信号'],
    ['Echo-Ridge correlations','Echo-Ridge 相关性'],
  ]){
    const claim='这篇论文发现了'+zhNoun+'。';
    const scope='找有'+zhNoun+'观测证据的研究。';
    for (const passage of [
      'No evidence for '+noun+' was found.',
      'Our results provided no statistically robust evidence for '+noun+'.',
      'None of the data sets showed '+noun+'.',
      'We saw no evidence of the presence of '+noun+'.',
      'We found no evidence supporting '+noun+'.',
      'The '+noun+' did not reach statistical significance.',
      'The '+noun+' remained undetected.',
      'The '+noun+' has not been detected.',
      'The '+noun+' was not conclusively detected.',
    ]){
      const paper=other+' '+passage;
      assert.equal(matchesProblem(scope,paper,noun),false,passage);
      assert.equal(verify(paper,noun,claim,claim).clean,false,passage);
    }
    for(const line of ['此次观测未见'+zhNoun+'。','我们没能检测到'+zhNoun+'。','我们没有观测到'+zhNoun+'。']){
      assert.equal(matchesProblem('Find a detection of '+noun+'.',line),false,line);
      assert.equal(verify(line,line,'We detected '+noun+'.').clean,false,line);
    }
  }
});

test('keep a definite eclipse reference local and retain useful null results and upper limits',()=>{
  const a='We attempted to observe the secondary eclipse. There was no firm detection of the eclipse.';
  const b='We attempted to observe the secondary eclipse. In a separate observation we studied the primary eclipse. There was no firm detection of the eclipse.';
  const claim='我们在观测中检出了次食。';
  const q='the eclipse';
  assert.equal(verify(a,q,claim).clean,false);
  assert.equal(nullFindingGuard(b)(claim,[q]),false);
  for(const request of ['找次食信号的观测上限。','找未检出次食信号的论文。','是否检出次食信号？未检出也收。']){
    const line='We do not detect the secondary eclipse signal, but measure an upper limit on its depth.';
    assert.equal(matchesProblem(request,line),true,request);
  }
});

test('a positive result for one sample cannot reverse the other sample, including in a single citation',()=>{
  for (const [a,b] of [
    ['the secondary eclipse of HD 209458b','the secondary eclipse of HD 209458c'],
    ['the secondary eclipse of KELT-9b','the secondary eclipse of Kepler-7b'],
    ['Hellings–Downs spatial correlations in sample A','Hellings–Downs spatial correlations in sample B'],
    ['Echo-Ridge correlations in sample A','Echo-Ridge correlations in sample B'],
  ]){
    const no='We did not detect '+a+'.',yes='We detected '+b+'.',text=no+' '+yes;
    const first='Find studies that detect '+a+'.', second='Find studies that detect '+b+'.';
    for(const quote of [no,yes,text]){
      assert.equal(matchesProblem(first,text,quote),false,quote);
      assert.equal(verify(text,quote,'We detected '+a+'.').clean,false,quote);
    }
    for(const quote of [yes,text]){
      assert.equal(matchesProblem(second,text,quote),true,quote);
      assert.equal(verify(text,quote,yes).clean,true,quote);
    }
  }
});

test('Chinese requests for observational evidence reject mock data and proposed detections alone',()=>{
  const request='找有次食观测证据的研究。',result='这项研究给出了次食的观测证据。';
  const positive='We detected the secondary eclipse in telescope observations.';
  for (const line of [
    'In mock observations we detected the secondary eclipse.',
    'We detected the secondary eclipse in simulations.',
    'The planned survey could detect the secondary eclipse.',
  ]) {
    assert.equal(matchesProblem(request,line),false,line);
    assert.equal(verify(line,line,result).clean,false,line);
    assert.equal(matchesProblem(request,line+' '+positive,positive),true,line);
    assert.equal(verify(line+' '+positive,positive,result).clean,true,line);
  }
});

test('a property statement cannot prove detection and cannot veto a separate direct observation',()=>{
  const request='Find observations that detect M12 signals.';
  const observation='We detected M12 signals.';
  for(const statement of [
    'No measurable lag was observed in the M12 signals.',
    'We saw no evidence of a bias in the M12 signals.',
    'We found no significant variation in the amplitudes of the M12 signals.',
    'No mismatch was found for the M12 signals.',
    'No additional training was required to detect M12 signals.',
  ]){
    const paper=statement+' '+observation;
    assert.equal(matchesProblem(request,statement),false,statement);
    assert.equal(matchesProblem(request,paper,statement),false,statement);
    assert.equal(matchesProblem(request,paper,observation),true,statement);
    assert.equal(matchesProblem('Detect M12 at least 5 sigma.',paper,observation),false);
  }
  assert.equal(matchesProblem(request,'我们观察到了M12 信号。'),true);
  assert.equal(matchesProblem(request,'The experiment, with no prior assumptions, detected M12 signals.'),true);
  for(const other of ['neither M12 nor E44','contamination of M12 signals','an artifact instead of M12 signals',
    'a change in M12 signals','weak M12 signals','M12 signals in a control sample']){
    assert.equal(matchesProblem(request,'The experiment, with no prior assumptions, detected '+other+'.'),false,other);
  }
  for(const line of ['No M12 signals were detected.','M12 signals were not detected.','M12 signals are not confirmed.']){
    assert.equal(matchesProblem(request,line+' '+observation,observation),false,line);
    assert.equal(matchesProblem('Detect M12 at least 5 sigma.',line+' We detected M12 at 5.3 sigma.','We detected M12 at 5.3 sigma.'),false,line);
  }
});
