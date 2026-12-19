import test from 'node:test';
import assert from 'node:assert/strict';
import {checkScopeEvidence,evidenceCriteria,resultFactRules} from '../lib/recommendation-scope.ts';

const zh="找使用莱曼阿尔法森林数据实测重子声学振荡距离约束或膨胀率的论文。";
const en="Which measurements constrain distance or expansion from Lyman alpha forest baryon acoustic oscillations?";
const setup="We present our BAO measurements from the Lyman-alpha (LyA) forest using quasar spectra from a spectroscopic survey.";
const expansion="We measure the expansion at redshift 2.3 with 2% precision.";
const distances=String.raw`We measure the ratios $D_H(z_{eff})/r_d = 8.7 \pm 0.2$ and $D_M(z_{eff})/r_d = 38.5 \pm 0.5$.`;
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

test("a speed forecast, a simulated forest and a measurement with a different tracer cannot answer a forest BAO distance question",()=>{
  for(const text of [
    "We forecast the expansion rate from 21-cm velocity acoustic oscillations with Lyman-alpha heating.",
    "Using the Lyman alpha forest from two simulations we measure the impact of feedback.",
    "We measure the expansion from the BAO signal in our galaxy survey.",
    "We measure a correlation function from the Lyman alpha forest in quasar spectra.",
    "We measure the BAO scale with the Lyman alpha forest at 1% precision in our survey.",
    "We report Hubble constraints from the distribution of supernova distances."
  ])for(const q of [zh,en]) assert.equal(check(q,text,[text],"A Lyman alpha forest BAO distance measurement").passed,false,text);
});

test("require quoted support for both the sample and the reported result independent of citation order",()=>{
  for(const sample of [setup,"We report the baryon acoustic oscillations from Ly$α$ forest data in our survey."]){
    for(const result of [distances,expansion,"We obtain constraints on the transverse comoving distance."]){
      for(const q of [en,zh]){
        const doc=[sample,result];
        for(const single of doc)assert.equal(check(q,doc,[single]).passed,false);
        for(const quotes of [doc,[...doc].reverse()])assert.equal(check(q,doc,quotes).passed,true,sample+result);
      }
    }
  }
  const cn="我们利用巡天光谱的莱曼阿尔法森林数据，通过重子声学振荡测得了膨胀率。";
  assert.equal(check(zh,cn,[cn]).passed,true);
});

test("do not mix samples, paper sections, predictions and measurements or crop away attribution",()=>{
  const title="Expansion rate from Lyman alpha forest BAO";
  for(const s of ["We now switch to a galaxy sample.","The following numbers use simulations.",
    "The following measurements come from previous work.","We next use a different tracer.",
    "We apply the method to another survey.","The quoted values are forecasts."]){
    const doc=[setup,s,expansion].join(" ");
    assert.equal(check(en,doc,[expansion,setup],title).passed,false,s);
  }
  for(const x of [
    "In mock data, we measure the expansion at redshift 2.3 with 2% precision.",
    "We measure the expansion at redshift 2.3 with 2% precision in a simulation.",
    "We measure the expansion at redshift 2.3 with 2% precision using C IV forest data.",
    "We measure the expansion at redshift 2.3 with 2% precision in forecasts only."
  ])assert.equal(check(en,[setup,x],[setup,x.slice(x.indexOf("e measure")-1,x.indexOf("precision")+9)]).passed,false,x);
  assert.equal(check(zh,[setup,{text:distances,id:"b",sourceUrl:"https://example.test/appendix"}],[setup,distances]).passed,false);
  assert.equal(check(zh,[distances,setup],[setup,distances]).passed,false);
});

test("a method check on mock samples is not itself a measurement or a change to a simulated tracer",()=>{
  const valid="We tested the method using synthetic data before unblinding the measurements.";
  const doc=[setup,valid,distances].join(' ');
  assert.equal(check(en,doc,[distances,setup]).passed,true);
  assert.equal(check(en,doc,[valid,setup]).passed,false);
  const wrong="The tests on simulated spectra yield our final measurements.";
  assert.equal(check(zh,[setup,wrong,distances].join(" "),[distances,setup]).passed,false);
});

test("respect the requested observable and allow unrelated or explicitly prospective topics",()=>{
  const doc=[setup,expansion];
  assert.equal(check("Which transverse distance was measured with Lyman alpha forest BAO?",doc,doc).passed,false);
  assert.equal(check("Which expansion rate was measured with Lyman alpha forest BAO?",doc,doc).passed,true);
  const forecast="We forecast the distance precision achievable using the Lyman alpha forest BAO in a future survey.";
  for(const q of ["找宇宙学信号的研究。","Forecasts of future Lyman alpha forest BAO distance measurements."])
    assert.equal(check(q,forecast,[forecast]).passed,true,q);
});

test("a second criterion excluding forecasts cannot turn off the requested observation or supply its evidence",()=>{
  const forecast="We forecast the expansion with 21-cm velocity acoustic oscillations.";
  const units=[{id:"a",text:[setup,expansion,forecast].join(" ")}];
  const bad={verdict:"supported",evidenceId:"a",quote:forecast};
  const good={verdict:"supported",evidenceId:"a",quote:expansion,additionalEvidence:[{evidenceId:"a",quote:setup}]};
  for(const scope of [zh+"只有预报或聚类分析的不算。",
    "A measured baryon acoustic oscillation distance constraint or expansion rate from a Lyman alpha forest data set. A forecast or clustering analysis without such a measurement is adjacent."]){
    assert.equal(evidenceCriteria(scope,false).length,2);
    const check=(x,y)=>checkScopeEvidence(scope,[{criterion:1,...x},{criterion:2,...y}],units,"",false).passed;
    assert.equal(check(bad,bad),false);
    assert.equal(check(bad,good),false);
    assert.equal(check(good,good),true);
    assert.equal(resultFactRules([scope]).length,1);
  }
});

test("a study can quote its own uncertainties but not take a different measurement for its result",()=>{
  const value=distances.slice(0,-1);
  for (const extra of ["we quote both the statistical and systematic uncertainties","we quote the statistical error"]){
    assert.equal(check(en,[setup,value+", and "+extra+"."],[setup,value]).passed,true,extra);
  }
  for (const extra of ["we quote these values from a paper","the result was quoted from a galaxy survey"]){
    assert.equal(check(en,[setup,value+", and "+extra+"."],[setup,value]).passed,false,extra);
  }
});

test("the measured quantity must be the distance or expansion, not a description of its errors or a model",()=>{
  for(const s of [
    "We measure the uncertainty of distances to the Sun.",
    "We measure the distance covariance matrix.",
    "We find constraints on the cosmic expansion from the primary CMB.",
    "We measure the expansion for our fiducial model.",
    "We measure the distance to the best fitting curve.",
    "We find a discrepancy between the measured expansion values.",
    "We measure the effect of forest contamination on the distance.",
    "We measure distance errors and the bias in the mean estimate.",
    "We measure the expansion from the galaxy sample.",
    "We report our expected constraints on distance.",
    "We measure the impact of a distance prior on the BAO fit."
  ])assert.equal(check(en,[setup,s],[setup,s]).passed,false,s);
  for(const s of [
    "We obtain a 1% measurement of the transverse comoving distance.",
    "We measure the Hubble parameter at the effective redshift.",
    "We report a transverse distance constraint in the survey.",
    "We present the distance measurements for that sample.",
    "We measure the angular diameter distance to this redshift.",
    "We constrain the cosmic expansion rate with the forest spectra."
  ])assert.equal(check(en,[setup,s],[setup,s]).passed,true,s);
});
