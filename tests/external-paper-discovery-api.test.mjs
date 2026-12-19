import assert from 'node:assert/strict';
import test from 'node:test';
import {glob,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Miniflare} from 'miniflare';

test('external recommendations are scoped, reusable and can be explored before explicit route nomination',{timeout:60000},async()=>{
  const root=fileURLToPath(new URL('../dist/server/',import.meta.url)), modules=[];
  for await(const path of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+path});
  const seed='a'.repeat(40),related='b'.repeat(40),child='c'.repeat(40),owner='external-discovery-fixture-0001';
  let calls=0,fail=false;
  const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,
    modules:[{type:'ESModule',path:root+'discovery-fixture.js',contents:`import app from './index.js';export default{async fetch(r,e,c){if(new URL(r.url).pathname==='/fixture'){const {sql,args}=await r.json();return Response.json(await e.DB.prepare(sql).bind(...args).all())}return app.fetch(r,e,c)}}`},...modules],
    outboundService:async request=>{
      calls++;
      if(fail)return new Response('Temporarily down',{status:503});
      const url=new URL(request.url);
      if(url.pathname.endsWith('/references')||url.pathname.endsWith('/citations')){
        assert.equal(url.searchParams.get('limit'),'50');
        if(url.pathname.endsWith('/citations'))return Response.json({data:[]});
        return Response.json({data:[0,1].map(i=>({citedPaper:{paperId:String(i+1).repeat(40),title:'Shared source '+i,
          externalIds:{DOI:'10.1234/shared'+i}}})),next:50});
      }
      if(url.pathname.includes('/graph/v1/paper/'))return Response.json({paperId:seed});
      assert.equal(url.origin,'https://api.semanticscholar.org');
      assert.ok(url.pathname.startsWith('/recommendations/v1/papers/forpaper/'));
      const item=url.pathname.endsWith(seed)?related:child;
      return Response.json({recommendedPapers:[{paperId:item,title:'Provider verified '+item,venue:'Fixture',year:2024,
        externalIds:{DOI:'10.1234/'+item},authors:[{name:'Verified Author'}]},
        {paperId:item,title:'Duplicate provider row'},{paperId:'invalid',title:'Bad identifier'}]});
    }});
  async function call(path,body,as=owner,status=200){
    const response=await mf.dispatchFetch('http://localhost'+path,{method:'POST',headers:{cookie:'pi_anonymous_workspace='+as,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const raw=await response.text();assert.equal(response.status,status,raw.slice(0,700));return JSON.parse(raw);
  }
  const sql=(statement,...args)=>call('/fixture',{sql:statement,args}).then(row=>row.results);
  const api=(extra={},as=owner,status=200)=>call('/api/paper-discovery',{spaceId:'space',paperId:'root',action:'discover',...extra},as,status);
  try{
    await api({},owner,404);
    for(const file of ['0063_fair_kulan_gath.sql','0064_watery_veda.sql']){
      const migration=await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8');
      for(const step of migration.split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean))await sql(step);
    }
    await sql("INSERT INTO research_spaces(id,owner_user_id,name,member_name) VALUES('space',?,'Space','User')",'anonymous:'+owner);
    await sql("INSERT INTO monitored_papers(id,space_id,canonical_id,title,url,horizon) VALUES('root','space','doi:10.1234/seed','Origin','https://doi.org/10.1234/seed','years')");
    await sql("INSERT INTO research_tracks(id,space_id,title_zh,title_en) VALUES('route','space','路线','Route')");
    await api({},'unrelated-fixture-owner-00022',404);
    await api({externalId:related},owner,404);
    await sql("INSERT INTO monitored_papers(id,space_id,canonical_id,title,url,horizon) VALUES('no-id','space','title:fixture','No identifier','https://example.org/paper','years')");
    assert.equal((await api({paperId:'no-id'})).status,'missing_id');
    assert.equal(calls,0);
    const first=await api();assert.equal(first.status,'ready');assert.deepEqual(first.papers.map(p=>p.id),[related]);
    assert.equal(calls,2);assert.deepEqual(first.tracks,[{id:'route',zh:'路线',en:'Route'}]);
    assert.deepEqual(await api(),first);assert.equal(calls,2);
    const next=await api({externalId:related});
    assert.equal(next.papers[0].id,child);assert.equal(calls,3);
    await api({action:'evidence',id:child},owner,404);
    const items=[0,1].map(i=>({kind:'reference',title:'Shared source '+i,canonicalId:'doi:10.1234/shared'+i,
      url:'https://doi.org/10.1234/shared'+i,authors:'',year:'',provider:'Semantic Scholar'}));
    await sql("INSERT INTO library_graph_checks(paper_id,space_id,status,result_json,checked_at) VALUES('root','space','ready',?,CURRENT_TIMESTAMP)",JSON.stringify({items}));
    const externalMap=await api({action:'evidence',id:related});
    assert.equal(externalMap.status,'sampled');assert.equal(externalMap.references,2);
    assert.equal(externalMap.map.origin.external,true);assert.equal(externalMap.map.papers[0].id,'root');
    assert.deepEqual(externalMap.map.edges[0].evidence.map(work=>work.url).sort(),items.map(item=>item.url));
    assert.deepEqual(await api({action:'evidence',id:related}),externalMap);assert.equal(calls,5);
    assert.deepEqual(await sql('SELECT count(*) AS n FROM monitored_papers'),[{n:2}]);
    await api({action:'candidate',id:child,trackId:'route'},owner,404);
    const saved=await api({action:'candidate',id:related,trackId:'route'});assert.equal(saved.saved,true);
    assert.deepEqual(await api({action:'candidate',id:related,trackId:'route'}),saved);
    const [proposal]=await sql('SELECT status,rationale_en FROM research_map_evidence_proposals');
    assert.equal(proposal.status,'pending');assert.match(proposal.rationale_en,/Origin/);
    assert.deepEqual(await sql('SELECT count(*) AS n FROM research_track_papers'),[{n:0}]);
    await sql("UPDATE external_paper_discovery SET retry_at=0 WHERE origin='doi:10.1234/seed'");fail=true;
    const unavailable=await api();assert.equal(unavailable.status,'unavailable');assert.deepEqual(unavailable.papers,first.papers);
  }finally{await mf.dispose();}
});
