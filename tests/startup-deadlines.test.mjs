import test from 'node:test';
import assert from 'node:assert/strict';
import {savedReadsWith} from './saved-read-harness.mjs';

const settle=()=>new Promise(r=>setImmediate(r));
const ok=value=>({ok:true,json:async()=>value});
function fixture(t) {
  t.mock.timers.enable({apis:['setTimeout']});
  const nav={responseStart:550};
  const env={document:{hidden:false},navigator:{onLine:true,connection:{effectiveType:'4g'}},performance:{getEntriesByType:()=>[nav]}};
  for (const [k,v] of Object.entries(env)) {
    const original=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(()=>{if(original)Object.defineProperty(globalThis,k,original);else delete globalThis[k]});
  }
  const pending=[],shown=[],controller=new AbortController(),decoded=[];
  const read=savedReadsWith((url,init)=>{
    const response=Promise.withResolvers();
    pending.push({...response,url,init});
    return response.promise;
  });
  const decode=value=>{decoded.push(value);return value};
  const list=()=>read.readWorkspaceList(decode,controller.signal,fn=>shown.push(fn));
  const init=()=>read.readWorkspaceInitialization('same-visitor',decode,controller.signal);
  const other=()=>read.readSavedJson('/api/monitor',decode,controller.signal,true);
  const tick=async ms=>{t.mock.timers.tick(ms);await settle()};
  return {nav,...env,pending,shown,controller,decoded,list,init,other,tick};
}
for(const kind of ['list','init']) test('only the first unanswered '+kind+' on a responsive foreground page retries sooner',async t=>{
  const h=fixture(t),result=h[kind](),first=h.pending[0];
  await h.tick(7999);
  assert.equal(first.init.signal.aborted,false);
  assert.equal(h.shown.length,kind==='list'?1:0);
  await h.tick(1);
  assert.equal(first.init.signal.aborted,true);
  await h.tick(499);
  assert.equal(h.pending.length,1);
  await h.tick(1);
  assert.equal(h.pending.length,2);
  const next=h.pending[1];
  assert.equal(next.url,first.url);
  assert.equal(next.init.method,kind==='list'?'GET':'POST');
  if(kind==='init')assert.equal(next.init.body,JSON.stringify({action:'initialize',legacyWorkspaceId:'same-visitor'}));
  first.resolve(ok('stale'));
  await h.tick(19999);
  assert.equal(next.init.signal.aborted,false);
  next.resolve(ok('current'));
  assert.equal(await result,'current');
  assert.deepEqual(h.decoded,['current']);
  assert.equal(h.pending.length,2);
});

test('manual retry is single use and shares the automatic budget',async t=>{
  const h=fixture(t),result=h.list();
  await h.tick(3999);
  assert.equal(h.shown.length,0);
  await h.tick(1);
  const retry=h.shown[0];
  retry();retry();
  await settle();
  assert.equal(h.shown.at(-1),undefined);
  assert.equal(h.pending[0].init.signal.aborted,true);
  await h.tick(500);
  retry();
  await h.tick(19999);
  assert.equal(h.pending.length,2);
  const rejected=assert.rejects(result,{kind:'timeout'});
  await h.tick(1);
  await rejected;
  await h.tick(5000);
  assert.equal(h.pending.length,2);
});

test('a received header withdraws the shortcut even if the body is still arriving',async t=>{
  const h=fixture(t),body=Promise.withResolvers(),result=h.list();
  await h.tick(4000);
  h.pending[0].resolve({ok:true,json:()=>body.promise});
  await settle();
  assert.equal(h.shown.length,2);
  assert.equal(h.shown.at(-1),undefined);
  h.shown[0]();
  await h.tick(15999);
  assert.equal(h.pending[0].init.signal.aborted,false);
  body.resolve('complete');
  assert.equal(await result,'complete');
  assert.equal(h.pending.length,1);
});

test('offline, hidden, slow navigation, metered links and unrelated reads keep the full timeout',async t=>{
  const h=fixture(t);
  for(const kind of ['hidden','offline','slow-2g','2g','3g','save','unknown','delayed','other']){
    const result=kind==='other'?h.other():h.init(),attempt=h.pending.at(-1);
    h.document.hidden=kind==='hidden';
    h.navigator.onLine=kind!=='offline';
    h.navigator.connection={saveData:kind==='save',effectiveType:kind.endsWith('g')?kind:'4g'};
    h.nav.responseStart=kind==='unknown'?0:kind==='delayed'?2501:900;
    await h.tick(19999);
    assert.equal(attempt.init.signal.aborted,false,kind);
    attempt.resolve(ok(kind));
    assert.equal(await result,kind);
  }
  assert.equal(h.pending.length,9);
  assert.deepEqual(h.shown,[]);
});

test('access denied, server backoff and user cancellation still govern startup',async t=>{
  const h=fixture(t);
  const denied=h.init();
  h.pending[0].resolve({ok:false,status:401});
  await assert.rejects(denied,{kind:'access'});
  const list=h.list();
  h.pending[1].resolve({ok:false,status:429,headers:{get:()=> '9'}});
  await settle();await h.tick(8999);
  assert.equal(h.pending.length,2);
  await h.tick(1);
  assert.equal(h.pending.length,3);
  h.pending[2].resolve(ok('done'));
  assert.equal(await list,'done');
  const abort=h.list();
  await h.tick(4000);
  h.controller.abort();
  await assert.rejects(abort,{kind:'cancelled'});
  assert.equal(h.shown.at(-1),undefined);
  h.shown[0]();
  await h.tick(30000);
  assert.equal(h.pending.length,4);
});

function firstVisit(t,h,spent,adopt=true) {
  const side=Promise.withResolvers();
  const original=Object.getOwnPropertyDescriptor(globalThis,"window");
  const visit={startedAt:100,take(id,signal){
    assert.equal(id,'same-visitor');
    side.signal=signal;
    return adopt?side.promise:undefined;
  }};
  h.performance.now=()=>100+spent;
  Object.defineProperty(globalThis,"window",{configurable:true,value:{__piFirstVisit:visit}});
  t.after(()=>{if(original)Object.defineProperty(globalThis,"window",original);else delete globalThis.window});
  return side;
}

test('hydration counts time spent waiting for the very same first response only once',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,4800),result=h.init();
  assert.equal(h.pending.length,0);
  await h.tick(3199);
  assert.equal(initial.signal.aborted,false);
  await h.tick(1);
  assert.equal(initial.signal.aborted,true);
  await h.tick(499);
  assert.equal(h.pending.length,0);
  await h.tick(1);
  assert.equal(h.pending.length,1);
  initial.resolve(ok('unusable'));
  h.pending[0].resolve(ok('current'));
  assert.equal(await result,'current');
  assert.deepEqual(h.decoded,['current']);
});

test('a rejected early identity has no effect on the new access check deadline',async t=>{
  const h=fixture(t);
  firstVisit(t,h,12100,false);
  const result=h.init();
  await h.tick(7999);
  assert.equal(h.pending.length,1);
  assert.equal(h.pending[0].init.signal.aborted,false);
  h.pending[0].resolve(ok('different browser'));
  assert.equal(await result,'different browser');
});

test('response headers received before late hydration take precedence even if the body is pending',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,13100);
  const body=Promise.withResolvers();
  initial.resolve({ok:true,json:()=>body.promise});
  const result=h.init();
  await settle();
  await h.tick(9000);
  assert.equal(initial.signal.aborted,false);
  assert.equal(h.pending.length,0);
  body.resolve('early');
  assert.equal(await result,'early');
});

test('a late hydration on a metered connection never shortens a pending request',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,11000);
  h.navigator.connection.saveData=true;
  const result=h.init();
  await h.tick(11000);
  assert.equal(initial.signal.aborted,false);
  initial.resolve(ok('slow'));
  assert.equal(await result,'slow');
  assert.equal(h.pending.length,0);
});

test('a late application respects an early refusal without a retry',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,13600);
  initial.resolve({ok:false,status:403});
  await assert.rejects(h.init(),{kind:'access'});
  await h.tick(12000);
  assert.equal(initial.signal.aborted,false);
  assert.equal(h.pending.length,0);
});
