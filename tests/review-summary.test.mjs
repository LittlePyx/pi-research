import { discoveryAdmission, promisingTitle } from '../lib/discovery/admission.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { discoveryReceipts,parseReceipts,parseDispositions,reviewEvidenceCounts,projectDiscoveryAudit } from '../lib/discovery/receipts.ts';
import { emptyReviewSummary } from '../lib/discovery/review-summary.ts';

test('partial discovery stays visible after screening without blaming evidence that was never reviewed',()=>{
 const sample={screened:41,deepReviewed:0,checked:0,delayedPassages:2,checkedQueries:35,failedQueries:30};
 const partial=emptyReviewSummary(sample);
 assert.equal(partial.code,'screened');
 assert.match(partial.detail,/初筛后暂无论文进入深评.*补充正文.*35 条来源查询中有 30 条未完成/);
 assert.doesNotMatch(partial.detail,/证据不足|未通过核验/);
 assert.match(emptyReviewSummary(sample,'en').detail,/30 of 35/);
 assert.match(emptyReviewSummary({...sample,verificationPending:2}).detail,/核验.*检索覆盖有限/);
 assert.match(emptyReviewSummary({...sample,delayedPassages:0,deepReviewed:3,scopeFailed:1,verificationFailed:1}).detail,/直接证据.*检索覆盖有限/);
 assert.doesNotMatch(emptyReviewSummary({...sample,failedQueries:0}).detail,/检索覆盖有限/);
 assert.doesNotMatch(emptyReviewSummary({...sample,qualityContinuation:1}).detail,/来源查询/);
 assert.doesNotMatch(emptyReviewSummary({...sample,checkedQueries:undefined}).detail,/来源查询/);
});

test('captured summaries keep explicit zero and distinguish missing evidence from a content decision',()=>{
 const metrics={reviewed:7,deepReviewed:0,screened:3,checked:0,scanned:20};
 assert.equal(emptyReviewSummary(metrics).code,'screened');
 assert.match(emptyReviewSummary(metrics).counts,/深评 0 篇/);
 assert.equal(emptyReviewSummary({...metrics,awaitingAbstract:2,delayedAbstract:1}).code,'abstract');
 assert.match(emptyReviewSummary({...metrics,awaitingAbstract:2,delayedAbstract:1}).detail,/1 篇.*重试/);
 assert.equal(emptyReviewSummary({...metrics,verificationPending:1,verificationFailed:2}).code,'pending');
 assert.match(emptyReviewSummary({...metrics,scopeFailed:1,verificationFailed:2},'en').detail,/criteria/);
 assert.match(emptyReviewSummary({...metrics,scopeFailed:1,verificationFailed:1,delayedPassages:1},'zh').detail,/暂未取得补充正文/);
 assert.doesNotMatch(emptyReviewSummary({...metrics,scopeFailed:1,verificationFailed:1,delayedPassages:0},'zh').detail,/暂未取得/);
 assert.equal(emptyReviewSummary({failedQueries:2,checkedQueries:3}).code,'source');
 assert.equal(emptyReviewSummary({admissionEligible:0,admissionExamined:65}).code,'scope');
 assert.equal(emptyReviewSummary({qualityContinuation:1}).code,'continuation');
 assert.equal(emptyReviewSummary({}).code,'unknown');
 assert.equal(emptyReviewSummary({screened:0,deepReviewed:0,deepDeferred:1}).code,'deferred');
 assert.equal(emptyReviewSummary({recommended:1}).code,'library');
});
test('a receipt links merged identifiers, preserves earlier stages and excludes raw review/source data',()=>{
 const base={title:'secret-title',source:'crossref',url:'https://arxiv.org/abs/2412.01234',abstractText:'secret-abstract',
   provenance:[{sourceKey:'crossref:topic'},{sourceKey:'arxiv:topic'}]};
 const rows=[1,2,3].map(n=>({...base,doi:'10.1234/article.'+n,canonicalId:'doi:10.1234/article.'+n}));
 const key=rows[0].canonicalId;
 const receipt=discoveryReceipts(rows,rows.slice(0,2),[rows[0]]);
 const work={
  receipts:parseReceipts({years:receipt}),abstractChecks:[{id:key,ready:true,attempts:[{source:'datacite',outcome:'found'}]}],
  priorScreenIds:['early',key],screens:[{canonicalId:key,qualityScore:81,relevanceScore:84,screeningReason:'secret-response'}],
  scopeOutcomes:parseDispositions([{key,status:'scope_failed'}]),scopeSources:[{canonicalId:key,status:'ready',units:[{text:'secret-passage'}]}],
  discoveredCandidateIds:[key],currentCandidateIds:[key],deepCompletedIds:[key],deepDeferredIds:[],verificationIds:[key],verificationCompletedIds:[key],
 };
 const trace=projectDiscoveryAudit(work);
 assert.doesNotMatch(JSON.stringify(trace),/secret/);
 assert.deepEqual(trace.records[0].rows.map(r=>r.stage),['selected','overflow','outside']);
 assert.deepEqual(trace.records[0].rows[0].sources,['crossref','arxiv']);
 assert.equal(trace.records[0].rows[0].arxiv,'2412.01234');
 assert.equal(trace.candidates[0].outcome,'scope_failed');
 assert.equal(trace.counts.screened,2);
 assert.equal(trace.counts.checked,1);
 assert.equal(trace.counts.scopeFailed,1);
 assert.equal(trace.counts.originalPassages,1);
 assert.equal(reviewEvidenceCounts({...work,abstractChecks:[{id:key,ready:false,attempts:[{source:'arxiv',outcome:'timeout'}]}]}).delayedAbstract,1);
});
test('bounded discovery records explicitly signal an incomplete history',()=>{
 const items=Array.from({length:800},(_,i)=>({source:'other',doi:null,abstractText:'',url:'',provenance:[],canonicalId:'title:'+i}));
 const result=discoveryReceipts(items,items,items.slice(-1));
 assert.equal(result.truncated,true);
 assert.equal(result.total,800);
 assert.equal(result.rows[0][5],'title:799');
 assert.equal(parseReceipts({years:result}).years.rows.length,450);
 assert.deepEqual(parseReceipts(null),{});
});

test('a withdrawal flag blocks early review and late recovered abstracts without hiding the reason',()=>{
 const scope="exoplanet transmission spectrum";
 const rule=[{subject:["exoplanet"],focus:["transmission spectrum"]}];
 const allowed=discoveryAdmission("Exoplanets",scope,[scope],rule);
 const title="An exoplanet transmission spectrum with JWST";
 const record={canonicalId:"doi:10.1000/withdrawn",doi:"10.1000/withdrawn",url:"",source:"crossref",title,abstractText:"",provenance:[]};
 assert.equal(allowed({...record,title:"WITHDRAWN: "+title}),false);
 assert.equal(promisingTitle("WITHDRAWN: "+title,[scope],rule),false);
 assert.equal(allowed({...record,abstractText:"We cite a withdrawn preprint in this analysis of the exoplanet transmission spectrum."}),true);
 const held={...record,abstractText:"This paper has been withdrawn. We had analyzed an exoplanet transmission spectrum."};
 assert.equal(allowed(held),false);
 const receipt=discoveryReceipts([held],[],[]);
 const work={receipts:parseReceipts({days:receipt,months:receipt}),screens:[],verificationCompletedIds:[],deepCompletedIds:[]};
 const counts=reviewEvidenceCounts(work);
 assert.equal(counts.admissionEligible,0);
 assert.equal(counts.admissionHeld,1);
 assert.equal(counts.publicationHeld,0);
 assert.equal(counts.checked,0);
 assert.equal(work.receipts.days.rows[0][3],"publication_hold");
 assert.match(emptyReviewSummary(counts,"zh").detail,/送审前排除/);
 assert.match(emptyReviewSummary(counts,"en").detail,/before screening/);
});
