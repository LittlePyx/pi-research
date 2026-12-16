// Test-only built Worker/D1. No production credentials or external provider access.
import {Miniflare} from 'miniflare';
import {glob,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {workbookEvidenceCatalog,resolveAnchoredWorkbook} from '../lib/workbook-evidence.ts';
import {prepareTaskBriefCapture} from '../lib/task-brief.ts';
const sample=JSON.parse(await readFile(new URL('../tests/fixtures/library-comparison.json',import.meta.url),'utf8'));
const sources=sample.sources.map(source=>({...source,routeMember:true}));
const catalog=workbookEvidenceCatalog(sources),anchored=structuredClone(sample.content);
const ref=id=>{const source=catalog.find(s=>id.endsWith(':'+s.paperId));if(!source)throw Error('Unknown sample source');return id.slice(0,-source.paperId.length)+source.key;};
for(const dimension of anchored.dimensions)for(const cell of dimension.cells){
  const source=catalog.find(s=>s.paperId===cell.paperId);
  cell.quoteIds=cell.status==='missing'?[]:(cell.quotes||[cell.quote]).map(text=>{const quote=source.quotes.find(q=>q.text===text);if(!quote)throw Error('Unlocated sample quote');return quote.id;});
  cell.paperId=source.key;delete cell.quote;delete cell.quotes;
}
anchored.comparison.evidenceIds=anchored.comparison.evidenceIds.map(ref);
for(const step of anchored.task.steps)step.evidenceIds=step.evidenceIds.map(ref);
resolveAnchoredWorkbook(anchored,sources);
const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
for await(const path of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+path});
const owner='browser-acceptance-owner-001',space='acceptance-library',track='acceptance-quantum';
const acceptancePort=Number(process.env.PI_BROWSER_TEST_PORT||8146);
const controlPort=Number(process.env.PI_BROWSER_TEST_CONTROL_PORT||8147);
let mode='',failed=false,corrected=false,counts={draft:0,review:0,repair:0};
const graphNeighbor=(source,kind)=>({canonicalId:source.canonicalId,title:source.title,authors:source.authors,url:source.url,year:'2021',kind,provider:'Semantic Scholar'});
const references=[graphNeighbor(sources[1],'reference'),...Array.from({length:3},(_,index)=>({
  canonicalId:'fixture:reference-'+index,title:'External reference '+(index+1),authors:'Fixture author',url:'https://example.test/reference/'+index,year:'2020',kind:'reference',provider:'Semantic Scholar',
}))];
const mf=new Miniflare({host:'127.0.0.1',port:acceptancePort,cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],bindings:{DEEPSEEK_API_KEY:'sk-isolated-browser-fixture-no-provider-access'},modulesRoot:root,assets:{directory:fileURLToPath(new URL('../dist/client/',import.meta.url)),binding:'ASSETS',routerConfig:{has_user_worker:true,invoke_user_worker_ahead_of_assets:true}},modules:[{type:'ESModule',path:root+'browser-acceptance-entry.js',contents:`import app from './index.js';export default{async fetch(r,e,c){const u=new URL(r.url);
if(u.pathname==='/__acceptance/empty-library'||u.pathname==='/__acceptance/paging-library'){
 const id=crypto.randomUUID(),guest='manual-reader-'+crypto.randomUUID();
 await e.DB.batch([
   e.DB.prepare("INSERT INTO research_spaces(id,owner_user_id,name,member_name) VALUES(?,?,?,?)")
     .bind(id,'anonymous:'+guest,'My Papers','Test reader'),
   e.DB.prepare("INSERT INTO monitor_runs(id,space_id,auto_search_enabled) VALUES(?,?,0)").bind(crypto.randomUUID(),id),
   ...(u.pathname==='/__acceptance/paging-library'?[e.DB.prepare(
     "WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<65) "+
     "INSERT INTO monitored_papers(id,space_id,canonical_id,title,authors,venue,url,horizon,discovered_at) "+
     "SELECT ?1||'-'||n,?1,'fixture:paging-'||n,'Page change '||n,'Test reader','Pagination fixture','https://example.test/'||n,'years','2026-06-01' FROM seq"
   ).bind(id)]:[]),
 ]);
 return new Response(null,{status:302,headers:{Location:'/?lang=zh#library?space='+id,'Set-Cookie':'pi_anonymous_workspace='+guest+'; Path=/; SameSite=Lax'}});
}
if(u.pathname==='/__acceptance/figure-bytes')return e.TEST_FIGURE_BYTES.fetch(r);
if(u.pathname==='/__acceptance/start')return new Response(null,{status:302,headers:{Location:'/#library?space=${space}&q=erasure','Set-Cookie':'pi_anonymous_workspace=${owner}; Path=/; SameSite=Lax'}});
if(u.pathname==='/__acceptance/reset'){await e.DB.batch(['DELETE FROM research_comparison_artifacts','DELETE FROM research_workbook_attempts','DELETE FROM research_comparison_workbooks'].map(sql=>e.DB.prepare(sql)));await e.DB.prepare("UPDATE library_graph_checks SET status='ready',result_json=?,retry_at=0,lease_until=0,lock_token=NULL WHERE paper_id=?").bind(${JSON.stringify(JSON.stringify({items:[graphNeighbor(sources[0],'citation'),references[1],references[2]],offsets:{references:-1,citations:-1},errors:[],limited:false}))},${JSON.stringify(sources[1].id)}).run();return new Response('reset');}
if(u.pathname==='/__acceptance/release'){await e.DB.prepare('UPDATE research_comparison_workbooks SET retry_at=0,lease_until=0').run();return new Response('released');}
if(u.pathname==='/_next/image'&&u.searchParams.get('url')?.startsWith('/pi-'))return e.ASSETS.fetch(new Request(new URL(u.searchParams.get('url'),r.url)));
if(u.pathname.startsWith('/_next/')||/\\.(png|svg|ico|woff2?)$/.test(u.pathname))return e.ASSETS.fetch(r);
if(r.headers.get('x-acceptance-credential')!=='none' && r.headers.get('cookie')?.includes('pi_anonymous_workspace=') && u.pathname.startsWith('/api/')){
  const headers=new Headers(r.headers);headers.set('cookie',headers.get('cookie')+'; pi_deepseek_api_key=sk-isolated-browser-fixture-no-provider-access');
  r=new Request(r,{headers});
}
return app.fetch(r,e,c)}}`},...modules],
// The WebKit automation protocol can omit Blob bodies. Read the bytes
// received by the local fixture itself, once, without writing them to disk.
serviceBindings:{TEST_FIGURE_BYTES: (() => {
 let pending;
 return async request=>{
  const id=new URL(request.url).searchParams.get('id');
  if(!id||!/^[0-9a-f-]{36}$/.test(id))return new Response(null,{status:400});
  if(request.method==='POST'){
   if(request.headers.get('content-type')!=='application/octet-stream'||Number(request.headers.get('content-length'))>2000000)return new Response(null,{status:400});
   const bytes=await request.arrayBuffer();
   if(!bytes.byteLength||bytes.byteLength>2000000)return new Response(null,{status:400});
   pending={id,bytes};return new Response(null,{status:204});
  }
  if(request.method!=='GET'||id!==pending?.id)return new Response(null,{status:404});
  const {bytes}=pending;pending=undefined;
  return new Response(bytes,{headers:{'Cache-Control':'no-store'}});
 }
})()},outboundService:async request=>{
  const url=new URL(request.url);
  if(url.hostname==='api.crossref.org' && decodeURIComponent(url.pathname).startsWith('/works/10.5555/manual.')){
    const doi=decodeURIComponent(url.pathname).slice('/works/'.length);
    if(doi.endsWith('.missing'))return new Response('',{status:404});
    return Response.json({message:{type:'journal-article',DOI:doi,
      title:['Stable estimates for $n<k$ and $r>k$'],author:[{given:'Ada',family:'Li'}],
      'container-title':['Journal of Test Cases'],'published-online':{'date-parts':[[2024,3]]},
      ...(doi.endsWith('.withdrawn')?{'updated-by':[{type:'withdrawal'}]}:{}),
      ...(doi.endsWith('.brief')?{}:{abstract:'<jats:p>Our proof assumes 0 < ε < 1 and r > k. We report the hypotheses separately so that the expected error cannot be compared with a uniform bound for all input matrices.</jats:p>'})}});
  }
  if(url.hostname==='api.datacite.org'&&decodeURIComponent(url.pathname)==='/dois/10.48550/arxiv.2401.12345'){
    return Response.json({data:{id:'10.48550/arxiv.2401.12345',attributes:{url:'https://arxiv.org/abs/2401.12345',
      titles:[{title:'A preprint on a different task'}],creators:[{familyName:'Li',givenName:'Ada'}],
      publicationYear:2024,descriptions:[{descriptionType:'Abstract',description:'Our note describes a constrained problem of finite dimensional approximation. The text concerns an example only and does not claim optimality for the general setting.'}]}}});
  }
  if(url.hostname==='arxiv.org'&&url.pathname==='/html/9901.12345')return new Response(
    '<meta name="citation_title" content="快报论文 4"><div id="watermark-tr">arXiv:9901.12345v1</div><article class="ltx_document"><span class="ltx_personname">Paper author</span><figure id="S1.F1"><img src="setup.png"><figcaption>Figure 1: Experimental setup.</figcaption></figure></article>',
    {headers:{'Content-Type':'text/html;charset=utf-8'}},
  );
  if(url.hostname==='api.semanticscholar.org'&&decodeURIComponent(url.pathname).startsWith('/graph/v1/paper/ARXIV:2610.01941/')){
    const work=(suffix,title)=>({paperId:'test-'+suffix,externalIds:{DOI:'10.1234/'+suffix},title,year:2026,authors:[]});
    if(url.pathname.endsWith('/references'))return Response.json({data:[{citedPaper:work('ref','New external reference')}]});
    if(url.pathname.endsWith('/citations'))return Response.json({data:[{citingPaper:work('cite','New external citing work')}]});
  }
  // Missing fixture data is a permanent miss. An artificial 503 here poisons
  // the shared provider cooldown for unrelated papers in later scenarios.
  if(url.hostname==='arxiv.org')return new Response('No such test article',{status:404});
  if(!url.hostname.endsWith('deepseek.com'))return new Response('External services disabled in isolated browser acceptance',{status:503});
  if(url.pathname.endsWith('/models'))return Response.json({data:[{id:'deepseek-chat'},{id:'deepseek-reasoner'},{id:'deepseek-v4.1-flash'}]});
  const body=await request.json();
  if(body.messages?.length===1&&body.messages[0].content==='Reply OK.')return Response.json({choices:[{finish_reason:'stop',message:{content:'OK'}}]});
  const input=JSON.parse(body.messages?.[1]?.content||'{}');
  if(body.messages?.[0]?.content?.startsWith('Help a reader design a literature research route.')){
    const result=body.messages[0].content.includes('JSON {routes:')?{routes:[{title:'现场量子存储',question:'现场光纤链路中的量子存储节点如何比较？',reason:input.confirmedUnderstanding,firstStep:'比较两项实验的存储时间。',queries:['fiber quantum memory']}]}:
      input.refinements?.length?{understanding:input.refinements.at(-1),suggestion:'先比较存储节点。',question:'',options:[]}:
      {understanding:input.description,suggestion:'可以先选阅读目标。',question:'想先了解什么？',options:['先看全貌','跟踪实验']};
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(result)}}],usage:{prompt_tokens:1,completion_tokens:1}});
  }
  if(!input.requiredCheckIds&&!input.contract?.dimensions&&!input.correction)return new Response('Unrelated model work disabled in browser acceptance',{status:503});
  if(input.requiredCheckIds){
    counts.review++;
    if(mode==='review-rate-limit'&&!failed){failed=true;return Response.json({error:{message:'Isolated provider rate limit'}},{status:429});}
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({verdict:mode==='repair'&&!corrected&&input.requiredCheckIds.includes('comparison')?'unsupported':'supported',checks:input.requiredCheckIds.map(id=>({id,verdict:mode==='repair'&&!corrected&&id==='comparison'?'unsupported':'supported',...(mode==='repair'&&!corrected&&id==='comparison'?{issueType:'repairable'}:{}),paperIds:sources.map(s=>s.id),reason:'Deterministic browser regression reply, not a live academic audit.'}))})}}],usage:{prompt_tokens:1,completion_tokens:1}});
  }
  if(input.correction){
    counts.repair++;corrected=true;
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({patches:[{id:'f1',value:{...anchored.comparison,textEn:'The abstracts do not provide enough shared conditions for a direct comparison.'}}]})}}]});
  }
  counts.draft++;
  if(mode==='draft-invalid-reference-always'||mode==='draft-invalid-reference-once'&&!failed){
    failed=true;const invalid=structuredClone(anchored);invalid.task.steps[0].evidenceIds=['invented:p1'];
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(invalid)}}]});
  }
  if((mode==='draft-json-once'&&!failed)||mode==='draft-json-always'){
    failed=true;return Response.json({choices:[{finish_reason:'stop',message:{content:'invalid JSON fixture'}}]});
  }
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(anchored)}}],usage:{prompt_tokens:1,completion_tokens:1}});
}});
const call=path=>mf.dispatchFetch('http://localhost'+path,{headers:{cookie:'pi_anonymous_workspace='+owner}});
await call('/api/spaces');const db=await mf.getD1Database('DB');
for(const file of ['0063_fair_kulan_gath.sql','0064_watery_veda.sql']){
  const statements=(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8')).split('--> statement-breakpoint').filter(sql=>sql.trim()&&(file.startsWith('0064')||sql.includes('library_graph')||sql.includes('research_route_library')||sql.includes('email_subscriptions')||sql.includes('email_deliveries')));
  await db.batch(statements.map(sql=>db.prepare(sql)));
}
const insert=(table,value)=>db.prepare(`INSERT INTO ${table} (${Object.keys(value).join(',')}) VALUES (${Object.keys(value).map(()=>'?').join(',')})`).bind(...Object.values(value));
await db.batch([
  insert('research_spaces',{id:space,owner_user_id:'anonymous:'+owner,name:'浏览器自动验收 · 隔离论文库',member_name:'Regression'}),
  insert('research_tracks',{id:track,space_id:space,title_zh:'量子编码条件比较',title_en:'Quantum coding conditions',summary_zh:'区分反馈擦除信道与通用编码的条件。',summary_en:'Separate feedback erasure channels and universal coding.',build_status:'ready'}),
  insert('research_problems',{id:'acceptance-question',space_id:space,track_id:track,question:sample.content.questionZh,objective:'Check explicit abstract conditions',scope:'Abstract evidence only',success_criteria:'Preserve qualifications',status:'active',model:'user-entry-v1'}),
  insert('research_problem_actions',{id:'acceptance-action',problem_id:'acceptance-question',space_id:space,track_id:track,kind:'verify',title_zh:'核对反馈约束',title_en:'Verify feedback constraints',status:'accepted'}),
  insert('research_tracks',{id:'acceptance-other',space_id:space,title_zh:'另一条研究路线',title_en:'Another research route',summary_zh:'另一条独立研究问题。',summary_en:'An independent research question.',build_status:'ready'}),
  insert('research_problems',{id:'acceptance-other-question',space_id:space,track_id:'acceptance-other',question:'通用编码需要哪些信道未知条件？',objective:'Check universal coding',scope:'Only this route',success_criteria:'Keep scope',status:'active',model:'user-entry-v1'}),
  insert('research_track_edges',{id:'acceptance-edge',space_id:space,source_track_id:track,target_track_id:'acceptance-other',kind:'supports',relationship_zh:'条件核对',relationship_en:'Check conditions'}),
  insert('research_track_papers',{id:'acceptance-route-only',space_id:space,track_id:track,canonical_id:'demo:route-only',title:'Route-only source',url:'https://example.test/route-only',role:'background',rationale_zh:'路线中保留的背景材料。'}),
  ...sources.flatMap((source,index)=>[
    insert('monitored_papers',{id:source.id,space_id:space,canonical_id:source.canonicalId,title:source.title,authors:source.authors,url:source.url,venue:'arXiv',horizon:'years',discovered_at:index?'2026-01-01':'2026-10-20'}),
    insert('paper_insights',{paper_id:source.id,space_id:space,abstract_text:source.abstractText,reading_focus_zh:source.readingFocusZh,reading_focus_en:source.readingFocusEn,quality_score:90,ever_recommended:1,llm_recommended:1,analysis_source:'deepseek',verification_status:'verified',why_read_zh:'核对摘要所述信道与编码限制。',why_read_en:'Check the stated channel and coding restrictions.'}),
    insert('paper_reading_progress',{id:'progress-'+source.id,space_id:space,paper_id:source.id,status:'queued',note:'erasure: offline browser acceptance source'}),
    insert('research_track_papers',{id:'acceptance-route-'+index,space_id:space,track_id:track,canonical_id:source.canonicalId,title:source.title,authors:source.authors,url:source.url,role:'background',summary_zh:'',summary_en:'',rationale_zh:'自动验收的公开论文摘要。',rationale_en:'Public abstract for browser regression.'}),
  ]),
]);
await db.batch([
  insert('research_paper_edges',{id:'acceptance-cites',space_id:space,source_paper_id:'acceptance-route-0',target_paper_id:'acceptance-route-1',kind:'citation',relation_kind:'cites',confidence:100,evidence_source:'semantic-scholar'}),
  insert('research_paper_edges',{id:'acceptance-similarity',space_id:space,source_paper_id:'acceptance-route-0',target_paper_id:'acceptance-route-1',kind:'similarity',relation_kind:'bibliographic_coupling',confidence:48,evidence_source:'semantic-scholar',relationship_zh:'共享 2 篇参考文献',relationship_en:'2 shared references'}),
]);
await db.batch([
  insert('monitored_papers',{id:'acceptance-intake-alpha',space_id:space,canonical_id:'fixture:intake-alpha',title:'Search intake fixture Alpha',authors:'Example author',url:'https://example.test/intake-alpha',venue:'Fixture',horizon:'years'}),
  insert('monitored_papers',{id:'acceptance-intake-beta',space_id:space,canonical_id:'fixture:intake-beta',title:'Search intake fixture Beta',authors:'Example author',url:'https://example.test/intake-beta',venue:'Fixture',horizon:'years'}),
  insert('research_map_evidence_proposals',{id:'acceptance-pending',space_id:space,track_id:track,paper_id:'acceptance-intake-alpha',rationale_zh:'核对擦除信道的反馈约束。'}),
  insert('research_map_evidence_proposals',{id:'acceptance-pending-other',space_id:space,track_id:'acceptance-other',paper_id:'acceptance-intake-beta',rationale_zh:'核对通用编码的先验条件。'}),
]);
const storedGraph=(source,items)=>insert('library_graph_checks',{
  paper_id:source.id,space_id:space,status:'ready',checked_at:'2026-10-20T00:00:00.000Z',
  result_json:JSON.stringify({items,offsets:{references:-1,citations:-1},errors:[],limited:false}),
});
await db.batch([
  storedGraph(sources[0],[...references,{...references[1],canonicalId:'fixture:later-study',title:'Later citing study',kind:'citation',year:'2024'}]),
  storedGraph(sources[1],[graphNeighbor(sources[0],'citation'),references[1],references[2]]),
]);
await db.batch(Array.from({length:61},(_,index)=>[
  insert('monitored_papers',{id:'acceptance-filler-'+String(index).padStart(3,'0'),space_id:space,canonical_id:'fixture:filler-'+index,title:'Erasure pagination fixture '+index,authors:'Regression fixture',venue:'Synthetic pagination record',url:'https://example.test/'+index,horizon:'years',discovered_at:'2026-06-01'}),
  insert('paper_reading_progress',{id:'filler-progress-'+index,space_id:space,paper_id:'acceptance-filler-'+String(index).padStart(3,'0'),status:'queued',note:'erasure pagination fixture'}),
]).flat());
const shareSpace='acceptance-share', sharePapers=Array.from({length:8},(_,index)=>({
  id:'acceptance-share-paper-'+index,canonicalId:'fixture:shared-'+index,
  title:index===7?'仅供空间查看的候选':'快报论文 '+(index+1),
  authors:'Paper author',venue:'Fixture Journal',
  doi:({0:'10.1103/PRXQuantum.3.020341',1:'10.1088/2058-9565/aec62d'})[index]??null,
  url:index===3?'https://arxiv.org/abs/9901.12345':'https://example.test/shared/'+index,
  publishedAt:'2026-10-01',abstractText:'Raw source evidence',
  source:'fixture',horizon:'days',
}));
const shareImage=await readFile(new URL('../public/brief-demo/thumbs/fitzke-star-qkd-figure-1.webp',import.meta.url));
await db.batch([
  insert('research_spaces',{id:shareSpace,owner_user_id:'anonymous:'+owner,name:'分享验收空间',member_name:'Regression'}),
  insert('monitor_runs',{id:'share-run',space_id:shareSpace,auto_search_enabled:0}),
  ...sharePapers.map(({id,canonicalId,title,authors,venue,doi,url})=>insert('monitored_papers',{
    id,space_id:shareSpace,canonical_id:canonicalId,title,authors,venue,doi,url,horizon:'days',
  })),
  ...[4,7].map(index=>insert('paper_thumbnails',{
    paper_key:`space:${shareSpace}:${sharePapers[index].id}`,state:'ready',image:Uint8Array.from(shareImage).buffer,
    metadata_json:JSON.stringify({label:'2',sourceUrl:'https://example.test/figure/'+index,credit:'Fixture author',version:'published',license:'by/4.0'}),
  })),
  insert('paper_thumbnails',{paper_key:`space:${shareSpace}:${sharePapers[2].id}`,state:'ready',metadata_json:'{incomplete'}),
  ...['old','new'].map((edition,index)=>insert('monitor_scan_jobs',{
    id:'share-fixture-'+edition,space_id:shareSpace,status:'ready',
    started_at:'2026-10-2'+(index+1)+'T07:00:00Z',completed_at:'2026-10-2'+(index+1)+'T08:00:00Z',
  })),
  insert('share_snapshots',{id:'math-share-format-fixture',token:'math-share-format-regression',space_id:shareSpace,kind:'paper',locale:'en',
    title:'Measured $m_{1}$',payload:JSON.stringify({version:1,kind:'paper',locale:'en',spaceName:'Formula example',createdAt:'2026-10-21T08:00:00Z',papers:[{
      ...sharePapers[0],title:'Measured $m_{1}$',summaryEn:'The ratio is $z_{2}=\\frac{1}{2}$.',summaryZh:'比值为 $z_{2}=\\frac{1}{2}$。',
    }]})}),
  insert('share_snapshots',{id:'old-share-format-fixture',token:'legacy-share-format-regression',space_id:shareSpace,kind:'paper',locale:'zh',
    title:'旧版论文快照',payload:JSON.stringify({version:1,kind:'paper',locale:'zh',spaceName:'分享验收空间',createdAt:'2026-10-21T08:00:00Z',papers:[{
      ...sharePapers[0],summaryZh:'旧版保存的速览',whyReadZh:'旧版推荐理由',
    }]})}),
]);
for(const [index,edition] of ['old','new'].entries()){
  const selection=edition==='old'?sharePapers.slice(0,7):sharePapers.slice(4,6);
  const statement=await prepareTaskBriefCapture(db,shareSpace,'share-fixture-'+edition,'工作区私有检索范围',{
    briefDate:'2026-10-2'+(index+1),status:'ready',headlineZh:'',headlineEn:'',overviewZh:'',overviewEn:'',
    signalsZh:[],signalsEn:[],readingPlanZh:[],readingPlanEn:[],metrics:{},model:'fixture',
  },sharePapers,selection.map(paper=>({
    canonicalId:paper.canonicalId,recommended:true,isPaper:true,verificationStatus:'verified',verificationCoverageScore:90,
    screeningReason:'内部评审描述',researchProblemId:'private-question',summaryZh:'论文速览',summaryEn:'',
    contributionZh:'论文贡献',contributionEn:'',whyReadZh:edition==='old'?'旧期快报保存的推荐理由':'最新一期的推荐理由',whyReadEn:'',
    readingFocusZh:'核对论文中的实验条件',readingFocusEn:'',limitationsZh:'只适用于本文条件',limitationsEn:'',
  })),selection.map(paper=>paper.canonicalId));
  await statement.run();
}
// The fixture has an explicit control plane outside the deployed application.
const {createServer}=await import('node:http');
// Separate local-only port keeps test controls out of application requests.
// A test can spend several seconds in the browser between setting the scenario
// and reading its counters. Do not reuse a socket across the idle timeout.
const controls=createServer(async(req,res)=>{res.setHeader('Connection','close');const url=new URL(req.url,`http://127.0.0.1:${controlPort}`);if(url.pathname==='/scenario'){mode=url.searchParams.get('mode')||'';failed=false;corrected=false;counts={draft:0,review:0,repair:0};res.end('ok');}else if(url.pathname==='/counts'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(counts));}else{res.statusCode=404;res.end();}});
await new Promise(resolve=>controls.listen(controlPort,'127.0.0.1',resolve));
await mf.ready;console.log(`Isolated browser acceptance: http://127.0.0.1:${acceptancePort}/__acceptance/start`);
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{controls.close();await mf.dispose();process.exit(0);});
