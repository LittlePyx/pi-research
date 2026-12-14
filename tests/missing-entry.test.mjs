import test from 'node:test';
import assert from 'node:assert/strict';
import {retryMissingEntry} from '../lib/missing-entry.ts';

const prefix='/_next/static/chunks/';
const missing=new Response('Not Found',{status:404});
const main=prefix+'workspace-shell-Cinhrri0.js';
function request(path=main,headers={},method='GET'){
  return new Request('https://site.invalid'+path,{method,headers:{
    'sec-fetch-site':'same-origin','sec-fetch-dest':'script','sec-fetch-mode':'cors',...headers,
  }});
}
test('only a missing public entry module gets one uncached same-path redirect',async()=>{
  for(const name of ['index','framework','workspace-shell','recovery','rolldown-runtime','route-primitives']){
    const path=prefix+name+'-QW_e-a19.js';
    const response=retryMissingEntry(request(path,{cookie:'private=ignored'}),missing);
    assert.equal(response.status,307);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('location'),path+'?pi-retry=1');
    assert.equal(await response.text(),'');
    assert.equal(response.headers.has('set-cookie'),false);
    assert.equal(retryMissingEntry(request(response.headers.get('location')),missing),missing);
  }
});
test('successful, denied, partial, unrelated and already retried requests keep their original response',()=>{
  for(const status of [200,206,301,302,304,307,400,401,403,410,429,500,503]){
    const response=new Response(null,{status});
    assert.equal(retryMissingEntry(request(),response),response);
  }
  const cookie=new Response('missing',{status:404,headers:{'set-cookie':'ignored=1'}});
  assert.equal(retryMissingEntry(request(),cookie),cookie);
  for(const req of [
    ...['/','/api/workspace-session','/share/example',main+'?other=1',main+'?pi-retry=1',
      prefix+'data.js',prefix+'index-latest.js',prefix+'index-short.js',prefix+'index-ABCD1234.js.map',
      '/elsewhere/index-ABCD1234.js',prefix+'another-ABCD1234.js',prefix+'index-%2f234567.js'].map(p=>request(p)),
    request(main,{},'POST'),request(main,{},'HEAD'),request(main,{range:'bytes=0-'}),
    request(main,{'sec-fetch-dest':'document'}),request(main,{'sec-fetch-mode':'no-cors'}),
    request(main,{'sec-fetch-site':'same-site'}),request(main,{'sec-fetch-site':'cross-site'}),
    new Request('https://site.invalid'+main),
  ])assert.equal(retryMissingEntry(req,missing),missing,req.url);
});
