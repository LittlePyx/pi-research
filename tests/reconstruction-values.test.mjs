import {test} from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence,requiredReconstructionYears,requiredScopeClauses,reconstructionSpan} from "../lib/recommendation-scope.ts";
import {supportedBilingualMeasurements,supportedMeasurements} from "../lib/discovery/claim-measurements.ts";
import {coversRequestedDates} from "../lib/discovery/reconstruction-values.ts";
import {readingGap} from "../lib/reading-gap.ts";

// All verdicts are deliberately positive. The cited outcome still has to
// satisfy the request, independently of the reviewer's judgement.
const title="Regional summer temperature reconstruction using latewood density";
function review(scope,text,quote=text){
  const checks=requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:"supported",evidenceId:"body:1",quote}));
  return checkScopeEvidence(scope,checks,[{id:"body:1",text,sourceUrl:"https://example.org/article#results"}],title);
}
const reported="We report a millennium-length MJJAS temperature reconstruction.";
const fit="The reconstruction model fitted to 1901–2017 CE explains much of the regional variance.";
const general="Find a summer temperature reconstruction spanning 1000 years";
const exact="Find a June–August temperature reconstruction spanning 1000 years";

test("the duration belongs to the reconstruction, not the input chronology or the fitting period",()=>{
  const passage=reported+" "+fit;
  assert.equal(reconstructionSpan(fit),0);
  assert.equal(reconstructionSpan(passage,true),1000);
  assert.ok(review(general,passage,reported).passed);
  assert.equal(review(general,passage,fit).passed,false);
  assert.equal(review(general.replace("1000","1200"),passage,reported).passed,false);
  assert.equal(requiredReconstructionYears("找千年夏季气温重建"),1000);
  assert.equal(requiredReconstructionYears("Find a 1,200-year JJA temperature reconstruction"),1200);
  assert.equal(requiredReconstructionYears("Find a June–August temperature reconstruction longer than 1000 years"),1001);
  for(const text of [
    "We used a millennium-long chronology to reconstruct JJA temperature.",
    "A millennium-length JJA temperature reconstruction is the goal of future work.",
    "We report a millennium-length JJA temperature reconstruction covering 1640–2019.",
    "We reconstruct JJA temperatures using tree-ring data spanning 850–2019 CE.",
    "We reconstructed JJA temperatures after 1500 and estimated precipitation for 850–2019.",
    "We calibrated the JJA temperature reconstruction with measurements from 901–2019.",
    "The chronology extends to 881 CE, providing a foundation for summer temperature reconstruction."
  ])assert.equal(review(general,text).passed,false,text);
  assert.ok(review(exact,"We used a model calibrated over 1900–2009 to reconstruct JJA temperatures during 870–2009.").passed);
});

test("named months and lengths are checked together in either language",()=>{
  for(const [range,months] of [["June to July","6至7月"],["June–August","六月至八月"],["May–August","5–8月"],["May–September","5月到9月"],["June–September","6至9月"]]){
    const result="We reconstructed "+range+" temperatures from 870–2017 CE.";
    assert.ok(review("找过去千年"+months+"气温重建的论文",result).passed,result);
    assert.equal(review(exact,result).passed,range==="June–August",result);
  }
  for(const text of [
    "Our MJJAS temperature reconstruction spans 870–2017, compared with JJA data for 1901–2017.",
    "We reconstruct MJJAS temperatures over 850–2019 CE and JJA temperatures over 1620–2019.",
    "We reconstruct JJA temperatures over 1620–2019 and MJJAS temperatures over 850–2019 CE.",
    "We reconstructed MJJAS temperatures over 850–2019 using JJA temperatures as an input."
  ]){
    assert.ok(review(general,text).passed,text);
    assert.equal(review(exact,text).passed,false,text);
  }
  assert.ok(review(exact,"我们用树轮宽度重建了公元900年至2018年6至8月气温。").passed);
  for(const text of ["JJA temperatures influence growth.","We measured JJA temperatures from 870–2017.",
    "We reconstructed rainfall using JJA temperatures as a control."])
    assert.equal(review("Find a JJA temperature reconstruction",text).passed,false);
});

test("month mismatches and insufficient durations lead to different reading guidance",()=>{
  const gap=(scope)=>readingGap({verificationStatus:"degraded",verificationJson:JSON.stringify({scopeEvidence:review(scope,reported)})});
  assert.match(gap(exact).zh,/月份/);
  assert.match(gap(general.replace("1000","1200")).zh,/起止年份/);
  assert.equal(gap(general),undefined);
});

test("displayed reconstruction dates and months must come from the same cited result",()=>{
  const evidence=["We reconstruct MJJAS temperatures from 870–2017 CE. "+fit];
  const summary="We reconstructed summer temperatures for 1148 years.";
  assert.ok(supportedBilingualMeasurements("重建了870年至2017年5至9月的气温。",summary,evidence));
  for(const changed of [
    "We reconstructed June–August temperatures for 1148 years.",
    "We reconstructed MJJAS temperatures from 869–2016 CE.",
    "We reconstructed MJJAS temperatures from 1901–2017.",
    "重建了过去1147年夏季气温。","重建了过去1148年六月至八月气温。"
  ])assert.equal(supportedMeasurements(changed,evidence),false,changed);
  assert.ok(supportedMeasurements("The reconstruction algorithm processes 512–1024 pixels.",[]));
});

test("the cited temperature record must cover the requested years continuously",()=>{
  const requests=[
    "June–August temperature reconstructions from AD 925 through 1780",
    "Find JJA temperature reconstructions between 925 and 1780 CE.",
    "请查找覆盖公元925年至1780年6至8月气温重建的研究。",
  ];
  for(const scope of requests){
    assert.equal(requiredReconstructionYears(scope),0);
    assert.ok(review(scope,"We reconstructed JJA temperatures for AD 920–1790.").passed,scope);
    assert.ok(review(scope,"We reconstructed JJA temperatures and rainfall between 925 and 1780 CE.").passed,scope);
    for(const text of [
      "We reconstructed JJA temperatures during AD 926–1905.",
      "We reconstruct JJA temperatures over 925–1779.",
      "We present a 1200-year JJA temperature reconstruction.",
      "We reconstructed JJA temperatures for AD 900–1100 and 1300–1800.",
      "We reconstructed JJA temperatures from 1400 to 1800, with rainfall covering 910–1900.",
      "We reconstructed JJA temperatures between 1300 and 1960 and precipitation between 910 and 1960.",
      "We reconstructed JJA temperatures for AD 1200–2019 and MJJAS temperatures for AD 900–2019.",
      "A previous study reconstructed JJA temperatures for AD 920–1800.",
      "We reconstructed JJA temperatures from 930 to 1780 using tree-ring records covering 910–1800.",
      "We reconstructed JJA temperatures at elevations of 910–1890 m.",
      "Our JJA temperature reconstruction covers 925–1780 yr BP.",
      "我们用910至1800个样本重建了6至8月气温。"
    ])assert.equal(review(scope,text).passed,false,text);
  }
  const scopeEvidence=review(requests[0],"We reconstruct JJA temperatures over 1000–2000.");
  const gap=readingGap({verificationStatus:"degraded",verificationJson:JSON.stringify({scopeEvidence})});
  assert.match(gap.zh,/起止年份/);
  assert.match(gap.en,/requested dates/);
});

test("publication, sampling and calibration ranges do not determine the requested output dates",()=>{
  const text="We reconstructed JJA temperatures during AD 900–1780.";
  for(const scope of [
    "Find JJA temperature reconstructions published between 2001 and 2020.",
    "Find JJA temperature reconstructions at 1900–2400 m elevation.",
    "Find a JJA temperature reconstruction calibrated on 1900–1990 observations.",
    "找出以1901年至1990年作为校准期的6至8月气温重建研究。",
    "查找2015至2024年发表的、覆盖925年到1780年的6至8月气温重建。",
  ])assert.ok(coversRequestedDates(scope,text,"JJA"),scope);
  const scope="Find JJA temperature reconstructions spanning AD 925–1780 and at least 1000 years.";
  assert.equal(requiredReconstructionYears(scope),1000);
  assert.equal(review(scope,text).passed,false);
  assert.ok(review(scope,"We reconstructed JJA temperatures over AD 850–1900.").passed);
});

test("duration with a written multiplier stays distinct from ages of individual events",()=>{
  for (const [n,k] of [["一万",10000],["1 万",10000],["一万两千",12000],["1.2万",12000],["2千",2000],["十万",100000],["一万二千三百四十五",12345]]) {
    assert.equal(requiredReconstructionYears("要求逐年重建至少 "+n+" 年的夏季气温。"),k,n);
    assert.equal(requiredReconstructionYears("重建超过 "+n+" 年的气温"),k+1,n);
  }
  for (const [n,k] of [["10 kyr",10000],["ten thousand years",10000],["10,000 years",10000],["2.5 kyr",2500],["12.3 kyr",12300],
    ["10 kyr BP",0],["ten thousand years ago",0],["10,000 years ago",0]]) {
    const result="a summer temperature reconstruction spanning "+n;
    assert.equal(requiredReconstructionYears(result),k,n);
    assert.equal(reconstructionSpan("We produced "+result+".",true),k,n);
  }
  for(const n of ["一万年前","一万年以前","10000 年前","一万年内发生的","千年间发生的"])
    assert.equal(requiredReconstructionYears("重建过去"+n+"极端事件"),0,n);
  assert.equal(reconstructionSpan("We use chronologies spanning ten thousand years to reconstruct summer temperature.",true),0);
  assert.equal(reconstructionSpan("We produced a winter temperature reconstruction spanning ten thousand years.",true),0);
});
