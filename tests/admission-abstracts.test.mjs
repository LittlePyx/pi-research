import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { parseReceipts,discoveryReceipts } from '../lib/discovery/receipts.ts';
import { discoveryAdmission } from '../lib/discovery/admission.ts';
const bundle=await build({entryPoints:['lib/discovery/admission-abstracts.ts'],write:false,bundle:true,platform:'node',format:'esm'});
const {completeAdmissionAbstracts}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const candidate=i=>({title:'Tree ring study number '+i,doi:'10.1234/test'+i,canonicalId:'doi:10.1234/test'+i,
  authors:'Example Author',source:'crossref',abstractText:'',venue:'Example journal',publishedAt:'2026-11-01',
  url:'https://doi.org/10.1234/test'+i,provenance:[{sourceKey:'crossref:topic'}]});
const text='We use these tree ring observations to reconstruct summer temperature across many years. '.repeat(6).trim();
const article=(item,n,name='Author, Example')=>({id:'10.48550/arxiv.2508.0000'+n,attributes:{
  titles:[{title:item.title}],creators:[{name}],descriptions:[{descriptionType:"Abstract",description:text}]
}});
const empty=async()=>new Map();
test('the public-title fallback is bounded, requires unique authority and leaves admission to the same scope rule',async()=>{
  const items=[1,2,3,4,5].map(candidate);
  items[3].version={preprintUrl:'https://arxiv.org/abs/2509.10010'};
  let calls=0;
  const admitted=discoveryAdmission('','',[],[{subject:['tree ring'],focus:['summer temperature']}]);
  assert.ok(items.every(item=>!admitted(item)));
  const results=await completeAdmissionAbstracts({},items,empty,()=>assert.fail('redundant Crossref calls'),async(_,url,timeout)=>{
    calls++;
    assert.equal(url.host,'api.datacite.org');
    assert.ok(timeout<=2500);
    assert.doesNotMatch(url.searchParams.get('query'),/number 5|summer|doi:|Example Author/);
    return Response.json({data:[article(items[0],1),article(items[1],2,'Wrong Author'),
      article(items[2],3),article(items[2],4),article(items[3],5)]});
  });
  assert.equal(calls,1);
  assert.equal(results.length,4);
  assert.equal(items[0].version.journalDoi,items[0].doi);
  assert.equal(items[0].version.preprintUrl,'https://arxiv.org/abs/2508.00001');
  assert.deepEqual(items.filter(admitted),[items[0]]);
  assert.ok(items.slice(1).every(item=>!item.abstractText));
  assert.deepEqual(results.map(entry=>entry.attempts[0].outcome),['found','identity_mismatch','ambiguous','identity_mismatch']);
  const receipt=discoveryReceipts(items,[items[0]],[items[0]],results);
  assert.deepEqual(parseReceipts({days:receipt}).days.admissionLookups,results);
  assert.doesNotMatch(JSON.stringify(receipt),/Example Author|temperature|study number/);
});
test('a partial title list, an unrelated study, a placeholder and a provider timeout cannot manufacture evidence',async()=>{
  const item=candidate(1);
  const result=await completeAdmissionAbstracts({},[item],async()=>{throw new DOMException('timeout','TimeoutError')},empty,
    async()=>Response.json({meta:{total:99},data:[article(item,1)]}));
  assert.deepEqual(result[0].attempts.map(x=>x.outcome).sort(),['ambiguous','timeout']);
  assert.equal(item.abstractText,'');
  item.source='openalex';
  await completeAdmissionAbstracts({},[item],async()=>new Map([[item.canonicalId,'The abstract is missing. '.repeat(10)]]),empty,
    async()=>Response.json({data:[article(candidate(3),4)]}));
  assert.equal(item.abstractText,'');
  const original='Publisher text. '.repeat(22);
  await completeAdmissionAbstracts({},[item],empty,async()=>new Map([[item.canonicalId,original]]),async()=>Response.json({data:[article(item,1)]}));
  assert.equal(item.abstractText,original);
  assert.equal(item.version,undefined);
});
