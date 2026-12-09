import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { publicVenueHeads } from '../lib/discovery/venue-heads.ts';
import { createCrossrefReader } from '../lib/discovery/crossref-reader.ts';
import { discoverOnlineJournalWorks } from '../lib/discovery/journal-online.ts';

test('identical endpoints share one response; another offset remains a real request', async()=>{
  let n=0;
  const reader=createCrossrefReader(async()=>{n++;return Response.json({message:{items:[]}})});
  const url=new URL('https://api.crossref.org/works?rows=30&offset=0');
  const deadline=Date.now()+5000;
  await Promise.all([reader.read(url,'search',deadline,'a'),reader.read(new URL('https://api.crossref.org/works?offset=0&rows=30'),'search',deadline,'b')]);
  url.searchParams.set('offset','30');await reader.read(url,'search',deadline,'a');
  assert.equal(n,2);assert.equal(reader.trace['reused:b'],1);
});

const ids=['1234-567X','9876-5432'], topic='exoplanet transit velocity mass';
const seed = ids.flatMap(id=>['a','b'].map(i=>({ISSN:[id],DOI:id+i,'container-title':[id],title:[topic]})));
const work=(id,n)=>({ISSN:[id],DOI:'d'+n,title:[topic],'published-online':{'date-parts':[[2026,12,9]]}});
const page=(items,total=items.length)=>({items,'total-results':total});

test('a live grouped directory includes today on page two and saves complete per-journal pages', async()=>{
  const all=Array.from({length:241},(_,i)=>work(i===240?ids[1]:ids[0],i));
  const saved=new Map(),net=[];
  const result=await discoverOnlineJournalWorks([topic],'2026-12-09',async u=>{
    net.push(u.pathname);if(u.searchParams.has('query.bibliographic'))return page(seed);
    assert.match(u.searchParams.get('filter'),/issn:1234-567X,issn:9876-5432/);
    const offset=Number(u.searchParams.get('offset'));return page(all.slice(offset,offset+240),241);
  },async (u,p)=>saved.set(u.pathname+'?'+u.searchParams.get('offset'),p));
  assert.equal(net.length,3);assert.equal(result.feeds[1].works[0].DOI,'d240');
  assert.equal(saved.get('/journals/1234-567X/works?80').items.length,80);
  assert.equal(saved.get('/journals/9876-5432/works?0')['total-results'],1);
});
test('an incomplete or ambiguous grouped result falls back to every selected journal',async()=>{
  for(const broken of [page([{}]),page([],481),page([work(ids[0],1),work(ids[0],1)])]){
    const recovered=[];
    const r=await discoverOnlineJournalWorks([topic],'2026-12-09',async u=>{
      if(u.searchParams.has('query.bibliographic'))return page(seed);
      if(u.pathname==='/works')return broken;
      const id=u.pathname.split('/')[2];recovered.push(id);return page([work(id,id)]);
    },async()=>{throw Error('must not cache incomplete batch')});
    assert.deepEqual(recovered.sort(),[...ids].sort());assert.ok(r.feeds.every(f=>f.works.length===1));
  }
});
test('a shared live index check validates unchanged public heads and refreshes every changed or uncertain head',async()=>{
  const sql=new DatabaseSync(':memory:');
  const db={prepare(source){const stmt=sql.prepare(source);let args=[];
    return {bind(...v){args=v;return this},async run(){return stmt.run(...args)},async first(){return stmt.get(...args)},async all(){return {results:stmt.all(...args)}}};
  }};
  let seq=0, changes=page([]);const calls=[];
  const go=async()=>{
    const read=publicVenueHeads(db,ids,async u=>{calls.push(u);if(u.pathname==='/works')return changes;
      return page([{ISSN:[u.pathname.split('/')[2]],DOI:'v'+(++seq)}])},{});
    return Promise.all(ids.map(id=>read(new URL('https://api.crossref.org/journals/'+id+'/works?sort=published&order=desc&offset=0&rows=30&filter=from-pub-date:2026-11-26,until-pub-date:2026-12-09'),'journal:'+id)));
  };
  const original=await go();calls.length=0;assert.deepEqual(await go(),original);assert.equal(calls.length,1);
  assert.match(calls[0].searchParams.get('filter'),/from-index-date/);
  changes=page([{ISSN:[ids[1]]}]);calls.length=0;const updated=await go();assert.equal(calls.length,2);
  assert.deepEqual(updated[0],original[0]);assert.notDeepEqual(updated[1],original[1]);
  changes=page([],101);calls.length=0;await go();assert.equal(calls.length,3);sql.close();
});
test('each scan checks the full live DOI manifest, reuses identical revisions and fetches new or corrected entries',async()=>{
  const date = '2026-12-09';
  const version=(id,n,revision)=>({...work(id,n),indexed:{timestamp:revision}});
  const unchanged=version(ids[0],1,100), old=version(ids[1],2,101), removed=version(ids[0],3,102);
  const revised={...version(ids[1],2,110),title:[topic+' corrected']},added=version(ids[0],4,111);
  const manifest=[unchanged,revised,added].map(({ISSN,DOI,indexed})=>({ISSN,DOI,indexed}));
  const requests=[];
  const read=async u=>{
    requests.push(u);
    if(u.searchParams.has('query.bibliographic'))return page(seed);
    if(u.searchParams.get('select')==='ISSN,DOI,indexed'){
      assert.match(u.searchParams.get('filter'),/until-online-pub-date:2026-12-09/);
      return page(manifest);
    }
    assert.deepEqual(new Set(u.searchParams.get('filter').split(',')),new Set(['doi:d2','doi:d4']));
    return page([revised,added]);
  };
  const result=await discoverOnlineJournalWorks([topic],date,read,async()=>{},async()=>[unchanged,old,removed]);
  assert.equal(requests.length,3);
  assert.deepEqual(result.feeds.flatMap(f=>f.works.map(w=>w.DOI)).sort(),['d1','d2','d4']);
  assert.equal(result.feeds[1].works[0].title[0],topic+' corrected');
  const warmed=[unchanged,revised,added];requests.length=0;
  await discoverOnlineJournalWorks([topic],date,read,async()=>{},async()=>warmed);
  assert.equal(requests.length,2);assert.equal(requests[1].searchParams.get('select'),'ISSN,DOI,indexed');
});
