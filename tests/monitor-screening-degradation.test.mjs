import {publicationText} from '../lib/publication-text.ts';
import {screeningAbstracts} from '../lib/discovery/screening-abstracts.ts';
import {deepSeekFetch} from "../lib/deepseek-transport.mjs";
import { isFatalModelFailure, modelFailureCode } from '../lib/monitor-fault-policy.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createScreeningRequestTrace } from '../lib/screening-request-trace.mjs';
import { matchScreeningRecords } from '../lib/screening-identity.mjs';

const source = await readFile(new URL('../app/api/monitor/route.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('route.ts', source, ts.ScriptTarget.Latest, true);
function load(name, dependencies) {
  const scopeRule = ast.statements.filter(ts.isVariableStatement)
    .flatMap(statement => [...statement.declarationList.declarations]).find(item => item.name.getText(ast) === 'SCOPE_EVIDENCE_RULE');
  dependencies={publicationText,deepSeekFetch,SCOPE_EVIDENCE_RULE:scopeRule.initializer.text,...dependencies};
  dependencies = {
    matchScreeningRecords, screeningAbstracts,
    createScreeningRequestTrace: input => createScreeningRequestTrace(input, { emit: () => {} }),
    recordReliabilityEvent: async () => {},
    ...dependencies,
  };
  const node = ast.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  assert.ok(node, `production function ${name} must exist`);
  const code = ts.transpileModule(node.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(dependencies), `${code}; return ${name};`)(...Object.values(dependencies));
}
function constant(name) {
  const value = source.match(new RegExp(`const ${name} = ([\\d_]+);`))?.[1];
  assert.ok(value, `production constant ${name} must exist`);
  return Number(value.replaceAll('_', ''));
}
const size = constant('QUICK_SCREEN_BATCH_SIZE');
const concurrency = constant('QUICK_SCREEN_CONCURRENCY');
function screenDependencies(batch) {
  return {
    shanghaiDateKey: () => '2026-09-09', usageCount: async () => 0,
    developmentAnalysisUnbounded: () => true,
    QUICK_SCREEN_BATCH_SIZE: size, QUICK_SCREEN_CONCURRENCY: concurrency,
    quickScreenBatch: batch, isNonRetryableDeepSeekError: error => error?.fatal === true,
  };
}

test('both domains retain successful screening groups without rejecting a timed-out group', async () => {
  for (const domain of ['information_theory', 'applied_mathematics']) {
    const candidates = Array.from({ length: size * concurrency }, (_, i) => ({ canonicalId: `${domain}:${i}` }));
    const before = structuredClone(candidates);
    const seen = [];
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const run = load('quickScreenCandidates', screenDependencies(async (_db, _space, _user, group) => {
      seen.push(group.map(p => p.canonicalId));
      if (group[0].canonicalId.endsWith(':0')) throw timeout;
      return group.map(p => ({ ...p, isPaper: true, relevanceScore: 85, qualityScore: 80 }));
    }));
    const result = await run({}, { id: domain }, 'fixture-workspace', candidates, 'fixture-only');
    assert.equal(seen.length, concurrency);
    assert.deepEqual(result.screens.map(p => p.canonicalId), candidates.slice(size).map(p => p.canonicalId));
    assert.deepEqual(result.errors, [timeout]);
    assert.deepEqual(candidates, before);
    assert.equal(result.screens.some(p => p.isPaper === false), false);
  }
});

test('all screening timeouts remain errors, while fatal authentication failures are propagated', async () => {
  const candidates = [{ canonicalId: 'fixture:one' }];
  const timeout = new DOMException('timed out', 'TimeoutError');
  const run = load('quickScreenCandidates', screenDependencies(async () => { throw timeout; }));
  assert.deepEqual(await run({}, { id: 'fixture' }, 'fixture', candidates, 'fixture-only'), { screens: [], errors: [timeout] });
  const fatal = Object.assign(new Error('fixture credential failure'), { fatal: true });
  const fail = load('quickScreenCandidates', screenDependencies(async () => { throw fatal; }));
  await assert.rejects(fail({}, { id: 'fixture' }, 'fixture', candidates, 'fixture-only'), error => error === fatal);
});

test('screening timeout retries are bounded and never produce synthetic scores or usage success', async () => {
  const requests = [];
  const deadlines = [];
  const diagnostics = [];
  const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  const run = load('quickScreenBatch', {
    createScreeningRequestTrace: input => createScreeningRequestTrace(input, { emit: () => {} }),
    recordReliabilityEvent: async (_database, event) => { diagnostics.push(event); },
    loadRouteReviewTitles: async () => [],
    inferDomainProfile: () => ({ key: 'applied_mathematics' }),
    domainCoveragePrompt: () => '', routeReviewOrigins: () => [], MONITOR_MODEL: 'fixture-model',
    QUICK_SCREEN_FAST_TIMEOUT_MS: constant('QUICK_SCREEN_FAST_TIMEOUT_MS'),
    QUICK_SCREEN_RESCUE_TIMEOUT_MS: constant('QUICK_SCREEN_RESCUE_TIMEOUT_MS'),
    QUICK_SCREEN_RETRY_TIMEOUT_MS: constant('QUICK_SCREEN_RETRY_TIMEOUT_MS'),
    AbortSignal: { timeout(ms) { deadlines.push(ms); return undefined; } },
    fetch: async (_url, request) => { requests.push(JSON.parse(request.body)); throw timeout; },
    isNonRetryableDeepSeekError: () => false, monitorErrorCode: () => 'timeout', setTimeout: callback => callback(),
    recordUsage: () => assert.fail('failed requests must not be recorded as successful screening'),
  });
  const database = { prepare: () => ({ bind: () => ({ first: async () => ({ profile_key: 'applied_mathematics' }) }) }) };
  const candidates = Array.from({ length: size }, (_, i) => ({ canonicalId: `fixture:${i}`, abstractText: 'Supplied abstract.' }));
  await assert.rejects(run(database, { id: 'fixture', name: 'QA mathematics' }, 'fixture', candidates, 'fixture-only', 'fast', 'resume-14'), error => error === timeout);
  assert.equal(requests.length, 2);
  assert.deepEqual(deadlines, [constant('QUICK_SCREEN_FAST_TIMEOUT_MS'), constant('QUICK_SCREEN_RETRY_TIMEOUT_MS')]);
  const inputs = requests.map(r => JSON.parse(r.messages[1].content.split('Records: ')[1]));
  assert.equal(inputs[0].length, size);
  assert.equal(inputs[1].length, Math.ceil(size / 2));
  assert.deepEqual(inputs[1], inputs[0].slice(0, Math.ceil(size / 2)));
  assert.equal(requests.every(r => r.response_format.type === 'json_object'), true);
  assert.equal(diagnostics.length, 2);
  assert.deepEqual(diagnostics.map(event => event.metadata.recordCount), [size, Math.ceil(size / 2)]);
  assert.equal(diagnostics.every(event => event.scanJobId === 'resume-14' && event.metadata.phase === 'headers' && event.metadata.completed === 0), true);
});

test('only complete additions use spare screening space without reordering or borrowing from a retry', () => {
  const first = 'A'.repeat(1400) + ' the effect was not significant ' + 'z'.repeat(1300);
  const small = 'B'.repeat(2440);
  const short = 'C'.repeat(1460);
  const records = [first, small, short].map(abstractText => ({abstractText}));
  const before = structuredClone(records);
  const fast = screeningAbstracts(records, true);
  assert.ok(fast[0].includes(' […] '));
  assert.ok(fast[1].includes(' […] '));
  assert.equal(fast[2], short);
  // The rescue request is never halved. Only the smaller addition fits.
  const rescue = screeningAbstracts(records, false);
  assert.ok(rescue[0].includes(' […] '));
  assert.deepEqual(rescue.slice(1), [small, short]);
  assert.deepEqual(records, before);
});

test('screening does not expand malformed abstracts, split Unicode pairs or use another paper as evidence', () => {
  const long = 'x'.repeat(1399) + '𝑎' + ' not significant '.repeat(500) + '𝛽' + 'z'.repeat(799);
  const broken = 'Abstract not available. ' + 'm'.repeat(2350);
  const cutoff = 'c'.repeat(12000);
  const snippets = screeningAbstracts([long, broken, cutoff, ...Array(10).fill('s'.repeat(1200))].map(abstractText=>({abstractText})), false);
  assert.equal(snippets[0], 'x'.repeat(1399) + ' […] ' + 'z'.repeat(799));
  for (const text of snippets.slice(0, 3)) assert.ok(text.includes(' […] '));
  assert.equal(screeningAbstracts([{abstractText:'a'.repeat(2202)}], true)[0].length, 2202);
  assert.deepEqual(screeningAbstracts([], true), []);
});

test('original worst case and relative abstract budgets hold for each batch and fast retry', () => {
  const lengths = [0, 180, 1500, 2198, 2200, 2202, 2220, 2460, 3200, 4600, 11999];
  for (let n=1; n<=size; n++) for (let offset=0; offset<lengths.length; offset++) {
    const items = Array.from({length:n}, (_,i)=>({abstractText:String.fromCharCode(65+i).repeat(lengths[(offset+3*i)%lengths.length])}));
    for (const fast of [true, false]) {
      const out = screeningAbstracts(items, fast);
      assert.equal(out.length, n);
      for (const count of fast ? [n, Math.ceil(n/2)] : [n]) {
        const prior = items.slice(0,count).reduce((sum, x)=>sum+(x.abstractText.length<=2200?x.abstractText.length:2205),0);
        const used = out.slice(0,count).reduce((sum, x)=>sum+x.length,0);
        assert.ok(used<=2205*count && used<=prior+Math.floor(prior/5));
      }
      for (const [i,x] of items.entries()) {
        const s=x.abstractText;
        assert.ok(out[i]===s || (s.length>2200 && out[i]===s.slice(0,1400)+' […] '+s.slice(-800)));
      }
    }
  }
});

test('smaller timeout retry returns only evaluated IDs; rescue and non-timeout retries keep full coverage', async () => {
  for (const [mode, errorCode] of [['fast', 'timeout'], ['rescue', 'timeout'], ['fast', 'invalid_response']]) {
    let calls = 0;
    let usageWrites = 0;
    const inputs = [], prompts = [];
    const run = load('quickScreenBatch', {
      loadRouteReviewTitles: async () => [], domainCoveragePrompt: () => '', routeReviewOrigins: () => [],
      MONITOR_MODEL: 'fixture-model',
      QUICK_SCREEN_FAST_TIMEOUT_MS: constant('QUICK_SCREEN_FAST_TIMEOUT_MS'),
      QUICK_SCREEN_RESCUE_TIMEOUT_MS: constant('QUICK_SCREEN_RESCUE_TIMEOUT_MS'),
      QUICK_SCREEN_RETRY_TIMEOUT_MS: constant('QUICK_SCREEN_RETRY_TIMEOUT_MS'),
      AbortSignal: { timeout: () => undefined },
      fetch: async (_url, request) => {
        const body = JSON.parse(request.body);
        const papers = JSON.parse(body.messages[1].content.split('Records: ')[1]);
        prompts.push(body.messages[1].content);
        inputs.push(papers);
        if (++calls === 1) throw new Error('fixture failure');
        return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ screens: papers.map(p => ({
          canonicalId: p.canonicalId, isPaper: true, relevanceScore: 85, qualityScore: 80, screeningReason: 'Direct evidence',
        })) }) } }] }) };
      },
      monitorErrorCode: () => errorCode, isNonRetryableDeepSeekError: () => false, setTimeout: callback => callback(),
      parseQuickScreenPayload: content => JSON.parse(content).screens, inferModelScoreScale: () => 100,
      normalizeModelScore: score => score, cleanText: text => text, hasStrongFitScoreContradiction: () => false,
      shanghaiDateKey: () => '2026-09-10', recordUsage: async () => { usageWrites++; },
    });
    const database = { prepare: () => ({ bind: () => ({ first: async () => ({ profile_key: 'applied_mathematics' }) }) }) };
    const complete = 'A'.repeat(1400) + ' The proposed estimator did not improve coverage. ' + 'b'.repeat(1150);
    const candidates = Array.from({ length: size }, (_, i) => ({
      canonicalId: `fixture:${i}`, abstractText: i === 0 ? complete : i === 1 ? 'y'.repeat(11000) : 'Evidence. '.repeat(140), horizon: 'years',
    }));
    const original = structuredClone(candidates);
    const first = await run(database, { id: 'fixture' }, 'fixture', candidates, 'fixture-only', mode);
    const expected = mode === 'fast' && errorCode === 'timeout' ? Math.ceil(size / 2) : size;
    assert.equal(first.length, expected);
    assert.equal(inputs[1].length, expected);
    assert.equal(inputs[0][0].abstractExcerpt, undefined);
    assert.equal(inputs[0][1].abstractExcerpt, true);
    assert.match(prompts[0], /without visible support remains unverified/);
    assert.equal(inputs[0][0].abstract.length, complete.length);
    assert.ok(inputs[0][0].abstract.includes('did not improve coverage'));
    assert.deepEqual(inputs[1], inputs[0].slice(0, expected));
    assert.equal(calls, 2);
    assert.equal(usageWrites, 3);
    assert.deepEqual(candidates, original);
    const completed = new Set(first.map(p => p.canonicalId));
    const remaining = candidates.filter(p => !completed.has(p.canonicalId));
    if (remaining.length) {
      const next = await run(database, { id: 'fixture' }, 'fixture', remaining, 'fixture-only', mode);
      assert.deepEqual([...first, ...next].map(p => p.canonicalId), original.map(p => p.canonicalId));
      assert.equal(calls, 3);
      assert.doesNotMatch(prompts[2], /abstractExcerpt/);
    }
  }
});

test('real HTTP keep-alive without a model result is diagnosed as body timeout, never screened', { timeout: 10000 }, async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.flushHeaders();
    response.write('\n');
    const keepAlive = setInterval(() => response.write('\n'), 30);
    response.on('close', () => clearInterval(keepAlive));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const events = [];
  const diagnostics = [];
  const run = load('quickScreenBatch', {
    createScreeningRequestTrace: input => createScreeningRequestTrace(input, { emit: event => events.push(event) }),
    recordReliabilityEvent: async (_db, event) => { diagnostics.push(event); },
    loadRouteReviewTitles: async () => [], inferDomainProfile: () => ({ key: 'applied_mathematics' }),
    domainCoveragePrompt: () => '', routeReviewOrigins: () => [], MONITOR_MODEL: 'fixture-model',
    QUICK_SCREEN_FAST_TIMEOUT_MS: 1000, QUICK_SCREEN_RESCUE_TIMEOUT_MS: 1000, QUICK_SCREEN_RETRY_TIMEOUT_MS: 500,
    AbortSignal, fetch: (_url, request) => fetch(`http://127.0.0.1:${server.address().port}`, request),
    isNonRetryableDeepSeekError: () => false, monitorErrorCode: () => 'timeout', setTimeout: callback => callback(),
    recordUsage: () => assert.fail('an HTTP 200 without a model result is not a successful evaluation'),
  });
  const database = { prepare: () => ({ bind: () => ({ first: async () => ({ profile_key: 'applied_mathematics' }) }) }) };
  try {
    await assert.rejects(run(database, { id: 'fixture' }, 'fixture', [
      { canonicalId: 'fixture:body-stall', abstractText: 'Supplied evidence.' },
    ], 'fixture-only', 'fast', 'resume-body-stall'), error => /abort|timeout/i.test(error.name + error.message));
    assert.equal(diagnostics.length, 2);
    assert.equal(diagnostics.every(event => event.metadata.httpStatus === 200 && event.metadata.phase === 'body' && event.metadata.completed === 0), true);
    assert.equal(events.filter(event => event.kind === 'screening_record_size').length, 2);
    assert.doesNotMatch(JSON.stringify(events), /fixture:body-stall|Supplied evidence/);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('fast screening retains thirteen valid papers after one identity mismatch and finishes only the remaining paper next', async () => {
  for (const domain of ['applied_mathematics', 'information_theory']) {
    const candidates = Array.from({ length: 14 }, (_, i) => ({ canonicalId: `${domain}:${i}`, abstractText: 'Evidence.', horizon: 'months' }));
    // Exact punctuation from the production queue. HTML text cleanup destroys
    // <0812:lbotao> even when the model copies this identity perfectly.
    candidates[13].canonicalId = 'doi:10.1130/0091-7613(1990)018<0812:lbotao>2.3.co;2';
    const requests = [];
    const diagnostics = [];
    const run = load('quickScreenBatch', {
      loadRouteReviewTitles: async () => [], domainCoveragePrompt: () => '', routeReviewOrigins: () => [],
      MONITOR_MODEL: 'fixture-model', QUICK_SCREEN_FAST_TIMEOUT_MS: 24000,
      QUICK_SCREEN_RESCUE_TIMEOUT_MS: 28000, QUICK_SCREEN_RETRY_TIMEOUT_MS: 12000,
      AbortSignal: { timeout: () => undefined },
      fetch: async (_url, request) => {
        const papers = JSON.parse(JSON.parse(request.body).messages[1].content.split('Records: ')[1]);
        requests.push(papers.map(p => p.canonicalId));
        if (requests.length > 1 && papers.length === 14) throw new DOMException('timeout', 'TimeoutError');
        const screens = (papers.length === 14 ? papers.slice(0, 13) : papers).map(p => ({
          canonicalId: p.canonicalId, isPaper: true, relevanceScore: 85, qualityScore: 80, screeningReason: 'Direct evidence.',
        }));
        if (papers.length === 14) screens.push({ ...screens[0], canonicalId: 'unknown-model-identity' });
        return { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ screens }) } }] }) };
      },
      monitorErrorCode: () => 'timeout', isNonRetryableDeepSeekError: () => false, setTimeout: callback => callback(),
      parseQuickScreenPayload: content => JSON.parse(content).screens, inferModelScoreScale: () => 'percent',
      normalizeModelScore: score => score, cleanText: load('cleanText', {}), hasStrongFitScoreContradiction: () => false,
      shanghaiDateKey: () => '2026-09-10', recordUsage: async () => {},
      recordReliabilityEvent: async (_db, event) => diagnostics.push(event),
    });
    const database = { prepare: () => ({ bind: () => ({ first: async () => ({ profile_key: domain }) }) }) };
    const first = await run(database, { id: domain }, 'fixture', candidates, 'fixture-only', 'fast', 'resume-14');
    assert.equal(first.length, 13);
    assert.equal(requests.length, 1, 'do not repeat a whole group after preserving valid results');
    assert.equal(diagnostics[0].outcome, 'degraded');
    assert.deepEqual(diagnostics[0].metadata.validation.missingIds, [candidates[13].canonicalId]);
    assert.equal(diagnostics[0].metadata.validation.unexpectedCount, 1);
    const done = new Set(first.map(p => p.canonicalId));
    const remaining = candidates.filter(p => !done.has(p.canonicalId));
    const second = await run(database, { id: domain }, 'fixture', remaining, 'fixture-only', 'fast', 'resume-14');
    assert.deepEqual([...first, ...second].map(p => p.canonicalId), candidates.map(p => p.canonicalId));
    assert.deepEqual(requests[1], [candidates[13].canonicalId]);
    await assert.rejects(run(database, { id: domain }, 'fixture', candidates, 'fixture-only', 'rescue', 'rescue-14'));
  }
});

test('rescue screening maps short request IDs back to exact stored IDs and requires a complete, unambiguous batch', async () => {
  const ids = ['doi:10.1130/0091-7613(1990)018<0812:lbotao>2.3.co;2', 'arxiv:2608.12345', 'R1', 'title:' + 'a1'.repeat(32)];
  const candidates = ids.map((canonicalId, i) => ({
    canonicalId, title: 'paper ' + i, abstractText: 'Original abstract ' + i, horizon: 'months'
  }));
  const db = {prepare: () => ({bind: () => ({first: async () => ({profile_key: 'general_research'})})})};
  const space = {id:'s',name:'s',description:'study'};
  for (const scenario of ['shuffled', 'mixed legacy', 'missing', 'unknown', 'extra unknown', 'duplicate', 'legacy alias collision', 'invalid score']) {
    const traces = [];
    let calls = 0;
    const realBatch = load('quickScreenBatch', {
      loadRouteReviewTitles: async () => [], domainCoveragePrompt: () => '', routeReviewOrigins: () => [],
      MONITOR_MODEL:'fixture', QUICK_SCREEN_FAST_TIMEOUT_MS:1000, QUICK_SCREEN_RESCUE_TIMEOUT_MS:1000, QUICK_SCREEN_RETRY_TIMEOUT_MS:1000,
      monitorErrorCode: () => 'invalid_response', isNonRetryableDeepSeekError: () => false, setTimeout: cb => cb(),
      parseQuickScreenPayload: load('parseQuickScreenPayload',{parseJsonObject:JSON.parse}),
      inferModelScoreScale: () => 'percent', normalizeModelScore: Number, cleanText: load('cleanText',{}),
      hasStrongFitScoreContradiction: () => false, shanghaiDateKey: () => '2026-12-09', recordUsage: async () => {},
      recordReliabilityEvent: async (_db,event) => traces.push(event.metadata.validation),
      fetch: async (_url,request) => {
        calls++;
        const prompt = JSON.parse(request.body).messages[1].content;
        const records = JSON.parse(prompt.split('Records: ')[1]);
        assert.equal(new Set(records.map(r => r.canonicalId)).size, 4);
        for (const [i, record] of records.entries()) {
          assert.match(record.canonicalId,/^R[0-9]+$/);
          assert.ok(!ids.includes(record.canonicalId));
          assert.equal(record.title,candidates[i].title);
          assert.equal(record.abstract,candidates[i].abstractText);
        }
        const screens = records.map((r,i) => ({
          canonicalId:r.canonicalId, isPaper:true, relevanceScore:81+i, qualityScore:80, screeningReason:'Paper ' + i
        }));
        if (scenario === 'mixed legacy') screens[2].canonicalId = ids[2];
        if (scenario === 'missing') screens.pop();
        if (scenario === 'unknown') screens[3].canonicalId = 'title:' + 'b'.repeat(64);
        if (scenario === 'extra unknown') screens.push({...screens[0],canonicalId:'R999'});
        if (scenario === 'duplicate') screens[3].canonicalId = screens[2].canonicalId;
        if (scenario === 'legacy alias collision') screens[3].canonicalId = ids[2];
        if (scenario === 'invalid score') screens[3].qualityScore = null;
        const content = JSON.stringify({screens:screens.reverse()});
        return {ok:true,status:200,json:async () => ({choices:[{finish_reason:'stop',message:{content}}]})};
      }
    });
    const run = load('quickScreenCandidates',screenDependencies(realBatch));
    const result = await run(db,space,'user',candidates,'fixture-only','rescue','existing-job');
    if (['shuffled','mixed legacy'].includes(scenario)) {
      assert.equal(calls,1);
      assert.deepEqual(result.errors,[]);
      assert.deepEqual(result.screens.map(s => [s.canonicalId,s.relevanceScore]),ids.map((id,i) => [id,81+i]));
    } else {
      assert.equal(calls,2);
      assert.deepEqual(result.screens,[]);
      assert.match(result.errors[0]?.message,/unique valid identity/);
      if (scenario === 'unknown') assert.deepEqual(traces[0].missingIds,[ids[3]]);
      if (scenario === 'legacy alias collision') assert.deepEqual(traces[0].duplicateIds,[ids[2]]);
    }
  }
});

test('an HTTP 402 with a non-JSON body stops the screening batch on its first call', async () => {
  let calls = 0;
  const diagnostics = [];
  const run = load('quickScreenBatch', {
    loadRouteReviewTitles: async () => [], inferDomainProfile: () => ({ key: 'general_research' }),
    domainCoveragePrompt: () => '', routeReviewOrigins: () => [], MONITOR_MODEL: 'fixture',
    QUICK_SCREEN_FAST_TIMEOUT_MS: 1000, QUICK_SCREEN_RESCUE_TIMEOUT_MS: 1000, QUICK_SCREEN_RETRY_TIMEOUT_MS: 1000,
    DEEPSEEK_BALANCE_ERROR: 'deepseek_insufficient_balance',
    isNonRetryableDeepSeekError: isFatalModelFailure, monitorErrorCode: modelFailureCode,
    recordReliabilityEvent: async (_db, event) => diagnostics.push(event),
    fetch: async () => { calls++; return new Response('payment rejected', { status: 402 }); },
  });
  const db = { prepare: () => ({ bind: () => ({ first: async () => ({ profile_key: 'general_research' }) }) }) };
  await assert.rejects(run(db, {id:'space',name:'Test'}, 'test', [{canonicalId:'paper',abstractText:'Evidence.'}],
    'fixture-only', 'fast', 'job'), /deepseek_insufficient_balance/);
  assert.equal(calls, 1);
  assert.equal(diagnostics.at(-1).errorCode, 'insufficient_balance');
  assert.equal(diagnostics.at(-1).metadata.httpStatus, 402);
});
