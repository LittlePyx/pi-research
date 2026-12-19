import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportCitation} from '../lib/citation-export.ts';
import {exampleCitations} from '../lib/example-citations.ts';
import {DEMO_PAPERS} from '../lib/demo-research.ts';
import {demoPublication} from '../lib/demo-publications.ts';
import {quantumPapers,quantumNetworkPapers} from '../lib/quantum-experiment-preview.mjs';
import {quantumCommunicationPapers,quantumMemoryPapers,quantumTimingPapers} from '../lib/quantum-experiment-additions.mjs';
import {librarySearchText} from '../lib/library-search-text.ts';

const paper = {
  id:'a',title:'Light & loss at 50%: {A_B} and C#',authors:'Ana Silva, Wei Wu',
  venue:'Journal of Examples',url:'https://example.test/one_a',doi:'10.1234/paper_a',
  publishedAt:'2022-04-06',readingNote:'my private memory',feedbackNote:'my private feedback',
};
const bib = p=>exportCitation(p,'bibtex');
const ris = p=>exportCitation(p,'ris');
const key = p=>bib(p).match(/^@\w+\{([^,]+),/)[1];

test('citation fields are single records, protect capitalization and preserve TeX punctuation and multiple bylines',()=>{
  const b=bib(paper);
  assert.ok(b.includes('title = {{Light \\& loss at 50\\%: \\{A\\_B\\} and C\\#}}'));
  assert.ok(b.includes('author = {Ana Silva and Wei Wu}'));
  assert.ok(b.includes('doi = {10.1234/paper_a}'));
  const multiline={...paper,title:'Evidence\nER  -\nTY  - JOUR\nTI  - Still one title',authors:'Ana Silva · Wei Wu'};
  const r=ris(multiline);
  assert.equal(r.match(/^TY {2}-/gm).length,1);
  assert.equal(r.match(/^ER {2}-/gm).length,1);
  assert.equal(r.match(/^AU {2}-/gm).length,2);
  assert.ok(r.includes('TI  - Evidence ER - TY - JOUR TI - Still one title'));
  assert.ok(!/private/.test(b+r));
  assert.ok(bib({...paper,authors:'de la Cruz, Zoë; Chen, Ping'}).includes('de la Cruz, Zoë and Chen, Ping'));
  assert.ok(!ris({...paper,authors:'Ana Silva et al.'}).includes('et al.'));
  assert.equal(key(paper),key({...paper,saved:true,readingStatus:'reading',readingNote:'another note'}));
  assert.notEqual(key(paper),key({...paper,id:'b'}));
});

test('a related DOI is not a journal publication, and a confirmed online date wins when available',()=>{
  const preprint={...paper,venue:'arXiv · math.PR',journalDoi:paper.doi,
    preprintPublishedAt:paper.publishedAt,preprintUrl:'https://arxiv.org/abs/2204.00001'};
  for(const text of [bib(preprint),ris(preprint)]){
    assert.match(text,/2204\.00001/);
    assert.match(text,/2022/);
    assert.match(text,/Related publication DOI/);
    assert.doesNotMatch(text,/@article|TY {2}- JOUR|DO {2}- | doi = | journal = /);
  }
  const journal={...preprint,venue:paper.venue,journalPublishedOnline:'2023-05-02'};
  assert.match(bib(journal),/^@article/);
  assert.match(bib(journal),/year = \{2023\}/);
  assert.match(ris(journal),/^PY {2}- 2023/m);
  assert.match(ris(journal),/^UR {2}- https:\/\/doi.org\/10\.1234\/paper_a/m);
  assert.match(ris(journal),/^N1 {2}- Preprint https:\/\/arxiv.org\/abs\/2204.00001/m);
  assert.match(bib({...paper,venue:'Proceedings of the National Academy of Sciences'}),/^@article/);
  assert.match(bib({...paper,venue:'International Conference on Learning Representations'}),/^@inproceedings/);
});

test('public examples retain recorded dates, publication types and complete credited authors when the edition matches',()=>{
  const demo=DEMO_PAPERS.map(item=>({...item,...demoPublication(item)}));
  const quantum=[...quantumPapers,...quantumNetworkPapers,...quantumCommunicationPapers,...quantumMemoryPapers,...quantumTimingPapers]
    .map(p=>({...p,id:p.key,url:'https://doi.org/'+p.doi,publishedAt:p.date}));
  const kinds={};
  let matched=0,authors=0;
  for(const p of [...demo,...quantum]){
    const b=bib(p),r=ris(p);
    assert.ok(b.includes('year = {'+p.publishedAt.slice(0,4)+'}'),p.id);
    assert.ok(r.includes('UR  - '+p.url),p.id);
    if(p.doi){
      const index=exampleCitations[p.doi];
      assert.equal(index.title,p.title);
      assert.ok(r.includes('DO  - '+p.doi));
      assert.equal(r.match(/^AU {2}- /gm).length,index.authors.length,p.id);
      assert.ok(index.authors.every(author=>r.includes('AU  - '+author+'\r\n')));
      matched++;authors+=index.authors.length;
    }
    const kind=r.match(/^TY {2}- (\w+)/)[1];
    kinds[kind]=(kinds[kind]||0)+1;
  }
  assert.equal(matched,39);
  assert.equal(authors,267);
  assert.deepEqual(kinds,{JOUR:37,MANSCPT:4,CHAP:2,CONF:4});
  const sample=quantum.find(p=>p.doi==='10.1038/s41567-024-02479-z');
  assert.equal(ris(sample).match(/^AU {2}- /gm).length,10);
  for (const altered of [{title:'Another work'},{authors:'Other Author'},{doi:'10.1234/elsewhere'}]) {
    const text=ris({...sample,...altered});
    assert.equal(text.match(/^AU {2}- /gm).length,1);
    assert.ok(!text.includes('VL  - '));
  }
});

test('library search accepts DOI, preprint links and versioned PDFs without changing literal notes',()=>{
  for(const q of ['DOI: 10.1234/AbC','https://doi.org/10.1234%2FAbC?view=html','10.1234/ABC']){
    assert.equal(librarySearchText(q),'10.1234/abc');
  }
  for(const q of ['https://arxiv.org/pdf/2201.11110v3.pdf','arXiv:2201.11110v2','10.48550/arXiv.2201.11110']){
    assert.equal(librarySearchText(q),'2201.11110');
  }
  assert.equal(librarySearchText('https://arxiv.org/abs/quant-ph/0001001v3'),'quant-ph/0001001');
  assert.equal(librarySearchText("100%_Control"),"100%_control");
  assert.equal(librarySearchText('Title with DOI: 10.1234/abc'),'title with doi: 10.1234/abc');
});
