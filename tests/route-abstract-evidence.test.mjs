import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import {Miniflare} from 'miniflare';
import {publicationText} from '../lib/publication-text.ts';
import {completeSourceAbstract,openAlexTokens} from '../lib/discovery/source-abstract.ts';
import {routePaperSelectionContradiction} from '../lib/research-map-curation.ts';
import {publicationNotice,publicationAlerts} from '../lib/discovery/publication-integrity.ts';
import {preferredResearchClassicCandidate} from '../lib/research-classic-seeds.ts';
import {mergeResearchTrackSourceBatches} from '../lib/research-map-reliability.ts';
import * as precision from '../lib/research-map-precision.ts';
import * as roles from '../lib/route-role-evidence.ts';

// Exercise the actual adapters and selection path, replacing only external I/O.
async function extract(file,names,deps={}) {
  const src=await readFile(file,'utf8');
  const ast=ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true);
  const body=ast.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name?.text)
    || ts.isVariableStatement(n)&&/^const (NON_PAPER|NON_PAPER_PHRASES|PAPER_TYPES|ROLES) =/.test(n.getText(ast)))
    .map(n=>n.getText(ast)).join('\n');
  const js=ts.transpileModule(body,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const env={publicationText,publicationNotice,publicationAlerts,completeSourceAbstract,openAlexTokens,routePaperSelectionContradiction,...precision,...roles,...deps};
  return new Function(...Object.keys(env),js+'\nreturn {'+names.join(',')+'};')(...Object.values(env));
}

const mapPath='app/api/research-map/route.ts';
const title='Joint sensor array observations in a noisy environment', doi='10.0000/sensors';
const opening='We found strong evidence for a common noise signal in the sensor array.';
const ending='However, no significant evidence of the Echo–Ridge correlations was found.';
const full=opening+' '+'We collected a separate series of independent observations. '.repeat(56)+ending;
const positive='We detected significant Echo–Ridge correlations in the joint sample.';
const identity={directionKey:'r',canonicalId:'doi:'+doi};
function index(text) {
  const entries=Object.create(null);
  text.split(' ').forEach((w,p)=>(entries[w]??=[]).push(p));
  return entries;
}

test('intact abstracts keep their final qualification from all route and citation adapters',async()=>{
  const map=await extract(mapPath,['cleanText','normalizeItem','normalizeArxivItem','normalizeOpenAlexItem'],{publicationDate:()=>null});
  const network=await extract('app/api/research-network/route.ts',['cleanText','openAlexId','openAlexDoi','canonicalId','normalizePaper','normalizeOpenAlexWork']);
  const oa={doi,id:'W4455',title,abstract_inverted_index:index(full)};
  const records=[
    await map.normalizeItem({DOI:doi,type:'journal-article',title:[title],abstract:full},'r','foundation'),
    await map.normalizeArxivItem({doi,title,authors:[],abstract:full},'r','frontier'),
    await map.normalizeOpenAlexItem(oa,'r','milestone'),
    network.normalizeOpenAlexWork(oa),
    network.normalizePaper({paperId:'qa',externalIds:{DOI:doi},title,abstract:full}),
  ];
  for(const paper of records){
    assert.equal(paper.canonicalId,identity.canonicalId);
    assert.equal(paper.abstractText,full);
  }
  // Some withdrawn deposits still report is_retracted=false.
  const held=new Set();
  assert.equal(network.normalizeOpenAlexWork({...oa,title:'WITHDRAWN: '+title,is_retracted:false},held),null);
  assert.ok(held.has(identity.canonicalId));
  held.clear();
  assert.equal(network.normalizePaper({title,paperId:'s',externalIds:{DOI:doi},abstract:'This article has been withdrawn by the authors.'},held),null);
  assert.ok(held.has(identity.canonicalId));
  assert.equal(network.normalizeOpenAlexWork({...oa,title:'An empirical study of withdrawn publications'}).canonicalId,identity.canonicalId);
  assert.equal(completeSourceAbstract('t'.repeat(12001)),'');
  assert.equal(completeSourceAbstract('t'.repeat(2200)),'');
  assert.equal(completeSourceAbstract('Abstract not provided. '+full),'');
});

test('missing or conflicting positions cannot silently turn an absence into a positive result',async()=>{
  const {openAlexAbstract}=await extract('app/api/monitor/route.ts',['openAlexAbstract'],{cleanText:publicationText});
  const broken=index(full);
  delete broken.no;
  const conflict=index(full); conflict.strong.push(conflict.no[0]);
  for(const entry of [broken,conflict,{a:[1]},{a:[0,0]},{a:[0.2]},{a:[-1]},{a:[10000]},{a:null},{a:['0']},{' ':[0]}]){
    assert.equal(openAlexTokens(entry),'');
    assert.equal(openAlexAbstract(entry),'');
  }
  assert.equal(openAlexTokens({one:[2,0],two:[1]}),'one two one');
  assert.equal(openAlexAbstract(index(full)),full);
});

async function select({summaryEn=ending,summaryZh='未发现显著相关性。',reasonEn=ending,
  reasonZh='未发现显著相关性。',quote=ending,roleReason=ending,abstractText=full}={}) {
  const seen=[];
  const {selectPapers}=await extract(mapPath,['cleanText','selectPapers'],{
    RESEARCH_GAP_SCOPE_PROMPT:'',sanitizeIntelligence:()=>null,
    callDeepSeek:async(_db,_workspace,_system,prompt)=>{
      seen.push(JSON.parse(prompt.split('Candidate records: ').at(-1))[0].abstract);
      if(prompt.includes('directionIntelligence'))return {selections:[{...identity,role:'foundation',summaryEn,summaryZh,rationaleZh:'有用的对照',rationaleEn:'Useful comparison.'}]};
      return {judgments:[{...identity,verdict:'borderline',confidence:88,reasonEn,reasonZh,
        roleEvidence:{role:'background',quote,reason:roleReason}}]};
    },
  });
  const result=await selectPapers({},'qa',{name:'test',description:'sensors'},'',[{key:'r'}],
    [{...identity,title,abstractText}],'expand','');
  assert.equal(seen.length,2);
  assert.deepEqual(seen,[abstractText,abstractText]);
  return result;
}

test('both route editors see the same final sentence and cannot reverse a null finding in either language',async()=>{
  const result=await select();
  assert.equal(result.selections[0].role,'background');
  assert.equal(result.precisionJudgments[0].verdict,'borderline');
  assert.equal(result.precisionJudgments[0].roleEvidence.quote,ending);
  const falseZh='实测检出了显著的 Echo-Ridge 相关性。';
  for(const change of [{summaryEn:positive},{summaryZh:falseZh},{reasonEn:positive},{reasonZh:falseZh},
    {roleReason:positive},{quote:'This sentence is not present anywhere in the actual abstract.'},
    {reasonEn:'It is unrelated and should not be selected.'},{abstractText:''}]) {
    const response=await select({...change,quote:change.quote||opening});
    assert.equal(response.selections.length,0,JSON.stringify(change));
  }
  const allowed=await select({abstractText:full.replace(ending,positive),summaryEn:positive,
    summaryZh:falseZh,reasonEn:positive,reasonZh:falseZh,quote:positive,roleReason:positive});
  assert.equal(allowed.selections.length,1);
});

test('large batches keep individual sources whole and exclude invisible quotations',()=>{
  const rows=Array.from({length:36},(_,i)=>({directionKey:'r',canonicalId:String(i),abstractText:full.repeat(3)}));
  rows.push({directionKey:'r',canonicalId:'last',abstractText:full.slice(0,2200)});
  const supplied=roles.routeSelectionSources(rows);
  assert.ok(supplied.size>0&&supplied.size<36);
  assert.ok([...supplied.values()].reduce((s,t)=>s+t.length,0)<=72000);
  assert.ok([...supplied.values()].every(s=>s===full.repeat(3)));
  assert.equal(supplied.has('r:last'),false);
  const [unseen]=precision.sanitizeResearchRoutePrecisionJudgments([{directionKey:'r',canonicalId:'35',
    reasonZh:'未检出。',reasonEn:ending,verdict:'direct',confidence:99,roleEvidence:{role:'foundation',quote:opening,reason:ending}}],
    new Set(['r:35']),supplied);
  assert.equal(unseen.roleEvidence,null);
});

test('a failed audit rolls back its route paper and an ignored duplicate cannot create a second verdict',async()=>{
  const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',d1Databases:['DB']});
  try{
    const db=await mf.getD1Database('DB');
    await db.prepare('CREATE TABLE research_track_papers(id TEXT PRIMARY KEY,space_id TEXT,track_id TEXT,canonical_id TEXT UNIQUE)').run();
    await db.prepare(`CREATE TABLE research_track_paper_precision_audits(
      id TEXT PRIMARY KEY,space_id TEXT,track_id TEXT,track_paper_id TEXT,gate_version TEXT,verdict TEXT,
      confidence INTEGER,reason_zh TEXT,reason_en TEXT,evidence_json TEXT,model TEXT CHECK (model <> 'fault'),status TEXT)`).run();
    const judgment=(await select()).precisionJudgments[0];
    const insert=(id,model)=>db.batch([
      db.prepare('INSERT OR IGNORE INTO research_track_papers VALUES(?,?,?,?)').bind(id,'s','r',identity.canonicalId),
      precision.routePrecisionAuditStatement(db,'s','r',id,judgment,model),
    ]);
    await assert.rejects(insert('p1','fault'),/CHECK/i);
    assert.equal(await db.prepare('SELECT count(*) AS n FROM research_track_papers').first('n'),0);
    await insert('p2','test');
    await insert('p3','test');
    const {results}=await db.prepare('SELECT * FROM research_track_paper_precision_audits').all();
    assert.equal(results.length,1);
    assert.equal(results[0].verdict,'borderline');
    assert.equal(results[0].track_paper_id,'p2');
    assert.equal(JSON.parse(results[0].evidence_json).roleEvidence.quote,ending);
    assert.equal(JSON.parse(results[0].evidence_json).roleEvidence.role,'background');
  }finally{await mf.dispose();}
});

test('one positive withdrawal signal vetoes the same DOI from a healthy source, without blocking corrections',async()=>{
  const cr={DOI:doi,title:[title],type:'journal-article',abstract:full};
  const oa={doi:'https://doi.org/'+doi.toUpperCase(),title,abstract_inverted_index:index(full)};
  const {discoverCandidates}=await extract(mapPath,['cleanText','normalizeItem','normalizeOpenAlexItem','discoverCandidates'],{
    researchTrackSourcePlan:()=>[{provider:'openalex',role:'foundation'},{provider:'crossref',role:'milestone'}],
    researchTrackTopicalFit:()=>({accepted:true}),mergeResearchTrackSourceBatches,preferredResearchClassicCandidate,
    publicationDate:()=>null,fetchCrossref:async()=>[cr],fetchOpenAlex:async()=>[oa],
  });
  const run=()=>discoverCandidates({},[{key:'r',searchQueries:['sensors']}],0,1,1);
  assert.equal((await run()).candidates.length,1);
  oa.is_retracted=true;
  const withdrawn=await run();
  assert.deepEqual(withdrawn.candidates,[]);
  assert.equal(withdrawn.held.has(identity.canonicalId),true);
  oa.is_retracted=false;
  cr['updated-by']=[{type:'retraction',updated:{timestamp:1000}}];
  assert.equal((await run()).candidates.length,0);
  cr['updated-by'].push({type:'reinstatement',updated:{timestamp:2000}});
  assert.equal((await run()).candidates.length,1);
  cr['updated-by']=[{type:'correction'}];
  assert.equal((await run()).candidates.length,1);
  cr.abstract='This article has been withdrawn by the authors.';
  assert.equal((await run()).candidates.length,0);
});
