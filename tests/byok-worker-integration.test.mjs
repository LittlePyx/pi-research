import {glob} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';

test('built worker keeps BYOK local to this browser and never claims Ask ran an independent audit',{timeout:60000},async()=>{
  const root=fileURLToPath(new URL('../dist/server/',import.meta.url)),modules=[];
  for await(const file of glob('**/*.js',{cwd:root}))modules.push({type:'ESModule',path:root+file});
  const calls=[];
  const mf=new Miniflare({
    cf:false,modulesRoot:root,d1Databases:['DB'],compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
    modules:[{type:'ESModule',path:root+'model-test.js',contents:"export {default} from './index.js'"},...modules],
    bindings:{DEEPSEEK_API_KEY:'sk-hosted-only-test-placeholder-1234567'},
    outboundService:async request=>{
      calls.push([new URL(request.url).hostname,(await request.json()).model]);
      return Response.json({choices:[{message:{content:'OK'}}],usage:{prompt_tokens:3,completion_tokens:1}});
    }
  });
  const owner='byok-local-worker-fixture-01';
  const jar=new Map([['pi_anonymous_workspace',owner]]);
  const send=async(path,method='GET',body)=>{
    const response=await mf.dispatchFetch('http://localhost/api/'+path,{
      method,headers:{cookie:[...jar].map(pair=>pair.join('=')).join('; '),'Content-Type':'application/json'},
      ...(body?{body:JSON.stringify(body)}:{})
    });
    for(const set of response.headers.getSetCookie()){
      const [name,value]=set.split(';')[0].split('=');
      if(!value)jar.delete(name);else jar.set(name,value);
    }
    const data=await response.json();
    assert.equal(response.status,200,JSON.stringify(data));
    return data;
  };
  try {
    assert.equal((await send('model-settings')).configured,false);
    const key='sk-personal-test-placeholder-1234567';
    const saved=await send('model-settings','POST',{provider:'openai',apiKey:key,model:'test-primary',verifierModel:'test-review'});
    assert.equal(saved.independentVerification,true);
    assert.equal(JSON.stringify(saved).includes(key),false);
    assert.equal((await send('model-settings')).provider,'openai');
    assert.deepEqual(calls,[['api.openai.com','test-primary'],['api.openai.com','test-review']]);
    await send('spaces');
    const db=await mf.getD1Database('DB');
    await db.prepare("INSERT INTO research_spaces (id,owner_user_id,name,member_name) VALUES ('byok',?,'Test','Reader')").bind('anonymous:'+owner).run();
    const result=await send('ask','POST',{spaceId:'byok',question:'What material do I have?'});
    assert.equal(result.answer,'OK');
    assert.equal(result.verificationPerformed,false);
    assert.equal(result.provider,'openai');
    assert.equal(result.evidenceDepth,null);
    assert.equal(calls.length,3);
    assert.deepEqual(calls.at(-1),['api.openai.com','test-primary']);
    await send('model-settings','DELETE');
    assert.equal((await send('model-settings')).configured,false);
    assert.equal([...jar.keys()].filter(k=>k.startsWith('pi_model_')||k.startsWith('pi_deepseek')).length,0);
    assert.equal(calls.length,3);
  }finally{await mf.dispose()}
});
