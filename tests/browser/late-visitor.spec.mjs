import {test,expect} from '@playwright/test';

for (const phase of ['directory','creation']) test('a late browser cookie change before '+phase+' cannot receive the previous draft',async({page})=>{
  const access=Promise.withResolvers(),list=Promise.withResolvers();
  const requests=[];
  const change=()=>page.context().addCookies([{url:page.url(),name:'pi_anonymous_workspace',value:'second-local-visitor-for-qa',httpOnly:true,sameSite:'Strict'}]);
  page.on('response',r=>{
    if (new URL(r.url()).pathname==='/api/spaces')requests.push([r.request().method(),r.status()]);
  });
  await page.route('**/api/workspace-session',async r=>{await access.promise;await r.continue()});
  // Hold the call before the browser attaches any cookies.
  await page.exposeFunction('waitForList',()=>list.promise);
  await page.addInitScript(()=>{
    const send=window.fetch;
    window.fetch=async(url,...rest)=>{
      if(url==='/api/spaces')await window.waitForList();
      return send.call(window,url,...rest);
    };
  });
  try {
    await page.goto('/',{waitUntil:'commit'});
    await page.getByRole('textbox',{name:'空间名称'}).fill('临时空间'+phase);
    await page.getByRole('textbox',{name:/研究方向/}).fill('这段测试文字只属于第一个空访客');
    access.resolve();
    const create=page.locator('#pi-create-space button[type=submit]');
    await expect(create).toBeDisabled();
    if(phase==='directory')await change();
    list.resolve();
    if(phase==='creation'){
      await expect(create).toBeEnabled();
      await change();
      const result=page.waitForResponse(r=>r.url().endsWith('/api/spaces')&&r.request().method()==='POST');
      await create.click();
      await result;
    }else {
      await expect.poll(()=>requests.length).toBeGreaterThan(0);
    }
    const stored=await page.request.get('/api/spaces');
    expect(stored.status()).toBe(200);
    const data=await stored.json();
    console.log('changed before '+phase,requests,'new owner space count',data.spaces.length);
    expect(data.spaces.filter(s=>s.name==='临时空间'+phase)).toEqual([]);
    expect(requests[requests.length-1][1]).toBe(412);
    await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible();
    await expect(page.locator('input,textarea,form')).toHaveCount(0);
  }finally{access.resolve();list.resolve()}
});

for(const scenario of ['success','lost response','changed after save','changed before retry'])test('verified first creation handles '+scenario+' with one owner',async({page})=>{
  const expected='专用测试空间'+scenario;
  const other=()=>page.context().addCookies([{url:page.url(),name:'pi_anonymous_workspace',
    value:'different-local-visitor-for-retry',httpOnly:true,sameSite:'Strict'}]);
  const posts=[],gets=[];
  let hold=scenario==='changed before retry';
  await page.route('**/api/spaces',async r=>{
    const req=r.request();
    const check=req.headers()['x-pi-draft-check'];
    if(req.method()==='GET'){
      gets.push(!!check);
      if(hold)return r.fulfill({status:503,json:{error:'offline'}});
      return r.continue();
    }
    const saved=await r.fetch();
    posts.push([!!check,saved.status()]);
    if(scenario==='changed after save')await other();
    if(scenario==='success')return r.fulfill({response:saved});
    return r.abort('failed');
  });
  await page.goto('/',{waitUntil:'commit'});
  const form=page.getByRole('textbox',{name:'空间名称'});
  await form.fill(expected);
  if(hold){
    const retry=page.getByRole('button',{name:'重新核对空间'});
    await expect(retry).toBeVisible();
    await other();
    hold=false;
    await retry.click();
  }else{
    await page.locator('#pi-create-space button[type=submit]').click();
  }
  if(scenario.startsWith('changed')){
    await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
  }else{
    await expect(page).toHaveURL(/#.*today/);
  }
  expect(posts).toEqual(scenario==='changed before retry'?[]:[[true,201]]);
  expect(gets[0]).toBe(true);
  if(scenario==='changed after save'||scenario==='lost response')expect(gets[1]).toBe(true);
  const stored=await page.request.get('/api/spaces');
  expect(stored.status()).toBe(200);
  const data=await stored.json();
  expect(data.spaces.filter(s=>s.name===expected)).toHaveLength(scenario.startsWith('changed')?0:1);
});

test('a temporary refusal while creating keeps both fields for the same verified guest',async({page})=>{
  let writes=0;
  const checks=[];
  await page.route('**/api/spaces',async route=>{
    const req=route.request();
    checks.push(req.headers()['x-pi-draft-check']);
    if(req.method()==='POST'&&++writes===1)return route.fulfill({status:403,json:{error:'unavailable'}});
    return route.continue();
  });
  await page.goto('/');
  const name=page.getByRole('textbox',{name:'空间名称'});
  const topic=page.getByRole('textbox',{name:/研究方向/});
  const create=page.locator('#pi-create-space button[type=submit]');
  await name.fill('拒绝后的重试');
  await topic.fill('仅保留在当前访客');
  await create.click();
  await expect(page.getByRole('alert')).toContainText('填写内容已保留');
  await expect(name).toHaveValue('拒绝后的重试');
  await expect(topic).toHaveValue('仅保留在当前访客');
  expect(writes).toBe(1);
  await create.click();
  await expect(page).toHaveURL(/#.*today/);
  expect(writes).toBe(2);
  expect(checks[0]).toBeTruthy();
  expect(checks.slice(0,4)).toEqual(Array(4).fill(checks[0]));
  const data=await (await page.request.get('/api/spaces')).json();
  expect(data.spaces.filter(s=>s.name==='拒绝后的重试')).toHaveLength(1);
});

test('a locked workspace closes the previously editable form without a write',async({page})=>{
  const release=Promise.withResolvers();
  let writes=0;
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET')writes++;
    await release.promise;
    return r.fulfill({status:401,json:{code:'workspace_locked'}});
  });
  try{
    await page.goto('/');
    await page.getByRole('textbox',{name:'空间名称'}).fill('不应提交');
    release.resolve();
    await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible();
    await expect(page.locator('form,input,textarea')).toHaveCount(0);
    expect(writes).toBe(0);
  }finally{release.resolve()}
});
