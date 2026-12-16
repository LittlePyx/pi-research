import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {deletedSpaceRequest, spaceDeletionAvailable} from "../lib/space-deletion.ts";

const owner="local-reader-00000000001";
const load=(db,query="spaceId=archived",data)=>deletedSpaceRequest(new Request("https://localhost/api/monitor?"+query,{
 headers:{cookie:"pi_anonymous_workspace="+owner},
 ...(data?{method:"POST",body:JSON.stringify(data)}:{})
}),db);
function fixture(t){
 const sqlite=new DatabaseSync(":memory:");
 t.after(()=>sqlite.close());
 const calls=[];
 const db={prepare(sql){
   let values=[];
   return {
    bind(...params){values=params;return this},
    async first(){
     calls.push(sql);
     return sqlite.prepare(sql).get(...values)??null;
    }
   };
 }};
 const spaces=()=>sqlite.exec("CREATE TABLE research_spaces(id TEXT PRIMARY KEY,owner_user_id TEXT);"+
  "INSERT INTO research_spaces VALUES('archived','anonymous:"+owner+"'),('open','anonymous:"+owner+"'),('different','another owner');");
 const deleted=()=>sqlite.exec("CREATE TABLE research_space_deletions(space_id TEXT PRIMARY KEY);"+
  "INSERT INTO research_space_deletions VALUES('archived'),('different');");
 return {sqlite,calls,db,spaces,deleted};
}

test("the first single-space read checks the owner and deletion together and never caches the decision",async t=>{
 const {sqlite,calls,db,spaces,deleted}=fixture(t);
 spaces();deleted();
 assert.equal(await load(db),true);
 assert.equal(calls.length,1);
 assert.equal(await spaceDeletionAvailable(db),true);
 assert.equal(calls.length,1);
 assert.equal(await load(db,"space=different"),false);
 assert.equal(await load(db,"spaceId=open"),false);
 sqlite.exec("DELETE FROM research_space_deletions WHERE space_id='archived'");
 assert.equal(await load(db),false);
 sqlite.exec("INSERT INTO research_space_deletions VALUES('archived')");
 assert.equal(await load(db),true);
 assert.equal(calls.length,5);
 sqlite.exec("DROP TABLE research_space_deletions");
 await assert.rejects(load(db),/no such table/);
});

test("an uninitialized or legacy schema needs a separate check and notices a later migration",async t=>{
 const {calls,db,spaces,deleted}=fixture(t);
 assert.equal(await load(db),false);
 spaces();
 assert.equal(await load(db),false);
 assert.equal(calls.length,3);
 assert.match(calls[1],/sqlite_master/);
 assert.match(calls[2],/sqlite_master/);
 deleted();
 assert.equal(await load(db),true);
 assert.equal(calls.length,5);
});

test("failed reads cannot be interpreted as a legacy schema",async t=>{
 for(const message of ["interrupted","no such column: d.space_id","no such table: main.unrelated","D1 unavailable"]){
   const {calls,db}=fixture(t);
   const read=db.prepare;
   db.prepare=sql=>{if(/sqlite_master/.test(sql))return read(sql);throw Error(message)};
   await assert.rejects(load(db),{message});
   assert.equal(calls.length,0);
 }
 const {db,deleted}=fixture(t);
 deleted();
 await assert.rejects(load(db),/no such table: research_spaces/);
 const missing={prepare:sql=>{throw Error(sql.includes("sqlite_master")?"interrupted":"D1_ERROR: no such table: main.research_space_deletions: SQLITE_ERROR")}};
 await assert.rejects(load(missing),/interrupted/);
});

test("request bodies and all distinct query identities keep the original checks",async t=>{
 for(const [query,data] of [["spaceId=open&spaceId=archived"],["spaceId=open&space=archived"],["spaceId=open",{spaceId:"archived"}]]){
   const {db,calls,spaces,deleted}=fixture(t);
   spaces();deleted();
   assert.equal(await load(db,query,data),true);
   assert.match(calls[0],/sqlite_master/);
   assert.equal(calls.length,3);
 }
});
