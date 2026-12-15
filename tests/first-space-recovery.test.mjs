import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberFailedOpening,recoveredInvitation} from '../lib/first-space-recovery.ts';
import {workspaceHash} from '../lib/workspace-navigation.ts';

test("a failed import restores only the original creation prompt on the next authorized reload",t=>{
  const id="first-test-space",spaces=[{id},{id:"other"}],saved=new Map();
  const current={type:"reload",id};
  function mock(key,value) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
    Object.defineProperty(globalThis,key,{value,configurable:true});
  }
  const here={pathname:"/",hash:workspaceHash({view:"today",space:id}),search:""};
  mock("location",here);
  mock("localStorage",{getItem:key=>key==="pi-active-space"?current.id:null});
  mock("performance",{getEntriesByType:()=>[{type:current.type}]});
  const store={
    setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k),removeItem:k=>saved.delete(k),
  };
  mock("sessionStorage",store);
  const take=()=>recoveredInvitation(spaces);
  assert.equal(take(),undefined);
  rememberFailedOpening(id);
  const [key]=saved.keys();
  assert.deepEqual(Object.keys(JSON.parse(saved.get(key))).sort(),["at","id"]);
  assert.equal(take(),id);
  assert.equal(take(),undefined);
  for(const [object,property,next] of [
    [here,"pathname","/share/other"],[here,"hash","#today?space=other"],[here,"hash",workspaceHash({view:"today",space:id,panel:"discovery"})],
    [here,"search","?workspace-access=1"],[current,"id","other"],[current,"type","navigate"],[current,"type","back_forward"],
  ]) {
    rememberFailedOpening(id);
    const old=object[property];
    object[property]=next;
    assert.equal(take(),undefined,String(next));
    object[property]=old;
    assert.equal(take(),undefined);
  }
  rememberFailedOpening(id);
  assert.equal(recoveredInvitation([{id:"other"}]),undefined);
  assert.equal(take(),undefined);
  for(const raw of ["{}", "bad", "null", JSON.stringify({id,at:Date.now()-120001}),JSON.stringify({id,at:Date.now()+60000})]) {
    saved.set(key,raw);
    assert.equal(take(),undefined);
    assert.equal(saved.size,0);
  }
  store.setItem=store.getItem=()=>{throw new Error("Storage is blocked")};
  rememberFailedOpening(id);
  assert.equal(take(),undefined);
});
