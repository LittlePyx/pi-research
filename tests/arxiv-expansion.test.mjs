import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {alternativeArxivQuery,buildArxivSearchQuery} from '../lib/discovery/arxiv.ts';
import {parseProblemQueries,supplementTopics} from '../lib/problem-query-plan.ts';
import {parseTopicRules} from '../lib/discovery/admission.ts';

const from=new Date('2021-12-13T04:00:00Z'),until=new Date('2026-06-14T12:00:00Z');
const focus='oscillator phase transition narrow line';
const rule={subject:['oscillator','cavity','resonator','other name'],focus:['phase transition','critical point'],context:['narrow line','spectroscopy']};
const topics=parseTopicRules([rule,{subject:['neutrino','muon'],focus:['irrelevant']}]);

test('arXiv synonym search preserves one rule, explicit context and the inclusive time window',()=>{
 const alt=alternativeArxivQuery(focus,from,until,topics);
 assert.equal(alt,'((all:"oscillator" OR all:"cavity" OR all:"resonator") AND (all:"phase transition" OR all:"critical point") AND (all:"narrow line" OR all:"spectroscopy")) AND submittedDate:[202112130000 TO 202606142359]');
 assert.equal(alt.indexOf('neutrino'),-1);
 const withoutContext=alternativeArxivQuery(focus,from,until,[{...rule,context:[]}]);
 assert(!withoutContext.includes('narrow line'));
 assert(!withoutContext.includes('other name'));
 assert(!withoutContext.includes('AND ()'));
});
test('no secondary search without a restrictive lead, a distinct target and safe terms',()=>{
 const run=rules=>alternativeArxivQuery(focus,from,until,rules);
 for(const change of [
   {subject:['cavity','resonator']},{subject:['oscillator','optical oscillator']},{focus:[]},
   {subject:['oscillator','* OR all:"x"','x@example.org']},{focus:['oscillator']},{focus:['cavity']},
   {context:['未翻译']},{focus:['api key']},{focus:['token']},{focus:['private 123456']},
 ]){
   assert.equal(run([{...rule,...change}]),'');
 }
 assert.equal(run([]),'');
 assert.equal(alternativeArxivQuery('振荡器',from,until,topics),'');
});

const source=readFileSync(new URL('../app/api/monitor/route.ts',import.meta.url),'utf8');
const ast=ts.createSourceFile('route.ts',source,ts.ScriptTarget.Latest,true);
const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='fetchArxivHorizon');
const js=ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
async function collect({years=true,count=32,permit=true,supplement=200,problem=false,aliases=topics}={}){
 const calls=[],coverage=[];
 const deps={
  buildArxivSearchQuery,alternativeArxivQuery,supplementTopics,
  sourceFocusQuery:()=>focus,
  dateBefore:(_date,days)=>days===1825?from:until,
  shouldRunDiscoveryQuery:async(_db,_s,_h,p)=>p.sourceKey==='arxiv:topic'||permit,
  discoveryOffset:async(_db,_s,_h,p)=>p.sourceKey==='arxiv:topic'?32:0,
  advanceDiscoveryOffset:async(_db,_s,_h,_p,start,limit)=>start+limit,
  discoveryQueryKey:async p=>p.key,
  recordDiscoveryCoverage:async(_db,_s,_h,p,cursor,hits,error)=>coverage.push({p,cursor,hits,error}),
  fetchExternalSource:async(url,init,options)=>{
    calls.push({query:url.searchParams.get('search_query'),start:url.searchParams.get('start'),limit:url.searchParams.get('max_results'),init,options});
    if(calls.length===2&&supplement!==200)return new Response(null,{status:supplement});
    return new Response(String(calls.length));
  },
  parseArxivAtom:key=>Array.from({length:key==='1'?count:3},(_,n)=>({canonicalId:key+'-'+n})),
  normalizeArxivItem:async item=>item,
 };
 const run=new Function(...Object.keys(deps),js+';return fetchArxivHorizon')(...Object.values(deps));
 const result=await run({}, {id:'demo'}, {key:years?'years':'months',daysFrom:1825,daysUntil:181},until,0,
   {topicRules:aliases,problemQueries:problem===true?{}:problem||undefined},item=>item.canonicalId.endsWith('-1'));
 return {calls,coverage,result};
}
test('only a saturated long window may spend one further request and offsets stay independent',async()=>{
 for(const options of [{years:false,count:40},{count:31},{problem:true},{permit:false},{aliases:[]}]){
   const {calls,result}=await collect(options);
   assert.equal(calls.length,1);
   assert.equal(result.length,options.count??32);
   assert.equal(calls[0].query,buildArxivSearchQuery(focus,from,until));
 }
 const {calls,coverage,result}=await collect();
 assert.equal(result.length,35);
 assert.equal(calls.length,2);
 assert.equal(calls[1].query,alternativeArxivQuery(focus,from,until,topics));
 assert.equal(calls[1].options.maxRetries,0);
 assert.equal(calls[1].options.sourceKey,'arxiv');
 assert(calls[1].options.successSpacingMs>=3000);
 assert.deepEqual(calls.map(c=>[c.start,c.limit]),[['32','32'],['0','32']]);
 assert.deepEqual(coverage.map(c=>[c.p.sourceKey,c.cursor,c.hits.length]),[['arxiv:topic',64,1],['arxiv:alternatives',32,1]]);
 assert.equal(result.at(-1).provenance[0].queryKey,'arxiv-alternatives');
});
test('a failing synonym request preserves the primary results and records the uncovered page',async()=>{
 const {calls,coverage,result}=await collect({supplement:429});
 assert.equal(calls.length,2);
 assert.equal(result.length,32);
 assert.equal(coverage.at(-1).cursor,0);
 assert.match(coverage.at(-1).error,/429/);
 assert.equal(coverage.at(-1).hits.length,0);
});
test('same-window problem uses the same bounded request, never its question text or another topic',async()=>{
 const plan={years:[focus],months:['outline of current findings'],days:['most recent evidence']};
 const owner={id:'q',track_id:'t'};
 const align=years=>parseProblemQueries({problemId:'q',trackId:'t',days:plan.days[0],months:plan.months[0],years},owner,plan);
 const problem=align(focus);
 const same=await collect({problem});
 assert.equal(same.calls.length,2);
 assert.equal(same.calls[1].query,alternativeArxivQuery(focus,from,until,[rule]));
 assert.equal(same.calls[1].options.maxRetries,0);
 assert.equal(same.calls[1].limit,'32');
 for(const options of [{problem:align(focus+' precession')},{problem:align(focus+' 2024')},
   {problem,count:31},{problem,permit:false},{problem,years:false,count:40},{problem,aliases:[{...rule,focus:['noise']}]}]){
   assert.equal((await collect(options)).calls.length,1);
 }
 for(const status of [429,502]){
   const failure=await collect({problem,supplement:status});
   assert.equal(failure.result.length,32);
   assert.equal(failure.coverage.at(-1).cursor,0);
   assert.equal(failure.coverage.at(-1).hits.length,0);
   assert.match(failure.coverage.at(-1).error,new RegExp(status));
 }
});
