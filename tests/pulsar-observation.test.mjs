import test from 'node:test';
import assert from 'node:assert/strict';
import {checkScopeEvidence,evidenceCriteria,resultFactRules} from '../lib/recommendation-scope.ts';


const zh='找脉冲星计时阵列搜索随机引力波背景时看到赫林斯唐斯角相关的观测证据。';
const en='Show me evidence for Hellings Downs angular correlations from pulsar timing arrays looking for a stochastic gravitational wave background.';
const data='Using pulse arrival time data from five pulsar timing arrays, we search for a stochastic gravitational-wave background.';
const pattern='We find evidence for Hellings–Downs spatial correlations in these data.';
const notCertain='The significance remains below the threshold for a confident detection.';
const definite='找脉冲星计时阵列确定探测到随机引力波背景的观测研究。';
const detected='We report a confident detection of the stochastic gravitational-wave background from the pulsar timing array data.';
const simulation='We recover Hellings--Downs correlations in simulated data sets at levels compatible with the measured timing signal.';
const testFit='We test these assumptions with the pulsar timing array data using posterior predictive checks.';
function check(q,source,quotes,title=""){
  const units=(Array.isArray(source)?source:[source]).map((text,i)=>typeof text==="string"?{id:String(i),text}:text);
  const parts=quotes.map(quote=>{
    const u=units.find(u=>u.text.includes(quote));
    assert.ok(u,"fixture is a real quotation");
    return {quote,evidenceId:u.id};
  });
  const rows=evidenceCriteria(q,true).map((_,i)=>({criterion:i+1,verdict:"supported",...parts[0],additionalEvidence:parts.slice(1)}));
  assert.ok(rows.length);
  return checkScopeEvidence(q,rows,units,title,true);
}


test("a fitted angular pattern or a demonstration with mocks does not establish a pulsar observation",()=>{
  for(const what of [
    simulation,
    'We assume a Hellings-Downs correlation pattern and fit a noise model.',
    'Other studies found evidence for Hellings-Downs spatial correlations.',
    'Simulations show that we can recover the Hellings-Downs angular correlation.',
    'We find evidence for pulsar timing red noise after assuming the Hellings-Downs correlations.',
    'We will test whether the observations match the Hellings and Downs curve.',
    'The data support a common spectrum without clear evidence for Hellings-Downs correlations.',
    '假设残差遵循赫林斯唐斯角相关，分析脉冲星计时数据。',
    '我们在模拟数据中发现了赫林斯唐斯角相关。'
  ])for(const ask of [zh,en]){
    const result=check(ask,[testFit,what],[what,testFit],"A detection of Hellings-Downs correlations");
    assert.equal(result.passed,false,ask+what);
  }
});
test("require the observation and the angular finding in the cited text in either order",()=>{
  for(const result of [pattern,
    'The correlations follow the Hellings-Downs pattern expected for a stochastic gravitational-wave background.',
    'The inter-pulsar timing residual correlation measured as a function of angle matches the Hellings and Downs (HD) prediction.',
    '我们发现脉冲星之间的相关性符合赫林斯唐斯角相关曲线。'
  ])for(const ask of [zh,en]){
    const doc=[data,result];
    for(const q of [doc,[...doc].reverse()])assert.equal(check(ask,doc,q).passed,true,result+ask);
    for(const single of doc)assert.equal(check(ask,doc,[single]).passed,false,ask+single);
    assert.equal(check(ask,doc,[data],"Evidence for Hellings-Downs in pulsar data").passed,false);
  }
  const both='在脉冲星计时阵列的观测数据中，我们发现了赫林斯唐斯角相关。';
  assert.equal(check(zh,both,[both]).passed,true);
});
test("a citation cannot be cropped to remove simulated provenance or transfer a result from other samples",()=>{
  const crop='We recover Hellings--Downs correlations';
  const absent='We do not find evidence for Hellings-Downs correlations in our data.';
  for(const [text,q] of [[simulation,crop],[absent,'find evidence for Hellings-Downs correlations'],
    ['Earlier work reported a detection. In simulated data, '+pattern,pattern],
    ['Earlier observations showed that pulsars follow the Hellings-Downs curve.','pulsars follow the Hellings-Downs curve.']]){
    assert.equal(check(en,[data,text],[q,data]).passed,false,text);
  }
  const other=[data,'For comparison we generate simulated data.',pattern];
  assert.equal(check(en,other,[data,pattern]).passed,false);
  const detached=[{id:'A',text:data,sourceUrl:'https://example.org/a'},{id:'B',text:pattern,sourceUrl:'https://example.org/b'}];
  assert.equal(check(en,detached,[data,pattern]).passed,false);
});
test("evidence for a correlation does not imply a confident detection of a background",()=>{
  const askEn='Which pulsar timing arrays report a confident detection of a stochastic gravitational wave background?';
  const doc=[data,notCertain,pattern];
  assert.equal(check(en,doc,[pattern,data]).passed,true);
  for(const ask of [definite,askEn]){
    assert.equal(check(ask,doc,[pattern,data]).passed,false,ask);
    assert.equal(check(ask,[data,pattern],[pattern,data]).passed,false,ask);
    assert.equal(check(ask,detected,[detected]).passed,true,ask);
    assert.equal(check(ask,[notCertain,detected],[detected]).passed,false,ask);
  }
});
test("keep non-detections and simulation questions distinct from observational evidence",()=>{
  const absent='We did not detect Hellings–Downs correlations in the pulsar timing array data.';
  assert.equal(check(zh,absent,[absent]).passed,false);
  const ask='找脉冲星计时阵列未检出赫林斯唐斯角相关的观测研究。';
  assert.equal(check(ask,absent,[absent]).passed,true);
  assert.equal(check(ask,[data,pattern],[data,pattern]).passed,false);
  const mock='找在脉冲星计时模拟数据中恢复赫林斯唐斯角相关的论文。';
  assert.equal(check(mock,[testFit,simulation],[simulation,testFit]).passed,true);
  const general='找研究脉冲星计时的论文。';
  assert.equal(check(general,[testFit,simulation],[simulation,testFit]).passed,true);
  for(const q of [zh,en,definite])assert.equal(resultFactRules([q,q]).length,1);
  for(const q of [general,mock,ask])assert.equal(resultFactRules([q]).length,0);
});

test("a shorter wording, HD notation or excluded models still require a measured result",()=>{
  for(const ask of [
    "Find evidence for Hellings-Downs correlations in PTA observations, not simulations.",
    "Find evidence for Hellings-Downs correlations. No simulated data.",
    "Find evidence of HD correlations in pulsar timing arrays.",
    "找脉冲星计时阵列实测 HD 角相关的文章。",
    "找观测到赫林斯-唐斯角相关的论文。",
    "找观测到赫林斯唐斯角相关的论文，不要模拟或预测。",
    "找脉冲星计时阵列的论文。必须提供赫林斯唐斯角相关的观测证据。",
  ]){
    const assume='We assume Hellings--Downs correlations when testing pulsar timing array data.';
    assert.equal(check(ask,[testFit,assume],[assume,testFit]).passed,false,ask);
    assert.equal(check(ask,[data,pattern],[pattern,data]).passed,true,ask);
  }
  const result='We find HD correlations between the observed pulsars.';
  assert.equal(check(en,[data,result],[data,result]).passed,true);
  assert.equal(check("Find evidence of HD activity in the disk.",[data],[data]).passed,true);
});
test("a stated discovery threshold is not an achieved detection significance",()=>{
  const five='找脉冲星计时阵列在5σ水平探测到随机引力波背景的证据。';
  const enFive='Find pulsar timing detections of a gravitational-wave background at 5 sigma.';
  const found='We detect a gravitational-wave background with a significance of 5.2 sigma.';
  for(const q of [five,enFive]){
    for(const insufficient of [
      pattern,detected,'We detect a gravitational-wave background with a significance of 3 sigma.',
      'We test a 5 sigma threshold for detection of the gravitational-wave background.',
      'We measure a 5 sigma line and search for a gravitational-wave background.',
      'We report a gravitational-wave background detection below 5 sigma.',
      'We report a possible gravitational-wave background detection at 5 sigma.',
      'We report a detection of the gravitational-wave background with significance less than 5 sigma.'
    ])assert.equal(check(q,[data,insufficient],[data,insufficient]).passed,false,insufficient);
    assert.equal(check(q,[data,found],[found,data]).passed,true,q);
  }
});

test("the result itself has to concern the requested correlation or background",()=>{
  for(const adjacent of [
    'We measure red noise and use the expected Hellings and Downs correlation as a fixed model template.',
    'We detect a burst and compare this signal with Hellings-Downs correlations.',
    'We measure the bias of our estimator of the Hellings-Downs correlations.',
    'The data are inconsistent with Hellings-Downs correlations.',
    'We find no substantial evidence of the expected Hellings-Downs correlation.',
    'We find evidence for a common red process using a fixed Hellings-Downs angular correlation.',
    'We find the Hellings-Downs angular correlation strongly disfavored.',
    'We find evidence for other pulsar noise models rather than Hellings-Downs spatial correlations.',
    'We report a recovery of angular correlations in artificial data consistent with the Hellings-Downs curve.',
    'We confirm a stochastic background. We adopt a Hellings-Downs correlation pattern for the analysis.'
  ])assert.equal(check(en,[data,adjacent],[data,adjacent]).passed,false,adjacent);
  const q='Find pulsar timing detections of a gravitational-wave background at 5 sigma.';
  const wrong=[
    'We detect a 5 sigma signal in calibrated noise, while the gravitational-wave background has a significance of 3 sigma.',
    'We detect a 5 sigma signal in calibrated noise, while we search for a gravitational-wave background.',
    'We detect a gravitational-wave background at 3 sigma. Calibration data have a 5 sigma line.',
    'We report a detection of the gravitational-wave background with 5 sigma uncertainty in its amplitude.',
  ];
  for(const quote of wrong)assert.equal(check(q,[data,quote],[quote,data]).passed,false,quote);
  const level='We report a detection of the gravitational-wave background with a significance of 5 sigma.';
  assert.equal(check(q,[data,level],[level,data]).passed,true);
  const above='Find pulsar timing detections of a gravitational-wave background above 5 sigma.';
  assert.equal(check(above,[data,level],[level,data]).passed,false);
});

test("only the object of a positive detection can meet a claim of discovery",()=>{
  const cases=[
    'We report a confident detection of a spectral line in our search for a gravitational-wave background.',
    'We report a confident detection of clock noise alongside possible evidence for a stochastic gravitational-wave background.',
    'We report a confident detection of a spectral line and constrain the gravitational-wave background.',
    'We report a confident detection of a candidate stochastic gravitational-wave background.',
    'We report the sensitivity required for a confident detection of the gravitational-wave background.',
    'We report the prospects for a confident detection of the gravitational-wave background.',
    'We confirm that a confident detection of the gravitational-wave background is beyond reach.',
    'We report a confident detection of the gravitational-wave background is still elusive.',
    'We report an inconclusive result: a confident detection of the gravitational-wave background remains out of reach.',
    '我们报告了对脉冲星噪声的确定探测，并搜索引力波背景。',
    '我们测量了确定探测引力波背景所需的灵敏度。'
  ];
  for(const c of cases)assert.equal(check(definite,[data,c],[data,c]).passed,false,c);
  for(const c of [
    detected,'We definitively detect the gravitational wave background.',
    'We confirm a conclusive detection of the GWB.',
    '我们报告了随机引力波背景的确定探测。'
  ])assert.equal(check(definite,[data,c],[data,c]).passed,true,c);
});
test("the significance of noise, limits and residuals is not a background detection",()=>{
  const q='Find pulsar timing detections of a gravitational-wave background at 5 sigma.';
  for(const c of [
    'We detect a clock line and exclude a gravitational-wave background at 5 sigma.',
    'We detect a signal and constrain the gravitational-wave background at 5 sigma.',
    'We report a non-detection of a gravitational-wave background at 5 sigma.',
    'We search for a gravitational-wave background at 5 sigma and detect a noise line.',
    'We detect a red-noise feature but rule out a GWB at 5 sigma.',
    'We find that detecting a gravitational-wave background at 5 sigma requires more data.',
  ])assert.equal(check(q,[data,c],[data,c]).passed,false,c);
});
