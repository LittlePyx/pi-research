import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {groundedGraphRelevance} from '../lib/graph-task.ts';
import {AUTOMATIC_ROUTE_CONFIRMATION_CONFIDENCE,routeReviewCurrentSql,routeReviewEligibleSql,routeReviewQuestion,routeMaintenanceLane} from '../lib/research-maintenance-policy.ts';
import {scheduledRouteTaskOrder} from '../lib/monitor-scheduler.mjs';
const source=readFileSync(new URL('../lib/research-maintenance.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('export ','');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const abstract='This paper derives explicit bounds for Gaussian entropy under stated regularity assumptions. The result concerns comparison of random variables and gives a constructive method.';
function fixture() {
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE research_spaces(id TEXT PRIMARY KEY,owner_user_id TEXT);
  CREATE TABLE monitor_runs(space_id TEXT,automation_paused_at TEXT,last_user_activity_at TEXT);
  CREATE TABLE monitored_papers(id TEXT PRIMARY KEY,space_id TEXT,canonical_id TEXT,doi TEXT,title TEXT,discovered_at TEXT);
  CREATE TABLE paper_insights(paper_id TEXT,space_id TEXT,abstract_text TEXT,ever_recommended INTEGER);
  CREATE TABLE research_tracks(id TEXT PRIMARY KEY,space_id TEXT,title_en TEXT,title_zh TEXT,position INTEGER,monitoring_status TEXT);
  CREATE TABLE research_track_papers(track_id TEXT,space_id TEXT,canonical_id TEXT,curation_status TEXT);
  CREATE TABLE paper_feedback(paper_id TEXT,space_id TEXT,feedback TEXT);
  CREATE TABLE research_route_library(track_id TEXT,paper_id TEXT,status TEXT);
  CREATE TABLE library_graph_checks(paper_id TEXT PRIMARY KEY,space_id TEXT,retry_at INTEGER,lease_until INTEGER);
  `);
  db.exec(readFileSync(new URL('../drizzle/0064_watery_veda.sql',import.meta.url),'utf8'));
  const database={prepare(sql){let args=[];return {bind(...v){args=v;return this;},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};}};}};
  const context=vm.createContext({crypto,Date,JSON,console,automaticRouteWorkSql:"ep.status='pending' AND ep.confidence>=90",AUTOMATIC_ROUTE_CONFIRMATION_CONFIDENCE,routeReviewCurrentSql,routeReviewEligibleSql,routeReviewQuestion,routeMaintenanceLane,groundedGraphRelevance,
    refreshLibraryGraph:async(_db,space,p)=>{db.prepare('INSERT OR REPLACE INTO library_graph_checks VALUES(?,?,0,0,?)').run(p.id,space,Date.now()+604800000);return {status:'ready',relations:2};}});
  vm.runInContext(compiled,context);
  function addSpace(id,paused=false,inactive=false) {
    db.prepare('INSERT INTO research_spaces VALUES(?,?)').run(id,'anonymous:'+id);
    db.prepare("INSERT INTO monitor_runs VALUES(?,?,datetime('now',?))").run(id,paused?'paused':null,inactive?'-8 days':'-1 hour');
    db.prepare("INSERT INTO research_tracks VALUES(?,?, 'Gaussian entropy', '高斯熵',0,'active')").run('t'+id,id);
    for(let n=0;n<6;n++){db.prepare("INSERT INTO monitored_papers VALUES(?,?,?,?,?,datetime('now'))").run(id+n,id,'doi:'+id+n,'doi-'+n,'Paper '+n);db.prepare('INSERT INTO paper_insights VALUES(?,?,?,0)').run(id+n,id,abstract);}
  }
  const review=async input=>input.canonicalIds.map(canonicalId=>({canonicalId,relevance:'direct',quote:abstract.slice(0,91),reasonZh:'对象与条件相关',reasonEn:'Objects and conditions match',limitationZh:'尚未核对全文',limitationEn:'Full text not checked'}));
  const graph=async input=>{db.prepare('INSERT OR REPLACE INTO library_graph_checks VALUES(?,?,0,0,?)').run(input.paperId,input.spaceId,Date.now()+604800000);return {status:'ready',relations:2};};
  return {db,database,addSpace,review,run:(reviewer=review,now=Date.now(),roles,confirm,scope)=>context.runResearchMaintenance(database,reviewer,now,graph,roles,confirm,scope)};
}
test('route scheduler rotates all three existing lanes instead of starving retries',()=>{assert.deepEqual([1,2,3,4].map(n=>scheduledRouteTaskOrder(n)[0]),['routeIntelligence','routeEvolution','routeRetry','routeIntelligence']);});
test('background maintenance rotates spaces, respects inactivity, exclusions and source changes without formal writes',async()=>{
  const f=fixture();try{
    f.addSpace('a');f.addSpace('b');f.addSpace('paused',true);f.addSpace('inactive',false,true);
    f.db.prepare("INSERT INTO research_route_library VALUES('ta','a0','excluded')").run();
    f.db.prepare("INSERT INTO paper_feedback VALUES('a1','a','not_relevant')").run();
    f.db.prepare("INSERT INTO research_track_papers VALUES('ta','a','doi:a2','deactivated')").run();
    assert.equal((await f.run()).spaceId,'a');assert.equal((await f.run()).spaceId,'b');
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM research_maintenance').get().n,2);
    f.db.exec('UPDATE research_maintenance SET next_at=0');
    const a=await f.run();assert.equal(a.lane,'route');assert.equal(a.reviewed,3);
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM research_route_library_reviews WHERE paper_id IN ('a0','a1','a2')").get().n,0);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM research_track_papers').get().n,1);
    assert.equal(f.db.prepare('SELECT status FROM research_route_library').get().status,'excluded');
    f.db.exec("UPDATE paper_insights SET abstract_text='Changed abstract with no reliable evidence' WHERE paper_id='a3'");
    const stale=f.db.prepare(`SELECT rr.id FROM research_route_library_reviews rr JOIN monitored_papers p ON p.id=rr.paper_id JOIN paper_insights i ON i.paper_id=p.id JOIN research_tracks t ON t.id=rr.track_id WHERE rr.paper_id='a3' AND (${routeReviewCurrentSql})`).get();assert.equal(stale,undefined);
  }finally{f.db.close();}
});
test('a concurrent or superseded worker cannot publish a route classification',async()=>{
  const f=fixture();try{f.addSpace('a');await f.run();f.db.exec('UPDATE research_maintenance SET next_at=0');
    let release,started=false;const gate=new Promise(r=>release=r);
    const pending=f.run(async input=>{started=true;await gate;return f.review(input);});
    while(!started)await new Promise(r=>setTimeout(r,1));
    assert.equal((await f.run()).status,'idle');
    f.db.exec("UPDATE research_maintenance SET lock_token='new-worker'");release();
    assert.equal((await pending).status,'stale');assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM research_route_library_reviews').get().n,0);
  }finally{f.db.close();}
});
test('changed source and a newly excluded paper are rejected at publication time',async()=>{
  const f=fixture();try{f.addSpace('a');await f.run();f.db.exec('UPDATE research_maintenance SET next_at=0');
    await f.run(async input=>{f.db.exec("UPDATE paper_insights SET abstract_text='modified' WHERE paper_id='a0'; INSERT INTO research_route_library VALUES('ta','a1','excluded')");return f.review(input);});
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM research_route_library_reviews WHERE paper_id IN ('a0','a1')").get().n,0);
  }finally{f.db.close();}
});

test('existing maintenance alternates stage repair with library review without a browser visit',async()=>{
 const f=fixture();try{
  f.addSpace('a');let calls=0;
  const repair=async input=>{assert.equal(input.spaceId,'a');calls++;};
  await f.run(undefined,Date.now(),repair);
  f.db.exec('UPDATE research_maintenance SET next_at=0');
  await f.run(undefined,Date.now(),repair);assert.equal(calls,1);
  f.db.exec('UPDATE research_maintenance SET next_at=0');await f.run(undefined,Date.now(),repair);
  f.db.exec('UPDATE research_maintenance SET next_at=0');const reviewed=await f.run(undefined,Date.now(),repair);
  assert.equal(reviewed.reviewed,4);assert.equal(calls,1);
 }finally{f.db.close();}
});


test('the route lane reviews pending high-confidence candidates first and then runs confirmation',async()=>{
  const f=fixture();
  try {
    f.addSpace('a');
    f.db.exec(`CREATE TABLE research_map_evidence_proposals(space_id TEXT,track_id TEXT,paper_id TEXT,status TEXT,confidence INTEGER);
      INSERT INTO research_map_evidence_proposals VALUES ('a','ta','a5','pending',96)`);
    await f.run();
    f.db.exec('UPDATE research_maintenance SET next_at=0');
    const result=await f.run(async input=>{
      assert.equal(input.canonicalIds[0],'doi:a5');
      return f.review(input);
    },Date.now(),undefined,async spaceId=>{
      assert.equal(spaceId,'a');
      assert.equal(f.db.prepare("SELECT relevance FROM research_route_library_reviews WHERE paper_id='a5'").get().relevance,'direct');
      return 1;
    });
    assert.equal(result.confirmed,1);
    assert.equal(result.reviewed,4);
  } finally { f.db.close(); }
});


test('opening the route queue processes only its owner’s pending work while sharing cooldown and pause state',async()=>{
  const f=fixture();
  try {
    f.addSpace('first');
    f.addSpace('target');
    f.addSpace('paused',true);
    f.db.exec(`CREATE TABLE research_map_evidence_proposals(space_id TEXT,track_id TEXT,paper_id TEXT,status TEXT,confidence INTEGER);
      INSERT INTO research_map_evidence_proposals VALUES ('target','ttarget','target4','pending',95),('paused','tpaused','paused0','pending',96)`);
    let reviews=0;
    const review=async input=>{reviews++;assert.deepEqual(Array.from(input.canonicalIds),['doi:target4']);return f.review(input);};
    const now=Date.now();
    const run=(spaceId,ownerId)=>f.run(review,now,undefined,async()=>0,{spaceId,ownerId});
    assert.equal((await run('target','anonymous:first')).status,'idle');
    assert.equal((await run('paused','anonymous:paused')).status,'idle');
    assert.equal(await f.run().then(outcome=>outcome.lane),'graph');
    const result=await run('target','anonymous:target');
    assert.equal(result.lane,'route');
    assert.equal(result.reviewed,1);
    assert.equal((await run('target','anonymous:target')).status,'idle');
    assert.equal(reviews,1);
    assert.deepEqual({...f.db.prepare("SELECT attempts,lane FROM research_maintenance WHERE space_id='target'").get()},{attempts:0,lane:'route'});
  } finally { f.db.close(); }
});

test('retryable maintenance records structured secret-free diagnostics by stage and category',async()=>{
  const f=fixture();try{
    f.addSpace('a');
    await f.run();
    f.db.exec('UPDATE research_maintenance SET next_at=0');
    const secret='sk-secret-key-should-never-persist';
    const rateLimited=await f.run(async()=>{throw new Error(`relevance_unavailable:429 ${secret} ${abstract}`);},2000000);
    assert.equal(rateLimited.status,'retryable');
    assert.deepEqual({...rateLimited.diagnostic},{stage:'route_review',category:'rate_limit',code:'provider_rate_limited',httpStatus:429,recordedAt:2000000});
    const stored=f.db.prepare('SELECT result_json FROM research_maintenance WHERE space_id=?').get('a').result_json;
    assert.doesNotMatch(stored,/sk-secret-key|Gaussian entropy/);

    f.db.exec('UPDATE research_maintenance SET next_at=0, attempts=1');
    const confirmFail=await f.run(f.review,3000000,undefined,async()=>{throw new Error('SQLITE_BUSY: database is locked');});
    assert.equal(confirmFail.status,'retryable');
    assert.equal(confirmFail.diagnostic.stage,'route_confirm');
    assert.equal(confirmFail.diagnostic.category,'database');
    assert.equal(confirmFail.diagnostic.code,'database_error');
  }finally{f.db.close();}
});
