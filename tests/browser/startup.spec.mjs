import {expect, test} from '@playwright/test';
import {emptyBrowserSession} from './empty-browser.mjs';

test('a fresh visit reaches an editable welcome form in a small script budget', async ({page}) => {
  const scripts = new Set(), reads = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.js')) scripts.add(path);
    if (path.startsWith('/api/')) reads.push(request.method() + ' ' + path);
  });
  await page.goto('/');
  const name = page.getByRole('textbox', {name: '空间名称'});
  await name.fill('在途研究');
  await expect(name).toHaveValue('在途研究');
  await expect(page.getByRole('button', {name: '创建并进入空间', exact: true})).toBeEnabled();
  expect(reads).toEqual(['POST /api/workspace-session', 'GET /api/spaces']);
  // Six startup files today. Allow two extra for framework updates and
  // count preloads too, regardless of their initiator.
  expect(scripts.size).toBeGreaterThan(0);
  expect(scripts.size, [...scripts].join('\n')).toBeLessThanOrEqual(8);
  expect([...scripts].filter(path => /\/(?:math-rendering|research-app|paper-thumbnail)/.test(path))).toEqual([]);
});

test('a fresh home starts one access check while the entry script loads, never the space list',async({page})=>{
  // Hold each original request. A test runner fetch in its place can omit
  // the browser's same-origin metadata needed to check the local draft.
  const access=Promise.withResolvers(),authorize=Promise.withResolvers(),shell=Promise.withResolvers();
  const directory=Promise.withResolvers();
  const name=page.getByRole('textbox',{name:'空间名称',exact:true});
  const topic=page.getByRole('textbox',{name:/研究方向/});
  const submit=page.getByRole('button',{name:'创建并进入空间',exact:true});
  const calls=[],sent=[];
  await page.route(/\/index-[^/]+\.js$/,async r=>{await shell.promise;await r.continue()});
  await page.route('**/api/workspace-session',async r=>{
    access.resolve(r.request().headers()['x-pi-local-draft']);
    await authorize.promise;
    await r.continue();
  });
  await page.route('**/api/spaces',async r=>{await directory.promise;await r.continue()});
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/api/')){
      calls.push([r.method(),path]);
      sent.push(r.url(),r.postData(),r.headers());
    }
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    expect(await access.promise).toBe('1');
    await expect(page.locator('#pi-first-draft')).toBeVisible();
    await expect(page.locator('form,button[type=submit]')).toHaveCount(0);
    expect(await page.locator('#pi-first-draft :is(input,textarea)').evaluateAll(fields=>fields.map(f=>!!f.form))).toEqual([false,false]);
    await name.fill('首次研究');
    await name.press('Enter');
    await topic.fill('近红外样本\n低分辨率光谱');
    await topic.evaluate(f=>{window.firstTopic=f;f.setSelectionRange(1,4)});
    expect(calls).toEqual([['POST','/api/workspace-session']]);
    const checked=page.waitForResponse('**/api/workspace-session');
    authorize.resolve();
    const response=await checked;
    expect(response.status()).toBe(200);
    expect((await response.json()).draftCheck).toBeTruthy();
    await expect(page.locator('#pi-first-draft')).toBeVisible();
    await expect(page.locator('form,button[type=submit]')).toHaveCount(0);
    expect(calls).toEqual([['POST','/api/workspace-session']]);
    const fetching=page.waitForRequest('**/api/spaces');
    shell.resolve();
    await fetching;
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeDisabled();
    await expect(page.getByRole('button',{name:'正在核对空间列表…',exact:true})).toBeVisible();
    await expect(topic).toBeFocused();
  }finally{authorize.resolve();shell.resolve();directory.resolve()}
  await expect(submit).toBeEnabled();
  await expect(name).toHaveValue('首次研究');
  await expect(topic).toHaveValue('近红外样本\n低分辨率光谱');
  await expect(topic).toBeFocused();
  expect(await topic.evaluate(f=>[f===window.firstTopic,f.selectionStart,f.selectionEnd])).toEqual([true,1,4]);
  await name.clear();
  await expect(submit).toBeDisabled();
  await name.fill('首次研究');
  await expect(submit).toBeEnabled();
  expect(calls).toEqual([['POST','/api/workspace-session'],['GET','/api/spaces']]);
  expect(JSON.stringify(sent)).not.toMatch(/首次研究|近红外样本|低分辨率光谱/);
  expect(await page.evaluate(()=>Boolean(window.__piFirstVisit))).toBe(false);
});

test('a runtime failure before startup is ready leaves identity untouched until the single successful reload',async({page})=>{
  let loads=0,checks=0,reads=0;
  // If every other script has arrived, delayed runtime recovery is allowed
  // to initialize. Exercise the earlier failure explicitly, independent of
  // wall clock and resource order. late-runtime.spec covers the later path.
  const runtime=Promise.withResolvers(),framework=Promise.withResolvers();
  const failed=page.waitForEvent('requestfailed',r=>r.url().includes('/rolldown-runtime-'));
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/workspace-session')checks++;
    if(path==='/api/spaces')reads++;
  });
  await page.route(/\/framework-[^/]+\.js$/,async r=>{
    await framework.promise;
    await r.continue().catch(()=>{});
  });
  await page.route(/\/rolldown-runtime-[^/]+\.js(?:\?.*)?$/,async r=>{
    if(++loads>1)return r.continue();
    await runtime.promise;
    return r.abort('connectionfailed');
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(page.locator('.pi-workspace-welcome')).toBeVisible();
    await expect.poll(()=>loads).toBe(1);
    expect(await page.evaluate(()=>localStorage.getItem('pi-anonymous-workspace'))).toBeNull();
    expect([checks,reads]).toEqual([0,0]);
    runtime.resolve();
    await failed;
  }finally{runtime.resolve();framework.resolve()}
  await expect(page.getByRole('textbox',{name:'空间名称'})).toBeVisible({timeout:20000});
  await expect.poll(()=>reads).toBe(1);
  expect([loads,checks]).toEqual([2,1]);
});

for(const shown of [false,true])test('changed browser identity discards an early response '+(shown?'after editing':'before the draft appears'),async({page})=>{
  const shell=Promise.withResolvers(),access=Promise.withResolvers(),reply=Promise.withResolvers();
  const calls=[];let lists=0,writes=0;
  await page.route(/\/index-[^/]+\.js$/,async r=>{await shell.promise;await r.continue()});
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET')writes++;
    lists++;
    await r.fulfill({json:{spaces:[]}});
  });
  await page.route('**/api/workspace-session',async r=>{
    calls.push(r.request().postDataJSON().legacyWorkspaceId);
    access.resolve();
    await reply.promise;
    await r.fulfill({json:calls.length===1?emptyBrowserSession(r.request()):{mode:'locked',signedIn:false,spaceCount:0,linked:false,differentWorkspace:false}});
  });
  try {
    const first=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/workspace-session',{timeout:12000});
    await page.goto('/',{waitUntil:'commit'});
    await access.promise;
    if(shown){
      reply.resolve();
      await page.getByRole('textbox',{name:'空间名称'}).fill('不要带到新空间');
      await page.getByRole('textbox',{name:/研究方向/}).fill('只属于前一个表单的研究文字');
    } else await expect(page.locator('#pi-first-draft')).toBeHidden();
    await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','changed-identity-fixture-0001'));
    reply.resolve();
    await first;
  }finally{reply.resolve();shell.resolve()}
  await page.waitForLoadState('load');
  if(shown){
    // A visible draft belongs to the old identity. Close it and require
    // an explicit restart instead of transferring its fields.
    await expect(page.getByRole('alert')).toContainText('浏览器中的工作区已变化');
    await expect(page.locator('input,textarea')).toHaveCount(0);
    expect(calls).toHaveLength(1);
    await page.getByRole('button',{name:'重新载入',exact:true}).click();
  }
  await expect.poll(()=>calls.length).toBe(2);
  await expect(page.locator('.pi-workspace-welcome')).toBeVisible();
  await expect(page.getByRole('textbox',{name:'空间名称'})).toHaveCount(0);
  expect(calls[1]).toBe('changed-identity-fixture-0001');
  expect(calls[0]).not.toBe(calls[1]);
  expect([lists,writes]).toEqual([0,0]);
});

test('a transient early initialization follows the normal retry and a denial is final',async({page})=>{
  const ids=[];let denied=false,reads=0;
  await page.route('**/api/workspace-session',async r=>{
    const id=r.request().postDataJSON().legacyWorkspaceId;
    ids.push(id);
    if(denied)return r.fulfill({status:403,json:{error:'Forbidden'}});
    if(ids.length===1)return r.fulfill({status:503,json:{error:'Busy'}});
    return r.continue();
  });
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/spaces')reads++});
  await page.goto('/');
  await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeDisabled();
  await page.getByRole('textbox',{name:'空间名称'}).fill('首次研究');
  await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
  expect(ids).toHaveLength(2);expect(ids[0]).toBe(ids[1]);expect(reads).toBe(1);
  denied=true;
  await page.evaluate(()=>localStorage.clear());
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
  expect(ids).toHaveLength(3);expect(reads).toBe(1);
});

for (const started of [false,true]) {
  test(`hiding the tab ${started ? 'after typing preserves the draft' : 'during initialization waits for the full list'} and reuses the access result`,async({page})=>{
    const entry=Promise.withResolvers(),session=Promise.withResolvers(),list=Promise.withResolvers();
    let checks=0,reads=0;
    const name=page.getByRole('textbox',{name:'空间名称',exact:true});
    const submit=page.locator('#pi-create-space button[type=submit]');
    await page.route(/\/index-[^/]+\.js$/,async r=>{await entry.promise;await r.continue()});
    await page.route('**/api/spaces',async r=>{
      expect(r.request().method()).toBe('GET');
      reads++;await list.promise;await r.fulfill({json:{spaces:[]}});
    });
    await page.route('**/api/workspace-session',async r=>{
      checks++;await session.promise;
      await r.fulfill({json:emptyBrowserSession(r.request())});
    });
    try{
      const access=page.waitForResponse('**/api/workspace-session',{timeout:12000});
      await page.goto('/',{waitUntil:'commit'});
      await expect.poll(()=>checks).toBe(1);
      // A slow document can show a draft as soon as the response arrives.
      // Control which side of that transition the user leaves the tab on.
      if(started){
        session.resolve();
        await name.fill('红外观测');
        await expect(page.locator('.pi-welcome-card form')).toHaveCount(0);
      }
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      session.resolve();
      await access;
      entry.resolve();
      await expect.poll(()=>reads).toBe(1);
      await page.waitForLoadState('load');
      if(started){
        await expect(submit).toBeDisabled();
        await expect(name).toHaveValue('红外观测');
      }else{
        await expect(page.locator('.pi-welcome-card form')).toHaveCount(0);
        await expect(name).toBeHidden();
      }
      await page.evaluate(()=>{
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }finally{session.resolve();entry.resolve();list.resolve()}
    await expect(name).toBeVisible();
    if(started){
      await expect(submit).toBeEnabled();
      await expect(name).toHaveValue('红外观测');
    }else await expect(name).toHaveValue('');
    expect(checks).toBe(1);expect(reads).toBe(1);
  });
}

const guardedStarts=[
  ['shared links','/#today?space=kept'],
  ['access recovery','/?workspace-access=1'],
  ['remembered identity','/'],
  ['exit view','/'],
  ['blocked storage','/'],
];

async function setGuardedState(page,context,baseURL,kind){
  if(kind==='remembered identity'){
    await page.addInitScript(()=>{
      if(location.pathname==='/')localStorage.setItem('pi-anonymous-workspace','browser-with-existing-identity');
    });
  }
  if(kind==='exit view')await context.addCookies([{url:baseURL,name:'pi_workspace_view',value:'new-browser'}]);
  if(kind==='blocked storage')await page.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError')}});
  });
}

async function denyAccess(page){
  const calls=[];
  await page.route('**/api/workspace-session',r=>{
    calls.push(r.request().postDataJSON().action);
    return r.fulfill({status:403,json:{error:'Forbidden'}});
  });
  return calls;
}

// A new context for every case. On repeat navigation WebKit can reuse an
// already loaded module without reaching a route handler for that script.
for(const [kind,target] of guardedStarts){
  test(kind+' skips pre-initialization with the entry held',async({page,context,baseURL})=>{
    const calls=await denyAccess(page),entry=Promise.withResolvers();
    let held=0;
    await setGuardedState(page,context,baseURL,kind);
    await page.route(/\/index-[^/]+\.js$/,async r=>{
      held++;
      await entry.promise;
      await r.continue();
    });
    try{
      await page.goto(target,{waitUntil:'commit'});
      await expect.poll(()=>held).toBe(1);
      await expect(page.locator('.pi-workspace-welcome')).toBeVisible();
      expect(await page.evaluate(()=>[Boolean(window.__piFirstVisit),Boolean(window.__piStartupClaimed)])).toEqual([false,false]);
      expect(calls).toEqual([]);
    }finally{entry.resolve()}
    await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
    await page.waitForLoadState('load');
    expect(calls).toEqual(['initialize']);
  });
}

test('shared links, recovery, exit, blocked storage and remembered visits skip pre-initialization on repeat navigation',async({page,context,baseURL})=>{
  const calls=await denyAccess(page);
  await page.addInitScript(()=>{
    const send=window.fetch;
    window.checkOwners=[];
    window.fetch=function(input,...args){
      const path=new URL(input instanceof Request?input.url:input,location.href).pathname;
      if(path==='/api/workspace-session')window.checkOwners.push(window.__piStartupClaimed===true && !window.__piFirstVisit);
      return send.call(this,input,...args);
    };
  });
  for(const [i,[kind,target]] of guardedStarts.entries()){
    // Leave a live document before changing its cookie or identity.
    if(i)await page.evaluate(()=>localStorage.clear());
    if(i>=3){
      await page.goto('about:blank');
      await context.clearCookies();
    }
    if(kind==='remembered identity')await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','browser-with-existing-identity'));
    else await setGuardedState(page,context,baseURL,kind);
    await page.goto(target);
    await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
    expect(await page.evaluate(()=>window.checkOwners),kind).toEqual([true]);
    expect(calls,kind).toEqual(Array(i+1).fill('initialize'));
  }
});

test('a new guest can type before the list arrives without submitting or losing input', async ({page})=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  const writes=[];
  await page.route('**/api/spaces',async route=>{
    if(route.request().method()!=='GET'){writes.push(route.request().method());return route.abort();}
    await pending;
    await route.continue();
  });
  const field=page.getByRole('textbox',{name:'空间名称',exact:true});
  const question=page.getByRole('textbox',{name:'研究方向',exact:false});
  const create=page.locator('.pi-welcome-card form button[type=submit]');
  try {
    await page.goto('/');
    await field.fill('访客研究');
    await question.fill('保留完整的研究方向');
    await field.press('Enter');
    await expect(create).toBeDisabled();
    await expect(page.getByRole('button',{name:/添加「量子物理实验」空间/})).toBeDisabled();
    await expect(page.getByRole('button',{name:'恢复工作区',exact:true})).toBeDisabled();
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
    await question.focus();
    expect(writes).toEqual([]);
  } finally {release();}
  await expect(create).toBeEnabled();
  await expect(field).toHaveValue('访客研究');
  await expect(question).toHaveValue('保留完整的研究方向');
  await expect(question).toBeFocused();
  expect(writes).toEqual([]);
});

test('a failed space list lets a new guest retry without resubmitting or dropping a draft',async({page})=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  let reads=0,writes=0;
  await page.route('**/api/spaces',async route=>{
    if(route.request().method()!=='GET'){writes++;return route.abort();}
    if(++reads===1){await pending;return route.fulfill({status:403,json:{error:'unavailable'}});}
    await route.continue();
  });
  const field=page.getByRole('textbox',{name:'空间名称',exact:true});
  try{
    await page.goto('/');
    await field.fill('输入不丢失');
  }finally{release();}
  await expect(page.getByRole('alert')).toContainText('填写内容保留在本页');
  await expect(field).toHaveValue('输入不丢失');
  await expect(page.getByRole('button',{name:'创建并进入空间'})).toHaveCount(0);
  await page.getByRole('button',{name:'重新核对空间'}).click();
  await expect(page.getByRole('button',{name:'创建并进入空间'})).toBeEnabled();
  await expect(field).toHaveValue('输入不丢失');
  expect(reads).toBe(2);
  expect(writes).toBe(0);
});

test('an unexpected workspace during guest entry cannot receive or erase a draft',async({page})=>{
  let release;
  const pending=new Promise(resolve=>{release=resolve});
  let writes=0;
  await page.route('**/api/spaces',async route=>{
    if(route.request().method()!=='GET'){writes++;return route.abort();}
    await pending;
    await route.fulfill({json:{spaces:[{id:'other-tab',name:'另一个标签页的空间'}]}});
  });
  const name=page.getByRole('textbox',{name:'空间名称',exact:true});
  try{
    await page.goto('/');
    await name.fill('临时输入');
  }finally{release();}
  await expect(page.getByRole('alert')).toContainText('工作区已变化');
  await expect(name).toHaveValue('临时输入');
  await expect(page.getByText('另一个标签页的空间')).toHaveCount(0);
  await expect(page.locator('.pi-workspace')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'创建并进入空间'})).toHaveCount(0);
  await name.press('Enter');
  expect(writes).toBe(0);
});

test('existing users, shared links and recovery never receive the early empty guest form',async({page})=>{
  const hold=[];
  await page.route('**/api/spaces',async route=>{
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    hold.push(release);
    await gate;
    await route.fulfill({json:{spaces:[]}});
  });
  let signedIn=false;
  await page.route('**/api/workspace-session',route=>route.fulfill({json:{
    mode:'browser',signedIn,linked:false,spaceCount:0,differentWorkspace:false,
  }}));
  for(const [i,target] of ['/#today?space=kept','/?workspace-access=1','/'].entries()){
    signedIn=target==='/';
    try{
      await page.goto(target);
      await expect.poll(()=>hold.length).toBe(i+1);
      await expect(page.locator('.pi-welcome-card form')).toHaveCount(0);
      await expect(page.getByRole('status')).toContainText('正在读取你的工作区');
    }finally{hold[i]?.();}
    await expect(page.locator('.pi-welcome-card')).toBeVisible();
  }
});

test('a returning browser overlaps public scripts with access but never opens a space early', async ({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('pi-active-space','1ed5574a-afdd-4be1-b282-f7a434247f31');
    localStorage.setItem('pi-anonymous-workspace','0123456789abcdef0123456789abcdef');
  });
  const api=[];
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if (path.startsWith('/api/')) api.push(path);
  });
  let finish;
  const pending=new Promise(resolve=>{finish=resolve});
  await page.route('**/api/workspace-session', async route=>{
    await pending;
    await route.fulfill({status:403,json:{error:'Access unavailable'}});
  });
  const script=page.waitForResponse(r=>/\/research-app-[^/]+\.js$/.test(new URL(r.url()).pathname));
  try {
    await page.goto('/');
    const response=await script;
    expect(response.ok()).toBe(true);
    await response.finished();
    await expect(page.getByText('正在读取你的工作区',{exact:true})).toBeVisible();
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
    expect(api).toEqual(['/api/workspace-session']);
  } finally { finish(); }
  await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
  expect(api).toEqual(['/api/workspace-session']);
  await expect(page.locator('.pi-workspace')).toHaveCount(0);
});

for (const [reason,target] of [['saved data mode','/#limited'],['access recovery','/?workspace-access=1'],['changed identity','/']]) {
  test(`${reason} does not speculate on a previous space`,async ({page,context,baseURL})=>{
    const scripts=[];
    page.on('request',r=>{
      if (/\/research-app-[^/]+\.js$/.test(new URL(r.url()).pathname)) scripts.push(r.url());
    });
    await page.addInitScript(()=>{
      localStorage.setItem('pi-active-space','1ed5574a-afdd-4be1-b282-f7a434247f31');
      localStorage.setItem('pi-anonymous-workspace','0123456789abcdef0123456789abcdef');
      Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData:location.hash==='#limited'}});
    });
    await page.route('**/api/workspace-session',route=>route.fulfill({status:403,json:{error:'Access unavailable'}}));
    if (target==='/') await context.addCookies([{url:baseURL,name:'pi_workspace_view',value:'new-user'}]);
    await page.goto(target);
    await expect(page.getByRole('alert')).toBeVisible();
    expect(scripts).toEqual([]);
  });
}

test('creating a first space overlaps the public tools with confirmation and protects submitted text',async({page})=>{
  const gate=Promise.withResolvers(),received=Promise.withResolvers();
  let started=0,creates=0,reads=0;
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(/\/research-app-[^/]+\.js$/.test(path))started++;
    if(path==='/api/monitor')reads++;
  });
  await page.route('**/api/spaces',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    creates++;
    received.resolve(route.request().postDataJSON());
    await gate.promise;
    await route.continue();
  });
  await page.goto('/');
  const name=page.getByRole('textbox',{name:'空间名称'}),topic=page.getByRole('textbox',{name:'研究方向'});
  await name.fill('离线观测');
  await topic.fill('星团观测误差');
  expect(started).toBe(0);
  try{
    await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
    expect(await received.promise).toMatchObject({name:'离线观测',description:'星团观测误差'});
    await expect(name).not.toBeEditable({timeout:2000});
    await expect(topic).not.toBeEditable({timeout:2000});
    await expect.poll(()=>started,{timeout:4500}).toBe(1);
    await topic.press('End');
    await topic.press('X');
    await expect(topic).toHaveValue('星团观测误差');
    await expect(page.getByRole('button',{name:'正在创建…'})).toBeDisabled();
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
    expect(reads).toBe(0);
    expect(creates).toBe(1);
  }finally{gate.resolve()}
  await expect(page.locator('.pi-first-scan')).toBeVisible();
  await expect(page.locator('.v2-space-switch').first()).toHaveAttribute('title','离线观测');
  expect(started).toBe(1);
  expect(creates).toBe(1);
});

for(const limited of [false,true])test(`a failed creation preserves editable input and does not open tools (saveData=${limited})`,async({page})=>{
  await page.addInitScript(saveData=>Object.defineProperty(navigator,'connection',{configurable:true,value:{saveData}}),limited);
  const navigation=[],tools=[];
  page.on('request',r=>{
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())navigation.push(true);
  });
  await page.route(url=>/\/research-app-[^/]+\.js$/.test(url.pathname),route=>{
    tools.push(true);
    return route.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
  });
  let posts=0;
  await page.route('**/api/spaces',route=>{
    if(route.request().method()!=='POST')return route.continue();
    posts++;
    return route.fulfill({status:503,json:{error:'offline'}});
  });
  await page.goto('/');
  const name=page.getByRole('textbox',{name:'空间名称'}),topic=page.getByRole('textbox',{name:'研究方向'});
  await name.fill('星团光谱');
  await topic.fill('时间变化');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('填写内容已保留');
  await expect(name).toBeEditable();
  await expect(topic).toBeEditable();
  await expect(name).toHaveValue('星团光谱');
  await expect(topic).toHaveValue('时间变化');
  await topic.fill('逐日变化');
  await expect(topic).toHaveValue('逐日变化');
  await expect(page.locator('.pi-workspace')).toHaveCount(0);
  if(!limited)await expect.poll(()=>tools.length,{timeout:4000}).toBe(1);
  expect(tools).toHaveLength(limited?0:1);
  expect(navigation).toHaveLength(1);
  expect(posts).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});

for(const fault of ['abort','502'])test('first use can create exactly once and restore its choices after a missing chunk '+fault,async({page})=>{
  const scripts=[], heads=[], initializations=[], changes=[], monitor=[];
  let unavailable=true;
  await page.route(url=>/\/research-app-[^/]+\.js$/.test(url.pathname),async route=>{
    if(route.request().method()==='HEAD'){
      heads.push(route.request().url());
      return route.continue();
    }
    scripts.push(unavailable);
    if(!unavailable)return route.continue();
    unavailable=false;
    if(fault==='502')return route.fulfill({status:502,contentType:'text/plain',body:'Temporary outage'});
    await route.abort('failed');
  });
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/workspace-session'&&r.method()==='POST')initializations.push(r.method());
    if(path==='/api/spaces'&&r.method()==='POST')changes.push(r.postDataJSON().name);
    if(path==='/api/monitor'&&r.method()!=='GET')monitor.push(r.method());
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('断线恢复验证');
  await page.getByRole('textbox',{name:'研究方向'}).fill('星团的多波段光谱');
  expect(scripts).toEqual([]);
  expect(initializations).toHaveLength(1);
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(page.locator('main.pi-today-home')).toBeVisible({timeout:30000});
  await expect(page).toHaveURL(/#today\?space=[0-9a-f-]+/);
  await expect(page.getByText('断线恢复验证',{exact:true}).first()).toBeAttached();
  expect(scripts).toEqual([true,false]);
  expect(changes).toEqual(['断线恢复验证']);
  expect(monitor).toEqual([]);
  expect(heads.length).toBeLessThanOrEqual(1);
  expect(initializations).toHaveLength(2);
  const card=page.locator('.pi-first-scan');
  await expect(card.getByRole('button',{name:'设计第一条研究路线',exact:true})).toBeVisible({timeout:6000});
  await expect(card.getByRole('button',{name:'添加已有论文',exact:true})).toBeVisible();
  await card.getByRole('button',{name:'先逛逛',exact:true}).click();
  await expect(page.locator('.pi-first-return')).toBeVisible();
  await page.reload();
  await expect(page.locator('.pi-first-return')).toBeVisible();
  await expect(card).toHaveCount(0);
  expect(changes).toEqual(['断线恢复验证']);
  expect(monitor).toEqual([]);
});

test('a plain empty workspace does not wait on a separate logo or formula helper',async({page})=>{
  const scripts=new Set();
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.endsWith('.js'))scripts.add(path);
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('首次打开');
  expect([...scripts].filter(p=>/\/workspace-text-/.test(p))).toEqual([]);
  scripts.clear();
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(page.locator('.pi-first-scan')).toBeVisible();
  expect([...scripts].some(p=>/\/research-app-/.test(p))).toBe(true);
  expect([...scripts].filter(p=>/\/(?:math-rendering|math-text-|image-)/.test(p))).toEqual([]);
  // Five workspace files plus three for the empty home, with room for two more.
  expect(scripts.size,[...scripts].join('\n')).toBeLessThanOrEqual(10);
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  if(await menu.isVisible())await menu.click();
  const logo=page.getByRole('img',{name:'Pi Research logo'});
  await expect(logo).toBeVisible();
  await expect.poll(()=>logo.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
});

test('an entry failure and a workspace failure share one automatic reload',async({page})=>{
  let pages=0,creates=0,started=0;
  const blocked=[];
  page.on('request',r=>{
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())pages++;
    if(r.method()==='POST'){
      const path=new URL(r.url()).pathname;
      if(path==='/api/spaces')creates++;
      if(path==='/api/monitor')started++;
    }
  });
  await page.route(/\/(recovery|workspace-text)-[\w-]+\.js$/,route=>{
    const req=route.request();
    if(req.method()!=='GET')return route.continue();
    const entry=req.url().includes('/recovery-');
    if((entry&&pages===1)||(!entry&&pages===2)){
      blocked.push(entry?'entry':'workspace');
      return route.fulfill({status:500,headers:{'Cache-Control':'no-store'},body:''});
    }
    return route.continue();
  });
  await page.goto('/',{waitUntil:'commit'});
  await page.getByRole('textbox',{name:'空间名称'}).fill('故障时只提交一次');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  const retry=page.getByRole('button',{name:'重新加载页面',exact:true});
  await expect(retry).toBeVisible();
  await page.waitForTimeout(950);
  await expect(retry).toBeVisible();
  expect([...new Set(blocked)]).toEqual(['entry','workspace']);
  expect({pages,creates,started}).toEqual({pages:2,creates:1,started:0});
  const location=page.url();
  await retry.click();
  // A recovered space uses the returning view. Exercise its actual next action.
  await expect(page.locator('main.pi-today-home')).toBeVisible();
  await expect(page.locator('.v2-space-switch').first()).toHaveAttribute('title','故障时只提交一次');
  await expect(page).toHaveURL(location);
  await page.getByRole('button',{name:'添加已有论文',exact:true}).click();
  await expect(page.locator('.pi-library-add :focus')).toBeVisible();
  expect({pages,creates,started}).toEqual({pages:3,creates:1,started:0});
});

test('a temporary missing dependency recovers automatically without starting new work',async({page})=>{
  let creates=0,checks=0,downloads=0;
  const navigations=[],assets=[];
  // Figures and the formula renderer no longer block this entry. Exercise a
  // dependency the confirmed workspace still needs on every visit.
  const dependency=/\/workspace-text-[\w-]+\.js$/;
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/spaces'&&r.method()==='POST')creates++;
    if(path==='/api/monitor'&&r.method()!=='GET')checks++;
    if(r.method()==='HEAD')assets.push(path);
  });
  await page.route(url=>dependency.test(url.pathname),route=>{
    if(route.request().method()==='HEAD'||downloads++)return route.continue();
    return route.fulfill({status:503,contentType:'text/plain',body:'temporary'});
  });
  await page.goto('/');
  const name=page.getByRole('textbox',{name:'空间名称'});
  await name.fill('工作区依赖恢复');
  page.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===page.mainFrame())navigations.push(r.url())});
  // A failed non-bundle link must never turn into a recovery request.
  await page.evaluate(()=>{
    const link=document.createElement('link');
    link.rel='modulepreload';
    link.setAttribute('href','/api/monitor');
    const error=new Event('error');
    Object.defineProperty(error,'target',{value:link});
    window.dispatchEvent(error);
  });
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(page.locator('main.pi-today-home')).toBeVisible();
  expect(creates).toBe(1);
  expect(checks).toBe(0);
  expect(downloads).toBeGreaterThanOrEqual(2);
  expect(navigations).toHaveLength(1);
  expect(assets.length).toBeLessThanOrEqual(1);
  expect(assets.every(path=>dependency.test(path))).toBe(true);
});

test('a persistently unavailable workspace script stops after one reload and allows a manual retry',async({page})=>{
  let ready=false,creates=0,checks=0,loads=0;
  const scripts=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/spaces'&&r.method()==='POST')creates++;
    if(path==='/api/monitor'&&r.method()!=='GET')checks++;
    if(path==='/api/workspace-session'&&r.method()==='POST')loads++;
  });
  await page.route(url=>/\/research-app-[^/]+\.js$/.test(url.pathname),route=>{
    if(route.request().method()==='GET')scripts.push(ready);
    return ready?route.continue():route.fulfill({status:503,contentType:'text/plain',body:'temporary'});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('手动重试');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect.poll(()=>loads).toBe(2);
  const reload=page.getByRole('button',{name:'重新加载页面',exact:true});
  await expect(reload).toBeVisible();
  const destination=page.url();
  expect(destination).toMatch(/#today\?space=[0-9a-f-]+/);
  expect(creates).toBe(1);
  expect(checks).toBe(0);
  expect(scripts).toEqual([false,false]);
  ready=true;
  await reload.click();
  await expect(page.locator('main.pi-today-home')).toBeVisible();
  await expect(page).toHaveURL(destination);
  expect(creates).toBe(1);
  expect(checks).toBe(0);
  expect(loads).toBe(3);
  expect(scripts).toEqual([false,false,true]);
});

test('a tab that cannot use session storage for recovery leaves retry to the user',async({page})=>{
  let creates=0,loads=0,attempts=0;
  await page.addInitScript(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(String(key).startsWith('pi:chunk-recovery:'))throw new DOMException('Unavailable','SecurityError');
      return original.call(this,key,value);
    };
  });
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/spaces'&&r.method()==='POST')creates++;
    if(path==='/api/workspace-session'&&r.method()==='POST')loads++;
  });
  await page.route(url=>/\/research-app-[^/]+\.js$/.test(url.pathname),route=>{
    if(route.request().method()==='HEAD'||attempts++)return route.continue();
    return route.fulfill({status:404,contentType:'text/plain',body:'removed'});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('保留当前位置');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  const retry=page.getByRole('button',{name:'重新加载页面',exact:true});
  await expect(retry).toBeVisible();
  expect(creates).toBe(1);
  expect(loads).toBe(1);
  expect(attempts).toBe(1);
  await retry.click();
  await expect(page.locator('main.pi-today-home')).toBeVisible();
  expect(creates).toBe(1);
  expect(loads).toBe(2);
  expect(attempts).toBe(2);
});

test('an existing workspace initializes only once and keeps the selected location',async({page})=>{
  let identity=0;
  page.on('request',r=>{
    if(new URL(r.url()).pathname==='/api/workspace-session'&&r.method()==='POST')identity++;
  });
  await page.goto('/__acceptance/start');
  await expect(page.getByRole('button',{name:'比较选材',exact:true})).toBeVisible();
  expect(identity).toBe(1);
  await expect(page).toHaveURL(/#library\?.*space=acceptance-library/);
});

test('a missing panel keeps the loaded workspace usable and never reloads a page on the way out',async({page})=>{
  const loads=[],foreign=[];
  let fail=true,attempts=0;
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  page.on('request',request=>{
    const url=new URL(request.url());
    if(request.isNavigationRequest()&&request.frame()===page.mainFrame())loads.push(url.search);
    if(url.pathname.startsWith('/api/')&&url.searchParams.get('spaceId')==='acceptance-unavailable-space')foreign.push(url.pathname);
  });
  await page.route(url=>/\/research-entry[.-][^/]*\.css$/.test(url.pathname),route=>{
    if(route.request().method()!=='GET'||!fail)return route.continue();
    attempts++;
    return route.fulfill({status:503,contentType:'text/css',body:''});
  });
  await page.goto('/?test=panel#today?space=acceptance-library');
  const warning=page.getByRole('alert').filter({hasText:'这部分暂未载入'});
  await expect(warning.first()).toBeVisible();
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  if(await menu.isVisible())await menu.click();
  await expect(page.locator('.v2-space-switch')).toBeVisible();
  expect(attempts).toBeGreaterThan(0);
  expect(loads).toEqual(['?test=panel']);
  const guard=()=>page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('pi:chunk-recovery:')));
  expect(await guard()).toEqual([]);
  fail=false;
  await page.goto('/?test=next#today?space=acceptance-unavailable-space');
  await expect(page.getByRole('alert').filter({hasText:'当前工作区无法访问这个链接'})).toBeVisible();
  await expect(page.locator('main.v2-today,.v2-sidebar,.v2-topbar')).toHaveCount(0);
  expect(loads).toEqual(['?test=panel','?test=next']);
  expect(foreign).toEqual([]);
  expect(await guard()).toEqual([]);
});
