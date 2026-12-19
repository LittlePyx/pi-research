import {checkFeedbackWithdrawal} from './fixtures/check-feedback-withdrawal.mjs';
import {publishPriorityAlerts} from "../lib/research-notifications.ts";
import {problemSignature} from "../lib/problem-evidence.ts";
import {checkScopeEvidence} from "../lib/recommendation-scope.ts";
import assert from 'node:assert/strict';
import {glob} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {Miniflare} from 'miniflare';

test('Question entry persists an owned idempotent problem and exposes only verified related unread papers', {timeout:60000}, async()=>{
 const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
 for await(const path of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+path});
 const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,
  modules:[{type:'ESModule',path:root+'entry-fixture.js',contents:`import app from './index.js';export default{async fetch(r,e,c){if(new URL(r.url).pathname==='/fixture')return Response.json(await e.DB.batch((await r.json()).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[])))));return app.fetch(r,e,c)}}`},...modules]});
 const owner='question-entry-fixture-owner-001';
 const request=async(path,body,status=200,who=owner)=>{const r=await mf.dispatchFetch('http://localhost'+path,{method:body?'POST':'GET',headers:{cookie:`pi_anonymous_workspace=${who}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const text=await r.text();assert.equal(r.status,status,text.slice(0,1500));return JSON.parse(text)};
 const sql=statements=>request('/fixture',statements);
 const insert=(table,v)=>({sql:`INSERT INTO ${table} (${Object.keys(v).join(',')}) VALUES (${Object.keys(v).map(()=>'?').join(',')})`,values:Object.values(v)});
 try {
  await request('/api/research-entry?spaceId=entry',null,404);
  await sql([insert('research_spaces',{id:'entry',owner_user_id:'anonymous:'+owner,name:'Fixture',member_name:'Fixture'})]);
  assert.deepEqual(await request('/api/research-entry?spaceId=entry'),{goal:null,papers:[]});
  await request('/api/research-entry',{spaceId:'entry',question:'short'},400);
  const body={spaceId:'entry',question:'How does stochastic localization control the spectral gap?',seed:'Unverified starting title',locale:'en'};
  await request('/api/research-entry',body,404,'question-entry-other-owner-002');
  const saveCurrent={sql:"INSERT INTO monitor_query_plans(id,space_id,plan_date,exploration_mode) VALUES ('today','entry',date('now','+8 hours'),'balanced')"};
  const planIds=async()=>(await sql([{sql:"SELECT id FROM monitor_query_plans WHERE space_id='entry' ORDER BY id"}]))[0].results.map(row=>row.id);
  await sql([saveCurrent,{sql:"INSERT INTO monitor_query_plans(id,space_id,plan_date,exploration_mode) VALUES ('yesterday','entry',date('now','+8 hours','-1 day'),'balanced')"}]);
  const first=await request('/api/research-entry',body);
  assert.deepEqual(await planIds(),['yesterday'],'only the current Beijing day changes');
  await sql([saveCurrent]);
  const again=await request('/api/research-entry',body);
  assert.deepEqual(await planIds(),['today','yesterday'],'idempotent retries preserve the rebuilt plan');
  assert.equal(first.created,true);assert.equal(again.created,false);assert.equal(first.goal.id,again.goal.id);assert.deepEqual(first.papers,[]);
  const rows=await sql([{sql:'SELECT status,question,scope,model FROM research_problems'},{sql:'SELECT COUNT(*) n FROM research_tracks'},{sql:'SELECT COUNT(*) n FROM research_track_papers'},{sql:'SELECT COUNT(*) n FROM paper_reading_progress'}]);
  assert.equal(rows[0].results[0].status,'active');assert.equal(rows[0].results[0].question,body.question);assert.match(rows[0].results[0].scope,/unverified.*Unverified starting title/);assert.equal(rows[0].results[0].model,'user-entry-v1');
  assert.deepEqual(rows.slice(1).map(r=>r.results[0].n),[1,0,0]);
  const quote='We use stochastic localization to derive a lower bound on the spectral gap.';
  const abstract=quote+' A synthetic fixture for testing the entry API, without any claim about a real publication.';
  const scopeEvidence=checkScopeEvidence(first.goal.question,[{criterion:1,verdict:'supported',quote,evidenceId:'abstract-1'}],[{id:'abstract-1',text:abstract}]);
  assert.equal(scopeEvidence.passed,true);
  const reports={
    'no-proof':'{}','malformed':'{','not-the-question':JSON.stringify({scopeEvidence:{...scopeEvidence,criteria:['A different question.']}}),
    'no-quote':JSON.stringify({scopeEvidence:{...scopeEvidence,checks:[{}]}}),
    'rejected-question':JSON.stringify({scopeEvidence,problemScopeEvidence:{passed:false}}),
    'stale-question':JSON.stringify({scopeEvidence,problemScopeEvidence:{passed:true,signature:'old',required:1,checks:scopeEvidence.checks}}),
  };
  for(const [id,problem,verified] of [...Object.keys(reports).map(key=>[key,first.goal.id,'verified']),['related',first.goal.id,'verified'],['unrelated','other-question','verified'],['unverified',first.goal.id,'pending'],['read',first.goal.id,'verified'],['ignored',first.goal.id,'verified']])await sql([
   insert('monitored_papers',{id,space_id:'entry',canonical_id:'doi:10.9999/'+id,title:id,authors:'Fixture',venue:'Fixture',url:'https://example.org/'+id,horizon:'years',discovered_at:'2026-09-22T00:00:00Z'}),
   insert('paper_insights',{paper_id:id,space_id:'entry',abstract_text:abstract,verification_json:reports[id]??JSON.stringify({scopeEvidence}),llm_recommended:1,analysis_source:'deepseek',verification_status:verified,research_problem_id:problem,why_read_en:'Linked to the confirmed question',quality_score:reports[id]?99:90}),
  ]);
  await sql([insert('paper_reading_progress',{id:'read-progress',space_id:'entry',paper_id:'read',status:'read'}),insert('paper_feedback',{id:'ignore',space_id:'entry',paper_id:'ignored',feedback:'not_relevant'})]);
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers.map(p=>p.id),['related']);
  // Old approvals can outrank valid papers. Verify more than one batch,
  // including ties, before limiting. Only public card fields may be returned.
  const confirm=async value=>sql([{sql:"UPDATE research_problems SET confirmed_at=? WHERE id=?",values:[value,first.goal.id]}]);
  await confirm(null);
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers,[]);
  await confirm('2026-09-22T00:00:00Z');
  const signature=await problemSignature(first.goal);
  const recordFor=(id,valid)=>{
    const canonicalId='doi:10.9999/'+id;
    const check={...scopeEvidence.checks[0],evidenceId:'doi:10-9999-'+id+':1'};
    const questionCheck=valid?check:{...check,quote:'An unrelated claim from another article.'};
    return [
      insert('monitored_papers',{id,space_id:'entry',canonical_id:canonicalId,title:id,authors:'Fixture',venue:'Fixture',url:'https://example.org/'+id,horizon:'years',discovered_at:'2026-09-22T00:00:00Z'}),
      insert('paper_insights',{paper_id:id,space_id:'entry',abstract_text:abstract,verification_json:JSON.stringify({
        scopeEvidence:{...scopeEvidence,checks:[check]},problemScopeEvidence:{passed:true,signature,required:1,checks:[questionCheck]}
      }),llm_recommended:1,analysis_source:'deepseek',verification_status:'verified',research_problem_id:first.goal.id,
        recommendation_tier:'must_read',proposed_recommendation_tier:'must_read',
        research_decision_en:'Check assumptions.',why_read_en:'Match',quality_score:valid?93:98}),
    ];
  };
  const invalid=Array.from({length:26},(_,i)=>'mismatch-'+i);
  const valid=Array.from({length:6},(_,i)=>'pass-'+i);
  await sql([...invalid.flatMap(id=>recordFor(id,false)),...valid.flatMap(id=>recordFor(id,true))]);
  // The delivery queue and a user's archive have different membership.
  // An unreviewed discovery stays searchable but is not a recommendation.
  const raw='discovery-only';
  await sql([insert('monitored_papers',{id:raw,space_id:'entry',canonical_id:'fixture:'+raw,
    title:raw,authors:'Fixture',venue:'Fixture',url:'https://example.org/fixture',horizon:'years'})]);
  const state=(await request('/api/monitor?spaceId=entry')).monitor;
  const library=await request('/api/library/search?spaceId=entry&filter=all');
  const inbox=await request('/api/library/search?spaceId=entry&filter=inbox');
  assert.equal(state.historyCounts.all,library.total);
  assert.equal(state.historyCounts.inbox,inbox.total);
  assert.ok(library.total>inbox.total && inbox.total>0);
  assert.ok(inbox.papers.some(p=>p.id===valid[0]));
  for(const list of [state.historyPapers,library.papers]) {
    assert.equal(list.find(p=>p.id===raw)?.qualityStage,'discovered');
    assert.equal(list.find(p=>p.id===invalid[0])?.recommendationTier,'browse');
    assert.equal(list.find(p=>p.id===valid[0])?.recommendationTier,'must_read');
  }
  for(const list of [state.papers,inbox.papers]) assert(!list.some(p=>p.id===raw));
  const cards=(await request('/api/research-entry?spaceId=entry')).papers;
  assert.deepEqual(cards.map(p=>p.id),valid.slice(0,5));
  assert.deepEqual(Object.keys(cards[0]).sort(),['id','title','whyEn','whyZh','contributionZh','contributionEn','focusZh','focusEn','checkZh','checkEn'].sort());
  const evidence=async id=>(await request('/api/paper-reading?spaceId=entry&paperId='+id)).paper;
  const adviceFields=['researchProblemId','researchProblemImpactZh','researchProblemImpactEn',
    'researchDecisionZh','researchDecisionEn','problemFitScore','uncertaintyReductionScore','actionabilityScore'];
  for (const id of [valid[0],invalid[0]]) {
    const base='/api/monitor?spaceId=entry&paperId='+id;
    for (const list of [
      (await request(base)).monitor.historyPapers,
      (await request(base+'&view=paper')).monitor.historyPapers,
      (await request('/api/library/search?spaceId=entry&q='+id)).papers
    ]) {
      const paper=list.find(p=>p.id===id);
      assert(paper,'paper remains accessible outside the problem list');
      assert.equal(paper.title,id);
      assert.equal(paper.recommendationTier,id===valid[0]?'must_read':'browse');
      assert.equal(paper.proposedRecommendationTier,paper.recommendationTier);
      assert.deepEqual(adviceFields.filter(field=>Object.hasOwn(paper,field)),[]);
    }
  }
  const priority=async id=>(await request('/api/monitor?spaceId=entry&view=paper&paperId='+id)).monitor.historyPapers.find(row=>row.id===id).recommendationTier;
  const fail=await evidence(invalid[0]),pass=await evidence(valid[0]);
  assert.equal(fail.guidance,undefined);
  assert(!fail.criteria.some(c=>c.forQuestion));
  assert.equal(pass.guidance.decisionEn,'Check assumptions.');
  assert.equal(pass.criteria.filter(c=>c.forQuestion).length,1);
  assert(!JSON.stringify(pass).includes(signature));
  // Notifications are another entry point to the same current decision.
  // The old copy may be stale even when it was true at the time of review.
  const edition=(date,paperIds,status='ready')=>insert('monitor_daily_briefs',{
    id:'edition-'+date,space_id:'entry',brief_date:date,status,paper_ids:JSON.stringify(paperIds)
  });
  const notice=(date,kind='must_read')=>insert('research_notifications',{
    id:'alert-'+date,space_id:'entry',dedupe_key:'must-read:'+date,kind,priority:'high',
    title_zh:'旧标题',title_en:'Old title',body_en:'Old claim',body_zh:'旧评语',created_at:date+' 12:00:00',
  });
  const sendRead=async (id,who=owner,status=200)=>{
    const r=await mf.dispatchFetch('http://localhost/api/notifications',{method:'PATCH',
      headers:{cookie:'pi_anonymous_workspace='+who,'Content-Type':'application/json'},
      body:JSON.stringify({spaceId:'entry',notificationId:id})});
    assert.equal(r.status,status);return r.json();
  };
  const checkNotices=async(ids)=>{
    const full=(await request('/api/monitor?spaceId=entry')).monitor;
    const api=await request('/api/notifications?spaceId=entry');
    assert.deepEqual(full.notifications,api.notifications);
    assert.equal(full.unreadNotificationCount,api.unreadCount);
    assert.equal(api.unreadCount,api.notifications.filter(item=>!item.readAt).length);
    assert(api.notifications.some(item=>item.kind==='route_change'&&item.titleEn==='Old title'));
    const prompts=api.notifications.filter(n=>n.kind==='must_read');
    assert.deepEqual(prompts.map(n=>n.entityId),ids);
    for(const item of prompts) {
      assert.equal(item.bodyZh,item.entityId);
      assert.equal(item.bodyEn,item.entityId);
      assert(!('edition_ids' in item));assert(!('dedupe_key' in item));
      assert(!JSON.stringify(item).includes('旧评语'));
    }
    return prompts;
  };
  await sql([
    edition('2026-09-21',[invalid[0]]),notice('2026-09-21'),
    edition('2026-09-22',[invalid[0],valid[0],valid[0],valid[1]]),notice('2026-09-22'),
    edition('2026-09-23',[valid[2]],'pending'),notice('2026-09-23'),
    notice('2026-09-24'),notice('2026-09-25','route_change'),
  ]);
  assert.equal((await checkNotices([valid[0]]))[0].titleEn,'2 priority papers');
  await request('/api/notifications?spaceId=entry',null,404,'another-test-owner-010010');
  await sendRead('alert-2026-09-22','another-test-owner-010010',404);
  assert.equal((await checkNotices([valid[0]]))[0].readAt,null);
  // A wrong-typed bulk flag cannot acknowledge an entire space.
  for(const bad of [{readAll:'false'},{readAll:true,notificationId:'alert-2026-09-25'},{notificationId:42},{spaceId:3},
    {readAll:true,notificationIds:[]},{readAll:true,notificationIds:null},{readAll:true,notificationIds:[42]},
    {readAll:true,notificationIds:['']},{readAll:true,notificationIds:'all'},{notificationId:'a',notificationIds:['a']}]){
    const response=await mf.dispatchFetch('http://localhost/api/notifications',{method:'PATCH',
      headers:{cookie:`pi_anonymous_workspace=${owner}`,'Content-Type':'application/json'},
      body:JSON.stringify({spaceId:'entry',...bad})});
    assert.equal(response.status,400);
    await response.text();
  }
  // A large run of newer, ineligible alerts may not hide the one valid paper.
  await sql(Array.from({length:42},(_,i)=>notice(new Date(Date.UTC(2026,9,i+1)).toISOString().slice(0,10))));
  assert.equal((await checkNotices([valid[0]]))[0].readAt,null);
  const same=await sendRead('alert-2026-09-25');
  assert.deepEqual(same.notifications.filter(n=>n.kind==='must_read').map(n=>n.entityId),[valid[0]]);
  await request('/api/feedback',{spaceId:'entry',paperId:valid[0],kind:'not_relevant',value:true});
  await checkNotices([valid[1]]);
  await request('/api/feedback',{spaceId:'entry',paperId:valid[0],kind:'not_relevant',value:false});
  await checkNotices([valid[0]]);
  await confirm(null);
  assert.equal(await priority(valid[0]),'browse');
  await checkNotices([]);
  const unconfirmed=await evidence(valid[0]);
  assert.equal(unconfirmed.guidance,undefined);
  assert(!unconfirmed.criteria.some(c=>c.forQuestion));
  await confirm('2026-09-22T00:00:00Z');
  assert.equal(await priority(valid[0]),'must_read');
  await checkNotices([valid[0]]);
  await sql([{sql:"UPDATE research_tracks SET monitoring_status='paused' WHERE id=?",values:[first.goal.trackId]}]);
  assert.equal(await priority(valid[0]),'browse');
  await checkNotices([]);
  assert.equal((await evidence(valid[0])).guidance,undefined);
  await sql([{sql:"UPDATE research_tracks SET monitoring_status='active' WHERE id=?",values:[first.goal.trackId]}]);
  assert.equal(await priority(valid[0]),'must_read');
  await checkNotices([valid[0]]);
  await sql([{sql:"UPDATE research_problems SET question=question||' Also require a specific measurement.' WHERE id=?",values:[first.goal.id]}]);
  assert.equal(await priority(valid[0]),'browse');
  await checkNotices([]);
  assert.equal((await evidence(valid[0])).guidance,undefined);
  await sql([{sql:"UPDATE research_problems SET question=? WHERE id=?",values:[first.goal.question,first.goal.id]}]);
  assert.equal(await priority(valid[0]),'must_read');
  await checkNotices([valid[0]]);
  const handled=await sendRead('alert-2026-09-22');
  assert.equal(handled.unreadCount,0);
  assert.ok(handled.notifications.find(item=>item.entityId===valid[0])?.readAt);
  // A new batch on the same day must not inherit the reader's earlier
  // receipt. Test the published SQL on the same D1 database as the app.
  const alertsDb={prepare:statement=>({bind:(...values)=>({run:()=>sql([{sql:statement,values}])})})};
  const date='2026-09-26';
  await sql([edition(date,[valid[2],invalid[1]])]);
  await publishPriorityAlerts(alertsDb,'entry',date,[valid[2],invalid[1],valid[2]]);
  const early=(await checkNotices([valid[2],valid[0]]))[0];
  assert.equal(early.readAt,null);
  assert.equal(early.paperIds,undefined);
  await sendRead(early.id);
  await sql([{sql:'UPDATE monitor_daily_briefs SET paper_ids=? WHERE space_id=? AND brief_date=?',
    values:[JSON.stringify([valid[2],valid[3],invalid[1]]),'entry',date]}]);
  await publishPriorityAlerts(alertsDb,'entry',date,[valid[2],valid[3],valid[4]]);
  // This "mark all" was launched from the earlier page. Even a retry of it
  // after the second scan may only acknowledge the previously visible item.
  const bulk=await mf.dispatchFetch('http://localhost/api/notifications',{method:'PATCH',
    headers:{cookie:`pi_anonymous_workspace=${owner}`,'Content-Type':'application/json'},
    body:JSON.stringify({spaceId:'entry',readAll:true,notificationIds:[early.id]})});
  assert.equal(bulk.status,200);
  const result=await bulk.json();
  assert.deepEqual(result.notifications.filter(n=>!n.readAt).map(n=>n.entityId),[valid[3]]);
  const updated=await checkNotices([valid[3],valid[2],valid[0]]);
  assert.equal(updated[1].id,early.id);
  assert.ok(updated[1].readAt);
  await publishPriorityAlerts(alertsDb,'entry',date,[valid[2],valid[3]]);
  assert.equal((await checkNotices([valid[3],valid[2],valid[0]]))[0].id,updated[0].id);
  assert.equal((await sendRead(updated[0].id)).unreadCount,0);
  const archived=await sql([{sql:"SELECT title_en,body_zh,read_at FROM research_notifications WHERE id='alert-2026-09-21'"}]);
  assert.deepEqual(archived[0].results,[{title_en:'Old title',body_zh:'旧评语',read_at:null}]);
  const stored=await sql([{sql:"SELECT recommendation_tier, research_decision_en FROM paper_insights WHERE paper_id=?",values:[invalid[0]]}]);
  assert.deepEqual(stored[0].results,[{recommendation_tier:'must_read',research_decision_en:'Check assumptions.'}]);
  await sql([{sql:"UPDATE paper_insights SET llm_recommended=0 WHERE paper_id LIKE 'pass-%' OR paper_id LIKE 'mismatch-%'"}]);
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers.map(p=>p.id),['related']);
  // Exercise the real feedback and library handlers; no direct DB writes stand
  // in for user actions and no model is called by these isolated requests.
  await request('/api/feedback',{spaceId:'entry',paperId:'related',kind:'not_relevant',value:true});
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers,[]);
  await request('/api/feedback',{spaceId:'entry',paperId:'related',kind:'not_relevant',value:false});
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers.map(p=>p.id),['related']);
  await request('/api/feedback',{spaceId:'entry',paperId:'related',kind:'save',value:true});
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers.map(p=>p.id),['related'],'saving is not reading');
  const reading=await mf.dispatchFetch('http://localhost/api/library',{method:'PATCH',headers:{cookie:`pi_anonymous_workspace=${owner}`,'Content-Type':'application/json'},body:JSON.stringify({spaceId:'entry',paperId:'related',status:'read',note:'Isolated reading note; not a real evaluation.'})});
  assert.equal(reading.status,200,await reading.text());
  assert.deepEqual((await request('/api/research-entry?spaceId=entry')).papers,[]);
  assert.equal((await sql([{sql:"SELECT note FROM paper_reading_progress WHERE paper_id='related'"}]))[0].results[0].note,'Isolated reading note; not a real evaluation.');
  const newer=await request('/api/research-entry',{...body,question:'Which assumptions connect concentration to isoperimetric bounds?'});
  assert.notEqual(newer.goal.id,first.goal.id);
  assert.equal((await request('/api/research-entry',body)).goal.id,first.goal.id,'retry returns requested goal, never another recent goal');
  assert.equal((await request('/api/research-entry?spaceId=entry&goalId='+first.goal.id)).goal.id,first.goal.id);
  // The route editor updates model provenance even while retaining an active
  // user question. Its durable entry identity must still be readable.
  await sql([{sql:'UPDATE research_problems SET model=? WHERE id=?',values:['route-editor-model',newer.goal.id]}]);
  assert.equal((await request('/api/research-entry?spaceId=entry')).goal.id,newer.goal.id);
  assert.equal((await request('/api/research-entry',{...body,question:newer.goal.question})).goal.id,newer.goal.id);
  await request('/api/research-entry?spaceId=entry&goalId=missing',null,404);
  await sql([insert('research_spaces',{id:'other-entry',owner_user_id:'anonymous:'+owner,name:'Other',member_name:'Fixture'})]);
  await request('/api/research-entry?spaceId=other-entry&goalId='+first.goal.id,null,404);
  await sql([{sql:"CREATE TRIGGER suppress_entry_test BEFORE INSERT ON research_problems WHEN NEW.question='A question whose insertion cannot be verified?' BEGIN SELECT RAISE(IGNORE); END"}]);
  await request('/api/research-entry',{...body,question:'A question whose insertion cannot be verified?'},503);
  // Removing a question keeps research material, persists across refresh and is idempotent.
  const remove=async(who=owner,spaceId='entry',goalId=newer.goal.id)=>{
   const response=await mf.dispatchFetch('http://localhost/api/research-entry',{method:'DELETE',headers:{cookie:`pi_anonymous_workspace=${who}`,'Content-Type':'application/json'},body:JSON.stringify({spaceId,goalId})});return {status:response.status,body:await response.json()};
  };
  assert.equal((await remove('question-entry-other-owner-002')).status,404);
  assert.equal((await remove(owner,'other-entry')).status,404);
  assert.equal((await remove()).body.removed,true);assert.equal((await remove()).status,200);
  assert.deepEqual(await request('/api/research-entry?spaceId=entry'),{goal:null,papers:[]},'do not resurrect an older question');
  assert.deepEqual(await request('/api/research-entry?spaceId=entry&goalId='+newer.goal.id,null,410),{removedGoalId:newer.goal.id});
  await request('/api/research-entry?spaceId=other-entry&goalId='+newer.goal.id,null,404);
  const kept=await sql([{sql:'SELECT status FROM research_problems WHERE id=?',values:[newer.goal.id]},{sql:'SELECT monitoring_status FROM research_tracks WHERE id=?',values:[newer.goal.trackId]},{sql:"SELECT note FROM paper_reading_progress WHERE paper_id='related'"},{sql:"SELECT saved FROM paper_feedback WHERE paper_id='related'"}]);
  assert.equal(kept[0].results[0].status,'paused');assert.equal(kept[1].results[0].monitoring_status,'paused');assert.match(kept[2].results[0].note,/Isolated reading note/);assert.equal(kept[3].results[0].saved,1);
  const restored=await request('/api/research-entry',{...body,question:newer.goal.question});
  assert.equal(restored.goal.status,'active');assert.equal((await request('/api/research-entry?spaceId=entry')).goal.id,newer.goal.id);
  const fresh=await request('/api/research-entry',{...body,question:'A later question after restoring a removed question?'});
  assert.equal((await request('/api/research-entry?spaceId=entry')).goal.id,fresh.goal.id);
  await sql([{sql:"UPDATE research_tracks SET monitoring_status='paused' WHERE id=?",values:[first.goal.trackId]}]);
  await request('/api/research-entry',body,409);
  assert.equal((await sql([{sql:'SELECT monitoring_status FROM research_tracks WHERE id=?',values:[first.goal.trackId]}]))[0].results[0].monitoring_status,'paused');
  const question = 'How is entanglement distributed in real communication networks?';
  const design = {title:'Entanglement distribution', question, reason:'Matches an interest in network experiments.',
    firstStep:'Compare photon and memory experiments in two selected papers.', queries:['entanglement distribution networks']};
  const guided = await request('/api/research-entry', {spaceId:'entry', locale:'en', question, design});
  const [saved] = await sql([{sql:'SELECT t.summary_en, p.objective, p.success_criteria FROM research_tracks t JOIN research_problems p ON p.track_id=t.id WHERE p.id=?', values:[guided.goal.id]}]);
  assert.equal(saved.results[0].summary_en, question);
  assert.equal(saved.results[0].objective, design.firstStep);
  assert.match(saved.results[0].success_criteria, /relevant findings/);
  await checkFeedbackWithdrawal({request,insert,sql});
 } finally {await mf.dispose()}
});
