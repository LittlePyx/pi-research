import * as problemChecks from '../lib/problem-evidence.ts';
import {publicationText} from '../lib/publication-text.ts';
import {modelFailureCode} from '../lib/monitor-fault-policy.mjs';
import {checkScopeEvidence,requiredScopeClauses,resultFactRules} from "../lib/recommendation-scope.ts";
import {deepSeekFetch} from "../lib/deepseek-transport.mjs";
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import * as identity from '../lib/canonical-response.mjs';
import * as evidence from '../lib/evidence-verification.ts';
import { ABSTRACT_SCOPE_RULE, MEASUREMENT_DRAFT_RULE } from '../lib/abstract-integrity.ts';
import { mathematicalFactRules } from '../lib/discovery/qualified-bounds.ts';
import { coverageFactRules } from '../lib/discovery/coverage-evidence.ts';
import * as draft from '../lib/recommendation-draft.mjs';

const source = await readFile(new URL('../app/api/monitor/route.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('route.ts', source, ts.ScriptTarget.Latest, true);
const helpers = ['cleanText', 'recommendationVerificationPayload', 'recommendationVerificationFields',
  'recommendationVerificationRequiredFields', 'correctedRecommendationReview', 'isPublishedRecommendation',
  'pendingRecommendationReview', 'degradedRecommendationReview', 'allocatedTokenShare', 'paperReviewMapRole'];
function load(name, dependencies) {
  const scopeRule = ast.statements.filter(ts.isVariableStatement)
    .flatMap(statement => [...statement.declarationList.declarations]).find(item => item.name.getText(ast) === 'SCOPE_EVIDENCE_RULE');
  dependencies={checkScopeEvidence,requiredScopeClauses,deepSeekFetch,SCOPE_EVIDENCE_RULE:scopeRule.initializer.text,...dependencies};
  const nodes = [...helpers, name].map(key => {
    const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === key);
    assert.ok(node, key);
    return node.getText(ast);
  });
  const deps = { ...problemChecks, publicationText, modelFailureCode, ABSTRACT_SCOPE_RULE, MEASUREMENT_DRAFT_RULE, mathematicalFactRules, coverageFactRules, resultFactRules, ...identity, ...evidence, ...draft, parseJsonObject: JSON.parse,
    publicationHolds:async()=>new Map(),
    MONITOR_MODEL: 'fixture', VERIFICATION_TIMEOUT_MS: 1000, VERIFICATION_CORRECTION_TIMEOUT_MS: 1000,
    recordUsage: async () => {}, traceVerificationResponse: () => {}, ...dependencies };
  const code = ts.transpileModule(nodes.join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(deps), `${code}; return ${name};`)(...Object.values(deps));
}
const id = 'doi:10.1130/0091-7613(1990)018<0812:lbotao>2.3.co;2';
const sentence = 'The supplied abstract describes a bounded estimate obtained with the stated mathematical method.';
const review = { canonicalId: id, recommended: true, trackId: '', verificationInputTokens: 0, verificationOutputTokens: 0,
  verificationStatus: 'pending', verificationRetryable: true, verificationReport: {},
  researchQuestionsZh: ['问题一', '问题二'], researchQuestionsEn: ['Question one?', 'Question two?'],
  researchProblemImpactZh: '', researchProblemImpactEn: '', researchDecisionZh: '', researchDecisionEn: '' };
for (const field of ['summary', 'whyRead', 'problem', 'method', 'contribution', 'limitations', 'readingFocus']) {
  review[field + 'Zh'] = '隔离测试摘要明确描述了有界估计及其使用的方法；所有结论仅限于提供的证据，不推断其适用范围。';
  review[field + 'En'] = sentence;
}
const verdict = { verdict: 'verified', coverageScore: 95, supportedFields: ['summary', 'problem', 'method', 'contribution', 'limitations'],
  unsupportedFields: [], overstatements: [], contradictionRisks: [], supportedEvidenceIds: ['abstract-1'],
  claimChecks: ['summary', 'problem', 'method', 'contribution', 'limitations'].map(field => ({ field, claimExcerpt: sentence,
    evidenceId: 'abstract-1', verdict: 'supported', reason: 'Within supplied evidence.' })), reason: 'Grounded in the supplied abstract.' };
const response = payload => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(payload) } }],
  usage: { prompt_tokens: 20, completion_tokens: 10 } }) });
async function verify(records, correction = false, draftFields = {}, evidenceText = sentence, researchScope = "", prompts) {
  const run = load('verifyRecommendationBatch', {
    recommendationVerificationEvidence: async () => ({ source: 'abstract', units: [{ id: 'abstract-1', text: evidenceText }] }),
    fetch: async (_url, init) => {
      if(prompts)prompts.push(JSON.parse(init.body).messages.map(m=>m.content).join("\n"));
      return response(correction ? { corrections: records } : { verifications: records });
    },
  });
  const inputReview = { ...structuredClone(review), ...draftFields };
  if (correction) inputReview.verificationReport = { correctionRequested: true, audit: { ...verdict, verdict: 'revise' } };
  const before = structuredClone(inputReview);
  try {
    return await run({ database: {}, spaceId: 'fixture', usageDate: '2026-09-10', workspaceScope: 'fixture',
      spaceScope: 'fixture', researchScope, apiKey: 'fixture-only', candidates: [{ canonicalId: id, title: 'QA bounded estimate' }], reviews: [inputReview] });
  } finally { assert.deepEqual(inputReview, before); }
}

test('the final recommendation and a corrected draft cannot use a tight norm bound for graph matching',async()=>{
  const text='The streaming algorithm produces a lower bound on memory for estimating a vector norm and a matching upper bound.';
  const quote='lower bound on memory';
  const evaluate=async(scope,correction,summary)=>{
    const fields={summaryEn:summary,recommendationTier:"must_read",proposedRecommendationTier:"must_read"};
    const audit={...verdict,
      scopeChecks:requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:'abstract-1',quote})),
      claimChecks:verdict.claimChecks.map(x=>({...x,claimExcerpt:quote,evidenceQuote:quote}))};
    const entry=correction?{canonicalId:id,corrected:fields,verification:audit}:{canonicalId:id,...audit};
    return (await verify([entry],correction,fields,text,scope))[0];
  };
  const error='The paper proves a lower bound on working memory for maximum matching in streaming algorithms.';
  const trueResult='The paper proves a lower bound on working memory for estimating a vector norm in streaming algorithms.';
  const matching='Find a lower bound for maximum matching in streaming algorithms.';
  const norm='Find a lower bound for estimating a vector norm in streaming algorithms.';
  for(const correction of [false,true]){
    const misplaced=await evaluate(matching,correction,trueResult);
    assert.equal(misplaced.recommended,false);
    assert.equal(misplaced.verificationStatus,'degraded');
    assert.equal(misplaced.summaryEn,'');
    assert.deepEqual([misplaced.recommendationTier,misplaced.proposedRecommendationTier],['reserve','reserve']);
    const changed=await evaluate(norm,correction,error);
    assert.equal(changed.verificationStatus,correction?'degraded':'pending');
    if(correction){
      assert.equal(changed.recommended,false);
      assert.deepEqual([changed.recommendationTier,changed.proposedRecommendationTier],['reserve','reserve']);
    }
    const good=await evaluate(norm,correction,trueResult);
    assert.equal(good.recommended,true);
    assert.deepEqual([good.recommendationTier,good.proposedRecommendationTier],['must_read','must_read']);
    assert.equal(good.verificationStatus,correction?'revised':'verified');
  }
});

test('audit and correction can identify the original measurement in a mixed evidence unit',async()=>{
  const prior='Previous studies reported a sensor with compressed optical noise.';
  const finding='We measured optomechanical displacement sensitivity 1.5 dB below the standard quantum limit.';
  const text=[prior,finding,sentence].join(' ');
  const scope='Optomechanical experiments reporting displacement sensitivity below the standard quantum limit.';
  for(const correction of [false,true]){
    const checks=[];
    const evaluate=async(quote,amount='1.5')=>{
      const fields={
        summaryEn:finding.replace('1.5',amount),
        summaryZh:'作者在光机械实验中测得位移灵敏度低于标准量子极限 '+amount+' 分贝，这一数值对应本文的位移测量结果。',
        recommendationTier:"must_read",proposedRecommendationTier:"must_read"
      };
      const audit={...verdict,
        scopeChecks:requiredScopeClauses(scope).map((_,i)=>({criterion:i+1,verdict:'supported',evidenceId:'abstract-1',quote:finding})),
        claimChecks:verdict.claimChecks.map(c=>c.field==='summary'?{...c,claimExcerpt:fields.summaryEn,evidenceQuote:quote}:c)};
      const entry=correction?{canonicalId:id,corrected:fields,verification:audit}:{canonicalId:id,...audit};
      return (await verify([entry],correction,fields,text,scope,checks))[0];
    };
    const good=await evaluate(finding);
    assert.equal(good.recommended,true);
    assert.equal(good.verificationStatus,correction?'revised':'verified');
    assert.ok(!good.verificationRetryable);
    for (const rejected of [await evaluate(prior),await evaluate(finding,'3.5')]){
      assert.equal(rejected.verificationStatus,correction?'degraded':'pending');
      if (correction)assert.equal(rejected.recommended,false);
      else assert.equal(rejected.verificationRetryable,true);
    }
    assert.equal(checks.length,3);
    for(const prompt of checks){
      assert.match(prompt,/evidenceQuote/u);
      assert.match(prompt,/multiple results|several results/u);
      assert.match(prompt,/lead with the measured result or limit/i);
      assert.match(prompt,/claimExcerpt.{0,90}only the clause.{0,110}source/i);
      assert.match(prompt,/every numbered criterion.{0,110}exclusions/i);
      assert.match(prompt,/additionalEvidence.{0,150}data collection/i);
      assert.doesNotMatch(prompt,/return only the evidenceId/u);
      assert.match(prompt,/1000 output tokens per paper/u);
    }
  }
});

test('a matched retraction prevents publication even with a complete draft and sufficient abstract',async()=>{
  let attempts=0;
  const hold={source:'openalex',reason:'retraction'};
  const run=load('verifyRecommendationBatch',{
    publicationHolds:async()=>new Map([[id,hold]]),
    recommendationVerificationEvidence:async()=>({source:'abstract',units:[{id:'abstract-1',text:sentence}]}),
    fetch:async()=>{attempts++;return response({verifications:[{...verdict,canonicalId:id}]})},
  });
  const rejected={...structuredClone(review),recommendationTier:'must_read',proposedRecommendationTier:'must_read'};
  const [result]=await run({database:{},spaceId:'fixture',candidates:[{canonicalId:id,title:'Complete abstract'}],reviews:[rejected]});
  assert.deepEqual([result.recommendationTier,result.proposedRecommendationTier],['reserve','reserve']);
  assert.equal(attempts,0);
  assert.deepEqual(result.verificationReport.publicationHold,hold);
  assert.equal(result.recommended,false);
  assert.equal(result.verificationRetryable,false);
  assert.equal(result.summaryEn,'');
});

// Execute the production checkpoint's try/catch, including persistence and queue
// updates. A mocked transport result must not become a content rejection here.
async function verificationStep(result, attempt) {
  let checkpointTry;
  function visit(node) {
    if (ts.isTryStatement(node) && node.tryBlock.getText(ast).includes('const verified = await verifyRecommendationBatch(')) checkpointTry = node;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(checkpointTry);
  const saved = [], events = [];
  const timing = { discoverStartedAtMs: Date.now() - 50 };
  const work = { verificationFailureCount: 2, verificationStarts: { [id]: 10 }, verificationAttempts: { [id]: attempt },
    verificationIds: [id], verificationCompletedIds: [], verificationDeferredIds: [] };
  const deps = { ...evidence, ...draft, work, timing, database: {}, space: { id: 'space' }, job: { id: 'job' },
    usageDate: '2026-09-10', workspaceScope: 'fixture', spaceScope: 'fixture', apiKey: 'fixture-only',
    batchCandidates: [{ canonicalId: id }], batchDrafts: [review], batchIds: [id], verificationAttempts: new Map([[id, attempt]]),
    VERIFICATION_ATTEMPT_LIMIT: 3, VERIFICATION_CONTENT_PASS_LIMIT: 2, VERIFICATION_CIRCUIT_FAILURE_LIMIT: 3, MONITOR_MODEL: 'fixture',
    verifyRecommendationBatch: async () => { if (result instanceof Error) throw result; return [result]; },
    persistReviewBatch: async (_db, _space, _job, _candidates, reviews) => { saved.push(...reviews); return reviews; },
    persistRecommendationAuditBatch: async () => {}, recordReliabilityEvent: async (_db, event) => events.push(event),
    isNonRetryableDeepSeekError: () => false, monitorErrorCode: () => 'timeout', normalizedMonitorError: () => 'Timeout',
  };
  const functions = helpers.map(key => ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === key).getText(ast));
  const code = ts.transpileModule(`${functions.join('\n')}\nasync function run() { ${checkpointTry.getText(ast)} }`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  await new Function(...Object.keys(deps), `${code}; return run();`)(...Object.values(deps));
  return { saved, events, work, timing };
}

test('last transport slot preserves a successful audit and defers only its unperformed correction', async () => {
  const pending = (await verify([{ canonicalId: id, ...verdict, verdict: 'revise', overstatements: ['Qualify the summary.'] }]))[0];
  assert.equal(pending.verificationRetryable, true);
  const before = structuredClone(pending);
  const last = await verificationStep(pending, 3);
  assert.deepEqual(last.saved, [before]);
  assert.deepEqual(last.work.verificationDeferredIds, [id]);
  assert.deepEqual(last.work.verificationCompletedIds, []);
  assert.equal(last.events[0].kind, 'verification_deferred');
  assert.equal(last.events[0].metadata.correctionRequested, true);
  assert.equal(last.events[0].metadata.retryScheduled, false);
  const earlier = await verificationStep(pending, 2);
  assert.deepEqual(earlier.work.verificationDeferredIds, []);
  assert.equal(earlier.events[0].kind, 'verification_retry_scheduled');
  assert.deepEqual(pending, before);

  const corrected = (await verify([{ canonicalId: id, corrected: review, verification: verdict }], true))[0];
  const completed = await verificationStep(corrected, 1);
  assert.equal(completed.saved[0].verificationStatus, 'revised');
  assert.equal(completed.saved[0].verificationRetryable, false);
  assert.deepEqual(completed.work.verificationCompletedIds, [id]);
  assert.equal(completed.timing.firstPublishedVerificationStartedMs,10);
  assert.ok(completed.timing.firstPublishedVerificationPassedMs >= 10);
});

test('transport exhaustion saves no fabricated verdict and real insufficient decisions remain terminal', async () => {
  const failed = await verificationStep(new Error('Timeout'), 3);
  assert.deepEqual(failed.saved, []);
  assert.deepEqual(failed.work.verificationDeferredIds, [id]);
  assert.deepEqual(failed.work.verificationCompletedIds, []);
  const rejected = (await verify([{ canonicalId: id, ...verdict, verdict: 'insufficient', unsupportedFields: ['method'] }]))[0];
  const completed = await verificationStep(rejected, 3);
  assert.equal(completed.saved[0].recommended, false);
  assert.equal(completed.saved[0].verificationStatus, 'degraded');
  assert.deepEqual(completed.work.verificationCompletedIds, [id]);
  assert.deepEqual(completed.work.verificationDeferredIds, []);
});

test('actual audit and correction functions preserve literal DOI and still enforce evidence quality', async () => {
  for (const correction of [false, true]) {
    const records = [{ canonicalId: ` ${id} `, ...verdict, corrected: review, verification: verdict }];
    const result = await verify(records, correction);
    assert.equal(result[0].canonicalId, id);
    assert.equal(result[0].recommended, true);
    assert.equal(result[0].verificationStatus, correction ? 'revised' : 'verified');
    const insufficient = { ...verdict, verdict: 'insufficient', unsupportedFields: ['method'], reason: 'Method lacks evidence.' };
    const rejected = await verify([{ canonicalId: id, ...insufficient, corrected: review, verification: insufficient }], correction);
    assert.equal(rejected[0].recommended, false);
    assert.equal(rejected[0].verificationStatus, 'degraded');
  }
});

test('a correction needs an explicit verified verdict even with high scores and supported fields', async () => {
  for (const label of [undefined, null, '', 'revise', 'insufficient', 'not_verified', 1]) {
    const result = (await verify([{canonicalId:id, corrected:review, verification:{...verdict, verdict:label}}], true))[0];
    assert.equal(result.recommended, false, String(label));
    assert.equal(result.verificationStatus, 'degraded');
    assert.equal(result.verificationRetryable, false);
  }
});

test('a sparse bilingual correction preserves the complete draft and cannot drop a required core field', async () => {
  const changed = { summaryZh: review.summaryZh + '修订仅限定表述范围。', summaryEn: sentence + ' The scope is limited to this evidence.' };
  const result = (await verify([{ canonicalId: id, corrected: changed, verification: verdict }], true))[0];
  assert.equal(result.summaryZh, changed.summaryZh);
  assert.equal(result.summaryEn, changed.summaryEn);
  for (const key of ['methodZh', 'methodEn', 'problemZh', 'problemEn', 'contributionZh', 'contributionEn', 'readingFocusZh', 'readingFocusEn', 'researchQuestionsZh', 'researchQuestionsEn']) {
    assert.deepEqual(result[key], review[key], key);
  }
  assert.equal(result.verificationStatus, 'revised');
  assert.equal(result.verificationRetryable, false);
  for (const corrected of [{ methodZh: '', methodEn: '' }, { problemZh: '短', problemEn: 'Short' },
    { researchQuestionsZh: [], researchQuestionsEn: [] }]) {
    await assert.rejects(verify([{ canonicalId: id, corrected, verification: verdict }], true), /correction incomplete/);
  }
  const unsupported = { ...verdict, verdict: 'insufficient', unsupportedFields: ['summary'] };
  assert.equal((await verify([{ canonicalId: id, corrected: changed, verification: unsupported }], true))[0].recommended, false);
});

test('a token-truncated audit never publishes even if its JSON happens to parse', async () => {
  let calls = 0;
  const run = load('verifyRecommendationBatch', {
    recommendationVerificationEvidence: async () => ({ source: 'abstract', units: [{ id: 'abstract-1', text: sentence }] }),
    fetch: async (_url, options) => {
      calls++;
      const request = JSON.parse(options.body);
      assert.ok(request.max_tokens > 1700 && request.max_tokens <= 4200);
      return { ok: true, json: async () => ({ choices: [{ finish_reason: 'length',
        message: { content: JSON.stringify({ verifications: [{ canonicalId: id, ...verdict }] }) } }], usage: {} }) };
    },
  });
  await assert.rejects(run({ database: {}, spaceId: 'fixture', usageDate: '2026-09-10', workspaceScope: 'fixture',
    spaceScope: 'fixture', apiKey: 'fixture-only', candidates: [{ canonicalId: id, title: 'QA' }], reviews: [review] }), /JSON truncated/);
  assert.equal(calls, 1);
  assert.equal(review.verificationStatus, 'pending');
});

test('missing, encoded, stripped and duplicate audit identities retry without declaring quality rejection', async () => {
  for (const correction of [false, true]) {
    const entry = { canonicalId: id, ...verdict, corrected: review, verification: verdict };
    for (const records of [[], [{ ...entry, canonicalId: id.replace('<', '&lt;').replace('>', '&gt;') }],
      [{ ...entry, canonicalId: id.replace(/<[^>]*>/g, ' ') }], [entry, entry], [{ ...entry, canonicalId: 123 }]]) {
      await assert.rejects(verify(records, correction), /identity coverage incomplete/);
    }
    const result = await verify([entry, { ...entry, canonicalId: 'doi:unknown' }], correction);
    assert.equal(result.length, 1);
    assert.equal(result[0].canonicalId, id);
  }
});

test('actual route reconciliation preserves DOI, ignores ambiguous identity, and retains existing routes', async () => {
  const assignment = { canonicalId: id, trackId: 'track', mapRole: 'milestone', rationaleZh: '<b>可信关联</b>', rationaleEn: '<b>Evidence supports this route.</b>' };
  for (const records of [[assignment], [assignment, assignment], [{ ...assignment, canonicalId: id.replace('<', '&lt;') }], [{ ...assignment, trackId: 'unknown' }]]) {
    const run = load('reconcileRecommendedReviewTracks', {
      shanghaiDateKey: () => '2026-09-10', usageCount: async () => 0, developmentAnalysisUnbounded: () => true,
      fetch: async () => response({ assignments: records }),
    });
    const db = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [{ id: 'track', title_en: 'QA route' }] }) }) }) };
    const reviews = [{ ...review, verificationStatus: 'verified', verificationRetryable: false },
      { ...review, canonicalId: 'doi:existing', trackId: 'existing', verificationStatus: 'verified', verificationRetryable: false },
      { ...review, canonicalId: 'doi:pending' }];
    const before = structuredClone(reviews);
    const result = await run(db, { id: 'fixture' }, 'fixture', [{ canonicalId: id, abstractText: sentence }], reviews, 'fixture-only');
    assert.deepEqual(reviews, before);
    assert.deepEqual(result.slice(1), before.slice(1));
    assert.equal(result[0].canonicalId, id);
    assert.equal(result[0].trackId, records.length === 1 && records[0] === assignment ? 'track' : '');
    if (result[0].trackId) assert.equal(result[0].mapRationaleEn, 'Evidence supports this route.');
  }
});

test('an audit that omits populated limitations cannot publish a recommendation',async()=>{
 const incomplete={...verdict,supportedFields:verdict.supportedFields.filter(f=>f!=='limitations'),claimChecks:verdict.claimChecks.filter(c=>c.field!=='limitations')};
 const result=(await verify([{canonicalId:id,...incomplete}]))[0];
 assert.notEqual(result.verificationStatus,'verified');
 assert.equal(result.verificationRetryable,true);
});

test('both visible languages must pass the evidence gate independently of an optimistic reviewer', async()=>{
  for (const [field,text] of [['summaryZh',review.summaryZh+'准确率提高了97.5%。'],
                              ['contributionEn',sentence+' The error dropped by 97.5%.']]) {
    const [pending]=await verify([{canonicalId:id,...verdict}],false,{[field]:text});
    assert.equal(pending.verificationStatus,'pending');
    assert.equal(pending.verificationReport.correctionRequested,true);
    assert.match(pending.verificationReport.audit.gateFailures.join(' '),/measurement/);
    const [missed]=await verify([{canonicalId:id,corrected:{methodZh:review.methodZh,methodEn:review.methodEn},
      verification:verdict}],true,{[field]:text});
    assert.equal(missed.recommended,false);
    assert.equal(missed.verificationStatus,'degraded');
    const [fixed]=await verify([{canonicalId:id,corrected:{summaryZh:review.summaryZh,summaryEn:sentence,
      contributionZh:review.contributionZh,contributionEn:sentence},verification:verdict}],true,{[field]:text});
    assert.equal(fixed.verificationStatus,'revised');
    assert.equal(fixed.recommended,true);
    assert.equal(fixed[field],review[field]);
  }
});

test('a verified correction cannot introduce an unsupported numerical claim',async()=>{
  const [injected]=await verify([{canonicalId:id,corrected:{summaryZh:review.summaryZh+'提高了98%。',
    summaryEn:sentence+' We observed a gain of 98%.'},verification:verdict}],true);
  assert.equal(injected.recommended,false);
  assert.equal(injected.verificationStatus,'degraded');
});

test('a null finding stays out of positive recommendations even after a cosmetic revision', async () => {
  const finding = 'No significant evidence for Alpine oscillations was found in the joint analysis.';
  const source = sentence + ' ' + finding;
  const inflated = {summaryZh:review.summaryZh+'本次联合分析检出了显著的 Alpine 振荡。', summaryEn:'The analysis detected significant Alpine oscillations.'};
  const honest = {summaryZh:review.summaryZh+'本次联合分析没有发现 Alpine 振荡的显著证据。', summaryEn:finding};
  const audit = {...verdict,claimChecks:verdict.claimChecks.map(c => c.field !== 'summary' ? c :
    {...c,claimExcerpt:finding,evidenceQuote:'Alpine oscillations'})};
  const [pending] = await verify([{canonicalId:id,...audit}],false,inflated,source);
  assert.equal(load('isPublishedRecommendation',{})(pending),false);
  assert.equal(pending.verificationReport.correctionRequested,true);
  assert.equal(pending.verificationStatus,'pending');
  const correction = corrected => [{canonicalId:id,corrected,verification:audit}];
  const [cosmetic] = await verify(correction({methodZh:review.methodZh,methodEn:review.methodEn}),true,inflated,source);
  assert.equal(cosmetic.recommended,false);
  assert.equal(cosmetic.verificationStatus,'degraded');
  const [accurate] = await verify(correction(honest),true,inflated,source);
  assert.equal(accurate.recommended,true);
  assert.equal(accurate.verificationStatus,'revised');
  assert.equal(accurate.summaryEn,finding);
  const scopeChecks = [{criterion:1,verdict:'supported',evidenceId:'abstract-1',quote:'Alpine oscillations'}];
  const [outside] = await verify([{canonicalId:id,...audit,scopeChecks}],false,honest,source,
    'Only include papers that detect Alpine oscillations.');
  assert.equal(outside.recommended,false);
});
