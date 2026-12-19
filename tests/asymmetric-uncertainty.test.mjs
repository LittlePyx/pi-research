import test from 'node:test';
import assert from 'node:assert/strict';
import {supportedMeasurements as supports, supportedBilingualMeasurements as bilingual} from '../lib/discovery/claim-measurements.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

test('require the central value, signed errors and unit on the same observation',()=>{
  const sources=['Temperature: 811_{-70}^{+69} K.','Temperature: 595^{+21}_{-33} K.'];
  for(const ok of ['温度 811 +69/-70 K。','温度为 811₋₇₀⁺⁶⁹ 开尔文。','Temperature 811 (-70, +69) K.',
    '温度的上误差为 69 K，下误差为 70 K。','The lower uncertainty is 70 K.','Temperature 811 K.']){
    assert.ok(supports(ok,sources),ok);
  }
  for(const bad of ['Temperature 777_{-70}^{+69} K.','Temperature 811 +70/-69 K.','Temperature 811 ± 69 K.',
    'Temperature 811 +69/-33 K.','Temperature 595 +69/-70 K.','Temperature 811_{+69}^{-70} K.',
    'Temperature 811 +69/+70 K.','Temperature 811 +69/-70 mK.','Temperature 811 +69/-70.',
    '温度的上误差为 70 K。','The lower uncertainty is 69 K.','Temperature 70 K.','Temperature -70 K.']){
    assert.equal(supports(bad,sources),false,bad);
  }
  assert.ok(bilingual('温度 811 +69/-70 K。',sources[0],sources));
  assert.equal(bilingual('温度 811 +69/-70 K。',sources[1],sources),false);
  assert.equal(supports('Temperature 811 +69/-70 K.',['811 K.','The errors were 69 K and 70 K.']),false);
});

test('preserve signs, powers of ten, dimensions, limits and concurrent symmetric results',()=>{
  for(const [source,trueText,falseText] of [
    ['Slope = - 2.07^{+0.01}_{-0.02}.','Slope = −2.07 +0.01/-0.02.','Slope = 2.07 +0.01/-0.02.'],
    ['Flux: 0.44 +0.12/-0.08 mJy.','Flux: 0.44_{-0.08}^{+0.12} mJy.','Flux: 0.44 +0.12/-0.08 Jy.'],
    ['Value $(2.4^{+0.7}_{-0.6})\\times 10^{-15}$.','Value (2.4 +0.7/-0.6) × 10⁻¹⁵.','Value 2.4 +0.7/-0.6 × 10^-14.'],
    ['Velocity 3 +2/-1 km/s.','Speed 3 +2/-1 km per second.','Distance 3 +2/-1 km.'],
    ['An upper limit of 9 +2/-1 ms.','An upper limit of 9^{+2}_{-1} ms.','A measurement of 9 +2/-1 ms.'],
    ['Times 0.043 +0.003/-0.002 s and 21 ± 1 ms.','时间为 43^{+3}_{-2} 毫秒。','Time 21 +3/-2 ms.'],
    ['Precision 88^{+3}_{-2}% and recall 90^{+4}_{-1}%.','精确率为 88 +3/-2%。','召回率为 88 +3/-2%。'],
    ['A ratio of 1.45^{+0.10}_{-0.09}.','比值为 1.45（−0.09，+0.10）。','A ratio of 1.45^{+0.1}_{0.07}.'],
    ['The value was 23 ± 2 ms.','Time 23 +2/-2 ms.','Time 23 +2/-1 ms.'],
  ]){
    assert.ok(supports(trueText,[source]),trueText);
    assert.equal(supports(falseText,[source]),false,falseText);
  }
  for(const text of ['Use n^{-1/2} and x_1^2.','Code length 2^m.','Consider b=2^3_4 and 1 + 2/3.','Values 1, 2, -3 and 10^{-12}.']){
    assert.ok(supports(text,[]),text);
  }
});

test('swapping the complete results or only their errors cannot change which subject had each outcome',()=>{
  for(const [a,b] of [['811_{-70}^{+69} K','595_{-33}^{+21} K'],['30^{+4}_{-2} ms','30^{+5}_{-3} ms']]){
    const text=(x,y)=>'For A we found '+x+' while B showed '+y+'.';
    assert.equal(supports(text(b,a),[text(a,b)]),false);
    assert.ok(supports(text(a,b),[text(a,b)]));
  }
});

for(const legacy of [false,true])test('verify both the cited reading and the delivered text, legacy='+legacy,()=>{
  const source='The measured temperature was 811 +69/-70 K and the reference temperature 70 K.';
  const field='summary', id='e1', fields=[field];
  function check(excerpt,zh='',en='',quote='811 +69/-70 K'){
    const claim={field,claimExcerpt:excerpt,verdict:'supported',evidenceQuote:quote,...(legacy?{}:{evidenceId:id})};
    return sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:100,
      supportedEvidenceIds:[id],supportedFields:fields,claimChecks:[claim]},{
      allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceTexts:[source],
      ...(legacy?{}:{evidenceById:new Map([[id,source]]),allowedEvidenceIds:new Set([id])}),
      factDraft:{summaryZh:zh,summaryEn:en}});
  }
  assert.ok(check('The temperature was 811 K.','温度为 811 +69/-70 K。','Temperature 811_{-70}^{+69} K.').clean);
  assert.ok(check('Temperature 70 K.','','','reference temperature 70 K').clean);
  for(const wrong of ['Temperature 70 K.','温度 801 +69/-70 K。','Temperature 811_{-69}^{+70} K.','The upper uncertainty is 70 K.']){
    for(const result of [check(wrong),check('Measurement.',wrong),check('Measurement.','',wrong)]){
      assert.equal(result.clean,false,wrong);
      assert.equal(result.verdict,'revise');
    }
  }
});
