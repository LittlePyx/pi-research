import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { workspaceFetch } from '../lib/workspace-request.ts';
import { demoResponse } from '../lib/demo-workspace.mjs';

test('demo transport is closed to real network, including unknown operations and secrets', async()=>{
  const original=globalThis.fetch;const originalWindow=globalThis.window;let calls=0;
  globalThis.fetch=async()=>{calls++;return new Response('{}');};globalThis.window={location:{pathname:'/demo/'}};
  try {
    for(const path of ['/api/ask','/api/model-settings','/api/email-subscription','/api/spaces','/api/new-endpoint','https://other.invalid/api/ask']) {
      const result=await workspaceFetch(path,{method:'POST',body:JSON.stringify({apiKey:'not-a-real-key',spaceId:'demo-mathematics'})});assert.equal(result.status,403);
    }
    assert.equal((await workspaceFetch('/api/spaces')).status,200);assert.equal(calls,0);
    const c=new AbortController();c.abort();await assert.rejects(workspaceFetch('/api/spaces',{signal:c.signal}),{name:'AbortError'});
    globalThis.window.location.pathname='/';await workspaceFetch('/api/spaces');assert.equal(calls,1);
  } finally {globalThis.fetch=original;if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;}
});
test('demo notes are per-space and model analysis cannot be reported as successful',async()=>{
  const patch=(spaceId,note,analyze=false)=>demoResponse('/api/library',{method:'PATCH',body:JSON.stringify({spaceId,paperId:'kls-localization',status:'reading',note,analyze})});
  assert.equal((await patch('demo-mathematics','sample note')).status,200);
  const memory=await (await demoResponse('/api/research-memory?spaceId=demo-mathematics')).json();assert.ok(memory.items.some(p=>p.note==='sample note'));
  assert.equal((await patch('demo-information','should not cross spaces')).status,403);
  assert.equal((await patch('demo-mathematics','should not analyze',true)).status,403);
  await patch('demo-mathematics','');
  const cleared=await (await demoResponse('/api/research-memory?spaceId=demo-mathematics')).json();assert.ok(!cleared.items.some(p=>p.paperId==='kls-localization'));
});
test('all client API callers retain the explicit demo boundary',async()=>{
  const files=['../app/research-app.tsx',...(await readdir(new URL('../app/components/',import.meta.url))).filter(f=>f.endsWith('.tsx')).map(f=>'../app/components/'+f)];
  for(const file of files){const source=await readFile(new URL(file,import.meta.url),'utf8');if(/\bfetch\(/.test(source))assert.match(source,/import \{ workspaceFetch as fetch \}/,file);assert.doesNotMatch(source,/globalThis\.fetch\(|window\.fetch\(|sendBeacon\(|new XMLHttpRequest/);}
});

test('mathematics demo connects the same papers across reading, route, comparison and learning', async()=>{
  const spaceId='demo-mathematics';
  const get=async path=>(await demoResponse(path+'?spaceId='+spaceId)).json();
  const monitor=(await get('/api/monitor')).monitor;
  assert.deepEqual(monitor.papers.map(p=>p.id),['kls-localization','eldan-thin-shell']);
  assert.equal(monitor.scannedCount,0);
  const map=await (await demoResponse('/api/research-map',{method:'POST',body:JSON.stringify({spaceId,action:'read'})})).json();
  assert.equal(map.tracks[0].confirmedEvidenceCount,0);
  const learning=await get('/api/learning-path');
  assert.equal(learning.path.targetTrackId,map.tracks[0].id);
  assert.deepEqual(learning.path.steps[1].resources.map(p=>p.canonicalId),['eldan-thin-shell']);
  assert.equal(learning.path.completedSteps,1);
  const workbook=(await get('/api/research-workbook')).workbook;
  assert.deepEqual(workbook.sources.map(p=>p.id),monitor.papers.map(p=>p.id));
  assert.ok(workbook.content.dimensions[0].cells.every(c=>c.status==='supported'&&c.quote));
  assert.ok(workbook.content.dimensions[1].cells.every(c=>c.status==='missing'&&!c.quote));
  assert.equal(workbook.artifact.revision,1);
  const client=await readFile(new URL('../app/research-app.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(client,/Pi 策展代表作|让 Pi 解释位置/);
  assert.match(client,/pi-today-legacy-brief/);
  assert.match(client,/演示样例 · 未执行扫描/);
});

test('all demo records link to the same editions from the library and brief, with no invented dates', async()=>{
  const byId=new Map();
  for(const spaceId of ['demo-mathematics','demo-information']) {
    const {monitor}=await (await demoResponse('/api/monitor?spaceId='+spaceId)).json();
    const {brief}=await (await demoResponse('/api/task-brief?spaceId='+spaceId)).json();
    for(const paper of monitor.historyPapers) {
      assert.equal(new URL(paper.url).protocol,'https:',paper.id);
      if(paper.doi)assert.equal(paper.url,'https://doi.org/'+paper.doi);
      if(paper.preprintUrl)assert.match(paper.preprintPublishedAt,/^\d{4}-\d\d-\d\d$/);
      const record=brief.records.find(r=>r.paperId===paper.id);
      for(const field of ['venue','url','doi','publishedAt','journalDoi','journalPublishedOnline','preprintUrl','preprintPublishedAt']){
        assert.equal(record[field],paper[field],paper.id+' '+field);
      }
      byId.set(paper.id,paper);
    }
  }
  assert.equal(byId.size,30);
  const chen=byId.get('chen-kls');
  assert.equal(chen.journalDoi,'10.1007/s00039-021-00558-4');
  assert.equal(chen.publishedAt,'2021-03-24');
  assert.equal(chen.preprintPublishedAt,'2020-11-27');
  assert.equal(byId.get('shannon-fidelity').publishedAt,'1959');
  assert.equal(byId.get('cheeger-laplacian').publishedAt,'1970');
  assert.equal(byId.get('wyner-ziv').publishedAt,'1976-01');
  assert.equal(byId.get('wyner-ziv').doi,'10.1109/tit.1976.1055508');
  assert.equal(byId.get('gaussian-memory').journalDoi,null);
});

test('every demo paper has a sourced reading summary without pretending it is abstract evidence', async()=>{
  for(const spaceId of ['demo-mathematics','demo-information']) {
    const {monitor}=await (await demoResponse(`/api/monitor?spaceId=${spaceId}`)).json();
    for(const paper of monitor.historyPapers) {
      const result=await demoResponse(`/api/paper-reading?spaceId=${spaceId}&paperId=${paper.id}`);
      assert.equal(result.status,200);const data=await result.json();
      assert.equal(data.paper.abstractText,'');assert.ok(data.paper.readingSummary.zh.length>30);assert.ok(data.paper.readingSummary.en.length>30);
      assert.equal(new URL(data.paper.readingSummary.sourceUrl).protocol,'https:');
      assert.ok(['overview','abstract-summary'].includes(data.paper.readingSummary.kind));assert.equal(data.recovery,undefined);
    }
  }
  assert.equal((await demoResponse('/api/paper-reading?spaceId=demo-information&paperId=kls-localization')).status,404);
  assert.equal((await demoResponse('/api/paper-reading?spaceId=demo-mathematics&paperId=unknown')).status,404);
  assert.equal((await demoResponse('/api/paper-reading',{method:'POST',body:JSON.stringify({spaceId:'demo-mathematics',paperId:'kls-localization'})})).status,403);
});

test('demo history is coherent, editable and resettable without background work', async()=>{
  const {learningFixture}=await import('../lib/demo-workspace.mjs');
  for(const spaceId of ['demo-mathematics','demo-information']) {
    const initial=learningFixture(spaceId);
    assert.equal(initial.monitor.historyPapers.length,15);
    assert.equal(initial.monitor.historyPapers.filter(p=>p.readingNote).length,4);
    assert.ok(initial.monitor.historyPapers.some(p=>p.readingStatus==='read'));
    assert.ok(initial.monitor.historyPapers.some(p=>p.readingStatus==='reading'));
    assert.ok(initial.monitor.historyPapers.some(p=>p.readingStatus==='queued'));
    assert.equal(initial.monitor.historyPapers.filter(p=>p.qualityStage==='recommended').length,2);
    const path=initial.learning.path;
    const update=(stepId,completed)=>demoResponse('/api/learning-path',{method:'PATCH',body:JSON.stringify({spaceId,pathId:path.id,stepId,completed})});
    assert.equal((await update(path.steps[4].id,true)).status,403);
    const result=await (await update(path.steps[1].id,true)).json();assert.equal(result.path.completedSteps,2);assert.equal(result.path.steps[2].status,'active');
    await update(path.steps[1].id,false);
    assert.equal(learningFixture(spaceId).learning.path.completedSteps,1);
    const {workbook}=await (await demoResponse(`/api/research-workbook?spaceId=${spaceId}`)).json();
    assert.ok(workbook.artifact.value.decision.includes('示例'));
    assert.equal(workbook.content.task.steps.length,3);
    assert.ok(workbook.content.dimensions[0].cells.every(c=>workbook.sources.find(s=>s.id===c.paperId).abstractText.includes(c.quote)));
  }
});
test('demo preference controls persist locally and reject cross-space or explicit evidence changes',async()=>{
 const {demoResponse}=await import('../lib/demo-workspace.mjs?preference-controls');
 const patch=(spaceId,signalId,active)=>demoResponse('/api/preference-signals',{method:'PATCH',body:JSON.stringify({spaceId,signalId,active})});
 const get=async()=> (await (await demoResponse('/api/monitor?spaceId=demo-mathematics')).json()).monitor.preferenceSignals;
 assert.equal((await get()).length,3);
 assert.equal((await patch('demo-information','demo-mathematics-method-interest',false)).status,404);
 assert.equal((await patch('demo-mathematics','demo-mathematics-scope',false)).status,409);
 assert.equal((await patch('demo-mathematics','demo-mathematics-method-interest',false)).status,200);
 assert.equal((await get()).length,2);
 assert.equal((await patch('demo-mathematics','demo-mathematics-method-interest',true)).status,200);
 assert.equal((await get()).length,3);
 assert.equal((await patch('demo-mathematics','demo-mathematics-method-interest','false')).status,400);
});
test('demo insights match original notes and disappear after edits',async()=>{
 const {DEMO_NOTES}=await import('../lib/demo-history.mjs');
 for(const spaceId of ['demo-mathematics','demo-information']) {
  const fixture=(await import('../lib/demo-workspace.mjs')).learningFixture(spaceId);
  const ids=fixture.monitor.historyPapers.filter(p=>DEMO_NOTES[p.id]).map(p=>p.id);
  const patch=(paperId,note)=>demoResponse('/api/library',{method:'PATCH',body:JSON.stringify({spaceId,paperId,note})});
  for(const id of ids) await patch(id,DEMO_NOTES[id].note);
  const read=async()=> (await (await demoResponse(`/api/research-memory?spaceId=${spaceId}`)).json()).items;
  const items=await read();assert.equal(items.length,4);
  for(const item of items) {assert.equal(item.status,'ready');assert.equal(item.demoExample,true);assert.ok(item.takeawayZh&&item.takeawayEn&&item.methodsZh.length&&item.questionsZh.length);assert.equal(item.note,DEMO_NOTES[item.paperId].note);}
  const id=ids[0];await patch(id,'changed original');const stale=(await read()).find(p=>p.paperId===id);assert.equal(stale.status,'stale');assert.equal(stale.takeawayZh,'');assert.deepEqual(stale.questionsZh,[]);assert.equal(stale.demoExample,false);
  await patch(id,DEMO_NOTES[id].note);assert.equal((await read()).find(p=>p.paperId===id).status,'ready');
  const q=encodeURIComponent(items[0].methodsZh[0]);const searched=await (await demoResponse(`/api/research-memory?spaceId=${spaceId}&q=${q}`)).json();assert.ok(searched.items.some(p=>p.paperId===items[0].paperId));
 }
});
test('demo feedback updates explicit interests without inventing route evidence',async()=>{
 const spaceId='demo-mathematics',paperId='eldan-thin-shell';
 const send=(body)=>demoResponse('/api/feedback',{method:'POST',body:JSON.stringify({spaceId,paperId,kind:'relevant',value:true,...body})});
 const read=async()=> (await (await demoResponse(`/api/monitor?spaceId=${spaceId}`)).json()).monitor;
 assert.equal((await send({spaceId:'demo-information',reasonCode:'method_fit'})).status,404);
 assert.equal((await send({reasonCode:'topic_drift'})).status,400);
 const ok=await (await send({reasonCode:'method_fit',note:'测试方法兴趣'})).json();assert.equal(ok.ok,true);assert.equal(ok.routeEvidence,null);
 let monitor=await read();let signal=monitor.preferenceSignals.find(s=>s.id===`${spaceId}:feedback:${paperId}`);assert.equal(signal.layer,'explicit');assert.equal(signal.kind,'method');assert.match(signal.evidence,/测试方法兴趣/);assert.equal(monitor.historyPapers.find(p=>p.id===paperId).feedback,'relevant');
 await send({kind:'not_relevant',reasonCode:'duplicate_known'});monitor=await read();signal=monitor.preferenceSignals.find(s=>s.id===`${spaceId}:feedback:${paperId}`);assert.equal(signal.kind,'mastery');assert.equal(monitor.preferenceSignals.filter(s=>s.id===signal.id).length,1);
 await send({kind:'not_relevant',value:false});monitor=await read();assert.ok(!monitor.preferenceSignals.some(s=>s.id===`${spaceId}:feedback:${paperId}`));
 assert.equal((await send({reasonCode:'invented_reason'})).status,400);
});

test('changed demo notes invalidate dependent context and interests without generating new claims', async () => {
 const {demoResponse: request}=await import('../lib/demo-workspace.mjs?context-invalidation');
 for(const [spaceId,paperId,nextId] of [['demo-mathematics','kls-localization','eldan-thin-shell'],['demo-information','shannon-fidelity','lossy-finite']]) {
  const read=async()=> (await (await request('/api/monitor?spaceId='+spaceId)).json()).monitor;
  const before=await read();
  assert.equal(before.historyPapers.find(p=>p.id===nextId).demoReadingContext.paperId,paperId);
  await request('/api/library',{method:'PATCH',body:JSON.stringify({spaceId,paperId,note:'Different research question'})});
  const after=await read();
  assert.equal(after.historyPapers.find(p=>p.id===nextId).demoReadingContext,null);
  assert.ok(!after.preferenceSignals.some(s=>s.sourcePaperIds?.includes(paperId)));
  assert.equal((await request('/api/preference-signals',{method:'PATCH',body:JSON.stringify({spaceId,signalId:spaceId+'-question-interest',active:true})})).status,409);
 }
});
