import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Miniflare} from 'miniflare';
import {coalesceDiscoveredPublications,enqueueMonitorCandidates} from '../lib/monitor-candidate-queue.ts';
import {readingCriteria} from '../lib/scope-citations.ts';
import {readPreprintOrigin,recoveryManuscript,preprintOriginStatement} from '../lib/abstract-origin.ts';

const doi='10.1234/work';
const title='Conditions on the entropy of a finite sample';
const url='https://arxiv.org/abs/2501.00005';
const journal={title,doi,canonicalId:'doi:'+doi,url:'https://doi.org/'+doi,venue:'Journal',source:'crossref',
  authors:'Ada Lovelace, Grace Hopper',publishedAt:'2026-01-04',horizon:'months',
  priorityVenue:true,qualityScore:60,relevanceScore:74,citationCount:7,
  abstractText:'Final version. The estimate holds only on a specified set of samples. '.repeat(3).trim(),
  provenance:[{sourceKey:'crossref:journal',queryKey:'j',channel:'journal'}]};
const draft={...journal,title:'The conditions on the entropy of a finite sample',authors:'A. Lovelace, G. Hopper',source:'arxiv',
  url,publishedAt:'2025-01-05',venue:'arXiv',abstractText:'Earlier version. This text describes a more general estimate before review. '.repeat(9).trim(),
  provenance:[{sourceKey:'arxiv:topic',queryKey:'p',channel:'preprint'}]};
test('the order and length of preprints cannot replace a published abstract or bibliography',async()=>{
  for(const pair of [[draft,journal],[journal,draft]]){
    const result=await coalesceDiscoveredPublications(pair);
    assert.equal(result.length,1);
    const [work]=result;
    assert.equal(work.title,journal.title);
    assert.equal(work.authors,journal.authors);
    assert.equal(work.venue,journal.venue);
    assert.equal(work.publishedAt,journal.publishedAt);
    assert.equal(work.abstractText,journal.abstractText);
    assert.equal(work.abstractPreprintUrl,undefined);
    assert.equal(work.version.preprintUrl,url);
    assert.equal(work.provenance.length,2);
    assert.equal((await coalesceDiscoveredPublications([work,draft]))[0].abstractText,journal.abstractText);
  }
});
test('a deposit with an incorrect DOI assertion cannot redirect a journal to an unrelated preprint',async()=>{
  for(const item of [{...draft,title:'A study of an unrelated subject'},{...draft,authors:'Charles Babbage'}]){
    for(const pair of [[journal,item],[item,journal]]){
      const results=await coalesceDiscoveredPublications(pair);
      const [work]=results.filter(x=>x.doi===doi);
      assert.equal(work.title,journal.title);assert.equal(work.abstractText,journal.abstractText);
      assert.ok(!work.version.preprintUrl);
      assert.deepEqual(work.provenance,journal.provenance);
    }
  }
  const [ambiguous]=await coalesceDiscoveredPublications([journal,draft,{...draft,url:url.replace('00005','00006')}]);
  assert.equal(ambiguous.abstractText,journal.abstractText);
  assert.ok(!ambiguous.version.preprintUrl);
});
test('a verified draft can fill a missing abstract with its source, never change the formal citation',async()=>{
  const empty={...journal,abstractText:''};
  for(const seq of [[draft,empty],[empty,draft]]){
    const [record]=await coalesceDiscoveredPublications(seq);
    assert.equal(record.title,title);assert.equal(record.url,journal.url);
    assert.equal(record.abstractText,draft.abstractText);
    assert.equal(record.abstractPreprintUrl,url);
    const [upgraded]=await coalesceDiscoveredPublications([record,journal]);
    assert.equal(upgraded.abstractText,journal.abstractText);
    assert.equal(upgraded.abstractPreprintUrl,undefined);
  }
});

test('a stored abstract and its origin remain consistent across batches, other workspaces and publication updates',{timeout:30000},async()=>{
  const source=await readFile('db/repository.ts','utf8');
  const tables=['monitored_papers','paper_insights','monitor_candidate_sources','monitor_runs','paper_feedback','paper_abstract_recovery','monitor_discovery_coverage'];
  const sql=[...source.matchAll(/database\.prepare\("(CREATE (?:TABLE|UNIQUE INDEX) IF NOT EXISTS [^"]*)"\)/g)].map(m=>m[1])
    .filter(q=>tables.some(t=>q.startsWith('CREATE TABLE IF NOT EXISTS '+t+' ')||q.includes(' ON '+t+'(')));
  const mf=new Miniflare({host:'127.0.0.1',cf:false,modules:true,d1Databases:['DB'],script:'export default {fetch(){return new Response()}}'});
  try{
    const db=await mf.getD1Database('DB');
    await db.batch([db.prepare('CREATE TABLE research_spaces(id TEXT PRIMARY KEY)'),...sql.map(q=>db.prepare(q)),
      db.prepare("INSERT INTO research_spaces VALUES('one'),('two'),('early'),('other'),('renamed')")]);
    const state=(space,key=journal.canonicalId)=>db.prepare("SELECT p.id,p.title,p.authors,p.url,i.abstract_text,v.preprint_url FROM monitored_papers p JOIN paper_insights i ON i.paper_id=p.id JOIN paper_publication_versions v ON v.paper_id=p.id WHERE p.space_id=? AND p.canonical_id=?").bind(space,key).first();
    const origin=(space,r)=>readPreprintOrigin(db,space,r.id,r.abstract_text,r.preprint_url);
    const push=(space,...papers)=>enqueueMonitorCandidates(db,space,papers);
    await push('one',journal);
    const initial=await state('one');
    await push('one',{...draft,authors:'Another Person'});
    assert.deepEqual(await state('one'),initial);
    await push('one',draft);
    const saved=await state('one');
    assert.equal(saved.title,title);assert.equal(saved.preprint_url,url);
    assert.equal(saved.abstract_text,journal.abstractText);
    assert.equal(await origin('one',saved),undefined);
    await push('two',{...journal,abstractText:''},draft);
    const fromDraft=await state('two');
    assert.equal(fromDraft.title,title);assert.equal(fromDraft.abstract_text,draft.abstractText);
    assert.equal(await origin('two',fromDraft),url);
    assert.equal(await origin('one',fromDraft),undefined);
    assert.equal(await origin('two',{...fromDraft,abstract_text:'Changed'}),undefined);
    assert.equal(await origin('two',{...fromDraft,preprint_url:url.replace('00005','00006')}),undefined);
    assert.equal(await readPreprintOrigin(db,'two',fromDraft.id,'Changed',url,url),undefined);
    await db.prepare('DELETE FROM paper_abstract_origins WHERE paper_id=?').bind(fromDraft.id).run();
    await (await preprintOriginStatement(db,'two',fromDraft.id,draft.abstractText,url,'stale')).run();
    assert.equal(await origin('two',fromDraft),undefined);
    await (await preprintOriginStatement(db,'two',fromDraft.id,draft.abstractText,url)).run();
    assert.equal(await origin('two',fromDraft),url);
    await push('two',journal);
    const updated=await state('two');
    assert.equal(updated.id,fromDraft.id);assert.equal(updated.abstract_text,journal.abstractText);
    assert.equal(await origin('two',updated),undefined);
    assert.deepEqual(await state('one'),saved);

    await push('early',draft);
    const early=await state('early');
    assert.equal(await origin('early',early),url);
    await push('early',journal);
    const final=await state('early');
    assert.equal(final.id,early.id);assert.equal(final.title,title);
    assert.equal(final.abstract_text,journal.abstractText);
    assert.equal(await origin('early',final),undefined);
    await push('other',{...draft,authors:'Another Person'});
    const other=await state('other');
    await push('other',journal);
    // A contradictory earlier deposit must never acquire the later article.
    assert.deepEqual(await state('other'),other);
    assert.equal(await origin('other',other),url);

    const original=await push('renamed',{...draft,doi:null,authors:journal.authors});
    await push('renamed',{...draft,authors:journal.authors});
    const savedDraft=await state('renamed',original.canonicalIds[0]);
    assert.ok(savedDraft);
    const seen=await push('renamed',{...journal,title:'Other description of the results'});
    assert.deepEqual(seen.canonicalIds,original.canonicalIds);
    assert.equal(seen.newCandidateCount,0);
    assert.equal(seen.queuedForReviewCount,0);
    assert.deepEqual(await state('renamed',original.canonicalIds[0]),savedDraft);
    assert.equal(await origin('renamed',savedDraft),url);
  }finally{await mf.dispose()}
});

test('a DOI record can accompany a checked abstract without claiming it is full text or a manuscript',()=>{
  const quote='The estimate holds only on a specified set of samples.';
  const scopeEvidence={passed:true,criteria:['Verify the scope'],checks:[{criterion:1,quote}]};
  const paper={...journal,verificationStatus:'verified',verificationJson:JSON.stringify({scopeEvidence})};
  assert.deepEqual(readingCriteria(paper)[0].citations,[{quote,recordDoi:doi}]);
  assert.deepEqual(readingCriteria({...paper,abstractText:'A different result.'}),[]);
  const change=id=>({doi:id,canonicalId:'doi:'+id,url:'https://doi.org/'+id});
  for(const edit of [{preprintUrl:url},{canonicalId:'doi:10.1234/another'},{source:'manual'},
    {url:'https://doi.org/10.1234/another'},{url:'https://arxiv.org/abs/2501.00005'},
    change('10.48550/arxiv.2501.00005'),change('10.1234/work#more'),change('10.1234/../other'),
    change('10.1234/work?redirect=x'),change('10.1234/%2Fother'),change('10.1234/a\\b')])
    assert.deepEqual(readingCriteria({...paper,...edit})[0].citations,[{quote}]);
  assert.deepEqual(readingCriteria(paper,url)[0].citations,[{quote}]);
  const data=JSON.stringify({scopeEvidence:{...scopeEvidence,checks:[{criterion:1,quote,sourceUrl:'https://doi.org/'+doi}]}});
  assert.deepEqual(readingCriteria({...paper,verificationJson:data}),[]);
});

test('abstract quotes expose only the matching arXiv abstract and remain independent of body anchors',()=>{
  const source='https://api.datacite.org/dois/10.48550%2Farxiv.2501.00005';
  assert.equal(recoveryManuscript(source),url);
  assert.equal(recoveryManuscript(source+'%xx'),undefined);
  assert.equal(recoveryManuscript(source.replace('datacite.org','datacite.org.example')),undefined);
  const quote='This text describes a more general estimate before review.';
  const scopeEvidence={passed:true,criteria:['Verify the scope'],checks:[{criterion:1,quote}]};
  const paper={...journal,preprintUrl:url,abstractText:draft.abstractText,verificationStatus:'verified',
    verificationJson:JSON.stringify({scopeEvidence})};
  assert.deepEqual(readingCriteria(paper,url)[0].citations,[{quote,sourceUrl:url}]);
  assert.deepEqual(readingCriteria(paper,url.replace('00005','00006'))[0].citations,[{quote}]);
  assert.deepEqual(readingCriteria({...paper,abstractText:journal.abstractText},url),[]);
});

test('a Crossref preprint record needs one exact repository DOI across all identifiers',()=>{
 const quote='The estimate holds only on a specified set of samples.';
 const scopeEvidence={passed:true,criteria:['Verify the scope'],checks:[{criterion:1,quote}]};
 const forDoi=id=>({...journal,journalDoi:null,journalUrl:null,verificationStatus:'verified',verificationJson:JSON.stringify({scopeEvidence}),
   doi:id,canonicalId:'doi:'+id,url:'https://doi.org/'+id,preprintUrl:'https://doi.org/'+id});
 const record=forDoi('10.2139/ssrn.8123456');
 const citations=(paper,other)=>readingCriteria(paper,other)[0].citations;
 for(const id of ['10.2139/ssrn.8123456','10.21203/rs.3.rs-12345/v1','10.36227/techrxiv.1234567.v2','10.1101/2025.01.01.123456'])
   assert.deepEqual(citations(forDoi(id)),[{quote,recordDoi:id}]);
 for(const edit of [{source:'openalex'},{source:'manual'},{source:undefined},{canonicalId:'doi:'+doi},
   {url:'https://doi.org/'+doi},{url:record.url+'?download=1'},{preprintUrl:null},{preprintUrl:url},
   {preprintUrl:record.url+'/other'},{preprintUrl:'https://doi.org/'+doi},{journalDoi:doi},{journalUrl:'https://doi.org/'+doi},{journalDoi:undefined},
   {doi:'10.2139/ssrn.8123457'}])assert.deepEqual(citations({...record,...edit}),[{quote}]);
 for(const id of ['10.2139/ssrn.','10.2139/ssrn.8123456.other','10.2139/ssrn.8123456/../other','10.1234/work',
   '10.21203/rs.something','10.48550/arxiv.2501.00005','10.1101/2025.01.01.123456?foreign=1'])
   assert.deepEqual(citations(forDoi(id)),[{quote}]);
 assert.deepEqual(citations(record,url),[{quote}]);
 const data={scopeEvidence:{...scopeEvidence,checks:[{criterion:1,quote,sourceDoi:doi}]}};
 assert.deepEqual(citations({...record,verificationJson:JSON.stringify(data)}),[{quote}]);
 assert.deepEqual(readingCriteria({...record,abstractText:'A separate abstract.'}),[]);
});
