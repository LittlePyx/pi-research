import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {runInWorkerScope} from "../lib/worker-scope.ts";
import {checkGuestSpaces, takeGuestSpaces} from "../lib/guest-spaces.ts";

function fixture(t) {
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec(`
    CREATE TABLE workspace_accounts(account_id TEXT PRIMARY KEY,owner_user_id TEXT NOT NULL UNIQUE);
    CREATE TABLE research_space_deletions(space_id TEXT PRIMARY KEY,deleted_at TEXT);
    CREATE TABLE research_spaces(id TEXT PRIMARY KEY,name TEXT,member_name TEXT,description TEXT,
      accent TEXT,preferred_locale TEXT,created_at TEXT,owner_user_id TEXT);
    CREATE INDEX spaces_owner ON research_spaces(owner_user_id);
    INSERT INTO research_spaces(id,created_at,owner_user_id) VALUES
      ('second','2026-05-01','anonymous:a'),('other','2026-04-20','anonymous:b'),
      ('first','2026-04-10','anonymous:a');
    INSERT INTO research_space_deletions VALUES ('second','2026-05-02');
  `);
  const calls=[];
  const db={prepare:q=>({bind:(...args)=>({all:async()=>{
    const results=sql.prepare(q).all(...args);
    calls.push(results);
    return {success:true,results};
  }})})};
  return {sql,db,calls};
}

test("guest listing reuses one authorized snapshot in order, including the deletion marker",async t=>{
  const {db,calls}=fixture(t);
  await runInWorkerScope(async()=>{
    assert.equal(await checkGuestSpaces(db,"a"),false);
    const rows=takeGuestSpaces(db,"anonymous:a");
    assert.deepEqual(rows.map(r=>[r.id,r.deleted_at]),[["first",null],["second","2026-05-02"]]);
    assert.equal(takeGuestSpaces(db,"anonymous:a"),undefined);
    assert.equal(calls.length,1);
  });
  await runInWorkerScope(async()=>{
    assert.equal(await checkGuestSpaces(db,"empty"),false);
    assert.deepEqual(takeGuestSpaces(db,"anonymous:empty"),[]);
  });
});

test("a new account binding prevents any space data from leaving the query even for a returning guest",async t=>{
  const {db,calls,sql}=fixture(t);
  await runInWorkerScope(async()=>assert.equal(await checkGuestSpaces(db,"a"),false));
  sql.exec("INSERT INTO workspace_accounts VALUES ('bound','anonymous:a')");
  await runInWorkerScope(async()=>{
    assert.equal(await checkGuestSpaces(db,"a"),true);
    assert.equal(takeGuestSpaces(db,"anonymous:a"),undefined);
    assert.equal(calls[1].length,1);
    for(const [key,value] of Object.entries(calls[1][0])) assert.equal(value,key==="locked"?1:null);
  });
  sql.exec("DELETE FROM workspace_accounts");
  await runInWorkerScope(async()=>assert.equal(await checkGuestSpaces(db,"a"),false));
});

test("concurrent directory reads are isolated by invocation, binding and owner",async t=>{
  const {db}=fixture(t);
  await Promise.all(Array.from({length:30},(_,i)=>runInWorkerScope(async()=>{
    const id=i%2?"a":"b";
    assert.equal(await checkGuestSpaces(db,id),false);
    await new Promise(done=>setImmediate(done));
    assert.deepEqual(takeGuestSpaces(db,"anonymous:"+id).map(r=>r.id),id==="a"?["first","second"]:["other"]);
  })));
  for (const [binding,owner] of [[{},"anonymous:a"],[db,"anonymous:b"]]) {
    await runInWorkerScope(async()=>{
      await checkGuestSpaces(db,"a");
      assert.equal(takeGuestSpaces(binding,owner),undefined);
      assert.equal(takeGuestSpaces(db,"anonymous:a"),undefined);
    });
  }
});

test("legacy tables defer to the complete binding and directory checks",async t=>{
  for(const name of ["workspace_accounts","research_spaces","research_space_deletions"]){
    const {db,sql}=fixture(t);
    sql.exec("DROP TABLE "+name);
    await runInWorkerScope(async()=>{
      assert.equal(await checkGuestSpaces(db,"a"),undefined);
      assert.equal(takeGuestSpaces(db,"anonymous:a"),undefined);
    });
  }
});

test("missing or inconsistent directory decisions cannot authorize access or create an empty listing",async()=>{
  for(const value of [new Error("no such column: workspace_accounts"),new Error("no such table: workspace_accounts_old"),
    new Error("D1_ERROR"),{success:false,results:[{id:null,locked:0}]},
    ...[[],[{}],[{id:"a"}],[{locked:0}],[{locked:"0",id:null}],
      [{locked:0,id:"a"},{locked:1,id:null}],[{locked:0,id:null},{locked:0,id:"a"}]]
      .map(results=>({success:true,results}))]) {
    const db={prepare:()=>({bind:()=>({all:async()=>{if(value instanceof Error)throw value;return value}})})};
    await runInWorkerScope(async()=>{
      await assert.rejects(()=>checkGuestSpaces(db,"a"));
      assert.equal(takeGuestSpaces(db,"anonymous:a"),undefined);
    });
  }
});
