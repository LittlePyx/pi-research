import test from 'node:test';
import assert from 'node:assert/strict';
import {libraryReference} from '../lib/library-reference.ts';
import {crossrefRecord} from '../lib/library-record.ts';
import {lookupRecord} from '../lib/library-lookup.ts';
import {crossrefEditionPeer} from '../lib/discovery/registered-editions.ts';
import {exportCitation} from '../lib/citation-export.ts';
import {coalesceDiscoveredPublications} from '../lib/monitor-candidate-queue.ts';

const p='10.5555/preprint.2025.02', j='10.5555/journal.2026.02';
const link=id=>({'id-type':'doi',id});
const journal={DOI:j,type:'journal-article',title:['Continuous satellite measurements and the uncertainty of seasonal height changes'],
 author:[{given:'C.',family:'Jones'}],published:{'date-parts':[[2026,2,14]]},'container-title':['Example Journal'],
 relation:{'has-preprint':[link(p)]},abstract:'The journal reports revised results.'};
const draft={DOI:p,type:'posted-content',subtype:'preprint',title:['Continuous satellite measurements and the measurement uncertainty of seasonal height changes'],
 author:[{given:'Carmen',family:'Jones'}],published:{'date-parts':[[2025,1]]},
 relation:{'has-review':[link(j+'.review')],'is-preprint-of':[link(j),link(j.toUpperCase())]},abstract:'Results from an earlier draft. '.repeat(30)};
const paper=msg=>({...crossrefRecord(libraryReference(msg.DOI),{message:msg}),provenance:[{sourceKey:'registry',queryKey:msg.DOI}]});
function read(...records){
 const known=new Map(records.map(r=>[r.DOI,r]));
 return async (provider,url)=>{
   assert.equal(provider,'Crossref');
   assert.match(url,/^https:\/\/api\.crossref\.org\/works\/10\./);
   const message=known.get(decodeURIComponent(url.split('/').at(-1)));
   return message?{message}:null;
 };
}
test('reciprocal registry links survive title edits but keep the journal citation and abstract in both orders',async()=>{
 for(const [first,second] of [[journal,draft],[draft,journal]]){
   const record=await lookupRecord(libraryReference(first.DOI),read(first,second));
   const resolved=await coalesceDiscoveredPublications([paper(first),paper(second)]);
   assert.equal(resolved.length,1);
   assert.equal(resolved[0].provenance.length,2);
   for(const found of [record,resolved[0]]){
     assert.equal(found.version.preprintUrl,'https://doi.org/'+p);
     assert.equal(found.version.preprintPublishedAt,'2025-01');
     assert.equal(found.title,journal.title[0]);
     assert.equal(found.doi,j);
     assert.equal(found.publishedAt,'2026-02-14');
     assert.equal(found.abstractText,journal.abstract);
     const ris=exportCitation({...found,...found.version,id:'a'},'ris');
     assert.ok(ris.includes('DO  - '+j));
     assert.ok(ris.includes('N1  - Preprint https://doi.org/'+p));
   }
 }
 const noText={...journal,abstract:undefined};
 const [record]=await coalesceDiscoveredPublications([paper(draft),paper(noText)]);
 assert.equal(record.abstractText,'');
});
test('ambiguous, unrelated or conflicting deposits cannot redirect a lookup',async()=>{
 for(const relation of [
   {'is-version-of':[link(j)]},{'has-review':[link(j)]},{'is-preprint-of':[link(j),link(p+'.b')]},
   {'is-preprint-of':[link(p)]},{'is-preprint-of':[{id:j,'id-type':'uri'}]},
   {'is-preprint-of':[link(j),null]},{'is-preprint-of':[link(42)]}
 ])assert.equal(crossrefEditionPeer({...draft,relation}),undefined);
 for(const change of [{relation:{}},{author:[{family:'Brown'}]}, {author:[]},{title:['On a quite different problem']},
    {title:[journal.title[0]+' 2026']},{relation:{'has-preprint':[link(p+'.alt')]}}]){
   const other={...journal,...change};
   const result=await lookupRecord(libraryReference(p),read(draft,other));
   assert.equal(result.doi,p);
   assert.equal(result.version.journalDoi,undefined);
   assert.equal((await coalesceDiscoveredPublications([paper(draft),paper(other)])).length,2);
 }
});
test('an unavailable companion preserves the submitted manuscript DOI and partial date',async()=>{
 const record=await lookupRecord(libraryReference(p),read(draft));
 const ris=exportCitation({...record,...record.version,id:'a'},'ris');
 assert.ok(ris.includes('TY  - MANSCPT'));assert.ok(ris.includes('DO  - '+p));
 assert.ok(ris.includes('PY  - 2025'));assert.ok(!ris.includes('Related publication DOI'));
 assert.throws(()=>paper({...draft,subtype:'other'}),/unsupported/);
 const rejected={...journal,title:['Retraction: '+journal.title[0]]};
 await assert.rejects(lookupRecord(libraryReference(p),read(draft,rejected)),/notice/);
});
