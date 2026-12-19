import {REVIEW_SOURCES_SQL} from "../lib/current-problem-evidence.ts";
import {currentQuestionCriteria,prepareQuestion,readingSelectionCriteria} from "../lib/scope-citations.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {checkScopeEvidence, evidenceCriteria} from "../lib/recommendation-scope.ts";
import {pendingProblemReference,problemEvidenceTargets,problemEvidenceDecision,problemRequirements,problemSignature,problemBinding,VERIFIED_PROBLEM_SQL} from "../lib/problem-evidence.ts";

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

test("only an approved check anchored to the same stored passage and publication survives a replay",async t=>{
 const {targets}=setup(t);
 const target=(await targets()).get("one");
 const canonicalId="arxiv:2305.02535",url="https://arxiv.org/abs/2305.02535",bodyUrl=url.replace("/abs/","/html/");
 const body={id:"body:1",text:claim,sourceUrl:bodyUrl+"#Thm1"};
 const passage={canonicalId,title:"A synthetic example",url:bodyUrl,status:"ready",units:[body]};
 const reviewSources=JSON.stringify([passage]);
 const checks=[{...evidence,evidenceId:body.id}];
 const {report}=problemEvidenceDecision(input,target,{problemScopeChecks:checks},[body]);
 assert.equal(report.problemScopeEvidence.passed,true);
 const history={...report,scopeEvidence:{passed:true,criteria:[],checks:[]}};
 const article={canonicalId,title:passage.title,verificationJson:JSON.stringify(history),verificationStatus:"verified",reviewSources,
   problemId:goal.id,problemTrackId:goal.trackId,problemQuestion:goal.question,
   abstractText:"We study the performance of numerical algorithms on a set of standard test problems.",doi:null,url};
 const current=await readingSelectionCriteria(article);
 assert.equal(current.length,1);
 assert.equal(current[0].citations[0].sourceUrl,body.sourceUrl);
 assert.equal(current[0].forQuestion,true);
 const alter=patch=>({verificationJson:JSON.stringify({...history,problemScopeEvidence:{
    ...report.problemScopeEvidence,checks:[{...report.problemScopeEvidence.checks[0],...patch}]
 }})});
 for(const update of [
   {reviewSources:null},{reviewSources:"{"},{title:"An adjacent result"},{reviewSources:JSON.stringify([passage,passage])},{canonicalId:"arxiv:2305.02536"},{url:"https://arxiv.org/abs/2305.02536"},
   {reviewSources:JSON.stringify([{...passage,status:"unavailable"}])},
   ...[{sourceUrl:bodyUrl+"#Thm2"},{id:"body:2"},{text:claim.replace("exact","approximate")}]
    .map(patch=>({reviewSources:JSON.stringify([{...passage,units:[{...body,...patch}]}])})),
   alter({context:"Wrong context: "+evidence.quote}),alter({sourceUrl:undefined}),alter({verdict:"contradicted"}),alter({additionalEvidence:[{quote:evidence.quote,evidenceId:"body:3"}]}),
   {title:"Retraction: A synthetic example"},{verificationJson:JSON.stringify({...history,publicationHold:true})}
 ]) assert.deepEqual(await readingSelectionCriteria({...article,...update}),[]);
});

test("a historical detection label cannot survive contradictory results in the cited sentence",async()=>{
 const question='Only include studies that detect Echo-Ridge correlations in observations.';
 const signature=await problemSignature({...goal,question});
 const questionCriteria=evidenceCriteria(question,true);
 const quote='Echo–Ridge correlations';
 const checks=questionCriteria.map((_,i)=>({criterion:i+1,evidenceId:"fixture:1",quote}));
 const study={verificationStatus:'verified',canonicalId:'fixture',doi:null,url:'https://example.org/paper',
   problemId:goal.id,problemTrackId:goal.trackId,problemQuestion:question};
 for(const shared of [false,true]){
   const old={scopeEvidence:{passed:true,criteria:shared?questionCriteria:["Observation results"],checks},
     problemScopeEvidence:{passed:true,signature,required:checks.length,shared,checks}};
   const verificationJson=JSON.stringify(old);
   const current=abstractText=>readingSelectionCriteria({...study,verificationJson,abstractText});
   const supported=await current("We detected significant Echo–Ridge correlations in the joint sample.");
   const rejected=await current("We found strong evidence for a common noise signal in the sensor array. However, no significant evidence of the Echo–Ridge correlations was found.");
   assert.equal(supported.filter(c=>c.forQuestion).length,questionCriteria.length);
   assert.equal(rejected.filter(c=>c.forQuestion).length,0);
   assert.equal(rejected.length,shared?0:1);
   if (shared) {
     const legacy=JSON.stringify({scopeEvidence:old.scopeEvidence});
     const read=abstractText=>readingSelectionCriteria({...study,verificationJson:legacy,abstractText});
     const ambiguous="We found no evidence for Echo–Ridge correlations in the joint sample.";
     assert.deepEqual(await read(ambiguous),[]);
     // If the saved criteria were shared, pausing or changing the question
     // must not bring back the same failed claim under a different heading.
     for(const record of [legacy,verificationJson]){
       for(const detached of [{problemId:null},{problemTrackId:null},{problemQuestion:'A different question.'}]){
         const see=abstractText=>readingSelectionCriteria({...study,...detached,previouslyLinked:1,verificationJson:record,abstractText});
         assert.deepEqual(await see(ambiguous),[]);
         const saved=await see("We detected significant Echo–Ridge correlations in the joint sample.");
         assert.equal(saved.length,1);
         assert.equal(saved[0].forQuestion,undefined);
       }
     }
     const spaceOnly=await read("We detected significant Echo–Ridge correlations in the joint sample.");
     assert.equal(spaceOnly.length,1);
     assert.equal(spaceOnly[0].forQuestion,undefined,'an old report cannot create a new question-specific assessment');
   }
 }
});

test("the evidence reader joins the original assessment with its own space and job only for body extracts",t=>{
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 db.exec(`CREATE TABLE paper_insights(space_id,paper_id,verification_json);
 CREATE TABLE recommendation_audit_events(id,space_id,paper_id,verification_json,recommended,scan_job_id,reviewed_at);
 CREATE TABLE monitor_scan_jobs(id,space_id,work_queue_json);`);
 const body=JSON.stringify({checks:[{evidenceId:"body:1"}]});
 const source=JSON.stringify([{title:"Passage retained"}]);
 const queue=JSON.stringify({scopeSources:JSON.parse(source),privateField:"must not be selected"});
 db.prepare("INSERT INTO paper_insights VALUES('s','p',?)").run(body);
 const read=()=>db.prepare("SELECT "+REVIEW_SOURCES_SQL+" AS sources FROM paper_insights i").get().sources;
 const job=db.prepare("INSERT INTO monitor_scan_jobs VALUES(?,?,?)");
 const save=db.prepare("INSERT INTO recommendation_audit_events VALUES(?,?,?,?,?,?,?)");
 job.run("other","s",queue);
 job.run("cross","another",queue);
 job.run("partial","s","{");
 job.run("original","s",queue);
 save.run("1","s","different",body,1,"other",4);
 save.run("2","s","p",body,0,"other",5);
 save.run("3","another","p",body,1,"cross",6);
 save.run("4","s","p",body,1,"cross",7);
 save.run("5","s","p",body+" ",1,"other",8);
 assert.equal(read(),null);
 save.run("6","s","p",body,1,"partial",1);
 assert.equal(read(),null);
 save.run("7","s","p",body,1,"original",3);
 assert.equal(read(),source);
 const onlyAbstract=JSON.stringify({checks:[{evidenceId:"abstract-1"}]});
 db.prepare("UPDATE paper_insights SET verification_json=?").run(onlyAbstract);
 save.run("8","s","p",onlyAbstract,1,"original",9);
 assert.equal(read(),null);
});


test("reuse only the requested conditions while alternating citations, observations and scopes",async()=>{
 const positive='Only include studies that detect Echo-Ridge correlations in observations.';
 const negative='Only include studies reporting a non-detection of Echo-Ridge correlations.';
 const hit="We detected significant Echo–Ridge correlations in the joint sample.";
 const miss="We found no evidence for Echo–Ridge correlations in the joint sample.";
 const sample={verificationStatus:'verified',canonicalId:'fixture',doi:null,url:'https://example.org/paper',title:'Echo–Ridge correlations in the joint sample'};
 const conditions=await Promise.all([positive,negative].map(async question=>{
   const plan=prepareQuestion(question);
   const signature=await problemSignature({...goal,question});
   const checks=plan.criteria.map((_,k)=>({criterion:k+1,evidenceId:'fixture:1',quote:'Echo–Ridge correlations'}));
   const verificationJson=JSON.stringify({scopeEvidence:{passed:true,criteria:plan.criteria,checks},
       problemScopeEvidence:{passed:true,signature,required:checks.length,shared:true,checks}});
   return {plan,signature,verificationJson};
 }));
 for(const i of [0,1,1,0]){
   const {plan,signature,verificationJson}=conditions[i];
   const other=conditions[1-i];
   const check=(abstractText,extra={})=>currentQuestionCriteria({...sample,abstractText,verificationJson,...extra},plan,signature);
   const good=i?miss:hit;
   const valid=check(good);
   assert.equal(valid?.criteria.length,1,plan.scope);
   valid.criteria[0].label='changed by a consumer';
   valid.criteria[0].citations.length=0;
   assert.equal(check(i?hit:miss),undefined,plan.scope);
   assert.equal(check(good,{canonicalId:'different'}),undefined);
   assert.equal(check(good,{verificationJson:other.verificationJson}),undefined);
   assert.equal(check(good,{verificationStatus:'degraded'}),undefined);
   assert.equal(check(good,{title:'Retraction: Echo–Ridge correlations in the joint sample'}),undefined);
   const again=check(good);
   assert.equal(again.criteria[0].label,plan.criteria[0]);
   assert.equal(again.criteria[0].citations[0].quote,'Echo–Ridge correlations');
 }
});
