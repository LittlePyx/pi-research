import assert from 'node:assert/strict';

// Exercise two views of the same paper using the in-memory research-entry fixture.
export async function checkFeedbackWithdrawal({request,insert,sql}) {
 const spaceId='entry';
 const ids=['p','q','r','x_1','xy1','z','w'].map(id=>'withdraw-'+id);
 await sql([
  ...ids.map(id=>insert('monitored_papers',{id,space_id:spaceId,canonical_id:'fixture:'+id,title:'Fixture paper '+id,authors:'Fixture',venue:'Fixture',url:'https://example.test/'+id,horizon:'years'})),
  insert('paper_reading_progress',{id:'withdraw-progress',space_id:spaceId,paper_id:ids[0],status:'reading',note:'My saved note'}),
 ]);
 const submit=(id,kind,value=true,reasonCode,note='',status=200,extra={})=>request('/api/feedback',{spaceId,paperId:'withdraw-'+id,kind,value,reasonCode,note,...extra},status);
 const inspect=async id=>{
  const paperId='withdraw-'+id;
  const [feedback,signals,reading,delivery]=await sql([
   {sql:'SELECT saved,feedback,reason_code,note FROM paper_feedback WHERE space_id=? AND paper_id=?',values:[spaceId,paperId]},
   {sql:"SELECT source_id FROM research_preference_signals WHERE space_id=? AND source_type='paper_feedback' AND active=1 AND instr(source_id,?)=1 ORDER BY source_id",values:[spaceId,paperId+':']},
   {sql:'SELECT status,note FROM paper_reading_progress WHERE space_id=? AND paper_id=?',values:[spaceId,paperId]},
   {sql:"SELECT snoozed_until FROM paper_delivery_state WHERE space_id=? AND paper_id=?",values:[spaceId,paperId]},
  ]);
  return {...feedback.results[0],signals:signals.results.map(s=>s.source_id.slice('withdraw-'.length)),reading:reading.results[0],snoozed:!!delivery.results[0]?.snoozed_until};
 };
 await submit('p','not_relevant',true,'topic_drift','Wrong population');
 await submit('p','save');
 const withdrawn=await submit('p','not_relevant',false,undefined,'',200,{withdrawal:{reasonCode:'topic_drift',note:'Wrong population'}});
 const preserved={saved:1,feedback:null,reason_code:null,note:'',signals:[],reading:{status:'reading',note:'My saved note'},snoozed:false};
 assert.deepEqual(await inspect('p'),preserved,'a separate bookmark, reading progress and notes survive');
 assert.deepEqual(withdrawn.paperState,{saved:1,feedback:null,snoozedUntil:null,readingStatus:'reading'});
 await submit('p','not_relevant',false);
 assert.deepEqual(await inspect('p'),preserved,'a repeat click is harmless');

 await submit('q','not_relevant',true,'weak_evidence');
 await submit('q','relevant',true,'solves_question','New evidence');
 const latest=await inspect('q');
 assert.deepEqual(latest.signals,['q:solves_question']);
 const conflict=await submit('q','not_relevant',false,undefined,'',409);
 assert.equal(conflict.code,'feedback_changed');
 assert.equal(conflict.paperState.feedback,'relevant');
 assert.ok(!JSON.stringify(conflict).includes('New evidence'));
 for(const withdrawal of [{reasonCode:'method_fit',note:'New evidence'},{reasonCode:'solves_question',note:'Earlier note'}]){
  await submit('q','relevant',false,undefined,'',409,{withdrawal});
  assert.deepEqual(await inspect('q'),latest,'an older receipt cannot clear a newer reason or note');
 }
 await submit('q','relevant',false,undefined,'',200,{withdrawal:{reasonCode:'solves_question',note:' New evidence '}});
 assert.equal((await inspect('q')).feedback,null);
 assert.deepEqual((await inspect('q')).signals,[]);

 await submit('r','not_relevant',true,'weak_evidence');
 await submit('r','relevant');
 assert.equal((await inspect('r')).feedback,'relevant');
 assert.deepEqual((await inspect('r')).signals,[],'changing the decision without a reason still retires the old reason');
 await submit('xy1','relevant',true,'topic_fit');
 await submit('x_1','not_relevant',true,'wrong_type');
 assert.deepEqual((await inspect('xy1')).signals,['xy1:topic_fit'],'paper ids are literal, including SQL wildcards');
 const until=(await submit('z','later')).snoozedUntil;
 assert.ok(Date.parse(until)>Date.now());
 assert.equal((await submit('z','save',false)).paperState.snoozedUntil,until);
 await submit('z','later',false);
 assert.equal((await inspect('z')).snoozed,false);
 await submit('z','later',false);
 assert.equal((await inspect('z')).snoozed,false,'cancelling twice cannot start a new snooze');

 const before=await inspect('w');
 for(const [kind,reason] of [['save','duplicate_known'],['relevant','weak_evidence'],['not_relevant','invented'],['invalid',undefined]]){
  await submit('w',kind,true,reason,'',400);
  assert.deepEqual(await inspect('w'),before);
 }
 await submit('w','not_relevant',true,'duplicate_known');
 await submit('w','not_relevant',false);
 assert.equal((await inspect('w')).reading.status,'mastered','withdrawing a decision does not edit reading progress');
}
