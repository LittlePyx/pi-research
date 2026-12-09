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