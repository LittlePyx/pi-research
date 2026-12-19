import test from "node:test";
import assert from "node:assert/strict";
import {sanitizeEvidenceVerificationDraft} from "../lib/evidence-verification.ts";

const evidenceById=new Map([
  ['abstract:1','We observed H2O at 4.8σ. The measurement error was 3.1%.'],
  ['abstract:2','This observation did not detect CO2.'],
]);
const options={allowedFields:['summary'],allowedEvidenceIds:new Set(evidenceById.keys()),
  evidenceById,evidenceTexts:[...evidenceById.values()],requireAllFields:true};
const claim={field:'summary',claimExcerpt:'H2O detection at 4.8σ',evidenceId:'abstract:1',verdict:'supported'};
const check=(claimChecks,extra={})=>sanitizeEvidenceVerificationDraft({
  verdict:'verified',coverageScore:100,supportedFields:['summary'],claimChecks,...extra
},options);

test('numbered sources never borrow quotes from another unit or an unnumbered fallback',()=>{
  for(const evidenceId of ['','body:7','title','abstract:2',undefined]){
    const item=check([{...claim,evidenceId,evidenceQuote:'observed H2O'}]);
    assert.equal(item.clean,false,String(evidenceId));
    assert.equal(item.claimChecks[0].grounded,false);
  }
  assert.equal(check([{...claim,evidenceQuote:'a'}]).clean,false);
  assert.equal(check([claim]).clean,true);
  assert.equal(check([{...claim,evidenceQuote:'observed H2O at 4.8σ'}]).clean,true);
});

test('a supported check does not mask an unsupported or unlinked check in the same field',()=>{
  for(const second of [null,{}, {...claim,field:''}, {...claim,claimExcerpt:''},
     {...claim,verdict:'unsupported'}, {...claim,evidenceId:'unknown'},
     {...claim,evidenceQuote:'with extraordinary significance'}]) {
    const value=check([claim,second]);
    assert.equal(value.clean,false,JSON.stringify(second));
    assert.ok(value.gateFailures.length>0);
  }
  assert.equal(check([...Array(40).fill(claim),{...claim,verdict:'unsupported'}]).clean,false);
  assert.equal(check([claim,{...claim,verdict:'qualified'}]).clean,true);
});

test('quoted measurements are bound to the cited unit, including decimal and markup variants',()=>{
  for(const claimExcerpt of ['A 5.8σ detection','4.9 sigma','An error of 31%','An error of 3.1 percentage points']){
    assert.equal(check([{...claim,claimExcerpt}]).clean,false,claimExcerpt);
  }
  assert.equal(check([{...claim,evidenceId:'abstract:2'}]).clean,false);
  for(const claimExcerpt of ['Signal at 4.80 sigma',String.raw`Detection at $4.8\sigma$`,'An error of 3.10 percent','Error 3.1%']){
    assert.equal(check([{...claim,claimExcerpt}]).clean,true,claimExcerpt);
  }
});
