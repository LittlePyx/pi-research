import assert from 'node:assert/strict';
import test from 'node:test';
import { createScreeningRequestTrace } from '../lib/screening-request-trace.mjs';

const input = () => ({
  spaceId: 'math', scanJobId: 'resume-14', model: 'test-model', mode: 'fast', attempt: 1,
  timeoutMs: 24000, maxTokens: 2600, promptCharacters: 18000,
  records: [{ canonicalId: 'doi:qa/one', title: 'QA $\\alpha$', abstract: 'Evidence. '.repeat(90) }],
  apiKey: 'MUST_NOT_LOG_KEY', memoryContext: 'MUST_NOT_LOG_MEMORY',
});

test('request evidence distinguishes response headers, stalled body, and completed validation', () => {
  let clock = 100000;
  const events = [];
  const first = createScreeningRequestTrace(input(), { now: () => clock, emit: event => events.push(event) });
  clock += 250;
  first.headers(200);
  first.validation({ missingIds: ['MUST_NOT_LOG_DOI'], matchedCount: 0 });
  clock += 23750;
  const failed = first.finish('failed', 'timeout');
  assert.equal(failed.phase, 'body');
  assert.equal(failed.httpStatus, 200);
  assert.equal(failed.headersMs, 250);
  assert.equal(failed.bodyMs, null);
  assert.equal(failed.durationMs, 24000);
  assert.equal(failed.completed, 0);
  assert.equal(events.find(event => event.kind === 'screening_record_size').abstractCharacters, input().records[0].abstract.length);
  assert.equal(events.find(event => event.kind === 'screening_request_finished').validation.missingCount, 1);
  assert.doesNotMatch(JSON.stringify(events), /MUST_NOT_LOG|doi:qa|Evidence|alpha/);

  const successEvents = [];
  const second = createScreeningRequestTrace(input(), { now: () => clock, emit: event => successEvents.push(event) });
  clock += 50;
  second.headers(200);
  clock += 500;
  second.body({ choices: [{ finish_reason: 'stop', message: { content: 'private output', reasoning_content: 'private reasoning' } }],
    usage: { prompt_tokens: 100, completion_tokens: 20 } });
  second.phase('validate');
  clock += 10;
  const passed = second.finish('success', '', 1);
  assert.equal(passed.bodyMs, 500);
  assert.equal(passed.finishReason, 'stop');
  assert.equal(passed.durationMs, 560);
  assert.equal(passed.contentCharacters, 14);
  assert.equal(passed.inputTokens, 100);
  assert.equal(successEvents.length, 2);
  assert.equal(JSON.stringify(successEvents).includes('private'), false);
});

test('timeouts before headers and malformed model output retain distinct failure phases', () => {
  const trace = createScreeningRequestTrace(input(), { emit: () => {} });
  const before = trace.finish('failed', 'timeout');
  assert.equal(before.phase, 'headers');
  assert.equal(before.httpStatus, null);
  assert.equal(before.headersMs, null);
  const parse = createScreeningRequestTrace(input(), { emit: () => {} });
  parse.headers(200);
  parse.body({ choices: [{ finish_reason: 'length', message: { content: '{"screens":[' } }] });
  const malformed = parse.finish('failed', 'invalid_model_output');
  assert.equal(malformed.phase, 'parse');
  assert.equal(malformed.finishReason, 'length');
  assert.equal(malformed.completed, 0);
});

test('trace logging failure never changes screening and oversized input stays private', () => {
  const trace = createScreeningRequestTrace(input(), { emit: () => { throw new Error('logging unavailable'); } });
  assert.doesNotThrow(() => trace.finish('failed', 'timeout'));
  const events = [];
  const oversized = createScreeningRequestTrace({ ...input(), records: [{ title: 'x'.repeat(25000) }] }, { emit: event => events.push(event) });
  oversized.finish('failed', 'timeout');
  assert.equal(events.length, 3);
  assert.equal(events.at(-1).titleCharacters, 25000);
  assert.doesNotMatch(JSON.stringify(events), /xxx/);
});
