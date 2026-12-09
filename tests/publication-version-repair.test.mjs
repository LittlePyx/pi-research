import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {repairPublicationVersions} from '../lib/publication-version-repair.ts';
import {projectBriefPublicationVersions} from '../lib/task-brief.ts';

function fixture() {
  const sql=new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE research_spaces(id TEXT PRIMARY KEY);
    INSERT INTO research_spaces VALUES('s'),('another');
    CREATE TABLE monitored_papers(id TEXT PRIMARY KEY,space_id TEXT,canonical_id TEXT,title TEXT,venue TEXT,url TEXT,doi TEXT,published_at TEXT);
    INSERT INTO monitored_papers VALUES('p','s','arxiv:2611.12345','A measurement using photometry','arXiv','https://arxiv.org/abs/2611.12345','10.48550/arxiv.2611.12345','2026-11-13');`);
  const db={prepare(query){
    let args=[];
    return {bind(...value){args=value;return this},async first(){return sql.prepare(query).get(...args)},async all(){return {results:sql.prepare(query).all(...args)}},
      async run(){return {meta:{changes:sql.prepare(query).run(...args).changes}}}};
  },async batch(queries){sql.exec('BEGIN');try{const r=[];for(const q of queries)r.push(await q.run());sql.exec('COMMIT');return r;}catch(e){sql.exec('ROLLBACK');throw e;}}};
  const paper=()=>sql.prepare("SELECT * FROM monitored_papers WHERE id='p'").get();
  return {sql,db,paper};
}
const doi='10.1000/measurement',relation=(type='IsVersionOf',id=doi)=>({relationType:type,relatedIdentifierType:'DOI',relatedIdentifier:id});
const deposit=(links=[relation()])=>({data:{id:'10.48550/arxiv.2611.12345',attributes:{relatedIdentifiers:links}}});
const publication=(extra={})=>({message:{DOI:doi,type:'journal-article',title:['A measurement using photometry'],'container-title':['Signals'],
  'published-online':{'date-parts':[[2026,12,9]]},'published-print':{'date-parts':[[2027,1,1]]},...extra}});

test('old preprint with an explicit version relationship is repaired once; frozen evidence and editorial order survive projection',async()=>{
  const {db,sql,paper}=fixture(),requests=[];
  const read=async url=>{requests.push(url);return url.includes('datacite.org')?deposit():publication()};
  try{
    const [first]=await repairPublicationVersions(db,'s',[paper()],read);
    assert.deepEqual(requests.map(u=>new URL(u).hostname),['api.datacite.org','api.crossref.org']);
    assert.equal(first.status,'repaired');assert.equal(first.journalPublishedOnline,'2026-12-09');assert.equal(paper().url,'https://doi.org/'+doi);
    assert.equal(first.preprintUrl,'https://arxiv.org/abs/2611.12345');assert.equal(first.preprintPublishedAt,'2026-11-13');
    assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,'current');assert.equal(requests.length,2);
    const frozen={records:[{paperId:'first',publishedAt:'2025-11-25',review:{recommended:true}},
      {paperId:'p',selected:true,publishedAt:'2026-11-13',review:{coverage:88},actionZh:'check method'}]};
    const view=await projectBriefPublicationVersions(db,'s',frozen);
    assert.deepEqual(view.records.map(r=>r.paperId),['first','p']);assert.equal(view.records[1].publishedAt,'2026-12-09');
    assert.deepEqual(view.records[1].review,frozen.records[1].review);assert.equal(frozen.records[1].publishedAt,'2026-11-13');
    assert.deepEqual(await projectBriefPublicationVersions(db,'another',frozen),frozen);
  }finally{sql.close()}
});
test('ambiguous, unrelated or unverified public metadata cannot change the earlier arXiv version',async()=>{
  for(const [source,work] of [
    [deposit([relation('Cites')]),publication()],
    [deposit([relation(),relation('IsVersionOf','10.9999/other')]),publication()],
    [deposit(),publication({title:['A different paper']})],
    [deposit(),publication({type:'posted-content'})],
    [deposit(),publication({DOI:'10.9999/conflicting'})],
    [deposit(),publication({'published-online':{'date-parts':[[2026,12]]}})],
    [deposit(),publication({'published-online':{'date-parts':[[2026,2,30]]}})],
  ]){
    const {db,sql,paper}=fixture();let calls=0;
    const read=async u=>{calls++;return u.includes('datacite.org')?source:work};
    try{
      assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,'unavailable');
      const before=calls;
      assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,'deferred');
      assert.equal(before,calls);assert.equal(paper().published_at,'2026-11-13');
    }finally{sql.close()}
  }
});
test('a journal DOI linked by the exact official Atom entry repairs an arXiv-only paper when DataCite has no relationship',async()=>{
  for(const [arxivId,status] of [['2611.12345','repaired'],['2611.11111','unavailable']]){
    const {db,sql,paper}=fixture(),requests=[];
    const read=async u=>{
      const host=new URL(u).hostname;requests.push(host);
      if(host==='api.datacite.org')return deposit([]);
      if(host==='export.arxiv.org')return '<feed><entry><id>http://arxiv.org/abs/'+arxivId+'v2</id><title>A measurement using photometry</title><arxiv:doi>'+doi+'</arxiv:doi></entry></feed>';
      return publication();
    };
    try {
      assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,status);
      assert.equal(requests.includes('api.crossref.org'),status==='repaired');
    }finally{sql.close()}
  }
});
test('two open tabs share one repair lease, with no repeated provider calls after a transient failure',async()=>{
  const {db,sql,paper}=fixture();let entered,fail;
  const activated=new Promise(r=>{entered=r}),waiting=new Promise((_resolve,reject)=>{fail=reject});
  let calls=0;
  const read=async()=>{calls++;entered();return waiting};
  try{
    const first=repairPublicationVersions(db,'s',[paper()],read);
    await activated;
    assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,'deferred');
    fail(Error('provider temporarily unavailable'));
    assert.equal((await first)[0].status,'deferred');
    assert.equal((await repairPublicationVersions(db,'s',[paper()],read))[0].status,'deferred');
    assert.equal(calls,1);assert.equal(paper().doi,'10.48550/arxiv.2611.12345');
  }finally{sql.close()}
});
