import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { applyInitialSearchPauses, AUTOMATIC_CLAIM_GUARD, SET_SPACE_SEARCH_SQL } from "../lib/monitor-search-setting.mjs";
import { recordMonitorVisitActivity, todayMonitorWakeAt } from "../lib/monitor-automation.mjs";
import { SCHEDULED_MONITOR_SPACE_SQL } from "../lib/monitor-scheduler.mjs";

test("an explicit per-space choice survives reopen, scheduled sweeps and a stale claim", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`CREATE TABLE research_spaces(id TEXT PRIMARY KEY, owner_user_id TEXT);
      CREATE TABLE monitor_runs(id TEXT PRIMARY KEY, space_id TEXT UNIQUE, status TEXT DEFAULT 'ready',
        automation_pause_reason TEXT DEFAULT '', automation_paused_at TEXT, last_user_activity_at TEXT,
        scheduled_runs_since_activity INTEGER DEFAULT 0, next_run_at TEXT, lock_expires_at TEXT, last_run_at TEXT,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
      INSERT INTO research_spaces VALUES ('paused','anonymous:a'),('kept','anonymous:b');
      INSERT INTO monitor_runs(id,space_id) VALUES ('a','paused'),('b','kept');`);
    db.exec(readFileSync(new URL("../drizzle/0075_space_auto_search.sql", import.meta.url), "utf8"));
    const database = {
      prepare: sql => ({ bind: (...args) => ({ run: () => db.prepare(sql).run(...args) }) }),
      batch: statements => statements.map(statement => statement.run()),
    };
    const eligible = () => db.prepare(SCHEDULED_MONITOR_SPACE_SQL).all(10).map(row => row.id).sort();
    const setting = id => db.prepare("SELECT auto_search_enabled FROM monitor_runs WHERE space_id=?").get(id).auto_search_enabled;
    assert.deepEqual(eligible(), ["kept", "paused"]);
    await applyInitialSearchPauses(database, "paused");
    await recordMonitorVisitActivity(database, "paused");
    assert.ok(db.prepare("SELECT last_user_activity_at FROM monitor_runs WHERE space_id='paused'").get().last_user_activity_at);
    assert.equal(setting("paused"), 0);
    assert.equal(setting("kept"), null);
    assert.deepEqual(eligible(), ["kept"]);
    assert.equal(todayMonitorWakeAt({status:"error", scanJob:{nextRetryAt:"2020-01-01"}, automation:{userEnabled:false}}), null);
    assert.equal(db.prepare("UPDATE monitor_runs SET status='scanning' WHERE space_id=?" + AUTOMATIC_CLAIM_GUARD).run("paused").changes, 0);
    db.prepare(SET_SPACE_SEARCH_SQL).run("unused","paused",1);
    await applyInitialSearchPauses(database, "paused");
    assert.deepEqual(eligible(), ["kept","paused"]);
    db.prepare(SET_SPACE_SEARCH_SQL).run("unused","paused",0);
    await recordMonitorVisitActivity(database, "paused");
    assert.deepEqual(eligible(), ["kept"]);
  } finally {
    db.close();
  }
});
