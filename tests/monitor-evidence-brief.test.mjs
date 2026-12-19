import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {compareBulletinReviews,recentInEdition} from '../lib/bulletin-freshness.ts';
import {emptyReviewSummary} from '../lib/discovery/review-summary.ts';
const source=readFileSync(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
const ast=ts.createSourceFile('monitor.ts',source,ts.ScriptTarget.Latest,true);
const fn=ast.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='generateDailyBrief');assert.ok(fn);
const code=ts.transpileModule(fn.getText(ast),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;

test('persisted evidence briefs never shift a later paper finding into an earlier empty citation slot',async()=>{
 let saved,captured;
 const generate=new Function('emptyReviewSummary','compareBulletinReviews','recentInEdition','shanghaiDateKey','isPublishedRecommendation','selectDiverseItems','prepareTaskBriefCapture','saveDailyBrief',code+';return generateDailyBrief')(emptyReviewSummary,compareBulletinReviews,recentInEdition,()=> '2026-10-16',()=>true,reviews=>reviews,async(_db,_space,_job,_description,summary,_candidates,_reviews,ids)=>{captured={summary,ids};return null},async(_db,input)=>{saved=input});
 const blank={canonicalId:'a',recommendationTier:'must_read',relevanceScore:99,contributionZh:'',contributionEn:'',summaryZh:'',summaryEn:'',whyReadZh:'',whyReadEn:'',readingFocusZh:'',readingFocusEn:''};
 const reviews=[blank,{...blank,canonicalId:'b',contributionZh:'B 的真实贡献',contributionEn:'Actual B contribution',readingFocusZh:'核对 B 的条件',readingFocusEn:'Check B assumptions'}];
 const db={prepare:()=>({bind:()=>({all:async()=>({results:[{id:'paper-a',canonical_id:'a'},{id:'paper-b',canonical_id:'b'}]})})})};
 await generate(db,{id:'s',description:'Real research question'},'owner','job',reviews.map(r=>({canonicalId:r.canonicalId,horizon:'years'})),reviews,{scanned:2,reviewed:2,recommended:2},new Date('2026-10-16'),'unused',true);
 assert.deepEqual(saved.paperIds,['paper-a','paper-b']);assert.deepEqual(saved.signalsZh,['','B 的真实贡献']);assert.deepEqual(saved.signalsEn,['','Actual B contribution']);assert.deepEqual(saved.readingPlanZh,['','核对 B 的条件']);assert.deepEqual(saved.readingPlanEn,['','Check B assumptions']);assert.deepEqual(captured.ids,['a','b']);assert.equal(captured.summary,saved);
});

test('a failed enhancement waits for the saved edition and returns only published priorities',async()=>{
 const cases=[
   {failure:'offline enhancement',calls:1},
   {failure:'Daily brief analysis budget reached',calls:0,full:true},
   {failure:'insufficient_balance',calls:1,stop:true},
 ];
 for(const {failure,calls,full,stop} of cases) {
   const saved=[],warnings=[],counts=[],order=[];
   let attempts=0;
   const hooks={
     emptyReviewSummary,compareBulletinReviews,recentInEdition,
     shanghaiDateKey:()=> '2026-10-16',
     isPublishedRecommendation:r=>r.published,selectDiverseItems:rows=>rows,
     prepareTaskBriefCapture:async()=>null,
     saveDailyBrief:async(_,record)=>{
       await new Promise(done=>setImmediate(done));
       saved.push(record);
       order.push('saved');
     },
     usageCount:async(_,scope)=>{counts.push(scope);return full&&scope==='monitor-space:s'?5:0},
     developmentAnalysisUnbounded:()=>false,
     MONITOR_WORKSPACE_DAILY_ANALYSIS_LIMIT:10,MONITOR_GLOBAL_DAILY_ANALYSIS_LIMIT:20,
     MONITOR_SPACE_DAILY_ANALYSIS_LIMIT:5,MONITOR_MODEL:'offline',
     fetch:()=>{throw Error('unexpected external request')},
     deepSeekFetch:async()=>{attempts++;throw Error(failure)},
     modelFailureCode:e=>e.message,
     monitorErrorCode:()=> 'unavailable',
     recordReliabilityEvent:async(_,event)=>{warnings.push(event);order.push('reported')},
   };
   const generate=new Function(...Object.keys(hooks),code+';return generateDailyBrief')(...Object.values(hooks));
   const fixture={published:true,relevanceScore:90,contributionEn:'Verified sentence.',recommendationTier:'must_read'};
   const rows=[{...fixture,canonicalId:'kept',relevanceScore:99},
     {...fixture,canonicalId:'regular',recommendationTier:'browse'},
     {...fixture,canonicalId:'held',published:false}];
   const candidates=rows.map(r=>({canonicalId:r.canonicalId,horizon:'years',abstractText:'A saved abstract.'}));
   const records=rows.map(r=>({canonical_id:r.canonicalId,id:'paper-'+r.canonicalId}));
   const db={prepare:()=>({bind:()=>({all:async()=>({results:records})})})};
   const result=generate(db,{id:'s',name:'Local',description:'Check the original conditions.'},
     'anonymous:fixture','j',candidates,rows,{scanned:3,reviewed:3,recommended:2},new Date('2026-10-16'),'offline');
   if(stop){
     await assert.rejects(result,/insufficient_balance/);
     assert.deepEqual(order,[]);
   } else {
     assert.deepEqual(await result,['paper-kept']);
     assert.deepEqual(order,['saved','reported']);
     assert.equal(saved[0].status,'ready');
     assert.equal(saved[0].model,'evidence-summary');
     assert.equal(saved[0].error,failure);
     assert.deepEqual(saved[0].paperIds,['paper-kept','paper-regular']);
     assert.equal(warnings[0].kind,'daily_brief_enhancement_unavailable');
   }
   assert.equal(attempts,calls);
   assert.deepEqual(counts,['monitor:global','monitor-workspace:fixture','monitor-space:s']);
 }
});
