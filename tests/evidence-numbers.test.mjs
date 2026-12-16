import test from 'node:test';
import assert from 'node:assert/strict';
import {splitsNumber} from '../lib/discovery/evidence-numbers.ts';
import {sanitizeEvidenceVerificationDraft} from '../lib/evidence-verification.ts';
import {checkScopeEvidence,evidenceCriteria} from '../lib/recommendation-scope.ts';

test('a quotation cannot split the magnitude, sign, exponent, fraction or percent of a result',()=>{
 for(const value of ['2.91','2,91','145','−3.52','-1.5','1e-5','1E+15','2.5e−12','10⁻⁴','3.4%','0.25 ‰','1/3',
  '3.4 × 10^2',String.raw`1.2 \times 10^{-5}`,'1.5 × 10⁻³']){
  const text='We infer a value of '+value+' for this object.';
  for(let n=1;n<value.length;n++){
   const a=value.slice(0,n),b=value.slice(n);
   if(/\d/.test(a))assert.ok(splitsNumber(text,'a value of '+a),value+' cut after '+a);
   if(/\d/.test(b))assert.ok(splitsNumber(text,b+' for this object'),value+' cut before '+b);
  }
  assert.equal(splitsNumber(text,'a value of '+value),false,value);
  assert.equal(splitsNumber(text,value+' for this object'),false,value);
 }
 assert.ok(splitsNumber('The limit is 2. The limit is 2.91 here.','The limit is 2'));
});

test('ordinary terminal punctuation and separate quantities are valid quotation boundaries',()=>{
 for(const [source,quote]of [
  ['The limit is 2. The next value is 3.','The limit is 2'],
  ['The limit is 2.91. The next value is 3.','2.91.'],
  ['The limit is 2, followed by a value of 3.','The limit is 2,'],
  ['我们得到上界 3.48。下一组的界为 3.50。','我们得到上界 3.48'],
  ['We used a Q-10 reference cell.','10 reference cell.'],
  ['Three trials, 2 of which were independent.','2 of which were independent'],
  [String.raw`We have $\mu \le 3.48$.`,String.raw`\mu \le 3.48`],
 ])assert.equal(splitsNumber(source,quote),false,quote);
});

test('a cited unit must contain the complete number both in scope and in the final claim audit',()=>{
 const quote='We prove that the scaling exponent of polar codes on the binary erasure channel is at most 3.48';
 const target='A rigorous upper bound for the finite length scaling exponent of polar codes over the binary erasure channel.';
 for(const tail of ['.','1.','0.','e-5.','%.',' × 10^2.','/4.']){
  const source=quote+tail,expected=tail==='.';
  const checks=evidenceCriteria(target,true).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:'unit',quote}));
  assert.ok(checks.length>0);
  assert.equal(checkScopeEvidence(target,checks,[{id:'unit',text:source}],'Polar codes',true).passed,expected,source);
  const audit=sanitizeEvidenceVerificationDraft({verdict:'verified',coverageScore:100,supportedFields:['summary'],
   claimChecks:[{field:'summary',claimExcerpt:quote,verdict:'supported',evidenceId:'unit',evidenceQuote:quote}]},
   {allowedFields:['summary'],requiredFields:['summary'],requireAllFields:true,evidenceById:new Map([['unit',source]]),
    evidenceTexts:[source],allowedEvidenceIds:new Set(['unit']),factDraft:{summaryEn:quote}});
  assert.equal(audit.verdict==='verified',expected,source);
 }
});
