import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const code=ts.transpileModule(readFileSync(new URL('../app/components/task-brief-evidence.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const records=Array.from({length:8},(_,i)=>({paperId:'p'+i,canonicalId:'c'+i,title:'Paper '+i,selected:true,abstractText:'Original abstract '+i,url:'https://example.test/'+i,review:{limitationsEn:'Scope '+i}}));
const brief={snapshotId:'saved-version',job:{id:'saved-job'},capturedAt:'2026-10-16',scope:{description:'Actual research question'},coverage:{bounded:false},records};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness(extra={}){
 let index=0,html='',tree;const cells=[],effects=[],requests=[];
 const hooks={...React,
  useState(initial){const i=index++;cells[i]??={value:typeof initial==='function'?initial():initial};return [cells[i].value,v=>{cells[i].value=typeof v==='function'?v(cells[i].value):v}]},
  useRef(initial){const i=index++;cells[i]??={current:initial};return cells[i]},
  useEffect(fn,deps){const i=index++,old=cells[i];if(!old||!deps||deps.some((v,n)=>!Object.is(v,old.deps[n])))effects.push(()=>{old?.cleanup?.();cells[i]={deps,cleanup:fn()}})}
 };
 const workspaceFetch=(url,{signal})=>new Promise(resolve=>requests.push({url,signal,respond:brief=>resolve({ok:true,json:async()=>({brief})})}));
 const mod={exports:{}};
 new Function('require','exports',code)(name=>name==='react'?hooks:name==='./math-text'?{MathText:({children})=>children}:name==='../../lib/math-text'?{plainMathText:value=>value}:name.includes('workspace-request')?{workspaceFetch}:require(name),mod.exports);
 const props={spaceId:'s',brief,locale:'en',demo:false,paperId:'p7',onRead:()=>{},...extra};
 const render=()=>{index=0;tree=mod.exports.TaskBriefEvidence(props);html=renderToStaticMarkup(tree);effects.splice(0).forEach(fn=>fn());return html};
 render();
 return {render,props,requests,get tree(){return tree},get html(){return html},async load(result=brief,n=0){requests[n].respond(result);await settle();return render()}};
}
test('opening a paper citation shows its own frozen abstract even beyond the general six-record preview',async()=>{
 const h=harness();assert.match(h.html,/Loading saved evidence/);await h.load();
 assert.match(h.html,/Original abstract 7/);assert.doesNotMatch(h.html,/Original abstract [0-6]/);assert.match(h.html,/Scope 7/);assert.match(h.html,/not full-text verification/);assert.match(h.html,/Read this paper &amp; take notes/);assert.match(h.html,/Original abstract at capture/);assert.match(h.html,/<section[^>]+aria-label="Abstract evidence: Paper 7"/);assert.doesNotMatch(h.html,/<details/);
});
test('a missing paper citation never falls back to another paper or claims unavailable evidence',async()=>{
 const h=harness({paperId:'missing'});await h.load(null);assert.match(h.html,/No captured abstract is available/);assert.doesNotMatch(h.html,/Original abstract|Read this paper/);
});
test('citation loading pins both job and snapshot, deduplicates requests and rejects mismatched snapshots',async()=>{
 for(const response of [{...brief,snapshotId:'different'},{...brief,job:{id:'other'}},{...brief,records:records.map(x=>({...x,selected:false}))}]){
  const h=harness();h.render();h.render();
  assert.equal(h.requests.length,1);const params=new URL(h.requests[0].url,'https://example.test').searchParams;
  assert.equal(params.get('jobId'),'saved-job');assert.equal(params.get('snapshotId'),'saved-version');assert.equal(params.get('evidence'),'1');
  await h.load(response);assert.match(h.html,/role="alert"/);assert.doesNotMatch(h.html,/Original abstract 7/);
  assert.equal(h.requests.length,1);
 }
});
test('an earlier recommendation resolves its own selecting task instead of borrowing the latest task evidence',async()=>{
 const h=harness({brief:{...brief,records:[]}});const params=new URL(h.requests[0].url,'https://example.test').searchParams;
 assert.equal(params.get('paperId'),'p7');assert.equal(params.has('jobId'),false);assert.equal(params.has('snapshotId'),false);
 await h.load({...brief,snapshotId:'prior',job:{id:'prior-job'}});assert.match(h.html,/Original abstract 7/);
});
test('changing a paper or workspace cancels stale evidence, including a late successful response',async()=>{
 const h=harness();h.props.spaceId='other';h.props.paperId='p3';h.render();assert.equal(h.requests[0].signal.aborted,true);
 assert.equal(h.requests.length,2);assert.match(h.requests[1].url,/spaceId=other/);
 await h.load(brief,1);assert.match(h.html,/Original abstract 3/);
 await h.load();assert.match(h.html,/Original abstract 3/);assert.doesNotMatch(h.html,/Original abstract 7/);
 h.props.paperId='p2';h.render();assert.doesNotMatch(h.html,/Original abstract 3/);assert.match(h.html,/Loading saved evidence/);
});
test('a brief without an open citation waits until expanded and fetches once',async()=>{
 const h=harness({paperId:undefined});assert.equal(h.requests.length,0);
 h.tree.props.onToggle({currentTarget:{open:true}});h.render();h.tree.props.onToggle({currentTarget:{open:true}});h.render();
 assert.equal(h.requests.length,1);await h.load();assert.match(h.html,/Original abstract 0/);assert.doesNotMatch(h.html,/Original abstract 7/);
});
