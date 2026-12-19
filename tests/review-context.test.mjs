import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {prioritizedReviewTracks, readReviewContext, sameReviewContext} from '../lib/review-context.ts';

test('A newly confirmed question route remains available to deep review after the first six routes',async()=>{
 const sql=new DatabaseSync(':memory:');
 try {
  sql.exec('CREATE TABLE research_tracks(id TEXT,space_id TEXT,title_zh TEXT,title_en TEXT,summary_en TEXT,search_queries TEXT,intelligence_json TEXT,intelligence_updated_at TEXT,position INTEGER,monitoring_status TEXT)');
  const insert=sql.prepare("INSERT INTO research_tracks VALUES(?,?,'Title','Title','','[]','{}',NULL,?,NULL)");
  for(let i=0;i<9;i++)insert.run('old-'+i,'owned',i);
  insert.run('new-question','owned',9);insert.run('foreign','another',0);
  const database={prepare(query){return{bind(...args){return{all(){return{results:sql.prepare(query).all(...args)}}}}}}};
  const baseline=await prioritizedReviewTracks(database,'owned',[]);
  assert.equal(baseline.results.length,6);assert.equal(baseline.results.some(r=>r.id==='new-question'),false);
  const current=await prioritizedReviewTracks(database,'owned',['new-question','new-question','foreign']);
  assert.equal(current.results.length,6);assert.equal(current.results[0].id,'new-question');
  assert.equal(current.results.some(r=>r.id==='foreign'),false);
  const allActive=await prioritizedReviewTracks(database,'owned',['new-question','old-8','old-7','old-6','old-5','old-4']);
  assert.deepEqual(new Set(allActive.results.map(r=>r.id)),new Set(['new-question','old-8','old-7','old-6','old-5','old-4']));
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM research_tracks').get().n,11);
 } finally {sql.close()}
});

test('Draft retries recheck the same confirmed problem and active track in the same space',async()=>{
  const sql=new DatabaseSync(':memory:');
  try {
    sql.exec(`
      CREATE TABLE research_tracks(id TEXT,space_id TEXT,title_zh TEXT,title_en TEXT,summary_en TEXT,
        search_queries TEXT,intelligence_json TEXT,intelligence_updated_at TEXT,position INTEGER,monitoring_status TEXT);
      CREATE TABLE research_problems(id TEXT,track_id TEXT,space_id TEXT,question TEXT,objective TEXT,
        status TEXT,confirmed_at TEXT,updated_at TEXT);
      CREATE TABLE research_problem_assessments(problem_id TEXT,track_id TEXT,space_id TEXT,uncertainty_en TEXT,
        next_decision_en TEXT,created_at TEXT);
      CREATE TABLE research_entry_removals(space_id TEXT,problem_id TEXT);
      INSERT INTO research_tracks VALUES ('t','s','标题','Title','','[]','{}',NULL,1,'active'),
        ('f','foreign','另一个','Other','','[]','{}',NULL,2,'active'),
        ('paused','s','已停','Paused','','[]','{}',NULL,3,'paused');
      INSERT INTO research_problems VALUES ('goal','t','s','Current?','find','active','2026','2026'),
        ('other','f','s','Other space?','find','active','2026','2026'),
        ('candidate','t','s','Unconfirmed?','find','active',NULL,'2026'),
        ('past','t','s','Stopped?','find','paused','2026','2026'),
        ('onhold','paused','s','Paused track?','find','active','2026','2026'),
        ('revoked','t','s','Removed?','find','active','2026','2026');
      INSERT INTO research_entry_removals VALUES ('s','revoked'),('another','goal');
      INSERT INTO research_problem_assessments VALUES ('goal','t','s','unknown','test','2024'),
        ('goal','t','foreign','elsewhere','skip','2026'),('goal','f','s','different track','skip','2026');
    `);
    let serial=0;
    const database={prepare:query=>({bind:(...args)=>({all:()=>({results:sql.prepare(query).all(...args),meta:{serial:++serial}})})})};
    const read=()=>readReviewContext(database,'s');
    const original=await read();
    assert.deepEqual(original.mapTracks.results.map(t=>t.id),['t']);
    assert.deepEqual(original.activeProblems.results.map(p=>[p.id,p.uncertainty_en,p.next_decision_en]),[['goal','unknown','test']]);
    assert.equal(sameReviewContext(original,await read()),true);
    for (const sqlText of [
      "UPDATE research_problems SET status='paused' WHERE id='goal'",
      "UPDATE research_problems SET confirmed_at=NULL WHERE id='goal'",
      "UPDATE research_problems SET question='Revised?' WHERE id='goal'",
      "UPDATE research_tracks SET monitoring_status='paused' WHERE id='t'",
      "INSERT INTO research_entry_removals VALUES ('s','goal')",
    ]) {
      sql.exec("SAVEPOINT previous");
      sql.exec(sqlText);
      const latest=await read();
      assert.equal(sameReviewContext(original, latest),false,sqlText);
      if(!sqlText.includes('Revised?')) assert.deepEqual(latest.activeProblems.results,[]);
      sql.exec("ROLLBACK TO previous");
    }
  } finally {sql.close()}
});
