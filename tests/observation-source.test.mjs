import test from 'node:test';
import assert from 'node:assert/strict';
import { observationConflict } from '../lib/discovery/observation-source.ts';
import { abstractEvidenceUnits, sanitizeEvidenceVerificationDraft } from '../lib/evidence-verification.ts';
import { checkScopeEvidence } from '../lib/recommendation-scope.ts';

const measured='We measured the rate using real observations.';
const zh='研究给出了基于真实观测数据的实测值。';
const mock='We measured the rate with synthetic spectra designed to reproduce real observations.';
const quote='measured the rate';
const conflicts=(source,statement=measured)=>observationConflict(source,statement,[source]);

test('measurements on simulated inputs are not real observations just because they use real survey settings',()=>{
  for(const text of [
    mock,'We obtained unbiased measurements in a mock catalogue.',
    'We recover the signal in simulated data sets at levels consistent with real observations.',
    'Using mocks, we measure the shift of the peak.',
    'We demonstrate this method with synthetic survey data.',
    'We report measurements of the effect using N-body simulations.',
    'The fitted simulated measurements have the same errors as observed data.',
    '我们用合成光谱测得了峰位。','从这批模拟观测中得到了与实测一致的信号。','我们在数值模拟中测得了该信号。'
  ])for(const claim of [measured,zh,'必须使用实测数据，排除模拟。','Direct measurements from real data without simulations.'])
    assert.ok(conflicts(text,claim),text+' / '+claim);
});

test('do not reject true observations, validation studies, synthetic apertures or explicit simulation requests',()=>{
  for(const text of [
    'The method is evaluated on synthetic and real datasets.',
    'We used both observed data and synthetic data for this comparison.',
    'We compared the results on real-world samples and mock samples.',
    '我们在合成数据和实测数据上测试了方法。',
    'We measured the rate on real data and tested the model using simulated data.',
    'We measured the rate from real observations, as validated on mocks.',
    'After validation on synthetic data, we measure the rate in real observations.',
    'We analyzed real observations rather than synthetic samples.',
    'We use observed data, not simulations.',
    'We use synthetic aperture radar data to measure the flow.',
    'We estimate the effect on real data with synthetic controls.',
    'The real data have higher precision than the mock data.',
    '我们用实测数据而非合成数据测量。','先用模拟数据验证方法，再用真实观测数据测量。'
  ])assert.equal(conflicts(text),false,text);
  for(const claim of [
    'The study uses synthetic data to model the signal.',
    'We did not use real observations.','There were no real observations.',
    'The simulations agree with real data.','Tests on real observations remain for future work.',
    'Results from real observations or simulated spectra.', 'We find no detection in the simulated sample.',
    '未使用真实观测数据。','模拟结果与实测结果吻合。','仍需用真实数据验证。','用模拟数据或真实观测数据。'
  ])assert.equal(conflicts(mock,claim),false,claim);
});

test('short quotes retain provenance across unit boundaries without contaminating the next real result',()=>{
  const intro='We generate synthetic survey catalogues. ';
  const next='To measure the distance we use two correlation functions. ';
  const calc='The mean of these realizations recovers the distance without bias.';
  const whole=intro+next+calc+' '+measured;
  assert.ok(observationConflict(whole,zh,['we use two correlation functions']));
  assert.ok(observationConflict(whole,zh,['recovers the distance']));
  assert.equal(observationConflict(whole,zh,['the rate using real observations']),false);
  assert.equal(observationConflict('The model was tested using simulated spectra before unblinding. We then measure the distance.',measured,['We then measure the distance']),false);
  assert.equal(observationConflict('',measured,['We use mock samples.']),true);
  assert.equal(observationConflict(whole,measured,['']),false);
  const calibration='We validated our approach on mock data. To measure the effect we then used telescope photometry.';
  assert.equal(observationConflict(calibration,measured,['we then used telescope photometry']),false);
  assert.equal(observationConflict('',measured,['We generate the data.']),false);
});

const units=abstractEvidenceUnits(mock+' We then observed the source with a telescope.',{complete:true});
const id=units[0].id;
const checks=[{criterion:1,quote,evidenceId:id,verdict:'supported'}];
test('a positive reviewer cannot pass a required real observation with a cropped mock quote',()=>{
  for(const scope of ['Only real observational data.','必须使用真实观测数据。','Only real observations, excluding forecasts.']){
    const requirements=checkScopeEvidence(scope,checks,units);
    assert.equal(requirements.passed,false,scope);
    assert.match(requirements.failures.join(' '),/simulated/);
  }
  assert.equal(checkScopeEvidence('排除纯模拟研究。',checks,units).passed,false);
  assert.equal(checkScopeEvidence('Exclude mock measurements.',checks,units).passed,false);
  assert.equal(checkScopeEvidence('排除真实观测数据。',checks,units).passed,true);
  assert.equal(checkScopeEvidence('Include measurements with synthetic spectra.',checks,units).passed,true);
  assert.equal(checkScopeEvidence('Only real observations or simulated spectra.',checks,units).passed,true);
});

test('check both the audit wording and the two fact fields, including revisions, not personal reading advice',()=>{
  const verify=(claimExcerpt,factDraft,field='summary')=>sanitizeEvidenceVerificationDraft({
    verdict:'verified',coverageScore:100,supportedFields:[field],claimChecks:[
      {field,claimExcerpt,evidenceQuote:quote,evidenceId:id,verdict:'supported'}
    ]},{requiredFields:[field],allowedFields:[field],requireAllFields:true,
      evidenceById:new Map([[id,units[0].text]]),evidenceTexts:[units[0].text],allowedEvidenceIds:new Set([id]),factDraft});
  assert.equal(verify(measured,{}).claimChecks[0].grounded,false);
  for(const draft of [{summaryZh:zh},{summaryEn:measured},{summaryZh:zh,summaryEn:'We measure the rate with synthetic data.'}]){
    const audit=verify(quote,draft);
    assert.equal(audit.verdict,'revise');
    assert.ok(audit.gateFailures.some(s=>s.includes('simulated evidence')));
  }
  assert.ok(verify(quote,{summaryZh:'用模拟数据估计了误差。'}).clean);
  assert.ok(verify(quote,{whyReadZh:'建议与真实观测数据对照。'},'whyRead').clean);
});
