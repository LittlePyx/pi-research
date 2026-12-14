import {publicationText} from '../lib/publication-text.ts';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { selectBalancedByGroup, selectAgedProvenanceFairCandidates } from '../lib/discovery/candidate-selection.mjs';
import { isMonitorRouteProvenance, monitorRouteOriginKind } from '../lib/monitor-route-planning.ts';
import { firstArrivalPriority, orderReportedMeasurements } from '../lib/discovery/query-evidence.ts';

const source = await readFile(new URL('../app/api/monitor/route.ts', import.meta.url), 'utf8');
const ast = ts.createSourceFile('route.ts', source, ts.ScriptTarget.Latest, true);
const functions = ['cleanText', 'normalizedResearchText', 'candidateScreeningPriority', 'candidateDirectionKey',
  'selectHorizonScreeningCandidates', 'researchLeadLane', 'selectResearchLeadScreeningCandidates', 'selectCurrentAndBacklogReviewBatch'];
const constants = ['GENERIC_TERMS', 'HORIZON_REVIEW_LIMITS', 'VERIFICATION_BATCH_SIZE'];
const declarations = [...functions.map(name => ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name)),
  ...constants.map(name => ast.statements.find(n => ts.isVariableStatement(n) && n.declarationList.declarations.some(d => d.name.getText(ast) === name)))];
assert.ok(declarations.every(Boolean));
const deps = { publicationText, selectBalancedByGroup, selectAgedProvenanceFairCandidates, isMonitorRouteProvenance, monitorRouteOriginKind, firstArrivalPriority, orderReportedMeasurements };
const compiled = ts.transpileModule(declarations.map(n => n.getText(ast)).join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const select = new Function(...Object.keys(deps), compiled + '; return selectCurrentAndBacklogReviewBatch;')(...Object.values(deps));
function candidate(id, horizon, pending = false, route = false) {
  return { canonicalId: id, title: id, abstractText: pending ? 'Evidence retained. '.repeat(10) : 'High scoring discovery abstract. '.repeat(60),
    venue: 'Fixture', horizon, relevanceScore: pending ? 5 : 100, qualityScore: pending ? 20 : 95, citationCount: 100,
    verificationPending: pending, discoveryChannel: 'topic',
    provenance: [{ sourceKey: route ? 'research-route:learning' : 'crossref', queryKey: id, queryText: '', channel: 'topic' }],
    qualityQueueLane: route ? 'learning' : '', qualityQueueFirstSeenAt: route ? '2020-01-01' : null };
}
test('actual horizon selector resumes pending audits within existing limits and retains route reservations', () => {
  const all = ['days', 'months', 'years'].flatMap(horizon => [
    ...Array.from({ length: 3 }, (_, i) => candidate(horizon + '-pending-' + i, horizon, true)),
    ...Array.from({ length: 2 }, (_, i) => candidate(horizon + '-route-' + i, horizon, false, true)),
    ...Array.from({ length: 60 }, (_, i) => candidate(horizon + '-fresh-' + i, horizon)),
  ]);
  for (const current of [[], all.filter(x => !x.verificationPending).map(x => x.canonicalId)]) {
    const result = select(all, current);
    assert.equal(result.length, 56);
    assert.equal(new Set(result.map(x => x.canonicalId)).size, 56);
    for (const [horizon, size] of [['days', 12], ['months', 16], ['years', 28]]) {
      const subset = result.filter(x => x.horizon === horizon);
      assert.equal(subset.length, size);
      assert.equal(subset.filter(x => x.verificationPending).length, 3);
      assert.equal(subset.filter(x => x.qualityQueueLane === 'learning').length, 2);
      assert.ok(subset.some(x => !x.verificationPending && !x.qualityQueueLane));
    }
  }
  const sameRoute = candidate('pending-route', 'days', true, true);
  assert.deepEqual(select([sameRoute], []), [sameRoute], 'a pending route paper consumes one position');
  const extra = candidate('additional-missing-abstract', 'days', true);
  extra.abstractText = '';
  assert.equal(select([...all, extra], []).length, 56, 'a full batch cannot add an evidence-gap slot beyond its limit');
});

test('a short direct result in an oversubscribed window competes inside the current share only',()=>{
 const topic='phonon transport thermal conductivity crystalline film';
 const plan={queries:{days:[],months:[],years:[topic]}};
 const specific={...candidate('measurement','years'),qualityScore:63,relevanceScore:6,citationCount:0,
   abstractText:'We measured thermal conductivity and phonon transport in a crystalline film. We tested the dependence on film thickness across a range of temperatures.'};
 const others=Array.from({length:40},(_,i)=>candidate('other-'+i,'years'));
 const late=Array.from({length:15},(_,i)=>candidate('late-'+i,'years'));
 const routed=candidate('route','years',false,true);
 const pending=candidate('pending','years',true);
 const all=[...others,...late,routed,pending,specific],current=[...others,specific].map(v=>v.canonicalId);
 const before=select(all,current);
 assert(!before.includes(specific));
 const chosen=select(all,current,'Measured thermal conductivity of crystalline films',plan);
 assert.equal(chosen.length,28);
 assert.equal(new Set(chosen).size,28);
 assert(chosen.includes(specific)&&chosen.includes(routed)&&chosen.includes(pending));
 assert.deepEqual(chosen.filter(x=>late.includes(x)),before.filter(x=>late.includes(x)));
 assert.deepEqual(select(all,current,'Other work',{...plan,problemQueries:{years:'galaxy orbit velocity curve'}}),before);
 assert.deepEqual(select([specific,...others.slice(0,4)],current,'Measured thermal conductivity',plan),
   select([specific,...others.slice(0,4)],current),'underfilled windows keep existing order');
});
