import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as navigation from '../lib/workspace-navigation.ts';

const code=ts.transpileModule(readFileSync('lib/paper-figure-request.ts','utf8'),{compilerOptions:{
 module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022
}}).outputText;

function fixture(){
 const calls=[],location={hash:'#paper/item?space=one'},window=new EventTarget(),api={};
 function workspaceFetch(url,{signal}){
  const pending=Promise.withResolvers();
  calls.push({url,signal,...pending});
  signal.addEventListener('abort',()=>pending.reject(signal.reason),{once:true});
  return pending.promise;
 }
 new Function('require','exports','window','location',code)(name=>{
  if(name==='./workspace-navigation')return navigation;
  if(name==='./workspace-request')return {workspaceFetch};
  throw Error('Missing dependency '+name);
 },api,window,location);
 const run=params=>{
  const stop=new AbortController();
  const args=new URLSearchParams({spaceId:'one',paperId:'item',...params});
  const read=api.requestPaperFigures(args,stop.signal);
  return {read,abort:()=>stop.abort()};
 };
 return {calls,location,run,change:hash=>{location.hash=hash;window.dispatchEvent(new Event('hashchange'))}};
}

for(const hash of ['#paper/other?space=one','#paper/item?space=two','#library?space=one'])test('a retained cover is cancelled on leaving for '+hash,async()=>{
 const {calls,run,change}=fixture();
 const cover=run({thumbnail:'1'});
 cover.abort();
 assert.equal(calls[0].signal.aborted,false);
 change(hash);
 assert.equal(calls[0].signal.aborted,true);
 await assert.rejects(cover.read,{name:'AbortError'});
});

test('only the same edition in the same workspace can delay a gallery read',async()=>{
 const {calls,run}=fixture();
 const cover=run({thumbnail:'1'});
 cover.abort();
 const stopped=run({gallery:'1'});
 assert.equal(calls.length,1);
 stopped.abort();
 await assert.rejects(stopped.read,{name:'AbortError'});
 for(const params of [{spaceId:'two'},{tier:'open'},{paperId:'other'},{retry:'1'}]){
  const before=calls.length;
  const view=run({gallery:'1',...params});
  assert.equal(calls.length,before+1);
  calls.at(-1).resolve(new Response(null,{status:403}));
  assert.equal((await view.read).status,403);
 }
 const view=run({gallery:'1'});
 assert.equal(calls.length,5);
 const response=Response.json({caption:'Discard me'});
 calls[0].resolve(response);
 await assert.rejects(cover.read,{name:'AbortError'});
 assert.equal(response.bodyUsed,true);
 assert.equal(calls.length,6);
 calls.at(-1).resolve(new Response(null,{status:403}));
 assert.equal((await view.read).status,403);
});
