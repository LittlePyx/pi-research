import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import sample from './fixtures/library-comparison.json' with {type:'json'};

test('a cached miss stops counting at expiry without a change to the stored figure record',async t=>{
 const code=await build({stdin:{contents:`
   export {readPaperFigureAuditPage} from "./lib/paper-figure-audit";
   export {paperFigureResolutionKeys} from "./lib/paper-figure-lookup";
 `,resolveDir:process.cwd()},bundle:true,write:false,format:'cjs',platform:'node'});
 const sqlite=new DatabaseSync(':memory:');
 t.after(()=>sqlite.close());
 sqlite.exec(`CREATE TABLE monitored_papers (id TEXT PRIMARY KEY,space_id TEXT,canonical_id TEXT,doi TEXT,title TEXT,authors TEXT,url TEXT);
 CREATE TABLE paper_thumbnails (paper_key TEXT PRIMARY KEY,state TEXT,metadata_json TEXT,image BLOB);
 CREATE TABLE paper_figure_resolutions (lookup_key TEXT PRIMARY KEY,result_json TEXT,expires_at INTEGER);`);
 const paper=sample.sources[0],canonicalId='arxiv:2610.00440',authors='Fixture author';
 sqlite.prepare("INSERT INTO monitored_papers VALUES (?,?,?,NULL,?,?,?)").run(paper.id,'fixture',canonicalId,paper.title,authors,paper.url);
 const db={prepare:sql=>({bind:(...params)=>({all:async()=>({results:sqlite.prepare(sql).all(...params)})})})};
 let now=10_000;
 const ctx={module:{exports:{}},exports:{},require:createRequire(import.meta.url),URL,URLSearchParams,TextEncoder,TextDecoder,
   Response,Request,crypto,AbortSignal,setTimeout,clearTimeout,Date:class extends Date{static now(){return now}}};
 vm.runInNewContext(code.outputFiles[0].text,ctx);
 const {readPaperFigureAuditPage,paperFigureResolutionKeys}=ctx.module.exports;
 const read=async()=>{
   const [item]=await readPaperFigureAuditPage(db,'fixture','',1);
   assert.equal(item.paperId,paper.id);
   assert.equal(item.sourceUrl,paper.url);
   return item.outcome;
 };
 assert.equal(await read(),'unchecked');
 const [key]=await paperFigureResolutionKeys({canonicalId,doi:null,title:paper.title,url:paper.url,authors});
 assert.ok(key);
 const insert=sqlite.prepare('INSERT OR REPLACE INTO paper_figure_resolutions VALUES (?,?,?)');
 const raw=()=>sqlite.prepare('SELECT * FROM paper_figure_resolutions').all();
 for(const [status,details] of [['unresolved',{}],['temporary_failure',{retryAfterMs:3000}]]) {
   const expires=now+(details.retryAfterMs||20_000);
   insert.run(key,JSON.stringify({status:'unavailable',figure:null,...details}),expires);
   const before=raw();
   assert.equal(await read(),status);
   now=expires-1;
   assert.equal(await read(),status);
   now=expires;
   assert.equal(await read(),'unchecked');
   assert.deepEqual(raw(),before);
 }
});
