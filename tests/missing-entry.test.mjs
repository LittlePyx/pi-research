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
test('only a missing public entry module gets an uncached same-path retry',async()=>{
  for(const name of ['index','framework','workspace-shell','recovery','rolldown-runtime','route-primitives']){
    const path=prefix+name+'-QW_e-a19.js';
    const response=retryMissingEntry(request(path,{cookie:'private=ignored'}),missing);
    assert.equal(response.status,307);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('location'),path+'?pi-retry=1');
    assert.equal(await response.text(),'');
    assert.equal(response.headers.has('set-cookie'),false);
    if(['framework','route-primitives','rolldown-runtime'].includes(name))
      assert.equal(retryMissingEntry(request(response.headers.get('location')),missing),missing);
  }
});
test('only the three release-dependent scripts get a final attempt after two misses',async()=>{
  for(const name of ['index','recovery','workspace-shell']){
    const path=prefix+name+'-QW_e-a19.js';
    const req=request(path+'?pi-retry=1',{cookie:'not-in-response'});
    const next=retryMissingEntry(req,missing);
    assert.equal(next.status,307);
    assert.equal(next.headers.get('location'),path+'?pi-retry=2');
    assert.equal(next.headers.get('cache-control'),'no-store');
    assert.equal(next.headers.has('set-cookie'),false);
    assert.equal(await next.text(),'');
    for(const suffix of ['?pi-retry=2','?pi-retry=3','?pi-retry=01','?pi-retry=%31','?pi-retry=1&extra=1',
      '?pi-retry=1&pi-retry=1','?pi-retry=1#hash','?pi-retry=1&','?other=1'])
      assert.equal(retryMissingEntry(request(path+suffix),missing),missing);
    for(const status of [200,204,206,304,401,403,410,429,500,503]){
      const response=new Response(null,{status});
      assert.equal(retryMissingEntry(req,response),response);
    }
    const cookie=new Response(null,{status:404,headers:{'set-cookie':'ignored=1'}});
    assert.equal(retryMissingEntry(req,cookie),cookie);
    for(const other of [
      request(path+'?pi-retry=1',{},'POST'),request(path+'?pi-retry=1',{},'HEAD'),
      ...[{range:'bytes=0-'},{'sec-fetch-site':'cross-site'},{'sec-fetch-site':'same-site'},
          {'sec-fetch-dest':'document'},{'sec-fetch-mode':'no-cors'}].map(h=>request(path+'?pi-retry=1',h)),
      new Request('https://site.invalid'+path+'?pi-retry=1')
    ])assert.equal(retryMissingEntry(other,missing),missing);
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
    ...['/','/api/workspace-session','/share/example',main+'?other=1',main+'?pi-retry=2',
      prefix+'data.js',prefix+'index-latest.js',prefix+'index-short.js',prefix+'index-ABCD1234.js.map',
      '/elsewhere/index-ABCD1234.js',prefix+'another-ABCD1234.js',prefix+'index-%2f234567.js'].map(p=>request(p)),
    request(main,{},'POST'),request(main,{},'HEAD'),request(main,{range:'bytes=0-'}),
    request(main,{'sec-fetch-dest':'document'}),request(main,{'sec-fetch-mode':'no-cors'}),
    request(main,{'sec-fetch-site':'same-site'}),request(main,{'sec-fetch-site':'cross-site'}),
    new Request('https://site.invalid'+main),
  ])assert.equal(retryMissingEntry(req,missing),missing,req.url);
});

test('a missing workspace startup dependency retries only its exact public path once',()=>{
  for(const name of ["workspace-text","today-figures","research-map","research-entry","research-app","publication-versions"]){
    const path=prefix+name+'-9_-jRQ0C.js';
    const response=retryMissingEntry(request(path),missing);
    assert.equal(response.status,307,name);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.headers.get('location'),path+'?pi-retry=1');
    assert.equal(response.headers.has('set-cookie'),false);
    for(const extra of ['?pi-retry=1','?pi-retry=2','?extra=x','.map','/']){
      assert.equal(retryMissingEntry(request(path+extra),missing),missing);
    }
    for(const req of [
      request(path,{},'HEAD'),request(path,{},'POST'),request(path,{'sec-fetch-dest':'document'}),
      request(path,{'sec-fetch-site':'cross-site'}),request(path,{range:'bytes=0-'}),
    ])assert.equal(retryMissingEntry(req,missing),missing);
    for(const status of [200,304,403,429,503]){
      const response=new Response(null,{status});
      assert.equal(retryMissingEntry(request(path),response),response);
    }
  }
});
