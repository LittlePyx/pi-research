import test from 'node:test';
import assert from 'node:assert/strict';
import {abstractEvidenceUnits,sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';
import {checkScopeEvidence,evidenceCriteria} from '../lib/recommendation-scope.ts';

const instrument='An optomechanical experiment measuring force or displacement sensitivity below the standard quantum limit.';
const violation='An experimental Bell inequality violation addressing both locality and detection loopholes in one trial.';
const signal='We measured optomechanical displacement sensitivity 1.5 dB below the standard quantum limit.';
const measured='We observed a Bell inequality violation in this experiment.';
const holes='We closed both the detection and locality loopholes.';
const zh='本实验观测到贝尔不等式违背，同时关闭探测和定域性漏洞。';

function scope(request,source,quotes=[source],excerpts) {
  const units=excerpts || abstractEvidenceUnits(source,{prefix:'m',complete:true});
  const refs=quotes.map(quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote))?.id}));
  const checks=evidenceCriteria(request,true).map((_,i)=>({
    criterion:i+1,verdict:'supported',...refs[0],additionalEvidence:refs.slice(1)
  }));
  assert.ok(checks.length);
  return checkScopeEvidence(request,checks,units,'Experimental measurement',true).passed;
}

function verify(summary,quotes,texts=[quotes.join(' ')],claim=summary,secondLanguage='') {
  const ids=new Map(texts.map((text,i)=>['e'+i,text]));
  const entries=quotes.map(quote=>({
    field:'summary',claimExcerpt:claim,verdict:'supported',evidenceQuote:quote,
    evidenceId:[...ids].find(([,text])=>text.includes(quote))?.[0],
  }));
  return sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:100,
    supportedFields:['summary'],claimChecks:entries},{
    allowedFields:['summary'],requiredFields:['summary'],requireAllFields:true,
    evidenceById:ids,evidenceTexts:texts,allowedEvidenceIds:new Set(ids.keys()),
    factDraft:{summaryEn:summary,summaryZh:secondLanguage}
  });
}

test('sub-SQL measurements need an observed improvement for the requested sensor and observable',()=>{
  for(const query of [instrument,'找光机械实验中力或位移灵敏度低于标准量子极限的实测结果。']){
    assert.ok(scope(query,signal));
    assert.ok(scope(query,'We experimentally demonstrate optomechanical force sensitivity 2 dB below the SQL.'));
    assert.ok(scope(query,signal.replace('limit.','limit, in agreement with theory.')));
    assert.ok(scope(query,'我们在光机械系统中实测位移灵敏度低于标准量子极限。'));
    for(const row of [
      'We measured optomechanical force sensitivity and found laser noise below the SQL.',
      'We demonstrate optomechanical displacement sensitivity below shot noise but above the SQL.',
      'We measured squeezing, a prerequisite for optomechanical displacement sensitivity below the SQL.',
      'In this model we numerically demonstrate optomechanical displacement sensitivity below the SQL.',
      'We measured optical squeezing in an optomechanical resonator.',
      signal.replace('measured','propose measuring'),signal.replace('measured','did not measure'),
      signal.replace('displacement','rotation'),signal.replace('We','Previous authors'),
    ])assert.equal(scope(query,row),false,row);
    assert.equal(scope(query,signal.replace('We measured','We did not measure'),[signal.slice(3)]),false);
    assert.equal(scope(query,'The following example is a simulation. '+signal,[signal]),false);
  }
  assert.equal(scope(instrument.replace('force or displacement','force'),signal),false);
});

test('the displayed number, observable and detuning stay tied to their own quoted result',()=>{
  const good='论文报告了低于标准量子极限 1.5 分贝的位移灵敏度。';
  assert.ok(verify(signal,[signal],undefined,signal,good).clean);
  for(const text of [good.replace('1.5','15'),good.replace('位移','力'),good.replace('位移','力和位移')])
    assert.equal(verify(signal,[signal],undefined,signal,text).clean,false,text);
  const context=signal.replace('We measured','With 15 dB of squeezing, we measured');
  assert.equal(verify(signal.replace('1.5','15'),[context],undefined,signal).clean,false);
  assert.equal(verify(signal.replace('optomechanical','off-resonance optomechanical'),[signal],undefined,signal).clean,false);
});

test('the same experiment must report the violation and address both named loopholes',()=>{
  for(const query of [violation,'有没有在同一次实验里同时解决定域性和探测漏洞的贝尔不等式违背结果？']){
    const text=measured+' '+holes;
    assert.ok(scope(query,text,[measured,holes]));
    assert.ok(scope(query,text,[holes,measured]));
    for(const row of [
      'Our experiment closes the timing loophole and discusses the detection and locality loopholes.',
      'We closed the detection loophole but retained the locality loophole.',
      'We intend to close both the detection and locality loopholes.',
      'The apparatus addresses the detection and locality loopholes.',
      'In another experiment we closed both the detection and locality loopholes.',
    ])assert.equal(scope(query,measured+' '+row,[measured,row]),false,row);
    for(const line of [measured,holes])assert.equal(scope(query,text,[line]),false);
    assert.equal(scope(query,measured+' We then performed another test. '+holes,[measured,holes]),false);
    assert.equal(scope(query,text+' We later withdrew this result.',[measured,holes]),false);
    assert.equal(scope(query,text,[measured,holes],[{id:'a',text:measured},{id:'b',text:holes}]),false);
    const value='In 300 trials we measured CHSH S = 2.49 ± 0.12.';
    assert.ok(scope(query,value+' '+holes,[value,holes]));
    const uncertain=value.replace('2.49','2.02');
    assert.equal(scope(query,uncertain+' '+holes,[uncertain,holes]),false);
  }
});

test('the word violation cannot override the reported CHSH value and error',()=>{
  const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
  const line=value=>'In our experiment we observed a CHSH Bell inequality violation with '+value+'.';
  const check=(row,pass)=>{
    const full=row+' '+holes;
    for(const q of [violation,'有没有同时处理定域性和探测漏洞的贝尔不等式违背实验？'])
      assert.equal(scope(q,full,[row,holes]),pass,row+' scope');
    assert.equal(verify(claim,[row,holes],[full]).clean,pass,row+' claim');
  };
  for(const clear of ['S = 2.49 ± 0.12','S = 2.49 +/- 0.12'])check(line(clear),true);
  for(const weak of ['S = 2.02 ± 0.20','S = 1.97 ± 0.02','S = 2.10 +/- 0.10',
    'S = 2.02 \\pm 0.12','S = 2.02 ± 2.0e-1','S = 2.45 ± 0.12 and S = 1.93 ± 0.04',
    'S = 2.02 ± .12','S = 1.82','S = 2.00','S = 2.45 ± 1e+1'])check(line(weak),false);
});

test('two SQL measurements in one sentence keep the right improvement for each observable',()=>{
  const paired='We measured optomechanical force sensitivity 1.5 dB below the SQL and displacement sensitivity 2.5 dB below the SQL.';
  const reverse='We measured optomechanical displacement sensitivity 2.5 dB below the SQL and force sensitivity 1.5 dB below the SQL.';
  const joint='We measured optomechanical force and displacement sensitivity 1.5 dB below the SQL.';
  const statement=(item,value)=>'We measured optomechanical '+item+' sensitivity '+value+' dB below the SQL.';
  for(const row of [paired,reverse]){
    for(const [item,wrong] of [['displacement','1.5'],['force','2.5'],['force and displacement','1.5']]){
      const target=statement(item,wrong);
      assert.equal(verify(target,[row]).clean,false,target+' from '+row);
    }
    for(const [item,right] of [['displacement','2.5'],['force','1.5']]){
      const target=statement(item,right);
      assert.equal(verify(target,[row]).clean,true,target+' from '+row);
    }
  }
  for(const item of ['force','displacement','force and displacement'])
    assert.equal(verify(statement(item,'1.5'),[joint]).clean,true,item);
});

test('a measurement belongs to the named observable even in a compressed or bilingual comparison',()=>{
  const claim='We measured optomechanical force sensitivity 1.5 dB below the SQL.';
  const both='我们在光机械实验中测得力和位移灵敏度低于标准量子极限 1.5 分贝。';
  const positive='We measured optomechanical force and displacement sensitivity 1.5 dB below the SQL.';
  assert.ok(scope('实测光机械实验中力和位移灵敏度低于标准量子极限',both),both);
  assert.equal(verify(claim,[positive],undefined,claim,both).clean,true);
  const two='We measured optomechanical displacement sensitivity 1.5 dB below the SQL and force sensitivity 2.5 dB below the SQL.';
  for(const ambiguous of [
    'We measured optomechanical displacement sensitivity 1.5 dB below the SQL and also measured force sensitivity.',
    'We measured force noise and optomechanical displacement sensitivity 1.5 dB below the SQL.',
    'In a force experiment we measured optomechanical displacement sensitivity 1.5 dB below the SQL.',
    'We measured optomechanical force sensitivity 0.5 dB and displacement sensitivity 1.5 dB below the SQL.',
    'We measured optomechanical displacement sensitivity 1.5 dB below the SQL for a force transducer.',
    'We measured optomechanical force sensitivity at resonance and displacement sensitivity 1.5 dB below the SQL.',
    two
  ])assert.equal(verify(claim,[ambiguous]).clean,false,ambiguous);
  assert.equal(verify(claim,[two],undefined,claim,both).clean,false);
});
test('a Bell measurement is distinct from the comparison limit and the purpose of an experiment',()=>{
 const verified='We observed a CHSH violation in our experiment, S = 2.49 ± 0.12, above the local bound S = 2.';
 assert.equal(scope(violation,verified+' '+holes,[verified,holes]),true,verified);
 for(const tentative of [
   'In this experiment we looked for a violation of the Bell inequality.',
   'Our experiment tested for a Bell inequality violation.',
   'In our Bell experiment we explored whether a violation was possible.',
   'We measured the visibility needed for a Bell inequality violation.',
   'We report an apparatus capable of a Bell violation.',
   'Our Bell experiment provided insufficient evidence of a violation.'
 ])assert.equal(scope(violation,tentative+' '+holes,[tentative,holes]),false,tentative);
});

test('an experiment, apparatus or threshold for observing a violation is not the observation',()=>{
 const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
 const check=(result,pass)=>{
  const source=result+' '+holes;
  assert.equal(scope(violation,source,[result,holes]),pass,result);
  assert.equal(verify(claim,[result,holes],[source]).clean,pass,result);
 };
 for(const s of [measured,'Our experiment demonstrated a violation of the Bell inequality.',
    'We report a statistically significant violation of the Bell inequality.',
    'A Bell inequality is violated in our experiment.','我们实验观测到贝尔不等式违背。'])check(s,true);
 for(const s of [
   'We report a new apparatus to test a Bell inequality violation.',
   'Our experiment measures the requirements for a Bell inequality violation.',
   'We observed the threshold for a CHSH violation.',
   'In our experiment we report an approach to observing Bell violations.',
   'We observed light from the setup used in a Bell inequality violation.',
   'Our experiment brings the observation of a Bell violation within reach.',
   'We report a statistically insignificant Bell inequality violation.',
   'Our experiment is consistent with zero violation of a Bell inequality.',
   'We report the local bound S = 2 for a CHSH violation.',
   'We observed a CHSH violation at S=2.04 (±0.20).',
   '我们报告一种用于检验贝尔不等式违背的装置。'
 ])check(s,false);
});

test('a quotation cannot hide an incompatible CHSH value reported for this experiment',()=>{
 const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
 const line='We observed a CHSH Bell violation in our experiment.';
 for(const [reading,pass] of [
  ['We measured CHSH S = 2.04 ± 0.20.',false],
  ['We measured CHSH S = 2.43 ± 0.17.',true],
  ['In an earlier study we measured CHSH S = 2.04 ± 0.20.',true]
 ]){
   const context=holes+' '+line+' '+reading;
   assert.equal(scope(violation,context,[line,holes]),pass,reading);
   assert.equal(verify(claim,[line,holes],[context]).clean,pass,reading);
 }
});

test('a measured sensitivity reached with an instrument is distinct from the instrument design goal',()=>{
 const value='optomechanical force and displacement sensitivity reaching 1.8 dB below the SQL.';
 const claim='We measured '+value;
 const result='We used optical readout to demonstrate '+value;
 const shifted='Here we exploit quantum correlations in an optomechanical system to demonstrate off-resonant force and displacement sensitivity reaching 1.8 dB below the SQL.';
 for (const row of [result,shifted]){
   assert.ok(scope(instrument,row),row);
   assert.ok(verify(claim,[row]).clean,row);
   assert.equal(verify(claim.replace('1.8','2.8'),[row]).clean,false,row);
 }
 for(const row of [
  'We built an apparatus to demonstrate '+value,
  'We use the proposed design to demonstrate '+value,
  'We plan to use optical readout to demonstrate '+value,
  'We used a simulation to demonstrate '+value,
  'Our goal was to demonstrate '+value,
  'We used a model to demonstrate '+value,
  'We used numerical calculations to demonstrate '+value,
  'We used an optical resonator in a thought experiment to demonstrate '+value,
  'We used an estimate of the optical readout to demonstrate '+value,
  'We used optical readout to demonstrate a method for measuring '+value,
  'We used optical readout to demonstrate '+value.replace('reaching','targeting'),
  'We used optical readout to demonstrate '+value.replace('reaching','with a goal of'),
  'We used optical readout to demonstrate '+value.replace('reaching','approaching'),
  result.replace('1.8','1.5 ± 1.8'),
  result.replace('1.8','0'),
  result.replace('1.8','-1.8'),
  result.replace('1.8','1.8 or 2.0'),
 ]){
   assert.equal(scope(instrument,row),false,row);
   assert.equal(verify(claim,[row]).clean,false,row);
 }
});

test('an adjacent trial statistic and two controls survive an extra significance sentence in one unit',()=>{
 const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
 const result='We performed 180 CHSH trials and measured S = 2.53 ± 0.12.';
 const significance='The probability of a violation this large in a local model is small.';
 const joined=(r)=>[holes,r,significance].join(' ');
 const packet=joined(result);
 assert.ok(verify(claim,[packet]).clean);
 assert.ok(scope(violation,packet,[packet]));
 for(const row of [
   result.replace('2.53','2.01'),
   result.replace('measured','targeted'),
   result.replace('measured','require'),
   result.replace('measured','ran a calculation to obtain'),
   result.replace('measured','hoped to find'),
   result.replace('measured','set a benchmark to measure'),
   result.replace('We performed','Others performed'),
   'We calibrated the instrument. '+result,
   'We measured a threshold for a CHSH violation, S = 2.53 ± 0.12.',
   'We performed 180 CHSH trials. Our typical target is S = 2.53 ± 0.12.',
 ]){
   const text=joined(row);
   assert.equal(verify(claim,[text]).clean,false,row);
   assert.equal(scope(violation,text,[text]),false,row);
 }
});

test('an error term, gain, or second value cannot stand in for the sensor result',()=>{
 const statement=(value)=>'We measured optomechanical force sensitivity '+value+' dB below the SQL.';
 for(const [n,body] of [
  ['0.2','force sensitivity 1.5 ± 0.2 dB below the SQL.'],
  ['0.5','force sensitivity 0.2 ± 0.5 dB below the SQL.'],
  ['1.5','a gain for monitoring force sensitivity 1.5 dB below the SQL.'],
  ['2.5','force and displacement sensitivities 1.5 and 2.5 dB below the SQL, respectively.']
 ]){
  const row='We measured optomechanical '+body;
  assert.equal(verify(statement(n),[row]).clean,false,row);
  assert.equal(scope(statement(n),row),false,row);
 }
 assert.ok(verify(statement('1.5'),[statement('1.5')]).clean);
});

test('a packed unit must not join disconnected statements just because they have one id',()=>{
  const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
  const insert='We calibrated the devices for the next run.';
  const join=(...rows)=>rows.join(' ');
  const auditId=text=>sanitizeEvidenceVerificationDraft({
    verdict:'verified',coverageScore:100,supportedFields:['summary'],
    claimChecks:[{field:'summary',claimExcerpt:claim,verdict:'supported',evidenceId:'u1'}]
  },{requiredFields:['summary'],allowedFields:['summary'],requireAllFields:true,
    factDraft:{summaryEn:claim},evidenceById:new Map([['u1',text]]),evidenceTexts:[text],
    allowedEvidenceIds:new Set(['u1'])}).clean;
  for(const text of [join(measured,holes),join(holes,measured),claim]){
    assert.ok(auditId(text),text);
    assert.ok(verify(claim,[text]).clean,text);
  }
  for(const text of [join(holes,insert,measured),join(measured,insert,holes),
      join('We performed a Bell experiment.', 'A violation would be interesting.', holes),
      join('We observed an effect in a Bell experiment.', 'A different measurement violates the inequality.', holes)]){
    assert.equal(auditId(text),false,text);
    assert.equal(verify(claim,[text]).clean,false,text);
    assert.equal(scope(violation,text,[text]),false,text);
  }
  const one=join(measured,insert);
  assert.equal(verify(claim,[one,holes]).clean,false);
  assert.equal(scope(violation,join(one,holes),[one,holes]),false);
  assert.equal(verify(claim,[holes,insert+' '+measured]).clean,false);
});

test('sensitivity and its quantum reference must be measured for the named observable in one result',()=>{
  const target='We measured optomechanical force sensitivity 1.5 dB below the SQL.';
  const methods='We measured force with an optomechanical device.';
  const ambiguous=methods+' We measured displacement sensitivity 1.5 dB below the SQL.';
  assert.equal(verify(target,[ambiguous]).clean,false);
  assert.equal(scope(target,ambiguous,[ambiguous]),false);
  assert.ok(verify(target,[methods+' '+target]).clean);
});

test('joint claims can cite two adjacent statements from a single source but not a different report or an unlinked fragment',()=>{
  const claim='We observed a Bell inequality violation with both detection and locality loopholes closed.';
  const supported=verify(claim,[measured,holes],undefined,claim,zh);
  assert.equal(supported.clean,true,supported.gateFailures.join(' '));
  assert.ok(supported.claimChecks.every(row=>row.grounded));
  assert.equal(verify(claim,[measured,holes],[measured,holes]).clean,false);
  assert.equal(verify(claim,[measured,holes,'An extra observation was recorded.']).clean,false);
  assert.equal(verify(measured,[measured],undefined,measured,zh).clean,false);
  assert.equal(verify('We demonstrated a loophole-free Bell violation.',[measured],undefined,measured).clean,false);
  assert.equal(verify('We verified the test.',[measured],undefined,measured,'我们实现无漏洞贝尔不等式违背。').clean,false);
});
