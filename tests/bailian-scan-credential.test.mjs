import assert from 'node:assert/strict';
import test from 'node:test';
import {deepSeekFetch,bailianCredential} from '../lib/deepseek-transport.mjs';
test('a Bailian personal key routes model verification and scan completions only to the Beijing issuer', async()=>{
  const key='sk-fixture-synthetic-bailian-key', calls=[];
  const send=async(url,init)=>{calls.push([url,init]);return Response.json({ok:true})};
  for(const path of ['/models','/chat/completions']){
    await deepSeekFetch(send,'https://api.deepseek.com'+path,{headers:{Authorization:'Bearer '+bailianCredential(key)},...(path==='/models'?{}:{body:JSON.stringify({model:'deepseek-flash',thinking:{type:'disabled'},reasoning_effort:'low',messages:[]})})});
  }
  for(const [url,init] of calls){assert.equal(new URL(url).host,'dashscope.aliyuncs.com');assert.equal(init.headers.get('Authorization'),'Bearer '+key);assert.equal(init.redirect,'error')}
  const payload=JSON.parse(calls[1][1].body);assert.equal(payload.model,'deepseek-v4.1-flash');assert.equal(payload.enable_thinking,false);assert.equal(payload.reasoning_effort,undefined);
});
