import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync } from 'node:fs';

const source=readFileSync(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
const slice=source.slice(source.indexOf('    const continueAfterFreshLane ='),source.indexOf('      work.freshLaneReviewedIds = Array.from',source.indexOf('    const continueAfterFreshLane =')));
const code=ts.transpileModule(slice+'return "durable"; };',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
async function exercise({published=false,spare=true,mode='full',already=false}={}) {
  const work={scanMode:mode,freshLaneExtraBatch:already,deepIds:['old'],deepCompletedIds:['old'],evidenceExcludedIds:['bad'],deepDeferredIds:[],
    screens:['old','bad','good','thin','weak'].map(canonicalId=>({canonicalId})),currentCandidateIds:[]};
  const stages=[];
  const deps={work,database:{},space:{id:'space'},job:{trigger_source:'manual'},user:{userId:'reader'},
    loadPersistedReviews:async()=>[{}],isPublishedRecommendation:()=>published,
    isPrimaryDeepCandidate:s=>s.canonicalId!=='weak',pendingCandidateQueue:async(_db,_space,ids)=>ids.map(canonicalId=>({canonicalId})),
    candidateHasReviewableEvidence:c=>c.canonicalId!=='thin',chooseBudgetedDeepCandidateIds:c=>c.map(x=>x.canonicalId),
    FRESH_LANE_DEEP_REVIEW_LIMIT:2,MONITOR_MINIMUM_NEW_SCAN_ANALYSIS_CALLS:16,
    readMonitorAnalysisBudget:async(_db,_user,_space,required)=>{assert.equal(required,19);return {available:spare}},
    setStage:async(...args)=>stages.push(args),readOwnedState:async()=>({})};
  await new Function(...Object.keys(deps),code+';return continueAfterFreshLane()')(...Object.values(deps));
  return {work,stages};
}
test('a cold full scan checks remaining screened, evidence-ready papers before broad discovery when there is spare budget',async()=>{
  const {work,stages}=await exercise();assert.deepEqual(work.deepIds,['old','good']);assert.ok(work.freshLaneExtraBatch);
  assert.equal(stages[0][0],'deep_reviewing');assert.equal(stages[0].at(-1),true);
  for(const options of [{published:true},{spare:false},{mode:'fresh_only'},{already:true}]){
    assert.deepEqual((await exercise(options)).stages,[]);
  }
});