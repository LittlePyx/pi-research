import test from 'node:test';
import assert from 'node:assert/strict';
import {supportedMeasurements as supports} from '../lib/discovery/claim-measurements.ts';
import {supportsSignalClaims} from '../lib/direct-measurement.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

const source='This solution is preferred over $Λ$CDM at $3.1σ$ for the combination of DESI BAO and CMB data.';

test('keep significance attached to the direction of the comparison and the stated dataset',()=>{
  for (const good of [source, '观测结果在 3.1σ 水平上更支持这个方案而非ΛCDM。',
    'With CMB and DESI BAO data, this solution is preferred over ΛCDM at 3.1σ.']){
    assert.ok(supports(good,[source]),good);
  }
  for (const bad of ['ΛCDM 优于该方案，显著性为 3.1σ。','The observations proved the theory at 3.1σ.',
    'We ruled out ΛCDM at 3.1σ.', 'Using CMB data alone, this solution is preferred over ΛCDM at 3.1σ.',
    '在 DESI BAO 和 HST 联合数据中，该方案优于 ΛCDM，显著性为 3.1σ。','该方案优于ΛCDM，显著性为3.5σ。']){
    assert.equal(supports(bad,[source]),false,bad);
  }
});

test('do not pool results with swapped comparison roles, strengths or samples',()=>{
  const ev='In dataset A, model X is preferred over model Y at 3.5σ. In dataset B, model Y is preferred over model X at 3.5σ.';
  assert.ok(supports('在数据集B中，模型Y优于模型X，显著性为3.5σ。',[ev]));
  assert.equal(supports('Dataset A favors model Y over model X at 3.5σ.',[ev]),false);
  assert.equal(supports('We prefer model Y over model X at 3.5σ in dataset C.',[ev]),false);
  const a='Model X was favored over model Y at 3.5σ.';
  assert.ok(supports('模型 X 优于模型 Y，显著性为3.5σ，但并未排除模型Y。',[a]));
  for(const bad of ['Model Y was strongly preferred over model X at 3.5σ.',
    '数据以3.5σ显著性支持模型Y而非模型X。','显著性为3.5σ，数据更倾向于模型Y。',
    'There is evidence in favor of Y at 3.5σ.','The data disfavor model X at 3.5σ.',
    '模型Y相对于模型X更优，显著性为3.5σ。','The data do not favor model X over model Y at 3.5σ.']){
    assert.equal(supports(bad,[a]),false,bad);
  }
  const two='Model X is preferred over model Y at 3.5σ and model C is preferred over model D at 1.9σ.';
  assert.ok(supports('The observations favor model C over model D at 1.9σ.',[two]));
  assert.equal(supports(two.replace('C is preferred over model D','D is preferred over model C'),[two]),false);
  for (const weak of ['There is 3.5σ tension between model X and model Y.',
    'We find no statistical preference for model X over model Y at 3.5σ.',
    'The data favor model X over model Y at 2.5-3.5σ.','We forecast that the data might favor model X over model Y at 3.5σ.']){
    assert.equal(supportsSignalClaims(a,[weak]),false,weak);
  }
});

test('the model name exception cannot be used to manufacture a molecular detection',()=>{
  const model='We favor model K over model CO2 at 3.1σ.';
  assert.ok(supports(model,[model]));
  assert.equal(supports(model,['We favor K over CO2 at 3.1σ.']),false);
  for (const bad of ['We detect CO2 at 3.1σ.', 'This solution is preferred over ΛCDM at 3.1σ and H2S was detected at 3.1σ.',
    'CO2 at 3.1σ.','We favor model K over model CO2 at 3.1σ and observe CO2 at 3.1σ.']){
    assert.equal(supports(bad,[source,model]),false,bad);
  }
  assert.ok(supports('We detect CO2 at 3.1σ.',[source,'We detect CO2 at 3.1σ.']));
});

for (const legacy of [false,true]) test('audit comparison direction in citations and both display languages, legacy='+legacy,()=>{
  const text='Model X is preferred over model Y at 3.5σ in dataset A.';
  const id='e1', field='summary', fields=[field];
  function audit({excerpt='A comparison result.',zh='',en='',quote=text}){
    const claim={field,claimExcerpt:excerpt,verdict:'supported',evidenceQuote:quote,...(legacy?{}:{evidenceId:id})};
    return sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:100,
      supportedEvidenceIds:[id],supportedFields:fields,claimChecks:[claim]},{
      allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceTexts:[text],
      ...(legacy?{}:{evidenceById:new Map([[id,text]]),allowedEvidenceIds:new Set([id])}),
      factDraft:{summaryZh:zh,summaryEn:en}});
  }
  assert.ok(audit({excerpt:text,zh:'在数据集A中，模型X优于模型Y，显著性为3.5σ。',en:text}).clean);
  for(const wrong of [{excerpt:'Model Y is favored over X at 3.5σ.'},
    {zh:'模型Y优于模型X，显著性为3.5σ。',en:text},
    {zh:'这以 3.5σ 排除了模型 Y。'},{en:'Model X is preferred at 3.5σ in dataset B.'},
    {excerpt:'Model Y is favored over X at 3.5σ.',quote:'at 3.5σ in dataset A'}]){
    const result=audit(wrong);
    assert.equal(result.clean,false,JSON.stringify(wrong));
    assert.equal(result.verdict,'revise');
  }
});
