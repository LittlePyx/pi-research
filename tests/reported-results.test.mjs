import test from "node:test";
import assert from "node:assert/strict";
import { reportedResultForReview } from "../lib/discovery/reported-results.ts";
import { preferRequestedFinding } from "../lib/discovery/review-preference.ts";

const sky = "Find measurements of distance or expansion rate from Lyman-alpha forest BAO.";
const skyQuery = "Lyman alpha forest BAO distance measurement";
const skyTitle = "BAO from the Lyman-alpha forest";
const sample = "We present BAO measurements from the Lyman-alpha forest using survey data.";
const rate = "We measure the expansion at this redshift, H(z) = 144 ± 6 km/s/Mpc.";
const distance = "We measure the ratio D_M(z)/r_d = 28.5 +/- 0.7.";
const skyReport = (text, title=skyTitle) => reportedResultForReview(sky,[skyQuery])({title,abstractText:text});

test("distance review needs the measured quantity, uncertainty, authors and observed sample",()=>{
  for (const result of [rate,distance, String.raw`We measure the ratio $D_H(z_{eff})/r_d = 9.72 \pm 0.25$.`]) {
    assert.equal(skyReport(sample+" "+result),"requested");
    assert.equal(skyReport(sample+" We ran blind tests on mock data. "+result),"requested");
  }
  for (const part of [
    rate.replace("144 ± 6","144"),rate.replace("H(z)","t(z)"),"The authors of a prior study state that "+rate,
    "In simulated data "+rate,"For a galaxy sample "+rate,"We quote the value from the literature. "+rate,
    "We now switch to another tracer. "+rate,"This is a forecast. "+rate, "We use only mocks. "+rate,
    rate+" This interpretation is not supported.",rate+" We retract this measurement.",
    rate+" This is a simulation only.", rate+" This statement is false.",
    "We turn to a different survey. "+rate, "We measure H(z) = 0 ± 0.", "The next result is from a galaxy survey. "+rate,
    "If "+rate,"We measure the distance in simulations, H(z) = 144 ± 6 km/s/Mpc.",
    "The earlier study states: ‘We measure H(z) = 144 ± 6 km/s/Mpc.’",
  ]) assert.notEqual(skyReport(sample+" "+part),"requested",part);
  for (const name of ["BAO from galaxies","Lyman-alpha forest BAO forecasts","Erratum on "+skyTitle])
    assert.notEqual(skyReport(sample+" "+rate,name),"requested");
  assert.notEqual(skyReport(rate),"requested");
  assert.notEqual(skyReport(sample.replace("survey","synthetic")+" "+rate),"requested");
});

const controls = "What sufficient conditions on dwell time ensure exponential stability of switched linear systems?";
const controlQuery = "switched linear systems dwell time exponential stability";
const intro = "This paper studies switched linear systems with average dwell time (ADT).";
const criterion = "Sufficient conditions are derived to guarantee exponential stability under ADT switching.";
const controlTitle = "Feedback design for switched linear systems";
const classify = (text, title=controlTitle) => reportedResultForReview(controls,[controlQuery])({title,abstractText:text});

test("a sufficient condition for the selected system must be about that system's exponential stability",()=>{
  assert.equal(classify(intro+" "+criterion),"requested");
  assert.equal(classify(intro+" "+criterion.replace("ADT switching","dwell time switching")),"requested");
  for (const change of [
    "A sufficient condition is conjectured to guarantee exponential stability under ADT switching.",
    criterion.replace("guarantee","not guarantee"), criterion.replace("exponential stability","stability"),
    criterion.replace("ADT switching","arbitrary switching"), criterion.replace("stability","stability of estimation errors"),
    "Earlier results follow. "+criterion, "Smith and colleagues stated: "+criterion,
    criterion.replace("are derived","are empirically suggested"), criterion.replace("stability","stability of an estimator"),
    "We change to autonomous systems. "+criterion, criterion+" This result does not hold.",
    "We turn to nonlinear systems. "+criterion,"A previous study concluded: "+criterion,
    "For a different system "+criterion,"Sufficient conditions for parameter convergence under ADT switching are derived.",
  ]) assert.notEqual(classify(intro+" "+change),"requested",change);
  assert.notEqual(classify(intro.replace("(ADT)","")+" "+criterion),"requested");
  assert.notEqual(classify(intro+" "+criterion,controlTitle.replace("linear","nonlinear")),"requested");
});

test("unknown constraints or a mismatched query disable the extra review preference",()=>{
  for (const [scope,q] of [[controls,controlQuery],[sky,skyQuery]]) {
    for (const extra of [" With a second sample."," Only 2025 papers."," Exclude data from survey X.",
       " Must include a lower bound."," 必须在独立样本验证。"," 至少包含两个样本。"," Only theoretical results."])
      assert.equal(reportedResultForReview(scope+extra,[q]),undefined,extra);
    for (const terms of [[],[q,q],[q+" faster"],[scope===sky?controlQuery:skyQuery]])
      assert.equal(reportedResultForReview(scope,terms),undefined);
    assert.equal(reportedResultForReview("",[q]),undefined);
  }
  assert.equal(reportedResultForReview("请找使用莱曼阿尔法森林数据实测重子声学振荡距离或膨胀率的论文。",[skyQuery])(
    {title:skyTitle,abstractText:sample+" "+rate}),"requested");
  assert.equal(reportedResultForReview("找保证线性切换系统指数稳定性的驻留时间充分条件。",[controlQuery])(
    {title:controlTitle,abstractText:intro+" "+criterion}),"requested");
});

const row=(id,title,abstractText)=>({
  canonicalId:id,directionKey:"topic:linear+switched",score:50,horizon:"years",isCurrentDiscovery:true,
  candidate:{title,abstractText,priorityVenue:false},primary:{qualityScore:76,relevanceScore:81},
  qualityQueueLane:"",isRouteOrigin:false,evidenceReady:true,
});
const adjacent=row("indirect","Dwell time conditions for switched non-linear systems",
  "Sufficient conditions for asymptotic stability of nonlinear systems under switching are obtained.");
const result=row("claim",controlTitle,intro+" "+criterion);
const plan={problemQueries:{years:controlQuery},queries:{days:[],months:[],years:[controlQuery]}};
const choose=(a=adjacent,b=result,pinned=[])=>preferRequestedFinding([a],[a,b],new Set(pinned),controls,plan)[0];

test("a contrast cannot use a protected slot or a lower screen, or cross time and direction boundaries",()=>{
  assert.equal(choose(),result);
  for(const id of ["indirect","claim"])assert.equal(choose(adjacent,result,[id]),adjacent);
  for (const update of [
    {isRouteOrigin:true},{qualityQueueLane:"carry"},{evidenceReady:false},{isCurrentDiscovery:false},
    {horizon:"days"},{directionKey:"topic:different"},{primary:undefined},
  ]) {
    assert.equal(choose(adjacent,{...result,...update}),adjacent);
    const fixed={...adjacent,...update};
    assert.equal(choose(fixed),fixed);
  }
  for(const field of ["qualityScore","relevanceScore"])
    assert.equal(choose(adjacent,{...result,primary:{...result.primary,[field]:result.primary[field]-1}}),adjacent);
  const adapt=(value,attrs)=>({...value,candidate:{...value.candidate,...attrs}});
  for(const attrs of [{priorityVenue:true},{verificationPending:true}]) {
    const fixed=adapt(adjacent,attrs);
    assert.equal(choose(fixed),fixed);
  }
  assert.equal(choose(adjacent,adapt(result,{verificationPending:true})),adjacent);
  assert.equal(choose(adjacent,adapt(result,{abstractText:intro+" "+criterion+" The claim has been withdrawn."})),adjacent);
  const mixed=adapt(adjacent,{abstractText:intro+" "+criterion});
  assert.equal(choose(mixed),mixed);
});

test("a second eligible paper can replace only one background item, without duplicating a work",()=>{
  const another={...result,canonicalId:"additional"}, also={...adjacent,canonicalId:"also"};
  const selected=[result,adjacent,also];
  const revised=preferRequestedFinding(selected,[...selected,another],new Set(),controls,plan);
  assert.deepEqual(revised.map(x=>x.canonicalId),["claim","indirect","additional"]);
  assert.deepEqual(selected.map(x=>x.canonicalId),["claim","indirect","also"]);
  assert.deepEqual(preferRequestedFinding(selected,[...selected,{...another,isRouteOrigin:true}],new Set(),controls,plan),selected);
});
