import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {createCrossrefReader} from "../lib/discovery/crossref-reader.ts";
import {reserveCrossrefSearch} from "../lib/discovery/crossref-capacity.ts";

import { ExternalSourceCooldownError, fetchExternalSource } from "../lib/external-source-throttle.ts";

function d1Database(sqlite) {
  return {
    prepare(sql) {
      let bindings = [];
      const statement = {
        bind(...values) { bindings = values; return statement; },
        async first() { return sqlite.prepare(sql).get(...bindings) ?? null; },
        async all() { return { results: sqlite.prepare(sql).all(...bindings) }; },
        async run() {
          const result = sqlite.prepare(sql).run(...bindings);
          return { meta: { changes: Number(result.changes || 0) } };
        },
      };
      return statement;
    },
    async batch(statements) { return Promise.all(statements.map((statement) => statement.run())); },
  };
}

function throttleDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE external_source_throttles (
      source_key TEXT PRIMARY KEY NOT NULL,
      failure_count INTEGER NOT NULL DEFAULT 0,
      next_allowed_at TEXT,
      last_status INTEGER NOT NULL DEFAULT 0,
      lease_token TEXT,
      lease_expires_at TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  return sqlite;
}

test("a 429 opens one durable source circuit and blocks repeated requests", async () => {
  const sqlite = throttleDatabase();
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let now = Date.parse("2026-08-27T10:00:00.000Z");
  globalThis.fetch = async () => {
    requestCount += 1;
    return new Response(null, { status: 429, headers: { "Retry-After": "120" } });
  };
  try {
    const context = { database: d1Database(sqlite), sourceKey: "openalex", maxInlineWaitMs: 0, now: () => now };
    await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, context), (error) => {
      assert.ok(error instanceof ExternalSourceCooldownError);
      assert.equal(error.retryAfterSeconds, 120);
      assert.equal(error.lastStatus, 429);
      return true;
    });
    await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, context), ExternalSourceCooldownError);
    assert.equal(requestCount, 1);
    assert.deepEqual({ ...sqlite.prepare(
      "SELECT source_key, failure_count, last_status, lease_token, lease_expires_at FROM external_source_throttles",
    ).get() }, {
      source_key: "openalex",
      failure_count: 1,
      last_status: 429,
      lease_token: null,
      lease_expires_at: null,
    });

    now += 121_000;
    globalThis.fetch = async () => {
      requestCount += 1;
      return Response.json({ results: [] });
    };
    const recovered = await fetchExternalSource("https://api.openalex.org/works", {}, context);
    assert.equal(recovered.status, 200);
    assert.equal(requestCount, 2);
    assert.deepEqual({ ...sqlite.prepare(
      "SELECT failure_count, last_status, lease_token, lease_expires_at FROM external_source_throttles WHERE source_key = 'openalex'",
    ).get() }, { failure_count: 0, last_status: 200, lease_token: null, lease_expires_at: null });
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});

test("one cooling provider does not block a healthy provider", async () => {
  const sqlite = throttleDatabase();
  const originalFetch = globalThis.fetch;
  let now = Date.parse("2026-08-27T10:00:00.000Z");
  globalThis.fetch = async (url) => String(url).includes("openalex")
    ? new Response(null, { status: 429, headers: { "Retry-After": "300" } })
    : Response.json({ message: "healthy" });
  try {
    const database = d1Database(sqlite);
    await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, {
      database, sourceKey: "openalex", maxInlineWaitMs: 0, now: () => now,
    }), ExternalSourceCooldownError);
    const response = await fetchExternalSource("https://api.crossref.org/works", {}, {
      database, sourceKey: "crossref", maxInlineWaitMs: 0, now: () => now,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(sqlite.prepare(
      "SELECT source_key, failure_count, last_status FROM external_source_throttles ORDER BY source_key",
    ).all().map((row) => ({ ...row })), [
      { source_key: "crossref", failure_count: 0, last_status: 200 },
      { source_key: "openalex", failure_count: 1, last_status: 429 },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});

test("provider retry deadlines beyond four hours are preserved without premature network requests", async () => {
  for (const dateHeader of [false, true]) {
    const sqlite = throttleDatabase();
    const originalFetch = globalThis.fetch;
    let now = Date.parse("2026-09-08T10:00:00Z");
    const deadline = now + 24 * 60 * 60 * 1000;
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(null, { status: 429, headers: {
        "Retry-After": dateHeader ? new Date(deadline).toUTCString() : "86400",
      } });
    };
    try {
      const context = { database: d1Database(sqlite), sourceKey: "openalex", maxInlineWaitMs: 0, now: () => now };
      await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, context), error => {
        assert.equal(error.retryAfterSeconds, 86400); return true;
      });
      assert.equal(sqlite.prepare("SELECT next_allowed_at FROM external_source_throttles").get().next_allowed_at, new Date(deadline).toISOString());
      now += 5 * 60 * 60 * 1000;
      await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, context), ExternalSourceCooldownError);
      assert.equal(calls, 1);
      assert.equal(sqlite.prepare("SELECT failure_count FROM external_source_throttles").get().failure_count, 1);
      now = deadline;
      globalThis.fetch = async () => { calls += 1; return Response.json({ results: [] }); };
      assert.equal((await fetchExternalSource("https://api.openalex.org/works", {}, context)).status, 200);
      assert.equal(calls, 2);
    } finally { globalThis.fetch = originalFetch; sqlite.close(); }
  }
});

test("retryable server failures use a bounded retry and then recover", async () => {
  const sqlite = throttleDatabase();
  const originalFetch = globalThis.fetch;
  let requestCount = 0;
  let now = Date.parse("2026-08-27T10:00:00.000Z");
  globalThis.fetch = async () => {
    requestCount += 1;
    return requestCount === 1 ? new Response(null, { status: 503 }) : Response.json({ results: [] });
  };
  try {
    const response = await fetchExternalSource("https://api.openalex.org/works", {}, {
      database: d1Database(sqlite), sourceKey: "openalex", maxInlineWaitMs: 3_000,
      now: () => now, wait: async (milliseconds) => { now += milliseconds; },
    });
    assert.equal(response.status, 200);
    assert.equal(requestCount, 2);
    assert.deepEqual({ ...sqlite.prepare(
      "SELECT failure_count, last_status FROM external_source_throttles WHERE source_key = 'openalex'",
    ).get() }, { failure_count: 0, last_status: 200 });
  } finally {
    globalThis.fetch = originalFetch;
    sqlite.close();
  }
});

test("unrepresentable provider retry deadlines use safe finite fallback", async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const header of ["1e999", "1000000000000000", "not-a-deadline"]) {
      const sqlite = throttleDatabase();
      try {
        const now = Date.parse("2026-09-08T10:00:00Z");
        globalThis.fetch = async () => new Response(null, { status: 429, headers: { "Retry-After": header } });
        await assert.rejects(fetchExternalSource("https://api.openalex.org/works", {}, {
          database: d1Database(sqlite), sourceKey: "openalex", maxInlineWaitMs: 0, now: () => now,
        }), error => { assert.ok(error instanceof ExternalSourceCooldownError); return true; });
        assert.equal(sqlite.prepare("SELECT next_allowed_at FROM external_source_throttles").get().next_allowed_at,
          new Date(now + 60000).toISOString());
      } finally { sqlite.close(); }
    }
  } finally { globalThis.fetch = originalFetch; }
});

test("every production OpenAlex path uses the shared D1 source circuit", async () => {
  const [monitor, researchMap, researchNetwork, schema, repository] = await Promise.all([
    readFile(new URL("../app/api/monitor/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/research-map/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/research-network/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/repository.ts", import.meta.url), "utf8"),
  ]);
  assert.match(monitor, /fetchExternalSource\(endpoint, options, \{ database, sourceKey: "openalex" \}\)/);
  assert.match(monitor, /fetchOpenAlexAbstracts\(database: D1Database/);
  assert.match(monitor, /\{ database, sourceKey: "datacite" \}/);
  assert.match(researchMap, /fetchOpenAlex\(database: D1Database/);
  assert.match(researchMap, /discoverCandidates\(database, \[direction\]/);
  assert.match(researchNetwork, /database: budget\.database, sourceKey: "openalex"/);
  assert.match(researchNetwork, /remaining: OPENALEX_CALL_LIMIT, database/);
  assert.match(researchNetwork, /if \(error instanceof ExternalSourceCooldownError\) circuitOpen = true/);
  assert.match(researchNetwork, /if \(circuitOpen\) break/);
  assert.match(schema, /external_source_throttles/);
  assert.match(repository, /CREATE TABLE IF NOT EXISTS external_source_throttles/);
});

test("expired queued lookups exit before a slow predecessor and leave provider health untouched", {timeout:5000}, async () => {
  const sqlite=throttleDatabase();
  const original=globalThis.fetch;
  const entered=Promise.withResolvers(), release=Promise.withResolvers();
  let now=Date.now(),calls=0;
  const context={database:d1Database(sqlite),sourceKey:"datacite",now:()=>now,wait:async ms=>{now+=ms}};
  globalThis.fetch=async()=>{calls++;entered.resolve();await release.promise;return Response.json({})};
  try {
    const url="https://api.datacite.org/dois";
    const slow=fetchExternalSource(url,{},context);
    await entered.promise;
    const stop=new AbortController();
    const waiting=fetchExternalSource(url,{signal:stop.signal},context);
    stop.abort();
    await assert.rejects(waiting,error=>error.name==="AbortError");
    await assert.rejects(fetchExternalSource(url,{signal:stop.signal},context),error=>error.name==="AbortError");
    assert.equal(calls,1);
    release.resolve();
    await slow;
    await fetchExternalSource(url,{},context);
    assert.equal(calls,2);
    const row=sqlite.prepare("SELECT * FROM external_source_throttles").get();
    assert.equal(row.failure_count,0);
    assert.equal(row.last_status,200);
    assert.equal(row.lease_token,null);
  }finally{release.resolve();globalThis.fetch=original;sqlite.close()}
});

test("the generated migration creates the durable source circuit lookup", async () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    sqlite.exec(await readFile(new URL("../drizzle/0048_dry_jazinda.sql", import.meta.url), "utf8"));
    const columns = sqlite.prepare("PRAGMA table_info(external_source_throttles)").all();
    assert.deepEqual(columns.map((column) => column.name), [
      "source_key", "failure_count", "next_allowed_at", "last_status",
      "lease_token", "lease_expires_at", "updated_at",
    ]);
    assert.equal(columns.find((column) => column.name === "source_key")?.pk, 1);
    const plan = sqlite.prepare(
      "EXPLAIN QUERY PLAN SELECT failure_count FROM external_source_throttles WHERE source_key = ?",
    ).all("openalex");
    assert.match(plan.map((row) => row.detail).join("\n"), /sqlite_autoindex_external_source_throttles_1/);
  } finally {
    sqlite.close();
  }
});

test("the next window can wait for a brief outage but never ignores a server's Retry-After", async () => {
  const sqlite=throttleDatabase(), originalFetch=globalThis.fetch;
  const start=Date.parse("2026-08-27T10:00:00Z");
  let now=start;
  const sent=[];
  globalThis.fetch=async()=>{
    sent.push(now-start);
    if(sent.length<=2)return new Response(null,{status:503});
    if(sent.length===3)return Response.json({ok:true});
    return new Response(null,{status:503,headers:{"Retry-After":"120"}});
  };
  const read=maxInlineWaitMs=>fetchExternalSource("https://www.ebi.ac.uk",{},{
    database:d1Database(sqlite),sourceKey:"europe-pmc-figure-search",maxRetries:0,
    maxInlineWaitMs,now:()=>now,wait:async ms=>{now+=ms;},
  });
  try{
    assert.equal((await read(450)).status,503);
    now+=250;
    assert.equal((await read(2000)).status,503);
    now+=2350;
    await assert.rejects(read(450),ExternalSourceCooldownError);
    assert.equal((await read(4000)).status,200);
    assert.deepEqual(sent,[0,2000,6000]);
    now+=1000;
    assert.equal((await read(450)).status,503);
    await assert.rejects(read(4000),error=>error.lastStatus===503 && error.retryAfterSeconds===120);
    assert.deepEqual(sent,[0,2000,6000,7000]);
  } finally {
    globalThis.fetch=originalFetch;
    sqlite.close();
  }
});

for(const status of [429,503])test("Retry-After on "+status+" spans windows, includes warm readers and expires without a scan", async () => {
  const sqlite=throttleDatabase();
  const endpoint=new URL("https://api.crossref.org/works?query=paper");
  let calls=0;
  const respond=async()=>{
    calls++;
    return calls===1 ? new Response(null,{status,headers:{"Retry-After":"120"}})
      : Response.json({message:{items:[]}});
  };
  const fresh=()=>createCrossrefReader(respond,d1Database(sqlite));
  const pending=fresh();
  try {
    const reader=fresh(), error=new RegExp("returned "+status+"\\b");
    await assert.rejects(reader.read(endpoint,"directory",Date.now()+5000),error);
    assert.equal(reader.metrics.directory429s,status===429?1:0);
    const row=sqlite.prepare("SELECT * FROM external_source_throttles WHERE last_status=?").get(status);
    assert.ok(Date.parse(row.next_allowed_at)>Date.now()+110_000);
    assert.equal(row.lease_token,null);
    await assert.rejects(reader.read(new URL("https://api.crossref.org/works?query=next"),"search",Date.now()+5000),error);
    await assert.rejects(pending.read(endpoint,"search",Date.now()+5000),error);
    await assert.rejects(fresh().read(endpoint,"directory",Date.now()+5000),error);
    assert.equal(calls,1);
    sqlite.exec("UPDATE external_source_throttles SET next_allowed_at='2000-01-01T00:00:00.000Z'");
    assert.deepEqual((await fresh().read(endpoint,"directory",Date.now()+5000)).items,[]);
    assert.equal(calls,2);
  } finally {sqlite.close();}
});

test("in-flight success and late releases cannot clear another reader's cooldown",async()=>{
  const sqlite=throttleDatabase();
  const reserve=()=>reserveCrossrefSearch(d1Database(sqlite),Date.now()+5000,500);
  try {
    const first=await reserve();
    sqlite.exec("UPDATE external_source_throttles SET next_allowed_at='2000-01-01T00:00:00.000Z'");
    const other=await reserve();
    const until=Date.now()+90_000;
    await other(429,until);
    await first(200,0);
    const current=sqlite.prepare("SELECT next_allowed_at FROM external_source_throttles WHERE last_status=429").get();
    assert.equal(Date.parse(current.next_allowed_at),until);
    await assert.rejects(reserve(),/429/);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM external_source_throttles WHERE lease_token IS NOT NULL").get().n,0);
  } finally {sqlite.close();}
});

test("three occupied Crossref slots reject expired requests and an abandoned lease can recover",async()=>{
  const sqlite=throttleDatabase();
  const start=async()=>{
    sqlite.exec("UPDATE external_source_throttles SET next_allowed_at='2000-01-01T00:00:00.000Z'");
    return reserveCrossrefSearch(d1Database(sqlite),Date.now()+5000,500);
  };
  try {
    const old=await start(),b=await start(),c=await start();
    // All three requests are active even though the start interval
    // has elapsed. The deadline must still prevent a fourth request.
    sqlite.exec("UPDATE external_source_throttles SET next_allowed_at='2000-01-01T00:00:00.000Z'");
    const db=d1Database(sqlite);
    const reader=createCrossrefReader(async()=>{assert.fail("no provider request when full");},db);
    await assert.rejects(reader.read(new URL("https://api.crossref.org/works"),"search",Date.now()+50),/timed out/);
    sqlite.exec("UPDATE external_source_throttles SET lease_expires_at='2000-01-01T00:00:00.000Z' WHERE source_key='crossref_list_1'");
    const replacement=await start();
    await old(200,0);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM external_source_throttles WHERE lease_token IS NOT NULL").get().n,3);
    await Promise.all([replacement(200,0),b(200,0),c(200,0)]);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM external_source_throttles WHERE lease_token IS NOT NULL").get().n,0);
  } finally {sqlite.close();}
});

test("the shared list interval still applies after a quick response releases its slot",async()=>{
  const sqlite=throttleDatabase();
  try {
    const db=d1Database(sqlite);
    const release=await reserveCrossrefSearch(db,Date.now()+5000,500);
    await release(200,0);
    const row=sqlite.prepare("SELECT * FROM external_source_throttles").get();
    assert.equal(row.lease_token,null);
    const reader=createCrossrefReader(async()=>{assert.fail("must defer after a quick success");},db);
    await assert.rejects(reader.read(new URL("https://api.crossref.org/works"),"directory",Date.now()+50),/timed out/);
  } finally {sqlite.close();}
});
