import test from 'node:test';
import assert from 'node:assert/strict';
import { abstractEvidenceUnits, sanitizeEvidenceVerificationDraft } from '../lib/evidence-verification.ts';
import { directMeasurementGaps } from '../lib/direct-measurement.ts';
import { supportedMeasurements as supports } from '../lib/discovery/claim-measurements.ts';

function audit({zh='',en='',excerpt='The authors report a measured result.',quote='',more=[]}) {
  const source='The error rate decreased by 3.1%. The time budget increased by 8%.';
  const evidenceById=new Map([['a',source],['b','The held-out accuracy was 97.5%.']]);
  const claimChecks=[{field:'summary',claimExcerpt:excerpt,evidenceId:'a',evidenceQuote:quote},
    {field:'method',claimExcerpt:'A held-out test.',evidenceId:'b'},...more];
  const fields=['summary','method'];
  return sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:99,supportedFields:fields,
    supportedEvidenceIds:['a','b'],claimChecks:claimChecks.map(check=>({...check,verdict:'supported'}))},
    {allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceById,allowedEvidenceIds:new Set(evidenceById.keys()),
     factDraft:{summaryZh:zh,summaryEn:en}});
}

test('verify the actual fields independently of a generic claim check, using only their own citations',()=>{
  assert.ok(audit({zh:'错误率下降3.10%。',en:'Error rate fell by 3.1 percent.'}).clean);
  for(const bad of [{zh:'准确率为97.5%。'},{en:'A 97.5% accuracy.'},{excerpt:'Accuracy 97.5%.'},
    {zh:'错误率下降了百分之八。',en:'Error rate increased by 3.1%.'},
    {zh:'预算增加8%。',en:'Error rate decreased by 3.1%.'},
    {zh:'预算增加8%。',quote:'error rate decreased'},
    {excerpt:'Budget rose by 8%.',quote:'error rate decreased'}]){
    const report=audit(bad);
    assert.equal(report.clean,false,JSON.stringify(bad));
    assert.equal(report.verdict,'revise');
  }
  assert.ok(audit({en:'Accuracy was 97.5%.',
    more:[{field:'summary',claimExcerpt:'Accuracy 97.5%.',evidenceId:'b'}]}).clean);
});

test('do not break decimal measurements or common abbreviations across evidence units',()=>{
  const units=abstractEvidenceUnits('As in Fig. 2, the temperature was 1.2 °C. The confidence was 99.8%. 误差下降3.1%。下一句。');
  assert.deepEqual(units.map(x=>x.text),['As in Fig. 2, the temperature was 1.2 °C.',
    'The confidence was 99.8%.','误差下降3.1%。','下一句。']);
});

const cases=[
  ['The accuracy increased from 85% to 92%. The error rate fell from 15% to 8%.',
    ['错误率从15%降至8%，准确率从85%提高到92%。','The error rate decreased from 15 to 8 percent.','The final accuracy was 92%.'],
    ['准确率由15%降至8%。','The error rate fell from 8% to 15%.','The error rate increased from 15% to 8%.',
     'The error rate fell by 8%.','错误率降至15%。','最终准确率为85%。','The error rate decreased from 17 to 8 percent.']],
  ['The measured latency dropped from 5 ms to 1 ms.',
    ['延迟从0.005秒降至1000微秒。'],['延迟从17降至1毫秒。','The latency dropped by 1 ms.']],
  ['Precision and recall were 6.5% and 8.2%, respectively.',
    ['Recall was 8.2%. Precision was 6.5%.','精确率为0.065，召回率为0.082。'],
    ['We report 8.2% precision.','精确率和召回率分别达到8.2%和6.5%。','召回率为0.065。']],
  ['We find 7% in group A and 11% in group B.',
    ['We find 7.0% in group A and 11% in group B.'],['We find 11% in group A and 7% in group B.']],
  ['Accuracy improved by 2.5 percentage points.',['准确率提高2.50个百分点。'],['准确率提高2.5%。','Accuracy improved to 2.5%.']],
  ['The cavity operates at 4.5 GHz.',['腔频率4500兆赫兹。'],['Cavity at 4500 mHz.','Frequency 4.5 MHz.']],
  ['The lifetime was 120 $\\mu$s.',['寿命为0.12毫秒。'],['The lifetime was 120 ms.']],
  ['The warming was 1.2 °C.',['增温1.20摄氏度。'],['A warming of 2.1 °C.']],
  ['The error was at most 7%.',['错误率不超过7%。'],['The error was 7%.','The error was below 7%.','误差至少7%。']],
  ['The score was between 7 and 19%.',['The score was between 7% and 19%.'],['The score was 19%.']],
  ['We detect methane and carbon dioxide at 5σ and 3σ, respectively.',
    ['以5σ检出甲烷。','We detect CO2 at 3 sigma.'],['We detect CH4 at 3σ.','以5σ检出二氧化碳。']],
  ['We do not detect CO2 and report a 3σ upper limit.',[],['We detect CO2 at 3σ.']],
  ['We report a tentative detection of H2O at 3σ.',['We report a tentative detection of H2O at 3σ.'],['We detect H2O at 3σ.']],
];

for(const [source,valid,invalid] of cases)test('preserve the measurement and its role in '+source,()=>{
  for(const claim of valid)assert.equal(supports(claim,[source]),true,claim);
  for(const claim of invalid)assert.equal(supports(claim,[source]),false,claim);
});

test('two unrelated measurements cannot form one change',()=>{
  assert.equal(supports('Accuracy rose from 7% to 19%.',['Accuracy was 7%.','The score was 19%.']),false);
});

test('an independently qualified second measurement cannot be treated as certain or change the first range',()=>{
  const first='We report evidence of H2S at 2.7–3.1σ';
  const second=' and a potential inference of NH3 at 1.2–4.7σ';
  const cited=first+second+', depending on the analysis, and we discuss possible interpretations.';
  assert.deepEqual(directMeasurementGaps('H2S ≥ 2.7σ',cited,cited),[]);
  for(const q of ['H2S ≥ 3σ','检测到H2S','NH3 ≥ 1σ','NH3 was detected']){
    assert.ok(directMeasurementGaps(q,cited,cited).length,q);
  }
  for(const extra of [', both tentative.',', in simulated data.',', neither of which was confirmed.']){
    const source=first+second+extra;
    assert.ok(directMeasurementGaps('H2S ≥ 2.6σ',source,source).length,extra);
  }
  assert.ok(supports('H2S 的显著性为 2.7–3.1σ。',[cited]));
  for(const claim of ['We confirm H2S at 2.7–3.1σ.','NH3 at 2.7–3.1σ.','H2S 1.2–4.7σ','We detect NH3 at 1.2–4.7σ.']){
    assert.equal(supports(claim,[cited]),false,claim);
  }
});
