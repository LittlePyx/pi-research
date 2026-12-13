import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceLookup,lookupParameters} from '../lib/workspace-lookup.ts';
import {workspaceFetch} from '../lib/workspace-request.ts';

const question='私人问题 + 10% & q=2 ? # β';
const sites=[
 ['/api/library/search',{q:question,filter:'accepted',sort:'priority',tag:'notes',offset:'60'}],
 ['/api/library/search',{q:question,purpose:'graph-origin'}],
 ['/api/research-memory',{q:question,offset:'0'}],
 ['/api/research-memory',{q:question,kind:'comparisons',trackId:'r',offset:'12'}],
 ['/api/library-catalog',{q:question,trackId:'r',group:'supplement',view:'route-materials',offset:'24'}],
 ['/api/workspace-continuation',{location:'#paper/a?space=mine&readingFocus='+encodeURIComponent(question)}],
];
const base='https://site.invalid';
test('private reading inputs stay out of network URLs and survive a body lookup',async()=>{
 const previous=globalThis.fetch;
 const sent=[];
 globalThis.fetch=async (url,init)=>{
   sent.push([url,init]);
   return Response.json(Object.fromEntries(await lookupParameters(new Request(new URL(url,base),init))));
 };
 try{
  const signal=AbortSignal.timeout(5000);
  for(const [path,context] of sites){
   const fields={spaceId:'mine',...context};
   const original=path+'?'+new URLSearchParams(fields);
   const response=await workspaceFetch(original,{signal,headers:{'X-Test-Flag':'kept'}});
   const [input,init]=sent.at(-1);
   assert.equal(input,path+'?lookup=1');
   assert.equal(init.method,'POST');
   assert.equal(init.cache,'no-store');
   assert.equal(init.signal,signal);
   assert.equal(init.headers.get('X-Test-Flag'),'kept');
   assert.deepEqual(await response.json(),fields);
   const legacy=await lookupParameters(new Request(new URL(original,base)));
   assert.deepEqual(Object.fromEntries(legacy),fields);
  }
  assert.equal(sent.length,sites.length);
 }finally{globalThis.fetch=previous}
});

test('empty filters, non-site origins, unrelated routes and write requests are never rewritten',()=>{
 const init={method:'POST',body:'{}'};
 for(const input of ['/api/library/search?spaceId=mine&q=','/api/research-memory?spaceId=mine',
   'https://site.invalid/api/library/search?q=1','//not-site.invalid/api/library/search?q=1','/api/other?q=2'])
    assert.deepEqual(workspaceLookup(input),[input,undefined]);
 const path='/api/library-catalog?q=saved';
 assert.deepEqual(workspaceLookup(path,init),[path,init]);
});

test('a malformed read cannot turn into a catalog write',async()=>{
 const read=(value,url='/api/library-catalog?lookup=1')=>lookupParameters(new Request(new URL(url,base),
   {method:'POST',body:JSON.stringify(value),headers:{'Content-Type':'application/json'}}));
 const valid={action:'lookup',fields:{spaceId:'mine',q:'notes'}};
 for(const payload of [null,[],{}, {...valid,action:'remove'},
    {action:'lookup',fields:{q:'search'}},
    {action:'lookup',fields:{spaceId:'mine',q:42}},
    {action:'lookup',fields:{spaceId:'mine',decision:'exclude'}}])
    assert.equal(await read(payload),null);
 assert.equal(await read(valid,'/api/library-catalog'),null);
 assert.equal(await read(valid,'/api/library-catalog?lookup=0'),null);
});
