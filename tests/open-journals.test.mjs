import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {openJournalTopic,openJournalUrl,openJournalPapers} from '../lib/discovery/open-journals.ts';
import {discoveryReceipts,parseReceipts,projectDiscoveryAudit} from '../lib/discovery/receipts.ts';
import {boundedFigureHtml} from '../lib/paper-figure.ts';

const terms=['tree ring','summer temperature'];
const rules=[{subject:['树轮','tree ring','wood density'],focus:['summer temperature']}];
const start='2021-12-13',end='2026-06-14';
const row={doi:'10.1234/article.987',title:'A summer <i>temperature</i> record',authorString:'A and B',abstractText:'Temperature &amp; density.',
 firstPublicationDate:'2022-06-15',journalInfo:{journal:{title:'Research Journal'}},isOpenAccess:'Y',inPMC:'Y',pmcid:'PMC123456',license:'cc by',
 pubTypeList:{pubType:['Journal Article','research-article']},fullTextUrlList:{fullTextUrl:[{url:'https://untrusted.invalid/'}]}};
const page=(...result)=>({hitCount:result.length,resultList:{result}});
const parse=(...result)=>openJournalPapers(page(...result),start,end);

test('the journal supplement rotates narrowly scoped concepts and never sends a raw brief',()=>{
 assert.deepEqual(openJournalTopic(rules,1),terms);
 assert.deepEqual(openJournalTopic([{subject:['one'],focus:[]}],1),[]);
 assert.deepEqual(openJournalTopic([{subject:['tree ring'],focus:['temperature'],context:['未翻译']}],1),[]);
 assert.deepEqual(openJournalTopic([...rules,{subject:['oscillator'],focus:['noise'],context:['cavity']}],2),['oscillator','noise','cavity']);
 const url=openJournalUrl(terms,start,end);
 assert.equal(url.hostname,'www.ebi.ac.uk');
 assert.equal(url.searchParams.get('pageSize'),'12');
 const query=url.searchParams.get('query');
 assert(query.startsWith('TITLE_ABS:"tree ring" AND TITLE_ABS:"summer temperature"'));
 assert(query.includes('FIRST_PDATE:['+start+' TO '+end+']'));
 assert(query.includes('LICENSE:"CC BY"'));
 for(const s of ['name@example.org','full" OR *','12345678','our API key','secret','raw\ntext']){
  assert.throws(()=>openJournalUrl([s,'topic'],start,end));
 }
 assert.throws(()=>openJournalUrl(terms,'2025-02-29',end));
 assert.throws(()=>openJournalUrl(terms,end,start));
});

test('only identifiable open research articles inside the exact window become ordinary candidates',()=>{
 const [result]=parse(row,row);
 assert.equal(parse(row,row).length,1);
 assert.equal(result.title,'A summer temperature record');
 assert.equal(result.abstractText,'Temperature & density.');
 assert.equal(result.url,'https://doi.org/'+row.doi);
 assert.equal(result.source,'europe_pmc');
 assert.equal(result.relevanceScore,0);
 assert(!('recommended' in result));
 assert(!JSON.stringify(result).includes('untrusted'));
 for(const day of [start,end])assert.equal(parse({...row,firstPublicationDate:day}).length,1);
 for(const change of [{license:'cc by-nc'},{license:[]},{license:undefined},{pmcid:'../PMC1'},{pmcid:''},{isOpenAccess:'N'},{inPMC:'N'},
   {isRetracted:'Y'},{firstPublicationDate:'2023-02-29'},{firstPublicationDate:'2021-12-12'},{firstPublicationDate:'2026-06-15'},
   {doi:'10.48550/arxiv.2212.12345'},{doi:'https://untrusted.invalid/'},{abstractText:''},{title:'Retraction: A summer record'},
   {pubTypeList:{pubType:['research-article','Retraction of Publication']}},{pubTypeList:{pubType:['preprint']}},{title:''},{authorString:''}]){
   assert.deepEqual(parse({...row,...change}),[]);
 }
 assert.deepEqual(parse(),[]);
 assert.throws(()=>openJournalPapers({error:'upstream failure'},start,end));
 assert.throws(()=>openJournalPapers({...page(),hitCount:20},start,end));
});

test('a conflicting identity or a retraction in another copy is never silently selected',()=>{
 for(const alteration of [{pmcid:'PMC234567'},{title:'Unrelated paper'},{doi:'10.1234/another'},{isRetracted:true},{firstPublicationDate:'2022-06-16'}]){
   assert.deepEqual(parse(row,{...row,...alteration}),[]);
 }
});

test('audit keeps the new source distinct while older masks retain their meanings',()=>{
 const p={...parse(row)[0],provenance:[{sourceKey:'europe_pmc:topic'}]};
 const old={...p,doi:'10.1234/other',canonicalId:'doi:10.1234/other',provenance:[{sourceKey:'unknown'}]};
 const receipt=discoveryReceipts([p,old],[p],[p]);
 assert.equal(receipt.rows[1][2],256);
 const audit=projectDiscoveryAudit({receipts:parseReceipts({years:receipt}),screens:[],discoveredCandidateIds:[p.canonicalId],currentCandidateIds:[p.canonicalId],deepCompletedIds:[],deepDeferredIds:[],verificationIds:[],verificationCompletedIds:[]});
 assert.deepEqual(audit.records[0].rows.map(r=>r.sources),[['europe_pmc'],['other']]);
 assert.doesNotMatch(JSON.stringify(audit),/Temperature & density/);
});

const file=readFileSync(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
const ast=ts.createSourceFile('monitor.ts',file,ts.ScriptTarget.Latest,true);
function realFunction(name,deps){
 const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
 const js=ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 return new Function(...Object.keys(deps),js+';return '+name)(...Object.values(deps));
}
test('the real lookup respects cooldowns, bounded transport, admission and partial failures',async()=>{
 const events=[],coverage=[];
 let allowed=false,response;
 const lookup=realFunction('fetchOpenJournalWindow',{openJournalTopic,openJournalUrl,openJournalPapers,boundedFigureHtml,
   shouldRunDiscoveryQuery:async()=>allowed,isoDate:v=>v,dateBefore:(_,offset)=>offset===1825?start:end,
   isResearchPaper:()=>true,discoveryQueryKey:async()=> 'example',
   recordDiscoveryCoverage:async(_db,_s,_h,plan,_cursor,hits,error)=>coverage.push({hits,error,plan}),
   fetchExternalSource:async(url,init,options)=>{events.push({url,init,options});return response()}});
 const run=()=>lookup({},'test',{key:'years',daysFrom:1825,daysUntil:181},new Date(),rules,1,p=>p.doi===row.doi);
 assert.deepEqual(await run(),[]);assert.equal(events.length,0);
 allowed=true;
 response=()=>Response.json(page(row,{...row,doi:'10.1234/other',pmcid:'PMC123457',title:'Unrelated paper'}));
 const found=await run();
 assert.equal(found.length,2);assert.equal(coverage[0].hits.length,1);
 assert.equal(found[0].provenance[0].sourceKey,'europe_pmc:topic');
 assert.equal(events[0].options.maxRetries,0);assert.equal(events[0].init.redirect,'manual');
 assert(events[0].init.signal instanceof AbortSignal);
 for(const fn of [()=>{throw new DOMException('private data','TimeoutError')},()=>new Response(null,{status:429}),
   ()=>Response.redirect('https://untrusted.invalid/'),()=>Response.json({error:'private data'}),()=>new Response('x'.repeat(2000001),{headers:{'content-type':'application/json'}})]){
   response=fn;assert.deepEqual(await run(),[]);
   assert(coverage.at(-1).error);assert.doesNotMatch(coverage.at(-1).error,/private data/);
 }
 assert.equal(events.length,6);
  // Consecutive misses can otherwise eliminate the oldest window even
  // after the service has recovered. Each window gets at most one call.
  for(const [key,budget] of [["days",450],["months",2000],["years",4000]]){
    response=()=>new Response(null,{status:503});
    const before=events.length;
    await lookup({},"test",{key,daysFrom:1825,daysUntil:181},new Date(),rules,1,()=>true);
    assert.equal(events.length,before+1);
    assert.equal(events.at(-1).options.maxInlineWaitMs,budget);
    assert.equal(events.at(-1).options.maxRetries,0);
    assert.match(coverage.at(-1).error,/503/);
  }
});
