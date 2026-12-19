import assert from "node:assert/strict";
import test from "node:test";
import { createStageRunner } from "../app/api/monitor/stage-runner.ts";
import { initialScopedAsyncState, scopedAsyncReducer } from "../lib/scoped-async-state.ts";
import { diffDryRunRankings, materializeResearchTimeline } from "../lib/research-event-log.ts";

test("StageRunner enforces bounded steps, lease checks, and secret-free error traces", async () => {
  let leaseHeld = true;
  let tick = 1000;
  const runner = createStageRunner([
    {
      id: "plan",
      matches: (cp) => cp === "planning",
      execute: async () => {
        tick += 50;
        return { nextCheckpoint: "screening", metadata: { queries: 4 } };
      },
    },
    {
      id: "screen",
      matches: (cp) => cp === "screening",
      execute: async () => {
        tick += 80;
        return { nextCheckpoint: "finalizing", metadata: { passed: 6 } };
      },
    },
    {
      id: "finalize",
      matches: (cp) => cp === "finalizing",
      execute: async () => ({ nextCheckpoint: "complete", done: true }),
    },
  ]);

  const bounded = await runner.run({}, "planning", { maxSteps: 2, now: () => tick, isLeaseActive: () => leaseHeld });
  assert.equal(bounded.checkpoint, "finalizing");
  assert.equal(bounded.stepsExecuted, 2);
  assert.equal(bounded.completed, false);
  assert.equal(bounded.trace[0].durationMs, 50);

  leaseHeld = false;
  const lost = await runner.run({}, "finalizing", { maxSteps: 2, isLeaseActive: () => leaseHeld });
  assert.equal(lost.leaseLost, true);
  assert.equal(lost.trace[0].status, "lease_lost");

  const failing = createStageRunner([
    {
      id: "verify",
      matches: () => true,
      execute: async () => { throw new Error("sk-secret-key should never appear"); },
    },
  ]);
  const failed = await failing.run({}, "verifying", { maxSteps: 1 });
  assert.equal(failed.errorCode, "stage_execution_failed");
  assert.equal(JSON.stringify(failed).includes("sk-secret-key"), false);
});

test("scopedAsyncReducer isolates A -> B -> A races and clears protected data only on access/missing", () => {
  let s = initialScopedAsyncState("space-A");
  s = scopedAsyncReducer(s, { type: "start", scopeKey: "space-A", generation: 1 });
  s = scopedAsyncReducer(s, { type: "resolve", scopeKey: "space-A", generation: 1, data: { items: ["A1"] } });
  assert.deepEqual(s.data, { items: ["A1"] });

  // Transient error preserves same-scope cached data
  s = scopedAsyncReducer(s, { type: "start", scopeKey: "space-A", generation: 2 });
  s = scopedAsyncReducer(s, { type: "reject", scopeKey: "space-A", generation: 2, kind: "network" });
  assert.equal(s.status, "error");
  assert.deepEqual(s.data, { items: ["A1"] });

  // Switch A -> B -> A: stale generation 2 response for A cannot overwrite new generation
  s = scopedAsyncReducer(s, { type: "switch_scope", scopeKey: "space-B" });
  assert.equal(s.data, null);
  s = scopedAsyncReducer(s, { type: "switch_scope", scopeKey: "space-A" });
  const genAfterReturn = s.generation;
  s = scopedAsyncReducer(s, { type: "resolve", scopeKey: "space-A", generation: 2, data: { items: ["STALE"] } });
  assert.equal(s.data, null);

  // Access error clears protected content
  s = scopedAsyncReducer(s, { type: "start", scopeKey: "space-A", generation: genAfterReturn + 1 });
  s = scopedAsyncReducer(s, { type: "resolve", scopeKey: "space-A", generation: genAfterReturn + 1, data: { items: ["FRESH"] } });
  s = scopedAsyncReducer(s, { type: "start", scopeKey: "space-A", generation: genAfterReturn + 2 });
  s = scopedAsyncReducer(s, { type: "reject", scopeKey: "space-A", generation: genAfterReturn + 2, kind: "access" });
  assert.equal(s.data, null);
  assert.equal(s.errorKind, "access");
});

test("research event log supports time-travel timeline materialization and dry-run ranking diff", () => {
  const events = [
    { id: "e1", timestamp: 100, type: "paper_discovered", paperId: "p1", horizon: "days" },
    { id: "e2", timestamp: 200, type: "route_evidence_confirmed", routeId: "r1", paperId: "p1" },
    { id: "e3", timestamp: 300, type: "reading_status_changed", paperId: "p1", readingStatus: "read" },
    { id: "e4", timestamp: 400, type: "route_evidence_retracted", routeId: "r1", paperId: "p1" },
  ];

  const at250 = materializeResearchTimeline(events, 250);
  assert.deepEqual(at250.routeEvidence.r1, ["p1"]);
  assert.equal(at250.papers.p1.readingStatus, "unread");

  const at500 = materializeResearchTimeline(events, 500);
  assert.deepEqual(at500.routeEvidence.r1, []);
  assert.equal(at500.papers.p1.readingStatus, "read");

  const diff = diffDryRunRankings(["p1", "p2", "p3"], ["p3", "p4", "p1"], { k: 3, knownIds: ["p1"] });
  assert.deepEqual(diff.newlySurfacedIds, ["p4"]);
  assert.deepEqual(diff.droppedIds, ["p2"]);
  assert.equal(diff.knownLeakCount, 1);
  assert.equal(diff.rankChanges.find((r) => r.paperId === "p3")?.delta, 2);
});
