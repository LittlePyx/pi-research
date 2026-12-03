import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {build} from 'esbuild';
test('personal paper images require the owner and survive a fresh read without the publisher',async()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE research_spaces(id TEXT,owner_user_id TEXT);CREATE TABLE monitored_papers(id TEXT,space_id TEXT,title TEXT,doi TEXT,url TEXT,canonical_id TEXT,authors TEXT);CREATE TABLE paper_thumbnails(paper_key TEXT PRIMARY KEY,state TEXT,image BLOB,metadata_json TEXT); INSERT INTO research_spaces VALUES ('s','owner'),('other','other'); INSERT INTO monitored_papers VALUES ('p','s','Article',NULL,'https://doi.org/10.1234/abc','doi:10.1234/abc','A. Author')");
 const db={prepare(query){const bind=(args)=>({bind:(...next)=>bind(next),first:()=>sql.prepare(query).get(...args),all:()=>({results:sql.prepare(query).all(...args)}),run:()=>sql.prepare(query).run(...args)});return bind([])},batch:async rows=>rows.map(row=>row.run())};
 const result=await build({stdin:{contents:"export {POST} from './app/api/library-figure-import/route';export {GET} from './app/api/library-thumbnail/route';export {readPaperThumbnailMetadata,savedPaperCover} from './lib/paper-thumbnail';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'workspace-db',setup(builder){builder.onResolve({filter:/db\/repository$/},()=>({path:'repository',namespace:'mock'}));builder.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:"export const getApiUser=r=>({userId:r.headers.get('test-user')});export const getDatabase=()=>globalThis.mock;export const ensureSchema=async()=>{};export const getRuntimeEnv=()=>({});"}))}}]});
 const context={module:{exports:{}},exports:{},mock:db,Request,Response,URL,URLSearchParams,TextDecoder,TextEncoder,Uint8Array,ArrayBuffer,DataView,atob,crypto};
 vm.runInNewContext(result.outputFiles[0].text,context);
 const {POST,GET,readPaperThumbnailMetadata,savedPaperCover}=context.module.exports;
 const bytes=readFileSync('public/brief-demo/thumbs/joshi-time-lens-figure-1.webp');
 const hash=createHash('sha256').update(bytes).digest('hex'),base='https://example.org',id='?spaceId=s&paperId=p';
 const item={title:'Article',doi:'10.1234/abc',label:'S1',caption:'Supplementary figure',sourceUrl:'https://example.org/supplement.pdf#page=4',credit:'Authors',version:'published',original:bytes.toString('base64'),thumbnail:bytes.toString('base64'),sha256:hash,thumbnailSha256:hash};
 const post=(data,user='owner')=>POST(new Request(base+'/api/library-figure-import'+id,{method:'POST',headers:{origin:base,'content-type':'application/json','test-user':user},body:JSON.stringify(data)}));
 assert.equal((await post(item,'other')).status,404);
 assert.equal((await post({...item,title:'Wrong'})).status,422);
 assert.equal((await post({...item,sha256:'wrong'})).status,422);
 assert.equal((await post(item)).status,204);
 assert.equal((await post(item)).status,204);
 assert.equal(sql.prepare('SELECT count(*) n FROM paper_thumbnails').get().n,2);
 const paper={id:'p',doi:'10.1234/abc',url:'https://doi.org/10.1234/abc'};
 const cover=savedPaperCover(await readPaperThumbnailMetadata(db,'s',[paper]),'s',paper);
 assert.equal(cover.label,'S1');
 for(const url of [cover.url,cover.originalUrl]){
  const r=await GET(new Request(base+url,{headers:{'test-user':'owner'}}));
  assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
  assert.equal((await GET(new Request(base+url,{headers:{'test-user':'other'}}))).status,404);
 }
 sql.close();
});

