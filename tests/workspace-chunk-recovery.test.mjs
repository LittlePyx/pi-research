import test from "node:test";
import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {loadEntryChunk,watchChunkPreloads,reloadForMissingChunk} from "../lib/client-chunk-recovery.ts";

test("late failed imports cannot reload a previous workspace or spend the retry of a new page",async()=>{
 const oldWindow=globalThis.window,oldStorage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 const retries=new Map();
 const href="https://example.invalid/#today?space=test";
 let loads=0;
 const win=Object.assign(new EventTarget(),{document:{hidden:false},navigator:{onLine:true},location:{href,pathname:"/",reload:()=>{loads++}}});
 globalThis.window=win;
 const error=new Error("failed to fetch dynamically imported module");
 try {
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{
    getItem:key=>retries.get(key),setItem:(key,value)=>retries.set(key,value),
  }});
  for(const event of ["beforeunload","pagehide","route"]){
    let fail;
    const active=loadEntryChunk(()=>new Promise((_,reject)=>{fail=reject}));
    if(event==="route")win.location.href=href+"-other";
    else win.dispatchEvent(new Event(event));
    fail(error);
    await assert.rejects(active,e=>e===error);
    assert.equal(loads,0);
    assert.equal(retries.size,0);
    assert.equal(getEventListeners(win,"pagehide").length,0);
    assert.equal(getEventListeners(win,"beforeunload").length,0);
  }
  win.location.href=href;
  await assert.rejects(loadEntryChunk(async()=>{throw new Error("component failure")}));
  assert.equal(loads,0);
  const stamp='pi:bootstrap-reload-at';
  const failLoad=()=>loadEntryChunk(async()=>{throw error});
  win.document.hidden=true;
  await assert.rejects(failLoad(),e=>e===error);
  win.document.hidden=false;
  win.navigator.onLine=false;
  await assert.rejects(failLoad(),e=>e===error);
  win.navigator.onLine=true;
  assert.equal(loads,0);
  assert.equal(retries.size,0);
  for(const time of [String(Date.now()),'malformed']){
    retries.set(stamp,time);
    await assert.rejects(failLoad(),e=>e===error);
    assert.equal(loads,0);
    assert.deepEqual([...retries],[[stamp,time]]);
  }
  retries.set(stamp,String(Date.now()-121000));
  const before=Date.now();
  for(let i=0;i<2;i++)await assert.rejects(loadEntryChunk(async()=>{throw error}),e=>e===error);
  assert.equal(loads,1);
  assert.ok(Number(retries.get(stamp))>=before);
  assert.equal([...retries.keys()].filter(k=>k.startsWith('pi:chunk-recovery:')).length,1);
  const second=new Error("failed to fetch dynamically imported module: another.js");
  await assert.rejects(loadEntryChunk(async()=>{throw second}),e=>e===second);
  assert.equal(loads,1);
  assert.equal(retries.size,2);
  assert.equal(await loadEntryChunk(async()=>"workspace"),"workspace");
  assert.equal(getEventListeners(win,"beforeunload").length,0);
 } finally {
  if(oldWindow===undefined)delete globalThis.window;
  else globalThis.window=oldWindow;
  if(oldStorage===undefined)delete globalThis.sessionStorage;
  else Object.defineProperty(globalThis,"sessionStorage",oldStorage);
 }
});

test("preload errors may arrive after the import rejection and after the entry unmounts",async t=>{
  const previous=["window","sessionStorage","HTMLLinkElement"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  const home="https://example.invalid/#today";
  const storage=new Map(),requests=[];
  let loads=0,leaving=false;
  const win=Object.assign(new EventTarget(),{
    document:{hidden:false},navigator:{onLine:true},__piLeaving:()=>leaving,
    location:{href:home,pathname:"/",reload:()=>{loads++}},
  });
  class Link {
    constructor(path,rel="modulepreload"){this.path=path;this.rel=rel}
    getAttribute(name){return name==="href"?this.path:null}
  }
  const failed=(path,rel)=>{
    for (const listener of getEventListeners(win,"error"))listener({target:new Link(path,rel)});
  };
  const miss=()=>reloadForMissingChunk(new TypeError("Importing a module script failed."));
  const first="/_next/static/chunks/workspace-text-T_a9gPL2.js";
  const late="/_next/static/chunks/today-figures-C_Zfq7m1.js";
  const flush=async()=>{t.mock.timers.tick(150);await new Promise(r=>setImmediate(r))};
  try{
    Object.defineProperties(globalThis,{
      window:{value:win,configurable:true},
      sessionStorage:{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},configurable:true},
      HTMLLinkElement:{value:Link,configurable:true},
    });
    t.mock.timers.enable({apis:["setTimeout"]});
    t.mock.method(globalThis,"fetch",async (path,init)=>{
      requests.push([path,init.method,init.mode,init.redirect,init.cache]);
      if(path===late)throw Error("temporary");
      return new Response(null);
    });
    const unmount=watchChunkPreloads();
    failed(first);
    miss();miss();unmount();
    assert.equal(loads,0);
    t.mock.timers.tick(20);
    failed(first);failed(late);failed("/api/monitor");failed(first+"?query");
    failed("https://example.invalid"+late);failed(late.replace("today","other"),"stylesheet");
    await flush();
    assert.deepEqual(requests,[first,late].map(path=>[path,"HEAD","same-origin","error","reload"]));
    assert.equal(loads,1);
    assert.equal(getEventListeners(win,"error").length,0);
    for(const changed of ["hash","hidden","offline","leaving"]){
      storage.clear();
      win.location.href=home;win.document.hidden=false;win.navigator.onLine=true;leaving=false;
      miss();failed(first);
      if(changed==="hash")win.location.href=home+"-other";
      if(changed==="hidden")win.document.hidden=true;
      if(changed==="offline")win.navigator.onLine=false;
      if(changed==="leaving")leaving=true;
      await flush();
      assert.equal(loads,1,changed);
      assert.equal(requests.length,2,changed);
      assert.equal(getEventListeners(win,"error").length,0);
    }
  }finally{
    for(const [key,desc] of previous){
      if(desc)Object.defineProperty(globalThis,key,desc);
      else delete globalThis[key];
    }
  }
});
