import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceOnly} from '../lib/discovery/evidence-locator.ts';
import {checkScopeEvidence,requiredScopeClauses} from '../lib/recommendation-scope.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';

const scope='Only include papers that fit a response curve.';
const result='We fit a response curve to the independent observations.';
const id='source';
const field='summary', fields=[field];

function verify(body, quote, legacy=false, literal=false) {
  return sanitizeEvidenceVerificationDraft({
    verdict:'verified', coverageScore:100, supportedFields:fields, supportedEvidenceIds:[id],
    claimChecks:[{field, claimExcerpt:literal ? quote : 'The authors fit a curve.', verdict:'supported',
      ...(legacy ? {} : {evidenceId:id}), evidenceQuote:quote}],
  }, {
    allowedFields:fields, requiredFields:fields, requireAllFields:true, evidenceTexts:[body],
    ...(legacy ? {} : {allowedEvidenceIds:new Set([id]),evidenceById:new Map([[id,body]])}),
    factDraft:literal ? {summaryEn:quote,summaryZh:''} : {summaryZh:'作者拟合了响应曲线。',summaryEn:result},
  });
}

function condition(text,quote,extra) {
  assert.equal(requiredScopeClauses(scope).length,1);
  const item={criterion:1,verdict:'supported',evidenceId:id,quote,
    ...(extra ? {additionalEvidence:[{evidenceId:id,quote:extra}]} : {})};
  return checkScopeEvidence(scope,[item],[{id,text}]).passed;
}

const locators=[
  'B \\textbf{68}, 401 (2009)', '121, 031101 (2018)', 'J. Phys. A 50 (2020), 123–145',
  'Phys. Rev. Lett. 123, 456 (2019), doi:10.1000/x', 'Choi et al.', '(Smith and Jones, 2015)',
  '[2, 4–6, 8]', 'Refs. 31–42', 'DOI: 10.1000/abcd', 'https://doi.org/10.1000/xyz',
  'arXiv:2401.12345v2 [quant-ph]', 'PMID: 40301234', '\\cite{smith2020}',
  'Figure 2a', 'See Eq. (13)', 'Table S4', '见文献 [12, 31]', '张三等（2022）',
];

test('a reference cannot borrow a scientific result from its containing sentence or an extra quotation',()=>{
  for(const quote of locators) {
    const body=result.slice(0,-1)+' '+quote+'.';
    assert.ok(body.includes(quote));
    assert.equal(referenceOnly(quote),true,quote);
    assert.equal(condition(body,quote),false,quote);
    assert.equal(condition(body,result.slice(0,-1),quote),false,quote);
    assert.equal(condition(body,quote,result.slice(0,-1)),false,quote);
    assert.equal(condition(body,body),true,body);
    for(const legacy of [false,true]){
      const checked=verify(body,quote,legacy);
      assert.equal(checked.clean,false,quote);
      assert.equal(checked.claimChecks[0].grounded,false,quote);
      assert.equal(verify(body,body,legacy).clean,true,body);
    }
    // A numbered unit can still carry the full result without a shorter quote.
    assert.equal(verify(quote,'').clean,false,quote);
    assert.equal(verify(body,'').clean,true,body);
  }
});

test('a citation inside a statement preserves the exact wording and never overrides a source mismatch',()=>{
  for(const quote of [
    'Compared with [12, 14–16], we find a sharper response.',
    'Smith et al. (2019) reported a decrease.',
    '图 2 表明，采用文献 [1] 的方法可以复现拟合。',
    '结果修正了 DOI:10.1000/xyz 中的估计。',
    'https://doi.org/10.1000/x。观测结果支持该方法。',
    'Theorem 2.3 gives a tighter bound.',
    '95% CI [11, 18]', 'T = 68 ± 4 K (2009)', '\\(x \\in [0,1]\\)', '[0.012, 0.024]',
  ]){
    const body=result+' '+quote;
    assert.equal(referenceOnly(quote),false,quote);
    assert.equal(condition(body,body),true,quote);
    assert.equal(condition(body,quote+' added words'),false,quote);
    const item=verify(body,quote,false,true);
    assert.equal(item.clean,true,quote);
    assert.equal(item.claimChecks[0].evidenceQuote,quote);
    assert.equal(verify(result,quote).clean,false,quote);
  }
});
