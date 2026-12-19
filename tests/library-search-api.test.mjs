import test from 'node:test';
import assert from 'node:assert/strict';
import {glob,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Miniflare} from 'miniflare';
test('full-library search and exports find oldest notes beyond display limits and enforce ownership',{timeout:120000},async()=>{
 const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
 for await(const p of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+p});
 const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,
 modules:[{type:'ESModule',path:root+'library-fixture.js',contents:`import app from './index.js';export default{async fetch(r,e,c){if(new URL(r.url).pathname==='/fixture')return Response.json(await e.DB.batch((await r.json()).map(x=>e.DB.prepare(x.sql).bind(...(x.values||[])))));return app.fetch(r,e,c)}}`},...modules],outboundService:()=>{throw Error('Read-only library must not call a model or source')}});
 const call=(path,body,owner='library-fixture-owner')=>mf.dispatchFetch('http://localhost'+path,{method:body?'POST':'GET',headers:{cookie:`pi_anonymous_workspace=${owner}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const sql=async items=>{const r=await call('/fixture',items);assert.equal(r.status,200,await r.clone().text());return r.json()};
 const insert=(table,values)=>({sql:`INSERT INTO ${table} (${Object.keys(values).join(',')}) VALUES (${Object.keys(values).map(()=>'?').join(',')})`,values:Object.values(values)});
 const search=async(query='')=>{const r=await call('/api/library/search?spaceId=s&'+query);assert.equal(r.status,200,await r.clone().text());return r.json()};
 try{
  await call('/api/library/search?spaceId=s');
  await sql([insert('research_spaces',{id:'s',owner_user_id:'anonymous:library-fixture-owner',name:'Fixture',member_name:'Fixture'}),insert('research_spaces',{id:'other',owner_user_id:'anonymous:other-owner',name:'Other',member_name:'Other'})]);
  for(let start=0;start<2102;start+=80)await sql(Array.from({length:Math.min(80,2102-start)},(_,i)=>{const n=start+i,id='p'+String(n).padStart(4,'0');return insert('monitored_papers',{id,space_id:'s',canonical_id:'fixture:'+id,doi:'10.fixture/'+n,title:n===0?'Oldest Lossy Compression':n<130?'Sequence row '+n:'Literature '+n,authors:n===0?'Oldest Author':'Fixture',venue:'Fixture Journal',url:'https://example.test/'+id,horizon:'years',discovered_at:n===0?'2020-01-01':'2026-10-13'})}));
  await sql([insert('paper_feedback',{id:'f',space_id:'s',paper_id:'p0000',saved:1,feedback:'relevant',reason_code:'method_fit',note:'Useful assumption'}),insert('paper_reading_progress',{id:'r',space_id:'s',paper_id:'p0000',status:'reading',note:'Unique dispersion note'}),insert('monitored_papers',{id:'foreign',space_id:'other',canonical_id:'foreign',title:'Oldest Lossy Compression',authors:'Foreign',venue:'Other',url:'https://example.test/foreign',horizon:'years'})]);
  for(const q of ['Oldest Lossy','oldest author','10.fixture/0','Unique dispersion']){
   const result=await search('q='+encodeURIComponent(q));assert.deepEqual(result.papers.map(p=>p.id),['p0000']);assert.equal(result.papers[0].readingNote,'Unique dispersion note');assert.equal(result.total,1);
  }
  await sql([insert('research_network_candidates',{id:'arxiv-alias',space_id:'s',canonical_id:'arxiv:2310.01234',doi:'10.fixture/0',title:'Earlier compression manuscript',url:'https://arxiv.org/abs/2310.01234'})]);
  for(const query of ['https://arxiv.org/pdf/2310.01234v2.pdf','Earlier compression manuscript','https://doi.org/10.fixture/0']){
   const result=await search('purpose=graph-origin&q='+encodeURIComponent(query));assert.deepEqual(result.papers.map(p=>p.id),['p0000']);
  }
  assert.equal((await call('/api/library/search?spaceId=other&purpose=graph-origin&q=oldest')).status,404);
  for(const fields of [{spaceId:'s',q:'Sequence',sort:'newest',offset:'60'},
      {spaceId:'s',purpose:'graph-origin',q:'Earlier compression manuscript'}]){
   const body={action:'lookup',fields};
   const response=await call('/api/library/search?lookup=1',body);
   assert.equal(response.status,200);
   assert.match(response.headers.get('Cache-Control'),/no-store/);
   const expected=await search(new URLSearchParams(fields).toString());
   assert.deepEqual((await response.json()).papers.map(p=>p.id),expected.papers.map(p=>p.id));
   assert.equal((await call('/api/library/search?lookup=1',{...body,fields:{...fields,spaceId:'other'}})).status,404);
   assert.equal((await call('/api/library/search?lookup=1',{...body,fields:{...fields,q:1}})).status,400);
  }
  const image=Buffer.from('RIFF\x04\x00\x00\x00WEBP','binary');
  await sql([{sql:`INSERT INTO paper_thumbnails(paper_key,state,metadata_json,image)
    VALUES(?,'ready',?,X'${image.toString('hex')}')`,values:['doi:10.fixture/0',JSON.stringify({label:'1',sourceUrl:'https://example.test/figure1',version:'published'})]}]);
  const withFigure=(await search('q=Oldest%20Lossy')).papers[0];
  assert.equal(withFigure.thumbnail.label,'1');
  assert.equal(withFigure.thumbnail.sourceUrl,'https://example.test/figure1');
  const thumb=await call(withFigure.thumbnail.url);
  assert.equal(thumb.headers.get('content-type'),'image/webp');
  assert.deepEqual(Buffer.from(await thumb.arrayBuffer()),image);
  assert.equal((await call(withFigure.thumbnail.url,null,'other-library-owner-0001')).status,404);
  assert.equal((await call('/api/library-thumbnail?spaceId=s&paperId=p0001')).status,404);
  assert.equal((await search('tag=saved')).papers[0].id,'p0000');assert.equal((await search('tag=notes')).total,1);
  const first=await search('q=Sequence&sort=newest'),second=await search('q=Sequence&sort=newest&offset=60'),third=await search('q=Sequence&sort=newest&offset=120');
  assert.equal(first.total,129);assert.equal(first.nextOffset,60);assert.equal(third.nextOffset,null);assert.equal(new Set([...first.papers,...second.papers,...third.papers].map(p=>p.id)).size,129);
  assert.equal((await search()).counts.total,2102);
  const priorityBefore=(await search()).papers.map(p=>p.id);
  await sql([insert('paper_delivery_state',{id:'reading-position',space_id:'s',paper_id:'p0001',opened_at:'2026-10-22 10:00:00'})]);
  assert.deepEqual((await search()).papers.map(p=>p.id),priorityBefore,'opening a paper must not move it off its current priority page');
  const monitor=(await (await call('/api/monitor?spaceId=s')).json()).monitor;
  assert.equal(monitor.knownCount,2102);assert.equal(monitor.historyCounts.all,2102,'full counts must not inherit the 2000-row display cap');assert.equal(monitor.historyCounts.accepted,(await search()).counts.accepted);
  await sql([insert('research_tracks',{id:'route',space_id:'s',title_zh:'路线',title_en:'Route'}),insert('research_track_papers',{id:'route-p0000',space_id:'s',track_id:'route',canonical_id:'fixture:p0000',title:'Oldest Lossy Compression',role:'background',summary_zh:'',summary_en:'',rationale_zh:'',rationale_en:''})]);
  const resolvedResponse=await call('/api/monitor?spaceId=s&paperId=route-p0000');assert.equal(resolvedResponse.status,200);
  const resolved=(await resolvedResponse.json()).monitor;assert.equal(resolved.resolvedPaperId,'p0000');assert.ok(resolved.historyPapers.some(p=>p.id==='p0000'),'route aliases must resolve papers outside the display cap');
  const focused=await call('/api/monitor?spaceId=s&paperId=route-p0000&view=paper');
  assert.equal(focused.status,200);
  assert.equal(focused.headers.get('cache-control'),'private, no-store');
  const text=await focused.text();
  const reader=JSON.parse(text).monitor;
  assert.equal(reader.resolvedPaperId,'p0000');
  assert.deepEqual(reader.historyPapers,[resolved.historyPapers.find(p=>p.id==='p0000')]);
  assert.ok(text.length*100<JSON.stringify(resolved).length,'one paper must not carry the rest of a large library');
  for(const path of ['spaceId=other&paperId=route-p0000','spaceId=s&paperId=foreign','spaceId=s&paperId=missing']){
    const denied=await call('/api/monitor?view=paper&'+path);
    assert.equal(denied.status,404);assert.ok(!(await denied.text()).includes('Unique dispersion note'));
  }
  assert.equal((await call('/api/monitor?spaceId=other&paperId=route-p0000')).status,404);assert.equal((await call('/api/monitor?spaceId=s&paperId=foreign')).status,404);assert.equal((await call('/api/monitor?spaceId=s&paperId=missing')).status,404);
  assert.equal((await search("q="+encodeURIComponent("%' OR 1=1 --"))).total,0,'query is literal, not SQL');
  assert.equal((await call('/api/library/search?spaceId=other')).status,404);assert.equal((await call('/api/library/search?spaceId=s&offset=-1')).status,400);
  // The publisher's online date wins over both the submission date and ingestion order.
  await sql([
   {sql:"UPDATE monitored_papers SET published_at='2026-12-08' WHERE id='p0001'"},
   {sql:"UPDATE monitored_papers SET published_at='2026-11-13' WHERE id='p0002'"},
   insert('paper_publication_versions',{paper_id:'p0002',space_id:'s',journal_doi:'10.1234/published',
    journal_venue:'New Journal',journal_url:'https://doi.org/10.1234/published',
    journal_published_online:'2026-12-09',preprint_url:'https://arxiv.org/abs/2611.12345',preprint_published_at:'2026-11-13'}),
  ]);
  const chronological=(await search('sort=published')).papers;
  assert.equal(chronological[0].id,'p0002');
  assert.equal(chronological[0].publishedAt,'2026-12-09');
  assert.equal(chronological[0].preprintUrl,'https://arxiv.org/abs/2611.12345');
  assert.equal(chronological[0].doi,'10.1234/published');
  assert.equal(chronological[0].venue,'New Journal');
  assert.equal(chronological[0].url,'https://doi.org/10.1234/published');
  for(const q of ['https://doi.org/10.1234%2Fpublished','https://arxiv.org/pdf/2611.12345v2.pdf','arXiv:2611.12345','New Journal']){
    assert.deepEqual((await search('q='+encodeURIComponent(q))).papers.map(p=>p.id),['p0002']);
  }
  assert.equal(chronological[1].id,'p0001');
  await sql([insert('paper_insights',{space_id:'s',paper_id:'p0001',llm_recommended:1,analysis_source:'deepseek',quality_score:90}),insert('paper_insights',{space_id:'s',paper_id:'p0002',analysis_source:'deepseek_rejected',screening_reason:'Abstract evidence unavailable after bounded enrichment'}),insert('paper_insights',{space_id:'s',paper_id:'p0003',analysis_source:'deepseek_verification_pending'})]);
  const pending=await search('stage=evaluated');
  assert.equal(pending.papers.find(p=>p.id==='p0001')?.publicationStatus,'unverified');
  assert.deepEqual((await search('q=Sequence&filter=inbox')).papers.map(p=>p.id),['p0003']);
  await sql([{sql:"UPDATE paper_insights SET verification_status='verified' WHERE paper_id='p0001'"}]);
  assert.deepEqual((await search('stage=evaluated')).papers.map(p=>p.id),['p0001','p0003']);
  assert.equal((await search('q=Sequence&filter=inbox')).total,2);
  const priorReview={summary_zh:'旧结论测试词',summary_en:'former review keyword',why_read_zh:'旧理由测试词',why_read_en:'former rationale keyword'};
  const hidden=Object.values(priorReview);
  const byKeyword=q=>search('q='+encodeURIComponent(q));
  await sql([{sql:"UPDATE paper_insights SET summary_zh=?,summary_en=?,why_read_zh=?,why_read_en=?,abstract_text='Original paper abstract',llm_relevance_score=99 WHERE paper_id='p0001'",values:hidden},
    {sql:"UPDATE paper_insights SET quality_score=80,llm_relevance_score=60 WHERE paper_id='p0003'"}]);
  for(const term of hidden)assert.equal((await byKeyword(term)).total,1);
  assert.equal((await search('sort=quality')).papers[0].id,'p0001');
  await sql([{sql:"UPDATE paper_insights SET verification_json=? WHERE paper_id='p0001'",values:[JSON.stringify({publicationHold:{reason:'withdrawal'}})]}]);
  const held=await search('q=Sequence&filter=inbox');
  assert.equal(held.total,1);
  assert.equal(held.counts.inbox,1);
  assert.equal((await (await call('/api/monitor?spaceId=s')).json()).monitor.historyCounts.inbox,held.counts.inbox);
  assert.equal((await search('stage=evaluated')).papers.find(p=>p.id==='p0001')?.publicationStatus,'withdrawal');
  const preserved=(await byKeyword('Original paper abstract')).papers[0];
  assert.equal(preserved.id,'p0001');
  assert.equal(preserved.publicationStatus,'withdrawal');
  assert.equal(preserved.summaryZh,'');
  const keywordHits=[];
  for(const term of hidden)keywordHits.push((await byKeyword(term)).total);
  const top=(await search('sort=quality')).papers[0].id;
  assert.deepEqual({keywordHits,top,quality:preserved.qualityScore,relevance:preserved.relevanceScore},
    {keywordHits:[0,0,0,0],top:'p0003',quality:0,relevance:0},'held reviews cannot be found or promoted by suppressed assessments');
  await sql([{sql:"UPDATE paper_insights SET verification_json='{}' WHERE paper_id='p0001'"}]);
  for(const term of hidden)assert.equal((await byKeyword(term)).total,1);
  assert.equal((await search('sort=quality')).papers[0].id,'p0001');
  assert.equal((await search('q=Sequence&filter=inbox')).total,2);
  assert.equal((await search('filter=accepted')).total,1);
  const updated=(await (await call('/api/monitor?spaceId=s')).json()).monitor;
  assert.equal(updated.historyCounts.inbox,(await search()).counts.inbox);assert.equal(updated.historyCounts.dismissed,(await search()).counts.dismissed);
  const backupResponse=await call('/api/library?spaceId=s&format=json');assert.equal(backupResponse.status,200);const backup=await backupResponse.json();
  assert.equal(backup.papers.length,2102);const old=backup.papers.find(p=>p.id==='p0000');assert.equal(old.readingNote,'Unique dispersion note');assert.equal(old.saved,true);assert.equal(old.feedbackReasonCode,'method_fit');assert.equal(old.feedbackNote,'Useful assumption');assert.equal(backup.papers.some(p=>p.id==='foreign'),false);
  const ris=await (await call('/api/library?spaceId=s&format=ris&scope=all')).text();assert.equal((ris.match(/TY {2}- JOUR/g)||[]).length,2102);assert.match(ris,/Oldest Lossy Compression/);
  const bib=await (await call('/api/library?spaceId=s&format=bibtex&scope=accepted')).text();assert.equal((bib.match(/@article/g)||[]).length,1);assert.match(bib,/Oldest Lossy Compression/);
  assert.ok(ris.includes('JO  - New Journal'));
  assert.ok(ris.includes('DO  - 10.1234/published'));
  assert.ok(ris.includes('UR  - https://doi.org/10.1234/published'));
  assert.ok(!ris.includes('Unique dispersion note')&&!bib.includes('Unique dispersion note'));
  assert.equal((await call('/api/library?spaceId=other&format=json')).status,404);
 }finally{await mf.dispose()}
});

test('on-demand library figures survive a fresh request without querying their publishers again',{timeout:30000},async()=>{
 const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
 for await(const p of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+p});
 const image=await readFile(new URL('../public/brief-demo/spin-rephased-memory-figure-1.png',import.meta.url));
 const citable={id:'licensed',arxiv:'2505.11111',title:'Reusable experiment artwork'};
 const external={id:'external',arxiv:'2505.22222',title:'External-only experiment artwork'};
 let sourceAvailable=true,metadataReads=0,imageReads=0;
 const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  modulesRoot:root,modules:[{type:'ESModule',path:root+'index.js'},...modules.filter(module=>module.path!==root+'index.js')],
  outboundService:request=>{
   const url=new URL(request.url);
   if(url.hostname!=='arxiv.org')return new Response(null,{status:503});
   if(url.pathname.endsWith('/figure.png')){
    imageReads++;
    return sourceAvailable?new Response(image,{headers:{'Content-Type':'image/png'}}):new Response(null,{status:503});
   }
   metadataReads++;
   const paper=[citable,external].find(item=>url.pathname==='/html/'+item.arxiv);
   if(!sourceAvailable||!paper)return new Response(null,{status:503});
   return new Response(`<meta name="citation_title" content="${paper.title}">
    <div id="watermark-tr">arXiv:${paper.arxiv}</div>
    ${paper===citable?'<a id="license-tr">License: CC BY 4.0</a>':''}
    <article class="ltx_document"><span class="ltx_personname">Fixture Author</span>
    <figure id="S1.F1"><img src="figure.png"><figcaption>Figure 1: Experiment layout.</figcaption></figure></article>`,
   {headers:{'Content-Type':'text/html'}});
  }});
 const call=(path,owner='thumbnail-reuse-owner')=>mf.dispatchFetch('http://localhost'+path,{redirect:'manual',headers:{cookie:`pi_anonymous_workspace=${owner}`}});
 const search=async paper=>{
  const r=await call('/api/library/search?spaceId=s&q='+encodeURIComponent(paper.title));
  assert.equal(r.status,200);
  return (await r.json()).papers[0];
 };
 try{
  await call('/api/library/search?spaceId=s');
  const db=await mf.getD1Database('DB');
  await db.prepare("INSERT INTO research_spaces(id,owner_user_id,name,member_name) VALUES('s','anonymous:thumbnail-reuse-owner','Fixture','Fixture')").run();
  for(const paper of [citable,external]){
   await db.prepare("INSERT INTO monitored_papers(id,space_id,canonical_id,title,authors,venue,url,horizon) VALUES(?,'s',?,?,'Fixture Author','arXiv',?,'years')")
    .bind(paper.id,'arxiv:'+paper.arxiv,paper.title,'https://arxiv.org/abs/'+paper.arxiv).run();
   const result=await call('/api/paper-figure?spaceId=s&thumbnail=1&paperId='+paper.id);
   assert.equal((await result.json()).figure.url,'https://arxiv.org/html/'+paper.arxiv+'/figure.png');
  }
  assert.equal(metadataReads,2);
  const savedUrl='/api/library-thumbnail?spaceId=s&paperId=licensed';
  let saved;
  for(let attempt=0;attempt<60;attempt++){
   const candidate=await call(savedUrl);
   if(candidate.ok){saved=candidate;break}
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  assert.equal(saved?.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await saved.arrayBuffer()),image);

  sourceAvailable=false;
  assert.equal((await search(citable)).thumbnail.url,savedUrl);
  assert.equal((await search(external)).thumbnail.url,'https://arxiv.org/html/'+external.arxiv+'/figure.png');
  assert.deepEqual(Buffer.from(await (await call(savedUrl)).arrayBuffer()),image);
  assert.equal(metadataReads,2,'stored files and stored links need no discovery request');
  assert.equal(imageReads,1,'the image bytes are served from D1 after their first write');

  await db.prepare("UPDATE paper_thumbnails SET state='deferred',image=NULL,next_attempt_at='2099-01-01' WHERE paper_key=?").bind('arxiv:'+citable.arxiv).run();
  sourceAvailable=true;
  const pending=(await search(citable)).thumbnail.url;
  assert.match(pending,/variant=cached-source/);
  assert.equal((await call(pending,'other-thumbnail-reuse-owner')).status,404);
  const repaired=await call(pending);
  assert.equal(repaired.status,200);
  assert.deepEqual(Buffer.from(await repaired.arrayBuffer()),image);
  assert.equal((await search(citable)).thumbnail.url,savedUrl);
  assert.equal(metadataReads,2,'a legacy reference can be backfilled without rediscovery');
  assert.equal(imageReads,2);
 }finally{await mf.dispose()}
});
