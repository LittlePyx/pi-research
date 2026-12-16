import test from 'node:test';
import assert from 'node:assert/strict';
import {abstractEvidenceUnits,sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';
import {checkScopeEvidence,evidenceCriteria} from '../lib/recommendation-scope.ts';

function scope(request,source,quotes=[source],excerpts) {
  const units=excerpts || abstractEvidenceUnits(source,{prefix:'m',complete:true});
  const refs=quotes.map(quote=>({quote,evidenceId:units.find(u=>u.text.includes(quote))?.id}));
  const checks=evidenceCriteria(request,true).map((_,i)=>({
    criterion:i+1,verdict:'supported',...refs[0],additionalEvidence:refs.slice(1)
  }));
  assert.ok(checks.length);
  return checkScopeEvidence(request,checks,units,'Finite length scaling of polar codes on erasure channels',true).passed;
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

const request='A bound or estimate for the finite-length scaling exponent of polar codes on erasure channels.';
const strict='A rigorous upper bound for the finite length scaling exponent of polar codes over the binary erasure channel.';
const binary='We prove that the scaling exponent of polar codes on the binary erasure channel is at most 3.48.';
const zh='我们证明二元擦除信道下极化码的标度指数不超过 3.48。';
const numeric='We numerically estimate a scaling exponent of 3.42 for polar codes over the BEC.';
const body=binary.slice(0,-1);
const supported=(...args)=>verify(...args).verdict==='verified';

test('a short quote must retain the whole bound in its source sentence',()=>{
  assert.ok(scope(strict,binary,[body]));
  assert.ok(supported(binary,[body],[binary]));
  for(const tail of [' + 1/n.', ' − 0.01.', ' ± 0.1.', ' \\pm \\epsilon.', ' multiplied by the kernel size.', ' plus a correction term.', ' + O(1/n).',' × log n.']){
    const source=body+tail;
    assert.equal(scope(strict,source,[body]),false,tail);
    assert.equal(supported(binary,[body],[source]),false,tail);
  }
  assert.equal(supported(zh,[zh.slice(0,-1)],[zh.slice(0,-1)+' 加上修正项。']),false);
});

test('changing a decimal assumption or a bound after a quote blocks promotion',()=>{
  const conditional=body+' if the erasure probability is 0.35.';
  assert.ok(supported(conditional,[conditional]));
  assert.equal(supported(conditional.replace('0.35','0.38'),[conditional]),false);
  const shifted='If the erasure probability is 0.35, '+binary;
  assert.ok(supported(shifted,[shifted]));
  assert.equal(supported(shifted.replace('0.35','0.31'),[shifted]),false);
  for(const tail of [' provided that a kernel is random.', ' assuming the standard kernel.', ' under the sparsity assumption.']){
    assert.equal(scope(strict,body+tail,[body]),false,tail);
    assert.equal(supported(binary,[body],[body+tail]),false,tail);
  }
});

test('scope requires a matching channel, direction, result and proof strength',()=>{
 assert.ok(scope(strict,binary));
 assert.ok(scope(request,numeric));
 assert.ok(!scope(strict,numeric));
 for(const change of [
  binary.replace('at most','at least'),binary.replace('binary','q-ary'),
  binary.replace('prove','recall'),binary.replace('prove','plan to prove'),
  binary.replace('scaling exponent','error exponent'),binary.replace('polar codes','linear codes'),
  binary+' An erratum shows an error in this proof.',
  binary+' We found a mistake and the bound no longer holds.',
 ])assert.equal(scope(strict,change,[change.startsWith(binary)?binary:change]),false,change);
 const topic='We investigate the scaling exponent of polar codes on the binary erasure channel.';
 assert.equal(scope('Give the scaling exponent of polar codes over the binary erasure channel.',topic),false);
});

test('a claim must preserve a condition, qualifier, inequality and both languages',()=>{
 assert.ok(supported(binary,[binary],[binary],binary,zh));
 assert.equal(supported(binary,[binary],[binary],binary,zh.replace('3.48','3.38')),false);
 assert.equal(supported(binary.replace('at most','less than'),[binary]),false);
 const conditional=body+' if the kernel is random.';
 assert.ok(supported(conditional,[conditional]));
 assert.equal(supported(conditional.replace('random','deterministic'),[conditional]),false);
 assert.equal(supported(binary,[conditional]),false);
 assert.equal(supported(binary,[body],[conditional]),false);
 assert.equal(supported(binary,[binary],['Under an extra assumption, '+binary]),false);
 assert.equal(supported(zh,[zh.slice(0,-1)],[zh.slice(0,-1)+'，仅当核为随机矩阵时成立。']),false);
 for(const ending of ['/0.95.',' × 10^2.',' + 1/n.','% of a reference value.',' for random kernels only.']){
  assert.equal(supported(binary,[body+ending]),false,ending);
 }
});

test('an explicitly connected construction or rate-gap law has to fit in one cited passage',()=>{
 const method='We construct a new family of polar codes for the binary erasure channel.';
 const answer='For this construction we prove an upper bound of 3.25 on the scaling exponent.';
 const intro='We analyze the finite-length scaling of polar codes over the q-ary erasure channel.';
 const law='We show that for all sufficiently large q, the gap to capacity is at most O(N^{-1/3}), where N is the block length.';
 for(const [anchor,result] of [[method,answer],[intro,law]]){
  const text=anchor+' '+result;
  assert.ok(scope(request,text,[anchor,result]),text);
  assert.equal(scope(request,text,[result]),false);
  assert.equal(scope(request,text,[anchor]),false);
  assert.equal(scope(request,anchor+' A distinct analysis follows. '+result,[anchor,result]),false);
  assert.equal(scope(request,text,[anchor,result],[{id:'a',text:anchor},{id:'b',text:result}]),false);
 }
 assert.equal(scope(strict,intro+' '+law,[intro,law]),false);
 const runtime=law.replace('gap to capacity','execution time');
 assert.equal(scope(request,intro+' '+runtime,[intro,runtime]),false);
});
