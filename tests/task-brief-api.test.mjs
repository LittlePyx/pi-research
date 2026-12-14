import test from 'node:test';
import assert from 'node:assert/strict';
import {glob,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
test('task briefs retain independent immutable evidence, retry safely and isolate owners',{timeout:60000},async()=>{
 const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
 for await(const p of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+p});
 const bundled=await build({entryPoints:[fileURLToPath(new URL('../lib/task-brief.ts',import.meta.url))],
   bundle:true,format:'esm',platform:'neutral',write:false});
 const captureCode=bundled.outputFiles[0].text;
 const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,modules:[{type:'ESModule',path:root+'task-brief-fixture.js',contents:`import app from './index.js';import {prepareTaskBriefCapture} from './capture-fixture.js';export default{async fetch(r,e,c){const path=new URL(r.url).pathname;if(path==='/fixture')return Response.json(await e.DB.batch((await r.json()).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[])))));if(path==='/capture'){const b=await r.json();const s=await prepareTaskBriefCapture(e.DB,b.spaceId,b.jobId,'Fixture field',b.summary,b.candidates,b.reviews,b.selected);if(!s)return Response.json({captured:false});try{return Response.json(await e.DB.batch([...(b.before||[]).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[]))),s]))}catch{return Response.json({error:'batch rejected'},{status:500})}}return app.fetch(r,e,c)}}`},{type:'ESModule',path:root+'capture-fixture.js',contents:captureCode},...modules],outboundService:()=>{throw Error('Capturing a brief must not call a model')}});
 const call=(path,body,owner='task-brief-fixture-owner')=>mf.dispatchFetch('http://localhost'+path,{method:body?'POST':'GET',headers:{cookie:`pi_anonymous_workspace=${owner}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const sql=async items=>{const r=await call('/fixture',items);assert.equal(r.status,200,await r.clone().text());return r.json()};
 const insert=(table,values)=>({sql:`INSERT INTO ${table} (${Object.keys(values).join(',')}) VALUES (${Object.keys(values).map(()=>'?').join(',')})`,values:Object.values(values)});
 const candidate={canonicalId:'fixture:paper',title:'Memoryless source coding',authors:'Fixture',venue:'Fixture',doi:'10.fixture/p',url:'https://example.test/p',publishedAt:'2020-01-01',abstractText:'The theorem assumes an independent memoryless source.',source:'crossref',horizon:'years',provenance:[{sourceKey:'problem',channel:'topic',queryText:'finite blocklength source coding'}]};
 const review={canonicalId:candidate.canonicalId,isPaper:true,recommended:true,verificationStatus:'verified',verificationCoverageScore:100,screeningReason:'Confirmed',researchProblemId:'problem-frozen',summaryZh:'原始解读',summaryEn:'Original analysis',contributionZh:'原始发现',contributionEn:'Original finding',whyReadZh:'原始理由',whyReadEn:'Original rationale',readingFocusZh:'核对源条件',readingFocusEn:'Check source assumptions',limitationsZh:'独立无记忆假设',limitationsEn:'Independent memoryless assumption'};
 const summary={briefDate:'2026-10-13',status:'ready',headlineZh:'本轮发现',headlineEn:'This run',overviewZh:'本轮核对了无记忆源设置。',overviewEn:'This run checked the memoryless setting.',signalsZh:['冻结的关注点'],signalsEn:['Frozen finding'],readingPlanZh:['核对假设'],readingPlanEn:['Check assumptions'],metrics:{scanned:2,reviewed:1,recommended:1},model:'evidence-summary'};
 const input={spaceId:'s',jobId:'old',summary,candidates:[candidate],reviews:[review],selected:[candidate.canonicalId]};
 const get=async query=>{const r=await call('/api/task-brief?spaceId=s&'+query);assert.equal(r.status,200,await r.clone().text());return (await r.json()).brief};
 try{
  await call('/api/task-brief?spaceId=s');
  const migration=await readFile(new URL('../drizzle/0070_task_brief_snapshots.sql',import.meta.url),'utf8');await sql(migration.split('--> statement-breakpoint').map(sql=>({sql})));
  await sql([insert('research_spaces',{id:'s',owner_user_id:'anonymous:task-brief-fixture-owner',name:'Fixture',member_name:'Fixture'}),insert('research_spaces',{id:'other',owner_user_id:'anonymous:other-owner',name:'Other',member_name:'Other'}),...['old','new'].map((id,i)=>insert('monitor_scan_jobs',{id,space_id:'s',started_at:`2026-10-13 0${i+1}:00:00`,work_queue_json:JSON.stringify({frozenQueryPlan:{queries:{days:['recent coding'],months:['source assumptions'],years:['foundations']},problemQueries:{problemId:'problem-frozen'}}})})),insert('monitored_papers',{id:'p',space_id:'s',canonical_id:candidate.canonicalId,title:candidate.title,authors:'Fixture',venue:'Fixture',doi:candidate.doi,url:candidate.url,horizon:'years'}),insert('paper_insights',{paper_id:'p',space_id:'s',abstract_text:candidate.abstractText,llm_recommended:1,analysis_source:'deepseek'}),insert('paper_reading_progress',{id:'note',space_id:'s',paper_id:'p',status:'reading',note:'User note stays untouched'})]);
  assert.equal((await call('/capture',input)).status,200);
  await sql([{sql:"INSERT INTO paper_thumbnails(paper_key,state,metadata_json,image) VALUES('doi:10.fixture/p','ready',?,X'01')",
   values:[JSON.stringify({label:'1',caption:'System diagram',sourceUrl:'https://example.test/p#fig1'})]}]);
  const discoveryPath='/api/monitor?spaceId=s&audit=1&jobId=old';
  const receipt = await call(discoveryPath);
  assert.equal(receipt.status,200);
  assert.match(receipt.headers.get('Cache-Control'),/private, no-store/);
  const ledger=await receipt.json();
  assert.equal(ledger.job.id,'old');
  assert.deepEqual(ledger.records,[]);
  assert.doesNotMatch(JSON.stringify(ledger),/work_queue_json|problem-frozen|recent coding|User note stays untouched|owner_user_id/);
  assert.equal((await call(discoveryPath,null,'other-owner-000000000000')).status,404);
  assert.equal((await call(discoveryPath.replace('jobId=old','jobId=missing'))).status,404);
  const live = async () => {
   const response = await call('/api/task-brief?spaceId=s&live=1');
   assert.equal(response.status,200,await response.clone().text());
   return response.json();
  };
  await sql([insert('monitor_runs',{id:'r',space_id:'s',active_job_id:'new',status:'deep_reviewing'}),
   {sql:"UPDATE monitor_scan_jobs SET status='deep_reviewing' WHERE id='new'"},
   {sql:"UPDATE paper_insights SET verification_status='verified' WHERE paper_id='p'"},
   insert('recommendation_audit_events',{id:'a1',space_id:'s',scan_job_id:'old',paper_id:'p',decision:'recommended',is_paper:1,recommended:1,horizon:'days',verification_status:'verified'}),
   insert('recommendation_audit_events',{id:'a2',space_id:'s',scan_job_id:'new',paper_id:'p',decision:'verification_pending',is_paper:1,recommended:0,horizon:'days',verification_status:'pending'})]);
  assert.deepEqual((await live()).papers,[],'old approval cannot publish a draft from the active job');
  const originPath='/api/library-catalog?spaceId=s&paperId=p&origins=1';
  await sql([
   insert('monitor_candidate_sources',{id:'paper-origin',space_id:'s',paper_id:'p',source_key:'fixture-source',channel:'topic',query_key:'q',appearances:3}),
   ...['days','months'].map(horizon=>insert('monitor_discovery_coverage',{id:'coverage-'+horizon,space_id:'s',source_key:'fixture-source',channel:'topic',query_key:'q',query_text:'topic query',horizon,attempt_count:2})),
   insert('monitor_discovery_coverage',{id:'unrelated-key',space_id:'s',source_key:'fixture-source',channel:'topic',query_key:'other',query_text:'other query',horizon:'years'}),
  ]);
  const origins=await (await call(originPath)).json();
  assert.equal(origins.paper.id,'p');assert.equal(origins.observations.length,1);
  assert.equal(origins.observations[0].appearances,3);
  assert.deepEqual(origins.coverage.map(x=>[x.horizon,x.queryText,x.attempts]),[['days','topic query',2],['months','topic query',2]]);
  assert.equal((await call(originPath,null,'other-owner-000000000000')).status,404);
  assert.equal((await call(originPath.replace('paperId=p','paperId=missing'))).status,404);
  const auditPath='/api/task-brief?spaceId=s&jobId=new&auditPaperId=p&evidence=1';
  const savedAudit=await call(auditPath);
  assert.equal(savedAudit.status,200);
  assert.equal((await savedAudit.json()).audit.status,'pending','audit evidence is pinned to the requested job');
  assert.equal((await call(auditPath,null,'other-owner-000000000000')).status,404);
  assert.equal((await call(auditPath.replace('jobId=new','jobId=missing'))).status,404);
  await sql([{sql:"UPDATE recommendation_audit_events SET recommended=1,decision='recommended',verification_status='revised' WHERE id='a2'"}]);
  assert.deepEqual((await live()).papers.map(p=>p.id),['p'],'an independently verified paper is readable before the current job has an edition');
  // An old, independently approved audit and a saved note must survive a later notice.
  const prior=(await get('jobId=old&evidence=1')).records;
  for(const [title,text,report,blocked,kind] of [
    ['[Withdrawn] '+candidate.title,candidate.abstractText,'{}',true,'withdrawal'],
    ['Retraction notice: '+candidate.title,candidate.abstractText,'{}',true,'notice'],
    [candidate.title,'This preprint has been retracted. '+candidate.abstractText,'{}',true,'retraction'],
    [candidate.title,candidate.abstractText,JSON.stringify({publicationHold:{reason:'withdrawal'}}),true,'withdrawal'],
    [candidate.title,candidate.abstractText,'{incomplete',true,'unreadable'],
    [candidate.title,candidate.abstractText+' This study discusses a retracted paper.','{}',false,undefined],
    [candidate.title,candidate.abstractText,'{}',false,undefined],
  ]){
    await sql([{sql:"UPDATE monitored_papers SET title=? WHERE id='p'",values:[title]},
      {sql:"UPDATE paper_insights SET abstract_text=?,verification_json=? WHERE paper_id='p'",values:[text,report]}]);
    const current=await live();
    assert.deepEqual(current.papers.map(p=>p.id),blocked?[]:['p']);
    assert(!current.papers.some(p=>'report' in p||'audit' in p||'abstractText' in p));
    const view=await get('jobId=old');
    assert.deepEqual(view.records.map(r=>r.paperId),blocked?[]:['p']);
    assert.equal(view.summary.overviewEn===summary.overviewEn,!blocked);
    assert.equal(view.summary.signalsZh.length,blocked?0:1);
    assert.deepEqual((await get('jobId=old&evidence=1')).records,prior);
    const read=await call('/api/monitor?spaceId=s&view=paper&paperId=p');
    assert.equal(read.status,200,await read.clone().text());
    const paper=(await read.json()).monitor.historyPapers[0];
    assert.equal(paper.readingNote,'User note stays untouched');
    assert.equal(paper.publicationStatus,kind);
    if(blocked){
      const response=await call('/api/paper-reading?spaceId=s&paperId=p&review=1');
      assert.equal(response.status,200);
      const reading=await response.json();
      assert.equal(reading.paper.abstractText,text);
      assert.equal(reading.paper.publicationRestricted,true);
      assert.equal(reading.paper.readingSummary,null);
      assert.equal(reading.review.eligible,false);
    }
    assert.equal(paper.qualityStage,blocked?'reviewed':'recommended');
    assert.equal(paper.verificationStatus,blocked?'degraded':'verified');
    assert.equal(Boolean(paper.publicationWarning?.zh&&paper.publicationWarning?.en),blocked);
  }
  await sql([{sql:"UPDATE recommendation_audit_events SET verification_json=? WHERE id='a2'",values:[JSON.stringify({publicationHold:{reason:'notice'}})]}]);
  assert.deepEqual((await live()).papers,[],'an alert in the actual job audit also withholds its card');
  await sql([{sql:"UPDATE recommendation_audit_events SET verification_json='{}' WHERE id='a2'"}]);
  assert.equal((await call('/api/task-brief?spaceId=s&live=1',null,'other-owner-000000000000')).status,404);
  await sql([{sql:"UPDATE monitor_scan_jobs SET status='error' WHERE id='new'"},
    {sql:"UPDATE monitor_runs SET active_job_id=NULL,status='error' WHERE id='r'"}]);
  const interrupted=await live();
  assert.equal(interrupted.running,false);
  assert.deepEqual(interrupted.papers.map(p=>p.id),['p']);
  await sql([insert('monitor_scan_jobs',{id:'resume',space_id:'s',status:'screening',resume_of_job_id:'new',started_at:'2026-10-13 03:00:00'}),
    {sql:"UPDATE monitor_runs SET active_job_id='resume',status='screening' WHERE id='r'"}]);
  assert.deepEqual((await live()).papers.map(p=>p.id),['p'],'the resumed scan retains its verified parent paper');
  await sql([insert('recommendation_audit_events',{id:'a3',space_id:'s',scan_job_id:'resume',paper_id:'p',decision:'verification_pending',is_paper:1,recommended:0,horizon:'days',verification_status:'pending'})]);
  assert.deepEqual((await live()).papers,[],'a newer pending audit supersedes the previous verdict');
  await sql([{sql:"DELETE FROM recommendation_audit_events WHERE id='a3'"},{sql:"UPDATE monitor_runs SET active_job_id='new',status='deep_reviewing' WHERE id='r'"},
    {sql:"DELETE FROM monitor_scan_jobs WHERE id='resume'"},{sql:"UPDATE monitor_scan_jobs SET status='deep_reviewing' WHERE id='new'"}]);
  await sql([{sql:"UPDATE paper_insights SET verification_status='degraded' WHERE paper_id='p'"}]);
  assert.deepEqual((await live()).papers,[],'withdrawn verification removes a live card');
  await sql([{sql:"UPDATE monitor_runs SET active_job_id=NULL,status='ready' WHERE id='r'"}]);
  assert.equal((await live()).running,false);
  const original=await get('jobId=old&evidence=1');assert.equal(original.job.id,'old');assert.equal(original.scope.problemId,'problem-frozen');assert.deepEqual(original.plan.years,['foundations']);assert.equal(original.records[0].abstractHash,createHash('sha256').update(candidate.abstractText).digest('hex'));
  await call('/capture',input);assert.equal((await sql([{sql:'SELECT COUNT(*) n FROM monitor_task_briefs'}]))[0].results[0].n,1,'repeated capture is idempotent');
  await sql([{sql:"UPDATE paper_insights SET abstract_text='Later source text',llm_recommended=0 WHERE paper_id='p'"}]);
  const unchanged=await get('snapshotId='+original.snapshotId+'&evidence=1');assert.equal(unchanged.records[0].abstractText,candidate.abstractText);assert.equal(unchanged.records[0].review.contributionEn,'Original finding');assert.equal(unchanged.currentStates[0].recommended,false);
  const zero={...input,jobId:'new',summary:{...summary,overviewEn:'No recommendation this run',signalsZh:[],signalsEn:[],readingPlanZh:[],readingPlanEn:[],metrics:{scanned:3,reviewed:1,recommended:0}},reviews:[{...review,recommended:false,verificationStatus:'degraded',screeningReason:'Evidence did not support the draft'}],selected:[]};await call('/capture',zero);
  const archive=async id=>{
   const response=await call('/api/task-brief?spaceId=s&archive=1'+(id?'&editionId='+id:''));
   assert.equal(response.status,200,await response.clone().text());return response.json();
  };
  await sql([{sql:"UPDATE monitor_scan_jobs SET status='ready',completed_at='2026-10-13 01:30:00' WHERE id='old'"}]);
  assert.equal((await archive()).brief.snapshotId,original.snapshotId,'an unfinished scan cannot replace the published issue');
  await sql([{sql:"UPDATE monitor_scan_jobs SET status='ready',completed_at='2026-10-13 02:30:00' WHERE id='new'"}]);
  const latest=await archive();
  assert.equal(latest.brief.job.id,'new');
  assert.deepEqual(latest.archive.changes,{added:0,removed:1});
  const earlier=await archive(original.snapshotId);
  assert.equal(earlier.brief.records[0].selected,true,'changed reading eligibility never removes a published paper');
  assert.equal(earlier.brief.covers,undefined,'the edition returns without looking up figures');
  const coverPath='/api/library-thumbnail?spaceId=s&coverId=p&coverId=missing';
  const response=await call(coverPath);
  assert.equal(response.status,200,await response.clone().text());
  const covers=(await response.json()).covers;
  assert.deepEqual(Object.keys(covers),['p']);
  assert.equal(covers.p.url,'/api/library-thumbnail?spaceId=s&paperId=p');
  assert.equal(covers.p.caption,'System diagram');
  assert.deepEqual((await (await call(coverPath,null,'other-owner-000000000000')).json()).covers,{});
  assert.equal(earlier.brief.records[0].review.whyReadEn,'Original rationale');
  assert.equal(earlier.archive.editions.length,2,'same-day issues remain independent');
  assert.equal((await get('')).job.id,'new');assert.equal((await get('')).summary.metrics.recommended,0);assert.equal((await get('')).records[0].selected,false);
  assert.equal((await get('paperId=p&evidence=1')).job.id,'old','a saved recommendation links to the task that actually selected it, not the latest zero-selection run');
  assert.equal((await get('paperId=p&evidence=1')).records[0].abstractText,candidate.abstractText);
  assert.equal(await get('paperId=missing&evidence=1'),null,'a paper from another or absent snapshot is never substituted');
  await call('/capture',{...input,summary:{...summary,overviewEn:'Older task revised later'}});assert.equal((await get('')).job.id,'new','late old-task capture cannot replace the newer task');assert.equal((await get('snapshotId='+original.snapshotId+'&evidence=1')).summary.overviewEn,summary.overviewEn);
  assert.equal((await archive(original.snapshotId)).brief.summary.overviewEn,summary.overviewEn,'later enhancement cannot edit a published issue');
  await sql([
   insert('monitor_scan_jobs',{id:'interrupted',space_id:'s',status:'error',trigger_source:'visit'}),
   insert('monitor_scan_jobs',{id:'resumed',space_id:'s',status:'ready',trigger_source:'visit',resume_of_job_id:'interrupted',started_at:'2026-10-13 03:00:00',completed_at:'2026-10-13 03:30:00'}),
   insert('monitor_scan_jobs',{id:'queue',space_id:'s',status:'ready',trigger_source:'visit',started_at:'2026-10-13 04:00:00',completed_at:'2026-10-13 04:30:00',work_queue_json:JSON.stringify({scanMode:'quality_queue'})}),
  ]);
  await call('/capture',{...input,jobId:'resumed'});
  await call('/capture',{...input,jobId:'queue'});
  const resumedEdition=await archive();
  assert.equal(resumedEdition.brief.job.id,'resumed','a recovered source scan publishes its own issue');
  assert.equal(resumedEdition.archive.editions.length,3,'a review-only pass does not replace the newly published issue');
  assert.equal((await archive(original.snapshotId)).brief.records[0].selected,true);
  const failed=await call('/capture',{...zero,summary:{...zero.summary,overviewEn:'Must roll back'},before:[{sql:"INSERT INTO research_spaces(id,owner_user_id,name,member_name) VALUES('s','duplicate','duplicate','duplicate')"}]});assert.equal(failed.status,500);assert.equal((await get('jobId=new')).summary.overviewEn,'No recommendation this run');
  assert.equal((await call('/api/task-brief?spaceId=other')).status,404);assert.equal((await call('/api/task-brief?spaceId=s',null,'other-owner-000000000000')).status,404);
  assert.equal((await get('')).records[0].abstractText,'','overview endpoint does not load full evidence by default');
  const realDoi='10.1234/verified-article',preprint='https://arxiv.org/abs/2611.12345';
  const journalWork={DOI:realDoi,type:'journal-article',title:[candidate.title],'container-title':['Journal of Coding'],
    'published-online':{'date-parts':[[2026,12,9]]},published:{'date-parts':[[2025]]}};
  await sql([{sql:"UPDATE monitored_papers SET venue='arXiv',url=?,doi=?,published_at='2026-11-13' WHERE id='p'",values:[preprint,realDoi]},
    {sql:'CREATE TABLE IF NOT EXISTS public_crossref_journal_pages(issn TEXT,page_offset INTEGER,window_end TEXT,observed_ms INTEGER,page_json TEXT,PRIMARY KEY(issn,page_offset))'},
    insert('public_crossref_journal_pages',{issn:'0000-1234',page_offset:0,window_end:'2026-12-09',observed_ms:9,page_json:JSON.stringify({items:[journalWork]})})]);
  const repair={spaceId:'s',paperIds:['p']};
  assert.equal((await call('/api/publication-versions',repair,'other-owner-000000000000')).status,404);
  const repaired=await (await call('/api/publication-versions',repair)).json();
  assert.equal(repaired.results[0].status,'repaired');assert.equal(repaired.results[0].preprintUrl,preprint);
  assert.equal((await (await call('/api/publication-versions',repair)).json()).results[0].status,'current');
  const projected=(await archive(original.snapshotId)).brief;
  assert.equal(projected.records[0].publishedAt,'2026-12-09');assert.equal(projected.records[0].venue,'Journal of Coding');
  assert.equal(projected.records[0].preprintPublishedAt,'2026-11-13');assert.equal(projected.snapshotId,original.snapshotId);
  assert.deepEqual(projected.records[0].review,original.records[0].review);
  assert.deepEqual((await get('jobId=old&snapshotId='+original.snapshotId+'&evidence=1')).records,original.records);
  assert.equal((await sql([{sql:"SELECT note,status FROM paper_reading_progress WHERE paper_id='p'"}]))[0].results[0].note,'User note stays untouched');
 }finally{await mf.dispose()}
});
