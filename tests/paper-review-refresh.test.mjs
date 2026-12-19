import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare} from 'miniflare';
const compiled=await build({entryPoints:['lib/paper-review-refresh.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {advanceReviewRefresh,readReviewRefresh,reviewRefreshSchema,reviewTextFields,evidenceRevision}=await import(`data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString('base64')}`);
const textFields=[...reviewTextFields.flatMap(f=>[f+'_zh',f+'_en']),'research_questions_zh','research_questions_en'];
async function fixture(run){
 const mf=new Miniflare({host:'127.0.0.1',cf:false,modules:true,d1Databases:['DB'],script:'export default {fetch(){return new Response("QA")}}'});
 try{
  const db=await mf.getD1Database('DB');
  await db.batch([db.prepare(reviewRefreshSchema),db.prepare(`CREATE TABLE paper_insights(space_id TEXT,paper_id TEXT,abstract_text TEXT,${textFields.map(f=>f+" TEXT DEFAULT 'Original evidence-grounded draft'").join(',')},verification_json TEXT DEFAULT '{}',verification_status TEXT DEFAULT 'verified',verification_coverage_score INTEGER DEFAULT 95,analysis_source TEXT DEFAULT 'deepseek',llm_recommended INTEGER DEFAULT 1,updated_at TEXT,reading_note TEXT DEFAULT 'User note',reading_status TEXT DEFAULT 'reading',quality_score INTEGER DEFAULT 88,PRIMARY KEY(space_id,paper_id))`)]);
  await db.prepare("CREATE TABLE monitored_papers (space_id TEXT, id TEXT, title TEXT)").run();
  await db.prepare("INSERT INTO monitored_papers VALUES ('s','p','An observation')").run();
  await db.prepare("CREATE TABLE paper_abstract_recovery (space_id TEXT, paper_id TEXT, status TEXT, source_url TEXT)").run();
  await db.prepare('INSERT INTO paper_insights(space_id,paper_id,abstract_text) VALUES (?,?,?)').bind('s','p','An independently identified source abstract. '.repeat(20)).run();
  await run(db);
 }finally{await mf.dispose()}
}
function result(){
 const r={recommended:true,verificationStatus:'revised',verificationCoverageScore:95,verificationRetryable:false,verificationReport:{status:'revised'}};
 for(const f of textFields)r[f.replace(/_([a-z])/g,(_,c)=>c.toUpperCase())]=f.startsWith('research_questions')?['Question one?','Question two?']:'Corrected scope, grounded in the full abstract.';
 return r;
}
test('review notice needs a changed abstract or an outstanding review for the current evidence',()=>fixture(async db=>{
 const state=()=>readReviewRefresh(db,'s','p');
 const initial=await state();
 assert.equal(initial.eligible,true);
 assert.equal(initial.needsRefresh,false);
 await db.prepare("INSERT INTO paper_abstract_recovery VALUES ('s','p','related_version','https://example.test/paper')").run();
 assert.equal((await state()).needsRefresh,false);
 await db.prepare("UPDATE paper_abstract_recovery SET status='found'").run();
 assert.equal((await state()).needsRefresh,true);
 await advanceReviewRefresh(db,'s','p',async()=>result());
 assert.equal((await state()).needsRefresh,false);
 const original=(await db.prepare('SELECT abstract_text FROM paper_insights').first()).abstract_text;
 const revised=original.replace('identified','documented');
 assert.equal(revised.length,original.length);
 assert.notEqual(await evidenceRevision(revised),await evidenceRevision(original));
 await db.prepare('UPDATE paper_insights SET abstract_text=?').bind(revised).run();
 assert.equal((await state()).needsRefresh,true);
}));
test('verified refresh replaces explanation fields atomically, preserves user state, and does not repeat on retry',()=>fixture(async db=>{
 let calls=0;
 const audit=async()=>{calls++;return result()};
 assert.equal((await advanceReviewRefresh(db,'s','p',audit)).status,'ready');
 const row=await db.prepare('SELECT * FROM paper_insights').first();
 assert.match(row.limitations_zh,/Corrected scope/);
 assert.equal(row.reading_note,'User note');assert.equal(row.reading_status,'reading');assert.equal(row.quality_score,88);
 assert.equal((await advanceReviewRefresh(db,'s','p',audit)).status,'ready');assert.equal(calls,1);
 assert.equal((await readReviewRefresh(db,'another','p')).eligible,false);
}));
test('parallel requests share a lease and only one calls the model',()=>fixture(async db=>{
 let start,finish;const started=new Promise(r=>start=r),wait=new Promise(r=>finish=r);let calls=0;
 const first=advanceReviewRefresh(db,'s','p',async()=>{calls++;start();await wait;return result()});await started;
 const second=await advanceReviewRefresh(db,'s','p',async()=>{calls++;return result()});
 assert.equal(second.busy,true);finish();await first;assert.equal(calls,1);
}));
test('correction checkpoint survives transport failure without repeating its completed audit',()=>fixture(async db=>{
 let initial=0,correction=0;
 assert.equal((await advanceReviewRefresh(db,'s','p',async()=>{initial++;return {...result(),verificationStatus:'pending',verificationRetryable:true,verificationReport:{correctionRequested:true,audit:{verdict:'revise'}}}})).status,'correction');
 await assert.rejects(advanceReviewRefresh(db,'s','p',async draft=>{assert.ok(draft.verificationReport.correctionRequested);correction++;throw Error('timeout')}));
 assert.equal((await db.prepare('SELECT limitations_zh FROM paper_insights').first()).limitations_zh,'Original evidence-grounded draft');
 await advanceReviewRefresh(db,'s','p',async()=>{throw Error('must respect retry time')});
 await db.prepare('UPDATE paper_review_refresh SET retry_at=0').run();
 assert.equal((await advanceReviewRefresh(db,'s','p',async draft=>{assert.ok(draft.verificationReport.correctionRequested);correction++;return result()})).status,'ready');
 assert.equal(initial,1);assert.equal(correction,2);
}));
test('failed content verification retains the original review',()=>fixture(async db=>{
 await assert.rejects(advanceReviewRefresh(db,'s','p',async()=>({...result(),recommended:false,verificationStatus:'degraded'})),/verification_failed/);
 assert.equal((await db.prepare('SELECT limitations_zh FROM paper_insights').first()).limitations_zh,'Original evidence-grounded draft');
}));
test('a changed abstract or newer review cannot be overwritten by late model output',async()=>{
 for(const field of ['abstract_text','limitations_zh'])await fixture(async db=>{
  await assert.rejects(advanceReviewRefresh(db,'s','p',async()=>{await db.prepare(`UPDATE paper_insights SET ${field}=?`).bind('New concurrent content. '.repeat(30)).run();return result()}),/source_changed/);
  assert.match((await db.prepare(`SELECT ${field} FROM paper_insights`).first())[field],/New concurrent content/);
 });
});
test('a failed publication reuses the already verified checkpoint without paying for another audit',()=>fixture(async db=>{
 let fail=true,calls=0;
 const flaky={prepare:(...args)=>db.prepare(...args),batch:async statements=>{if(fail){fail=false;throw Error('temporary write failure')}return db.batch(statements)}};
 await assert.rejects(advanceReviewRefresh(flaky,'s','p',async()=>{calls++;return result()}),/temporary write failure/);
 await db.prepare('UPDATE paper_review_refresh SET retry_at=0').run();
 assert.equal((await advanceReviewRefresh(flaky,'s','p',async()=>{calls++;return result()})).status,'ready');
 assert.equal(calls,1);
}));

test('re-review refuses a saved placeholder or a missing formula before calling the model',()=>fixture(async db=>{
 let called=0;
 for(const suffix of ['The abstract is missing.', 'For ⟦…⟧ under these assumptions.','Smith et al. (p. 4; see the Perspective by Jones) report this result.']){
  await db.prepare("UPDATE paper_insights SET abstract_text=?").bind('Source description. '.repeat(27)+suffix).run();
  assert.equal((await readReviewRefresh(db,'s','p')).eligible,false);
  await assert.rejects(advanceReviewRefresh(db,'s','p',async()=>{called++;return result()}),/unavailable/);
 }
 assert.equal(called,0);
}));

test('explicit notices prevent refresh and a title change during an audit cannot publish an old result',()=>fixture(async db=>{
 let calls=0;
 const check=async()=>{
  assert.equal((await readReviewRefresh(db,'s','p')).eligible,false);
  await assert.rejects(advanceReviewRefresh(db,'s','p',async()=>{calls++;return result()}),/unavailable/);
 };
 await db.prepare("UPDATE monitored_papers SET title='[Withdrawn] An observation'").run();
 await check();
 await db.prepare("UPDATE monitored_papers SET title='An observation'").run();
 await db.prepare("UPDATE paper_insights SET verification_json=?").bind(JSON.stringify({publicationHold:{reason:'retraction'}})).run();
 await check();assert.equal(calls,0);
 await db.prepare("UPDATE paper_insights SET verification_json='{}'").run();
 assert.equal((await readReviewRefresh(db,'s','p')).eligible,true);
 await assert.rejects(advanceReviewRefresh(db,'s','p',async()=>{
  await db.prepare("UPDATE monitored_papers SET title='Retraction notice: An observation'").run();
  return result();
 }),/source_changed/);
 await check();assert.equal(calls,0);
 const saved=await db.prepare('SELECT summary_en,reading_note FROM paper_insights').first();
 assert.equal(saved.summary_en,'Original evidence-grounded draft');
 assert.equal(saved.reading_note,'User note');
}));
