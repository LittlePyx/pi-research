import test from 'node:test';
import assert from 'node:assert/strict';
import {supportedMeasurements as supports, supportedBilingualMeasurements as bilingual} from '../lib/discovery/claim-measurements.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

test('keep the estimate and every uncertainty on one observation in the same citation',()=>{
  const citations=['We measured 43 ± 2 ms and 21 ± 1 ms.','The second sample took 57 ± 3 ms.'];
  for(const claim of ['时间为 43 ± 2 毫秒。','Time: 0.043 ± 0.002 seconds.','The uncertainty was 2 ms.']){
    assert.ok(supports(claim,citations),claim);
  }
  for(const claim of ['耗时 17 ± 2 毫秒。','Time: 43 ± 1 ms.','Duration 21 ± 3 ms.','Elapsed time was 2 ms.',
    'Time 43 ± 2 s.','Time: 43 ± 2 ms per second.','A measurement of 43 ± 2.']){
    assert.equal(supports(claim,citations),false,claim);
  }
  assert.ok(supports('Time: 2 ms.',[...citations,'The next measurement was 2 ms.']));
  assert.equal(supports('A ratio of 0.42 ± 0.07.',['We observed 0.42.','We observed 0.07.']),false);
  assert.equal(supports('Measured 43 ± 2 ms.',['A measurement of 43 ms. Another 2 ms.']),false);
  assert.ok(supports('Time 0.002 ± 0.0001 s.',['Time $(2 ± 0.1)$ ms.']));
  assert.equal(supports('Time 0.001 ± 0.0001 s.',['Time $(2 ± 0.1)$ ms.']),false);
});

test('preserve signs, physical dimensions, metric names, exponents and ordering of successive errors',()=>{
  const examples=[
    ['Delay $-0.53 \\pm 0.61$ min.','A delay of −0.53 ± 0.61 min.','A delay of 0.53 ± 0.61 min.'],
    ['Depth 186$\\pm$45 ppm.','Depth 186 ± 45 ppm.','Depth 186 ± 45 ppb.'],
    ['A value of 18.5+/-1.2 Mpc.','Distance 18.50 ± 1.20 Mpc.','Distance 18.5 ± 1.2 kpc.'],
    ['Precision was 88% ± 2%, recall was 90% ± 3%.','召回率 90% ± 3%。','召回率 90% ± 2%。'],
    ['Precision was 91 ± 2%.','精确率为 91 ± 2%。','召回率为 91 ± 2%。'],
    ['The value was 18 ± 4 km/s.','A speed of 18 ± 4 km/s.','A distance of 18 ± 4 km.'],
    ['We obtain $(2.30 \\pm0.7)\\times10^{-2}$.','A ratio (2.3 ± 0.7)×10⁻².','A ratio of 2.3 ± 0.7.'],
    ['We measure 18 ± 4 km/s/Mpc.','We measure 18 ± 4 km/s/Mpc.','We measure 18 ± 4 km/s.'],
    ['The ratio is 1.2 ± 0.3 ± 0.8.','The ratio is 1.20 ± 0.30 ± 0.80.','The ratio is 1.2 ± 0.8 ± 0.3.']
  ];
  for(const [source,good,bad] of examples){
    assert.ok(supports(good,[source]),good);
    assert.equal(supports(bad,[source]),false,bad);
    assert.equal(supports(bad,[]),false,bad);
  }
  assert.ok(supports('We present a (1 ± ε) bound.',['The estimate has error ε.']));
  const sources=['We report 0.37 ± 0.19 and 0.45 ± 0.25.'];
  assert.ok(bilingual('结果为 0.37 ± 0.19 与 0.45 ± 0.25。','The ratios were 0.45 ± 0.25 and 0.37 ± 0.19.',sources));
  assert.equal(bilingual('拟合比值为 0.37 ± 0.19。','The ratio was 0.45 ± 0.25.',sources),false);
});

for (const legacy of [false,true]) test('check both the review and the rendered bilingual facts, including a cut-off width, legacy='+legacy,()=>{
  const text='The observed latency was 43 ± 2 ms on the final test set.';
  const id='e1', field='summary', short='2 ms on the final test';
  function audit({excerpt='A timing result.',zh='',en='',quote=text,body=text}){
    const fields=[field], claim={field,claimExcerpt:excerpt,verdict:'supported',evidenceQuote:quote,
      ...(legacy?{}:{evidenceId:id})};
    return sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:100,
      supportedEvidenceIds:[id],supportedFields:fields,claimChecks:[claim]},{
      allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceTexts:[body],
      ...(legacy?{}:{evidenceById:new Map([[id,body]]),allowedEvidenceIds:new Set([id])}),
      factDraft:{summaryZh:zh,summaryEn:en}});
  }
  assert.ok(audit({excerpt:'Time 43 ± 2 ms',zh:'测得 43 ± 2 毫秒。',en:'Time 0.043 ± 0.002 seconds.'}).clean);
  const body=text+' Reported latency was 2 ms on the final test set.';
  assert.ok(audit({zh:'耗时2毫秒。',body,quote:'Reported latency was 2 ms on the final test set.'}).clean);
  for(const bad of [{excerpt:'Time 17 ± 2 ms'},{zh:'时间为 17 ± 2 ms。'},{en:'Time 17 ± 2 ms.'},
    {excerpt:'Time 2 ms',quote:short},{en:'Time 2 ms',quote:short},{zh:'用时 2 毫秒。',quote:short},
    {zh:'用时 2 毫秒。',body,quote:short},{zh:'耗时为 43 ± 22 毫秒。'}]){
    const result=audit(bad);
    assert.equal(result.clean,false,JSON.stringify(bad));
    assert.equal(result.verdict,'revise');
  }
});
