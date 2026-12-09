import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { shouldReclaimMonitorLease } from '../lib/monitor-follower-control.mjs';
const source = fs.readFileSync(new URL('../app/research-app.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('client.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const compiled = ts.transpileModule(['advanceMonitorPipeline', 'followMonitorPipeline', 'isMonitorScanning', 'pipelinePaused'].map(name =>
  ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name).getText(ast)).join('\n'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const active = { status: 'deep_reviewing', scanJob: { id: 'same-job' }, leaseToken: 'fixture', leaseGeneration: 1,
  leaseExpiresAt: new Date(Date.now() + 60000).toISOString() };
const ready = { ...active, status: 'ready', scanJob: { id: 'same-job', checkpoint: 'complete' } };
function run(fetch) {
  return new Function('fetch', 'window', 'shouldReclaimMonitorLease', compiled + ';return advanceMonitorPipeline;')(
    fetch, { setTimeout: fn => fn() }, shouldReclaimMonitorLease);
}
test('a canceled advance or response body follows the saved job without a duplicate stage call', async () => {
  for (const phase of ['headers', 'body']) {
    const calls = [], updates = [];
    const result = await run(async (url, options = {}) => {
      calls.push(options.method || 'GET');
      if (calls.length === 1) {
        if (phase === 'headers') throw new TypeError('fixture connection interrupted');
        return { ok: true, json: async () => { throw new DOMException('fixture body interrupted', 'AbortError'); } };
      }
      return { ok: true, json: async () => ({ monitor: ready }) };
    })('space', active, monitor => updates.push(monitor));
    assert.deepEqual(calls, ['POST', 'GET']);
    assert.deepEqual(result, ready);
    assert.deepEqual(updates, [ready]);
  }
});
test('busy storage resumes the same fenced job after a confirmed checkpoint transition',async()=>{
  const calls=[],starting={...active,scanJob:{id:'same-job',checkpoint:'fresh_deduplicating'}};
  const responses=[Response.json({code:'workspace_busy'},{status:503,headers:{'Retry-After':'10'}}),
    Response.json({monitor:{...active,leaseActive:true,advanceInFlight:false,scanJob:{id:'same-job',checkpoint:'screening'}}}),Response.json({monitor:ready})];
  const result=await run(async(url,init)=>{calls.push([url,init]);return responses.shift()})('space',starting,()=>{});
  assert.equal(result.status,'ready');assert.equal(calls.length,3);assert.match(calls[1][0],/pipeline=1/);
  assert.deepEqual({...JSON.parse(calls[0][1].body), expectedCheckpoint:'screening'},JSON.parse(calls[2][1].body));
});
test('a canceled view stops recovery and explicit server rejection stays visible', async () => {
  let canceled = false, calls = 0;
  const result = await run(async () => { calls++; canceled = true; throw new TypeError('offline'); })(
    'space', active, () => assert.fail('canceled update'), () => canceled);
  assert.equal(calls, 1);
  assert.deepEqual(result, active);
  await assert.rejects(run(async () => ({ ok: false, json: async () => ({ error: 'explicit server failure' }) }))(
    'space', active, () => {}), /explicit server failure/);
});

test('an unchanged deduplication checkpoint resumes once under its original lease', async () => {
  const initial = {...active, scanJob: {id: 'same-job', checkpoint: 'fresh_deduplicating'}};
  const saved = {...initial, leaseActive: true, advanceInFlight: false, automation: {paused: true, pauseReason: 'user_paused'}};
  const busy = () => Response.json({code: 'workspace_busy'}, {status: 503, headers: {'Retry-After': '10'}});
  for (const [overrides, checkpoint, retry] of [
    [{}, 'fresh_deduplicating', true],
    [{advanceInFlight: true}, 'fresh_deduplicating', false],
    [{leaseGeneration: 2}, 'fresh_deduplicating', false],
    [{leaseActive: false}, 'fresh_deduplicating', false],
    [{scanJob: {id: 'other-job', checkpoint: 'fresh_deduplicating'}}, 'fresh_deduplicating', false],
    [{automation: {paused: true, pauseReason: 'model_unavailable'}}, 'fresh_deduplicating', false],
    [{}, 'screening', false],
    [{}, 'discovering_days', false],
  ]) {
    const calls = [];
    const start = {...initial, scanJob: {...initial.scanJob, checkpoint}};
    const observation = {...saved, scanJob: start.scanJob, ...overrides};
    const fetch = async (url, init = {}) => {
      calls.push(init.body ? JSON.parse(init.body) : 'read');
      if (calls.length === 1 || (retry && calls.length === 3)) return busy();
      return Response.json({monitor: calls.length === 2 ? observation : ready});
    };
    assert.equal((await run(fetch)('space', start, () => {})).status, 'ready');
    assert.deepEqual(calls.map(v => v.action || v), retry ? ['advance','read','advance','read'] : ['advance','read','read']);
    if (retry) assert.deepEqual(calls[2], {...calls[0], expectedCheckpoint: checkpoint});
  }
});
