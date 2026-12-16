import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync(new URL('../app/components/use-library-search.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function harness(){
 const cells=[],effects=[],timers=new Map(),requests=[];let index=0,nextTimer=0,state;
 const hooks={useState(initial){const i=index++;cells[i]??={value:initial};return[cells[i].value,v=>{cells[i].value=typeof v==='function'?v(cells[i].value):v}]},useRef(initial){const i=index++;cells[i]??={current:initial};return cells[i]},useEffect(fn,deps){const i=index++,old=cells[i];if(!old||deps.some((v,n)=>v!==old.deps[n]))effects.push(()=>{old?.cleanup?.();cells[i]={deps,cleanup:fn()}})}};
 const mod={exports:{}};
 new Function('require','exports','setTimeout','clearTimeout',code)(name=>name==='react'?hooks:{workspaceFetch:(url,init)=>new Promise(resolve=>requests.push({url,init,resolve:(data,ok=true)=>resolve({ok,json:async()=>data})}))},mod.exports,(fn,delay)=>{fn.delay=delay;timers.set(++nextTimer,fn);return nextTimer},id=>timers.delete(id));
 const props={spaceId:'s',enabled:true,q:'',filter:'all',stage:'all',inbox:'all',sort:'newest',tag:'all',refresh:'initial'};
 const render=()=>{index=0;state=mod.exports.useLibrarySearch(props);effects.splice(0).forEach(fn=>fn());return state};
 const flush=()=>{for(const [id,fn] of timers){timers.delete(id);fn()}};
 render();return{props,requests,render,flush,state:()=>state,delays:()=>[...timers.values()].map(fn=>fn.delay)};
}
const page=(id,offset=0)=>({papers:[{id}],total:121,offset,nextOffset:offset===120?null:offset+60,counts:{total:121,inbox:0,accepted:0,dismissed:0}});
test('open immediately, debounce search edits and wait for real catalog changes',async()=>{
 const h=harness();
 assert.deepEqual(h.delays(),[0]);
 h.flush();
 h.props.catalogVersion='first';h.props.catalogTotal=121;
 h.render();h.render();h.flush();
 assert.equal(h.requests.length,1);
 h.requests.shift().resolve(page('before'));await settle();h.render();h.render();h.flush();
 assert.equal(h.requests.length,0);
 h.props.catalogVersion='changed';h.render();h.render();h.flush();
 assert.equal(h.requests.length,1,'refresh even when the total is unchanged');
 h.requests.shift().resolve(page('after'));await settle();assert.equal(h.render().data.papers[0].id,'after');
 for(const q of ['l','li','lim']){h.props.q=q;h.render();assert.deepEqual(h.delays(),[180])}
 h.flush();assert.equal(h.requests.length,1);assert.match(h.requests.shift().url,/q=lim/);
 h.props.enabled=false;h.render();
 h.props.enabled=true;h.render();assert.deepEqual(h.delays(),[0]);
});
test('check mismatched first totals just once, in either response order',async()=>{
 for(const early of [true,false]){
   const h=harness();h.flush();
   const snapshot=()=>{h.props.catalogVersion='initial';h.props.catalogTotal=122;h.render()};
   if(early)snapshot();
   h.requests.shift().resolve(page('old'));await settle();h.render();
   if(!early)snapshot();
   h.render();h.flush();assert.equal(h.requests.length,1);
   h.requests.shift().resolve(page('current'));await settle();h.render();h.render();h.flush();
   assert.equal(h.requests.length,0,'a stale total must not cause a request loop');
   h.props.spaceId='another';h.props.catalogVersion=undefined;h.render();h.flush();
   assert.equal(h.requests.length,1);assert.equal(h.state().data,null);
 }
});
test('late search responses cannot overwrite a new query, and changing filters resets pagination',async()=>{
 const h=harness();h.flush();const old=h.requests.shift();h.props.q='DOI';h.render();h.flush();const current=h.requests.shift();
 current.resolve(page('match'));await settle();assert.equal(h.render().data.papers[0].id,'match');
 old.resolve(page('obsolete'));await settle();assert.equal(h.render().data.papers[0].id,'match');
 h.state().setOffset(60);h.render();h.flush();assert.match(h.requests[0].url,/offset=60/);h.requests.shift().resolve(page('next',60));await settle();h.render();
 h.props.tag='notes';assert.equal(h.render().offset,0);assert.equal(h.state().data,null);h.flush();assert.match(h.requests.shift().url,/offset=0/);
});
test('opening a paper and returning retains the page, while failed refresh preserves results',async()=>{
 const h=harness();h.flush();h.requests.shift().resolve(page('first'));await settle();h.render();h.state().setOffset(60);h.render();h.flush();h.requests.shift().resolve(page('second',60));await settle();h.render();
 h.props.enabled=false;h.render();assert.equal(h.state().data.offset,60);h.props.enabled=true;h.render();h.flush();assert.match(h.requests[0].url,/offset=60/);h.requests.shift().resolve({},false);await settle();h.render();assert.equal(h.state().error,true);assert.equal(h.state().data.papers[0].id,'second');
 h.state().retry();h.render();h.flush();h.requests.shift().resolve(page('restored',60));await settle();assert.equal(h.render().data.papers[0].id,'restored');assert.equal(h.state().error,false);
});
test('a URL-controlled page selects the matching server offset and reports pagination changes',()=>{
 const h=harness();let selected=0;h.props.page=3;h.props.onPage=value=>{selected=value};h.render();h.flush();
 assert.equal(h.state().offset,120);assert.match(h.requests.at(-1).url,/offset=120/);
 h.state().setOffset(60);assert.equal(selected,2);
 h.props.page=2;h.render();assert.equal(h.state().offset,60);
});
test('confirmed library writes invalidate old totals immediately and ignore late pre-save reads',async()=>{
 const h=harness();h.flush();
 const empty={...page('old'),papers:[],total:0,counts:{total:0,inbox:0,accepted:0,dismissed:0},nextOffset:null};
 h.requests.shift().resolve(empty);await settle();h.render();
 h.props.refresh='before';h.render();h.flush();const previous=h.requests.shift();
 h.state().confirmEntry();
 assert.equal(h.render().countsPending,true);
 previous.resolve(empty);await settle();assert.equal(h.render().countsPending,true);
 h.flush();assert.equal(h.requests.length,1);
 h.requests.shift().resolve({},false);await settle();
 assert.equal(h.render().error,true);assert.equal(h.state().countsPending,true);
 h.state().retry();h.render();h.flush();
 h.requests.shift().resolve(page('saved'));await settle();
 assert.equal(h.render().countsPending,false);assert.equal(h.state().data.papers[0].id,'saved');
});
test('a confirmed entry keeps saved rows through a slow refresh and does not affect other spaces',async()=>{
 const h=harness();h.flush();h.requests.shift().resolve(page('saved'));await settle();h.render();
 h.state().confirmEntry();
 assert.equal(h.render().data.papers[0].id,'saved');assert.equal(h.state().countsPending,true);
 h.flush();const previous=h.requests.shift();h.props.spaceId='t';h.render();
 assert.equal(h.state().data,null);assert.equal(h.state().countsPending,false);
 previous.resolve(page('foreign'));await settle();assert.equal(h.render().data,null);
 h.flush();h.requests.shift().resolve(page('local'));await settle();
 assert.equal(h.render().data.papers[0].id,'local');assert.equal(h.state().countsPending,false);
});
