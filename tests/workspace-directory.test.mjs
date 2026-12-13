import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {workspaceDirectory,workspaceUnavailable} from "../lib/workspace-directory.ts";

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
