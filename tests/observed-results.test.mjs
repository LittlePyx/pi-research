import {test} from "node:test";
import assert from "node:assert/strict";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";
import {abstractEvidenceUnits, sanitizeEvidenceVerificationDraft} from "../lib/evidence-verification.ts";

// Synthetic abstracts. The reviewer always says yes. Require the actual
// citations to establish the requested result and the wording on the card.
const sources=text=>abstractEvidenceUnits(text,{prefix:"trial",maxChars:1200,complete:true});
function matches(question, text, quote=text, ...additional) {
  const units=sources(text);
  const locate=q=>({quote:q,evidenceId:units.find(u=>u.text.includes(q))?.id});
  const clauses=evidenceCriteria(question,true);
  assert.ok(clauses.length);
  const checks=clauses.map((_,i)=>({
    criterion:i+1,verdict:"supported",...locate(quote),additionalEvidence:additional.map(locate),
  }));
  return checkScopeEvidence(question,checks,units,"",true).passed;
}

function published(text, quote, summaryEn, summaryZh, claimExcerpt=summaryEn) {
  const units=sources(text);
  const evidenceId=units.find(u=>u.text.includes(quote))?.id;
  assert.ok(evidenceId);
  const fields=["summary"];
  return sanitizeEvidenceVerificationDraft({
    coverageScore:99,verdict:"verified",supportedFields:fields,supportedEvidenceIds:[evidenceId],
    claimChecks:[{field:"summary",claimExcerpt,evidenceId,evidenceQuote:quote,verdict:"supported"}],
  },{
    allowedFields:fields,requiredFields:fields,requireAllFields:true,
    evidenceTexts:[text],evidenceById:new Map(units.map(u=>[u.id,u.text])),
    allowedEvidenceIds:new Set(units.map(u=>u.id)),factDraft:{summaryEn,summaryZh},
  }).clean;
}

const planet="Find measured secondary eclipse depths of exoplanets from ground-based near-infrared photometry.";
const site="We present ground-based K-band photometry of the secondary eclipse of a hot Jupiter.";
const depth="We detect its thermal emission with an eclipse depth of 0.035 +/- 0.006%.";
const setup="Using ground-based K-band observations of this exoplanet, ";
const measured=setup+"we measured the secondary eclipse depth at 320 ppm.";
const limit=setup+"we set an upper limit of 320 ppm on the secondary eclipse depth.";
test("a depth in the next sentence needs its adjacent observational context in the evidence",()=>{
  const article=site+" "+depth;
  assert.ok(matches(planet,article,depth,site));
  assert.ok(!matches(planet,article,site));
  assert.ok(!matches(planet,article,depth));
  assert.ok(!matches(planet,article,depth,"A different observation."));
  assert.ok(!matches(planet,site+" We now discuss a different star. "+depth,depth,site));
});
test("a setup quoted before the result needs the same two complete adjacent sentences",()=>{
  const article=site+" "+depth;
  const units=sources(article);
  const [a,b]=[site,depth].map(quote=>({evidenceId:units[0].id,quote}));
  for(const q of [planet,"找系外行星次食深度的实测值。要求地面近红外观测。"]) {
    const audit=(first,second)=>evidenceCriteria(q,true).map((_,i)=>({
      criterion:i+1,verdict:"supported",...first,additionalEvidence:[second],
    }));
    const direct=checkScopeEvidence(q,audit(b,a),units,"",true);
    assert.equal(direct.passed,true);
    assert.equal(direct.checks[0].quote,depth);
    const reversed=audit(a,b);
    assert.deepEqual(checkScopeEvidence(q,reversed,units,"",true),direct);
    assert.equal(reversed[0].quote,site);
  }
  const other="We observed a different star.";
  assert.ok(!matches(planet,site+" "+other+" "+depth,site,depth));
  assert.ok(!matches(planet,article+" "+article,site,depth));
  assert.ok(!matches(planet,article,site,depth.slice(0,-1)));
  assert.ok(!matches(planet,article,site.slice(3),depth));
  assert.ok(!matches(planet,article+" "+other,site,depth,other));
  assert.ok(!matches(planet,article+" This detection remains tentative.",site,depth));
  const limitDepth=depth.replace("detect its thermal emission with an eclipse depth of","place an upper limit on its eclipse depth of");
  assert.ok(!matches(planet,site+" "+limitDepth,site,limitDepth));
  for(const bad of ["We simulated","We propose","Earlier work reports"])
    assert.ok(!matches(planet,article.replace("We present",bad),site.replace("We present",bad),depth));
});
test("a proposal, review or unrelated measurement cannot provide an observed band",()=>{
  const sites = [
    site.replace("present","propose"),site.replace("present","review"),
    site.replace("We present","A survey presents"),site.replace("present","seek"),
    site.replace("present","present a proposal for"),site.replace("present","report no"),
    site.replace("present","present a model of"),site.replace("present","present discarded"),
    site.replace("ground-based K-band","ground-based optical and space-borne K-band"),
    site.replace("ground-based K-band","ground-based K-band and CHEOPS"),
    site.replace("K-band","K-band records of a primary transit and optical"),
  ];
  for(const line of sites) for(const q of [planet,"找系外行星次食深度的实测值。要求地面近红外观测。"]){
    const text=line+" "+depth;
    assert.ok(!matches(q,text,depth,line),line);
    assert.ok(!matches(q,text,line,depth),line);
    assert.ok(!matches(q,text),line);
  }
  const denied="We have no data. "+site+" "+depth;
  assert.ok(!matches(planet,denied,depth,site));
});
test("a censored value, comparison object or subsequent reversal is not a measured depth",()=>{
  for(const s of [
    "We find its eclipse depth ≤ 350 ppm.","We find its eclipse depth below 350 ppm.",
    "We place a lower limit on its eclipse depth of 350 ppm.",
    "We detect its signal with an eclipse depth of 350 ppm using Kepler.",
    "We measure its eclipse depth in a reference star at 350 ppm.",
    "We measure its eclipse depth at 350 ppm in the optical band.",
    "We rule out its eclipse depth of 350 ppm, which we reported earlier.",
    "We find no evidence for its eclipse depth of 350 ppm.",
    "We find its eclipse depth of 350 ppm is excluded.",
  ]) {
    assert.ok(!matches(planet,site+" "+s,s,site),s);
    assert.ok(!matches(planet,site+" "+s,site,s),s);
    assert.ok(!matches(planet,site+" "+s),s);
  }
  for(const end of [
    "This detection is not significant.","The detection is a false positive.",
    "The signal disappears with better reduction.","This detection is consistent with zero.",
    "The inferred depth is an instrumental effect.","We rule out this measurement.",
    "These results have been retracted.","该次食信号与零相容。",
    "The significance drops below the threshold.",
  ]) {
    const text=[site,depth,end].join(" ");
    assert.ok(!matches(planet,text,depth,site),end);
    assert.ok(!matches(planet,text,site,depth),end);
    assert.ok(!matches(planet,measured+" "+end,measured),end);
  }
  const separate="We also set an upper limit of 2% on the orbital modulation.";
  assert.ok(matches(planet,site+" "+depth+" "+separate,depth,site));
  assert.ok(matches(planet,site+" "+depth));
  assert.ok(matches(planet,site+" "+depth+" The eclipse timing offset is consistent with zero.",depth,site));
  assert.ok(matches(planet,measured+" The upper limit on the eccentricity is 0.009.",measured));
});
test("tie the band, instrument and depth to the same measurement across question clauses",()=>{
  for(const q of [planet,"找系外行星次食深度的实测值。要求地面近红外观测。"]) {
    assert.ok(matches(q,measured));
    assert.ok(!matches(q,limit));
    assert.ok(!matches(q,measured.replace("ground-based","space-based")));
    assert.ok(!matches(q,measured.replace("K-band","U-band")));
    assert.ok(!matches(q,measured.replace("depth at","depth uncertainty at")));
    assert.ok(!matches(q,measured+" This detection remains tentative.",measured));
    assert.ok(!matches(q,"Only simulated data enter the following example. "+measured,measured));
  }
  const bounds=planet.replace("measured","upper limits on");
  assert.ok(matches(bounds,limit));
  assert.ok(!matches(bounds,measured));
});
test("a limit and a measurement can have identical digits",()=>{
  const result="We measured the secondary eclipse depth at 320 ppm.";
  const value="我们测得次食深度为 320 ppm。";
  const max="我们给出的次食深度上限为 320 ppm。";
  assert.ok(published(measured,measured,result,value));
  assert.ok(!published(measured,measured,result,max));
  assert.ok(!published(limit,limit,"We report an upper limit of 320 ppm on the secondary eclipse depth.",value));
  assert.ok(!published(measured,measured,result,value.replace("320","230")));
});

test("both card translations retain the status of the cited depth, including inequalities",()=>{
  const en="We measured the secondary eclipse depth at 320 ppm.";
  const zh="我们测得次食深度为 320 ppm。";
  for(const changed of [
    "We measured the secondary eclipse depth below 320 ppm.",
    "We measured the secondary eclipse depth ≤ 320 ppm.",
    "We ruled out a secondary eclipse depth of 320 ppm.",
    "We set a lower limit on the secondary eclipse depth of 320 ppm.",
    "The secondary eclipse depth is at most 320 ppm.",
  ]) {
    assert.equal(published(measured,measured,changed,zh,zh),false,changed);
    assert.equal(published(measured,measured,changed,zh,changed),false,changed);
  }
  for(const changed of [
    "我们给出次食深度下限为 320 ppm。","我们测得次食深度不超过 320 ppm。",
    "我们测得次食深度 ≤ 320 ppm。","该次食深度不足 320 ppm。",
    "我们排除了次食深度为 320 ppm 的情形。","次食深度至多为 320 ppm。",
  ]) {
    assert.equal(published(measured,measured,en,changed),false,changed);
    assert.equal(published(measured,measured,en,changed,changed),false,changed);
  }
  assert.ok(published(measured,measured,en,zh));
  assert.ok(published(limit,limit,"We set an upper limit of 320 ppm on the secondary eclipse depth.","次食深度上限为 320 ppm。"));
});
test("parts per million convert exactly including an explicit error bar",()=>{
  const value="我们测得次食深度为 0.032%。";
  const result="We measured the secondary eclipse depth at 320 ppm.";
  assert.ok(published(measured,measured,result,value));
  assert.ok(!published(measured,measured,result,value.replace("0.032","0.32")));
  const quote=measured.replace("320","320 +/- 20");
  const en=result.replace("320","320 ± 20");
  const zh=value.replace("0.032","0.032 ± 0.002");
  assert.ok(published(quote,quote,en,zh));
  assert.ok(!published(quote,quote,en,zh.replace("0.002","0.02")));
});

const drift="Find measurements or constraints on cosmological redshift drift from quasar spectra.";
const rate="Using multi-epoch quasar spectra, we measure a cosmological redshift drift of 0.12 cm/s per year.";
const bound="Using multi-epoch quasar spectra, we obtain an upper limit on cosmological redshift drift.";
test("redshifts at a single epoch and forecasts do not establish observed drift",()=>{
  assert.ok(matches(drift,rate));
  assert.ok(matches(drift,bound));
  const detect=drift.replace("measurements or constraints on","detections of");
  assert.ok(!matches(detect,bound));
  assert.ok(!matches(drift,rate.replace("quasar","galaxy")));
  assert.ok(!matches(drift,"We measure the redshifts of 180 quasars from observed spectra."));
  assert.ok(!matches(drift,"We forecast constraints on cosmological redshift drift from future quasar spectra."));
  assert.ok(!matches(drift,"We determine a 2% precision requirement for quasar spectra to measure cosmological redshift drift."));
});
test("an upper limit must not become a detection in translation",()=>{
  const en="The authors report an upper limit on cosmological redshift drift.";
  const zh="作者给出了宇宙学红移漂移的上限。";
  assert.ok(published(bound,bound,en,zh));
  assert.ok(!published(bound,bound,en,"作者利用类星体光谱检出了宇宙学红移漂移。"));
  assert.ok(!published(bound,bound,"The authors detected cosmological redshift drift.",zh,zh));
  assert.ok(!published(rate,rate,en,zh));
});

const gas="Find measurements of shear viscosity in a unitary Fermi gas from cloud expansion.";
const used="We determine the shear viscosity of a unitary Fermi gas using hydrodynamic expansion data.";
const credit="We use expansion data taken by another group.";
const author="We measured the shear viscosity of a unitary Fermi gas from our own expansion data.";
test("distinguish a new analysis and a new experiment",()=>{
  const article=used+" "+credit;
  const own="Require the authors to measure shear viscosity in a unitary Fermi gas using their own cloud expansion data.";
  assert.ok(matches(gas,article,used,credit));
  assert.ok(!matches(gas,article,used));
  assert.ok(!matches(own,article,used,credit));
  assert.ok(matches(own,author));
  assert.ok(!matches(gas,author.replace("our own","a simulated")));
  assert.ok(!matches(gas,author.replace("shear","bulk")));
  assert.ok(!matches(gas,author.replace("unitary Fermi","weakly interacting Fermi")));
});
test("both versions of the card must respect the source of the data",()=>{
  const article=used+" "+credit;
  const en="The authors use expansion data taken by another group.";
  const zh="作者采用其他团队采集的膨胀数据。";
  const own="作者自行采集了膨胀实验数据。";
  assert.ok(published(article,credit,en,zh));
  assert.ok(!published(article,credit,en,own));
  assert.ok(!published(article,used,en,own));
  assert.ok(!published(article,credit,"The authors collected the expansion data themselves.",zh,zh));
  assert.ok(published(author,author,"The authors used their own expansion data.",own));
});

test("an alternative band does not turn a limits-only question into a choice of results",()=>{
  const q="Find upper limits on the secondary eclipse depth of exoplanets from ground-based J-band or K-band observations.";
  assert.ok(matches(q,limit));
  assert.ok(!matches(q,measured));
  assert.ok(!matches(q,limit.replace("we set","we expect to set")));
  assert.ok(matches(q,limit.replace("we set","we did not detect its secondary eclipse but set")));
  assert.ok(!published(limit,limit,"The authors detected a secondary eclipse.","作者检出了次食。"));
  assert.ok(published(limit,limit,"We report an upper limit of 320 ppm on the secondary eclipse depth.","次食深度上限为 320 ppm。"));
  assert.ok(!matches(planet,setup+"we measure a starspot signal of 320 ppm and describe the secondary eclipse depth."));
});

test("the named rate and its units must agree with the measurements",()=>{
  assert.ok(matches("从天体光谱中是否已测量宇宙学红移漂移，或给出上限？",rate));
  const en="We measured cosmological redshift drift at 0.12 cm/s per year.";
  const zh="作者测得宇宙学红移漂移为 0.0012 米每秒每年。";
  assert.ok(published(rate,rate,en,zh));
  assert.ok(!published(rate,rate,en,zh.replace("0.0012","0.12")));
  assert.ok(!published(rate,rate,en.replace("cm/s","m/s"),zh,zh));
  assert.ok(!published(bound,bound,"The authors observed cosmological redshift drift.","作者观测到了宇宙学红移漂移。"));
});

test("silence about the data collector cannot satisfy a request for the authors' own observations",()=>{
  const q=gas+" Require the authors to collect their own expansion data.";
  assert.ok(!matches(q,used));
  assert.ok(matches(q,author));
  assert.ok(matches(q,author.replace("our own expansion data","expansion data collected by us")));
  assert.ok(!matches(q,author.replace("our own expansion data","expansion data collected by another team")));
});
