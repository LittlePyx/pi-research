import assert from 'node:assert/strict';
import { glob, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from "typescript";
import { monitorRouteTaskForHorizon } from "../lib/monitor-route-planning.ts";
import { publicationText } from "../lib/publication-text.ts";
import { researchProblemDiscoveryQuery, researchProblemInputRevision } from '../lib/research-problem.ts';
import { currentSynthesisSignals, currentSynthesisEvidence, currentProblemAssessment } from '../lib/route-research-evidence.ts';
import { Miniflare } from 'miniflare';

// Exercise the monitor's real route selection against the same temporary D1
// records, without starting a scan or contacting any search services.
async function routePlanner() {
  const source=await readFile(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
  const code=['cleanText','parseResearchProblemHypotheses','parseVenues','asciiOnly','routeDiscoveryQueries'].map(name=>{
    const start=source.indexOf((name==='routeDiscoveryQueries'?'async ':'')+'function '+name+'(');
    const end=source.indexOf('\n}',start);
    assert.ok(start>0 && end>start);
    return source.slice(start,end+2);
  }).join('\n');
  const deps={publicationText,currentSynthesisEvidence,currentProblemAssessment,monitorRouteTaskForHorizon,
    researchProblemDiscoveryQuery,directionDiscoverySignal:()=>null};
  const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return new Function(...Object.keys(deps),js+';return routeDiscoveryQueries;')(...Object.values(deps));
}

test('real Worker bridges audited abstracts, checks selection, independently reviews synthesis and invalidates withdrawn evidence', {timeout:60000}, async () => {
  const root=fileURLToPath(new URL('../dist/server/',import.meta.url)); const modules=[];
  for await(const path of glob('**/*.js',{cwd:root})) modules.push({type:'ESModule',path:root+path});
  let modelCalls=0; let rejectReview=false;
  const contexts={draft:[],audit:[],ask:[]};
  let beforeAnswer, beforeActionReview, onePaperOnly=false;
  const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
    bindings:{DEEPSEEK_API_KEY:'sk-isolated-fixture-not-real'},modulesRoot:root,
    modules:[{type:'ESModule',path:root+'bridge-entry.js',contents:`import app from './index.js'; export default {async fetch(r,e,c){if(new URL(r.url).pathname==='/fixture')return Response.json(await e.DB.batch((await r.json()).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[])))));return app.fetch(r,e,c)}}`},...modules],
    outboundService:async request=>{
      assert.equal(new URL(request.url).hostname,'api.deepseek.com'); modelCalls++;
      const body=await request.json(); const prompt=body.messages[1].content;
      if (prompt === 'Which conditions matter?') {
        contexts.ask.push(body.messages[0].content);
        if (beforeAnswer) await beforeAnswer();
        assert.ok(body.messages[0].content.includes('"passages":[{'));
        assert.ok(body.messages[0].content.includes('isotropic log-concave measures'));
        assert.ok(!body.messages[0].content.includes('https://example.org/c') || !body.messages[0].content.includes('https://example.org/b'));
        return Response.json({choices:[{message:{content:'See the two cited passages.'}}]});
      }
      let output;
      if (body.messages[0].content.includes('research action executor')) {
        const claims=JSON.parse(prompt.split('Grounded claims (use exact id values): ')[1].split('\n')[0]);
        assert.equal(new Set(claims.map(c=>c.paper_id)).size,2);
        const sources={paperIds:claims.map(c=>c.paper_id),claimIds:claims.map(c=>c.id)};
        output={...sources,headlineZh:'条件比较',headlineEn:'Compare conditions',resultZh:'两项都需要额外条件。',resultEn:'Both require additional conditions.',
          decisionZh:'复核附加条件。',decisionEn:'Check the conditions.',limitationsZh:'只核对了摘要。',limitationsEn:'Abstracts only.',
          steps:[{...sources,titleZh:'核对条件',titleEn:'Check assumptions',detailZh:'逐条核对适用条件。',detailEn:'Check applicability.'}],
          comparisonRows:[{...sources,dimensionZh:'适用条件',dimensionEn:'Assumptions',findingZh:'需要附加条件。',findingEn:'Additional assumptions are required.'}]};
      } else if (body.messages[0].content.includes('independent evidence verifier')) {
        const claims=JSON.parse(prompt.split('Grounded evidence claims: ')[1].split('\n')[0]);
        const fields=['headline','result','decision','limitations','steps','comparisonRows'];
        output={verdict:'verified',coverageScore:94,supportedFields:fields,supportedEvidenceIds:claims.map(c=>c.id),
          claimChecks:fields.map((field,i)=>({field,claimExcerpt:'The result requires additional regularity assumptions.',
            evidenceId:claims[onePaperOnly?0:i%2].id,evidenceQuote:quote,verdict:'supported'}))};
        if(beforeActionReview)await beforeActionReview();
      } else if(body.messages[0].content.startsWith('Independently audit')) {
        const input=JSON.parse(prompt); contexts.audit.push(input.abstracts); output={verdict:rejectReview?'unsupported':'supported',checks:input.requiredIds.map(id=>({id,verdict:'supported',reason:'Isolated contract fixture.'}))};
      } else {
        contexts.draft.push(prompt); const claims=JSON.parse(prompt.split('Grounded claim records: ')[1]);
        output={questionZh:'隔离比较问题',questionEn:'Isolated comparison question',overviewZh:'在各自条件下比较。',overviewEn:'Compare under the respective conditions.',changeSummaryZh:'',changeSummaryEn:'',nextSearchQuery:'isolated boundary conditions',confidence:60,
          statements:[0,1].map(i=>({kind:i?'evidence_gap':'qualification',titleZh:`条件 ${i}`,titleEn:`Condition ${i}`,textZh:'这是隔离测试的条件说明。',textEn:'This is an isolated test condition.',confidence:60,sourceClaimIds:[claims[i].claimId]}))};
      }
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(output)}}],usage:{prompt_tokens:1,completion_tokens:1}});
    }});
  const owner='bridge-fixture-owner-00001';
  const request=async(path,body,status=200,who=owner)=>{
    const r=await mf.dispatchFetch('http://localhost'+path,{method:body?'POST':'GET',headers:{cookie:`pi_anonymous_workspace=${who}; pi_deepseek_api_key=sk-isolated-fixture-not-real`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const raw=await r.text();assert.equal(r.status,status,raw.slice(0,1000));return JSON.parse(raw);
  };
  const sql=s=>request('/fixture',s);
  const database={prepare:query=>({bind:(...values)=>({
    all:async()=> (await sql([{sql:query,values}]))[0],
    first:async()=> (await sql([{sql:query,values}]))[0].results[0]??null,
  })})};
  const plan=await routePlanner();
  const queries=async()=> (await plan(database,'bridge',{key:'days',sort:'published'},0,'focused')).map(p=>p.query);
  const signal=async()=> (await currentSynthesisSignals(database,'bridge')).get('route');
  const insert=(table,v)=>({sql:`INSERT INTO ${table} (${Object.keys(v).join(',')}) VALUES (${Object.keys(v).map(()=>'?').join(',')})`,values:Object.values(v)});
  const path='/api/research-synthesis?spaceId=bridge&trackId=route';
  const quote='The result holds for isotropic log-concave measures under the stated additional regularity assumptions.';
  try {
    await request(path,null,404);
    await sql([insert('research_spaces',{id:'bridge',owner_user_id:`anonymous:${owner}`,name:'Isolated evidence bridge',member_name:'Fixture'}),insert('research_tracks',{id:'route',space_id:'bridge',title_zh:'隔离路线',title_en:'Isolated route',search_queries:'["isolated example"]'}),
      ...['a','b','c'].flatMap(id=>[
        insert('monitored_papers',{id,space_id:'bridge',canonical_id:`doi:10.999/${id}`,title:id==='c'?'Paper b':`Paper ${id}`,authors:'Fixture Author',horizon:'years',url:`https://example.org/${id}`}),
        insert('paper_insights',{paper_id:id,space_id:'bridge',abstract_text:quote+' This source is an isolated testing fixture and is not a real academic finding.',ever_recommended:1,verification_status:'verified',verification_coverage_score:90,
          verification_json:JSON.stringify({claimChecks:[{field:'contribution',grounded:true,verdict:'supported',evidenceQuote:quote}]})}),
        insert('research_map_evidence_proposals',{id:'proposal-'+id,space_id:'bridge',track_id:'route',paper_id:id,status:id==='a'?'confirmed':'pending',rationale_zh:'Fixture',rationale_en:'Fixture',confidence:90})])]);
    const initial=await request(path);
    assert.equal(initial.synthesis.availablePaperCount,1); assert.equal(initial.synthesis.canGenerate,false);
    assert.equal(initial.synthesis.preparation.find(p=>p.id==='b').hasGroundedEvidence,true);
    assert.equal(initial.synthesis.preparation.find(p=>p.id==='c').hasGroundedEvidence,true,'version deduplication must not hide an individual record’s audited evidence');
    assert.equal(initial.synthesis.preparation.find(p=>p.id==='b').state,'needs_confirmation');
    await request(path,null,404,'different-fixture-owner-002');
    assert.equal(modelCalls,0);
    await sql([{sql:"UPDATE research_map_evidence_proposals SET status='confirmed' WHERE space_id='bridge'"}]);
    assert.equal((await request(path)).synthesis.availablePaperCount,2,'duplicate version cannot count as a third independent paper');
    const generated=await request('/api/research-synthesis',{spaceId:'bridge',trackId:'route'});
    assert.equal(generated.synthesis.status,'ready'); assert.equal(modelCalls,2);
    assert.equal(generated.synthesis.statements.length,2);
    assert.ok(generated.synthesis.statements.every(s=>s.sources.every(x=>x.evidenceLevel==='abstract'&&x.evidenceQuote===quote)));
    const followup={spaceId:'bridge', trackId:'route', evidenceView:'progress', question:'Which conditions matter?'};
    assert.equal((await request('/api/ask',followup)).answer,'See the two cited passages.');
    await request('/api/ask',followup,404,'different-fixture-owner-002');
    assert.equal((await signal()).next_search_query,'isolated boundary conditions');
    assert.match(contexts.draft[0],/not a real academic finding/);
    assert.match(contexts.audit[0].a,/not a real academic finding/);
    assert.match(contexts.ask[0],/not a real academic finding/);
    assert.deepEqual(await queries(),[],'focused mode does not search an exploratory route');
    await sql([{sql:"UPDATE research_tracks SET user_role='core' WHERE id='route' AND space_id='bridge'"}]);
    assert.deepEqual(await queries(),['isolated example','isolated boundary conditions']);
    const actionBody={actionId:'step',trackId:'route',spaceId:'bridge'};
    await sql([
      insert('research_problems',{id:'p',track_id:'route',space_id:'bridge',status:'active',question:'Isolated question'}),
      insert('research_problem_assessments',{id:'saved-assessment',problem_id:'p',track_id:'route',space_id:'bridge',input_revision:'previous',summary_en:'Previous assessment',next_search_query:'isolated problem restriction'}),
      insert('research_problem_actions',{id:'step',assessment_id:'saved-assessment',problem_id:'p',track_id:'route',space_id:'bridge',kind:'compare',status:'accepted',title_en:'Compare study conditions',title_zh:'比较条件'}),
    ]);
    assert.match((await request('/api/research-actions',actionBody,409)).error,/assessment changed/);
    const problemRow=(await sql([{sql:"SELECT updated_at FROM research_problems WHERE id='p'"}]))[0].results[0];
    const assessmentRevision=await researchProblemInputRevision({
      problemUpdatedAt:problemRow.updated_at,synthesisRevision:(await signal()).input_revision,hypotheses:[],
    });
    await sql([{sql:"UPDATE research_problem_assessments SET input_revision=? WHERE id='saved-assessment'",values:[assessmentRevision]}]);
    assert.deepEqual(await queries(),['isolated example','isolated problem restriction']);
    const beforeRun=modelCalls;
    const run=await request('/api/research-actions',actionBody);
    assert.equal(run.verificationStatus,'verified');
    assert.equal(modelCalls,beforeRun+2);
    const readBack=await request('/api/research-problem?spaceId=bridge&trackId=route');
    assert.equal(readBack.problemState.actions[0].run.id,run.runId);
    assert.equal(readBack.problemState.actions[0].run.sourcePaperIds.length,2);
    await sql([{sql:"UPDATE monitored_papers SET last_seen_at='2030-02-03 12:13:14' WHERE space_id='bridge'"}]);
    const again=await request('/api/research-actions',actionBody);
    assert.equal(again.cached,true);
    assert.equal(again.runId,run.runId);
    assert.equal(modelCalls,beforeRun+2,'observation time alone never launches a new action');
    onePaperOnly=true;
    const unverified=await request('/api/research-actions',{...actionBody,force:true});
    assert.equal(unverified.verificationStatus,'degraded','a single verified paper cannot support a comparison');
    onePaperOnly=false;
    const beforeChange=modelCalls;
    const restoreAbstract={sql:"UPDATE paper_insights SET abstract_text=? WHERE space_id='bridge' AND paper_id='a'",values:[quote+' This source is an isolated testing fixture and is not a real academic finding.']};
    await sql([{sql:"UPDATE paper_insights SET abstract_text = abstract_text || ' The estimate is not valid on the boundary.' WHERE space_id='bridge' AND paper_id='a'"}]);
    const modified=(await request(path)).synthesis;
    assert.equal(modified.stale,true);
    assert.equal(modified.availablePaperCount,2);
    assert.equal(modified.canGenerate,true);
    assert.equal(modified.nextSearchQuery,'');
    assert.equal(await signal(),null);
    assert.deepEqual(await queries(),['isolated example'],'keep the user route while rejecting stale assessment and synthesis searches');
    const gap=await request('/api/research-map',{spaceId:'bridge',trackId:'route',action:'expand-gap',oneOff:true},422);
    assert.match(gap.error,/before scanning this evidence gap/);
    assert.match((await request('/api/research-actions',actionBody,409)).error,/evidence changed/);
    await request('/api/ask',followup,404);
    assert.equal(modelCalls,beforeChange,'the old excerpt cannot authorize a follow-up after a new qualification');
    assert.deepEqual(modified.statements,[]);
    assert.equal(modified.overviewZh,'');
    assert.equal(modified.overviewEn,'');
    assert.equal((await request('/api/research-problem?spaceId=bridge&trackId=route')).problemState.evidence.canDraft,false);
    await sql([restoreAbstract]);
    const restored=(await request(path)).synthesis;
    assert.equal(restored.stale,false);
    assert.equal(restored.statements.length,2);
    assert.equal(restored.overviewZh,generated.synthesis.overviewZh);
    assert.equal(modelCalls,beforeChange);
    const original=generated.synthesis.statements[0];
    const originalIds=original.sources.map(s=>s.claimId);
    const changeStatement=(claimIds,paperIds)=>sql([{sql:'UPDATE research_synthesis_statements SET source_claim_ids=?, source_paper_ids=? WHERE id=?',
      values:[JSON.stringify(claimIds),JSON.stringify(paperIds),original.id]}]);
    for (const [ids,papers] of [
      [[...originalIds,'not-found'],original.sourcePaperIds],[originalIds,['unrelated-paper']],
      [[...originalIds,null],original.sourcePaperIds],[[],[]],
    ]) {
      await changeStatement(ids,papers);
      const incomplete=(await request(path)).synthesis;
      assert.equal(incomplete.stale,true);
      assert.deepEqual(incomplete.statements,[]);
      assert.equal(incomplete.overviewEn,'');
      assert.equal(await signal(),null);
      await request('/api/ask',followup,404);
      assert.equal((await request('/api/research-problem?spaceId=bridge&trackId=route')).problemState.evidence.canDraft,false);
    }
    await changeStatement(originalIds,original.sourcePaperIds);
    assert.equal(modelCalls,beforeChange);
    assert.equal((await signal()).next_search_query,'isolated boundary conditions');
    assert.equal((await request('/api/research-problem?spaceId=bridge&trackId=route')).problemState.evidence.canDraft,true);
    rejectReview=true;
    await request('/api/research-synthesis',{spaceId:'bridge',trackId:'route',force:true},502);
    assert.equal((await request(path)).synthesis.statements.length,2,'failed independent review preserves saved findings');
    assert.equal((await request('/api/ask',followup)).answer,'See the two cited passages.');
    await sql([{sql:"UPDATE paper_insights SET abstract_text='Changed without original quote' WHERE paper_id IN ('b','c') AND space_id='bridge'"}]);
    const stale=await request(path); assert.equal(stale.synthesis.stale,true); assert.equal(stale.synthesis.canGenerate,false); assert.equal(stale.synthesis.statements.length,0);
    await request('/api/ask',followup,404);
    const problem=await request('/api/research-problem?spaceId=bridge&trackId=route');
    assert.equal(problem.problemState.evidence.canDraft,false,'withdrawn synthesis must not seed a new research problem');
    await sql([restoreAbstract,{...restoreAbstract,sql:restoreAbstract.sql.replace("paper_id='a'", "paper_id IN ('b','c')")}]);
    assert.equal((await request(path)).synthesis.stale,false);
    rejectReview=false;
    await sql([{sql:"UPDATE paper_insights SET abstract_text=abstract_text || ' The estimate is not valid on the boundary.' WHERE paper_id='a'"}]);
    const refreshed=await request('/api/research-synthesis',{spaceId:'bridge',trackId:'route'});
    assert.equal(refreshed.synthesis.stale,false);
    assert.match(contexts.draft.at(-1),/Previous saved synthesis, if any: null/);
    assert.match(contexts.draft.at(-1),/not valid on the boundary/);
    assert.match(contexts.audit.at(-1).a,/not valid on the boundary/);
    await request('/api/ask',followup);
    assert.match(contexts.ask.at(-1),/not valid on the boundary/);
    assert.deepEqual(await queries(),['isolated example','isolated boundary conditions'],'a new synthesis cannot endorse the previous assessment');
    const updatedRevision=await researchProblemInputRevision({
      problemUpdatedAt:problemRow.updated_at,synthesisRevision:(await signal()).input_revision,hypotheses:[],
    });
    await sql([{sql:"UPDATE research_problem_assessments SET input_revision=? WHERE id='saved-assessment'",values:[updatedRevision]}]);
    beforeActionReview=async()=>sql([{sql:"UPDATE paper_insights SET abstract_text=abstract_text || ' Another condition.' WHERE paper_id='a'"}]);
    const changedAction=await request('/api/research-actions',{...actionBody,force:true},409);
    assert.match(changedAction.error,/evidence changed during/);
    beforeActionReview=null;
    await sql([{sql:"UPDATE paper_insights SET abstract_text=replace(abstract_text,' Another condition.','') WHERE paper_id='a'"}]);
    const attempts=modelCalls;
    beforeAnswer=async()=>sql([{sql:"UPDATE paper_insights SET abstract_text='This paper was withdrawn. ' || abstract_text WHERE paper_id='a'"}]);
    const expired=await request('/api/ask',followup,409);
    beforeAnswer=null;
    assert.equal(expired.code,'context_unavailable');
    assert.equal(expired.answer,undefined);
    assert.equal(modelCalls,attempts+1,'one in-flight request with no resubmission');
    assert.equal((await request(path)).synthesis.availablePaperCount,1);
    const rows=await sql([{sql:'SELECT COUNT(*) AS n FROM paper_evidence_claims'},{sql:'SELECT COUNT(*) AS n FROM paper_reading_progress'},{sql:'SELECT COUNT(*) AS n FROM paper_feedback'}]);
    assert.deepEqual(rows.map(r=>r.results[0].n),[0,0,0],'read projection never writes confirmation, legacy claims or reading');
    // A different document in the same space, a held paper and ungrounded
    // metadata must not resurrect withdrawn or dismissed evidence.
    await sql([
      insert('paper_evidence_documents',{id:'doc',paper_id:'a',space_id:'bridge',status:'ready',text_hash:'fixture',evidence_level:'fulltext'}),
      insert('paper_evidence_claims',{id:'legacy',document_id:'doc',paper_id:'a',space_id:'bridge',kind:'method',evidence_quote:quote,grounded:1}),
    ]);
    assert.equal((await request(path)).synthesis.availablePaperCount,1,'withdrawal overrides legacy text');
    await sql([restoreAbstract,{sql:"UPDATE paper_insights SET verification_json=json_set(verification_json,'$.publicationHold',json_object('reason','retraction')) WHERE paper_id='a'"}]);
    assert.equal((await request(path)).synthesis.availablePaperCount,1,'hold overrides both evidence paths');
    await sql([{sql:"UPDATE paper_insights SET verification_status='pending',verification_json='{}' WHERE paper_id='a'"}]);
    assert.equal((await request(path)).synthesis.availablePaperCount,2,'independently grounded full text is usable');
    for (const change of ["paper_id='b'","text_hash=''","evidence_level='metadata'","status='error'"]) {
      await sql([{sql:'UPDATE paper_evidence_documents SET '+change+" WHERE id='doc'"}]);
      assert.equal((await request(path)).synthesis.availablePaperCount,1,change);
      await sql([{sql:"UPDATE paper_evidence_documents SET paper_id='a',text_hash='fixture',evidence_level='fulltext',status='ready' WHERE id='doc'"}]);
    }
    await sql([insert('paper_feedback',{id:'dismissed',paper_id:'a',space_id:'bridge',feedback:'not_relevant',saved:1})]);
    assert.equal((await request(path)).synthesis.availablePaperCount,1,'a negative decision overrides old confirmation');
    assert.equal(modelCalls,attempts+1);
  } finally { await mf.dispose(); }
});
