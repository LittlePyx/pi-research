import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {build} from 'esbuild';
import {ensureFigureStorage} from '../db/paper-figure-schema.ts';
import {SCHEMA_BOOTSTRAP_REVISION} from '../lib/schema-initialization.ts';

test('legacy workspace upgrades its existing thumbnail and reads the full image with the origin offline',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec("CREATE TABLE pi_schema_bootstrap(revision TEXT PRIMARY KEY)");
 sqlite.prepare("INSERT INTO pi_schema_bootstrap VALUES(?)").run(SCHEMA_BOOTSTRAP_REVISION);
 const db={prepare(sql){const stmt=()=>sqlite.prepare(sql);
  const bound=(args)=>({bind:(...values)=>bound(values),first:async()=>stmt().get(...args),all:async()=>({results:stmt().all(...args)}),
   run:async()=>({meta:stmt().run(...args)})});
  return bound([]);
 },batch:async statements=>Promise.all(statements.map(stmt=>stmt.run()))};
 await ensureFigureStorage(db);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM paper_figure_resolutions').get().n,0);
 const result=await build({stdin:{contents:"export * from './lib/prepare-paper-thumbnail'; export * from './lib/paper-thumbnail'",resolveDir:process.cwd()},
  bundle:true,write:false,format:'cjs',platform:'node'});
 const original=new Uint8Array(readFileSync('public/brief-demo/joshi-time-lens-figure-1.png'));
 const thumb=new Uint8Array(readFileSync('public/brief-demo/thumbs/joshi-time-lens-figure-1.webp'));
 const images={input(){return {transform(){return {async output(){return {response:()=>new Response(thumb)}}}}}}};
 let downloads=0;
 const context={module:{exports:{}},exports:{},Response,URL,URLSearchParams,TextDecoder,Uint8Array,AbortSignal,
  fetch:async()=>{downloads++;return new Response(original)}};
 vm.runInNewContext(result.outputFiles[0].text,context);
 const {preparePaperThumbnail,readPaperThumbnailMetadata,savedPaperCover,directOriginalKey}=context.module.exports;
 const paper={id:'p',doi:'10.1234/a',url:'https://doi.org/10.1234/a',canonicalId:'doi:10.1234/a'};
 const figure={url:'https://media.springernature.com/test.png',label:'2',caption:'Optical apparatus',sourceUrl:paper.url,credit:'A. Researcher',license:'by/4.0',version:'published'};
 sqlite.prepare("INSERT INTO paper_thumbnails(paper_key,state,image,metadata_json) VALUES(?,'ready',?,?)").run('doi:10.1234/a',thumb,JSON.stringify(figure));
 await preparePaperThumbnail(db,'s',paper,async()=>({figure}),images,true);
 const stored=await readPaperThumbnailMetadata(db,'s',[paper]);
 const cover=savedPaperCover(stored,'s',paper);
 assert.equal(cover.originalUrl,'/api/library-thumbnail?spaceId=s&paperId=p&variant=original');
 assert.equal(savedPaperCover(stored,'s',paper,true).url,cover.originalUrl);
 assert.deepEqual(sqlite.prepare("SELECT image FROM paper_thumbnails WHERE paper_key=?").get(directOriginalKey('s',paper)).image,original);
 context.fetch=()=>{throw Error('offline')};
 await preparePaperThumbnail(db,'s',paper,async()=>{throw Error('repeated lookup')},images,true);
 assert.equal(downloads,1);
 sqlite.close();
});
test('a temporary store failure retains a linked public cover without adding an unrelated one',async()=>{
 const {outputFiles}=await build({entryPoints:['lib/paper-thumbnail.ts'],bundle:true,write:false,format:'cjs',platform:'node'});
 const context={module:{exports:{}},exports:{},URL,URLSearchParams,TextDecoder};
 vm.runInNewContext(outputFiles[0].text,context);
 const {attachPaperThumbnails}=context.module.exports;
 const unavailable={prepare(){throw Error('Temporary read failure')}};
 const articles=[{id:'a',doi:'10.1364/optica.439827'},{id:'b',doi:'10.1234/not-curated'}];
 const [publicPaper,other]=await attachPaperThumbnails(unavailable,'s',articles);
 assert.equal(publicPaper.thumbnail.url,'/brief-demo/thumbs/joshi-time-lens-figure-1.webp');
 assert.equal(other.thumbnail,undefined);
 assert.equal(articles[0].thumbnail,undefined);
});
