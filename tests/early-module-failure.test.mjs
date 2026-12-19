import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {failedBootResource,workspaceBootstrap} from '../lib/workspace-bootstrap.ts';

const origin='https://test.invalid';
const src=origin+'/_next/static/chunks/entry-abc.js';
const failed={name:src,initiatorType:'script',responseEnd:20,responseStatus:0,
  transferSize:0,encodedBodySize:0,decodedBodySize:0,workerStart:0};
const moduleTag={src,type:'module'};

function matches(changes={},scripts=[moduleTag],extra=[]){
  const entry={...failed,...changes};
  const context={URL,location:{origin},document:{readyState:'interactive',scripts},entry,
    performance:{getEntriesByName:(n,t)=>n===src&&t==='resource'?[entry,...extra]:[]}};
  return vm.runInNewContext('('+failedBootResource+')(entry)',context);
}

test('a startup module can finish with a network error before the rest of the HTML',()=>{
  assert.ok(matches());
  assert.ok(matches({responseStatus:404}));
  assert.ok(matches({responseStatus:503}));
  assert.ok(matches({deliveryType:undefined}));
});

test('do not reload on delay, missing timing fields, cache reuse, or an unrelated script',()=>{
  for(const delta of [
    {responseStatus:200},{responseStatus:304},{responseStatus:undefined},
    {responseEnd:0},{responseEnd:undefined},{encodedBodySize:undefined},{workerStart:undefined},
    {deliveryType:'cache'},{workerStart:0.5},{decodedBodySize:240},{encodedBodySize:125},
    {transferSize:20},{initiatorType:'fetch'},{initiatorType:'link'},
    {name:'https://other.invalid/_next/static/chunks/entry-abc.js',responseStatus:404},
    {name:origin+'/other.js',responseStatus:404},{name:src+'.map',responseStatus:404},
  ])assert.equal(matches(delta),false,Object.keys(delta).join(','));
  assert.equal(matches({},[]),false);
  assert.equal(matches({},[{src,type:'text/javascript'}]),false);
  assert.equal(matches({},[moduleTag],[{responseStatus:200}]),false);
  assert.equal(matches({},[moduleTag],[{decodedBodySize:260}]),false);
});

// Exercise the actual inline handler. Never infer a failure from elapsed
// time or a redirect alone, even if a different request is still pending.
function pauseBeforeReload(resources,explicit=false,exercise=undefined){
  const tasks=[],listeners={};
  const button={isConnected:true,dataset:{},closest:()=>null,addEventListener(){}};
  const document={readyState:'interactive',scripts:[moduleTag],
    getElementById:id=>id==='pi-bootstrap-retry'?button:null,querySelector:()=>null};
  class HTMLScriptElement{src=src}
  class HTMLLinkElement{}
  const ctx={URL,location:{origin,href:origin+'/'},document,window:{},HTMLScriptElement,HTMLLinkElement,
    performance:{getEntriesByName:name=>resources.filter(r=>r.name===name),getEntriesByType:t=>{assert.equal(t,'resource');return resources}},
    setTimeout:(fn,delay)=>tasks.push({fn,delay}),
    addEventListener:(name,fn)=>{listeners[name]=fn}};
  vm.runInNewContext(workspaceBootstrap,ctx);
  if(explicit)listeners.error({target:new HTMLScriptElement()});
  assert.ok(tasks.length<=1);
  exercise?.(ctx,listeners,tasks[0]?.fn);
  return tasks[0]?.delay;
}

test('only a confirmed failed script counts same-origin redirect time toward recovery',()=>{
  const miss={...failed,responseStatus:404,redirectStart:100,redirectEnd:370};
  assert.equal(pauseBeforeReload([miss]),380);
  assert.equal(pauseBeforeReload([miss,{...miss,redirectEnd:551}]),199);
  assert.equal(pauseBeforeReload([{...miss,redirectEnd:4000}]),160);
  assert.equal(pauseBeforeReload([{...miss,redirectEnd:0}]),650);
  assert.equal(pauseBeforeReload([{...miss,responseStatus:undefined}],true),380);
  for(const change of [{responseStatus:503},{name:origin+'/another.js'},
    {name:src+'.map'},{name:'https://other.invalid/_next/static/chunks/retry.js'},
    {responseStatus:200},{redirectEnd:undefined}]){
    assert.equal(pauseBeforeReload([{...miss,...change}],true),650);
  }
});

test('redirects and slow download times never initiate a reload',()=>{
  for(const responseStatus of [undefined,200,304]){
    assert.equal(pauseBeforeReload([{...failed,responseStatus,redirectStart:1,redirectEnd:8000}]),undefined);
  }
});
test('navigation starts before a failed module is consumed, but a cancelled exit or restored page can still recover',()=>{
  for(const type of ['beforeunload','pagehide','cancelled','restored']) {
    pauseBeforeReload([failed],false,(ctx,listeners,run)=>{
      const saved=new Map();
      let reloads=0;
      ctx.window.location={reload(){reloads++}};
      ctx.navigator={onLine:true};
      ctx.sessionStorage={getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)};
      const event=new Event(type==='pagehide'||type==='restored'?'pagehide':'beforeunload',{cancelable:true});
      listeners[event.type](event);
      assert.equal(ctx.window.__piLeaving(),true);
      listeners.pageshow({persisted:false});
      if(type==='cancelled')event.preventDefault();
      if(type==='restored')listeners.pageshow({persisted:true});
      run();
      const expected=Number(type==='cancelled'||type==='restored');
      assert.equal(reloads,expected,type);
      assert.equal(saved.size,expected,type);
    });
  }
});
