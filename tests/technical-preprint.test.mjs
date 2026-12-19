import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateVersion,preprintDoi} from '../lib/publication-versions.ts';
import {dateDescribesPreprint} from '../lib/workspace-time.ts';
import {exportCitation} from '../lib/citation-export.ts';
import {publicationText} from '../lib/publication-text.ts';
import {coalesceDiscoveredPublications} from '../lib/monitor-candidate-queue.ts';
import {crossrefRecord} from '../lib/library-record.ts';

const root='10.36227/techrxiv.21090100';
const record=(doi)=>({id:doi,canonicalId:'doi:'+doi,doi,url:'https://doi.org/'+doi,title:'An example of an early research report',
  venue:'TechRxiv',authors:'Alex Author, Rui Lee',publishedAt:'2022-09-15',source:'openalex',
  qualityScore:1,relevanceScore:1,citationCount:0,horizon:'years',priorityVenue:false,provenance:[],abstractText:'The same text.'});

test('a numeric TechRxiv DOI identifies a preprint even without provider edition fields',async()=>{
  for(const doi of [root,root+'.v1',root.toUpperCase()+'.V12']){
    const p=record(doi);
    const v=candidateVersion(p);
    assert.equal(preprintDoi(doi),true);
    assert.equal(v.journalDoi,null);
    assert.equal(v.preprintUrl,p.url);
    assert.equal(v.preprintPublishedAt,p.publishedAt);
    assert.equal(dateDescribesPreprint(p),true);
    for(const rec of [p,{...p,...v},{...p,journalDoi:doi,journalPublishedAt:p.publishedAt}]){
      const bib=exportCitation(rec,'bibtex'),ris=exportCitation(rec,'ris');
      assert.match(bib,/^@unpublished/);
      assert.match(ris,/^TY {2}- MANSCPT/);
      for(const s of [bib,ris]){
        assert.match(s,/Preprint/i);
        assert.doesNotMatch(s,/Related publication DOI| journal = |^JO {2}- /m);
        assert.ok(s.toLowerCase().includes(doi.toLowerCase()));
      }
    }
  }
  for(const doi of [root+'.v0',root+'.supplement',root+'.v1.extra','10.36227/other.21090100','10.1234/techrxiv.21090100']){
    assert.equal(preprintDoi(doi),false,doi);
    assert.equal(candidateVersion({...record(doi),venue:'A Journal'}).journalDoi,doi);
  }
  const a=record(root),b=record(root+'.v1');
  const batch=await coalesceDiscoveredPublications([a,b]);
  assert.deepEqual(new Set(batch.map(x=>x.canonicalId)),new Set([a.canonicalId,b.canonicalId]));
  const published={...a,venue:'A Journal',journalDoi:'10.1234/formal',journalPublishedOnline:'2025-02-19',preprintUrl:a.url};
  assert.equal(dateDescribesPreprint(published),false);
  const bib=exportCitation(published,'bibtex');
  assert.match(bib,/^@article/);
  assert.match(bib,/doi = \{10\.1234\/formal\}/);
  assert.match(bib,/year = \{2025\}/);
});

test('a repository DOI cannot turn missing type information into permission to import',()=>{
  const ref={kind:'doi',id:root,url:'https://doi.org/'+root};
  const message={DOI:root,type:'posted-content',title:['A repository preprint without a journal'],author:[{given:'Alex',family:'Author'}]};
  for(const subtype of [undefined,'other','review'])assert.throws(()=>crossrefRecord(ref,{message:{...message,subtype}}),/unsupported/);
  const r=crossrefRecord(ref,{message:{...message,subtype:'preprint'}});
  assert.equal(r.version.preprintUrl,ref.url);
  assert.equal(r.version.journalDoi,undefined);
});

test('a complete escaped paragraph in deposited JATS should expose the exact text',()=>{
  const block=s=>'<jats:p>'+s+'</jats:p>';
  const sample=block('&lt;div&gt;The region&amp;nbsp;&lt;span&gt;was rare&amp;nbsp;&lt;/span&gt;&lt;span&gt;under $n&lt;k$ and $r&gt;k$.&lt;/span&gt;&lt;/div&gt;');
  assert.equal(publicationText(sample),'The region was rare under $n<k$ and $r>k$.');
  assert.equal(publicationText(block('&lt;p&gt;No signal at 5 σ.&nbsp;&lt;/p&gt;')),'No signal at 5 σ.');
  assert.equal(publicationText('Region:&amp;nbsp;Accuracy'),'Region: Accuracy');
  assert.equal(publicationText(block('&lt;p&gt;non&lt;span&gt;linear&lt;/span&gt; data&lt;/p&gt;')),'nonlinear data');
  assert.equal(publicationText(block('We compare &lt;p&gt; and &lt;span&gt; in markup.')),'We compare <p> and <span> in markup.');
  assert.equal(publicationText('&lt;p&gt;literal&lt;/p&gt;'),'<p>literal</p>');
  assert.equal(publicationText(block('&lt;div&gt;A &lt;span&gt;B&lt;/div&gt;')),'<div>A <span>B</div>');
  assert.equal(publicationText(block('&lt;p&gt;A &lt;script&gt;B&lt;/script&gt;&lt;/p&gt;')),'<p>A <script>B</script></p>');
  assert.equal(publicationText(block('&lt;p&gt;For p &lt; 0.01 and q &gt; 0.04.&lt;/p&gt;')),'For p < 0.01 and q > 0.04.');
});
