import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCitationSimilarity, similarityGroups } from '../lib/library-similarity.ts';

const links=(ids,kind='reference')=>ids.map(canonicalId=>({canonicalId,title:canonicalId,kind}));
const paper=(id,links)=>({id,canonicalId:id,title:id,authors:'',year:'',url:'',links});

test('only shared literature yields a similarity edge and repeated records count once',()=>{
  const origin=paper('origin',links(['other','known-1','Known-1','known-2']));
  const direct=paper('other',links(['origin','known-1'],'citation'));
  const shared=paper('shared',links(['KNOWN-1','known-2']));
  const map=buildCitationSimilarity(origin,[direct,shared]);
  assert.deepEqual(map.papers.map(p=>p.id),['shared']);
  assert.equal(map.edges[0].references,2);
  assert.equal(map.edges[0].citing,0);
  assert.equal(map.edges[0].weight,2/Math.sqrt(6));
});

test('groups are linked through shared references or common citing papers between neighbors',()=>{
  const origin=paper('origin',[...links(['x','y']),...links(['m','n'],'citation')]);
  const a=paper('a',links(['x','y']));
  const b=paper('b',links(['x','y','z']));
  const c=paper('c',links(['m','n'],'citation'));
  const map=buildCitationSimilarity(origin,[a,b,c]);
  assert.deepEqual(similarityGroups(map).map(group=>group.map(p=>p.id)).sort(),[['a','b'],['c']]);
  assert.equal(map.papers[0].id,'c','rare shared citing papers distinguish a pair better than widespread references');
  assert.equal(map.edges.find(edge=>edge.to==='c').citing,2);
});

test('inspectable sources and group reading count distinct visible profiles and keep direction',()=>{
  const first={canonicalId:'doi:10.1234/base',title:'Prior work',provider:'OpenAlex',kind:'reference'};
  const later={canonicalId:'doi:10.1234/followup',title:'Follow-up',provider:'OpenAlex',kind:'citation',url:'https://example.org/article'};
  const papers=['a','b','c'].map(id=>paper(id,[first,{...first,canonicalId:first.canonicalId.toUpperCase()},later]));
  const unseen=paper('unseen',[first]);
  const map=buildCitationSimilarity(papers[0],[...papers.slice(1),unseen]);
  assert.deepEqual(map.edges[0].evidence.map(({kind,url})=>[kind,url]),[['reference','https://doi.org/10.1234/base'],['citation',later.url]]);
  assert.equal(map.edges[0].source,'OpenAlex');
  assert.equal(map.reading.profileCount,3);
  assert.deepEqual(map.reading.prior.map(work=>[work.title,work.paperIds]),[['Prior work',['a','b','c']]]);
  assert.deepEqual(map.reading.derivative.map(work=>work.title),['Follow-up']);
});

test('a DOI shared in opposite directions cannot supply similarity evidence or a reading group',()=>{
  const seed=paper('seed',links(['r','s']));
  const map=buildCitationSimilarity(seed,[paper('candidate',links(['r','s'],'citation'))]);
  assert.equal(map.edges.length,0);
  assert.equal(map.reading.prior.length,0);
  assert.equal(map.reading.derivative.length,0);
});
