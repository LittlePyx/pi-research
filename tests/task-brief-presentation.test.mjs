import test from 'node:test';
import assert from 'node:assert/strict';
import {publishedBriefReading,publishedPaperStatus,taskBriefOverview,taskBriefReading,taskBriefLeads} from '../lib/task-brief-presentation.mjs';
test('a published issue keeps the ordered papers and their original reasons after feedback changes',()=>{
 const edition={records:[
  {paperId:'a',title:'First paper',selected:true,review:{whyReadZh:'保存的推荐理由'}},
  {paperId:'b',title:'Second paper',selected:true,review:null,signalZh:'旧版的推荐依据'},
  {paperId:'c',title:'Discovery lead',selected:false},
 ],currentStates:[{paperId:'a',readingStatus:'read'},{paperId:'b',feedback:'later',snoozed:true}]};
 assert.deepEqual(publishedBriefReading(edition).map(p=>[p.id,p.whyZh]),[['a','保存的推荐理由'],['b','旧版的推荐依据']]);
});
const task={summary:{briefDate:'2026-10-13',model:'evidence-summary',overviewZh:'今天完成核对。'},scope:{problemId:'goal'},records:[{paperId:'a',selected:true,title:'A',signalZh:'Frozen finding',review:{researchProblemId:'goal',whyReadZh:'Frozen reason'}},{paperId:'b',selected:false,title:'B',source:'crossref',review:{verificationStatus:'pending',screeningReason:'Awaiting verification'}}],currentStates:[{paperId:'a',recommended:true,readingStatus:'unread',feedback:null},{paperId:'b',recommended:false,readingStatus:'unread',feedback:null}]};
test('task findings use frozen content; reading eligibility still respects current feedback and goal scope',()=>{
 assert.equal(taskBriefOverview(task).overview,'[1] Frozen finding');assert.equal(taskBriefOverview(task).process,'2026-10-13完成核对。');assert.equal(taskBriefOverview(task).findings[0].text,'Frozen finding');
 assert.equal(taskBriefReading(task,'different'),null);assert.equal(taskBriefReading(task,'goal')[0].whyZh,'Frozen reason');
 assert.deepEqual(taskBriefReading(task,'goal',['a']),[]);
 const changed={...task,currentStates:task.currentStates.map(s=>s.paperId==='a'?{...s,recommended:false}:s)};
 assert.equal(taskBriefOverview(changed).findings[0].text,'Frozen finding');assert.deepEqual(taskBriefReading(changed,'goal'),[]);
 assert.equal(taskBriefLeads(task)[0].qualityStage,'reviewing');
});
test('live paper labels are scoped to a paper and never change the published evidence or order',()=>{
 const papers=publishedBriefReading(task);
 const state={paperId:'a',readingStatus:'unread',saved:false,feedback:null,snoozed:false};
 for(const [changes,zh,en] of [
  [{feedback:'not_relevant'},'已反馈排除','Dismissed'],
  [{feedback:'not_relevant',readingStatus:'mastered'},'已掌握','Mastered'],
  [{readingStatus:'reading',saved:true},'阅读中 · 已收藏','Reading · Saved'],
  [{readingStatus:'read'},'已读','Read'],
  [{readingStatus:'cited'},'已引用','Cited'],
  [{feedback:'relevant'},'已标记相关','Marked relevant'],
  [{snoozed:true},'已推迟阅读','Snoozed'],
  [{},'',''],
 ]){
  const issue={...task,currentStates:[{...state,paperId:'other',snoozed:true},{...state,...changes}]};
  assert.equal(publishedPaperStatus(issue,'a'),zh);
  assert.equal(publishedPaperStatus(issue,'a','en'),en);
  assert.equal(publishedPaperStatus(issue,'missing'),'');
  assert.deepEqual(publishedBriefReading(issue),papers);
 }
});
test('dismissal and snooze never reappear from a historical task snapshot',()=>{
 const excluded={...task,currentStates:task.currentStates.map(s=>({...s,snoozed:true}))};
 assert.deepEqual(taskBriefReading(excluded,'goal'),[]);assert.deepEqual(taskBriefLeads(excluded),[]);assert.deepEqual(taskBriefOverview(excluded).findings,[]);
});
test('goal IDs on the whole task do not assign other papers or unverified records to a question',()=>{
 for(const researchProblemId of ['other','',undefined]){
  const issue={...task,records:[{...task.records[0],review:{researchProblemId}}]};
  assert.deepEqual(taskBriefReading(issue,'goal'),[]);
  assert.equal(taskBriefReading(issue,undefined)[0].id,'a');
  assert.equal(publishedBriefReading(issue)[0].id,'a');
 }
});

test('a saved edition can show its own complete, checked measurement without importing a later result',()=>{
 const review={verificationStatus:'revised',verificationCoverageScore:97,recommended:true,
  contributionZh:'对两种读出进行了比较。',contributionEn:'The readouts were compared.',
  summaryZh:'离共振时，力灵敏度低于参考值 1.8 分贝。',summaryEn:'Off resonance, the force sensitivity is 1.8 dB below the reference.',
  citedMeasurement:true};
 const issue=(r,extra={})=>({records:[{selected:true,paperId:'a',title:'Comparison',review:r,abstractTruncated:false,...extra}],
   currentStates:[{paperId:'a',recommended:true,summaryZh:'今天的 2.6 分贝'}]});
 for(const read of [publishedBriefReading,taskBriefReading]){
   const [p]=read(issue(review));
   assert.equal(p.contributionZh,review.summaryZh);
   assert.equal(p.contributionEn,review.summaryEn);
   for(const partial of [{citedMeasurement:undefined},{verificationStatus:'degraded'},{recommended:false},{verificationRetryable:true}]){
     assert.equal(read(issue({...review,...partial}))[0].contributionZh,review.contributionZh);
   }
   assert.equal(read(issue(review,{abstractTruncated:true}))[0].contributionEn,review.contributionEn);
 }
});
