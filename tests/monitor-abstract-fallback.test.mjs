import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';
import { Miniflare } from 'miniflare';
import {publicationVersionsDdl} from '../lib/publication-versions.ts';
import {orderMissingTitles} from '../lib/discovery/query-evidence.ts';
import * as integrity from '../lib/abstract-integrity.ts';
import * as audit from '../lib/discovery/abstract-audit.ts';

async function loadFunction(name, dependencies) {
  dependencies={...integrity,...audit,...dependencies};
  const source = await readFile(new URL('../app/api/monitor/route.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('route.ts', source, ts.ScriptTarget.Latest, true);
  const node = ast.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === name);
  assert.ok(node, `actual ${name} must exist`);
  const compiled = ts.transpileModule(node.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(dependencies), `${compiled}; return ${name};`)(...Object.values(dependencies));
}

test('abstract enrichment continues past short evidence and uses a healthy DOI source', async () => {
  const calls = [];
  const writes = [];
  const fresh = 'Structured abstract evidence. '.repeat(20);
  const database = { prepare(sql) { return { bind(...args) { return { sql, args }; } }; },
    async batch(statements) { writes.push(...statements); return statements.map(()=>({meta:{changes:1}})); } };
  const enrich = await loadFunction('enrichDeepReviewAbstracts', {
    fetchSemanticScholarAbstracts: async () => new Map([['short', 'Too short']]),
    fetchOpenAlexAbstracts: async (_db, candidates) => { calls.push(['openalex', candidates.map(c => c.canonicalId)]); return new Map(); },
    fetchCrossrefAbstracts: async (_db, candidates) => { calls.push(['crossref', candidates.map(c => c.canonicalId)]); return new Map([['short', fresh], ['empty', fresh]]); },
  });
  const result = await enrich(database, 'fixture', [
    { canonicalId: 'short', doi: '10.0000/short', abstractText: '' },
    { canonicalId: 'empty', doi: '10.0000/empty', abstractText: '' },
    { canonicalId: 'ready', doi: '10.0000/ready', abstractText: fresh },
  ]);
  assert.deepEqual(calls, [['openalex', ['short', 'empty']], ['crossref', ['short', 'empty']]]);
  assert.equal(result.enriched, 2);
  assert.equal(writes.length, 2);
  assert.ok(writes.every(write => write.args[0] === fresh));
  assert.ok(writes.every(write => !/SET\s+(?:analysis_source|ever_recommended)/i.test(write.sql)));
});

test('a slow first provider lookup cannot prevent the second candidate reaching a preprint', async () => {
  const calls=[], started=Promise.withResolvers();
  const db={prepare(){return {bind:(_space,id)=>({first:async()=>({id})})}}};
  const enrich=await loadFunction('enrichDeepReviewAbstracts',{
    fetchSemanticScholarAbstracts:async()=>new Map(),fetchOpenAlexAbstracts:async()=>new Map(),fetchCrossrefAbstracts:async()=>new Map(),
    parseAbstractAttempts:JSON.parse,
    recoverPaperAbstract:async(_db,_space,id,only,budget)=>{
      assert.ok(only&&budget>0&&budget<=6500);
      calls.push(id);
      if(id==='first')await started.promise;
      if(id==='second')started.resolve();
      return {applied:id==='second',status:id==='second'?'found':'source_error',attempted_json:JSON.stringify([{source:'datacite',outcome:id==='second'?'found':'timeout'}])};
    },
  });
  const result=await enrich(db,'space',['first','second','third','fourth','later'].map(id=>({canonicalId:id,storedPaperId:id,abstractText:'',doi:id})));
  assert.equal(result.requested,5);assert.equal(result.enriched,1);
  assert.deepEqual(calls,['first','second','third','fourth']);
  assert.equal(result.checks[1].ready,true);
  assert.equal(result.checks[4].attempts[0].outcome,'deferred');
});

test('Crossref fallback checks returned DOI, cleans JATS and keeps successful partial evidence', async () => {
  const calls = [];
  const fetcher = await loadFunction('fetchCrossrefAbstracts', {
    cleanText: value => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(),
    fetchExternalSource: async (url, init, context) => {
      calls.push({ url: String(url), context, signal: init.signal });
      if (calls.length === 3) throw new Error('source cooling down');
      return { ok: true, json: async () => ({ message: { DOI: calls.length === 1 ? '10.0000/a' : '10.0000/wrong', abstract: '<jats:p>Structured abstract evidence.</jats:p>' } }) };
    },
  });
  const result = await fetcher({}, [
    { canonicalId: 'a', doi: '10.0000/a' }, { canonicalId: 'b', doi: '10.0000/b' },
    { canonicalId: 'c', doi: '10.0000/c' }, { canonicalId: 'd', doi: '10.0000/d' },
  ]);
  assert.deepEqual([...result], [['a', 'Structured abstract evidence.']]);
  assert.equal(calls.length, 3, 'a source-wide failure stops additional calls without losing prior evidence');
  assert.ok(calls.every(call => call.context.sourceKey === 'crossref' && call.context.maxRetries === 1));
  assert.ok(calls.every(call => call.signal === calls[0].signal), 'one deadline bounds the entire fallback');
});

test('actual D1 enrichment preserves longer stored evidence and never promotes a pending candidate', { timeout: 30000 }, async () => {
  const mf = new Miniflare({ host: '127.0.0.1', cf: false, modules: true, d1Databases: ['DB'],
    script: 'export default { fetch() { return new Response("isolated QA"); } };' });
  try {
    const database = await mf.getD1Database('DB');
    const repository = await readFile(new URL('../db/repository.ts', import.meta.url), 'utf8');
    const definitions = [...repository.matchAll(/database\.prepare\("(CREATE TABLE IF NOT EXISTS [^"]*)"\)/g)]
      .map(match => match[1]).filter(sql => ['research_spaces', 'monitored_papers', 'paper_insights'].some(table => sql.startsWith(`CREATE TABLE IF NOT EXISTS ${table} `)));
    assert.equal(definitions.length, 3);
    await database.batch([...definitions,publicationVersionsDdl[0]].map(sql => database.prepare(sql)));
    await database.prepare("INSERT INTO research_spaces (id,owner_user_id,name,member_name) VALUES ('qa','qa','QA only','QA')").run();
    const stored = 'Already persisted structured evidence. '.repeat(10);
    await database.prepare("INSERT INTO monitored_papers (id,space_id,canonical_id,title,authors,venue,url,source,horizon) VALUES ('qa','qa','doi:qa','QA','QA','QA','https://example.org','crossref','years')").run();
    await database.prepare("INSERT INTO paper_insights (paper_id,space_id,abstract_text,analysis_source,ever_recommended) VALUES ('qa','qa',?,'deepseek_screened',0)").bind(stored).run();
    const before = await database.prepare("SELECT analysis_source,ever_recommended,quality_score,verification_status FROM paper_insights WHERE paper_id='qa'").first();
    const enrich = await loadFunction('enrichDeepReviewAbstracts', {
      fetchSemanticScholarAbstracts: async () => new Map([['doi:qa', 'short but useful']]),
      fetchOpenAlexAbstracts: async () => new Map([['doi:qa', 'tiny']]),
      fetchCrossrefAbstracts: async () => new Map(),
      recoverPaperAbstract: async () => null,
    });
    // A stale caller snapshot must not overwrite evidence already enriched in D1.
    await enrich(database, 'qa', [{ canonicalId: 'doi:qa', storedPaperId:'qa', doi:null, title:'QA', authors:'QA', url:'https://example.org', abstractText: '' }]);
    assert.equal((await database.prepare("SELECT abstract_text FROM paper_insights WHERE paper_id='qa'").first()).abstract_text, stored);
    assert.deepEqual(await database.prepare("SELECT analysis_source,ever_recommended,quality_score,verification_status FROM paper_insights WHERE paper_id='qa'").first(), before);

    const sample=id=>({canonicalId:'doi:10.1234/'+id,storedPaperId:id,doi:'10.1234/'+id,abstractText:'',
      title:'An experiment on '+id,authors:'Example Author',url:'https://example.org/'+id});
    const items=['title','doi','authors','link','journal','draft','newer','approved','warning','valid','broken'].map(sample);
    const late='Earlier network result found a longer matching abstract before a metadata update. '.repeat(9);
    await database.batch(items.flatMap(p=>[
      database.prepare("INSERT INTO monitored_papers (id,space_id,canonical_id,doi,title,authors,venue,url,source,horizon) VALUES (?,'qa',?,?,?,?,'QA',?,'crossref','years')")
        .bind(p.storedPaperId,p.canonicalId,p.doi,p.title,p.authors,p.url),
      database.prepare("INSERT INTO paper_insights(paper_id,space_id,abstract_text) VALUES(?,'qa','')").bind(p.storedPaperId)
    ]));
    const simultaneous=await loadFunction('enrichDeepReviewAbstracts',{
      fetchSemanticScholarAbstracts:async()=>{
        await database.batch([
          database.prepare("UPDATE monitored_papers SET title='[Withdrawn] Revised' WHERE id='title'"),
          database.prepare("UPDATE monitored_papers SET doi='10.1234/changed' WHERE id='doi'"),
          database.prepare("UPDATE monitored_papers SET authors='Other Author' WHERE id='authors'"),
          database.prepare("UPDATE monitored_papers SET url='https://example.org/different' WHERE id='link'"),
          database.prepare("INSERT INTO paper_publication_versions(paper_id,space_id,journal_doi) VALUES('journal','qa','10.1234/other')"),
          database.prepare("INSERT INTO paper_publication_versions(paper_id,space_id,preprint_url) VALUES('draft','qa','https://arxiv.org/abs/2504.02020')"),
          database.prepare("UPDATE paper_insights SET abstract_text=? WHERE paper_id='newer'").bind(stored),
          database.prepare("UPDATE paper_insights SET ever_recommended=1 WHERE paper_id='approved'"),
          database.prepare("UPDATE paper_insights SET verification_json=? WHERE paper_id='warning'").bind(JSON.stringify({publicationHold:{reason:'withdrawal'}})),
          database.prepare("UPDATE paper_insights SET verification_json='{' WHERE paper_id='broken'"),
        ]);
        return new Map(items.map(p=>[p.canonicalId,late]));
      },
      recoverPaperAbstract:async()=>{throw Error('A superseded batch item must not start another lookup')},
    });
    const outcome=await simultaneous(database,'qa',items);
    assert.equal(outcome.enriched,1);
    assert.deepEqual(outcome.checks.filter(x=>x.ready).map(x=>x.id),['doi:10.1234/valid']);
    assert.equal(outcome.checks.filter(x=>x.attempts.some(a=>a.outcome==='superseded')).length,10);
    const changed=await database.prepare("SELECT paper_id,abstract_text FROM paper_insights WHERE paper_id!='qa'").all();
    for(const row of changed.results)assert.equal(row.abstract_text,row.paper_id==='valid'?late:row.paper_id==='newer'?stored:'',row.paper_id);
  } finally { await mf.dispose(); }
});

test('the new abstract may be shorter only when the original fragment is not reviewable',async()=>{
  const fragment='We evaluate a finite alphabet. '.repeat(30)+'For $n$ trials, the condition is $R';
  const fresh='We compare two bounds under the same conditions. '.repeat(11);
  const writes=[];
  const db={prepare(sql){return {bind(...args){return {sql,args}}}},async batch(items){writes.push(...items);return items.map(()=>({meta:{changes:1}}))}};
  const enrich=await loadFunction('enrichDeepReviewAbstracts',{
    fetchSemanticScholarAbstracts:async()=>new Map([['broken',fresh]]),
    fetchCrossrefAbstracts:async()=>new Map(),fetchOpenAlexAbstracts:async()=>new Map(),
  });
  const out=await enrich(db,'s',[{doi:'10.7777/test',canonicalId:'broken',abstractText:fragment}]);
  assert.equal(out.enriched,1);
  assert.equal(writes.length,1);
  assert.equal(writes[0].args[0],fresh);assert.equal(writes[0].args.at(-1),fragment);
});

test('only a surplus of equally strong titles can displace a weaker lookup, keeping the other topics and leading ties',()=>{
  const rows=['river basin flow','flow','basin river flow','river flow','flow river basin','rainfall river basin','basin rainfall flow','basin river flow'].map((title,id)=>({title,id}));
  const q='river basin flow rainfall';
  const order=(items,queries,eligible=()=>true)=>orderMissingTitles(items,4,queries,eligible);
  const ids=items=>items.map(x=>x.id);
  assert.deepEqual(ids(order(rows,[q])),[0,5,2,6,4,1,3,7]);
  assert.deepEqual(ids(rows),[0,1,2,3,4,5,6,7]);
  assert.deepEqual(ids(order(rows,[q,'other separate topic'])),[0,5,2,6,4,1,3,7]);
  assert.equal(order(rows,[]),rows);
  assert.equal(order(rows,['flow river']),rows);
  assert.equal(order(rows,[q,'flow data quality limit']),rows);
  assert.equal(order(rows,[q+' height field plants runoff']),rows);
  assert.equal(order(rows,[q],x=>x.id!==1),rows);
  const short=rows.slice(0,6);
  assert.equal(order(short,[q]),short);
  const tied=rows.filter(x=>![1,3].includes(x.id));
  assert.equal(order(tied,[q]),tied);
  const another=rows.map((x,i)=>({...x,title:i===1?'other separate topic':x.title}));
  assert.equal(order(another,[q,'other separate topic']),another);
  assert.deepEqual(ids(order(rows,[q],x=>x.id!==5)),[0,6,2,4,3,5,1,7]);
});

test('a crowded first-screen fallback still requests four individual journal lookups with no change to the bulk providers',async()=>{
  const titles=['river basin flow','flow','basin river flow','river flow','flow river basin','rainfall river basin','basin rainfall flow','basin river flow'];
  const papers=titles.map((title,i)=>{
    const doi='10.0000/qa-'+i;
    return {title,doi,version:{journalDoi:doi},source:'crossref',horizon:'years',provenance:[],
      awaitingFirstScreen:true,abstractText:'',storedPaperId:String(i),canonicalId:'doi:'+doi};
  });
  const sequence=papers.map(p=>p.storedPaperId);
  const plan={problemQueries:{years:'river basin flow rainfall'},queries:{years:['unrelated field and review']}};
  const run=async(rows,focus=plan)=>{
    const calls=[],batches=[];
    const bulk=async(_db,list)=>{batches.push(list.map(x=>x.storedPaperId));return new Map()};
    const enrich=await loadFunction('enrichDeepReviewAbstracts',{
      orderMissingTitles,fetchSemanticScholarAbstracts:(_db,_space,list)=>bulk(_db,list),
      fetchOpenAlexAbstracts:bulk,fetchCrossrefAbstracts:bulk,parseAbstractAttempts:JSON.parse,
      recoverPaperAbstract:async(_db,space,id,only,budget,_checks,snapshot)=>{
        assert.equal(space,'fixture');assert(only&&budget>0&&budget<=6500);
        assert.equal(snapshot.storedPaperId,id);assert.equal(snapshot.doi,'10.0000/qa-'+id);
        calls.push(id);
        return {status:'not_found',attempted_json:JSON.stringify([{source:'datacite',outcome:'not_found'}])};
      },
    });
    const result=await enrich({},'fixture',rows,focus);
    assert.equal(result.enriched,0);
    assert.equal(result.requested,8);
    assert.deepEqual(batches,[sequence,sequence,sequence]);
    assert.equal(result.checks.filter(x=>x.attempts.some(t=>t.outcome==='deferred')).length,4);
    return calls;
  };
  const expected=['0','5','2','6'],old=sequence.slice(0,4);
  assert.deepEqual(await run(papers),expected);
  assert.deepEqual(await run(papers,{queries:{years:['river basin flow rainfall']}}),expected);
  assert.deepEqual(await run(papers,null),old);
  for(const patch of [
    {source:'datacite'},{horizon:'days'},{qualityQueueLane:'route'},{provenance:[{routeId:'track'}]},
    {archiveRetracted:true},{preprintNotice:'withdrawn'},{awaitingFirstScreen:false},{verificationPending:true},
    {version:{journalDoi:'10.0000/qa-1',preprintUrl:'https://example.test/paper'}},{version:{journalDoi:'10.0000/other'}},
  ])assert.deepEqual(await run(papers.map((x,i)=>i===1?{...x,...patch}:x)),old);
});
