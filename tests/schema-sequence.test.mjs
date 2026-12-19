import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { schemaInitializer, schemaSequence } from "../lib/schema-initialization.ts";

function fixture(t, markers) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  if (markers) {
    sql.exec("CREATE TABLE pi_schema_bootstrap(revision TEXT PRIMARY KEY)");
    for (const revision of markers) sql.prepare("INSERT INTO pi_schema_bootstrap VALUES (?)").run(revision);
  }
  const queries = [];
  const db = {
    prepare(text) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() {
          queries.push(text);
          return sql.prepare(text).get(...params) || null;
        },
        async run() {
          queries.push(text);
          return sql.prepare(text).run(...params);
        },
      };
    },
  };
  return {db, queries, sql};
}
const names = ["base", "figures", "routes"];
const setup = work => schemaSequence(...names.map(name => schemaInitializer(() => work(name), name)));

test("completed schema markers use one read on a cold binding and never reuse another database's result", async t => {
  const first = fixture(t, ["obsolete", ...names]);
  const second = fixture(t, ["obsolete", "base", "routes"]);
  const called = [];
  const ensure = setup(async step => called.push(step));
  await Promise.all([ensure(first.db), ensure(first.db)]);
  await ensure(first.db);
  assert.deepEqual(called, []);
  assert.equal(first.queries.length, 1);
  assert.match(first.queries[0], /^SELECT/i);
  await ensure(second.db);
  assert.deepEqual(called, ["figures"]);
  assert.equal(second.sql.prepare("SELECT count(*) n FROM pi_schema_bootstrap").get().n, 4);
});

test("new database repairs remain ordered, interrupted work has no marker and is retried", async t => {
  const {db, sql, queries} = fixture(t);
  const called = [];
  const ensure = setup(async step => {
    called.push(step);
    if (step === "figures" && called.length === 2) throw Error("interrupted");
  });
  await assert.rejects(ensure(db), /interrupted/);
  assert.deepEqual(called, ["base", "figures"]);
  assert.deepEqual(sql.prepare("SELECT revision FROM pi_schema_bootstrap").all().map(x => x.revision), ["base"]);
  await ensure(db);
  assert.deepEqual(called, ["base", "figures", "figures", "routes"]);
  queries.length = 0;
  await setup(async () => assert.fail("should be complete"))(db);
  assert.equal(queries.length, 1);
});

test("busy or unrelated schema errors are not treated as an uninitialized workspace", async t => {
  const {db, queries} = fixture(t, names);
  const ensure = setup(async () => assert.fail("must not migrate"));
  const prepare = db.prepare;
  for (const error of ["D1 unavailable", "no such table: pi_schema_bootstrap_old", "no such table: other"]) {
    db.prepare = () => { throw Error(error); };
    await assert.rejects(ensure(db), {message:error});
  }
  db.prepare = prepare;
  await ensure(db);
  assert.equal(queries.length, 1);
});
