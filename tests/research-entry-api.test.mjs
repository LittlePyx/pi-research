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
 } finally {await mf.dispose()}
});
