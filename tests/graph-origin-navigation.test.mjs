import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeOriginQuery,partitionOriginNeighbors} from '../lib/graph-origin-search.ts';
import {workspaceHash,readWorkspaceLocation} from '../lib/workspace-navigation.ts';

test('origin search accepts links, versioned arXiv identifiers, DOI prefixes and ordinary titles',()=>{
  for(const query of ['https://arxiv.org/html/2610.01941v1','arXiv:2610.01941v2','https://arxiv.org/pdf/2610.01941v1.pdf','10.48550/arXiv.2610.01941']){
    assert.equal(normalizeOriginQuery(query),'2610.01941');
  }
  assert.equal(normalizeOriginQuery('https://doi.org/10.1000/EXAMPLE'),'10.1000/example');
  assert.equal(normalizeOriginQuery('arXiv:quant-ph/0301001v2'),'quant-ph/0301001');
  assert.equal(normalizeOriginQuery('Longer Paper Title'),'longer paper title');
});

test('dual-origin exploration deduplicates identities, excludes both roots and preserves result ordering',()=>{
  const p=(id,canonicalId=id)=>({id,canonicalId,title:id});
  const a=p('a'),b=p('b'),common=p('l1','doi:10.1/work'),left=p('l2'),right=p('r2');
  const first={origin:a,papers:[b,common,left]},second={origin:b,papers:[right,p('r1','DOI:10.1/WORK'),a]};
  assert.deepEqual(partitionOriginNeighbors(first,second),{shared:[common],firstOnly:[left],secondOnly:[right]});
});

test('library graph restores the second origin across refresh and a paper return',()=>{
  const hash=workspaceHash({view:'threads',graph:'p',graphMode:'similarity',graphSecond:'q',space:'s',libraryFocus:'p'});
  const reading=workspaceHash({view:'paper-detail',id:'q',space:'s',from:'threads',returnTo:hash});
  assert.equal(readWorkspaceLocation(readWorkspaceLocation(reading).returnTo).graphSecond,'q');
  assert.equal(readWorkspaceLocation(hash+'&graphSurface=routes').graphSecond,undefined);
  assert.equal(readWorkspaceLocation('#library?space=s&graphSecond=q').graphSecond,undefined);
});
