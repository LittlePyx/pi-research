import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {failedBootResource} from '../lib/workspace-bootstrap.ts';

const origin='https://test.invalid';
const src=origin+'/_next/static/chunks/entry-abc.js';
const failed={name:src,initiatorType:'script',responseEnd:20,responseStatus:0,
  transferSize:0,encodedBodySize:0,decodedBodySize:0,workerStart:0};
const moduleTag={src,type:'module'};

function matches(changes={},scripts=[moduleTag],extra=[]){
  const entry={...failed,...changes};
  const context={URL,location:{origin},document:{readyState:'interactive',scripts},entry,
    performance:{getEntriesByName:(n,t)=>n===src&&t==='resource'?[entry,...extra]:[]}};
  return vm.runInNewContext('('+failedBootResource+')(entry)',context);
}

test('a startup module can finish with a network error before the rest of the HTML',()=>{
  assert.ok(matches());
  assert.ok(matches({responseStatus:404}));
  assert.ok(matches({responseStatus:503}));
  assert.ok(matches({deliveryType:undefined}));
});

test('do not reload on delay, missing timing fields, cache reuse, or an unrelated script',()=>{
  for(const delta of [
    {responseStatus:200},{responseStatus:304},{responseStatus:undefined},
    {responseEnd:0},{responseEnd:undefined},{encodedBodySize:undefined},{workerStart:undefined},
    {deliveryType:'cache'},{workerStart:0.5},{decodedBodySize:240},{encodedBodySize:125},
    {transferSize:20},{initiatorType:'fetch'},{initiatorType:'link'},
    {name:'https://other.invalid/_next/static/chunks/entry-abc.js',responseStatus:404},
    {name:origin+'/other.js',responseStatus:404},{name:src+'.map',responseStatus:404},
  ])assert.equal(matches(delta),false,Object.keys(delta).join(','));
  assert.equal(matches({},[]),false);
  assert.equal(matches({},[{src,type:'text/javascript'}]),false);
  assert.equal(matches({},[moduleTag],[{responseStatus:200}]),false);
  assert.equal(matches({},[moduleTag],[{decodedBodySize:260}]),false);
});
