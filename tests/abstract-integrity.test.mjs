import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import ts from 'typescript';
import { Miniflare } from 'miniflare';

async function loadModule(path) {
  const result = await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'esm'});
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}
const integrity = await loadModule('lib/abstract-integrity.ts');
const {abstractEvidenceUnits} = await loadModule('lib/evidence-verification.ts');
async function loadFunction(path,name,deps) {
  const source = await readFile(path,'utf8');
  const ast = ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true);
  const fn = ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
  assert.ok(fn);
  const code=ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText.replace(/^export /gm,'');
  return new Function('exports',...Object.keys(deps),`${code};return ${name}`)({},...Object.values(deps));
}
test('long discovery abstracts retain the closing scope statement',async()=>{
  const full='A source coding abstract. '.repeat(110)+'The final setting includes sources with memory.';
  const fetcher=await loadFunction('app/api/monitor/route.ts','fetchCrossrefAbstracts',{
    cleanText:s=>s.trim(),fetchExternalSource:async()=>Response.json({message:{DOI:'10.0000/a',abstract:full}}),
  });
  assert.equal((await fetcher({},[{doi:'10.0000/a',canonicalId:'a'}])).get('a'),full);
  const units=abstractEvidenceUnits(full,{prefix:'a',complete:true});
  assert.equal(units.map(x=>x.text).join(' '),full);
  assert.ok(units.at(-1).text.endsWith('sources with memory.'));
  assert.equal(integrity.needsAbstractRecovery(full),false);
  assert.equal(integrity.needsAbstractRecovery(full.slice(0,2200)),true);
});
test('complete audit spans include a tail after many short sentences and a long sentence',()=>{
  for(const full of ['Fact. '.repeat(300)+'Tail condition.', 'abcdefghij '.repeat(900)+'Tail condition.']) {
    const units=abstractEvidenceUnits(full,{complete:true});
    assert.equal(units.map(x=>x.text).join(' '),full);
    assert.ok(units.every(x=>x.text.length<=900));
  }
});

test('a registry cut in an inline inequality cannot supply evidence or outrank an intact duplicate',async()=>{
  const {reviewableAbstract,abstractOutcome}=await loadModule('lib/discovery/abstract-audit.ts');
  const {coalesceDiscoveredPublications}=await loadModule('lib/monitor-candidate-queue.ts');
  const {firstArrivalPriority,shortlistByQueryEvidence}=await loadModule('lib/discovery/query-evidence.ts');
  const queries=['feedback channel capacity'];
  const priority=firstArrivalPriority(queries[0],queries);
  const base={doi:'10.9999/truncated',title:'Feedback channel capacity',authors:'Ada Example',provenance:[]};
  const complete='We prove a feedback channel capacity bound. '.repeat(4)+'The channel has $N$ states and a rate $R<C$.';
  assert.equal(priority({...base,abstractText:complete}).direct,true);
  const prefix='We prove a feedback channel capacity bound. '.repeat(10)+'For a channel $W$ and ';
  for(const tail of ['rate $R','the interval $2.3','all $1\\le k','a library of size $N_i']){
    const abstractText=prefix+tail, broken={...base,abstractText};
    assert.equal(abstractOutcome(abstractText),'truncated');
    assert.ok(integrity.needsAbstractRecovery(abstractText));
    assert.equal(reviewableAbstract(abstractText),false);
    assert.deepEqual(abstractEvidenceUnits(abstractText,{complete:true}),[]);
    assert.deepEqual(abstractEvidenceUnits(abstractText),[]);
    assert.deepEqual(priority(broken),{direct:false,score:0,evidence:''});
    assert.deepEqual(shortlistByQueryEvidence([broken],queries,1),[]);
    const intact={...base,abstractText:complete};
    for(const pair of [[broken,intact],[intact,broken],[broken]]){
      const [result]=await coalesceDiscoveredPublications(pair);
      assert.equal(result.abstractText,pair.length===1?'':complete);
    }
  }
});
test('currency, escaped dollar signs, balanced formulas and punctuation alone are not truncation',()=>{
  for(const text of [
    'Simulation with $n$ observations ends at a budget of $15,000',
    'We spend $10 or $50 or $100','We counted $N$ cases at US$10',
    'The program uses \\$x_1','The rate is $R<C$','$$x=2$$',
    'The optimum is obtained when $a \\le b < c$','A count of $N$ trials with no trailing stop',
    'The lower limit is 0.23','设样本数为 $n$，则有 $n<10$',
  ])assert.equal(integrity.isPossiblyTruncatedAbstract(text),false,text);
});
test('legacy recovery is bounded, preserves review and notes, and retains longer evidence',async()=>{
  const mf=new Miniflare({host:'127.0.0.1',cf:false,modules:true,d1Databases:['DB'],script:'export default {fetch(){return new Response("QA")}}'});
  try {
    const db=await mf.getD1Database('DB');
    await db.batch([
      db.prepare('CREATE TABLE monitored_papers(id TEXT,space_id TEXT,doi TEXT,title TEXT,authors TEXT,url TEXT)'),
      db.prepare("CREATE TABLE paper_insights(paper_id TEXT,space_id TEXT,abstract_text TEXT,analysis_model TEXT,analysis_source TEXT,ever_recommended INTEGER,screening_reason TEXT,updated_at TEXT,notes TEXT)"),
      db.prepare("CREATE TABLE paper_abstract_recovery(paper_id TEXT PRIMARY KEY,space_id TEXT,status TEXT,source_url TEXT,retry_at INTEGER DEFAULT 0,attempted_json TEXT,result_json TEXT,lock_token TEXT,lease_until INTEGER DEFAULT 0,updated_at TEXT)"),
    ]);
    const old='a'.repeat(2200),full=old+' A verified closing statement.';
    await db.prepare("INSERT INTO monitored_papers VALUES ('p','s','10.0000/a','Title','Author','https://example.org')").run();
    await db.prepare("INSERT INTO paper_insights VALUES ('p','s',?,'existing-model','deepseek',1,'saved review','','User note')").bind(old).run();
    let calls=0;
    const recover=await loadFunction('lib/abstract-recovery.ts','recoverPaperAbstract',{
      ...integrity,ABSTRACT_BLOCK_REASON:'Abstract evidence unavailable after bounded enrichment',
      readAbstractRecovery:async(db,s,p)=>db.prepare('SELECT * FROM paper_abstract_recovery WHERE paper_id=? AND space_id=?').bind(p,s).first(),
      lookupAbstract:async()=>{calls++;return {hit:{abstractText:full,sourceUrl:'https://example.org'},diagnostics:[],retryMs:0,related:null,failed:false}},
      fetchExternalSource:()=>{throw Error('No network in fixture')},
    });
    const result=await recover(db,'s','p');
    assert.equal(result.status,'found');
    assert.match(result.attempted_json,/legacy_truncated/);
    const row=await db.prepare('SELECT * FROM paper_insights').first();
    assert.equal(row.abstract_text,full);
    assert.equal(row.analysis_model,'existing-model');assert.equal(row.analysis_source,'deepseek');
    assert.equal(row.notes,'User note');assert.equal(row.screening_reason,'saved review');
    await recover(db,'s','p');assert.equal(calls,1,'complete evidence does not trigger repeated lookups');
    await db.prepare('UPDATE paper_insights SET abstract_text=?').bind(old).run();
    await db.prepare('UPDATE paper_abstract_recovery SET retry_at=?').bind(Date.now()+60000).run();
    await recover(db,'s','p');assert.equal(calls,1,'cooldown remains authoritative');
  } finally {await mf.dispose()}
});

test('verification uses the full current abstract even when old claim snippets exist',async()=>{
 const full='A source coding abstract. '.repeat(110)+'Tail scope: sources with memory.';
 const evidence=await loadFunction('app/api/monitor/route.ts','recommendationVerificationEvidence',{cleanText:s=>s.trim(),abstractEvidenceUnits});
 let claimReads=0;
 const database={prepare:()=>{claimReads++;return {bind:()=>({all:async()=>({results:[{id:'old',evidence_quote:'An earlier narrow excerpt without the closing scope statement.'}]})})}}};
 const result=await evidence(database,'s',{canonicalId:'a',abstractText:full});
 assert.equal(result.source,'abstract');
 assert.equal(result.units.map(x=>x.text).join(' '),full);
 assert.equal(claimReads,0);
 const fallback=await evidence(database,'s',{canonicalId:'a',abstractText:''});
 assert.equal(claimReads,1); assert.equal(fallback.source,'stored_claims');
});

test('legacy no-abstract descriptions remain placeholders regardless of their length',()=>{
 const legacy='This classic paper supplies information measures. '.repeat(12)+'The abstract is missing, so specific results cannot be verified.';
 assert.equal(integrity.isAbstractPlaceholder(legacy),true);assert.equal(integrity.needsAbstractRecovery(legacy),true);
 assert.equal(integrity.isAbstractPlaceholder('这篇论文介绍信息度量。摘要缺失，无法确认具体证明细节。'),true);
 assert.equal(integrity.isAbstractPlaceholder('We study an abstract representation of missing observations.'),false);
});
test('a shorter verified abstract replaces a legacy placeholder, preserves notes and cannot overwrite a concurrent correction',async()=>{
 const mf=new Miniflare({host:'127.0.0.1',cf:false,modules:true,d1Databases:['DB'],script:'export default {fetch(){return new Response("QA")}}'});
 try{
  const db=await mf.getD1Database('DB');
  await db.batch([
   db.prepare('CREATE TABLE monitored_papers(id TEXT,space_id TEXT,doi TEXT,title TEXT,authors TEXT,url TEXT)'),
   db.prepare('CREATE TABLE paper_insights(paper_id TEXT,space_id TEXT,abstract_text TEXT,analysis_model TEXT,analysis_source TEXT,ever_recommended INTEGER,screening_reason TEXT,updated_at TEXT,notes TEXT)'),
   db.prepare('CREATE TABLE paper_abstract_recovery(paper_id TEXT PRIMARY KEY,space_id TEXT,status TEXT,source_url TEXT,retry_at INTEGER DEFAULT 0,attempted_json TEXT,result_json TEXT,lock_token TEXT,lease_until INTEGER DEFAULT 0,updated_at TEXT)'),
  ]);
  const old='Legacy description of a classic paper. '.repeat(16)+'The abstract is missing, so its results remain unverified.',short='Verified source abstract for an isolated test; not a real academic statement. '.repeat(3);
  await db.prepare("INSERT INTO monitored_papers VALUES('p','s','10.0000/a','Title','Author','https://example.org')").run();
  await db.prepare("INSERT INTO paper_insights VALUES('p','s',?,'saved-model','deepseek',1,'saved review','','Keep this note')").bind(old).run();
  let calls=0,beforeReply=async()=>{};
  const recover=await loadFunction('lib/abstract-recovery.ts','recoverPaperAbstract',{
   ...integrity,ABSTRACT_BLOCK_REASON:'Abstract evidence unavailable after bounded enrichment',
   readAbstractRecovery:async(db,s,p)=>db.prepare('SELECT * FROM paper_abstract_recovery WHERE paper_id=? AND space_id=?').bind(p,s).first(),
   lookupAbstract:async()=>{calls++;await beforeReply();return {hit:{abstractText:short,sourceUrl:'https://example.org/abstract'},diagnostics:[],retryMs:0,related:null,failed:false}},fetchExternalSource:()=>{throw Error('No network')},
  });
  assert.equal((await recover(db,'s','p')).status,'found');
  let row=await db.prepare('SELECT * FROM paper_insights').first();assert.equal(row.abstract_text,short);assert.equal(row.notes,'Keep this note');assert.equal(row.analysis_model,'saved-model');assert.equal(row.analysis_source,'deepseek');
  await recover(db,'s','p');assert.equal(calls,1,'a complete short abstract with source provenance is not repeatedly retrieved');
  const correction='Concurrent verified correction. '.repeat(24);
  await db.prepare('UPDATE paper_insights SET abstract_text=?').bind(old).run();await db.prepare('UPDATE paper_abstract_recovery SET retry_at=0').run();
  beforeReply=()=>db.prepare('UPDATE paper_insights SET abstract_text=?').bind(correction).run();
  const stale=await recover(db,'s','p');assert.equal(stale.status,'superseded');assert.equal(stale.source_url,'');
  row=await db.prepare('SELECT * FROM paper_insights').first();assert.equal(row.abstract_text,correction);assert.equal(row.notes,'Keep this note');
 }finally{await mf.dispose()}
});

test('editorial solicitations provide no abstract evidence, even with a long description',async()=>{
  const {reviewableAbstract,abstractOutcome} = await loadModule('lib/discovery/abstract-audit.ts');
  const {coalesceDiscoveredPublications} = await loadModule('lib/monitor-candidate-queue.ts');
  const editorial = 'Request for Columns! We invite interested readers to contact the journal. '
    + 'There is space for submissions on key questions in many areas of research. '.repeat(7);
  const accepted = 'We study the language of calls for papers in journal newsletters. An analysis of 320 notices reveals a change in editorial emphasis.';
  for(const text of [editorial,'Call for papers. Please submit your manuscript by June.','征稿启事。欢迎相关领域的研究人员投稿。']){
    assert.equal(abstractOutcome(text),'placeholder');
    assert.equal(integrity.needsAbstractRecovery(text),true);
    assert.equal(reviewableAbstract(text),false);
    assert.deepEqual(abstractEvidenceUnits(text,{complete:true}),[]);
  }
  for(const text of [accepted,'Call for papers: a longitudinal analysis of editorial decisions and incentives.',
      '征稿启事。本文分析十年间征稿启事中的措辞变化。','We invite readers to submit a replication study.']){
    assert.equal(integrity.isAbstractPlaceholder(text),false);
  }
  assert.equal(reviewableAbstract(accepted),true);
  const base={doi:'10.5555/notice-test',title:'Editing for the sciences',authors:'Alex Example',provenance:[]};
  for(const abstracts of [[editorial,accepted],[accepted,editorial],[editorial]]){
    const rows=await coalesceDiscoveredPublications(abstracts.map(abstractText=>({...base,abstractText})));
    assert.equal(rows.length,1);
    assert.equal(rows[0].abstractText,abstracts.includes(accepted)?accepted:'');
  }
});
