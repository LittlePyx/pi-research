import test from 'node:test';
import assert from 'node:assert/strict';
import {firstArrivalPriority,orderEvidenceForReview} from '../lib/discovery/query-evidence.ts';
import {requestsMeasurement,measurementCapability} from '../lib/discovery/measurement-results.ts';
import {observationConflict} from '../lib/discovery/observation-source.ts';
import {nullFindingGuard} from '../lib/discovery/null-finding.ts';
import {checkScopeEvidence} from '../lib/recommendation-scope.ts';

const scope='Find observational evidence for the river flow signal in winter.';
const queries=['river flow winter signal'];
const result='We measured the winter river flow signal in the upstream sample.';
const possible='The winter river flow signal can be measured using this array of instruments.';
const validation='This paper describes independent sensors distributed over a mountain catchment in the northern part of the survey region.';
const paper=(id,text,group='river')=>({id,title:'Winter river flow signal',abstractText:text+' '+validation,group});
const estimate=paper('feasibility',possible);
const actual=paper('measurement',result);
const assess=firstArrivalPriority(scope,queries);
const cohort=firstArrivalPriority(scope,queries,'selection');
const order=items=>orderEvidenceForReview(items,scope,queries,p=>p.group).map(x=>x.id);

test('capabilities, requirements and explanatory questions do not compete as observed results',()=>{
  for(const text of [
    possible,'The winter river flow signal may be accurately detected with wider coverage.',
    'To demonstrate the winter river flow signal, observations must cover the whole basin.',
    'We answer frequently asked questions about the winter river flow signal detected by earlier surveys.',
    'We find that the lack of the river flow signal in winter cannot establish a trend.'
  ]){
    const p=paper('adjacent',text);
    assert.equal(cohort(p).direct,true,text);
    assert.equal(assess(p).direct,false,text);
    assert.equal(assess(p).evidence,'');
  }
  assert.ok(assess(actual).direct);
  assert.equal(assess(actual).evidence,result);
  const other=paper('mixed','We measured the river flow signal in winter despite a lack of the summer river flow signal.');
  assert.equal(assess(other).direct,true);
  const request=firstArrivalPriority('How can the winter river flow signal be measured?',queries);
  assert.ok(request(estimate).direct);
  assert.equal(requestsMeasurement('Finite sample coverage. Empirical coverage alone does not qualify.'),false);
  for (const verb of ['detected','observed','measured']) {
    assert.equal(measurementCapability('The signal can be measured and we '+verb+' it in summer.'),false);
    assert.equal(assess(paper('found','We '+verb+' the river flow signal in winter.')).reported,true);
  }
});

test('keep each direction and recovery slot fixed, swapping only the unsupported lead with a documented result',()=>{
  const gap={...actual,id:'pending',abstractText:''};
  const middle=paper('related','We report related results from a different catchment.');
  const input=[estimate,gap,{...actual,id:'other',group:'snow'},middle,actual,{...actual,id:'later'}];
  assert.deepEqual(order(input),['measurement','pending','other','related','feasibility','later']);
  assert.deepEqual(input.map(x=>x.id),['feasibility','pending','other','related','measurement','later']);
  assert.deepEqual(order([actual,estimate]),['measurement','feasibility']);
  assert.deepEqual(order([estimate,{...actual,group:'other'}]),['feasibility','measurement']);
  assert.deepEqual(order([estimate,{...actual,abstractText:result+' '+validation+' ...'}]),['feasibility','measurement']);
  assert.equal(orderEvidenceForReview(input,'Find work on river catchments.',queries,p=>p.group),input);
});

test('a second claim about a different observable, a simulation or a keyword split between searches cannot advance a paper',()=>{
  for(const text of [
    'We measured the sensor temperature.',
    'We measured the winter river flow using simulated spectra.',
    'We observe no winter river flow signal.',
    'We measured winter humidity.',
    'We estimated that we might detect a winter river flow signal.'
  ]){
    const other=paper('adjacent','We derive a model of the winter river flow signal. '+text);
    assert.deepEqual(order([estimate,other]),['feasibility','adjacent'],text);
  }
  const x=paper('mixed','We derive a model of the winter river flow signal. We measured winter humidity.');
  assert.deepEqual(orderEvidenceForReview([estimate,x],scope,[...queries,'ambient humidity calibration'],p=>p.group),[estimate,x]);
});

test('clipped potential measurement and prerequisites cannot substantiate a claim of completed observations',()=>{
  for (const [source,quote] of [
    [possible,'using this array of instruments'],
    ['To demonstrate the effect, observations must include the whole basin.','include the whole basin'],
    ['这种信号有望通过新仪器测得。','通过新仪器测得']
  ]) {
    assert.ok(observationConflict(source,'The study measured the signal.',[quote]),source);
    assert.ok(observationConflict(source,'本研究测得信号。',[quote]),source);
    assert.equal(observationConflict(source,'是否能够实测这一信号？',[quote]),false);
    assert.equal(observationConflict(source,'This signal can be measured in real observations.',[quote]),false);
    assert.equal(observationConflict(source,'The condition describes how to measure this signal in real data.',[quote]),false);
  }
  const units=[{id:'u',text:possible+' '+result}];
  const check=quote=>checkScopeEvidence('Require actual measurements with observational data.',
    [{criterion:1,verdict:'supported',quote,evidenceId:'u'}],units).passed;
  assert.equal(check('using this array of instruments'),false);
  assert.equal(check('in the upstream sample'),true);
});

test('a lack of a named observation survives cropped quotes and a completed Chinese verb',()=>{
  const denied='The lack of the characteristic River-Basin correlation cannot establish its source.';
  const guard=nullFindingGuard(denied);
  for (const claim of ['We found evidence for the River-Basin correlation.','我们发现了 River-Basin 相关性。']) {
    assert.ok(guard(claim,['characteristic River-Basin correlation']));
    assert.equal(guard(claim,['The River-Basin correlation was observed.']),false);
  }
  assert.equal(guard('We found evidence for the Lake-Edge correlation.',[denied]),false);
  assert.equal(guard('We report a lack of River-Basin correlations.',[denied]),false);
  for (const text of ['We found no lack of River-Basin correlations.','It was not a lack of River-Basin correlations.','A lack of calibration in the River-Basin correlations was addressed.'])
    assert.equal(nullFindingGuard(text)('We detected the River-Basin correlations.',[text]),false,text);
});

test('a dash between names preserves null results for the same outcome only',()=>{
  const denial='Nonetheless, no significant evidence of the River–Basin correlations in the timing array was found.';
  const guard=nullFindingGuard(denial);
  for (const name of ['River Basin','River-Basin','river-basin','River–Basin']) {
    assert.equal(guard('We found evidence for the '+name+' correlations.',['River–Basin correlations']),true,name);
  }
  for (const name of ['River Lake','River','Ridge Basin','River–Basis']) {
    assert.equal(guard('We detected '+name+' correlations.',[denial]),false,name);
  }
  for (const name of ['Ca-K','AB-CD','x-ray','A-12','Echo-3']) {
    const source='There is no evidence of the '+name+' correlation.';
    assert.equal(nullFindingGuard(source)('We detected the '+name.replace('-',' ')+' correlation.',[source]),false,name);
  }
  const queries=['river basin timing array correlation'];
  const entry=paper('not-found',denial);
  const rank=scope=>firstArrivalPriority(scope,queries)(entry);
  assert.equal(rank('An observational result reporting evidence for River Basin angular correlations.').direct,false);
  for (const question of [
    'Observational evidence on whether River Basin angular correlations were detected.',
    'We need upper limits on observed River Basin correlations.',
    'Find observational evidence of non-detections of River Basin correlations.',
    'Observational evidence for the Lake Ridge correlations.',
  ]) assert.equal(rank(question).direct,true,question);
});

const measuredScope='Direct measurement of the stellar velocity dispersion width in a dense molecular cloud.';
const measuredQuery='dense molecular cloud stellar velocity dispersion width measurement';
const headline='Dense molecular cloud stellar velocity dispersion measurement';
const context='Our instrument performs a measurement of stellar velocity dispersion (SVD) inside a molecular cloud. The experiment checks the range of the instrument and covers the entire spectrum. ';
const method={title:headline,abstractText:'The stellar velocity dispersion width in a dense molecular cloud can be measured by our instrument. We evaluate the practicality of the method and discuss its cost.'};
const measurement={title:headline,abstractText:context+'We measure the SVD width = 4.25 ± 0.35 units.'};
const ordered=(items,s=measuredScope,q=[measuredQuery])=>orderEvidenceForReview(items,s,q,x=>x.group);

test('a quantified measurement can displace a capability only within the selected direction',()=>{
  const missing={...measurement,abstractText:''};
  const second={...measurement,group:'second'};
  const pieces=[method,missing,second,measurement];
  assert.deepEqual(ordered(pieces),[measurement,missing,second,method]);
  assert.deepEqual(pieces,[method,missing,second,measurement]);
  const priority=firstArrivalPriority(measuredScope,[measuredQuery]);
  assert.equal(priority(measurement).direct,false);
  assert.ok(measurement.abstractText.includes(priority(measurement).evidence));
  for(const sentence of [
    'We measured the SVD width = -0.3 ± 0.05 units.',
    'We measure the isotropic SVD scale, and the transverse width $D_M(z_\\mathrm{eff})=(5.80 \\pm 0.10)$.'
  ]) {
    const found={...measurement,abstractText:context+sentence};
    assert.equal(ordered([method,found])[0],found);
  }
  assert.equal(ordered(pieces,measuredScope,[measuredQuery,'separate measurement'])[0],method);
  assert.equal(ordered(pieces,measuredScope+' Use only QXF.')[0],method);
  assert.equal(ordered(pieces,'How can the spectrum be measured?')[0],method);
  const related={...method,abstractText:validation+' We discuss other related experiments.'};
  assert.equal(ordered([related,method,measurement])[0],related);
});

test('values, definitions and claims in other contexts cannot supply the measured quantity',()=>{
  for(const text of [
    'We measure the SVD width = 4.25 units.',
    'We measure the SVD spectrum at this width. Flux = 4.25 ± 0.35.',
    'We measure the SVD width uncertainty = 4.25 ± 0.35.',
    'We measure the SVD width = 4.25 ± 0.35 on synthetic data.',
    'We measure the SVD width = 4.25 ± 0.35 for the model alone.',
    'We measure noise of the SVD at width = 4.25 ± 0.35.',
    'We measure a different SVD width = 4.25 ± 0.35.',
    'We measure the SVD width = 4.25 ± 0.35 relative to earlier observations.',
    'We measure the SVD width = 4.25 ± 0.35 as reported in the past.',
    'We measure the SVD spectrum, and the width = 4.25 ± 0.35 in another sample.',
    'We measure the SVD width = 4.25 ± 0.35?',
    'We measure the SVD width = 4.25 ± 0.35. Our system validation data (SVD) cover the entire sample.',
    'We measure the SVD-like width = 4.25 ± 0.35.',
    'We measure the svd width = 4.25 ± 0.35.',
    'We measure the QQQ width = 4.25 ± 0.35 from SVD observations.',
    'We measure the SVD width = 4.25 ± 0.35. The analysis continues ...'
  ]) assert.equal(ordered([method,{title:headline,abstractText:context+text}])[0],method,text);
  const reverse='We measure the SVD width = 4.25 ± 0.35. '+context;
  assert.equal(ordered([method,{title:headline,abstractText:reverse}])[0],method);
});
