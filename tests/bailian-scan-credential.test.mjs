import assert from 'node:assert/strict';
import test from 'node:test';
import {glob} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {Miniflare} from 'miniflare';
import {deepSeekFetch,bailianCredential} from '../lib/deepseek-transport.mjs';
test('a Bailian personal key routes model verification and scan completions only to the Beijing issuer', async()=>{
  const key='sk-fixture-synthetic-bailian-key', calls=[];
  const send=async(url,init)=>{calls.push([url,init]);return Response.json({ok:true})};
  for(const path of ['/models','/chat/completions']){
    await deepSeekFetch(send,'https://api.deepseek.com'+path,{headers:{Authorization:'Bearer '+bailianCredential(key)},...(path==='/models'?{}:{body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},reasoning_effort:'low',messages:[]})})});
  }
  for(const [url,init] of calls){assert.equal(new URL(url).host,'dashscope.aliyuncs.com');assert.equal(init.headers.get('Authorization'),'Bearer '+key);assert.equal(init.redirect,'manual')}
  const payload=JSON.parse(calls[1][1].body);assert.equal(payload.model,'deepseek-v4.1-flash');assert.equal(payload.enable_thinking,false);assert.equal(payload.reasoning_effort,undefined);
});
test('the built Worker verifies a Bailian key and keeps the issuer for the next scan',async()=>{
  const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
  for await(const path of glob('**/*.js',{cwd:root})) modules.push({type:'ESModule',path:root+path});
  const calls=[];
  const mf=new Miniflare({cf:false,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],modulesRoot:root,
    modules:[{type:'ESModule',path:root+'bailian-fixture.js',contents:"export {default} from './index.js'"},...modules],
    outboundService:async request=>{const url=new URL(request.url);assert.equal(url.host,'dashscope.aliyuncs.com');calls.push(url.pathname);
      return Response.json(request.method==='GET'?{data:[{id:'deepseek-v4.1-flash'}]}:{choices:[{message:{content:'OK'}}]})}});
  try{
    const cookie='pi_anonymous_workspace=bailian-local-fixture-12345',endpoint='http://localhost/api/model-settings';
    const response=await mf.dispatchFetch(endpoint,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify({provider:'bailian-cn',apiKey:'sk-fixture-test-not-a-real-secret'})});
    const body=await response.json();assert.equal(response.status,200,JSON.stringify(body));assert.equal(body.model,'deepseek-v4.1-flash');assert.equal(calls.length,2);
    const saved=response.headers.get('set-cookie').split(';')[0];
    const current=await (await mf.dispatchFetch(endpoint,{headers:{cookie:cookie+'; '+saved}})).json();
    assert.equal(current.provider,'bailian-cn');
  }finally{await mf.dispose()}
});
