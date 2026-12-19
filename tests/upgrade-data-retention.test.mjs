import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const file = path => readFileSync(new URL('../drizzle/'+path,import.meta.url),'utf8');
const entries = JSON.parse(file('meta/_journal.json')).entries;

test('upgrade from 0073 preserves the values and identities in both existing workspaces through 0077',()=>{
  const db=new DatabaseSync(':memory:');
  try {
    db.exec('PRAGMA foreign_keys=ON');
    for(const {tag} of entries.slice(0,74)) db.exec(file(tag+'.sql'));
    const add=(table,values)=>db.prepare('INSERT INTO '+table+' ('+Object.keys(values).join(',')+
      ') VALUES ('+Object.keys(values).map(()=>'?').join(',')+')').run(...Object.values(values));
    for(const id of ['a','b']) {
      const owner_user_id='anonymous:owner-'+id;
      const space={space_id:id};
      const paper={...space,paper_id:'paper-'+id};
      add('workspace_accounts',{owner_user_id,account_id:'account-'+id});
      add('research_spaces',{id,owner_user_id,name:'Space '+id,member_name:'Reader '+id});
      add('monitor_runs',{...space,id:'scan-'+id,status:'idle'});
      add('monitored_papers',{...space,id:paper.paper_id,canonical_id:'shared:reference',title:'Existing publication',horizon:'years'});
      add('paper_reading_progress',{...paper,id:'read-'+id,status:id==='a'?'queued':'read',note:'笔记 '+id+' 🌏'});
      add('paper_reading_memories',{...paper,id:'memory-'+id,note_hash:'sample-'+id,takeaway_en:'Existing memory '+id});
      add('paper_feedback',{...paper,id:'feedback-'+id,saved:1,feedback:'relevant'});
      add('research_tracks',{...space,id:'track-'+id,title_zh:'方向 '+id,title_en:'Route '+id});
      add('research_conversations',{...space,id:'ask-'+id,question:'Question '+id,answer:'Answer '+id});
    }
    const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    const baseline=tables.map(({name})=>{
      const fields=db.prepare('PRAGMA table_info("'+name+'")').all().map(x=>'"'+x.name+'"').join(',');
      const sql='SELECT '+fields+' FROM "'+name+'"';
      return {sql,rows:db.prepare(sql).all()};
    });
    for(const {tag} of entries.slice(74,78)) {
      db.exec(file(tag+'.sql'));
      for (const {sql,rows} of baseline) assert.deepEqual(db.prepare(sql).all(),rows,tag+' '+sql);
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    }
    assert.equal(db.prepare('SELECT count(*) AS n FROM monitor_runs WHERE auto_search_enabled IS NULL').get().n,2);
  } finally {db.close()}
});
