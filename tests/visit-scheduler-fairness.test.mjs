import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import {MONITOR_YIELD_RUN_LEASE_SQL} from "../lib/monitor-runtime-control.mjs";
import {
  SCHEDULED_MONITOR_INCIDENT_SPACE_SQL,
  SCHEDULED_MONITOR_ERROR_SPACE_SQL,
  RECORD_MONITOR_ERROR_ATTEMPT_SQL,
  scheduledMonitorProgressSnapshot,
  SCHEDULED_MONITOR_RECOVERY_SPACE_SQL,
  SCHEDULED_MONITOR_SPACE_SQL,
  VISIT_SCHEDULER_ORDINAL_SQL,
  mergeScheduledMonitorSpaces,
  visitSchedulerTaskOrder,
  ROUTE_SCHEDULER_ORDINAL_SQL, scheduledRouteTaskOrder,
} from "../lib/monitor-scheduler.mjs";

const worker = await readFile(new URL("../worker/index.ts", import.meta.url), "utf8");
const sweepSource = worker.slice(worker.indexOf("async function runScheduledMonitorSweep"), worker.indexOf("// Image security config."));
const compiled = ts.transpileModule(sweepSource, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
} }).outputText;

// Execute the production sweep, replacing only external workers and D1 I/O.
function harness({ available = visitSchedulerTaskOrder(1), fail = null, savedError = false, progress = false, yieldAfterAdvance = false, failSavedStart = false, daily, clock = Date } = {}) {
  const calls = [], finalizations = [], attempts = [], snapshots = [], yielded = [];
  const state = { ordinal: 0, acquired: true };
  const has = new Set(available);
  const task = async (lane) => {
    calls.push(lane);
    if (lane === fail) throw new Error("fixture worker unavailable");
    return { attempted: has.has(lane), spaceId: has.has(lane) ? "space-a" : null };
  };
  const database = { prepare(sql) {
    return {
      bind(...values) { this.values = values; return this; },
      async all() {
        assert.equal(sql, SCHEDULED_MONITOR_SPACE_SQL);
        return { results: has.has("monitor") ? [{ id: "space-a", owner_user_id: "anonymous:fixture" }] : [] };
      },
      async first() {
        if (sql.includes("j.checkpoint='main_complete'")) return null;
        if (sql === VISIT_SCHEDULER_ORDINAL_SQL) return { count: state.ordinal };
        if (sql === ROUTE_SCHEDULER_ORDINAL_SQL) return { count: state.ordinal };
        if (sql === SCHEDULED_MONITOR_ERROR_SPACE_SQL) return savedError ? { id: "saved-error", owner_user_id: "anonymous:saved" } : null;
        if (sql === SCHEDULED_MONITOR_INCIDENT_SPACE_SQL
          || sql === SCHEDULED_MONITOR_RECOVERY_SPACE_SQL
          || sql === "sentinel-target") return null;
        assert.fail(`Unexpected read: ${sql}`);
      },
      async run() {
        if (sql === MONITOR_YIELD_RUN_LEASE_SQL) { yielded.push(this.values); return { meta: { changes: 1 } }; }
        if (sql === RECORD_MONITOR_ERROR_ATTEMPT_SQL) { attempts.push(this.values); return { meta: { changes: 1 } }; }
        if (sql.includes("'monitor_scheduled_progress'")) { snapshots.push({ phase: this.values[2], ...JSON.parse(this.values[3]) }); return { meta: { changes: 1 } }; }
        assert.match(sql, /UPDATE monitor_scheduler_ticks SET completed_at/);
        finalizations.push(this.values);
        return { meta: { changes: 1 } };
      },
    };
  } };
  const context = vm.createContext({
    Request, Response, Date: clock, JSON, Promise, crypto,
    holdSavedBalanceFailures: async () => {},
    MONITOR_YIELD_RUN_LEASE_SQL,
    SCHEDULED_MONITOR_ERROR_SPACE_SQL, RECORD_MONITOR_ERROR_ATTEMPT_SQL, scheduledMonitorProgressSnapshot,
    SCHEDULED_MONITOR_SPACE_SQL, SCHEDULED_MONITOR_INCIDENT_SPACE_SQL,
    SCHEDULED_MONITOR_RECOVERY_SPACE_SQL,
    VISIT_SCHEDULER_ORDINAL_SQL, visitSchedulerTaskOrder, mergeScheduledMonitorSpaces,
    ROUTE_SCHEDULER_ORDINAL_SQL, scheduledRouteTaskOrder,
    ensureRouteMaintenanceSchema: async db => { assert.equal(db, database); },
    runResearchMaintenance: async () => ({status:'idle'}),
    SCHEDULED_SPACE_BATCH_SIZE: 1, SCHEDULED_ADVANCE_STEPS: 1,
    MONITOR_OPERATIONAL_SENTINEL_TARGET_SQL: "sentinel-target",
    reconcileExpiredSchedulerTicks: async () => {},
    acquireSchedulerLease: async (_env, trigger) => {
      if (!state.acquired) return { acquired: false };
      if (trigger === "visit_backstop") state.ordinal += 1;
      return { acquired: true, tickId: `fixture-${state.ordinal}`, leaseToken: "fixture-lease" };
    },
    recoverStaleMonitorJobs: async () => 0,
    runScheduledResearchRouteIntelligence: () => task("routeIntelligence"),
    runScheduledResearchRouteEvolution: () => task("routeEvolution"),
    runScheduledResearchRouteRetry: () => task("routeRetry"),
    runScheduledResearchGapDiscovery: (_env, _ctx, mode) => task(mode === "stalled" ? "gapRecovery" : "gapDiscovery"),
    runScheduledResearchRouteSentinel: async () => ({ status: "healthy" }),
    runScheduledMonitorOperationalSentinel: async () => ({ status: "healthy" }),
    handler: { async fetch(request) {
      assert.equal(new URL(request.url).pathname, "/api/monitor");
      const payload = await request.json();
      assert.ok(["space-a", "saved-error"].includes(payload.spaceId));
      if (failSavedStart && payload.spaceId === "saved-error") throw new Error("fixture start failed");
      if (daily) {
        const number = calls.filter(lane=>lane==="advance").length;
        const stage = payload.action === "start" ? 0 : number + 1;
        const monitor = {status:"discovering_days",leaseOwner:true,leaseToken:"owned",leaseGeneration:1,
          automation:{dailySearchEnabled:true},scanJob:{id:"daily",checkpoint:"discovering_days",scanMode:"full"}};
        if(stage){
          assert.equal(payload.leaseToken,"owned");
          assert.equal(payload.leaseGeneration,1);
          assert.equal(payload.jobId,"daily");
          calls.push("advance");
        }
        return Response.json({monitor:{...monitor,...daily(stage)}});
      }
      if (payload.action === "advance") {
        assert.equal(payload.jobId, `job:${payload.spaceId}`);
        if (yieldAfterAdvance) return Response.json({monitor:{status:"deep_reviewing",leaseOwner:true,scanJob:{id:payload.jobId,checkpoint:"deep_reviewing"}}});
        return Response.json({ monitor: { status: "ready", scanJob: { id: payload.jobId, checkpoint: "complete", discoveredCount: 10, reviewedCount: 2, recommendedCount: 0 } } });
      }
      assert.deepEqual(payload, { spaceId: payload.spaceId, trigger: "scheduled", action: "start" });
      calls.push("monitor");
      if (progress) return Response.json({ monitor: { status: "deep_reviewing", leaseOwner: true, leaseToken:"scheduler-token",leaseGeneration:7,scanJob: { id: `job:${payload.spaceId}`, checkpoint: "deep_reviewing", discoveredCount: 10, reviewedCount: 0, recommendedCount: 0 } } });
      return Response.json({ monitor: { status: "ready", leaseOwner: true } });
    } },
  });
  vm.runInContext(compiled, context);
  return { calls, finalizations, state, attempts, snapshots, yielded, run: (trigger = "visit_backstop") => context.runScheduledMonitorSweep({ DB: database }, {waitUntil:()=>{}}, trigger) };
}

test("a scheduled pass releases an unfinished job immediately after its bounded advance", async () => {
  const worker = harness({available:["monitor"],progress:true,yieldAfterAdvance:true});
  const tick = await worker.run("external_watchdog");
  assert.equal(tick.advancedCount,1);
  assert.equal(tick.completedCount,0);
  assert.deepEqual(worker.yielded,[["space-a","job:space-a","scheduler-token",7]]);
});

test("explicit background discovery advances up to five owned checkpoints without borrowing another space's turn",async()=>{
  for(const trigger of ["cloudflare_cron","external_watchdog","visit_backstop"]){
    const worker=harness({available:["monitor"],daily:()=>({})});
    const result=await worker.run(trigger);
    assert.equal(result.advancedCount,trigger==="visit_backstop"?1:5);
    assert.deepEqual(worker.yielded,[["space-a","daily","owned",1]]);
  }
});

test("daily advances respect the time slice, pause, quota deferral, changed ownership and completion",async()=>{
  for(const outcome of ["time","off","paused","deferred","owner","generation","complete"]){
    let elapsed=0;
    const clock=class extends Date { static now(){return elapsed} };
    const worker=harness({available:["monitor"],clock,daily:stage=>{
      if(!stage)return {};
      if(outcome==="time")elapsed+=70_000;
      return ({
        off:{automation:{dailySearchEnabled:false}},paused:{automation:{paused:true}},
        deferred:{automationDeferred:true},owner:{leaseOwner:false},generation:{leaseGeneration:2},
        complete:{status:"ready",scanJob:{id:"daily",checkpoint:"complete"}},
      })[outcome]||{};
    }});
    const tick=await worker.run("external_watchdog");
    assert.equal(worker.calls.filter(lane=>lane==="advance").length,1,outcome);
    assert.equal(tick.completedCount,Number(outcome==="complete"));
    assert.equal(tick.failedCount,0,outcome);
  }
});

test("saved-error repair does not claim unused visits or block healthy work after a failed start", async () => {
  const visit = harness({ savedError: true });
  await visit.run();
  assert.equal(visit.attempts.length, 0, "a different visit lane ran; no repair was attempted");
  const failed = harness({ available: ["monitor"], savedError: true, failSavedStart: true });
  const result = await failed.run("external_watchdog");
  assert.equal(failed.attempts.length, 1);
  assert.equal(result.failedCount, 1);
  assert.equal(result.startedCount, 1, "normal space still ran");
  const healthy = harness({ available: ["monitor"], savedError: true, progress: true });
  const success = await healthy.run("external_watchdog");
  assert.equal(success.failedCount, 0);
  assert.equal(success.advancedCount, 2);
  for (const jobId of ["job:space-a", "job:saved-error"]) {
    const snapshots = healthy.snapshots.filter(s => s.jobId === jobId);
    assert.deepEqual(snapshots.map(s => [s.phase, s.reviewedCount, s.recommendedCount]), [["start", 0, 0], ["advance", 2, 0]]);
    assert.ok(snapshots.every(s => s.trigger === "external_watchdog"));
  }
});

test("persisted visit ordinal ignores clock gaps and non-visit scheduler ticks", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE monitor_scheduler_ticks (id TEXT PRIMARY KEY, trigger_source TEXT, completed_at TEXT)");
    db.exec(`INSERT INTO monitor_scheduler_ticks VALUES
      ('visit-1', 'visit_backstop', '2026-09-01'),
      ('watchdog-1', 'external_watchdog', '2026-09-02'),
      ('cron-1', 'cloudflare_cron', '2026-09-04'),
      ('current-visit', 'visit_backstop', NULL)`);
    const { count } = db.prepare(VISIT_SCHEDULER_ORDINAL_SQL).get();
    assert.equal(count, 2);
    assert.equal(visitSchedulerTaskOrder(count)[0], "gapRecovery");
    assert.deepEqual(visitSchedulerTaskOrder(7), visitSchedulerTaskOrder(1));
  } finally { db.close(); }
});

test("six acquired visits give every busy task one turn, including gaps and Today", async () => {
  const fixture = harness();
  for (let index = 0; index < 6; index += 1) {
    const before = fixture.calls.length;
    const result = await fixture.run();
    assert.equal(result.tickError, "");
    assert.equal(result.failedCount, 0);
    assert.equal(fixture.calls.length - before, 1, "never stack heavy work in a visit");
    assert.equal(result.startedCount, index === 5 ? 1 : 0);
  }
  assert.deepEqual(fixture.calls, visitSchedulerTaskOrder(1));
  assert.equal(fixture.finalizations.length, 6);
});

test("empty lanes fall through while lease contention and failures preserve future turns", async () => {
  const onlyMonitor = harness({ available: ["monitor"] });
  assert.equal((await onlyMonitor.run()).startedCount, 1);
  assert.deepEqual(onlyMonitor.calls, visitSchedulerTaskOrder(1));
  const empty = harness({ available: [] });
  assert.equal((await empty.run()).startedCount, 0);
  assert.equal(empty.calls.includes("monitor"), false);

  const failed = harness({ fail: "gapDiscovery" });
  failed.state.acquired = false;
  assert.equal((await failed.run()).acquired, false);
  assert.equal(failed.state.ordinal, 0);
  assert.deepEqual(failed.calls, []);
  failed.state.acquired = true;
  assert.equal((await failed.run()).failedCount, 1);
  assert.deepEqual(failed.calls, ["gapDiscovery"], "do not stack work after an uncertain failure");
  assert.equal((await failed.run()).failedCount, 0);
  assert.deepEqual(failed.calls, ["gapDiscovery", "gapRecovery"]);
  assert.equal(failed.finalizations.length, 2);
});

test("cron and watchdog retain their existing bounded research and monitor batch", async () => {
  for (const trigger of ["cloudflare_cron", "external_watchdog"]) {
    const fixture = harness();
    const result = await fixture.run(trigger);
    assert.equal(result.tickError, "");
    assert.equal(result.startedCount, 1);
    assert.deepEqual(fixture.calls, ["routeIntelligence", "gapDiscovery", "gapRecovery", "monitor"]);
    assert.equal(fixture.state.ordinal, 0);
  }
});
