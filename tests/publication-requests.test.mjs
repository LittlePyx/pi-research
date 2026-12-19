import test from 'node:test';
import assert from 'node:assert/strict';
import {publicationRequests,publicationRequestIds} from '../lib/publication-requests.ts';

const result=paperId=>({paperId,status:'repaired',journalDoi:'10.1234/'+paperId,venue:'Journal',
  journalPublishedOnline:'2026-05-22',publishedAt:'2026-05-22',url:'https://doi.org/10.1234/'+paperId});

function fixture() {
  const calls=[],updates=[];
  const queue=publicationRequests((ids,signal)=>new Promise(resolve=>calls.push({ids,signal,resolve})),
    values=>updates.push([...values.keys()]));
  return {queue,calls,updates};
}

test('the open paper takes priority while version reads remain bounded and deduplicated',async()=>{
  const candidates=[...'abcdefaghijkz'].map(id=>({id,venue:'arXiv',doi:'10.1234/'+id}));
  const ids=publicationRequestIds(candidates,'z');
  assert.equal(ids[0],'z');
  assert.equal(ids.length,12);
  const {queue,calls,updates}=fixture();
  const first=queue.select(ids)();
  assert.deepEqual(calls[0].ids,['z','a','b','c','d','e']);
  const second=queue.select(['z','f'])();
  assert.deepEqual(calls[1].ids,['f']);
  calls[1].resolve([result('f')]);
  calls[0].resolve([result('a'),result('z'),result('f')]);
  await Promise.all([first,second]);
  assert.deepEqual(updates,[['f'],['z']]);
  assert.equal(calls.length,2);
  queue.close();
});

test('an overlapping refresh keeps relevant journal results and ignores removed or unrequested papers',async()=>{
  for(const [initial,next,expected] of [
    [['a'],['a','b'],[['a']]], [['a','b'],['b'],[['b']]], [['a'],['b'],[]], [['a'],[],[]]
  ]){
    const {queue,calls,updates}=fixture();
    const before=queue.select(initial)();
    const after=queue.select(next)();
    for(const call of calls)call.resolve(call===calls[0]?[result('a'),result('b')]:[]);
    await Promise.all([before,after]);
    assert.deepEqual(updates,expected);
    assert.equal(new Set(calls.flatMap(c=>c.ids)).size,calls.flatMap(c=>c.ids).length);
    queue.close();
  }
});

test('returning to a removed paper can read its previously discarded version and never applies a partial date',async()=>{
  const {queue,calls,updates}=fixture();
  const pending=queue.select(['a'])();
  await queue.select([])();
  calls[0].resolve([result('a')]);
  await pending;
  assert.deepEqual(updates,[]);
  const reopened=queue.select(['a','b','c'])();
  assert.deepEqual(calls[1].ids,['a','b','c']);
  calls[1].resolve([result('a'),null,{...result('b'),publishedAt:'2025-10-22'},{...result('c'),venue:[]}]);
  await reopened;
  assert.deepEqual(updates,[['a']]);
  queue.close();
});

test('a changed workspace or a disabled request blocks late metadata even for the same paper ID',async()=>{
  const old=fixture(),current=fixture();
  const pending=old.queue.select(['a'])();
  old.queue.close();
  assert.equal(old.calls[0].signal.aborted,true);
  const load=current.queue.select(['a'])();
  old.calls[0].resolve([result('a')]);
  current.calls[0].resolve([result('a')]);
  await Promise.all([pending,load]);
  assert.deepEqual(old.updates,[]);
  assert.deepEqual(current.updates,[['a']]);
  current.queue.close();
});
