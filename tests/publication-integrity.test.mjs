import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {publicationAlerts,publicationNotice} from '../lib/discovery/publication-integrity.ts';
import {emptyReviewSummary} from '../lib/discovery/review-summary.ts';
const bundle=await build({entryPoints:['lib/monitor-publication-integrity.ts'],bundle:true,format:'esm',platform:'node',write:false});
const {publicationHolds}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const doi='10.9999/article',notice='10.9999/note',ordinary='10.9999/valid';
const entry=(d)=>({canonicalId:'record-'+d,doi:d,title:'Private title',abstractText:'A mathematical result'});
const rows=[
 {DOI:doi,'updated-by':[{type:'retraction',DOI:notice,updated:{timestamp:10}}]},
 {DOI:notice,'update-to':[{type:'retraction',DOI:doi}]},
 {DOI:ordinary,'updated-by':[{type:'correction',DOI:'10.9999/correction'}]},
];
test('a retraction, its notice and a correction have distinct dispositions',()=>{
 const result=publicationAlerts(rows,[doi,notice,ordinary],'crossref');
 assert.equal(result.get(doi).reason,'retraction');
 assert.equal(result.get(notice).reason,'notice');
 assert.equal(result.has(ordinary),false);
 assert.equal(publicationAlerts(rows,[ordinary],'crossref').size,0);
 const restored=at=>publicationAlerts([{...rows[0],'updated-by':[...rows[0]['updated-by'],{type:'reinstatement',updated:{timestamp:at}}]}],[doi],'crossref');
 assert.equal(restored(20).size,0);
 assert.equal(restored(5).size,1);
 const oa=publicationAlerts([{doi:'https://doi.org/'+doi.toUpperCase(),is_retracted:true},{doi:ordinary,is_retracted:'true'}],[doi,ordinary],'openalex');
 assert.equal(oa.get(doi).reason,'retraction');
 assert.equal(oa.has(ordinary),false);
});
test('a study of withdrawals or a manuscript discussing an earlier paper is not itself withdrawn',()=>{
 for (const title of ['Withdrawal of support after a shock','Retraction of smooth manifolds','Studying retracted articles','The withdrawal problem'])
   assert.equal(publicationNotice(title,'We withdraw the previous claim and test a new model.'),undefined);
 assert.equal(publicationNotice('Retraction Note: A mathematical result'),'notice');
 assert.equal(publicationNotice('RETRACTED ARTICLE: A mathematical result'),'retraction');
 assert.equal(publicationNotice('An ordinary title','This article has been withdrawn by the authors.'),'withdrawal');
 assert.equal(publicationNotice('An ordinary title','The authors retract this manuscript due to errors.'),'retraction');
 assert.equal(publicationNotice('An ordinary title','Our previous paper was withdrawn.'),undefined);
});
test('the check sends only public DOIs with a shared timeout and does not treat unavailable sources as evidence',async()=>{
 const calls=[],signals=new Set();
 const papers=[entry(doi),entry(ordinary),entry('10.48550/arxiv.1234.1111'),{...entry(null),title:'撤稿声明：已撤回'}];
 const request=async(db,url,source,signal)=>{
  calls.push(url);signals.add(signal);if(source==='openalex')throw Error('timeout');
  return Response.json({message:{items:rows}});
 };
 const holds=await publicationHolds({},papers,request);
 assert.equal(holds.size,2);assert.equal(holds.get('record-'+doi).source,'crossref');
 assert.equal(holds.get('record-null').reason,'notice');
 assert.equal(calls.length,2);assert.equal(signals.size,1);
 assert.doesNotMatch(calls.join(' '),/Private|mathematical|arxiv|record-|撤稿/);
 assert.equal((await publicationHolds({},papers.slice(0,2),async()=>new Response(null,{status:503}))).size,0);
 const flag=await publicationHolds({},[{...entry(doi),archiveRetracted:true}],request);
 assert.equal(flag.get('record-'+doi).source,'pmc');
 assert.equal(calls.length,2);
 const result=emptyReviewSummary({verificationFailed:1,publicationHeld:1},'zh');
 assert.match(result.detail,/撤稿/);
});

test('TechRxiv deposits keep their exact DOI in both publication status lookups',async()=>{
 const id='10.36227/techrxiv.21090100.v1',other='10.36227/techrxiv.21090100';
 for(const flagged of ['crossref','openalex']){
  const providers=[];
  const mock=async(_db,url,provider)=>{
   const filter=new URL(url).searchParams.get('filter');
   providers.push(provider);
   assert.ok(filter.includes(id));
   return Response.json(provider==='openalex'
     ? {results:flagged===provider?[{doi:'https://doi.org/'+id,is_retracted:true}]:[]}
     : {message:{items:flagged===provider?[{DOI:id,title:['RETRACTED ARTICLE: Example test entry']}]:[]}});
  };
  const held=await publicationHolds({},[entry(id),entry(other)],mock);
  assert.deepEqual(providers.sort(),['crossref','openalex']);
  assert.equal(held.get('record-'+id)?.source,flagged);
  assert.equal(held.has('record-'+other),false);
 }
});
