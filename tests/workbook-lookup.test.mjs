import test from 'node:test';
import assert from 'node:assert/strict';
import {workbookLookup} from '../lib/workbook-lookup.ts';
import {demoResponse} from '../lib/demo-workspace.mjs';

test('a comparison lookup keeps each paper ID intact and the question out of the URL',()=>{
  const signal=new AbortController().signal;
  for(const mode of ['intent','selection','eligibility']){
    const input={spaceId:'my-space',trackId:'my-track',canonicalIds:['doi:10.1000/x,2?abc','arxiv:0000.00000'],
      focus:'Question A & B? 结论适用于哪些条件？',mode};
    const [path,request]=workbookLookup(input,signal);
    assert.equal(path,'/api/research-workbook?lookup=1');
    assert.equal(request.method,'POST');
    assert.equal(request.signal,signal);
    assert.equal(request.cache,'no-store');
    assert.deepEqual(JSON.parse(request.body),{...input,action:'lookup'});
  }
});

test('a demo lookup only restores the sample question and exact source pair',async()=>{
  const spaceId='demo-mathematics';
  const {workbook}=await (await demoResponse('/api/research-workbook?spaceId='+spaceId)).json();
  const canonicalIds=workbook.sources.map(p=>p.canonicalId).reverse();
  const lookup=(mode,values={})=>demoResponse(...workbookLookup({mode,spaceId,trackId:'route',canonicalIds,
    focus:workbook.content.questionZh,...values},AbortSignal.timeout(5000)));
  assert.equal((await (await lookup('intent')).json()).matching.id,workbook.id);
  assert.equal((await (await lookup('selection')).json()).workbook.id,workbook.id);
  assert.equal((await (await lookup('eligibility')).json()).materials.length,2);
  for (const values of [{focus:'A new question'}, {canonicalIds:[]}, {canonicalIds:[canonicalIds.join(',')]},
    {canonicalIds:[canonicalIds[1],'unlisted']}]) {
    assert.equal((await (await lookup('intent',values)).json()).matching,null);
    assert.equal((await lookup('selection',values)).status,403);
  }
  assert.equal((await lookup('selection',{workbookId:'not-the-demo'})).status,403);
});
