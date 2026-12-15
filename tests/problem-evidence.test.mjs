import {readingSelectionCriteria} from "../lib/scope-citations.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";
import {pendingProblemReference,problemEvidenceTargets,problemEvidenceDecision,problemRequirements,problemBinding,VERIFIED_PROBLEM_SQL} from "../lib/problem-evidence.ts";

const goal={id:"goal",trackId:"entry-track",question:"Require an exact matrix factorization."};
const input={canonicalId:"one",researchProblemId:"goal",trackId:"entry-track",recommendationTier:"must_read",proposedRecommendationTier:"must_read"};
const claim="We prove that our deterministic algorithm computes an exact matrix factorization.";
const units=[{id:"u1",text:claim}];
const evidence={criterion:1,verdict:"supported",evidenceId:"u1",quote:"an exact matrix factorization"};
const audit={problemScopeChecks:[evidence]};

function setup(t) {
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 db.exec(`CREATE TABLE research_problems(id TEXT,track_id TEXT,space_id TEXT,status TEXT,confirmed_at TEXT,question TEXT);
 CREATE TABLE research_tracks(id TEXT,space_id TEXT,monitoring_status TEXT);
 CREATE TABLE research_entry_removals(space_id TEXT,problem_id TEXT);
 INSERT INTO research_tracks VALUES('entry-track','field','active'),('idle','field','paused'),('other','away','active');
 INSERT INTO research_problems VALUES
 ('paused','entry-track','field','paused','today','Paused question'),
 ('draft','entry-track','field','active',NULL,'Unconfirmed question'),
 ('optional','entry-track','field','active','today','Prefer recent work.'),
 ('removed','entry-track','field','active','today','Removed'),
 ('disabled','idle','field','active','today','Paused track'),
 ('away','other','away','active','today','Other space question');
 INSERT INTO research_entry_removals VALUES('field','removed');`);
 let reads=0;
 const add=g=>db.prepare("INSERT INTO research_problems VALUES(?,?,'field','active','today',?)").run(g.id,g.trackId,g.question);
 add(goal);
 const store={prepare(sql){reads++;return {bind:(...args)=>({all:async()=>({results:db.prepare(sql).all(...args)})})}}};
 return {db,add,reads:()=>reads,targets:(reviews=[input],scope="Applied mathematics")=>problemEvidenceTargets(store,"field",scope,reviews)};
}

test("only proposed active goals in the same space and track reach a single batch lookup",async t=>{
 const {targets,reads}=setup(t);
 assert.equal((await targets([{...input,researchProblemId:""}])).size,0);
 assert.equal(reads(),0);
 const result=await targets([input,...["paused","draft","optional","disabled","removed","away","unknown"].map(id=>({
   ...input,canonicalId:id,researchProblemId:id,trackId:id==="away"?"other":id==="disabled"?"idle":input.trackId})),
   {...input,canonicalId:"wrong-track",trackId:"other"}]);
 assert.deepEqual([...result.keys()],["one"]);
 assert.equal(reads(),1);
 assert.deepEqual(problemRequirements(result.get("one")),{researchProblem:goal.question,problemCriteria:[{criterion:1,text:"Require an exact matrix factorization."}]});
 assert.deepEqual(problemRequirements(result.get("away")),{});
});

test("an identical verified space can supply the same proof, but a short topic cannot pass without evidence",async t=>{
 const {targets,add}=setup(t);
 const same=(await targets([input],goal.question)).get("one");
 assert.equal(same.shared,true);
 assert.deepEqual(problemRequirements(same),{});
 const verify=checks=>problemEvidenceDecision(input,same,checks,units).report.problemScopeEvidence;
 assert.equal(verify(audit).passed,false);
 assert.equal(verify({scopeChecks:[evidence]}).passed,true);
 const short={...goal,id:"s",question:"因果推断"};add(short);
 const item={...input,researchProblemId:"s"};
 const matched=(await targets([item],short.question)).get("one");
 assert.equal(matched.shared,false);
 assert.deepEqual(matched.criteria,["因果推断"]);
 assert.equal(problemEvidenceDecision(item,matched,{},units).report.problemScopeEvidence.passed,false);
 assert.deepEqual(evidenceCriteria("因果推断"),[]);
 assert.deepEqual(evidenceCriteria("优先考虑公开数据。",true),[]);
});

test("unsupported proposals lose problem-specific fields and priority, never a verified space recommendation",async t=>{
 const target=(await setup(t).targets()).get("one");
 const draft={...input,problemFitScore:99,researchDecisionZh:"决定",researchProblemImpactEn:"Impact",recommended:true};
 const clean=problemEvidenceDecision(draft,target,audit,units);
 assert.deepEqual(clean.fields,{});
 assert.equal(clean.report.problemScopeEvidence.passed,true);
 for(const checks of [null,{}, {scopeChecks:[evidence]}, {problemScopeChecks:[evidence,evidence]},
   {problemScopeChecks:[{...evidence,verdict:"unknown"}]}, {problemScopeChecks:[{...evidence,evidenceId:"other"}]},
   {problemScopeChecks:[{...evidence,quote:"A fabricated statement."}]}]){
   const {fields,report}=problemEvidenceDecision(draft,target,checks,units);
   const final={...draft,...fields};
   assert.equal(final.recommended,true);
   assert.equal(final.researchProblemId,"");assert.equal(final.trackId,"");
   assert.equal(final.problemFitScore,0);assert.equal(final.researchDecisionZh,"");
   assert.equal(final.researchProblemImpactEn,"");
   assert.equal(final.recommendationTier,"browse");assert.equal(final.proposedRecommendationTier,"browse");
   assert.equal(report.problemScopeEvidence.passed,false);
 }
 for(const review of [{...draft,researchProblemId:"another"},{...draft,trackId:"other"}])
   assert.equal(problemEvidenceDecision(review,target,audit,units).report.problemScopeEvidence.passed,false);
 assert.equal(problemEvidenceDecision(draft,target,audit,[{id:"u1",text:"Another paper."}]).report.problemScopeEvidence.passed,false);
});

test("filter by the current question before the list limit and reject stale or incomplete reports",async t=>{
 const {targets,db}=setup(t);
 const target=(await targets()).get("one");
 const report={...problemEvidenceDecision(input,target,audit,units).report,scopeEvidence:{passed:true,criteria:[],checks:[]}};
 const exact={scopeEvidence:checkScopeEvidence(goal.question,[evidence],units)};
 const query=db.prepare("SELECT 1 FROM (SELECT ? AS verification_json) i WHERE "+VERIFIED_PROBLEM_SQL);
 const matches=async (record,question=goal)=>Boolean(query.get(typeof record==="string"?record:JSON.stringify(record),...await problemBinding(question)));
 assert.equal(await matches(report),true);
 assert.equal(await matches(exact),true);
 assert.equal(await matches(report,{...goal,id:"other"}),false);
 assert.equal(await matches(report,{...goal,trackId:"another"}),false);
 for(const record of [report,exact])assert.equal(await matches(record,{...goal,question:"Require an exact matrix factorization and linear time."}),false);
 for(const record of ["{broken",{}, {...exact,problemScopeEvidence:{passed:false}}, {scopeEvidence:{passed:true,criteria:[],checks:[]}},
   {scopeEvidence:{...exact.scopeEvidence,checks:[]}}, {...report,problemScopeEvidence:{...report.problemScopeEvidence,checks:[]}},
   {...exact,publicationHold:{reason:'withdrawal'}},{...report,scopeEvidence:{passed:false}},
   ...[[{}],["invalid"],[null],[{...evidence,quote:"short"}],[{...evidence,criterion:2}],[{...evidence,evidenceId:""}]]
     .map(checks=>({...report,problemScopeEvidence:{...report.problemScopeEvidence,checks}}))])
   assert.equal(await matches(record),false);
});

test("a pending review can resume before map publication, retaining the exact paper, goal and proposed track",async t=>{
 const {targets}=setup(t);
 const pending={...input,trackId:"",verificationReport:{status:"pending",...pendingProblemReference(input)}};
 const corrected={...pending,verificationReport:{status:"pending",correctionRequested:true,...pendingProblemReference(pending)}};
 for(const draft of [pending,corrected]){
   const result=await targets([draft]);
   assert.equal(result.size,1);
   assert.equal(problemEvidenceDecision(draft,result.get("one"),audit,units).report.problemScopeEvidence.passed,true);
 }
 for(const change of [{trackId:"other"},{canonicalId:"other"},{researchProblemId:"different"},
   {verificationReport:{}},{verificationReport:{...pending.verificationReport,status:"verified"}}]){
   assert.equal((await targets([{...pending,...change}])).size,0);
 }
});
test("the reader shows only located citations for the still-confirmed question and never leaks a decision report",async t=>{
 const {targets}=setup(t);
 const target=(await targets()).get("one");
 const {report}=problemEvidenceDecision(input,target,audit,units);
 const proof={...report,scopeEvidence:{passed:true,criteria:[],checks:[]}};
 const article={verificationJson:JSON.stringify(proof),verificationStatus:"verified",
   problemId:goal.id,problemTrackId:goal.trackId,problemQuestion:goal.question,
   abstractText:claim,doi:null,url:"https://example.org/article"};
 const shown=await readingSelectionCriteria(article);
 assert.equal(shown.length,1);
 assert.equal(shown[0].label,goal.question);
 assert.equal(shown[0].citations[0].quote,evidence.quote);
 assert.equal(shown[0].forQuestion,true);
 assert.equal(JSON.stringify(shown).includes("signature"),false);
 for(const update of [{problemId:"other"},{problemTrackId:null},{problemQuestion:null},{abstractText:"An updated abstract"},
     {problemQuestion:goal.question+" Add another condition."},{verificationStatus:"degraded"},
     {verificationJson:JSON.stringify({...proof,problemScopeEvidence:{...proof.problemScopeEvidence,required:2}})},
     {verificationJson:JSON.stringify({...proof,scopeEvidence:{passed:false}})},
     {verificationJson:"malformed"}])
   assert.deepEqual(await readingSelectionCriteria({...article,...update}),[]);
 const same=(await targets([input],goal.question)).get("one");
 const both=problemEvidenceDecision(input,same,{scopeChecks:[evidence]},units);
 const verificationJson=JSON.stringify({...both.report,scopeEvidence:checkScopeEvidence(goal.question,[evidence],units)});
 assert.deepEqual(await readingSelectionCriteria({...article,verificationJson}),shown);
 const detached=await readingSelectionCriteria({...article,verificationJson,problemId:null});
 assert.equal(detached.length,1);
 assert.equal(detached[0].forQuestion,undefined);
});
