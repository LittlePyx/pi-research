import {Miniflare} from 'miniflare';
import {glob,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {initialQuantumScope,quantumNetworkPapers,quantumPapers,quantumScope} from '../lib/quantum-experiment-preview.mjs';
import {seedQuantumWorkspace} from '../lib/quantum-workspace.ts';

const origin='http://127.0.0.1:8148';
const owner='quantum-experiment-local-001';
const name='量子物理实验';
const root=fileURLToPath(new URL('../dist/server/',import.meta.url));
const modules=[];
for await(const path of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+path});
const preview=new Miniflare({
  host:'127.0.0.1',port:8148,cf:false,d1Databases:['DB'],
  d1Persist:fileURLToPath(new URL('../outputs/quantum-preview-d1/',import.meta.url)),
  compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  modulesRoot:root,
  assets:{directory:fileURLToPath(new URL('../dist/client/',import.meta.url)),binding:'ASSETS',routerConfig:{has_user_worker:true,invoke_user_worker_ahead_of_assets:true}},
  modules:[{type:'ESModule',path:root+'quantum-preview-entry.js',contents:`import app from './index.js';export default {async fetch(r,e,c){
    const u=new URL(r.url);
    if(u.pathname==='/__quantum/start'){
      const fields=await e.DB.prepare('SELECT id FROM research_spaces WHERE owner_user_id=? AND name=?').bind('anonymous:${owner}','${name}').first();
      if(!fields)return new Response('Local space is starting',{status:503});
      return new Response(null,{status:302,headers:{Location:'/#today?space='+fields.id,'Set-Cookie':'pi_anonymous_workspace=${owner}; Path=/; SameSite=Lax; Max-Age=2592000'}});
    }
    if(u.pathname==='/_next/image'&&u.searchParams.get('url')?.startsWith('/pi-'))return e.ASSETS.fetch(new Request(new URL(u.searchParams.get('url'),r.url)));
    if(u.pathname.startsWith('/_next/')||/\\.(png|svg|ico|woff2?)$/.test(u.pathname))return e.ASSETS.fetch(r);
    return app.fetch(r,e,c);
  }};`},...modules],
  outboundService:async()=>new Response('The local reading preview uses saved papers',{status:503}),
});

async function api(path,method='GET',data) {
  const response=await preview.dispatchFetch(origin+path,{method,headers:{cookie:'pi_anonymous_workspace='+owner,'content-type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  if(!response.ok)throw Error(`${method} ${path} returned ${response.status}: ${await response.text()}`);
  return response.json();
}

try{
  const {spaces}=await api('/api/spaces');
  const existing=spaces.find(item=>item.name===name);
  const space=existing||(await api('/api/spaces','POST',{name,description:quantumScope,preferredLocale:'zh'})).space;
  const db=await preview.getD1Database('DB');
  for(const [table,file] of [['library_graph_checks','0063_fair_kulan_gath.sql'],['research_maintenance','0064_watery_veda.sql']]){
    if(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first())continue;
    const sql=await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8');
    await db.batch(sql.split('--> statement-breakpoint').filter(statement=>statement.trim()&&(table!=='library_graph_checks'||/library_graph|research_route_library/.test(statement))).map(statement=>db.prepare(statement)));
  }
  const insert=(table,value)=>db.prepare(`INSERT OR IGNORE INTO ${table} (${Object.keys(value).join(',')}) VALUES (${Object.keys(value).map(()=>'?').join(',')})`).bind(...Object.values(value));
  const paperId=paper=>paper.key+'-'+space.id;
  const routes=[
    {key:'quantum-platforms',titleZh:'量子纠错实验 · 装置、读出与指标',titleEn:'Quantum error correction experiments',
      summaryZh:'从中性原子三区装置和超导腔实时纠错读起，联合核对两类实验的指标和适用边界。',
      summaryEn:'Compare device layout, readout and measured outcomes without combining unlike benchmarks.',papers:quantumPapers,discoveredAt:Date.parse('2026-11-23T00:00:00Z')},
    {key:'quantum-network',titleZh:'量子网络与互联',titleEn:'Quantum networking and interconnects',
      summaryZh:'从在用光纤上的纠缠分发读起，接着看多节点量子存储和量子点授时。沿着节点、光纤、探测三个环节记录距离、保真度、存储时间和同步误差。',
      summaryEn:'Read deployed-fiber experiments on heralded entanglement, multinode memories and optical time transfer.',papers:quantumNetworkPapers,discoveredAt:Date.now()},
  ];
  const initialNotes=new Map([
    ['neutral-atoms','已对照原文图 1a。三区分别是存储、纠缠与读出，原子搬运把三类操作分开。下一步核对哪部分逻辑保真度依赖后选择，并记录保留样本口径。对照时单独列出连续纠错存储寿命。'],
    ['break-even','已对照图 1 的编码、光子损失检测与反馈流程。论文正文报告约 16% 的寿命提升，基线是该装置中由最低两个 Fock 态编码的物理比特。下一步把寿命基线和拟合区间记入对照表。'],
  ]);
  const newPapers=new Set();
  for(const paper of [...quantumPapers,...quantumNetworkPapers]){
    if(!await db.prepare('SELECT 1 FROM monitored_papers WHERE space_id=? AND id=?').bind(space.id,paperId(paper)).first())newPapers.add(paper.key);
  }
  await db.batch([
    db.prepare('UPDATE research_spaces SET description=? WHERE id=? AND description=?').bind(quantumScope,space.id,initialQuantumScope),
    ...routes.flatMap(route=>{
      const routeId=route.key+'-'+space.id;
      return [insert('research_tracks',{id:routeId,space_id:space.id,title_zh:route.titleZh,title_en:route.titleEn,summary_zh:route.summaryZh,summary_en:route.summaryEn,build_status:'ready'}),
        ...route.papers.flatMap((paper,index)=>[
          insert('monitored_papers',{id:paperId(paper),space_id:space.id,canonical_id:'doi:'+paper.doi,doi:paper.doi,title:paper.title,authors:paper.authors,venue:paper.venue,url:'https://doi.org/'+paper.doi,published_at:paper.date,horizon:'years',discovered_at:new Date(route.discoveredAt-index*1000).toISOString()}),
          insert('paper_insights',{space_id:space.id,paper_id:paperId(paper),abstract_text:paper.excerpt+' […]',summary_zh:paper.finding,contribution_zh:paper.finding,why_read_zh:paper.reason,
            reading_focus_zh:paper.focus,limitations_zh:paper.limit,analysis_source:'manual_editorial',ever_recommended:1,verification_status:'verified'}),
          insert('research_track_papers',{id:routeId+'-'+paper.key,space_id:space.id,track_id:routeId,canonical_id:'doi:'+paper.doi,doi:paper.doi,title:paper.title,authors:paper.authors,url:'https://doi.org/'+paper.doi,venue:paper.venue,role:paper.key==='atom-theory'?'background':'milestone',position:index,summary_zh:paper.finding,rationale_zh:paper.reason}),
        ]),
      ];
    }),
  ]);
  await seedQuantumWorkspace(db,space.id);
  for(const paper of [...quantumPapers,...quantumNetworkPapers]){
    const note=initialNotes.get(paper.key)||paper.note;
    if(!note||!newPapers.has(paper.key))continue;
    const id=paperId(paper);
    await api('/api/library','PATCH',{spaceId:space.id,paperId:id,status:'queued',note});
    await api('/api/feedback','POST',{spaceId:space.id,paperId:id,kind:'save',value:true});
  }
  await preview.ready;
  console.log(origin+'/__quantum/start');
  console.log(origin+'/#today?space='+space.id);
  for(const route of routes)console.log(origin+'/#thread/'+route.key+'-'+space.id+'/evidence?space='+space.id);
}catch(error){await preview.dispose();throw error;}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await preview.dispose();process.exit(0);});
