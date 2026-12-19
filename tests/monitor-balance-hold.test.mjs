import assert from "node:assert/strict";
import { glob } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { holdSavedBalanceFailures } from "../lib/monitor-balance-hold.mjs";
import { monitorRetryDecision } from "../lib/monitor-runtime-control.mjs";
import { todayMonitorWakeAt } from "../lib/monitor-automation.mjs";
import { SCHEDULED_MONITOR_SPACE_SQL } from "../lib/monitor-scheduler.mjs";

test("balance errors stop retries independently of provider wording and deployment budget mode", () => {
  for (const error of ["Insufficient Balance", "deepseek_insufficient_balance", "insufficient_balance",
    "HTTP 402", "DeepSeek returned 402", "Payment Required", "余额不足"]) {
    const decision = monitorRetryDecision(new Error(error), 3);
    assert.equal(decision.errorCode,"insufficient_balance",error);
    assert.equal(decision.retryable,false);
    assert.equal(decision.nextRetryAt,null);
  }
  assert.equal(monitorRetryDecision("request timeout").retryable,true);
  assert.equal(todayMonitorWakeAt({status:"error",automation:{pauseReason:"model_unavailable"},
    scanJob:{nextRetryAt:"2020-01-01T00:00:00Z"}}),null);
});

test("Worker holds a real HTTP 402, skips future automatic requests and preserves manual pause", {timeout:60000}, async () => {
  const root = fileURLToPath(new URL("../dist/server/",import.meta.url));
  const modules = [];
  for await (const path of glob("**/*.js",{cwd:root})) modules.push({type:"ESModule",path:root+path});
  let providerCalls = 0, funded = false;
  const runtime = new Miniflare({ cf:false, d1Databases:["DB"], compatibilityDate:"2026-05-15",
    compatibilityFlags:["nodejs_compat"], modulesRoot:root,
    modules:[{type:"ESModule",path:root+"balance-fixture.js",contents:"export {default} from './index.js'"},...modules],
    bindings:{DEEPSEEK_API_KEY:"sk-isolated-fixture-balance-key", PI_DEVELOPMENT_UNBOUNDED:"1"},
    outboundService: async request => {
      providerCalls++;
      if (!funded) return new Response("payment rejected",{status:402});
      return Response.json(new URL(request.url).pathname.endsWith("/models") ? {data:[{id:"deepseek-flash"}]} : {choices:[{message:{content:"OK"}}]});
    },
  });
  const db = await runtime.getD1Database("DB");
  const call = (path,body,method=body?"POST":"GET") => runtime.dispatchFetch("http://localhost"+path,{method,
    headers:{cookie:"pi_anonymous_workspace=balance-test-browser-owner; pi_workspace_account=balance-account","Content-Type":"application/json","oai-authenticated-user-id":"balance-account","oai-authenticated-user-email":"balance@example.test"},
    ...(body?{body:JSON.stringify(body)}:{})});
  try {
    await db.exec("CREATE TABLE workspace_accounts(account_id TEXT PRIMARY KEY,owner_user_id TEXT UNIQUE); INSERT INTO workspace_accounts VALUES('balance-account','anonymous:balance-test-browser-owner');");
    await call("/api/spaces");
    for (const id of ["low","legacy","disabled","healthy"]) {
      await db.prepare("INSERT INTO research_spaces(id,name,member_name,owner_user_id) VALUES(?,?,?,?)")
        .bind(id,id,"Test","anonymous:balance-test-browser-owner").run();
      await db.prepare("INSERT INTO monitor_runs(id,space_id,status,last_user_activity_at) VALUES(?,?,'idle',CURRENT_TIMESTAMP)")
        .bind("run-"+id,id).run();
    }
    await db.prepare("UPDATE monitor_runs SET status='error',error='deepseek_insufficient_balance',next_run_at=CURRENT_TIMESTAMP,auto_search_enabled=CASE WHEN space_id='disabled' THEN 0 END WHERE space_id IN ('legacy','disabled')").run();
    await db.prepare("INSERT INTO monitor_scan_jobs(id,space_id,status,checkpoint,error,failure_kind,next_retry_at) VALUES('old','legacy','error','retry_pending','deepseek_insufficient_balance','stage_failed',CURRENT_TIMESTAMP)").run();
    await holdSavedBalanceFailures(db);
    await holdSavedBalanceFailures(db);
    assert.deepEqual(await db.prepare("SELECT failure_kind,next_retry_at FROM monitor_scan_jobs WHERE id='old'").first(),{failure_kind:"insufficient_balance",next_retry_at:null});
    const manual = await call("/api/monitor",{spaceId:"low",trigger:"manual",action:"start",force:true});
    const body = await manual.json();
    assert.equal(manual.status,502,JSON.stringify(body).slice(0,400));
    assert.equal(providerCalls,1);
    const row = id => db.prepare("SELECT auto_search_enabled,automation_pause_reason,next_run_at FROM monitor_runs WHERE space_id=?").bind(id).first();
    for (const id of ["low","legacy"]) {
      const state=await row(id);
      assert.equal(state.automation_pause_reason,"model_unavailable");
      assert.equal(state.next_run_at,null);
      assert.notEqual(state.auto_search_enabled,0);
      await call("/api/monitor?spaceId="+id);
      for (const trigger of ["visit","scheduled"]) {
        const response=await call("/api/monitor?pipeline=1",{spaceId:id,trigger,action:"start",dailyVisit:true});
        assert.equal(response.status,200);
        assert.equal((await response.json()).monitor.automation.paused,true);
      }
    }
    assert.equal(providerCalls,1);
    assert.equal((await row("disabled")).auto_search_enabled,0);
    assert.deepEqual((await db.prepare(SCHEDULED_MONITOR_SPACE_SQL).bind(10).all()).results.map(r=>r.id),["healthy"]);
    const resume = () => call("/api/monitor",{spaceId:"legacy",autoSearchEnabled:true},"PATCH");
    const rejected = await resume();
    assert.equal(rejected.status,402);
    assert.equal((await row("legacy")).automation_pause_reason,"model_unavailable");
    funded=true;
    const restored=await resume();
    assert.equal(restored.status,200);
    const state=(await restored.json()).monitor;
    assert.equal(state.automation.userEnabled,true);
    assert.equal(state.automation.paused,false);
    assert.equal(state.status,"idle");
    await holdSavedBalanceFailures(db);
    assert.deepEqual((await db.prepare(SCHEDULED_MONITOR_SPACE_SQL).bind(10).all()).results.map(r=>r.id).sort(),["healthy","legacy"]);
    assert.equal((await row("disabled")).auto_search_enabled,0);
    assert.equal((await row("low")).automation_pause_reason,"model_unavailable");
    const scheduled=await call("/api/monitor?pipeline=1",{spaceId:"legacy",trigger:"scheduled",action:"start"});
    const started=(await scheduled.json()).monitor;
    assert.equal(started.leaseOwner,true,"a funded space must actually acquire its scheduled job");
    assert.equal(started.scanJob.scanMode,"full");
    const refreshed=await call("/api/monitor?pipeline=1",{spaceId:"legacy",trigger:"visit",action:"start",dailyVisit:true});
    assert.equal((await refreshed.json()).monitor.scanJob.id,started.scanJob.id);
    // A failed daily claim still owns its date. Recovery may resume its lineage only.
    await db.prepare("UPDATE monitor_scan_jobs SET request_key='monitor:low:visit:day:' || date('now','+8 hours') WHERE space_id='low'").run();
    const failedJob=await db.prepare("SELECT id FROM monitor_scan_jobs WHERE space_id='low'").first();
    assert.equal((await call("/api/monitor",{spaceId:"low",autoSearchEnabled:true},"PATCH")).status,200);
    const retried=(await (await call("/api/monitor?pipeline=1",{spaceId:"low",trigger:"scheduled",action:"start"})).json()).monitor;
    assert.equal(retried.leaseOwner,true);
    assert.equal((await db.prepare("SELECT resume_of_job_id FROM monitor_scan_jobs WHERE id=?").bind(retried.scanJob.id).first()).resume_of_job_id,failedJob.id);
  } finally {await runtime.dispose();}
});
