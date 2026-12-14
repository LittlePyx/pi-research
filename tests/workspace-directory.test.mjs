import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {guestDirectory,workspaceDirectory,workspaceUnavailable} from "../lib/workspace-directory.ts";

test("an existing directory never depends on figure or route migrations and notices later bindings",async()=>{
 const sqlite=new DatabaseSync(":memory:");
 const db={prepare:sql=>({first:async()=>sqlite.prepare(sql).get()})};
 let calls=0;
 const initialize=async()=>{
   if(++calls>1) throw Error("Unrelated repair unavailable");
   sqlite.exec("CREATE TABLE research_spaces (id TEXT PRIMARY KEY)");
 };
 try{
   assert.deepEqual(await workspaceDirectory(db,initialize),{accounts:false,deletions:false});
   sqlite.exec("CREATE TABLE workspace_accounts (account_id TEXT PRIMARY KEY)");
   assert.deepEqual(await workspaceDirectory(db,initialize),{accounts:true,deletions:false});
   sqlite.exec("CREATE TABLE research_space_deletions (space_id TEXT PRIMARY KEY)");
   const contexts=await Promise.all(Array.from({length:12},()=>workspaceDirectory(db,initialize)));
   assert(contexts.every(v=>v.accounts && v.deletions));
   assert.equal(calls,1);
 }finally{sqlite.close()}
});

test("directory failure never falls back to another identity or leaks a provider error",async()=>{
 let bootstraps=0;
 for(const read of [async()=>{throw Error("D1_ERROR example")},async()=>null,async()=>({spaces:1}),async()=>({spaces:1,accounts:"1",deletions:0})]){
   await assert.rejects(()=>workspaceDirectory({prepare:()=>({first:read})},async()=>{bootstraps++}));
 }
 assert.equal(bootstraps,0);
 await assert.rejects(()=>workspaceDirectory({prepare:()=>({first:async()=>({spaces:0,accounts:0,deletions:0})})},async()=>{}));
 const logs=[],warn=console.warn;
 try{
  console.warn=(...args)=>logs.push(args);
  const r=workspaceUnavailable("initialize",Error("D1_ERROR private-source-name"));
  assert.equal(r.status,503);
  assert.equal(r.headers.get("Retry-After"),"1");
  assert.match(r.headers.get("Cache-Control"),/no-store/);
  assert.equal(r.headers.get("Set-Cookie"),null);
  assert.doesNotMatch(await r.text(),/private-source-name|D1_ERROR/);
 }finally{console.warn=warn}
 assert.doesNotMatch(JSON.stringify(logs),/private-source-name|D1_ERROR/);
});

test('a guest count and the current binding come from one read, without sharing state across tabs',async()=>{
 const sql=new DatabaseSync(':memory:');
 let reads=0;
 const db={prepare:statement=>({bind:(...args)=>({first:async()=>{
  reads++;
  return sql.prepare(statement).get(...args);
 }})})};
 try {
  assert.equal(await guestDirectory(db,'first'),undefined);
  sql.exec("CREATE TABLE research_spaces(owner_user_id TEXT); INSERT INTO research_spaces VALUES('anonymous:first'),('anonymous:other'),('anonymous:first');");
  assert.equal(await guestDirectory(db,'first'),undefined);
  sql.exec("CREATE TABLE workspace_accounts(account_id TEXT PRIMARY KEY,owner_user_id TEXT NOT NULL UNIQUE)");
  reads=0;
  const before=await Promise.all(['first','other','empty'].map(id=>guestDirectory(db,id)));
  assert.deepEqual(before,[{locked:false,spaceCount:2},{locked:false,spaceCount:1},{locked:false,spaceCount:0}]);
  assert.equal(reads,3);
  sql.exec("INSERT INTO workspace_accounts VALUES ('a','anonymous:first')");
  assert.deepEqual(await guestDirectory(db,'first'),{locked:true,spaceCount:0});
  assert.deepEqual(await guestDirectory(db,'other'),{locked:false,spaceCount:1});
  assert.equal(reads,5);
  sql.exec('DROP TABLE research_spaces');
  assert.equal(await guestDirectory(db,'first'),undefined);
 } finally {sql.close()}
});

test('guest lookup fails closed for unexpected errors or malformed counts',async()=>{
 const read=value=>guestDirectory({prepare:()=>({bind:()=>({first:async()=>{
   if(value instanceof Error)throw value;
   return value;
 }})})},'first');
 for (const value of [null,{}, {locked:0,n:null},{locked:1,n:2},{locked:0,n:-1},
   {locked:'0',n:0},{locked:0,n:0.5},{locked:0,n:'0'},{locked:2,n:0},
   new Error('D1_ERROR: no such column: account_id'),new Error('D1_ERROR: no such table: workspace_accounts_log'),
   new Error('SQLITE_BUSY: database is locked'),new Error('D1 unavailable')]) {
   await assert.rejects(read(value));
 }
 assert.equal(await read(new Error('D1_ERROR: no such table: main.workspace_accounts: SQLITE_ERROR')),undefined);
});
