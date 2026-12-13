import test from 'node:test';
import assert from 'node:assert/strict';
import {sourceQuery,summarizeQueries,validatedSources} from '../lib/discovery/query-coverage.ts';
import {discoveryReceipts,parseReceipts,reviewEvidenceCounts} from '../lib/discovery/receipts.ts';
import {briefSearchWindows} from '../lib/task-brief.ts';
import {parseArxivAtom} from '../lib/discovery/arxiv.ts';
import {parseDataCiteArxivRecords} from '../lib/discovery/datacite.ts';
import {createCrossrefReader} from '../lib/discovery/crossref-reader.ts';

test('only the source, counts and a bounded set of failure types enter a search window',()=>{
 const cases=[
  ['research-route:network',null,'Semantic Scholar','completed'],
  ['semantic_scholar:topic',{name:'SemanticScholarQuotaError'},'Semantic Scholar','quota'],
  ['openalex:topic',{name:'ExternalSourceCooldownError',lastStatus:429},'OpenAlex','limited'],
  ['openalex:topic',{message:'429 papers'},'OpenAlex','incomplete'],
  ['arxiv:alternatives','arXiv returned 429','arXiv','limited'],
  ['datacite:arxiv',new Error('DataCite returned 504'),'DataCite','timedOut'],
  ['research-route:private-question','Crossref request deadline reached','Crossref','timedOut'],
  ['europe_pmc:topic',{name:'TimeoutError'},'Europe PMC','timedOut'],
  ['semantic_scholar:topic',{name:'SemanticScholarRateLimitError'},'Semantic Scholar','limited'],
  ['crossref:problem:p:months',null,'Crossref','completed'],
  ['crossref:journal:1234','Online-date directory exceeded three pages','Crossref','incomplete'],
  ['private-question','see https://unused.invalid/?q=private-question','other','incomplete'],
 ];
 const entries=cases.map(([key,value,source,outcome])=>{
   const v=sourceQuery(key,value);
   assert.deepEqual(v,{source,outcome});
   return v;
 });
 const days=discoveryReceipts([],[],[],[],entries);
 const months=discoveryReceipts([],[],[],[],[sourceQuery('openalex:topic')]);
 entries.push(sourceQuery('crossref:late','late failure'));
 const receipts=parseReceipts(JSON.parse(JSON.stringify({days,months})));
 assert.deepEqual(receipts,{days,months});
 assert.equal(days.checkedQueries,12);
 assert.equal(days.failedQueries,10);
 assert.equal(months.checkedQueries,1);
 const counts=reviewEvidenceCounts({receipts,screens:[],deepCompletedIds:[],verificationCompletedIds:[]});
 assert.equal(counts.checkedQueries,13);
 assert.equal(counts.failedQueries,10);
 const h={completed:true,rawCandidates:0,candidates:0};
 const windows=briefSearchWindows({receipts,horizonStats:{days:h,months:h,years:{...h,completed:false}}});
 assert.deepEqual(windows[0].sources,days.sources);
 assert.deepEqual(windows[1].sources,[{source:'OpenAlex',completed:1,limited:0,quota:0,timedOut:0,unavailable:0,incomplete:0}]);
 assert.doesNotMatch(JSON.stringify({receipts,windows}),/private-question|https?:|reached|directory exceeded|unused/i);
});

test('old receipts remain readable while spoofed names, invalid counts and inconsistent totals are dropped',()=>{
 const {sources}=summarizeQueries([sourceQuery('arxiv:topic','request timed out')]);
 const [a]=sources;
 assert.deepEqual(validatedSources([{...a,debug:'private message'}],1,1),{sources});
 for(const [rows,total,failed] of [[undefined,1,1],[[a,a],2,2],[[a],1,0],[[a],3,1],[[null],1,1],
    [[{...a,source:'unknown'}],1,1],[[{...a,limited:-1}],0,0],[[{...a,timedOut:1.1}],1,1]]){
   assert.deepEqual(validatedSources(rows,total,failed),{});
   const {days}=parseReceipts({days:{rows:[],checkedQueries:total,failedQueries:failed,sources:rows}});
   assert.equal(days.sources,undefined);
   assert.equal(days.failedQueries,failed);
 }
});

test('a source error page must not count as a successful query with no matches',async()=>{
 for (const xml of ['<html>interrupted</html>','<feed><entry></feed>','<feed><entry></entry>',
    '<feed><entry><id>http://arxiv.org/api/errors#bad</id><title>Error</title></entry></feed>'])
    assert.throws(()=>parseArxivAtom(xml,true),/arXiv/);
 assert.deepEqual(parseArxivAtom('<?xml version="1.0"?><feed xmlns="urn:feed"></feed>',true),[]);
 const entry='<entry><id>http://arxiv.org/abs/2510.00001v2</id><title>Test</title></entry>';
 assert.equal(parseArxivAtom('<feed>'+entry+'</feed>',true).length,1);
 assert.equal(parseArxivAtom(entry).length,1);
 for (const data of [null,{error:'bad'},{data:'bad'}])
    assert.throws(()=>parseDataCiteArxivRecords(data,true),/DataCite/);
 assert.deepEqual(parseDataCiteArxivRecords({data:[]},true),[]);
 for (const body of [null,{error:'bad'},{message:{items:{}}}]){
   const reader=createCrossrefReader(async()=>Response.json(body));
   await assert.rejects(reader.read(new URL('https://example.invalid/works'),'search',Date.now()+5000),/Incomplete Crossref/);
 }
});

test('timeouts, rate limits and temporary unavailability stay distinct after a cooldown or replay',()=>{
 const resolve=issue=>sourceQuery("crossref:topic",issue).outcome;
 for(const [code,reason] of [[429,"limited"],[503,"unavailable"],[504,"timedOut"]]){
   for(const form of [{status:code},{lastStatus:code},new Error("Crossref returned "+code)]){
    assert.equal(resolve(form),reason);
   }
 }
 assert.equal(resolve("503 results"),"incomplete");
 assert.equal(resolve("Crossref request deadline reached while waiting for a request slot"),"timedOut");
 const old={source:"OpenAlex",completed:0,quota:0,limited:0,timedOut:0,incomplete:1};
 assert.deepEqual(validatedSources([old],1,1),{sources:[{...old,unavailable:0}]});
 assert.deepEqual(validatedSources([{...old,unavailable:null}],1,1),{});
});
