import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import ts from "typescript";
import { batchAll, batchFirst, readBatch } from "../lib/read-batch.ts";
import { buildMonitorBudgetDecision } from "../lib/monitor-budget-policy.mjs";

test("mixed first and all results preserve order, empty rows and metadata in one request", async () => {
  let calls=0;
  const rows=[{success:true,results:[{n:0},{n:1}]},{success:true,results:[]},{success:true,results:[{id:9}],meta:{read:3}}];
  const db={batch:async statements=>{
    calls++;assert.deepEqual(statements,["zero","absent","rows"]);return rows;
  }};
  const [first,empty,many]=await readBatch(db,[batchFirst("zero"),batchFirst("absent"),batchAll("rows")]);
  assert.equal(calls,1);
  assert.deepEqual(first,{n:0});
  assert.equal(empty,null);
  assert.equal(many,rows[2]);
});

test("a busy database or incomplete snapshot rejects the whole read without treating it as empty",async()=>{
  for(const results of [[],[undefined],[{success:false,results:[]}],[{success:true}],[{results:[]}],[{success:true,results:{}}]]) {
    await assert.rejects(readBatch({batch:async()=>results},[batchFirst("required")]),/Incomplete database read/);
  }
  let calls=0;
  await assert.rejects(readBatch({batch:async()=>{calls++;throw Error("D1 overloaded")}},[batchAll("hold"),batchFirst("quota")]),/overloaded/);
  assert.equal(calls,1);
});

test("a single analysis budget snapshot counts only this browser and its other monitored spaces",async()=>{
  const source=readFileSync(new URL("../app/api/monitor/route.ts", import.meta.url),"utf8");
  const tree=ts.createSourceFile("route.ts",source,ts.ScriptTarget.Latest,true);
  const js=ts.transpileModule(tree.statements.filter(node=>ts.isFunctionDeclaration(node)&&
    ["usageStatement","monitorBudgetReads","readMonitorAnalysisBudget","budgetFromUsage"].includes(node.name?.text)).map(fn=>fn.getText(tree)).join("\n"),
    {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const sql=new DatabaseSync(":memory:");
  let calls=0;
  try {
    sql.exec(`
      CREATE TABLE ai_usage_daily(scope TEXT,usage_date TEXT,request_count INTEGER);
      CREATE TABLE research_spaces(id TEXT,owner_user_id TEXT);
      CREATE TABLE monitor_runs(space_id TEXT);
      INSERT INTO research_spaces VALUES('mine','anonymous:me'),('other','anonymous:me'),('blank','anonymous:me'),('foreign','anonymous:them');
      INSERT INTO monitor_runs VALUES('mine'),('other'),('foreign');
      INSERT INTO ai_usage_daily VALUES('monitor:global','2026-12-15',125),('monitor-workspace:me','2026-12-15',97),
        ('monitor-space:mine','2026-12-15',84),('monitor-space:mine','2026-12-14',28),('monitor-space:other','2026-12-15',2);
    `);
    const db={prepare:query=>({bind:(...args)=>({query,args})}),batch:async statements=>{
      calls++;assert.equal(statements.length,4);
      return statements.map(({query,args})=>({success:true,results:sql.prepare(query).all(...args)}));
    }};
    const deps={batchFirst,batchAll,readBatch,shanghaiDateKey:()=>"2026-12-15",developmentAnalysisUnbounded:()=>false,
      MONITOR_GLOBAL_DAILY_ANALYSIS_LIMIT:160,MONITOR_WORKSPACE_DAILY_ANALYSIS_LIMIT:128,MONITOR_SPACE_DAILY_ANALYSIS_LIMIT:108,
      MONITOR_MINIMUM_NEW_SCAN_ANALYSIS_CALLS:20,MONITOR_COMPACT_SCAN_MINIMUM_CALLS:6,MONITOR_SPACE_DAILY_BASE_RESERVE:24,
      buildMonitorBudgetDecision};
    const budget=new Function(...Object.keys(deps), js+";return readMonitorAnalysisBudget")(...Object.values(deps));
    const result=await budget(db,"anonymous:me","mine",20);
    const expected=buildMonitorBudgetDecision({globalRemaining:35,workspaceRemaining:31,spaceRemaining:24,
      otherSpaceUsages:[2],minimumCalls:20,fullScanMinimum:20,compactScanMinimum:6,baseReserve:24});
    assert.equal(result.used,84);
    for(const [key,value] of Object.entries(expected))assert.deepEqual(result[key],value,key);
    assert.equal(calls,1);
    sql.exec("UPDATE ai_usage_daily SET request_count=159 WHERE scope='monitor:global'");
    const spent=await budget(db,"anonymous:me","mine",20);
    assert.equal(spent.available,false);
    assert.equal(spent.remaining,1);
  } finally {sql.close()}
});
