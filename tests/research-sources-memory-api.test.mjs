import assert from 'node:assert/strict';
import { glob } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Miniflare } from 'miniflare';

test('source and notebook APIs isolate owners, paginate raw notes, expose real source output and save without review reset', {timeout:60000}, async()=>{
  const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
  for await(const path of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+path});
  let externalCalls=0;
  let modelContext;
  const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,
    modules:[{type:'ESModule',path:root+'memory-fixture.js',contents:`import app from './index.js';export default{async fetch(r,e,c){if(new URL(r.url).pathname==='/fixture')return Response.json(await e.DB.batch((await r.json()).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[])))));return app.fetch(r,e,c)}}`},...modules],
    outboundService:async request=>{
      externalCalls++;
      if(new URL(request.url).hostname==='api.deepseek.com'){
        modelContext=JSON.parse((await request.json()).messages[1].content);
        const journal=modelContext.candidates.find(source=>source.title==='Optics Letters');
        return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({sources:[
          {id:journal.id,reasonZh:'关注时钟同步的装置与测量。',reasonEn:'Follow synchronization instruments and measurements.',paperId:journal.papers[0].id},
        ]})}}]});
      }
      return new Response('No external calls allowed',{status:503});
    }});
  const request=async(path,body,status=200,owner='memory-fixture-owner-00001',method=body?'POST':'GET',model=false)=>{const r=await mf.dispatchFetch('http://localhost'+path,{method,headers:{cookie:`pi_anonymous_workspace=${owner}${model?'; pi_deepseek_api_key=sk-local-fixture-no-provider-access':''}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const raw=await r.text();assert.equal(r.status,status,raw.slice(0,1000));return JSON.parse(raw);};
  const sql=rows=>request('/fixture',rows);const insert=(table,v)=>({sql:`INSERT INTO ${table} (${Object.keys(v).join(',')}) VALUES (${Object.keys(v).map(()=>'?').join(',')})`,values:Object.values(v)});
  try{
    await request('/api/research-memory?spaceId=mine',null,404);
    await sql([insert('research_spaces',{id:'mine',owner_user_id:'anonymous:memory-fixture-owner-00001',name:'量子时钟同步',member_name:'QA',description:'quantum clock synchronization'}),
      insert('research_spaces',{id:'other',owner_user_id:'anonymous:another-owner-fixture-00002',name:'Other',member_name:'QA'}),
      insert('monitor_runs',{id:'run',space_id:'mine',status:'ready',last_run_at:'2026-09-16T00:00:00Z',next_run_at:'2026-09-17T00:00:00Z'}),
      insert('monitor_preferences',{id:'pref',space_id:'mine',profile_key:'physics',priority_venues:'["Journal of High Energy Physics"]',tracked_authors:'["Preserved Author"]',exploration_mode:'focused',user_modified:0}),
      insert('monitor_discovery_coverage',{id:'journal-coverage',space_id:'mine',horizon:'days',source_key:'crossref:journal:opticsletters',channel:'journal',query_key:'fixture',query_text:'Journal: Opt. Lett.',last_scanned_at:'2026-11-25 00:30:00'})]);
    const statements=[];
    for(let n=0;n<26;n++){
      statements.push(insert('monitored_papers',{id:`p${n}`,space_id:'mine',canonical_id:`fixture:${n}`,title:`Fixture note ${n}`,venue:'Optics Letters',horizon:'days'}));
      statements.push(insert('paper_insights',{paper_id:`p${n}`,space_id:'mine',analysis_source:n===0?'deepseek_rejected':'metadata',analysis_model:n===0?'preserved-model':'',ever_recommended:n===1?1:0}));
      statements.push(insert('paper_reading_progress',{id:`r${n}`,paper_id:`p${n}`,space_id:'mine',note:n===0?'unique100% literal query':'A saved raw note',status:'reading'}));
    }
    await sql(statements);
    await request('/api/research-memory?spaceId=other',null,404);
    await request('/api/research-sources?spaceId=other',null,404);
    const page=await request('/api/research-memory?spaceId=mine');assert.equal(page.total,26);assert.equal(page.items.length,24);assert.equal(page.nextOffset,24);
    assert.equal(page.items[0].status,'pending');assert.ok(page.items[0].note);
    const next=await request('/api/research-memory?spaceId=mine&offset=24');assert.equal(next.items.length,2);assert.equal(next.nextOffset,null);
    const search=await request('/api/research-memory?spaceId=mine&q=unique100%25');assert.equal(search.total,1);assert.equal(search.items[0].paperId,'p0');
    await request('/api/research-memory?spaceId=mine&offset=-1',null,400);
    const compareRows=[
      insert('research_tracks',{id:'route-a',space_id:'mine',title_zh:'可核对的旧路线',title_en:'Older route'}),
      insert('research_tracks',{id:'route-b',space_id:'mine',title_zh:'另一条路线',title_en:'Other route'}),
      insert('research_comparison_workbooks',{id:'new-draft',track_id:'route-a',space_id:'mine',question:'New unsaved comparison',status:'draft',source_revision:'source',source_ids_json:'[]',policy:'evidence-workbook-v1',created_at:'2026-11-18 09:00:00'}),
    ];
    for(let n=0;n<14;n++){
      const workbookId='record-'+n, trackId=n===13?'route-b':'route-a';
      compareRows.push(insert('research_comparison_workbooks',{id:workbookId,track_id:trackId,space_id:'mine',question:n===0?'PI_GRAPH_FOCUS_V1:{"base":"Route A","focus":"校对旧研究问题"}':'Saved comparison '+n,status:'ready',source_revision:'source',source_ids_json:'[]',policy:'evidence-workbook-v1'}));
      compareRows.push(insert('research_comparison_artifacts',{id:'artifact-'+n,workbook_id:workbookId,space_id:'mine',revision:1,value_json:JSON.stringify({decision:n===0?'Literal 100% original':'Saved judgment '+n}),created_at:'2026-11-16 08:00:00'}));
    }
    compareRows.push(insert('research_comparison_artifacts',{id:'artifact-latest',workbook_id:'record-0',space_id:'mine',revision:2,value_json:'{"decision":"Literal 100% revised","unresolved":"待查原文条件"}',created_at:'2026-11-17 08:00:00'}));
    await sql(compareRows);
    const comparisons='/api/research-memory?spaceId=mine&kind=comparisons';
    const saved=await request(comparisons);assert.equal(saved.total,14);assert.equal(saved.nextOffset,12);assert.equal(saved.items[0].workbookId,'record-0');
    assert.deepEqual([saved.items[0].revision,saved.items[0].questionZh,saved.items[0].decision,saved.items[0].unresolved],[2,'校对旧研究问题','Literal 100% revised','待查原文条件']);
    assert.ok(!saved.items.some(item=>item.workbookId==='new-draft'));
    const later=await request(comparisons+'&offset=12');assert.equal(later.items.length,2);assert.equal(later.nextOffset,null);
    const found=await request(comparisons+'&q=100%25');assert.deepEqual(found.items.map(item=>item.workbookId),['record-0']);
    const privatePath='/api/research-memory?lookup=1';
    const searchBody={action:'lookup',fields:{spaceId:'mine',kind:'comparisons',q:'100%'}};
    assert.deepEqual(await request(privatePath,searchBody),found);
    await request(privatePath,searchBody,404,'another-owner-fixture-00002');
    await request(privatePath,{...searchBody,fields:{...searchBody.fields,q:{}}},400);
    const filtered=await request(comparisons+'&trackId=route-b');assert.deepEqual(filtered.items.map(item=>item.workbookId),['record-13']);
    await request(comparisons,null,404,'another-owner-fixture-00002');
    const sources=await request('/api/research-sources?spaceId=mine');assert.equal(sources.plan.directionKey,'quantum_timing');
    const ol=sources.activity.find(a=>a.venue==='Optics Letters');assert.equal(ol.discovered,26);assert.equal(ol.recommended,1);assert.equal(ol.papers.length,2);
    assert.deepEqual(sources.scans.map(s=>[s.key,s.lastScannedAt,s.lastSuccessfulScanAt]),[['opticsletters','2026-11-25 00:30:00','2026-11-25 00:30:00']]);
    // The normal reader refreshes untouched automatic defaults; manual choices survive.
    const state=await request('/api/monitor?spaceId=mine');assert.ok(state.monitor.preferences.priorityVenues.includes('Metrologia'));
    const payload={spaceId:'mine',priorityVenues:['Optics Letters'],trackedAuthors:['Preserved Author'],explorationMode:'focused'};
    await request('/api/monitor',payload,200,'memory-fixture-owner-00001','PATCH');
    const rows=await sql([{sql:"SELECT analysis_model FROM paper_insights WHERE paper_id='p0'"},{sql:"SELECT last_run_at,next_run_at FROM monitor_runs WHERE space_id='mine'"}]);
    assert.equal(rows[0].results[0].analysis_model,'preserved-model');assert.equal(rows[1].results[0].next_run_at,'2026-09-17T00:00:00Z');
    const customized=await request('/api/monitor?spaceId=mine');assert.deepEqual(customized.monitor.preferences.priorityVenues,['Optics Letters']);
    // A legacy Save-and-scan request may be interrupted before the manual
    // start. Saving alone must never erase the previous scan or its schedule.
    const beforeSave=await sql([
      {sql:"SELECT last_run_at,next_run_at,active_job_id,automation_pause_reason FROM monitor_runs WHERE space_id='mine'"},
      {sql:"SELECT COUNT(*) AS n FROM monitor_scan_jobs WHERE space_id='mine'"}]);
    await request('/api/monitor',{...payload,rescan:true},200,'memory-fixture-owner-00001','PATCH');
    const afterSave=await sql([
      {sql:"SELECT last_run_at,next_run_at,active_job_id,automation_pause_reason FROM monitor_runs WHERE space_id='mine'"},
      {sql:"SELECT COUNT(*) AS n FROM monitor_scan_jobs WHERE space_id='mine'"}]);
    assert.deepEqual(afterSave.map(r=>r.results),beforeSave.map(r=>r.results));
    const reset=await request('/api/monitor',{spaceId:'mine',reset:true},200,'memory-fixture-owner-00001','PATCH');assert.deepEqual(reset.monitor.preferences.trackedAuthors,['Preserved Author']);assert.equal(reset.monitor.preferences.explorationMode,'focused');

    const quantum={owner_user_id:'anonymous:memory-fixture-owner-00001',name:'量子物理实验',member_name:'QA',description:'量子网络、量子存储、节点互联、纠缠分发与时钟同步'};
    await sql([insert('research_spaces',{...quantum,id:'quantum-new'}),
      insert('research_spaces',{...quantum,id:'quantum-old',name:'量子物理实验（已有空间）'}),
      insert('monitor_preferences',{id:'quantum-pref',space_id:'quantum-old',profile_key:'physics',priority_venues:'["Nature Physics","Nature Communications","Science Advances","Optica","Physical Review Letters"]',tracked_authors:'["Existing Author"]',user_modified:0})]);
    const quantumPlan=(await request('/api/research-sources?spaceId=quantum-new')).plan;
    assert.ok(quantumPlan.defaultVenues.includes('Optica Quantum'));
    for(const spaceId of ['quantum-new','quantum-old']){
      const prefs=(await request('/api/monitor?spaceId='+spaceId)).monitor.preferences;
      assert.deepEqual(prefs.priorityVenues,quantumPlan.defaultVenues);
      assert.equal(prefs.userModified,false);
    }
    const authorsOnly=(await request('/api/monitor',{spaceId:'quantum-old',trackedAuthors:['Existing Author','New Author']},200,'memory-fixture-owner-00001','PATCH')).monitor.preferences;
    assert.deepEqual(authorsOnly.priorityVenues,quantumPlan.defaultVenues);
    assert.equal(authorsOnly.userModified,false);
    const sameList=(await request('/api/monitor',{spaceId:'quantum-old',priorityVenues:quantumPlan.defaultVenues},200,'memory-fixture-owner-00001','PATCH')).monitor.preferences;
    assert.equal(sameList.userModified,false);
    await request('/api/monitor',{spaceId:'quantum-old',priorityVenues:['Optica']},200,'memory-fixture-owner-00001','PATCH');
    const userSelected=(await request('/api/monitor?spaceId=quantum-old')).monitor.preferences;
    assert.deepEqual(userSelected.priorityVenues,['Optica']);
    assert.equal(userSelected.userModified,true);
    assert.deepEqual(userSelected.trackedAuthors,['Existing Author','New Author']);
    const automaticAgain=(await request('/api/monitor',{spaceId:'quantum-old',reset:true},200,'memory-fixture-owner-00001','PATCH')).monitor.preferences;
    assert.deepEqual(automaticAgain.priorityVenues,quantumPlan.defaultVenues);
    assert.equal(automaticAgain.userModified,false);
    const counts=await sql([{sql:'SELECT COUNT(*) n FROM paper_feedback'},{sql:'SELECT COUNT(*) n FROM monitor_scan_jobs'}]);assert.deepEqual(counts.map(r=>r.results[0].n),[0,0]);
    assert.equal(externalCalls,0);
    await request('/api/research-sources?spaceId=other',null,404,'memory-fixture-owner-00001','POST',true);
    const noModel=await request('/api/research-sources?spaceId=mine',null,503,'memory-fixture-owner-00001','POST');
    assert.equal(noModel.code,'model_unconfigured');
    const ranked=await request('/api/research-sources?spaceId=mine',null,200,'memory-fixture-owner-00001','POST',true);
    assert.equal(externalCalls,1);
    assert.equal(ranked.ranked[0].title,'Optics Letters');
    assert.ok(ranked.ranked[0].paperId.startsWith('p'));
    assert.ok(!JSON.stringify(modelContext).includes('unique100%'));
  }finally{await mf.dispose();}
});
