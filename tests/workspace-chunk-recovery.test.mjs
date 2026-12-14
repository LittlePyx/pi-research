import test from "node:test";
import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {loadEntryChunk} from "../lib/client-chunk-recovery.ts";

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
