import {readPreprintOrigin,recoveryManuscript} from '../lib/abstract-origin.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Miniflare } from 'miniflare';
import { build } from 'esbuild';
import { enqueueMonitorCandidates } from '../lib/monitor-candidate-queue.ts';
import { matchesScholarId, failureOutcome, reviewableAbstract, mergeAbstractChecks, parseAbstractChecks } from '../lib/discovery/abstract-audit.ts';
import { qualityQueueCountsSql } from '../lib/monitor-quality-status-sql.mjs';

const moduleFile=await build({entryPoints:['lib/monitor-abstract-queue.ts'],bundle:true,write:false,platform:'node',format:'esm'});
const {deferMissingScreenEvidence}=await import('data:text/javascript;base64,'+Buffer.from(moduleFile.outputFiles[0].text).toString('base64'));

import {recoverPaperAbstract,provide} from './helpers/abstract-recovery.mjs';

test('batch identity and source errors are checked even on a nominal success',()=>{
  assert.equal(matchesScholarId('DOI:10.1234/work',{DOI:'10.1234/WORK'}),true);
  assert.equal(matchesScholarId('DOI:10.1234/work',{DOI:'10.1234/WORK-2'}),false);
  assert.equal(matchesScholarId('DOI:10.1234/work',null),false);
  assert.equal(matchesScholarId('ARXIV:2504.01010',{ArXiv:'2504.01010v2'}),true);
  assert.equal(matchesScholarId('ARXIV:2504.01010',{ArXiv:'2504.01011'}),false);
  for(const [value,reason] of [[{name:'TimeoutError'},'timeout'],[{name:'SemanticScholarQuotaError'},'quota'],
    [{status:429},'rate_limited'],[{status:503},'source_error'],[{name:'ExternalSourceCooldownError'},'cooldown']])
    assert.equal(failureOutcome(value),reason);
  assert.equal(reviewableAbstract('This is context. '.repeat(17)+'The abstract is missing.'),false);
  assert.equal(reviewableAbstract('X'.repeat(2200)),false);
  const initial=[{id:'one',ready:false,attempts:[{source:'openalex',outcome:'timeout'}]}];
  const next=[{id:'one',ready:true,attempts:[{source:'datacite',outcome:'found'}]}];
  const merged=mergeAbstractChecks(initial,next);
  assert.equal(merged.length,1);assert.equal(merged[0].ready,true);
  assert.equal(merged[0].attempts.length,2);
  assert.deepEqual(parseAbstractChecks(merged),merged);
  assert.deepEqual(parseAbstractChecks([null,{},false]),[]);
});

test('a real D1 evidence hold survives reload and reopens only on retry or matching new evidence', {timeout:30000}, async()=>{
  const source=await readFile('db/repository.ts','utf8');
  const tables=['monitored_papers','paper_insights','monitor_candidate_sources','monitor_runs','paper_feedback','paper_abstract_recovery'];
  const sql=[...source.matchAll(/database\.prepare\("(CREATE (?:TABLE|UNIQUE INDEX) IF NOT EXISTS [^"]*)"\)/g)].map(m=>m[1])
    .filter(sql=>tables.some(t=>sql.startsWith('CREATE TABLE IF NOT EXISTS '+t+' ')||sql.includes(' ON '+t+'(')));
  const mf=new Miniflare({host:'127.0.0.1',cf:false,modules:true,d1Databases:['DB'],script:'export default {fetch(){return new Response("QA")}}'});
  try {
    const db=await mf.getD1Database('DB');
    await db.batch([db.prepare('CREATE TABLE research_spaces(id TEXT PRIMARY KEY)'),...sql.map(q=>db.prepare(q)),db.prepare("INSERT INTO research_spaces VALUES('space')")]);
    const sample=name=>({canonicalId:'doi:10.1234/'+name,doi:'10.1234/'+name,title:'Fixture title for '+name,authors:'Example Author',
      venue:'Fixture',url:'https://example.org/paper',publishedAt:'2026-01-01',abstractText:'',horizon:'years',source:'crossref',
      citationCount:1,qualityScore:85,relevanceScore:80,priorityVenue:false,provenance:[{sourceKey:'crossref:topic',channel:'topic',queryKey:'test'}]});
    const [one,two,prior,dismissed,active,stale]=['first','second','reviewed','dismissed','busy','stale'].map(sample);
    const all=[one,two,prior,dismissed,active,stale];
    await enqueueMonitorCandidates(db,'space',all);
    const row=async x=>db.prepare("SELECT p.id,i.* FROM monitored_papers p JOIN paper_insights i ON p.id=i.paper_id WHERE p.canonical_id=?").bind(x.canonicalId).first();
    await db.prepare("UPDATE paper_insights SET ever_recommended=1,analysis_source='deepseek',llm_recommended=1 WHERE paper_id=?").bind((await row(prior)).id).run();
    await db.prepare("INSERT INTO paper_feedback(id,space_id,paper_id,feedback) VALUES('f','space',?,'not_relevant')").bind((await row(dismissed)).id).run();
    await db.prepare("UPDATE paper_insights SET abstract_text='superseding text' WHERE paper_id=?").bind((await row(stale)).id).run();
    const attempts=[{source:'crossref',outcome:'not_found'},{source:'arxiv',outcome:'timeout'}];
    const checks=[one,two].map(x=>({id:x.canonicalId,ready:false,attempts}));
    const pinned=new Set([active.canonicalId]);
    assert.equal((await deferMissingScreenEvidence(db,'other',all,checks,pinned)).size,0);
    assert.deepEqual(await deferMissingScreenEvidence(db,'space',all,checks,pinned),new Set([one.canonicalId,two.canonicalId]));
    assert.equal((await row(prior)).llm_recommended,1);
    for(const item of [active,dismissed,stale]) assert.equal((await row(item)).analysis_source,'metadata');
    const counts=()=>db.prepare(qualityQueueCountsSql('1=1')).bind('2025-01-01','2025-01-01','space').first();
    assert.equal((await counts()).awaitingAbstractCount,2);
    const recovery=await db.prepare('SELECT * FROM paper_abstract_recovery WHERE paper_id=?').bind((await row(one)).id).first();
    assert.equal(recovery.status,'source_error');assert.ok(recovery.retry_at>Date.now());
    assert.deepEqual(JSON.parse(recovery.attempted_json),attempts);
    await enqueueMonitorCandidates(db,'space',[{...one,abstractText:'The abstract is missing. '.repeat(14)}]);
    assert.equal((await counts()).awaitingAbstractCount,2);
    const valid='Genuine source text in a controlled test. '.repeat(10);
    await enqueueMonitorCandidates(db,'space',[{...one,abstractText:valid}]);
    assert.equal((await row(one)).analysis_source,'metadata');
    assert.equal((await row(one)).abstract_text,valid);
    assert.equal((await row(one)).llm_recommended,0);
    assert.equal((await counts()).awaitingAbstractCount,1);
    await db.prepare('UPDATE paper_abstract_recovery SET retry_at=0').run();
    assert.equal((await counts()).awaitingAbstractCount,0);
    const text='This complete record matches the exact title and the given and family name of the recorded author. '.repeat(6).trim();
    let calls=0;
    const fixture=(item,name='Author, Example')=>({data:[{id:'10.48550/arxiv.2504.01010',attributes:{
      titles:[{title:item.title}],creators:[{name}],publicationYear:2025,
      descriptions:[{descriptionType:'Abstract',description:text}]
    }}]});
    provide(async source=>{
      calls++;
      assert.equal(source,'datacite');
      return Response.json(fixture(two));
    });
    const second=(await row(two)).id;
    assert.equal(await recoverPaperAbstract(db,'other',second,true),null);
    assert.equal(calls,0);
    const hit=await recoverPaperAbstract(db,'space',second,true);
    assert.equal(hit.status,'found');
    assert.match(hit.source_url,/api\.datacite\.org/);
    const reopened=await row(two);
    assert.equal(reopened.abstract_text,text);
    assert.equal(reopened.analysis_source,'metadata');
    assert.equal(reopened.analysis_model,'');
    assert.equal(reopened.screening_reason,'');
    assert.equal(reopened.llm_recommended,0);
    const link=id=>db.prepare('SELECT preprint_url FROM paper_publication_versions WHERE paper_id=?').bind(id).first('preprint_url');
    assert.equal(await link(second),'https://arxiv.org/abs/2504.01010');
    const supplied=recoveryManuscript(hit.source_url);
    assert.equal(supplied,await link(second));
    assert.equal(await readPreprintOrigin(db,'space',second,text,supplied),supplied);
    assert.equal(await readPreprintOrigin(db,'space',second,text+'changed',supplied,supplied),undefined);
    await recoverPaperAbstract(db,'space',second,true);
    assert.equal(calls,1);
    const preserved=sample('short-formal');
    preserved.abstractText='Final measurements are valid only for the stated sample size. '.repeat(4).trim();
    await enqueueMonitorCandidates(db,'space',[preserved]);
    provide(async source=>source==='datacite'?Response.json(fixture(preserved)):new Response(null,{status:404}));
    const preservedId=(await row(preserved)).id;
    const unchanged=await recoverPaperAbstract(db,'space',preservedId,true);
    assert.notEqual(unchanged.status,'found');
    assert.equal((await row(preserved)).abstract_text,preserved.abstractText);
    assert.equal(await link(preservedId),null);
    const conflicts=['other-author','other-link','lost-lease','concurrent-link','concurrent-text','corrected-identity'].map(sample);
    await enqueueMonitorCandidates(db,'space',conflicts);
    for (const item of conflicts) {
      const id=(await row(item)).id;
      const scenario=item.doi.split('/').at(-1);
      if (scenario==='other-link') await db.prepare("UPDATE paper_publication_versions SET preprint_url='https://arxiv.org/abs/2504.02020' WHERE paper_id=?").bind(id).run();
      provide(async source=>{
        if(source!=='datacite')return new Response(null,{status:404});
        if(scenario==='lost-lease')await db.prepare("UPDATE paper_abstract_recovery SET lock_token='new' WHERE paper_id=?").bind(id).run();
        if(scenario==='concurrent-text')await db.prepare("UPDATE paper_insights SET abstract_text='new evidence' WHERE paper_id=?").bind(id).run();
        if(scenario==='corrected-identity')await db.prepare("UPDATE monitored_papers SET doi='10.1234/different' WHERE id=?").bind(id).run();
        return Response.json(fixture(item,scenario==='other-author'?'Wrong Author':'Example Author'));
      });
      const racing=scenario==='concurrent-link'?{
        prepare:q=>db.prepare(q),
        async batch(statements){
          if(statements.length===4) await db.prepare("UPDATE paper_publication_versions SET preprint_url='https://arxiv.org/abs/2504.02020' WHERE paper_id=?").bind(id).run();
          return db.batch(statements);
        }
      }:db;
      const result=await recoverPaperAbstract(racing,'space',id,true);
      assert.notEqual(result.status,'found',scenario);
      assert.equal(result.source_url,'',scenario);
      assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM paper_abstract_origins WHERE paper_id=?").bind(id).first("n"),0,scenario);
      assert.equal((await row(item)).abstract_text,scenario==='concurrent-text'?'new evidence':'',scenario);
      assert.equal(await link(id),scenario.endsWith('link')?'https://arxiv.org/abs/2504.02020':null,scenario);
    }
  } finally {await mf.dispose()}
});
