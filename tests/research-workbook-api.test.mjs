import assert from "node:assert/strict";
import {associateWorkbookResult} from '../lib/workbook-result-links.ts';
import { glob, mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Miniflare } from "miniflare";
import { workbookSample, workbookSources, anchoredSample } from "./fixtures/research-workbook.mjs";
import { workbookReviewFields, WORKBOOK_REVIEW_BATCH_SIZE } from "../lib/research-workbook.ts";
import { quantumPapers } from "../lib/quantum-experiment-preview.mjs";

test("built workbook API checkpoints review, isolates owners and versions artifacts without research-state writes", { timeout: 60000 }, async t => {
  const serverDir = fileURLToPath(new URL("../dist/server/", import.meta.url));
  const modules = [];
  for await (const path of glob("**/*.js", { cwd: serverDir })) modules.push({ type: "ESModule", path: `${serverDir}${path}` });
  let abstractCalls = 0; const modelQuestions=[];
  let calls = 0; let beforeReply = async () => {}; let invalidReview = false; let failureMode=''; const reviewFlags=[];
  let graphMode='supported',graphCorrections=0;
  const synthesisReplies = [], synthesisCalls = [];
  const persist=await mkdtemp(join(tmpdir(),'pi-workbook-graph-'));
  const options = { host: "127.0.0.1", cf: false, d1Databases: ["DB"], d1Persist:persist, compatibilityDate: "2026-05-15", compatibilityFlags: ["nodejs_compat"],
    bindings: { DEEPSEEK_API_KEY: "sk-isolated-fixture-not-a-real-key" }, modulesRoot: serverDir,
    modules: [{ type: "ESModule", path: `${serverDir}workbook-test-entry.js`, contents: `import app from './index.js'; export default { async fetch(request, env, ctx) {
      if (new URL(request.url).pathname === '/fixture') return Response.json(await env.DB.batch((await request.json()).map(({sql,values=[]}) => env.DB.prepare(sql).bind(...values))));
      return app.fetch(request,env,ctx); } };` }, ...modules],
    outboundService: async request => {
      const target = new URL(request.url);
      if (target.hostname === "api.crossref.org" && target.pathname.includes("version-fixture")) return Response.json({message:{DOI:"10.9999/version-fixture"}});
      if (target.hostname === "api.crossref.org" && target.searchParams.get("query.title") === "Isolated related version") return Response.json({message:{items:[{DOI:"10.9999/alternate-version",title:["Isolated related version"],author:[{given:"First",family:"Author"},{given:"Second",family:"Author"}],abstract:"Separate DOI version abstract, isolated test only. ".repeat(12)}]}});
      if (new URL(request.url).hostname === "api.crossref.org" && request.url.includes("abstract-fixture")) {
        abstractCalls++;
        return Response.json({ message: { DOI: "10.9999/abstract-fixture", abstract: "Isolated abstract recovery evidence, for integration testing only. ".repeat(8) } });
      }
      if (new URL(request.url).hostname !== "api.deepseek.com") return new Response("No external access in fixture", { status: 503 });
      const modelRequest = await request.json();
      if (/evidence-disciplined synthesis editor|audit a cross-paper synthesis/.test(modelRequest.messages[0].content)) {
        synthesisCalls.push(modelRequest);
        const reply = synthesisReplies.shift();
        assert.ok(reply, "unexpected synthesis call");
        if (reply.status) return Response.json({error:{message:"fixture error"}},{status:reply.status});
        return Response.json({choices:[{finish_reason:reply.finish || "stop",message:{content:reply.text ?? JSON.stringify(reply.value)}}]});
      }
      calls++; const input = JSON.parse(modelRequest.messages[1].content); await beforeReply();
      modelQuestions.push(input.question);assert.doesNotMatch(input.question,/Researcher's comparison question:/,'explicit focus must not be concatenated with unrelated route background');
      reviewFlags.push(Boolean(input.requiredCheckIds));
      if(failureMode==='rate')return Response.json({error:{message:'sensitive provider fixture text'}},{status:429});
      if(failureMode==='truncated')return Response.json({choices:[{finish_reason:'length',message:{content:'partial fixture output'}}]});
      if(failureMode==='bad-json'||failureMode==='json-once'){
        if(failureMode==='json-once')failureMode='json-recovered';
        return Response.json({choices:[{finish_reason:'stop',message:{content:'private invalid output'}}]});
      }
      if(failureMode==='unauthorized-patch')return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({patches:[{id:'f1',value:{...anchoredSample().comparison,questionZh:'Unapproved question rewrite'}}]})}}]});
      if(failureMode==='invalid-evidence'){const invalid=anchoredSample();invalid.dimensions[0].cells[0].quoteIds=['p1.fabricated'];return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(invalid)}}]});}
      if(failureMode==='recover-evidence')assert.match(input.recovery,/unlocated_workbook_evidence/);
      if(failureMode==='recover-json'&&!input.requiredCheckIds)assert.match(input.recovery,/JSON-escape/);
      if(input.requiredCheckIds)assert.doesNotMatch(input.recovery||'',/Return only the patches array|previous response could not be used/i,'draft recovery instructions cannot leak into independent review');
      if(input.correction){graphCorrections++;assert.ok(input.correction.issues.some(i=>i.id==='comparison'));}
      const output = input.requiredCheckIds ? { verdict: "supported", checks: input.requiredCheckIds.map(id => ({ id,
        verdict: (invalidReview || input.issuePolicy && graphMode!=='supported' && (!graphCorrections || graphMode==='evidence_gap')) && id === "comparison" ? "unsupported" : "supported", paperIds: workbookSources.map(s => s.id), reason: "Isolated deterministic review; not a live academic judgment.",
        ...(input.issuePolicy && id==='comparison'?{issueType:graphMode==='evidence_gap'?'evidence_gap':'repairable'}:{}) })) } : input.correction ? {patches:[{id:'f1',value:{...anchoredSample().comparison,textEn:'The excerpts lack definitions and assumptions needed for direct comparison.'}}]} : anchoredSample();
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(output) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    },
  };
  let mf = new Miniflare(options);
  let cookie = "pi_anonymous_workspace=workbook-fixture-owner-00001";
  const request = async (path, body, expected = 200) => {
    const response = await mf.dispatchFetch(`http://localhost${path}`, { method: body ? "POST" : "GET", headers: { cookie: cookie+"; pi_deepseek_api_key=sk-isolated-fixture-not-a-real-key", "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const raw = await response.text(); assert.equal(response.status, expected, raw.slice(0, 2000)); return JSON.parse(raw);
  };
  const sql = statements => request("/fixture", statements);
  const insert = (table, values) => ({ sql: `INSERT INTO ${table} (${Object.keys(values).join(",")}) VALUES (${Object.keys(values).map(() => "?").join(",")})`, values: Object.values(values) });
  const base = { spaceId: "math", trackId: "kls" };
  const path = "/api/research-workbook?spaceId=math&trackId=kls";
  const post = (body, status) => request("/api/research-workbook", { ...base, ...body }, status);
  const reviewCalls=Math.ceil(workbookReviewFields(workbookSample()).length/WORKBOOK_REVIEW_BATCH_SIZE);
  const finishReview=async state=>{for(let i=0;i<10&&state.status==='verifying';i++)state=(await post({action:'advance',workbookId:state.id})).workbook;return state;};
  try {
    await request(path, null, 404);
    await sql([
      insert("research_spaces", { id: "math", owner_user_id: "anonymous:workbook-fixture-owner-00001", name: "KLS fixture", member_name: "Test" }),
      insert("research_tracks", { id: "kls", space_id: "math", title_zh: "KLS 条件比较", title_en: "KLS conditions comparison" }),
      ...workbookSources.flatMap(s => [
        insert("monitored_papers", { id: s.id, space_id: "math", canonical_id: s.canonicalId, title: s.title, authors: s.authors, url: s.url, horizon: "years" }),
        insert("paper_insights", { paper_id: s.id, space_id: "math", quality_score: 90, ever_recommended: 1, verification_status: "verified", abstract_text: s.abstractText }),
      ]),
      insert("monitored_papers", { id: "unreviewed", space_id: "math", canonical_id: "unreviewed", title: "KLS unreviewed", horizon: "years" }),
      insert("paper_insights", { paper_id: "unreviewed", space_id: "math", ever_recommended: 0, abstract_text: workbookSources[0].abstractText }),
    ]);
    await t.test("missing abstract recovery preserves owner scope, requeues only missing-evidence reviews and persists its source", async () => {
      await sql([
        insert("monitored_papers", { id: "abstract-fixture", space_id: "math", canonical_id: "doi:10.9999/abstract-fixture", doi: "10.9999/abstract-fixture", title: "Isolated abstract recovery", authors: "Fixture author", horizon: "years" }),
        insert("paper_insights", { paper_id: "abstract-fixture", space_id: "math", analysis_source: "deepseek_rejected", analysis_model: "old-review", screening_reason: "Abstract evidence unavailable after bounded enrichment" }),
      ]);
      await request("/api/paper-reading", { spaceId: "other-owner", paperId: "abstract-fixture" }, 404);
      assert.equal(abstractCalls, 0);
      const result = await request("/api/paper-reading", { spaceId: "math", paperId: "abstract-fixture" });
      assert.equal(result.recovery.status, "found");
      assert.match(result.recovery.source_url, /crossref/);
      assert.ok(result.paper.abstractText.length >= 120);
      await request("/api/paper-reading", { spaceId: "math", paperId: "abstract-fixture" });
      assert.equal(abstractCalls, 1, "saved abstract prevents duplicate enrichment");
      const rows = await sql([{ sql: "SELECT analysis_source,analysis_model,ever_recommended,llm_recommended FROM paper_insights WHERE paper_id='abstract-fixture'" }]);
      assert.deepEqual(rows[0].results[0], { analysis_source: "deepseek_screened", analysis_model: "", ever_recommended: 0, llm_recommended: 0 });
      assert.equal(calls, 0, "recovery cannot manufacture a model review");
      await sql([{ sql: "UPDATE paper_insights SET abstract_text='',analysis_source='deepseek_rejected',analysis_model='real-review',screening_reason='Quality review did not select this paper' WHERE paper_id='abstract-fixture'" }, { sql: "UPDATE paper_abstract_recovery SET status='not_found',retry_at=? WHERE paper_id='abstract-fixture'", values:[Date.now()+3600000] }]);
      const waiting = await request("/api/paper-reading", { spaceId: "math", paperId: "abstract-fixture" });
      assert.equal(waiting.recovery.status, "not_found");
      assert.equal(abstractCalls, 1, "paper cooldown cannot be bypassed by reopening");
      await sql([{ sql: "UPDATE paper_abstract_recovery SET retry_at=0 WHERE paper_id='abstract-fixture'" }]);
      await request("/api/paper-reading", { spaceId: "math", paperId: "abstract-fixture" });
      const preserved = await sql([{ sql: "SELECT analysis_source,analysis_model FROM paper_insights WHERE paper_id='abstract-fixture'" }]);
      assert.deepEqual(preserved[0].results[0], { analysis_source:"deepseek_rejected", analysis_model:"real-review" });
    });
    await t.test("a curated source excerpt bypasses stale abstract recovery without disguising complete abstracts", async () => {
      const editorial=quantumPapers[0];
      const paperId="curated-paper";
      const excerpt=editorial.excerpt+" […]";
      const query="/api/paper-reading?spaceId=math&paperId="+paperId;
      await sql([
        insert("monitored_papers",{id:paperId,space_id:"math",canonical_id:"doi:"+editorial.doi,doi:editorial.doi,title:editorial.title,horizon:"years"}),
        insert("paper_insights",{paper_id:paperId,space_id:"math",abstract_text:excerpt,analysis_source:"manual_editorial"}),
        insert("paper_abstract_recovery",{paper_id:paperId,space_id:"math",status:"source_error",retry_at:Date.now()+3600000}),
      ]);
      await request("/api/paper-reading?spaceId=other-owner&paperId="+paperId,null,404);
      const reading=await request(query);
      assert.equal(reading.recovery,null);
      const {text,...reference}=editorial.readingExcerpt;
      assert.deepEqual(reading.paper.readingSummary,{kind:"source-excerpt",zh:text,en:text,...reference});
      assert.equal(reading.paper.abstractText,excerpt);
      assert.match(reading.paper.readingSummary.zh,/0\.156\(2\) to 0\.616\(7\)/);
      assert.deepEqual(await request("/api/paper-reading",{spaceId:"math",paperId}),reading);
      const full="A more complete archived abstract used to verify the normal reading path. ".repeat(4);
      await sql([{sql:"UPDATE paper_insights SET abstract_text=? WHERE paper_id=?",values:[full,paperId]}]);
      const updated=await request(query);
      assert.equal(updated.paper.abstractText,full);
      assert.equal(updated.paper.readingSummary,undefined);
    });
    await t.test("non-curated library papers get a sourced excerpt from their own saved evidence", async () => {
      const paperId="ordinary-paper";
      const abstract="We use repeated field measurements to characterize the coating. The measurements show that solar reflectance increased from 62% to 78%.";
      const fulltext="We observe a consistent increase in solar reflectance across all three test sites.";
      const query="/api/paper-reading?spaceId=math&paperId="+paperId;
      await sql([
        insert("monitored_papers",{id:paperId,space_id:"math",canonical_id:"doi:10.9999/coating-fixture",title:"Coating reflectance fixture",url:"https://doi.org/10.9999/coating-fixture",source:"crossref",horizon:"years"}),
        insert("paper_insights",{paper_id:paperId,space_id:"math",abstract_text:abstract}),
        insert("paper_evidence_documents",{id:"coating-document",space_id:"math",paper_id:paperId,status:"ready",evidence_level:"fulltext",text_hash:"fixture-text"}),
        insert("paper_evidence_claims",{id:"coating-claim",document_id:"coating-document",space_id:"math",paper_id:paperId,kind:"result",
          evidence_quote:fulltext,claim_zh:"三个测点的太阳反射率均有提高。",section_label:"Results",locator:"Fig. 3",source_url:"https://example.test/coating#fig3",grounded:0}),
      ]);
      const fromAbstract=await request(query);
      assert.equal(fromAbstract.paper.readingSummary.zh,"The measurements show that solar reflectance increased from 62% to 78%.");
      assert.equal(fromAbstract.paper.readingSummary.locatorZh,"摘要 · 结果");
      assert.match(fromAbstract.paper.readingSummary.contextZh,/从 62% 到 78%/);
      assert.equal(fromAbstract.paper.abstractText,abstract);
      await sql([{sql:"UPDATE paper_evidence_claims SET grounded=1 WHERE id='coating-claim'"}]);
      const fromFulltext=await request(query);
      assert.equal(fromFulltext.paper.readingSummary.zh,fulltext);
      assert.equal(fromFulltext.paper.readingSummary.locatorZh,"Results · Fig. 3");
      assert.equal(fromFulltext.paper.readingSummary.contextZh,"三个测点的太阳反射率均有提高。");
      await request("/api/paper-reading?spaceId=other-owner&paperId="+paperId,null,404);
    });
    await t.test("an existing optical-tweezer record replaces its background excerpt and shows review only after recovery", async () => {
      const paperId="erasure-cooling-excerpt", doi="10.1126/science.adn2618";
      const background="Coherently controlling the motion of single atoms in optical tweezers would enable new applications in quantum information science.";
      await sql([
        insert("monitored_papers",{id:paperId,space_id:"math",canonical_id:"doi:"+doi,doi,title:"Erasure cooling, control, and hyperentanglement of motion in optical tweezers",url:"https://doi.org/"+doi,source:"crossref",horizon:"years"}),
        insert("paper_insights",{paper_id:paperId,space_id:"math",abstract_text:background,analysis_source:"deepseek",llm_recommended:1,
          verification_status:"verified",verification_json:JSON.stringify({claimChecks:[{grounded:true,verdict:"supported",field:"contribution",evidenceQuote:background,claimExcerpt:background}]})}),
      ]);
      const excerpt=(await request("/api/paper-reading?spaceId=math&paperId="+paperId)).paper.readingSummary;
      assert.match(excerpt.zh,/outperforms/);
      assert.equal(excerpt.sourceUrl,"https://arxiv.org/html/2311.15580v3#S0.F2");
      assert.match(excerpt.contextZh,/较低陷阱频率/);
      const review="/api/paper-review-refresh?spaceId=math&paperId="+paperId;
      const read="/api/paper-reading?spaceId=math&paperId="+paperId;
      assert.equal((await request(read)).review,undefined);
      await request(read.replace("spaceId=math","spaceId=other-owner")+"&review=1",null,404);
      const before=await request(review);
      assert.deepEqual((await request(read+"&review=1")).review,before);
      assert.equal(before.eligible,true);
      assert.equal(before.needsRefresh,false);
      await sql([insert("paper_abstract_recovery",{paper_id:paperId,space_id:"math",status:"found",source_url:"https://doi.org/"+doi})]);
      const after=await request(review);
      assert.equal(after.needsRefresh,true);
      assert.deepEqual((await request(read+"&review=1")).review,after);
      assert.deepEqual((await request("/api/paper-reading",{spaceId:"math",paperId,review:true})).review,after);
      await sql([insert("paper_review_refresh",{
        space_id:"math",paper_id:paperId,revision:after.revision,status:"ready",
        result_json:'{"private":"result"}',draft_json:'{"private":"draft"}',lock_token:"private-lock"
      })]);
      const ready=await request(read+"&review=1");
      assert.deepEqual(ready.review,await request(review));
      assert.equal(ready.review.status,"ready");
      assert.doesNotMatch(JSON.stringify(ready.review),/private|result_json|draft_json|lock_token/);
    });
    await t.test("alternate DOI abstracts stay separate and do not overwrite or requeue the original record", async () => {
      await sql([
        insert("monitored_papers", {id:"version-fixture",space_id:"math",canonical_id:"doi:10.9999/version-fixture",doi:"10.9999/version-fixture",title:"Isolated related version",authors:"First Author, Second Author",horizon:"years"}),
        insert("paper_insights", {paper_id:"version-fixture",space_id:"math",abstract_text:"Saved short text",analysis_source:"deepseek_rejected",analysis_model:"previous-review"}),
      ]);
      const result = await request("/api/paper-reading", {spaceId:"math",paperId:"version-fixture"});
      assert.equal(result.recovery.status,"related_version");
      assert.equal(result.recovery.related.doi,"10.9999/alternate-version");
      assert.equal(result.paper.abstractText,"Saved short text");
      assert.equal(result.paper.analysisSource,"deepseek_rejected");
      const saved = await request("/api/paper-reading?spaceId=math&paperId=version-fixture");
      assert.deepEqual(saved.recovery.related,result.recovery.related);
    });
    await t.test("synthesis preparation identifies pending materials and manual problem definition needs no generated synthesis", async () => {
      await sql([insert("research_map_evidence_proposals", { id: "pending-material", space_id: "math", track_id: "kls", paper_id: workbookSources[0].id, status: "pending" })]);
      const synthesis = (await request("/api/research-synthesis?spaceId=math&trackId=kls")).synthesis;
      assert.equal(synthesis.canGenerate, false);
      assert.equal(synthesis.preparation[0].id, workbookSources[0].id);
      assert.equal(synthesis.preparation[0].state, "needs_confirmation");
      assert.equal(synthesis.preparation[0].hasGroundedEvidence, false);
      assert.equal(calls, 0);
      const reading = await request(`/api/paper-reading?spaceId=math&paperId=${workbookSources[0].id}`);
      assert.equal(reading.paper.abstractText, workbookSources[0].abstractText);
      await request(`/api/paper-reading?spaceId=other-owner&paperId=${workbookSources[0].id}`, null, 404);
      assert.equal(calls, 0);
      const defined = await request("/api/research-problem", { ...base, action: "confirm", question: "Which assumptions should I compare?", objective: "Inspect the two supplied papers", scope: "Only the supplied abstracts", successCriteria: "Record supported and missing assumptions", hypotheses: [] });
      assert.equal(defined.problemState.problem.status, "active");
      assert.equal(defined.problemState.problem.question, "Which assumptions should I compare?");
      assert.equal(calls, 0);
      await request("/api/research-synthesis?spaceId=other-owner&trackId=kls", null, 404);
    });
    let state;
    await t.test("reads never generate; approval and source identities are checked", async () => {
      assert.equal((await request(path)).workbook.candidates.length, 2); assert.equal(calls, 0);
      await post({ action: "prepare", paperIds: [workbookSources[0].id, "unreviewed"] }, 422);
      state = (await post({ action: "prepare", paperIds: workbookSources.map(s => s.id) })).workbook;
      assert.equal(state.status, "verifying"); assert.equal(state.content, null); assert.equal(calls, 1);
      assert.equal((await request(path)).workbook.status, "verifying"); assert.equal(calls, 1);
    });
    await t.test("independent review publishes one shared table, task and learning unit", async () => {
      const checkpoint=(await post({action:'advance',workbookId:state.id})).workbook;
      assert.equal(checkpoint.status,'verifying');assert.equal(checkpoint.content,null);
      assert.equal(checkpoint.reviewProgress.completed,WORKBOOK_REVIEW_BATCH_SIZE);
      const reloaded=(await request(path+'&workbookId='+encodeURIComponent(state.id))).workbook;
      assert.deepEqual(reloaded.reviewProgress,checkpoint.reviewProgress);
      state = await finishReview(state);
      assert.equal(state.status, "ready"); assert.equal(state.content.comparison.status, "insufficient"); assert.equal(calls, 1+reviewCalls);
      await post({ action: "prepare", paperIds: workbookSources.map(s => s.id) }); assert.equal(calls, 1+reviewCalls);
    });
    await t.test("artifact saves use optimistic revisions and preserve reading/route states", async () => {
      const artifact = { observations: { "conditions:sample-klartag": "Need the stated assumptions" }, decision: "These excerpts are insufficient for direct comparison", unresolved: "Constant definitions" };
      const save = { action: "save-artifact", workbookId: state.id, sourceRevision: state.revision, baseRevision: 0, value: artifact };
      state = (await post(save)).workbook; assert.equal(state.artifact.revision, 1);
      await post(save, 409);
      const read = (await request(path)).workbook; assert.deepEqual(read.artifact.value, artifact);
      const rows = await sql([{ sql: "SELECT COUNT(*) AS n FROM paper_reading_progress" }, { sql: "SELECT COUNT(*) AS n FROM research_problems" }, { sql: "SELECT COUNT(*) AS n FROM research_track_papers" }]);
      assert.deepEqual(rows.map(r => r.results[0].n), [0, 1, 0]); // Only the explicitly confirmed fixture problem exists.
    });
    await t.test("same IDs cannot be read or written by another owner", async () => {
      cookie = "pi_anonymous_workspace=workbook-other-owner-0000001";
      await request(path, null, 404); await post({ action: "advance", workbookId: state.id }, 404);
      await post({action:'save-practice',workbookId:state.id,baseRevision:1,value:{activeId:'learning',entries:{}}},404);
      cookie = "pi_anonymous_workspace=workbook-fixture-owner-00001";
    });
    await t.test('route overview reads the current question, eligible sources and saved judgment without model or research-state writes',async()=>{
      const before=calls;
      const overviewPath=path+'&overview=1';
      let overview=(await request(overviewPath)).overview;
      assert.equal(overview.spaceId,'math');assert.equal(overview.trackId,'kls');
      assert.equal(overview.question,'Which assumptions should I compare?');
      assert.equal(overview.eligibleCount,2);assert.equal(overview.routeEligibleCount,0);
      assert.equal(overview.savedJudgment.id,state.id);assert.equal(overview.savedJudgment.savedRevision,1);
      assert.equal(overview.savedJudgment.decision,state.artifact.value.decision);assert.equal(overview.savedJudgment.stale,false);
      assert.deepEqual(new Set(overview.savedJudgment.papers.map(p=>p.id)),new Set(workbookSources.map(s=>s.id)));
      await sql([insert('research_tracks',{id:'separate-route',space_id:'math',title_zh:'另一研究路线',title_en:'Another route'}),
        insert('research_problems',{id:'other-question',space_id:'math',track_id:'separate-route',question:'A different question',objective:'Other',scope:'Other',success_criteria:'Other',status:'active',model:'user-entry-v1'}),
        insert('research_comparison_workbooks',{id:'new-unfinished',space_id:'math',track_id:'kls',question:'unfinished',source_revision:'old',source_ids_json:JSON.stringify(workbookSources.map(s=>s.id)),policy:'evidence-workbook-v1',status:'retryable',created_at:'2099-01-01'}),
        insert('research_comparison_artifacts',{id:'newer-notes',workbook_id:'new-unfinished',space_id:'math',revision:1,created_at:'2099-01-01',
          value_json:JSON.stringify({decision:'',unresolved:'A saved check only',observations:{}})})]);
      overview=(await request(overviewPath)).overview;
      assert.equal(overview.comparisons[0].id,'new-unfinished');assert.equal(overview.comparisons[0].stale,true);
      assert.equal(overview.savedJudgment.id,state.id,'newer notes must not hide the saved judgment');
      const other=(await request('/api/research-workbook?spaceId=math&trackId=separate-route&overview=1')).overview;
      assert.equal(other.question,'A different question');assert.deepEqual(other.comparisons,[]);assert.equal(other.savedJudgment,null);
      await sql([{sql:"INSERT INTO paper_feedback(id,space_id,paper_id,feedback) VALUES('overview-withdrawal','math',?,'not_relevant')",values:[workbookSources[0].id]}]);
      overview=(await request(overviewPath)).overview;
      assert.equal(overview.eligibleCount,1);assert.equal(overview.savedJudgment.stale,true);assert.equal(overview.savedJudgment.decision,state.artifact.value.decision);
      await sql([{sql:"DELETE FROM paper_feedback WHERE id='overview-withdrawal'"},{sql:"DELETE FROM research_comparison_workbooks WHERE id='new-unfinished'"}]);
      cookie='pi_anonymous_workspace=workbook-other-owner-0000001';await request(overviewPath,null,404);
      cookie='pi_anonymous_workspace=workbook-fixture-owner-00001';
      assert.equal(calls,before,'opening an overview must not generate a comparison or assessment');
    });
    await t.test('selection eligibility and catalog expose real reasons without changing reading or collection states',async()=>{
      const before=calls,ids=[workbookSources[0].canonicalId,'unreviewed','unknown'];
      const eligibility=path+'&eligibility=1&canonicalIds='+encodeURIComponent(ids.join(','));
      let response=await request(eligibility);
      assert.equal(response.spaceId,'math');assert.equal(response.trackId,'kls');
      assert.deepEqual(response.materials.map(p=>p.eligibility),['eligible','not_recommended','not_found']);
      const exact=(await request(path+'&selection=1&paperId='+encodeURIComponent(workbookSources[1].id))).workbook;
      assert.equal(exact.candidates[0].id,workbookSources[1].id,'the exact reading source must be available before the display limit');
      await sql([insert('research_track_papers',{id:'selectable-route-source',space_id:'math',track_id:'kls',canonical_id:workbookSources[0].canonicalId,title:workbookSources[0].title,url:workbookSources[0].url,role:'background'}),
        {sql:"INSERT INTO paper_feedback(id,space_id,paper_id,feedback) VALUES('selection-excluded','math',?,'not_relevant')",values:[workbookSources[0].id]}]);
      response=await request(eligibility);assert.equal(response.materials[0].eligibility,'excluded');
      let overview=(await request(path+'&overview=1')).overview;
      assert.equal(overview.materials[0].eligibility,'excluded');assert.equal(overview.materials[0].whyReadZh,'');assert.equal(overview.materials[0].readingStatus,'unread');
      const catalogDDL=(await readFile(new URL('../drizzle/0063_fair_kulan_gath.sql',import.meta.url),'utf8')).split('--> statement-breakpoint').filter(s=>s.includes('library_graph')||s.includes('research_route_library'));
      const reviewsDDL=(await readFile(new URL('../drizzle/0064_watery_veda.sql',import.meta.url),'utf8')).split('--> statement-breakpoint').filter(s=>s.trim());
      await sql([...catalogDDL,...reviewsDDL].map(statement=>({sql:statement})));
      const catalog=await request('/api/library-catalog?spaceId=math&trackId=kls&scope=all');
      assert.equal(catalog.items.find(p=>p.id===workbookSources[0].id).comparisonEligibility,'excluded');
      await sql([{sql:"DELETE FROM paper_feedback WHERE id='selection-excluded'"}]);
      overview=(await request(path+'&overview=1')).overview;assert.equal(overview.materials[0].eligibility,'eligible');
      const chosen=workbookSources[0].id;
      const [original]=await sql([{sql:"SELECT verification_json FROM paper_insights WHERE paper_id=?",values:[chosen]}]);
      await sql([{sql:"UPDATE paper_insights SET verification_json=? WHERE paper_id=?",
        values:[JSON.stringify({publicationHold:{reason:'withdrawal',source:'record'}}),chosen]}]);
      try{
        const unavailable=(await request(eligibility)).materials[0];
        assert.equal(unavailable.eligibility,'unverified');
        assert.equal(unavailable.whyReadZh,'');
        const selection=await request(path+'&selection=1&paperId='+encodeURIComponent(chosen));
        assert(!selection.workbook.candidates.some(p=>p.id===chosen));
        const item=(await request('/api/library-catalog?spaceId=math&trackId=kls&scope=all')).items.find(p=>p.id===chosen);
        assert(!item.verified&&!item.recommended);
        assert(!('report' in item));
        assert.equal(item.comparisonEligibility,'not_recommended');
        const history=await request('/api/library/search?spaceId=math');
        const stored=history.papers.find(p=>p.id===chosen);
        assert.equal(stored.publicationStatus,'withdrawal');
        assert.equal(stored.comparisonEligibility,'unverified');
        assert.equal(stored.qualityStage,'reviewed');
      }finally{
        await sql([{sql:"UPDATE paper_insights SET verification_json=? WHERE paper_id=?",values:[original.results[0].verification_json,chosen]}]);
      }
      assert.equal((await request(eligibility)).materials[0].eligibility,'eligible');
      await sql([{sql:"DELETE FROM research_track_papers WHERE id='selectable-route-source'"}]);
      cookie='pi_anonymous_workspace=workbook-other-owner-0000001';await request(eligibility,null,404);cookie='pi_anonymous_workspace=workbook-fixture-owner-00001';
      assert.equal(calls,before);assert.equal((await sql([{sql:'SELECT COUNT(*) n FROM paper_reading_progress'}]))[0].results[0].n,0);
    });
    await t.test('library route choices enforce ownership and exact papers survive the candidate limit and saved reads',async()=>{
      const before=calls;
      const choices=await request('/api/research-workbook?spaceId=math&routes=1');
      assert.equal(choices.spaceId,'math');assert.ok(choices.routes.some(r=>r.id==='kls'));assert.ok(choices.routes.every(r=>typeof r.question==='string'));
      cookie='pi_anonymous_workspace=workbook-other-owner-0000001';await request('/api/research-workbook?spaceId=math&routes=1',null,404);cookie='pi_anonymous_workspace=workbook-fixture-owner-00001';
      await sql([{sql:`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM n WHERE i<2000)
        INSERT INTO monitored_papers(id,space_id,canonical_id,title,authors,url,horizon)
        SELECT printf('a-cap-%04d',i),'math',printf('fixture:cap-%04d',i),'Candidate limit fixture','Regression','https://example.test','years' FROM n`},
        {sql:`INSERT INTO paper_insights(paper_id,space_id,ever_recommended,verification_status,abstract_text)
        SELECT id,'math',1,'verified',? FROM monitored_papers WHERE id LIKE 'a-cap-%'`,values:[workbookSources[0].abstractText]}]);
      const canonicalIds=encodeURIComponent(workbookSources.map(s=>s.canonicalId).join(','));
      const eligible=await request(path+'&eligibility=1&canonicalIds='+canonicalIds);assert.ok(eligible.materials.every(m=>m.eligibility==='eligible'));
      const exact=(await request(path+'&selection=1&canonicalIds='+canonicalIds+'&focus=Only+these+two+papers')).workbook;
      assert.deepEqual(new Set(exact.candidates.slice(0,2).map(s=>s.id)),new Set(workbookSources.map(s=>s.id)));
      assert.equal((await request(path+'&workbookId='+encodeURIComponent(state.id))).workbook.stale,false);
      state=(await post({action:'save-artifact',workbookId:state.id,sourceRevision:state.revision,baseRevision:state.artifact.revision,value:state.artifact.value})).workbook;
      assert.equal(state.stale,false);assert.equal(calls,before,'library selection and saved-result access must not generate model calls');
      await sql([{sql:"DELETE FROM paper_insights WHERE paper_id LIKE 'a-cap-%'"},{sql:"DELETE FROM monitored_papers WHERE id LIKE 'a-cap-%'"}]);
    });
    await t.test('practice results persist independently, reject stale writes and leave reading and learning-path progress unchanged',async()=>{
      const beforeCalls=calls,original=structuredClone(state.artifact.value),baseRevision=state.artifact.revision;
      const practice={activeId:'task-0',entries:{learning:{result:'Compared the assumptions and recorded the cited evidence.',unresolved:'Check definitions in the full papers.',completed:true}}};
      const save={action:'save-practice',workbookId:state.id,sourceRevision:state.revision,baseRevision,value:practice};
      state=(await post(save)).workbook;assert.deepEqual(state.artifact.value,{...original,practice});assert.equal(state.artifact.revision,baseRevision+1);
      await post(save,409);
      await post({...save,baseRevision:state.artifact.revision,value:{activeId:'learning',entries:{learning:{result:'',unresolved:'',completed:true}}}},422);
      await post({...save,baseRevision:state.artifact.revision,value:{activeId:'invented',entries:{}}},422);
      const today=await request('/api/workspace-continuation?spaceId=math&location='+encodeURIComponent('#workbook/kls?space=math&workbookId='+encodeURIComponent(state.id)));
      const resumePath='/api/workspace-continuation?lookup=1';
      const resumeBody={action:'lookup',fields:{spaceId:'math',location:'#workbook/kls?space=math&workbookId='+encodeURIComponent(state.id)}};
      assert.deepEqual(await request(resumePath,resumeBody),today);
      await request(resumePath,{...resumeBody,fields:{...resumeBody.fields,location:[resumeBody.fields.location]}},400);
      await request(resumePath,{...resumeBody,fields:{...resumeBody.fields,spaceId:'missing'}},404);
      assert.equal(today.continuation.practice.completed,0);assert.match(today.continuation.hash,/#learn\?/);assert.match(today.continuation.hash,/practice=task-0/);
      assert.equal(today.continuation.titleZh,'KLS 条件比较','Today describes the comparison, not the selected exercise goal');
      const notes={...original,decision:'Updated comparison judgment'};
      state=(await post({action:'save-artifact',workbookId:state.id,sourceRevision:state.revision,baseRevision:state.artifact.revision,value:notes})).workbook;
      assert.deepEqual(state.artifact.value.practice,practice);assert.equal(state.artifact.value.decision,notes.decision);
      const reload=(await request(path+'&workbookId='+encodeURIComponent(state.id))).workbook;assert.deepEqual(reload.artifact,state.artifact);
      const rows=await sql([{sql:'SELECT COUNT(*) n FROM paper_reading_progress'},{sql:'SELECT COUNT(*) n FROM learning_paths'}]);assert.deepEqual(rows.map(row=>row.results[0].n),[0,0]);assert.equal(calls,beforeCalls,'practice saves never call the model');
    });
    await t.test('linked results survive practice revisions and legacy saves without rewriting judgments',async()=>{
      const original=structuredClone(state.artifact.value),beforeCalls=calls;
      const practice={...original.practice,activeId:'task-0',entries:{...original.practice.entries,'task-0':{result:'Saved abstract check.',unresolved:'Original definitions pending.',completed:false}}};
      state=(await post({action:'save-practice',workbookId:state.id,sourceRevision:state.revision,baseRevision:state.artifact.revision,value:practice})).workbook;
      const linked=associateWorkbookResult(state.artifact.value,state.content,practice,state.artifact.revision,'task-0','decision');
      const save={action:'save-artifact',workbookId:state.id,sourceRevision:state.revision,baseRevision:state.artifact.revision,value:linked};
      state=(await post(save)).workbook;assert.equal(state.artifact.value.decision,original.decision);assert.equal(state.artifact.value.links.length,1);
      await post(save,409);
      const revision={...practice,entries:{...practice.entries,'task-0':{...practice.entries['task-0'],result:'Revised saved abstract check.'}}};
      state=(await post({action:'save-practice',workbookId:state.id,sourceRevision:state.revision,baseRevision:state.artifact.revision,value:revision})).workbook;
      assert.equal(state.artifact.value.links[0].snapshot,'Saved abstract check.');
      const oldClient={observations:state.artifact.value.observations,decision:original.decision,unresolved:original.unresolved};
      state=(await post({...save,baseRevision:state.artifact.revision,value:oldClient})).workbook;assert.equal(state.artifact.value.links[0].snapshot,'Saved abstract check.','an old client does not erase links');
      await post({...save,baseRevision:state.artifact.revision,value:{...state.artifact.value,links:[{...state.artifact.value.links[0],taskId:'foreign-task'}]}},422);
      await post({...save,baseRevision:state.artifact.revision,value:{...state.artifact.value,links:[{...state.artifact.value.links[0],snapshot:'Unlocated invented result.'}]}},422);
      const updated=associateWorkbookResult(state.artifact.value,state.content,revision,state.artifact.revision,'task-0','decision');
      state=(await post({...save,baseRevision:state.artifact.revision,value:updated})).workbook;assert.equal(state.artifact.value.links[0].snapshot,revision.entries['task-0'].result);
      assert.equal((await request(path+'&workbookId='+encodeURIComponent(state.id))).workbook.artifact.value.links.length,1);assert.equal(calls,beforeCalls);
    });
    await t.test("graph question is carried into a separate comparison and survives independent review", async () => {
      const question = "Which assumptions differ for my selected Gaussian research task?";
      const graphDraft = (await post({action:"prepare",paperIds:workbookSources.map(s=>s.id),focusQuestion:question})).workbook;
      assert.notEqual(graphDraft.id,state.id);
      assert.equal(graphDraft.status,"verifying"); assert.equal(graphDraft.stale,false);
      const graphReady = await finishReview(graphDraft);
      assert.equal(graphReady.status,"ready"); assert.equal(graphReady.stale,false);
      const saved=await sql([{sql:"SELECT question FROM research_comparison_workbooks WHERE id=?",values:[graphReady.id]}]);
      assert.ok(saved[0].results[0].question.includes(question));
      assert.equal((await request(path+"&workbookId="+encodeURIComponent(graphReady.id))).workbook.stale,false);
      const selectedPath=path+"&selection=1&canonicalIds="+encodeURIComponent(workbookSources.map(s=>s.canonicalId).reverse().join(','))+"&focus="+encodeURIComponent(question);
      const callsBeforeRead=calls;
      assert.equal((await request(selectedPath)).workbook.id,graphReady.id);
      assert.equal((await request(selectedPath+"%20different")).workbook.id,null);
      assert.equal((await request(path+"&selection=1&canonicalIds=unavailable")).workbook.id,null);
      await request(path+"&workbookId=missing-version",null,404);
      const lookup='/api/research-workbook?lookup=1';
      const body={...base,action:'lookup',mode:'intent',canonicalIds:workbookSources.map(s=>s.canonicalId).reverse(),focus:question};
      const counters=async()=> (await sql([{sql:`SELECT
        (SELECT COUNT(*) FROM research_comparison_workbooks) AS workbooks,
        (SELECT COUNT(*) FROM research_comparison_artifacts) AS judgments,
        (SELECT COUNT(*) FROM research_workbook_attempts) AS attempts`}]))[0].results[0];
      const previous=await counters();
      assert.equal((await request(lookup,body)).matching.id,graphReady.id);
      assert.equal((await request(lookup,{...body,mode:'selection'})).workbook.id,graphReady.id);
      assert.equal((await request(lookup,{...body,focus:question+' different'})).matching,null);
      assert.equal((await request(lookup,{...body,canonicalIds:['unavailable',body.canonicalIds[1]]})).matching,null);
      assert.equal((await request(lookup,{...body,canonicalIds:[body.canonicalIds[0],body.canonicalIds[0]]})).matching,null);
      const combined=body.canonicalIds.join(',');
      assert.equal((await request(lookup,{...body,canonicalIds:[combined]})).matching,null);
      const missing=await request(lookup,{...body,mode:'eligibility',canonicalIds:[combined]});
      assert.equal(missing.materials.length,1);
      assert.equal(missing.materials[0].canonicalId,combined.toLowerCase());
      await request('/api/research-workbook?lookup=0',body,400);
      await request('/api/research-workbook',body,400);
      await request(lookup,{...body,focus:{}},400);
      await request(lookup,{...body,action:'prepare',paperIds:workbookSources.map(s=>s.id)},400);
      await request(lookup,{...body,canonicalIds:'missing'},400);
      await request(lookup,{...body,canonicalIds:[42]},400);
      await request(lookup,{...body,canonicalIds:['a','b','c','d']},400);
      await request(lookup,{...body,workbookId:graphReady.id},400);
      await request(lookup,{...body,mode:'selection',workbookId:'missing'},404);
      cookie='pi_anonymous_workspace=workbook-other-owner-0000001';
      try{await request(lookup,body,404)}finally{cookie='pi_anonymous_workspace=workbook-fixture-owner-00001'}
      assert.deepEqual(await counters(),previous);
      assert.equal(calls,callsBeforeRead);
      // Keep following the original route comparison in subsequent withdrawal checks.
    });
    await t.test('truncated generation and rate-limited review retain identity, checkpoint and safe failure codes',async()=>{
      failureMode='truncated';
      let recovery=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'A dedicated recovery task'})).workbook;
      assert.equal(recovery.status,'retryable');assert.equal(recovery.failure.code,'output_truncated');assert.equal(recovery.stage,'draft');assert.equal(recovery.content,null);
      const id=recovery.id,before=calls;
      recovery=(await post({action:'advance',workbookId:id})).workbook;assert.equal(calls,before,'cooldown must not call model');
      assert.equal((await request(path+'&workbookId='+encodeURIComponent(id))).workbook.failure.code,'output_truncated');
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[id]}]);failureMode='';
      recovery=(await post({action:'advance',workbookId:id})).workbook;assert.equal(recovery.status,'verifying');assert.equal(recovery.id,id);
      recovery=(await post({action:'advance',workbookId:id})).workbook;
      assert.equal(recovery.reviewProgress.completed,WORKBOOK_REVIEW_BATCH_SIZE);
      failureMode='rate';recovery=(await post({action:'advance',workbookId:id})).workbook;
      assert.equal(recovery.failure.code,'rate_limited');assert.equal(recovery.stage,'review');assert.equal(recovery.content,null);
      assert.equal(recovery.reviewProgress.completed,WORKBOOK_REVIEW_BATCH_SIZE,'a failed batch preserves earlier reviewed fields');
      assert.doesNotMatch(JSON.stringify(recovery),/sensitive provider/);
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0,lock_token=?,lease_until=1 WHERE id=?',values:['expired-owner',id]}]);failureMode='';
      const checkpoint=reviewFlags.length;recovery=await finishReview({...recovery,status:"verifying"});
      assert.equal(recovery.status,'ready');assert.equal(recovery.id,id);assert.equal(recovery.failure,null);assert.deepEqual(reviewFlags.slice(checkpoint),Array(reviewCalls-1).fill(true),'saved draft and completed review batches must not be generated again');
      const attempts=await sql([{sql:'SELECT stage,code,provider_status,finish_reason FROM research_workbook_attempts WHERE workbook_id=? ORDER BY rowid',values:[id]}]);
      assert.deepEqual(attempts[0].results.map(r=>[r.stage,r.code]),[['draft','output_truncated'],['review','rate_limited']]);
    });
    await t.test('a lost client can read an active checkpoint without launching duplicate model work',async()=>{
      let entered,release;const started=new Promise(resolve=>{entered=resolve});const hold=new Promise(resolve=>{release=resolve});
      beforeReply=async()=>{entered();await hold};
      const pending=post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Concurrent checkpoint recovery'});
      try {
        await started;const checkpoint=(await request(path)).workbook;const count=calls;
        assert.equal(checkpoint.stage,'draft');assert.ok(checkpoint.busyUntil>Date.now());
        const duplicate=(await post({action:'advance',workbookId:checkpoint.id})).workbook;
        assert.equal(duplicate.id,checkpoint.id);assert.equal(calls,count);
      } finally {release();beforeReply=async()=>{}}
      assert.equal((await pending).workbook.status,'verifying');
    });
    await t.test('an evidence retry receives the exact safe validation failure without relaxing publication checks',async()=>{
      failureMode='invalid-evidence';
      const failed=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Evidence repair task'})).workbook;
      assert.equal(failed.failure.code,'invalid_evidence');assert.equal(failed.failure.detail,'unlocated_workbook_evidence');assert.equal(failed.content,null);
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[failed.id]}]);failureMode='recover-evidence';
      const repaired=(await post({action:'advance',workbookId:failed.id})).workbook;assert.equal(repaired.status,'verifying');assert.equal(repaired.content,null);
      failureMode='';assert.equal((await finishReview(repaired)).status,'ready');
    });
    await t.test('one protocol retry persists safe diagnostics, counts both calls and leaves review mandatory',async()=>{
      failureMode='json-once';const before=calls;
      const pilot=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Automatic protocol recovery acceptance',allowRepair:true})).workbook;
      assert.equal(calls-before,2);assert.equal(pilot.status,'verifying');assert.equal(pilot.content,null);assert.equal(pilot.protocolRecoveries,1);
      assert.equal(pilot.reviewProgress.completed,0);assert.equal(pilot.failure,null);
      const attempts=(await sql([{sql:'SELECT code FROM research_workbook_attempts WHERE workbook_id=? ORDER BY rowid',values:[pilot.id]}]))[0].results;
      assert.deepEqual(attempts.map(row=>row.code),['invalid_json_response','protocol_retry_succeeded']);
      assert.doesNotMatch(JSON.stringify(attempts),/private invalid output/);
      failureMode='';assert.equal((await finishReview(pilot)).status,'ready');
    });
    await t.test('invalid JSON is persisted as a safe diagnostic and the same graph resumes with protocol feedback',async()=>{
      failureMode='bad-json';
      let pilot=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Graph JSON recovery acceptance',allowRepair:true})).workbook;
      assert.equal(pilot.failure.code,'invalid_response');assert.equal(pilot.failure.detail,'invalid_json_response');assert.doesNotMatch(JSON.stringify(pilot),/private invalid output/);
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[pilot.id]}]);failureMode='recover-json';
      const id=pilot.id;pilot=(await post({action:'advance',workbookId:id})).workbook;assert.equal(pilot.id,id);assert.equal(pilot.failure,null);assert.equal((await finishReview(pilot)).status,'ready');failureMode='';
    });
    await t.test('opt-in graph versions recover across a Worker restart and recheck every repaired field',async()=>{
      graphMode='repairable';graphCorrections=0;
      let pilot=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Graph persistence acceptance',allowRepair:true})).workbook;
      assert.equal(modelQuestions.at(-1),'Graph persistence acceptance');
      assert.match(pilot.id,/:revision-v8$/);assert.equal(pilot.revisionFlow.engine,'langgraph-v1');assert.equal(pilot.content,null);
      pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      const count=calls,checkpoint=pilot.reviewProgress;
      await mf.dispose();mf=new Miniflare(options);
      const restored=(await request(path+'&workbookId='+encodeURIComponent(pilot.id))).workbook;
      assert.equal(calls,count);assert.deepEqual(restored.reviewProgress,checkpoint);assert.equal(restored.id,pilot.id);
      for(let i=0;i<10&&pilot.revisionFlow.next!=='repair';i++)pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      assert.equal(pilot.revisionFlow.next,'repair');assert.equal(pilot.status,'verifying');assert.equal(pilot.reviewIssues[0].issueType,'repairable');
      const savedDraft=(await sql([{sql:'SELECT draft_json FROM research_comparison_workbooks WHERE id=?',values:[pilot.id]}]))[0].results[0].draft_json;
      failureMode='unauthorized-patch';pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      assert.equal(pilot.failure.detail,'invalid_workbook_patch');assert.equal(pilot.revisionFlow.repairs,0);
      assert.equal((await sql([{sql:'SELECT draft_json FROM research_comparison_workbooks WHERE id=?',values:[pilot.id]}]))[0].results[0].draft_json,savedDraft);
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[pilot.id]}]);
      failureMode='rate';pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      assert.equal(pilot.status,'retryable');assert.equal(pilot.revisionFlow.repairs,0);assert.equal(pilot.revisionFlow.next,'repair');
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[pilot.id]}]);failureMode='';
      failureMode='unauthorized-patch';pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      assert.equal(pilot.failure.detail,'invalid_workbook_patch');assert.equal(pilot.revisionFlow.repairs,0);
      await sql([{sql:'UPDATE research_comparison_workbooks SET retry_at=0 WHERE id=?',values:[pilot.id]}]);failureMode='';
      pilot=(await post({action:'advance',workbookId:pilot.id})).workbook;
      assert.equal(pilot.revisionFlow.repairs,1);assert.equal(pilot.reviewProgress.completed,0);assert.equal(pilot.content,null);
      assert.equal(pilot.revisionFlow.revisedFields,1);assert.equal(pilot.revisionFlow.preservedFields,workbookReviewFields(workbookSample()).length-1);
      const corrected=JSON.parse((await sql([{sql:'SELECT draft_json FROM research_comparison_workbooks WHERE id=?',values:[pilot.id]}]))[0].results[0].draft_json);
      const {comparison:beforeComparison,...beforeApproved}=JSON.parse(savedDraft),{comparison:afterComparison,...afterApproved}=corrected;
      assert.deepEqual(afterApproved,beforeApproved);assert.notDeepEqual(afterComparison,beforeComparison);
      pilot=await finishReview(pilot);assert.equal(pilot.status,'ready');assert.equal(graphCorrections,1);
      assert.equal(pilot.reviewProgress.completed,workbookReviewFields(workbookSample()).length);
      const before=calls;await post({action:'advance',workbookId:pilot.id});assert.equal(calls,before);
      // An evidence withdrawal must remain readable and prevent further writes, including in a fresh isolate.
      await sql([{sql:'UPDATE paper_insights SET ever_recommended=0 WHERE paper_id=?',values:[workbookSources[0].id]}]);
      assert.equal((await request(path+'&workbookId='+encodeURIComponent(pilot.id))).workbook.stale,true);
      await post({action:'save-artifact',workbookId:pilot.id,sourceRevision:pilot.revision,baseRevision:0,value:{}},409);
      await sql([{sql:'UPDATE paper_insights SET ever_recommended=1 WHERE paper_id=?',values:[workbookSources[0].id]}]);
      graphMode='supported';
    });
    await t.test('an evidence-gap graph stops, exposes reasons, and preserves the baseline comparison',async()=>{
      graphMode='evidence_gap';graphCorrections=0;
      const baseline=state.id;
      let pilot=(await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Missing evidence acceptance',allowRepair:true})).workbook;
      pilot=await finishReview(pilot);assert.equal(pilot.status,'rejected');assert.equal(pilot.content,null);assert.equal(graphCorrections,0);
      assert.equal(pilot.reviewIssues[0].issueType,'evidence_gap');assert.equal(pilot.revisionFlow.next,'stopped');
      const before=calls;await post({action:'prepare',paperIds:workbookSources.map(s=>s.id),focusQuestion:'Missing evidence acceptance',allowRepair:true});assert.equal(calls,before);
      assert.equal((await request(path+'&workbookId='+encodeURIComponent(baseline))).workbook.status,'ready');
      graphMode='supported';
    });
    await t.test("source changes invalidate saved content and guard artifacts", async () => {
      await sql([{ sql: "UPDATE paper_insights SET abstract_text = abstract_text || ' Revised.' WHERE paper_id = ?", values: [workbookSources[0].id] }]);
      assert.equal((await request(path)).workbook.stale, true);
      await post({ action: "save-artifact", workbookId: state.id, sourceRevision: state.revision, baseRevision: 1, value: {} }, 409);
      state = (await post({ action: "prepare", paperIds: workbookSources.map(s => s.id) })).workbook;
      invalidReview = true;
      state = await finishReview(state);
      assert.equal(state.status, "rejected"); assert.equal(state.content, null);
      invalidReview = false;
    });
    await t.test("a changed source during generation cannot publish a current result", async () => {
      await sql([{ sql: "UPDATE paper_insights SET abstract_text = abstract_text || ' Next.' WHERE paper_id = ?", values: [workbookSources[0].id] }]);
      beforeReply = async () => { await sql([{ sql: "UPDATE paper_insights SET ever_recommended = 0 WHERE paper_id = ?", values: [workbookSources[0].id] }]); };
      state = (await post({ action: "prepare", paperIds: workbookSources.map(s => s.id) })).workbook;
      assert.equal(state.stale, true); assert.equal(state.content, null);
    });
    await t.test("paper summaries retry incomplete audits, repair rejected claims, and retain the prior version on failure", async () => {
      const spaceId="summary-fixture",trackId="evidence";
      const claimIds=["summary-claim-a","summary-claim-b"];
      await sql([
        insert("research_spaces",{id:spaceId,owner_user_id:"anonymous:workbook-fixture-owner-00001",name:"Summary fixture",member_name:"Test"}),
        insert("research_tracks",{id:trackId,space_id:spaceId,title_zh:"已部署链路条件",title_en:"Deployed link conditions"}),
        ...claimIds.flatMap((id,index)=>{
          const paperId="summary-paper-"+index,canonicalId="fixture:"+paperId,documentId="doc-"+paperId;
          const quote=index ? "The second experiment measured generation rate over an active deployed link." : "The first experiment measured detected photon-pair rate over an active deployed link. ".repeat(7)+"The detector had a 60% efficiency.";
          return [
            insert("monitored_papers",{id:paperId,space_id:spaceId,canonical_id:canonicalId,title:paperId,url:"https://example.test/"+paperId,horizon:"years"}),
            insert("research_track_papers",{id:"route-"+paperId,space_id:spaceId,track_id:trackId,canonical_id:canonicalId,title:paperId,role:"background",curation_status:"active"}),
            insert("paper_reading_progress",{id:"progress-"+paperId,space_id:spaceId,paper_id:paperId,status:"reading"}),
            insert("paper_evidence_documents",{id:documentId,space_id:spaceId,paper_id:paperId,status:"ready",evidence_level:"abstract",text_hash:"rev-"+paperId}),
            insert("paper_evidence_claims",{id,document_id:documentId,space_id:spaceId,paper_id:paperId,kind:"method",grounded:1,claim_en:quote,evidence_quote:quote,locator:"Abstract"}),
          ];
        }),
      ]);
      await sql([insert("paper_evidence_claims", {
        id:"summary-unused-claim",document_id:"doc-summary-paper-0",space_id:spaceId,paper_id:"summary-paper-0",position:1,
        kind:"limitation",grounded:1,claim_en:"The trial lasted one hour.",evidence_quote:"The trial lasted one hour.",locator:"Abstract",
      })]);
      const url="/api/research-synthesis";
      const read=`${url}?spaceId=${spaceId}&trackId=${trackId}`;
      const body={spaceId,trackId,force:true};
      assert.equal((await request(read)).synthesis.availablePaperCount,2);
      const summary={questionZh:"怎么比较链路速率？",questionEn:"How can link rates be compared?",overviewZh:"两篇研究都在现役链路上测量速率。",overviewEn:"Both studies measured rates on deployed links.",statements:[
        {kind:"consensus",titleZh:"两篇均在现役链路测量",titleEn:"Both used deployed links",textZh:"两篇研究均在现役链路上测量。",textEn:"Both studies measured on deployed links.",sourceClaimIds:claimIds,confidence:60},
        {kind:"qualification",titleZh:"速率口径有别",titleEn:"Different rate definitions",textZh:"探测速率与生成速率应分别解读。",textEn:"Interpret detection and generation rates separately.",sourceClaimIds:claimIds,confidence:60},
      ]};
      const supported={verdict:"supported",checks:["question","overview","changeSummary","nextSearchQuery","statement:0","statement:1"].map(id=>({id,verdict:"supported"}))};
      synthesisReplies.push({finish:"length",text:'{"statements":['},{value:summary},
        {value:{...supported,checks:supported.checks.slice(1)}},{value:supported});
      const saved=(await request(url,body)).synthesis;
      assert.equal(saved.status,"ready");
      assert.equal(saved.statements.length,2);
      assert.ok(saved.statements.every(statement=>statement.sources.length===2));
      assert.equal(synthesisCalls.length,4);
      assert.equal(synthesisCalls[1].thinking.type,"disabled");
      assert.deepEqual(synthesisCalls[1].messages.slice(0,2),synthesisCalls[0].messages);
      assert.match(synthesisCalls[2].messages[0].content,/Independently audit/);
      assert.match(synthesisCalls[0].messages[1].content,/summary-unused-claim/);
      assert.match(synthesisCalls[0].messages[1].content,/The detector had a 60% efficiency/);
      for (const audit of synthesisCalls.slice(2,4)) {
        assert.equal(audit.thinking.type,"disabled");
        const input=JSON.parse(audit.messages[1].content);
        assert.deepEqual(input.sources.map(source=>source.id).sort(),claimIds);
        assert.ok(input.sources.every(source=>source.locator==="Abstract"&&source.quote));
        assert.deepEqual(input.requiredIds,supported.checks.map(check=>check.id));
      }

      synthesisReplies.push({finish:"length"},{finish:"length"});
      assert.match((await request(url,body,502)).error,/^Generation returned an incomplete result/);
      const retained=(await request(read)).synthesis;
      assert.equal(retained.status,"partial");
      assert.equal(retained.error,"Generation returned an incomplete result after one retry");
      assert.deepEqual(retained.statements,saved.statements);
      assert.equal(synthesisCalls.length,6);

      const rejected={verdict:"unsupported",checks:supported.checks.map(c=>c.id==="statement:1"
        ? {...c,verdict:"unsupported",reason:"The quoted papers use different rate definitions."} : c)};
      const repaired={...summary,statements:[summary.statements[0],{...summary.statements[1],
        textZh:"应区分探测到的光子对速率与生成速率。",textEn:"Distinguish detected photon-pair rate from generation rate."}]};
      synthesisReplies.push({value:summary},{value:rejected},{value:repaired},{value:supported});
      const refreshed=(await request(url,body)).synthesis;
      assert.equal(refreshed.status,"ready");
      assert.equal(refreshed.statements[1].textEn,repaired.statements[1].textEn);
      assert.deepEqual(refreshed.statements[1].sources.map(source=>source.claimId),claimIds);
      const revisionInput=JSON.parse(synthesisCalls[8].messages[2].content);
      assert.deepEqual(revisionInput.rejected.map(check=>check.id),["statement:1"]);
      const finalAuditInput=JSON.parse(synthesisCalls[9].messages[1].content);
      assert.equal(finalAuditInput.draft.statements[1].textEn,repaired.statements[1].textEn);
      assert.deepEqual(finalAuditInput.requiredIds,supported.checks.map(check=>check.id));

      synthesisReplies.push({value:summary},{value:rejected},{value:repaired},{value:rejected});
      const notSaved=await request(url,body,502);
      assert.equal(notSaved.error,"Synthesis did not pass independent evidence review: statement:1\nstatement:1 — The quoted papers use different rate definitions.");
      assert.deepEqual((await request(read)).synthesis.statements,refreshed.statements);
      assert.equal(synthesisCalls.length,14);

      const longer={...summary,statements:[...summary.statements,{...summary.statements[0],kind:"qualification",
        titleZh:"未核实的外推",titleEn:"Unsupported extrapolation"}],nextSearchQuery:"unsupported extra query"};
      const threeChecks={verdict:"unsupported",checks:[...supported.checks,
        {id:"statement:2",verdict:"unsupported",reason:"Extrapolation beyond tested conditions."}]};
      synthesisReplies.push({value:longer},{value:threeChecks},{value:longer},{value:threeChecks});
      const narrowed=(await request(url,body)).synthesis;
      assert.equal(narrowed.status,"ready");
      assert.deepEqual(narrowed.statements.map(s=>s.titleEn),summary.statements.map(s=>s.titleEn));
      assert.equal(narrowed.overviewEn,summary.statements[0].textEn);
      assert.equal(narrowed.nextSearchQuery,"");
      assert.equal(narrowed.error,null);

      const overviewOnly={verdict:"unsupported",checks:supported.checks.map(c=>c.id==="overview"?{...c,verdict:"unsupported"}:c)};
      synthesisReplies.push({value:summary},{value:overviewOnly});
      const grounded=(await request(url,body)).synthesis;
      assert.equal(grounded.overviewZh,summary.statements[0].textZh);
      assert.equal(synthesisCalls.length,20);
    });
  } finally { await mf.dispose(); assert.ok(resolve(persist).startsWith(resolve(tmpdir())+sep+'pi-workbook-graph-')); await rm(persist,{recursive:true,force:true}); }
});
