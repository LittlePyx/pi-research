import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { journalPageReader } from '../lib/discovery/journal-page-store.ts';
import { discoverOnlineJournalWorks } from '../lib/discovery/journal-online.ts';

test('two topics reuse only public pages on a live failure, preserve partial status and immediately see new deposits', async () => {
  const sql = new DatabaseSync(':memory:');
  const db = {prepare(source) {
    const stmt=sql.prepare(source); let args=[];
    return {bind(...values){args=values;return this},async run(){return stmt.run(...args)},async first(){return stmt.get(...args)}};
  }};
  const topic='planet transit velocity mass';
  let mode='online', liveReads=0;
  const day='2026-12-09';
  const works = ['a','b'].map(DOI=>({DOI,title:[topic],ISSN:['1234-567X'],'container-title':['Journal']}));
  const read = journalPageReader(db,day,async url=>{
    if (url.pathname==='/works') return {items:works,'total-results':2};
    liveReads++;
    if (mode==='limited') throw Error('Crossref returned 429');
    const items=[{DOI:mode,title:[topic],'published-online':{'date-parts':[[2026,12,9]]}}];
    return {items,'total-results':1};
  });
  const run = async (q) => (await discoverOnlineJournalWorks([q],day,read)).feeds[0];
  assert.equal((await run(topic)).works[0].DOI,'online');
  mode='limited';
  const fallback=await run('planet mass transit velocity');
  assert.equal(fallback.works[0].DOI,'online');
  assert.match(fallback.error,/429/);assert.equal(fallback.recoveredPages,1);
  mode='new-deposit';const fresh=await run(topic);
  assert.equal(fresh.works[0].DOI,'new-deposit');assert.equal(fresh.recoveredPages,0);
  assert.equal(liveReads,3);
  const rows=sql.prepare('SELECT * FROM public_crossref_journal_pages').all();
  assert.equal(rows.length,1);assert.equal(rows[0].issn,'1234-567X');assert.ok(!rows[0].page_json.includes('container-title'));
  const offline=journalPageReader(db,'2026-12-10',async()=>{throw Error('429')});
  await assert.rejects(offline(new URL('https://api.crossref.org/journals/1234-567X/works?offset=0')),/429/);
  sql.close();
});
test('failed live seed searches route each topic to its observed public journal and read its current directory', async () => {
  const sql = new DatabaseSync(':memory:');
  const db = {prepare(source) {
    const stmt=sql.prepare(source); let args=[];
    return {bind(...values){args=values;return this},async run(){return stmt.run(...args)},async first(){return stmt.get(...args)},
      async all(){return {results:stmt.all(...args)}}};
  }};
  const previousDay='2026-12-07', currentDay='2026-12-09';
  const journals=[
    {issn:'1234-567X', venue:'Observations', topic:'tess radial velocity planetary transit', other:'planetary mass tess velocity'},
    {issn:'1111-2222', venue:'Physical experiments', topic:'tunable spin qubits microwave spectroscopy', other:'quantum microwave spin coherence'},
  ];
  const page=(issn,day)=>new URL('https://api.crossref.org/journals/'+issn+'/works?filter=type:journal-article,from-online-pub-date:'+day+',until-online-pub-date:'+day+'&offset=0');
  const work=(journal,doi,day)=>({DOI:doi,'container-title':[journal.venue],title:[journal.topic],
    abstract:(journal.other+' observations of '+journal.topic+'. ').repeat(3),
    'published-online':{'date-parts':[[2026,12,day]]}});
  try {
    const old=journalPageReader(db,previousDay,async()=>{throw Error('Unexpected network call')});
    for(const j of journals){
      await old.remember(page(j.issn,previousDay),{items:[work(j,'history-'+j.issn,7)],'total-results':1});
    }
    const privatePage=page('9999-9999',previousDay);
    privatePage.searchParams.set('query.bibliographic','private workspace research');
    await old.remember(privatePage,{items:[work(journals[0],'private-paper',7)],'total-results':1});
    assert.equal(sql.prepare("SELECT count(*) AS n FROM public_crossref_journal_pages WHERE issn='9999-9999'").get().n,0);
    for (const j of journals) {
      const live=[];
      const read=journalPageReader(db,currentDay,async url=>{
        if(url.searchParams.has('query.bibliographic'))throw Error('historical venue seed timed out');
        live.push(url);
        assert.equal(url.pathname,'/journals/'+j.issn+'/works');
        assert.match(url.searchParams.get('filter'),/until-online-pub-date:2026-12-09/);
        return {items:[work(j,'current-'+j.issn,9)],'total-results':1};
      });
      const found=await discoverOnlineJournalWorks([j.topic,j.other],currentDay,read,read.remember,read.load,read.observedSamples);
      assert.equal(found.seedErrors.length,2);
      assert.equal(live.length,1);
      assert.deepEqual(found.fallbackIssns,[j.issn]);
      assert.deepEqual(found.feeds[0].works.map(w=>w.DOI),['current-'+j.issn]);
      assert.equal(found.feeds[0].error,undefined);
      assert.equal(found.feeds[0].todayReviewed,1);
    }
    const current=journalPageReader(db,currentDay,async url=>{
      if(url.searchParams.has('query.bibliographic'))throw Error('timeout');
      throw Error('HTTP 503');
    });
    const failed=await discoverOnlineJournalWorks([journals[0].topic],currentDay,current,current.remember,current.load,current.observedSamples);
    assert.match(failed.feeds[0].error,/503/);
    assert.equal(failed.feeds[0].recoveredPages,1);
    const unknown=await discoverOnlineJournalWorks(['neolithic ceramic pottery archaeology'],currentDay,current,current.remember,current.load,current.observedSamples);
    assert.equal(unknown.seedErrors.length,1);
    assert.deepEqual(unknown.fallbackIssns,[]);
    assert.deepEqual(unknown.feeds,[]);
  } finally { sql.close(); }
});

test('seed discovery debt is scoped to the publication window and fallback has a live time allowance', async () => {
  const {readFile} = await import('node:fs/promises');
  const {default:ts} = await import('typescript');
  const source=await readFile(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
  const ast=ts.createSourceFile('monitor.ts',source,ts.ScriptTarget.Latest,true);
  const func=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='fetchOnlineJournalCandidates');
  const js=ts.transpileModule(func.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  let ms=1000, failing=true;
  const topic='orbital transit velocity', issn='1234-567X';
  const sql=new DatabaseSync(':memory:');
  sql.exec("CREATE TABLE monitor_discovery_coverage(space_id,horizon,source_key,query_key,last_error,branch_status,last_scanned_at,attempt_count,UNIQUE(space_id,horizon,source_key,query_key))");
  const db={prepare(q){const stmt=sql.prepare(q);return {bind(...args){return {run:()=>stmt.run(...args)}}}}};
  const events=[], deps={
    Date:class extends Date {static now(){return ms}},
    shanghaiDateKey:date=>date.toISOString().slice(0,10),
    journalPageReader:(_db,_day,fn)=>Object.assign(fn,{remember:async()=>{},load:async()=>[],observedSamples:async function*(){
      yield {issn,venue:'J',doi:'previous',title:topic,abstractText:''};
    }}),
    discoverOnlineJournalWorks,
    discoveryQueryKey:async plan=>plan.key+'-'+plan.query,
    normalizeItem:async paper=>({canonicalId:paper.DOI}),
    recordDiscoveryCoverage:async (_db,space,horizon,p,_offset,_rows,error)=>{
      const key=await deps.discoveryQueryKey(p);
      sql.prepare('INSERT OR REPLACE INTO monitor_discovery_coverage VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP,1)')
        .run(space,horizon,p.sourceKey,key,error||null,error?'error':'exploring');
    }
  };
  const scan=new Function(...Object.keys(deps),js+';return fetchOnlineJournalCandidates;')(...Object.values(deps));
  const reader={async read(url,_branch,deadline,label){
    events.push({label,deadline});
    if(url.searchParams.has('query.bibliographic')){
      if(failing){ms=13000;throw Error('seed timeout')}
      return {items:[],'total-results':0};
    }
    const day=url.searchParams.get('filter').endsWith('2026-12-09')?9:10;
    return {items:[{DOI:'current',title:[topic],'published-online':{'date-parts':[[2026,12,day]]}}],'total-results':1};
  }};
  const errs=()=>sql.prepare("SELECT last_error FROM monitor_discovery_coverage WHERE source_key LIKE '%:venue-discovery' AND last_error IS NOT NULL").all();
  try {
    const timing={};
    const papers=await scan(db,'space-a',[topic,'transit velocity radius'],new Date('2026-12-09'),reader,timing,()=>true);
    assert.deepEqual(papers.map(r=>r.canonicalId),['current']);
    assert.equal(timing.journalSeedErrors,2);assert.equal(timing.journalFallbackFeeds,1);assert.equal(timing.partialJournalFeeds,0);
    assert.equal(events.at(-1).deadline-ms,18000);
    assert.match(errs()[0].last_error,/window ending 2026-12-09.*1234-567X.*Seed 1.*Seed 2/);
    failing=false;
    await scan(db,'space-b',[topic,'transit velocity radius'],new Date('2026-12-09'),reader,{},()=>true);
    await scan(db,'space-a',[topic,'transit velocity radius'],new Date('2026-12-10'),reader,{},()=>true);
    assert.equal(errs().length,1);
    await scan(db,'space-a',[topic,'transit velocity radius'],new Date('2026-12-09'),reader,{},()=>true);
    assert.equal(errs().length,0);
  } finally { sql.close(); }
});

test('one successful seed filling five journals still resolves a failed topic from public evidence', async () => {
  const dbFile = new DatabaseSync(':memory:');
  const db = {prepare(sql) {
    const stmt = dbFile.prepare(sql);
    let args = [];
    return {bind(...values){args=values;return this}, async run(){return stmt.run(...args)},
      async first(){return stmt.get(...args)}, async all(){return {results:stmt.all(...args)}}};
  }};
  const primary = ['1000-0001','1000-0002','1000-0003','1000-0004','1000-0005'];
  const extras = ['2000-0001','2000-0002','2000-0003'];
  const successful = 'coastal marsh estuary salinity', missing = 'wetland methane flux chamber';
  const urlFor = id=>new URL('https://api.crossref.org/journals/'+id+'/works?offset=0');
  const past = journalPageReader(db,'2026-12-08',async()=>{throw Error('Unexpected previous-day network call')});
  const record=(id,doi,title)=>({DOI:doi,ISSN:[id],title:[title],'container-title':['Journal '+id]});
  try {
    for (const id of [primary[0],...extras,'3000-0001']) {
      const topic=id==='3000-0001'?successful:missing;
      const items=[record(id,'observed-'+id,topic)];
      await past.remember(urlFor(id),{items,'total-results':items.length});
    }
    const paths = [];
    const primaryRequested=Promise.withResolvers(), releasePrimary=Promise.withResolvers();
    const read = journalPageReader(db,'2026-12-09',async url=>{
      paths.push(url);
      if(url.searchParams.get('query.bibliographic')===missing) throw Error('historical seed timed out');
      if(url.searchParams.get('query.bibliographic')===successful){
        const items=primary.flatMap(id=>[0,1].map(i=>record(id,'seed-'+id+i,successful)));
        return {items,'total-results':items.length};
      }
      if(url.pathname==='/works'){
        const ids=url.searchParams.get('filter').split(',').filter(part=>part.startsWith('issn:')).map(part=>part.slice(5));
        assert.deepEqual(ids,primary,'the established live directory query retains its five ISSNs');
        primaryRequested.resolve();
        await releasePrimary.promise;
        return {items:[],'total-results':0};
      }
      const id=url.pathname.split('/')[2];
      assert.ok(extras.slice(0,2).includes(id),'extra requests stay bounded and match the failed seed');
      assert.match(url.searchParams.get('filter'),/until-online-pub-date:2026-12-09/);
      const extra={...record(id,'today-'+id,missing),'published-online':{'date-parts':[[2026,12,9]]}};
      if(id===extras[0]&&url.searchParams.get('offset')==='0'){
        return {items:Array.from({length:80},(_,i)=>record(id,'unrelated-'+i,'roads')), 'total-results':81};
      }
      return {items:[extra],'total-results':id===extras[0]?81:1};
    });
    const pending=discoverOnlineJournalWorks([successful,missing],'2026-12-09',read,read.remember,read.load,read.observedSamples);
    try {
      await Promise.race([primaryRequested.promise,pending]);
      await new Promise(resolve=>setImmediate(resolve));
      for (const id of extras.slice(0,2)) assert.ok(paths.some(u=>u.pathname==='/journals/'+id+'/works'),'each supplemental live read starts while the main directory is blocked');
    } finally { releasePrimary.resolve(); }
    const result=await pending;
    assert.equal(result.seedErrors.length,1);
    assert.deepEqual(result.feeds.map(f=>f.issn),[...primary,...extras.slice(0,2)]);
    assert.deepEqual(result.fallbackIssns,extras.slice(0,2));
    assert.deepEqual(result.feeds.slice(5).map(f=>f.works[0]?.DOI),extras.slice(0,2).map(id=>'today-'+id));
    assert.equal(paths.filter(u=>u.pathname.startsWith('/journals/')).length,3);
  } finally { dbFile.close(); }
});
