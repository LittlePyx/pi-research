import test from 'node:test';
import assert from 'node:assert/strict';
import {briefSearchWindows} from '../lib/task-brief.ts';
import {emptyReviewSummary} from '../lib/discovery/review-summary.ts';
const work={
 scanMode:'full',
 horizonStats:{
   days:{completed:true,rawCandidates:61,candidates:2,sourceTiming:{admissionExamined:55,admissionEligible:3,internalDelay:91}},
   months:{completed:true,rawCandidates:0,candidates:0},
   years:{completed:false,rawCandidates:0,candidates:0}
 },
 receipts:{days:{total:56,failedQueries:1,rows:[['10.example/secret']]},months:{total:0,failedQueries:0}}
};
test('search counts are bounded to completed windows of this edition and exclude all queue data',()=>{
 const rows=JSON.parse(JSON.stringify(briefSearchWindows(work)));
 assert.deepEqual(rows,[
  {horizon:'days',returned:61,examined:56,eligible:3,retained:2,failedQueries:1},
  {horizon:'months',returned:0,examined:0,retained:0,failedQueries:0}
 ]);
 assert.deepEqual(briefSearchWindows({}),[]);
 assert.equal(briefSearchWindows({...work,scanMode:'fresh_only'}).length,1);
 assert.deepEqual(briefSearchWindows({...work,scanMode:'quality_queue'}),[]);
});
test('a genuine empty return is separate from missing data, deferred screening and service failure',()=>{
 const m={checkedQueries:10,failedQueries:0,admissionExamined:0,newCandidates:0,scanned:0,screened:0};
 assert.equal(emptyReviewSummary(m).code,'empty');
 assert.equal(emptyReviewSummary({...m,qualityContinuation:1}).code,'continuation');
 assert.equal(emptyReviewSummary({...m,failedQueries:1}).code,'source');
 assert.match(emptyReviewSummary({...m,failedQueries:10}).headline,/本轮检索未完成/);
 assert.match(emptyReviewSummary({...m,failedQueries:10},'en').headline,/did not complete/);
 assert.equal(emptyReviewSummary({...m,admissionExamined:undefined}).code,'unknown');
 assert.equal(emptyReviewSummary({...m,awaitingAbstract:2}).code,'abstract');
});
