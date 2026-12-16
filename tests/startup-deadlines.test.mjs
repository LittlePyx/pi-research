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
  const list=grace=>read.readWorkspaceList(decode,controller.signal,fn=>shown.push(fn),grace);
  const init=slow=>read.readWorkspaceInitialization('same-visitor',decode,controller.signal,false,undefined,slow);
  const other=()=>read.readSavedJson('/api/monitor',decode,controller.signal,true);
  const tick=async ms=>{t.mock.timers.tick(ms);await settle()};
  return {read,decode,nav,...env,pending,shown,controller,decoded,list,init,other,tick};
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

for(const kind of ['init','list'])test(kind+' manual retry is single use and shares the automatic budget',async t=>{
  const h=fixture(t),result=kind==='init'?h.init(fn=>h.shown.push(fn)):h.list();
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

for(const kind of ['init','list'])test(kind+' headers withdraw the shortcut even if the body is still arriving',async t=>{
  const h=fixture(t),body=Promise.withResolvers(),result=kind==='init'?h.init(fn=>h.shown.push(fn)):h.list();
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

test('a retry or delayed response cannot reuse another browser identity',async t=>{
  const h=fixture(t);
  let current=true;
  const guard=()=>current;
  const init=()=>h.read.readWorkspaceInitialization('same-visitor',h.decode,h.controller.signal,false,undefined,undefined,guard);
  const retry=assert.rejects(init(),h.read.WorkspaceDraftChanged);
  h.pending[0].resolve({ok:false,status:503});
  await settle();
  current=false;
  await h.tick(500);
  assert.equal(h.pending.length,1,'never send an outdated browser ID');
  await retry;
  current=true;
  const late=assert.rejects(init(),h.read.WorkspaceDraftChanged);
  current=false;
  h.pending[1].resolve(ok('stale'));
  await late;
  assert.deepEqual(h.decoded,[]);
});

for(const age of [2400,4800])test('the manual retry accounts for '+age+'ms already spent on the adopted request',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,age);
  const result=h.init(fn=>h.shown.push(fn));
  assert.deepEqual(h.shown,[]);
  if(age<4000){
    await h.tick(3999-age);
    assert.deepEqual(h.shown,[]);
  }
  await h.tick(age<4000?1:0);
  assert.equal(typeof h.shown[0],'function');
  h.shown[0]();h.shown[0]();
  await settle();
  assert.equal(initial.signal.aborted,true);
  await h.tick(499);
  assert.equal(h.pending.length,0);
  await h.tick(1);
  assert.equal(h.pending.length,1);
  initial.resolve(ok('discard'));
  h.pending[0].resolve(ok('current'));
  assert.equal(await result,'current');
  assert.deepEqual(h.decoded,['current']);
  assert.deepEqual(h.shown.slice(1),[undefined]);
});

test('a new request gets its own four seconds even after a rejected handoff',async t=>{
  const h=fixture(t);
  firstVisit(t,h,9300,false);
  const result=h.init(fn=>h.shown.push(fn));
  await h.tick(3999);
  assert.deepEqual(h.shown,[]);
  await h.tick(1);
  assert.equal(typeof h.shown[0],'function');
  h.pending[0].resolve(ok('current'));
  assert.equal(await result,'current');
});

test('late hydration never flashes a manual retry for headers already available',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,4900),body=Promise.withResolvers();
  initial.resolve({ok:true,json:()=>body.promise});
  const result=h.init(fn=>h.shown.push(fn));
  await settle();
  await h.tick(5000);
  assert.deepEqual(h.shown,[]);
  body.resolve('current');
  assert.equal(await result,'current');
});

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

function bodyInFlight(){
  let sink, cancelled=false;
  const response=new Response(new ReadableStream({
    start(controller){sink=controller},
    cancel(){cancelled=true},
  }));
  return {
    response,
    push(value){sink.enqueue(typeof value==='string'?new TextEncoder().encode(value):value)},
    end(){sink.close()},
    drop(){sink.error(new TypeError('connection closed'))},
    get cancelled(){return cancelled},
  };
}

for(const kind of ['init','list'])test('stalled '+kind+' bytes retry once, without using a header-only answer or replaying a write',async t=>{
  const h=fixture(t),body=bodyInFlight(),result=h[kind]();
  h.pending[0].resolve(body.response);
  await settle();
  if(kind==='list') {body.push('{"spaces":[');await settle()}
  await h.tick(7999);
  assert.equal(h.pending[0].init.signal.aborted,false);
  await h.tick(1);
  assert.equal(h.pending[0].init.signal.aborted,true);
  assert.equal(body.cancelled,true);
  assert.equal(h.pending.length,1);
  await h.tick(500);
  assert.equal(h.pending.length,2);
  assert.equal(h.pending[0].url,h.pending[1].url);
  assert.equal(h.pending[0].init.body,h.pending[1].init.body);
  assert.deepEqual(h.decoded,[]);
  assert.deepEqual(h.shown,[]);
  const next=bodyInFlight();
  h.pending[1].resolve(next.response);
  await settle();
  await h.tick(11000);
  assert.equal(h.pending[1].init.signal.aborted,false);
  next.push('{"recovered":true}');next.end();
  assert.deepEqual(await result,{recovered:true});
  assert.deepEqual(h.decoded,[{recovered:true}]);
});

test('progress protects a slow initial answer including a split Chinese character',async t=>{
  const h=fixture(t),body=bodyInFlight(),result=h.list();
  h.pending[0].resolve(body.response);await settle();
  const text=new TextEncoder().encode('{"title":"测试研究"}');
  for (const chunk of [text.slice(0,11),text.slice(11,15),text.slice(15)]) {
    await h.tick(6100);
    body.push(chunk);await settle();
    assert.equal(h.pending.length,1);
    assert.equal(h.pending[0].init.signal.aborted,false);
  }
  body.end();
  assert.deepEqual(await result,{title:'测试研究'});
  await h.tick(30000);
  assert.equal(h.pending[0].init.signal.aborted,false);
});

test('a fresh byte extends only the idle deadline, never the total limit',async t=>{
  const h=fixture(t),body=bodyInFlight(),result=h.init();
  h.pending[0].resolve(body.response);await settle();
  for(let i=0;i<3;i++){await h.tick(6000);body.push(' ');await settle()}
  await h.tick(1999);assert.equal(h.pending[0].init.signal.aborted,false);
  await h.tick(1);assert.equal(h.pending[0].init.signal.aborted,true);
  await h.tick(500);h.pending[1].resolve(ok('fallback'));
  assert.equal(await result,'fallback');
});

test('a dropped transfer is retried but a received invalid JSON document is final',async t=>{
  const h=fixture(t),body=bodyInFlight(),result=h.init();
  h.pending[0].resolve(body.response);await settle();
  body.push('{"bad":');await settle();body.drop();await settle();
  await h.tick(499);assert.equal(h.pending.length,1);
  await h.tick(1);assert.equal(h.pending.length,2);
  h.pending[1].resolve(ok('received'));
  assert.equal(await result,'received');
  const invalid=h.list();
  h.pending[2].resolve(new Response('{"bad":'));
  await assert.rejects(invalid,{kind:'invalid'});
  await h.tick(21000);
  assert.equal(h.pending.length,3);
  assert.deepEqual(h.decoded,['received']);
});

test('no earlier idle deadline after a visibility, connection, or navigation change',async t=>{
  const h=fixture(t);
  for(const kind of ['hidden','offline','metered','slow','late','other']){
    h.document.hidden=false;h.navigator.onLine=true;h.navigator.connection={effectiveType:'4g'};h.nav.responseStart=900;
    const result=kind==='other'?h.other():h.list(),body=bodyInFlight();
    const request=h.pending.at(-1);
    request.resolve(body.response);await settle();
    body.push('{"ok":');await settle();
    h.document.hidden=kind==='hidden';
    h.navigator.onLine=kind!=='offline';
    h.navigator.connection={saveData:kind==='metered',effectiveType:kind==='slow'?'3g':'4g'};
    if(kind==='late')h.nav.responseStart=2600;
    await h.tick(17999);
    assert.equal(request.init.signal.aborted,false,kind);
    body.push('true}');body.end();
    assert.deepEqual(await result,{ok:true});
  }
  assert.equal(h.pending.length,6);
});

test('an adopted body gets a fresh idle deadline and a late stream cannot outlive cancellation',async t=>{
  const h=fixture(t),first=firstVisit(t,h,13000),body=bodyInFlight();
  first.resolve(body.response);
  const result=h.init();await settle();
  await h.tick(7300);assert.equal(h.pending.length,0);
  body.push('{"ready":');await settle();
  await h.tick(3500);assert.equal(first.signal.aborted,false);
  h.controller.abort();
  await assert.rejects(result,{kind:'cancelled'});
  await h.tick(26000);
  assert.equal(first.signal.aborted,true);
  assert.equal(body.cancelled,true);
  assert.equal(h.pending.length,0);
  assert.deepEqual(h.decoded,[]);
});

test('a late application respects an early refusal without a retry',async t=>{
  const h=fixture(t),initial=firstVisit(t,h,13600);
  initial.resolve({ok:false,status:403});
  await assert.rejects(h.init(),{kind:'access'});
  await h.tick(12000);
  assert.equal(initial.signal.aborted,false);
  assert.equal(h.pending.length,0);
});

test('an earlier return list accepts near-deadline headers only within its capped head start',async t=>{
  const h=fixture(t);
  for(const [saved,grace] of [[-120,0],[0,0],[120,120],[500,500],[6200,500]]){
    const result=h.list(saved),request=h.pending.at(-1),count=h.pending.length;
    await h.tick(7999+grace);
    assert.equal(request.init.signal.aborted,false);
    request.resolve(ok('once'));
    assert.equal(await result,'once');
    await h.tick(1500);
    assert.equal(h.pending.length,count);
    const missing=h.list(saved),drop=h.pending.at(-1);
    await h.tick(8000+grace);
    assert.equal(drop.init.signal.aborted,true);
    await h.tick(500);
    assert.equal(h.pending.length,count+2);
    h.pending.at(-1).resolve(ok('retry'));
    assert.equal(await missing,'retry');
  }
});

test('return list grace never delays a manual retry, body timeout or cancellation',async t=>{
  const h=fixture(t);
  const manual=h.list(450);
  await h.tick(4000);
  h.shown[0]();
  await settle();
  assert.equal(h.pending[0].init.signal.aborted,true);
  await h.tick(500);
  h.pending[1].resolve(ok(true));
  assert.equal(await manual,true);
  const late=h.list(490),body=bodyInFlight();
  h.pending[2].resolve(body.response);
  await settle();
  await h.tick(8000);
  assert.equal(h.pending[2].init.signal.aborted,true);
  await h.tick(500);
  h.pending[3].resolve(ok('second'));
  assert.equal(await late,'second');
  const cancelled=h.list(500);
  await h.tick(8100);
  h.controller.abort();
  await assert.rejects(cancelled,{kind:'cancelled'});
  await h.tick(25000);
  assert.equal(h.pending.length,5);
});
