import assert from "node:assert/strict";
import test from "node:test";
import {glob} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {Miniflare} from "miniflare";

test("the measured 7 and 14 Beijing calendar days include usage with failed jobs and separate continuation work", {timeout:60000}, async()=>{
 const root=fileURLToPath(new URL("../dist/server/",import.meta.url)),modules=[];
 for await(const f of glob("**/*.js",{cwd:root}))modules.push({type:"ESModule",path:root+f});
 const runtime=new Miniflare({cf:false,d1Databases:["DB"],compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],
  modulesRoot:root,modules:[{type:"ESModule",path:root+"operation-fixture.js",contents:"export {default} from './index.js'"},...modules],
  outboundService:()=>{throw Error("Dashboard must use saved data only")}});
 try{
  const db=await runtime.getD1Database("DB");
  const get=async path=>{
   const res=await runtime.dispatchFetch("http://localhost"+path,{headers:{cookie:"pi_anonymous_workspace=operation-test-browser"}});
   assert.equal(res.status,200);return res.json();
  };
  await get("/api/spaces");
  await db.prepare("INSERT INTO research_spaces(id,name,member_name,owner_user_id) VALUES('stats','Example','Test','anonymous:operation-test-browser')").run();
  await db.prepare("INSERT INTO monitor_runs(id,space_id,status,auto_search_enabled) VALUES('run','stats','ready',0)").run();
  const today=Date.parse((await db.prepare("SELECT date('now','+8 hours') AS today").first()).today);
  const day=n=>new Date(today-n*86400000).toISOString().slice(0,10);
  const start=n=>day(n+1)+" 16:00:00"; // Beijing 00:00 exactly
  const job=(id,time,state,mode,count)=>db.prepare("INSERT INTO monitor_scan_jobs(id,space_id,status,started_at,completed_at,checkpoint,recommended_count,work_queue_json) VALUES(?,'stats',?,?,?,'complete',?,?)")
    .bind(id,state,time,time,count,JSON.stringify({scanMode:mode}));
  const usage=(n,tokens)=>db.prepare("INSERT INTO ai_usage_daily(id,scope,usage_date,request_count,input_tokens,output_tokens) VALUES(?,'monitor-space:stats',?,1,?,1)")
    .bind("usage-"+n,day(n),tokens-1);
  await db.batch([
   job("old",day(14)+"T15:59:59.000Z","ready","full",8),
   job("first",start(13),"ready","full",2),
   job("six",start(6),"ready","full",1),
   job("yesterday",day(1)+"T15:59:59Z","ready","full",0),
   job("today",start(0),"ready","quality_queue",1),
   job("failed",start(3),"error","full",0),
   usage(14,8000),usage(13,400),usage(6,100),usage(3,30),usage(1,20),usage(0,10)
  ]);
  const {monitor}=await get("/api/monitor?spaceId=stats");
  const {daily,totals}=monitor.operationsDashboard;
  assert.equal(totals.tokens,560);
  assert.equal(totals.scans,4);
  assert.equal(totals.recommended,4);
  assert.equal(totals.newSearches,3);assert.equal(totals.continuations,1);
  assert.deepEqual(daily.map(d=>[d.date,d.scans,d.tokens]),[[day(13),1,400],[day(6),1,100],[day(3),0,30],[day(1),1,20],[day(0),1,10]]);
  assert.equal(daily.at(-1).newSearches,0);
  assert.equal(monitor.qualityMetrics.scans,3);
  assert.equal(monitor.qualityMetrics.inputTokens+monitor.qualityMetrics.outputTokens,160);
  assert.equal(monitor.pilotEvaluation.activeDays,3);
  assert.equal(monitor.pilotEvaluation.succeeded,3);
  assert.equal(monitor.pilotEvaluation.failed,1);
  assert.equal(monitor.pilotEvaluation.summary.tokensPerRecommendation,80);
  assert.equal(monitor.automation.dailyTokens,10);
 }finally{await runtime.dispose()}
});
