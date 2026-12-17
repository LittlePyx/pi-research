import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { priorityJournalWindow } from "../lib/research-source-plan.ts";

import {
  LATEST_AUDIT_ROUTE_ORIGIN_SUBQUERY,
  PRE_REVIEW_ROUTE_ORIGIN_SUBQUERY,
  RECENT_CONFIRMED_ROUTE_EVIDENCE_SQL,
  RESEARCH_GUIDANCE_REVISIONS_SQL,
  RESEARCH_GUIDANCE_TRACKS_SQL,
  isMonitorRouteProvenance,
  monitorPaperNotDismissedSql,
  monitorRouteOriginKind,
  monitorRouteTaskForHorizon,
  retainChangedMonitorWrites,
  retainReviewableScanWork,
  reviewableScanCandidateIdsSql,
  researchGuidanceIdentity,
  selectCitationRouteSeed,
  selectPrioritizedDiscoveryPlans,
} from "../lib/monitor-route-planning.ts";
import {
  RESEARCH_ROUTE_SHADOW_MAX_ATTEMPTS,
  RESEARCH_ROUTE_SHADOW_RESULT_LIMIT,
  parseResearchRouteExperimentQueryKey,
  researchRouteExperimentPlanKey,
} from "../lib/research-route-experiment.ts";

function plan(key, score, overrides = {}) {
  return {
    key,
    sourceKey: `crossref:${key}`,
    explorationRole: "core",
    adaptiveScore: score,
    ...overrides,
  };
}

test("route base, evidence-gap, and adjacent route plans survive a crowded balanced budget", () => {
  const generic = Array.from({ length: 14 }, (_, index) => plan(`generic-${index}`, 100 - index));
  const plans = [
    ...generic,
    plan("ai-adjacent", 99, { explorationRole: "adjacent" }),
    plan("research-route-track-a", 7, { sourceKey: "crossref:route:track-a", routeId: "track-a" }),
    plan("research-route-track-b", 6, { sourceKey: "crossref:route:track-b", routeId: "track-b" }),
    plan("research-route-gap-track-a", 5, { sourceKey: "crossref:route-gap:track-a", routeId: "track-a" }),
    plan("research-route-track-c", 4, { sourceKey: "crossref:route:track-c", routeId: "track-c", explorationRole: "adjacent" }),
  ];

  const selected = selectPrioritizedDiscoveryPlans(plans, "balanced");
  assert.equal(selected.length, 10);
  assert.ok(selected.some((item) => item.key === "research-route-track-a"));
  assert.ok(selected.some((item) => item.key === "research-route-track-b"));
  assert.ok(selected.some((item) => item.key === "research-route-gap-track-a"));
  assert.ok(selected.some((item) => item.key === "research-route-track-c"));
  assert.equal(selected.filter((item) => item.explorationRole === "adjacent").length, 2);
});

test("focused mode protects core route and gap plans without admitting adjacent exploration", () => {
  const plans = [
    ...Array.from({ length: 12 }, (_, index) => plan(`generic-${index}`, 100 - index)),
    plan("research-route-track-a", 4, { sourceKey: "crossref:route:track-a", routeId: "track-a" }),
    plan("research-route-track-b", 3, { sourceKey: "crossref:route:track-b", routeId: "track-b" }),
    plan("research-route-gap-track-b", 2, { sourceKey: "crossref:route-gap:track-b", routeId: "track-b" }),
    plan("research-route-track-c", 1, { sourceKey: "crossref:route:track-c", routeId: "track-c", explorationRole: "adjacent" }),
  ];
  const selected = selectPrioritizedDiscoveryPlans(plans, "focused");
  assert.equal(selected.length, 8);
  assert.ok(selected.some((item) => item.key === "research-route-track-a"));
  assert.ok(selected.some((item) => item.key === "research-route-track-b"));
  assert.ok(selected.some((item) => item.key === "research-route-gap-track-b"));
  assert.equal(selected.some((item) => item.explorationRole === "adjacent"), false);
});

test("a crowded plan gives every followed journal a short-window turn, including when the list length divides the window size", () => {
  const titles=["Nature Physics","Nature Communications","Optica","PRL","Science Advances","Optica Quantum","PRX Quantum","Nature Photonics"];
  const generic=Array.from({length:16},(_,i)=>plan(`generic-${i}`,100-i));
  const turns=titles.map((_,round)=>{
    const venues=priorityJournalWindow(titles,round,4);
    const journals=venues.map(venue=>plan("priority-journal",1,{sourceKey:`crossref:journal:${venue}`}));
    return selectPrioritizedDiscoveryPlans([...generic,...journals],"focused").find(item=>item.key==="priority-journal")?.sourceKey;
  });
  assert.deepEqual(turns,titles.map(title=>`crossref:journal:${title==="PRL"?"Physical Review Letters":title}`));
});

test("a prior-version control is stable, recoverable, and limited to one selected plan", () => {
  const key = researchRouteExperimentPlanKey({
    experimentArm: "shadow",
    routeRevisionId: "revision-1",
    routeVersion: 1,
  }, "months-track-a");
  assert.deepEqual(parseResearchRouteExperimentQueryKey(`${key}:abcdef`), {
    experimentArm: "shadow",
    routeRevisionId: "revision-1",
    routeVersion: 1,
  });
  const baselineKey = researchRouteExperimentPlanKey({
    experimentArm: "shadow",
    routeRevisionId: "route-baseline:track-a",
    routeVersion: 1,
  }, "months-track-a");
  assert.match(baselineKey, /route-baseline%3Atrack-a/);
  assert.deepEqual(parseResearchRouteExperimentQueryKey(`${baselineKey}:abcdef`), {
    experimentArm: "shadow",
    routeRevisionId: "route-baseline:track-a",
    routeVersion: 1,
  });
  assert.equal(RESEARCH_ROUTE_SHADOW_MAX_ATTEMPTS, 2);
  assert.equal(RESEARCH_ROUTE_SHADOW_RESULT_LIMIT, 8);
  const selected = selectPrioritizedDiscoveryPlans([
    ...Array.from({ length: 12 }, (_, index) => plan(`generic-${index}`, 100 - index)),
    plan("research-route-track-a", 4, { sourceKey: "research-route:frontier", routeId: "track-a" }),
    plan("research-route-track-b", 3, { sourceKey: "research-route:frontier", routeId: "track-b" }),
    plan("research-route-gap-track-a", 2, { sourceKey: "research-route:gap", routeId: "track-a" }),
    plan(key, 99, { sourceKey: "research-route:version-shadow", routeId: "track-a", explorationRole: "shadow" }),
    plan("second-shadow", 98, { sourceKey: "research-route:version-shadow", routeId: "track-b", explorationRole: "shadow" }),
  ], "balanced");
  assert.equal(selected.length, 10);
  assert.equal(selected.filter((item) => item.explorationRole === "shadow").length, 1);
  assert.ok(selected.some((item) => item.key === "research-route-track-a"));
  assert.ok(selected.some((item) => item.key === "research-route-track-b"));
  assert.ok(selected.some((item) => item.key === "research-route-gap-track-a"));
});

test("route provenance keeps provider-specific route and gap semantics", () => {
  assert.equal(monitorRouteOriginKind("research-route:foundation", "track-a"), "route_foundation");
  assert.equal(monitorRouteOriginKind("research-route:frontier", "track-a"), "route_frontier");
  assert.equal(monitorRouteOriginKind("research-route:synthesis", "track-a"), "route_synthesis");
  assert.equal(monitorRouteOriginKind("research-route:learning", "track-a"), "route_learning");
  assert.equal(monitorRouteOriginKind("research-route:classic-rescue", "track-a"), "route_classic");
  assert.equal(monitorRouteOriginKind("research-route:network", "track-a"), "route_network");
  assert.equal(monitorRouteOriginKind("research-route:version-shadow", "track-a"), "route_version_shadow");
  assert.equal(monitorRouteOriginKind("crossref:route:track-a"), "route_search");
  assert.equal(monitorRouteOriginKind("crossref:route-gap:track-a"), "route_gap");
  assert.equal(monitorRouteOriginKind("semantic_scholar:citations", "track-a"), "route_search");
  assert.equal(monitorRouteOriginKind("semantic_scholar:citations"), null);
  assert.equal(isMonitorRouteProvenance({ sourceKey: "semantic_scholar:citations", routeId: "track-a" }), true);
  assert.equal(isMonitorRouteProvenance({ sourceKey: "crossref:topic" }), false);
});

test("route tasks give recent windows to the frontier and the wide window to foundations", () => {
  assert.equal(monitorRouteTaskForHorizon("days"), "frontier");
  assert.equal(monitorRouteTaskForHorizon("months"), "frontier");
  assert.equal(monitorRouteTaskForHorizon("years"), "foundation");
});

test("citation seeds rotate routes before rotating papers inside a route", () => {
  const seeds = [
    { track_id: "route-a", paper: "a1" },
    { track_id: "route-a", paper: "a2" },
    { track_id: "route-b", paper: "b1" },
    { track_id: "route-c", paper: "c1" },
  ];
  assert.equal(selectCitationRouteSeed(seeds, "days", 0)?.paper, "a1");
  assert.equal(selectCitationRouteSeed(seeds, "months", 0)?.paper, "b1");
  assert.equal(selectCitationRouteSeed(seeds, "years", 0)?.paper, "c1");
  assert.equal(selectCitationRouteSeed(seeds, "days", 1)?.paper, "a2");
});

test("an explicit not-relevant withdrawal is pruned from every active scan phase and the frozen queue converges", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(`
      CREATE TABLE monitored_papers (id TEXT PRIMARY KEY, space_id TEXT, canonical_id TEXT);
      CREATE TABLE paper_feedback (space_id TEXT, paper_id TEXT, feedback TEXT);
      INSERT INTO monitored_papers VALUES
        ('paper-a', 'space-a', 'doi:a'),
        ('paper-b', 'space-a', 'doi:b'),
        ('paper-c', 'space-a', 'doi:c');
      INSERT INTO paper_feedback VALUES
        ('space-a', 'paper-b', 'not_relevant'),
        ('space-a', 'paper-c', 'relevant');
    `);
    const queuedIds = ["doi:a", "doi:b", "doi:c"];
    const reviewable = sqlite.prepare(reviewableScanCandidateIdsSql(queuedIds.length))
      .all("space-a", ...queuedIds).map((row) => row.canonical_id);
    assert.deepEqual(reviewable.sort(), ["doi:a", "doi:c"]);

    const retained = retainReviewableScanWork({
      candidateIds: ["doi:a", "doi:b", "doi:c"],
      screens: [{ canonicalId: "doi:a" }, { canonicalId: "doi:c" }],
      deepIds: ["doi:a", "doi:b", "doi:c"],
      deepCompletedIds: ["doi:a", "doi:c"],
      rescueScreenIds: ["doi:b", "doi:c"],
    }, reviewable);
    assert.deepEqual(retained.candidateIds, ["doi:a", "doi:c"]);
    assert.deepEqual(retained.screens.map((screen) => screen.canonicalId), ["doi:a", "doi:c"]);
    assert.deepEqual(retained.deepIds, ["doi:a", "doi:c"]);
    assert.deepEqual(retained.deepCompletedIds, ["doi:a", "doi:c"]);
    assert.deepEqual(retained.rescueScreenIds, ["doi:c"]);
    assert.deepEqual(retained.candidateIds.filter((id) => !retained.screens.some((screen) => screen.canonicalId === id)), []);
    assert.deepEqual(retained.deepIds.filter((id) => !retained.deepCompletedIds.includes(id)), []);
  } finally {
    sqlite.close();
  }
});

test("review persistence is atomically suppressed before dismissal and later dismissal wins after persistence", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(`
      CREATE TABLE monitored_papers (id TEXT PRIMARY KEY, space_id TEXT, canonical_id TEXT);
      CREATE TABLE paper_feedback (
        id TEXT PRIMARY KEY, space_id TEXT, paper_id TEXT, feedback TEXT,
        UNIQUE(space_id, paper_id)
      );
      CREATE TABLE paper_insights (
        paper_id TEXT PRIMARY KEY, space_id TEXT, analysis_source TEXT, llm_recommended INTEGER
      );
      CREATE TABLE research_map_evidence_proposals (
        id TEXT PRIMARY KEY, space_id TEXT, paper_id TEXT, status TEXT
      );
      CREATE TABLE recommendation_audit_events (
        id TEXT PRIMARY KEY, space_id TEXT, paper_id TEXT, recommended INTEGER
      );
      INSERT INTO monitored_papers VALUES
        ('paper-before', 'space-a', 'doi:before'),
        ('paper-after', 'space-a', 'doi:after');
    `);

    const persistDecision = (paperId) => {
      const result = sqlite.prepare(`
        INSERT INTO paper_insights (paper_id, space_id, analysis_source, llm_recommended)
        SELECT ?, ?, 'deepseek', 1
        WHERE ${monitorPaperNotDismissedSql("?", "?")}
        ON CONFLICT(paper_id) DO UPDATE SET analysis_source = excluded.analysis_source,
          llm_recommended = excluded.llm_recommended
      `).run(paperId, "space-a", "space-a", paperId);
      const persisted = retainChangedMonitorWrites([paperId], [{ meta: { changes: result.changes } }]);
      for (const actualPaperId of persisted) {
        sqlite.prepare(`
          INSERT INTO research_map_evidence_proposals VALUES (?, ?, ?, 'pending')
        `).run(`proposal:${actualPaperId}`, "space-a", actualPaperId);
        sqlite.prepare(`
          INSERT INTO recommendation_audit_events (id, space_id, paper_id, recommended)
          SELECT ?, ?, ?, 1 WHERE ${monitorPaperNotDismissedSql("?", "?")}
        `).run(`audit:${actualPaperId}`, "space-a", actualPaperId, "space-a", actualPaperId);
      }
      return persisted.length;
    };
    const todayCount = (paperId) => sqlite.prepare(`
      SELECT COUNT(*) AS count FROM paper_insights insight
      WHERE insight.paper_id = ? AND insight.llm_recommended = 1
       AND ${monitorPaperNotDismissedSql("insight.space_id", "insight.paper_id")}
    `).get(paperId).count;

    sqlite.prepare("INSERT INTO paper_feedback VALUES (?, ?, ?, 'not_relevant')")
      .run("feedback-before", "space-a", "paper-before");
    assert.equal(persistDecision("paper-before"), 0);
    assert.equal(todayCount("paper-before"), 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM research_map_evidence_proposals WHERE paper_id = ?").get("paper-before").count, 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM recommendation_audit_events WHERE paper_id = ?").get("paper-before").count, 0);

    assert.equal(persistDecision("paper-after"), 1);
    assert.equal(todayCount("paper-after"), 1);
    sqlite.prepare("INSERT INTO paper_feedback VALUES (?, ?, ?, 'not_relevant')")
      .run("feedback-after", "space-a", "paper-after");
    sqlite.prepare("UPDATE research_map_evidence_proposals SET status = 'dismissed' WHERE space_id = ? AND paper_id = ?")
      .run("space-a", "paper-after");
    assert.equal(todayCount("paper-after"), 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM research_map_evidence_proposals WHERE paper_id = ? AND status = 'pending'").get("paper-after").count, 0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS count FROM recommendation_audit_events WHERE paper_id = ?").get("paper-after").count, 1);
  } finally {
    sqlite.close();
  }
});

function guidanceSnapshot(sqlite) {
  const tracks = sqlite.prepare(RESEARCH_GUIDANCE_TRACKS_SQL).all("space-a");
  const revisions = sqlite.prepare(RESEARCH_GUIDANCE_REVISIONS_SQL).get("space-a", "space-a", "space-a", "space-a", "space-a", "space-a", "space-a", "space-a");
  const confirmedEvidence = sqlite.prepare(RECENT_CONFIRMED_ROUTE_EVIDENCE_SQL).all("space-a");
  return {
    identity: researchGuidanceIdentity({
      tracks,
      preferenceRevision: revisions.preference_revision,
      feedbackRevision: revisions.feedback_revision,
      readingRevision: revisions.reading_revision,
      confirmedEvidenceRevision: revisions.confirmed_evidence_revision,
      synthesisRevision: revisions.synthesis_revision,
      problemRevision: revisions.problem_revision,
      problemAssessmentRevision: revisions.problem_assessment_revision,
      actionRunRevision: revisions.action_run_revision,
      confirmedEvidence,
    }),
    confirmedEvidence,
  };
}

test("interaction and confirmed route evidence change the durable guidance identity", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(`
      CREATE TABLE research_tracks (
        id TEXT PRIMARY KEY, space_id TEXT, user_role TEXT, depth_score INTEGER, support_score INTEGER,
        interaction_score INTEGER, intelligence_json TEXT, intelligence_updated_at TEXT,
        monitoring_status TEXT NOT NULL DEFAULT 'active'
      );
      CREATE TABLE research_preference_signals (space_id TEXT, active INTEGER, updated_at TEXT);
      CREATE TABLE paper_feedback (space_id TEXT, updated_at TEXT);
      CREATE TABLE paper_reading_progress (space_id TEXT, updated_at TEXT);
      CREATE TABLE monitored_papers (id TEXT PRIMARY KEY, space_id TEXT, canonical_id TEXT, title TEXT);
      CREATE TABLE research_map_evidence_proposals (
        id TEXT PRIMARY KEY, space_id TEXT, track_id TEXT, paper_id TEXT, map_role TEXT,
        confidence INTEGER, status TEXT, updated_at TEXT
      );
      CREATE TABLE research_syntheses (space_id TEXT, status TEXT, updated_at TEXT);
      CREATE TABLE research_problems (space_id TEXT, status TEXT, updated_at TEXT);
      CREATE TABLE research_problem_assessments (space_id TEXT, created_at TEXT);
      CREATE TABLE research_action_runs (space_id TEXT, status TEXT, updated_at TEXT);
      INSERT INTO research_tracks (id, space_id, user_role, depth_score, support_score, interaction_score, intelligence_json, intelligence_updated_at) VALUES
        ('track-a', 'space-a', 'core', 70, 25, 1, '{}', NULL);
      INSERT INTO monitored_papers VALUES
        ('paper-a', 'space-a', 'doi:10.1/a', 'A newly confirmed route theorem'),
        ('paper-b', 'space-a', 'doi:10.1/b', 'A provisional lead');
    `);
    const initial = guidanceSnapshot(sqlite);

    sqlite.prepare("UPDATE research_tracks SET interaction_score = 8 WHERE id = 'track-a'").run();
    const interacted = guidanceSnapshot(sqlite);
    assert.notEqual(interacted.identity, initial.identity);

    sqlite.prepare("INSERT INTO research_map_evidence_proposals VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run("pending-b", "space-a", "track-a", "paper-b", "frontier", 72, "pending", "2026-08-21 09:00:00");
    const pending = guidanceSnapshot(sqlite);
    assert.equal(pending.identity, interacted.identity);

    sqlite.prepare("INSERT INTO research_problems VALUES (?, ?, ?)")
      .run("space-a", "active", "2026-08-21 09:10:00");
    const problemDefined = guidanceSnapshot(sqlite);
    assert.notEqual(problemDefined.identity, pending.identity);

    sqlite.prepare("INSERT INTO research_problem_assessments VALUES (?, ?)")
      .run("space-a", "2026-08-21 09:20:00");
    const problemAssessed = guidanceSnapshot(sqlite);
    assert.notEqual(problemAssessed.identity, problemDefined.identity);

    sqlite.prepare("INSERT INTO research_action_runs VALUES (?, ?, ?)")
      .run("space-a", "ready", "2026-08-21 09:30:00");
    const actionExecuted = guidanceSnapshot(sqlite);
    assert.notEqual(actionExecuted.identity, problemAssessed.identity);

    sqlite.prepare("INSERT INTO research_map_evidence_proposals VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run("confirmed-a", "space-a", "track-a", "paper-a", "foundation", 91, "confirmed", "2026-08-21 10:00:00");
    const confirmed = guidanceSnapshot(sqlite);
    assert.notEqual(confirmed.identity, pending.identity);
    assert.deepEqual(confirmed.confirmedEvidence.map((item) => ({ title: item.title, role: item.map_role })), [
      { title: "A newly confirmed route theorem", role: "foundation" },
    ]);
  } finally {
    sqlite.close();
  }
});

function originForPaper(sqlite) {
  return sqlite.prepare(`
    SELECT COALESCE(audit_origin.source_key, fallback_origin.source_key, '') AS source_key,
      COALESCE(audit_origin.route_id, fallback_origin.route_id, '') AS route_id
    FROM monitored_papers paper
    LEFT JOIN ${LATEST_AUDIT_ROUTE_ORIGIN_SUBQUERY} audit_origin
      ON audit_origin.space_id = paper.space_id AND audit_origin.paper_id = paper.id
    LEFT JOIN ${PRE_REVIEW_ROUTE_ORIGIN_SUBQUERY} fallback_origin
      ON fallback_origin.space_id = paper.space_id AND fallback_origin.paper_id = paper.id
    WHERE paper.id = 'paper-a'
  `).get();
}

test("Today route provenance falls back only to route sources seen before review", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(`
      CREATE TABLE monitored_papers (id TEXT PRIMARY KEY, space_id TEXT, horizon TEXT, canonical_id TEXT);
      CREATE TABLE paper_insights (paper_id TEXT, space_id TEXT, updated_at TEXT);
      CREATE TABLE monitor_candidate_sources (
        id TEXT PRIMARY KEY, space_id TEXT, paper_id TEXT, source_key TEXT, query_key TEXT, first_seen_at TEXT
      );
      CREATE TABLE monitor_discovery_coverage (
        space_id TEXT, horizon TEXT, source_key TEXT, query_key TEXT, route_id TEXT
      );
      CREATE TABLE recommendation_audit_events (
        id TEXT PRIMARY KEY, space_id TEXT, paper_id TEXT, recommended INTEGER,
        reviewed_at TEXT, provenance_json TEXT
      );
      CREATE TABLE research_track_papers (
        id TEXT PRIMARY KEY, space_id TEXT, track_id TEXT, canonical_id TEXT,
        curation_status TEXT NOT NULL DEFAULT 'active'
      );
      INSERT INTO monitored_papers VALUES ('paper-a', 'space-a', 'years', 'doi:10.1/a');
      INSERT INTO paper_insights VALUES ('paper-a', 'space-a', '2026-08-21 10:00:00');
      INSERT INTO monitor_candidate_sources VALUES
        ('source-after', 'space-a', 'paper-a', 'crossref:topic', 'after', '2026-08-21 11:00:00');
      INSERT INTO monitor_discovery_coverage VALUES
        ('space-a', 'years', 'crossref:topic', 'after', 'track-after');
    `);

    assert.deepEqual({ ...originForPaper(sqlite) }, { source_key: "", route_id: "" });

    sqlite.prepare("INSERT INTO monitor_candidate_sources VALUES (?, ?, ?, ?, ?, ?)").run(
      "source-before", "space-a", "paper-a", "semantic_scholar:citations", "before", "2026-08-21 09:00:00",
    );
    sqlite.prepare("INSERT INTO monitor_discovery_coverage VALUES (?, ?, ?, ?, ?)").run(
      "space-a", "years", "semantic_scholar:citations", "before", "track-before",
    );

    assert.deepEqual({ ...originForPaper(sqlite) }, {
      source_key: "semantic_scholar:citations",
      route_id: "track-before",
    });

    sqlite.prepare("INSERT INTO recommendation_audit_events VALUES (?, ?, ?, ?, ?, ?)").run(
      "audit-route", "space-a", "paper-a", 1, "2026-08-21 10:00:01",
      JSON.stringify([{ sourceKey: "crossref:route-gap:track-audit", routeId: "track-audit" }]),
    );
    assert.deepEqual({ ...originForPaper(sqlite) }, {
      source_key: "crossref:route-gap:track-audit",
      route_id: "track-audit",
    });
  } finally {
    sqlite.close();
  }
});
