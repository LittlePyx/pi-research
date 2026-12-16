import assert from 'node:assert/strict';
import test from 'node:test';
import { hasCitedMeasurement, verifiedAbstractClaims } from '../lib/verified-abstract-claims.ts';
import { validateSynthesisReview } from '../lib/research-synthesis.ts';
import { nextReadableLearningStep, canChangeLearningStep } from '../lib/learning-browse.ts';

const quote = 'We establish a conditional upper bound for the specified class of log-concave measures.';
const row = () => ({ id:'paper-a', canonical_id:'doi:10.1/a', title:'A conditional bound', authors:'A. Author', venue:'Fixture', url:'https://example.org/a', published_at:null,
  abstract_text:quote + ' The additional hypotheses are necessary and no statement is made about arbitrary measures.',
  ever_recommended:1, verification_status:'verified', verification_coverage_score:90,
  verification_json:JSON.stringify({ claimChecks:[{field:'contribution', grounded:true, verdict:'supported', claimExcerpt:'A universal bound (incorrect paraphrase)', evidenceQuote:quote}] }) });

test('research consumes the actual audited passage without promoting an audit paraphrase', async () => {
  const [claim] = await verifiedAbstractClaims(row());
  assert.equal(claim.claim_en, quote); assert.equal(claim.claim_zh, quote);
  assert.equal(claim.evidence_level,'abstract'); assert.equal(claim.confidence,64);
  assert.match(claim.claim_id,/^abstract:paper-a:/);
  assert.deepEqual(await verifiedAbstractClaims(row()),[claim]);
});
test('rejection, stale quotes, low coverage and ungrounded audits do not become research evidence', async () => {
  for (const patch of [{ever_recommended:0},{verification_status:'pending'},{verification_coverage_score:69},
    {abstract_text:'A changed abstract without the reviewed sentence. '.repeat(4)}, {verification_json:'null'},
    {verification_json:JSON.stringify({claimChecks:[{field:'contribution',grounded:false,verdict:'supported',evidenceQuote:quote}]})}]) {
    assert.deepEqual(await verifiedAbstractClaims({...row(),...patch}),[]);
  }
});
test('source revision changes when the abstract or audit changes, stable identity survives unchanged quotes', async () => {
  const [a] = await verifiedAbstractClaims(row());
  const [b] = await verifiedAbstractClaims({...row(),abstract_text:row().abstract_text+' Additional qualifications apply.'});
  assert.equal(a.claim_id,b.claim_id); assert.notEqual(a.text_hash,b.text_hash);
  const [c] = await verifiedAbstractClaims({...row(),verification_json:row().verification_json.replace('"supported"','"qualified"')});
  assert.equal(c.claim_id,a.claim_id); assert.notEqual(c.text_hash,a.text_hash);
});
test('publication notices and holds block previous audited passages even with matching text',async()=>{
  for(const override of [
    {title:'[Withdrawn] A conditional bound'},
    {abstract_text:'This paper has been retracted. '+row().abstract_text},
    {verification_json:JSON.stringify({...JSON.parse(row().verification_json),publicationHold:{source:'pmc',reason:'retraction'}})}
  ]) assert.deepEqual(await verifiedAbstractClaims({...row(),...override}),[]);
  assert.equal((await verifiedAbstractClaims({...row(),title:'A survey of withdrawal notices'})).length,1);
});
test('independent synthesis review must cover every bilingual output field exactly once', () => {
  const checks=['question','overview','changeSummary','nextSearchQuery','statement:0','statement:1'].map(id=>({id,verdict:'supported'}));
  assert.doesNotThrow(()=>validateSynthesisReview({verdict:'supported',checks},2));
  for(const altered of [checks.slice(1),[...checks,checks[0]],checks.map(c=>c.id==='overview'?{...c,verdict:'unsupported'}:c)]) {
    assert.throws(()=>validateSynthesisReview({verdict:'supported',checks:altered},2));
  }
});
test('readable later-stage suggestion never advances past a missing foundation', () => {
  const foundation={id:'a',status:'pending',resources:[]};
  const method={id:'b',status:'pending',resources:[{qualification:'quality_approved'}]};
  assert.equal(nextReadableLearningStep([foundation,method],foundation),method);
  assert.equal(canChangeLearningStep(method,foundation),false);
  assert.equal(nextReadableLearningStep([foundation,method],method),null);
  assert.equal(foundation.status,'pending');
});

test('only a supported, unchanged measurement in the same source excerpt can lead the overview',()=>{
  const summaryEn="Optical readout gave an off-resonance force sensitivity 1.8 dB below the reference.";
  const summaryZh="实验使用光学读出，在离共振条件下测得的力灵敏度低于参考值 1.8 分贝，结论限于这次测量。";
  const evidenceQuote="With optical readout, we measured off-resonance force sensitivity 1.8dB below the reference.";
  const abstractText="Our experiment compared the measured signal with an independent calibration. "+evidenceQuote;
  const item={field:"summary",verdict:"supported",grounded:true,claimExcerpt:summaryEn,evidenceQuote};
  const verificationReport={status:"revised",coverageScore:98,evidenceSource:"abstract",supportedFields:["summary"],claimChecks:[item]};
  const review={summaryZh,summaryEn,contributionZh:"比较了力灵敏度与参考值。",contributionEn:"We compare the result with the reference.",
    verificationStatus:"revised",verificationCoverageScore:98,verificationReport};
  const approved=(partial={},source=abstractText)=>hasCitedMeasurement({...review,...partial},source);
  assert.equal(approved(),true);
  assert.equal(approved({verificationReport:JSON.stringify(verificationReport)}),true);
  assert.equal(approved({verificationStatus:"verified",verificationReport:{...verificationReport,status:"verified"}}),true);
  for(const override of [{verificationStatus:"pending"},{verificationCoverageScore:60},
      {verificationReport:null},{verificationReport:"invalid"},{verificationReport:{}},
      {summaryZh:summaryZh.replace("1.8","3.8")},{summaryZh:summaryZh.replace("低于","高于")},
      {summaryZh:summaryZh.replace("分贝","秒")},{summaryZh:summaryZh.replace("1.8","−1.8")},
      {summaryZh:summaryZh.replace("1.8","1.8 ± 0.1")},{summaryEn:summaryEn.replace("below","above")},
      {contributionZh:"力灵敏度接近 2 分贝"},{contributionEn:"Tested at 12 Hz."}]){
    assert.equal(approved(override),false,JSON.stringify(override));
  }
  for(const change of [{status:"pending"},{coverageScore:40},{evidenceSource:"unavailable"},{evidenceSource:undefined},{supportedFields:[]},
                       {claimChecks:null},{publicationHold:{reason:"withdrawal"}}]){
    assert.equal(approved({verificationReport:{...verificationReport,...change}}),false);
  }
  for(const change of [{field:"method"},{verdict:"qualified"},{grounded:false},{evidenceQuote:""},
      {evidenceQuote:evidenceQuote.replace("1.8","1.85")},{claimExcerpt:"Sensitivity"}]){
    assert.equal(approved({verificationReport:{...verificationReport,claimChecks:[{...item,...change}]}}),false);
  }
  for(const source of ["",abstractText.replace("1.8","11.8"),abstractText.replace("1.8","-1.8"),abstractText.replace("1.8","1.89")])
    assert.equal(approved({},source),false);
});
