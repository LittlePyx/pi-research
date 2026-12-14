import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
import {build} from 'esbuild';

const journal='https://www.mdpi.com/1099-4300/19/7/364/pdf?version=1';
const alternate='https://arxiv.org/pdf/1706.02458';
const code=await build({entryPoints:['app/api/paper-figure/route.ts'],bundle:true,write:false,format:'cjs',platform:'node',plugins:[{name:'bindings',setup(b){
 b.onResolve({filter:/db\/repository$/},()=>({path:'db',namespace:'stub'}));
 b.onResolve({filter:/paper-figure-lookup$/},()=>({path:'lookup',namespace:'stub'}));
 b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='db'?
   'export const getApiUser=()=>({userId:"owner"}),getDatabase=()=>db,ensureSchema=async()=>{};':
   'export const lookupFigures=async()=>verified,paperFigureIdentity=()=>({}),readCachedPaperFigureCatalog=async()=>[];'}));
}}]});

function fixture(t,fetch) {
 const sqlite=new DatabaseSync(':memory:');
 t.after(()=>sqlite.close());
 sqlite.exec(`CREATE TABLE external_source_throttles(source_key TEXT PRIMARY KEY, failure_count INTEGER NOT NULL,
 next_allowed_at TEXT, last_status INTEGER NOT NULL, lease_token TEXT, lease_expires_at TEXT, updated_at TEXT);
 CREATE TABLE research_spaces(id TEXT, owner_user_id TEXT);
 CREATE TABLE monitored_papers(id TEXT,space_id TEXT,url TEXT,doi TEXT,title TEXT,authors TEXT,canonical_id TEXT);
 INSERT INTO research_spaces VALUES('s','owner');
 INSERT INTO monitored_papers VALUES('p','s','','','Test','Researcher','p');`);
 const db={prepare(sql){return {bind(...args){const stmt=sqlite.prepare(sql);return {
   first:async()=>stmt.get(...args)||null,
   run:async()=>({meta:stmt.run(...args)}),
 }}}}};
 const ctx={module:{exports:{}},exports:{},URL,URLSearchParams,Response,TextDecoder,TextEncoder,AbortSignal,crypto,Uint8Array,setTimeout,clearTimeout,fetch,db,
   verified:{pdf:{url:journal},alternatePdfs:[{url:alternate}]}};
 vm.runInNewContext(code.outputFiles[0].text,ctx);
 const get=(source,spaceId='s')=>ctx.module.exports.GET(new Request('https://site/api/paper-figure?'+new URLSearchParams({
   spaceId,paperId:'p',pdf:'1',...(source?{pdfSource:source}:{})
 })));
 return {get,sqlite};
}
const pdf=()=>new Response('%PDF-1.7 fixture',{headers:{'Content-Type':'application/pdf'}});

test('a busy publisher cannot block the separately verified arXiv copy or trigger early retries',async t=>{
 const calls=[];
 const {get}=fixture(t,async url=>{
  calls.push(url);
  return url===journal?new Response(null,{status:429,headers:{'Retry-After':'60'}}):pdf();
 });
 const busy=await get();
 assert.equal(busy.status,429);
 assert.equal(busy.headers.get('retry-after'),'60');
 assert.match(busy.headers.get('cache-control'),/no-store/);
 const copy=await get(alternate);
 assert.equal(copy.status,200);
 assert.match(await copy.text(),/^%PDF-/);
 const stillBusy=await get();
 assert.equal(stillBusy.status,429);assert.ok(Number(stillBusy.headers.get('retry-after'))>50);
 assert.equal((await get('https://arxiv.org/pdf/1706.02501')).status,404);
 assert.equal((await get(alternate,'other')).status,404);
 assert.deepEqual(calls,[journal,alternate]);
});

test('unusable publisher files are distinguished from an interrupted download',async t=>{
 const cases=[
  [()=>new Response('<html>page</html>',{headers:{'Content-Type':'text/html'}}),422],
  [()=>new Response('bad',{headers:{'Content-Type':'application/pdf'}}),422],
  [()=>new Response(null,{status:302,headers:{location:'https://example.org'}}),404],
  [()=>new Response(null,{status:403}),404],
  [()=>new Response('big',{headers:{'Content-Type':'application/pdf','Content-Length':'13000000'}}),413],
  [()=>new Response(null,{status:503}),502],
 ];
 let i=0;
 const {get,sqlite}=fixture(t,async url=>{assert.equal(url,journal);return cases[i][0]()});
 for(const [,expected] of cases){
  sqlite.exec('DELETE FROM external_source_throttles');
  const response=await get();
  assert.equal(response.status,expected);
  assert.match(response.headers.get('cache-control'),/no-store/);
  if(expected===502)assert.ok(Number(response.headers.get('retry-after'))>=2);
  i++;
 }
});

test('a publisher and a repository do not share an outstanding download',async t=>{
 const gate=Promise.withResolvers(),started=Promise.withResolvers();
 const {get}=fixture(t,async url=>{if(url===journal){started.resolve();await gate.promise}return pdf()});
 const pending=get();
 await started.promise;
 try{
  const copy=await get(alternate);
  assert.equal(copy.status,200);
 }finally{gate.resolve();await pending}
});
