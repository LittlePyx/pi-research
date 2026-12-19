import assert from "node:assert/strict";
import test from "node:test";
import { glob } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

test("saved switch survives monitor GET and stale automatic starts on the built Worker", { timeout: 60000 }, async () => {
  const root = fileURLToPath(new URL("../dist/server/", import.meta.url));
  const modules = [];
  for await (const path of glob("**/*.js", { cwd: root })) modules.push({ type: "ESModule", path: root + path });
  assert.ok(modules.some(module => module.path === root + "index.js"),
    "Missing dist/server/index.js. Finish building the Worker before starting its integration tests.");
  const runtime = new Miniflare({
    cf: false, d1Databases: ["DB"], compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"],
    modulesRoot: root, modules: [
      { type: "ESModule", path: root + "search-fixture.js", contents: "export {default} from './index.js'" }, ...modules,
    ],
    outboundService: () => { throw Error("Paused search reached an external service"); },
  });
  let bound=false;
  const call = async (path, method = "GET", body, browser = "search-setting-test-browser") => {
    const response = await runtime.dispatchFetch("http://localhost" + path, {
      method, headers: { cookie: "pi_anonymous_workspace=" + browser + (browser==="search-setting-test-browser"&&bound?"; pi_workspace_account=scan-test":""), "Content-Type":"application/json", ...(bound?{"oai-authenticated-user-id":"scan-test","oai-authenticated-user-email":"scan@example.test"}:{}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    return [response.status, result];
  };
  try {
    const db = await runtime.getD1Database("DB");
    await call("/api/spaces");
    for (const id of ["paused", "kept"]) {
      await db.prepare("INSERT INTO research_spaces(id,name,member_name,owner_user_id) VALUES(?,?,?,?)")
        .bind(id,id,"Test","anonymous:search-setting-test-browser").run();
    }
    const patch = async (enabled, browser) => call("/api/monitor", "PATCH", { spaceId:"paused", autoSearchEnabled:enabled }, browser);
    const read = async id => call("/api/monitor?spaceId=" + id);
    assert.equal((await patch(false, "another-space-test-browser"))[0], 404);
    const [status, saved] = await patch(false);
    assert.equal(status, 200, JSON.stringify(saved).slice(0,400));
    assert.equal(saved.monitor.automation.userEnabled, false);
    for (const id of ["paused","kept","paused"]) {
      const [code, state] = await read(id);
      assert.equal(code,200);
      assert.equal(state.monitor.automation.userEnabled,id !== "paused");
    }
    for (const trigger of ["scheduled","visit"]) {
      const [code,state] = await call("/api/monitor?pipeline=1", "POST", {spaceId:"paused", trigger, action:"start", dailyVisit:true});
      assert.equal(code,200);
      assert.equal(state.monitor.automation.paused,true);
    }
    const jobs = await db.prepare("SELECT count(*) n FROM monitor_scan_jobs WHERE space_id=?").bind("paused").first();
    assert.equal(jobs.n,0);
    assert.equal((await patch(true))[0],403);
    await db.exec("CREATE TABLE workspace_accounts (account_id TEXT PRIMARY KEY,owner_user_id TEXT UNIQUE); INSERT INTO workspace_accounts VALUES ('scan-test','anonymous:search-setting-test-browser');");
    bound=true;
    const [, resumed] = await patch(true);
    assert.equal(resumed.monitor.automation.userEnabled,true);
  } finally {
    await runtime.dispose();
  }
});
