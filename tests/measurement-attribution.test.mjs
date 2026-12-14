import test from 'node:test';
import assert from 'node:assert/strict';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

const measured = "We measured the thermal conductivity of the films.";
const zh = "作者实测了薄膜的热导率。";
const conditions = ["要求给出薄膜热导率的实测结果", "Find measurements of thermal conductivity in thin films"];
function criterion(query,text,quote=text,extra=[]) {
  assert.equal(requiredScopeClauses(query).length,1,query);
  const check = {criterion:1,evidenceId:'first',quote,verdict:'supported',
    additionalEvidence:extra.map((q,i)=>({evidenceId:String(i),quote:q}))};
  return checkScopeEvidence(query,[check],[{id:'first',text},...extra.map((q,i)=>({id:String(i),text:q}))]);
}

function audit(text,quote,wording,summaryZh="",summaryEn="",legacy=false) {
  const field="summary",id="first",fields=[field];
  return sanitizeEvidenceVerificationDraft({
    coverageScore:100,verdict:"verified",supportedFields:fields,supportedEvidenceIds:[id],
    claimChecks:[{field,claimExcerpt:wording,verdict:"supported",evidenceQuote:quote,
      ...(legacy?{}:{evidenceId:id})}]
  },{allowedFields:fields,requiredFields:fields,requireAllFields:true,evidenceTexts:[text],
     ...(legacy?{}:{evidenceById:new Map([[id,text]]),allowedEvidenceIds:new Set([id])}),
     factDraft:{summaryZh,summaryEn}});
}

const bad = [
  ["We derive theoretically an expression for thermal conductivity in a thin film.","thermal conductivity in a thin film"],
  ["We use this relation to understand the recent low-temperature measurement of film thermal conductivity.","measurement of film thermal conductivity"],
  ["We propose that this method can be applied to accurately measure the thermal conductivity in future experiments.","measure the thermal conductivity"],
  ["Previous studies measured the thermal conductivity of these films.","measured the thermal conductivity"],
  ["We predict the thermal conductivity of these films using a theoretical model.","the thermal conductivity"],
  ["We plan to measure the thermal conductivity of films.","measure the thermal conductivity"],
  ["We measured the electrical resistance of these films using the new probe.","electrical resistance"],
  ["我们从理论上推导了薄膜的热导率。","推导了薄膜的热导率"],
  ["我们用模型解释了前人对薄膜热导率的测量结果。","薄膜热导率的测量结果"],
  ["预计未来可以用该设备测量薄膜热导率。","该设备测量薄膜热导率"],
  ["我们测得了薄膜的厚度。","测得了薄膜的厚度"],
];

test('the evidence itself must support a requested measurement, even if another sentence reports it',()=>{
  for (const [text,q] of bad) for(const focus of conditions)
    assert.equal(criterion(focus,text+" "+measured,q).passed,false,text+" / "+focus);
});

test('the reviewer cannot turn a theory, prior result, plan or different observable into an experiment',()=>{
  for(const [text,q] of bad)for(const legacy of [false,true])for(const claim of [measured,zh]){
    const r=audit(text,q,claim,"","",legacy);
    assert.equal(r.clean,false,text+" / "+claim);
    assert.equal(r.claimChecks[0].grounded,false);
    assert.equal(r.verdict,"revise");
  }
});

test('a generic verifier excerpt does not exempt either translation or unnumbered explanations',()=>{
  for(const [text,q] of bad)for(const legacy of [false,true]){
    for(const [cn,en] of [[zh,""],["",measured]]) {
      const r=audit(text,q,"A material property is discussed.",cn,en,legacy);
      assert.equal(r.clean,false,text+" / "+cn+en);
      assert.equal(r.claimChecks[0].grounded,true);
      assert.match(r.gateFailures.join(" "),/measur|observ/i);
    }
  }
});

test('an actual result can accompany independent predictions, comparison and calibration',()=>{
  for (const source of [
    "Using archived observations, we independently measured the thermal conductivity of the film.",
    "Previous studies measured the resistance, but here we measure the heat conductivity of the sample.",
    "We measured both the thickness and the thermal conductivity of the film.",
    "We measure thermal conductivity at a temperature of 50 K and compare it with earlier measurements.",
    "We predict and measure the thermal conductivity of the film.",
    "The thermal conductivity was measured and the prediction is in agreement with it.",
    "我们实测了薄膜导热系数，结果与已有理论预测一致。",
    "前人测得的是电阻，而我们测量了薄膜的热导率。",
  ]){
    for(const c of conditions)assert.equal(criterion(c,source).passed,true,source);
    for(const legacy of [false,true])assert.equal(audit(source,source,measured,zh,measured,legacy).clean,true,source);
  }
  for(const q of conditions) {
    assert.equal(criterion(q,bad[0][0],bad[0][1],[measured]).passed,true);
    assert.equal(criterion(q,bad[0][0],bad[0][1],[bad[1][0],bad[2][0]]).passed,false);
  }
});

test('theory, plans, historical attribution and secondary analysis remain valid on their own terms',()=>{
  for(const [claim,source] of [
    ["The theory predicts the thermal conductivity.",bad[0][0]],
    ["We plan to measure thermal conductivity in a future experiment.",bad[5][0]],
    ["Previous work measured the thermal conductivity.",bad[3][0]],
    ["We explain a recent measurement of thermal conductivity.",bad[1][0]],
    ["The authors did not measure the thermal conductivity.",bad[0][0]],
    ["该理论解释了先前的热导率实测结果。",bad[8][0]],
    ["本文没有实测热导率。",bad[7][0]],
    ["We reanalyze measurements of thermal conductivity obtained in previous studies.",bad[3][0]]
  ])assert.equal(audit(source,source,claim,"",claim).clean,true,claim);
  for(const q of [
    "Find a theoretical prediction or measurement of thermal conductivity",
    "Find studies explaining earlier measurements of thermal conductivity",
    "如何测量薄膜的热导率",
    "需要查找关于早期实测数据的二次分析"
  ])assert.equal(criterion(q,bad[1][0]).passed,true,q);
});

test('earlier observations and planned measurements do not become a current reading when quoted in isolation',()=>{
  for(const [source,fragment] of [
    ["Earlier experiments reported a measurement of thermal conductivity.","a measurement of thermal conductivity"],
    ["Previous observations showed changes in thermal conductivity.","changes in thermal conductivity"],
    ["We make forecasts for the measurement of thermal conductivity.","measurement of thermal conductivity"],
    ["Our goal is to obtain a measurement of thermal conductivity.","a measurement of thermal conductivity"],
    ["We will measure thermal conductivity using an array.","measure thermal conductivity"],
    ["The thermal conductivity was measured in an earlier study.","thermal conductivity was measured"],
    ["我们将在下一轮实验实测薄膜的热导率。","实测薄膜的热导率"],
    ["热导率是此前研究测得的。","此前研究测得的"],
  ]) {
    for(const claim of [zh,measured]){
      assert.equal(audit(source,fragment,claim).clean,false,source);
      assert.equal(audit(source,fragment,"A discussion.",claim).clean,false,source);
    }
  }
  for(const [claim,source] of [
    ["This is a review of measurements of thermal conductivity.","Previous work measured thermal conductivity."],
    ["The conductivity was measured in earlier experiments.","Earlier experiments measured thermal conductivity."],
    ["The measurements of thermal conductivity will be reported in future work.","The authors plan to report thermal conductivity measurements in future work."],
    ["More work is needed to measure thermal conductivity.","We predict thermal conductivity."],
    ["本文解释了此前研究测得的热导率。","此前研究测得了热导率。"],
    ["We use previous measurements of thermal conductivity to determine the density.","Previous work measured the conductivity."],
  ])assert.equal(audit(source,source,claim).clean,true,claim);
});

test('do not confuse measured objects with apparatus, background conditions or an earlier comparison',()=>{
  for(const [source,correct,wrong] of [
    ['We measure current at a voltage of 5 V.','本文测得了电流。','作者实测了电压。'],
    ['We measured the pressure at a temperature of 80 K.','The authors measured pressure.','We measured temperature.'],
    ['We measure thermal conductivity using a dual probe.','我们实测了导热系数。','本文测得了黏度。'],
    ['We measure viscosity in a fluid at room temperature.','The authors measured shear viscosity.','We measured thermal conductivity.'],
    ['We present a measurement of the temperature of an ion cloud.','本研究测得了温度。','本研究测得了压力。'],
    ['We measured temperature, pressure and density.','We measured the density.','The authors measured energy.'],
    ['We measured the radius and compared it to previous mass estimates.','We measured the radius.','We measured mass.'],
    ['Earlier work measured the pressure, but we measured the temperature.','We measured the temperature.','We measured pressure.'],
    ['此前研究实测了温度，而我们测得了频率。','We measured frequency.','We measured the temperature.'],
    ['我们测得了电压，并用额定电流校准设备。','We measured voltage.','We measured current.'],
    ['The authors measured the mass of the sample.','研究测得了样品质量。','本文实测了样品的压强。'],
  ]){
    assert.equal(audit(source,source,correct).clean,true,source+' / '+correct);
    assert.equal(audit(source,source,wrong).clean,false,source+' / '+wrong);
  }
  for(const [source,claim] of [
    ['We measured both the thermal conductivity and the pressure.','We measured pressure.'],
    ['We measured the pressure and we measured temperature.','We measured temperature.'],
    ['We report measurements of the electron temperature from archival data.','The team measured temperature.'],
    ['We analyze earlier observations and independently measure the temperature.','We measured temperature.'],
    ['We infer temperature from the measured energy.','We infer temperature from the measured energy.'],
    ['We measured electrical current.','Find measurements of voltage or current.'],
    ['We measured the force applied to the sample.','We measured the applied load.'],
    ['We measured the charge using a balance.','We measured the charge.'],
  ])assert.equal(audit(source,source,claim).clean,true,source+' / '+claim);
});

test('a comparison with theory does not cancel a measured outcome, including a null difference',()=>{
  for(const source of [
    "The measured thermal conductivity is in agreement with the theoretical model.",
    "The thermal conductivity was determined experimentally and agrees with the theoretical prediction.",
    "No difference in thermal conductivity was measured.",
    "No changes were observed in the measured thermal conductivity.",
    "The theoretical prediction was confirmed by directly measuring the thermal conductivity.",
    "Our measurements of thermal conductivity agree with the earlier experiment.",
    "在验证理论模型后直接测量了热导率。",
    "实验测得的热导率与理论模型一致。",
    "我们实测了热导率并将结果与未来测量方案的预期精度比较。",
    "We measured the thermal conductivity and used simulations for a check.",
  ]) {
    assert.equal(audit(source,source,measured).clean,true,source);
    assert.equal(criterion(conditions[0],source).passed,true,source);
  }
  for(const source of [
    "No measurements of thermal conductivity were made.",
    "The thermal conductivity was not measured.",
    "We did not measure the thermal conductivity.",
    "Pressure was the only measured quantity, thermal conductivity was predicted.",
    "本研究未能实测热导率。",
    "我们测得的是电阻，热导率由模型估算。",
  ])assert.equal(audit(source,source,measured).clean,false,source);
});

test('the same clipped words in two sentences cannot hide conflicting authorship',()=>{
  const excerpt="the thermal conductivity";
  const other="Previous work measured the thermal conductivity.";
  const current="We measured the thermal conductivity with a probe.";
  const both=other+" "+current;
  for(const legacy of [false,true]){
    assert.equal(audit(both,excerpt,measured,"","",legacy).clean,false);
    assert.equal(audit(both,excerpt,"A film is discussed.",zh,"",legacy).clean,false);
    assert.equal(audit(both,"We measured the thermal conductivity",measured,zh,"",legacy).clean,true);
    assert.equal(audit(both,other,"Earlier work measured the thermal conductivity.","","",legacy).clean,true);
    assert.equal(audit(current+" We checked the thermal conductivity again.",excerpt,measured,"","",legacy).clean,true);
  }
});

test('do not transfer a quantity from apparatus settings, an estimate or a separate citation',()=>{
  const text="We measured the temperature at a specified pressure. We derived the pressure theoretically.";
  for (const q of ["We derived the pressure theoretically","We measured the temperature at a specified pressure"]){
    assert.equal(audit(text,q,"We measured pressure.").clean,false);
  }
  assert.equal(criterion("要求提供压强实测结果",text,"We derived the pressure theoretically",
    ["We measured the temperature at a specified pressure."]).passed,false);
  assert.equal(criterion("要求提供压强实测结果",text,"We derived the pressure theoretically",
    ["The pressure was measured in a separate experiment."]).passed,true);
  assert.equal(audit("We measured current or voltage depending on the equipment.","measured current or voltage","We measured voltage or current.").clean,true);
});

test('retain predictions next to observations and distinguish simulated readings from calibration',()=>{
  const simulated="We applied our method to simulated samples and measured their pressure.";
  for(const s of [
    simulated,
    "We measured pressure in mock data.",
    "Using simulated data we measure the pressure.",
    "我们从模拟数据中测得压强。",
  ]){
    for(const claim of ["We measured pressure.","要求测得压强"]) {
      assert.equal(audit(s,s,claim).clean,false,s);
      assert.equal(audit(s,s,"Results are discussed.","",claim).clean,false,s);
      assert.equal(criterion(claim,s).passed,false,s);
    }
  }
  for(const [s,claim] of [
    ["We calculated pressure theoretically, then measured it directly.","The pressure was measured."],
    ["After calibration using synthetic samples we measured the pressure.","We measured pressure."],
    ["We measured pressure in real and simulated data.","The authors measured the pressure."],
    ["We simulated temperature, then measured pressure in the field.","We measured pressure."],
    ["After validating the method with simulations we measured pressure in the lab.","The pressure was measured."],
    [simulated,"We measured pressure in simulations."],
    [simulated,"这篇文章测得了模拟数据中的压强。"],
    [simulated,"The simulations can help measure pressure."],
  ])assert.equal(audit(s,s,claim).clean,true,s);
});
