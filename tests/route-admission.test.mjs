import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {recoverPaperAbstract,provide,ABSTRACT_BLOCK_REASON} from './helpers/abstract-recovery.mjs';
import {catalogWhere} from '../lib/library-catalog.ts';

test('route catalog keeps grounded connections and selections, not lexical candidates',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE monitored_papers(id TEXT,space_id TEXT,canonical_id TEXT,title TEXT,authors TEXT);
      CREATE TABLE paper_insights(paper_id TEXT,abstract_text TEXT);
      CREATE TABLE research_route_library(paper_id TEXT,status TEXT);
      CREATE TABLE research_route_library_reviews(paper_id TEXT,relevance TEXT);
      CREATE TABLE research_track_papers(space_id TEXT,track_id TEXT,canonical_id TEXT,curation_status TEXT);
      CREATE TABLE paper_feedback(space_id TEXT,paper_id TEXT,feedback TEXT);`);
    for(const [id,relevance] of [['lexical',null],['direct','direct'],['method','partial'],['rejected','unrelated'],['pending','insufficient'],['chosen',null]]) {
      db.prepare('INSERT INTO monitored_papers VALUES(?,?,?,?,?)').run(id,'s',id,'Gaussian approximation and entropy','A');
      db.prepare('INSERT INTO paper_insights VALUES(?,?)').run(id,'Gaussian entropy');
      db.prepare('INSERT INTO research_route_library_reviews VALUES(?,?)').run(id,relevance);
    }
    db.exec("INSERT INTO research_route_library VALUES('chosen','included')");
    const query=all=>{const w=catalogWhere('s','',['gaussian','entropy'],'t',all);return db.prepare(`SELECT p.id FROM monitored_papers p LEFT JOIN paper_insights i ON i.paper_id=p.id LEFT JOIN research_route_library m ON m.paper_id=p.id LEFT JOIN research_route_library_reviews rr ON rr.paper_id=p.id WHERE ${w.sql} ORDER BY p.id`).all(...w.bindings).map(r=>r.id);};
    assert.deepEqual(query(false),['chosen','direct','method']);
    assert.equal(query(true).length,6,'explicit full-library exploration retains candidates');
    db.exec("INSERT INTO paper_feedback VALUES('s','method','not_relevant')");
    assert.deepEqual(query(false),['chosen','direct']);
  } finally { db.close(); }
});

test('a recovered abstract requeues only a missing-evidence rejection',async()=>{
  const db=new DatabaseSync(':memory:');
  const database={
    prepare(query){
      const statement=db.prepare(query);
      return {bind(...values){
        return {first:async()=>statement.get(...values)||null,run:async()=>({meta:statement.run(...values)})};
      }};
    },
    batch:statements=>Promise.all(statements.map(s=>s.run())),
  };
  const recovered='A recovered abstract with additional findings and method details. '.repeat(8).trim();
  provide(async(source,url)=>{
    assert.equal(source,'crossref');
    return Response.json({message:{DOI:decodeURIComponent(url.split('/').at(-1)),abstract:recovered}});
  });
  try {
    db.exec(`CREATE TABLE monitored_papers(id TEXT,space_id TEXT,doi TEXT,title TEXT,authors TEXT,url TEXT);
      CREATE TABLE paper_insights(paper_id TEXT,space_id TEXT,abstract_text TEXT,analysis_model TEXT,analysis_source TEXT,ever_recommended INTEGER,screening_reason TEXT,updated_at TEXT);
      CREATE TABLE paper_abstract_recovery(paper_id TEXT PRIMARY KEY,space_id TEXT,status TEXT,source_url TEXT,retry_at INTEGER DEFAULT 0,attempted_json TEXT,result_json TEXT,lock_token TEXT,lease_until INTEGER DEFAULT 0,updated_at TEXT);`);
    for(const [id,reason,ever] of [['unrelated','Outside the research direction',0],['missing',ABSTRACT_BLOCK_REASON,0],['recommended',ABSTRACT_BLOCK_REASON,1]]) {
      db.prepare('INSERT INTO monitored_papers VALUES(?,?,?,?,?,?)').run(id,'s','10.1234/'+id,'Title','Author','https://example.org');
      db.prepare('INSERT INTO paper_insights VALUES(?,?,?,?,?,?,?,NULL)').run(id,'s','short','model','deepseek_rejected',ever,reason);
      assert.equal((await recoverPaperAbstract(database,'s',id)).status,'found');
    }
    const row=id=>db.prepare('SELECT * FROM paper_insights WHERE paper_id=?').get(id);
    assert.equal(row('unrelated').analysis_source,'deepseek_rejected');
    assert.equal(row('unrelated').analysis_model,'model');
    assert.equal(row('missing').analysis_source,'deepseek_screened');
    assert.equal(row('missing').analysis_model,'');
    assert.equal(row('recommended').analysis_source,'deepseek_rejected');
    assert.equal(row('unrelated').abstract_text,recovered);
  } finally { db.close(); }
});
