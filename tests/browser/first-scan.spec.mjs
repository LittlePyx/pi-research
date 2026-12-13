import { test, expect } from '@playwright/test';

for (const en of [false,true]) test('hosted DeepSeek points guests to account access without initiating sign-in or a scan '+(en?'EN':'ZH'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:620});
  const writes=[];
  await page.route(url=>url.pathname==='/api/model-settings'||url.pathname==='/api/monitor',route=>{
    const req=route.request();
    if(req.method()!=='GET'||new URL(req.url()).searchParams.has('verify')){
      writes.push(req.method()+' '+new URL(req.url()).pathname);
      return route.abort();
    }
    return route.continue();
  });
  // Use the real guest path in the built Worker. Only the test preview normally
  // supplies a synthetic personal credential for the other browser fixtures.
  await page.setExtraHTTPHeaders({'X-Acceptance-Credential':'none'});
  const directory=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/spaces'&&r.request().method()==='GET');
  await page.goto('/');
  const session=await (await directory).json();
  expect(session.modelConfigured).toBe(false);
  expect(session.modelCredentialSource).toBeNull();
  await page.getByRole('textbox',{name:'空间名称'}).fill('DeepSeek entry');
  if(en)await page.getByRole('button',{name:'EN',exact:true}).click();
  await page.getByRole('button',{name:en?'Create & enter space':'创建并进入空间',exact:true}).click();
  const prompt=page.locator('.pi-first-scan');
  await expect(prompt).toContainText(/ChatGPT.*DeepSeek/);
  await prompt.getByRole('button',{name:en?'Set up a model':'设置扫描模型'}).click();
  const dialog=page.locator('.pi-model-panel');
  const connect=dialog.getByRole('button',{name:/ChatGPT.*DeepSeek/});
  await expect(connect).toBeInViewport();
  await expect(dialog).toContainText(en?'No personal key needed':'无需填写个人密钥');
  await expect(dialog.locator('#pi-model-hint')).toContainText(en?'may incur a charge':'可能产生费用');
  await expect(dialog.getByRole('combobox')).toHaveValue('deepseek');
  await expect(dialog.locator('#pi-model-key')).toHaveValue('');
  await expect(dialog.getByRole('button',{name:en?'Verify & save':'验证并保存'})).toBeDisabled();
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.route(url=>url.pathname==='/signin-with-chatgpt'||url.pathname==='/api/workspace-session',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname==='/signin-with-chatgpt'||(req.method()!=='GET'&&req.postDataJSON()?.action!=='initialize')){
      writes.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await connect.click();
  await expect(dialog).toHaveCount(0);
  const signIn=page.locator('.pi-workspace-access').getByRole('link',{name:en?'Sign in with ChatGPT':'登录 ChatGPT',exact:true});
  await expect(signIn).toHaveAttribute('href',/^\/signin-with-chatgpt\?/);
  await expect(signIn).toBeVisible();
  expect(writes).toEqual([]);
});

test('new visitors can verify their model, choose when to scan, and read the result without the creation notice', async ({page})=>{
  let connected=false, settings=0;
  const starts=[],otherWrites=[];
  const model=()=>({configured:connected,source:connected?'browser':null,provider:connected?'bailian-cn':null,
    model:'deepseek-v4.1-flash',browserStored:connected});
  await page.route(url=>url.pathname==='/api/model-settings',async route=>{
    if(route.request().method()==='POST'){
      expect(route.request().postDataJSON().provider).toBe('bailian-cn');connected=true;settings++;
    }
    await route.fulfill({json:model()});
  });
  await page.route(url=>url.pathname==='/api/spaces',async route=>{
    if(route.request().method()!=='GET')return route.continue();
    const r=await route.fetch({maxRetries:1}),data=await r.json();
    await route.fulfill({response:r,json:{...data,modelConfigured:connected,modelCredentialSource:connected?'browser':null}});
  });
  await page.route(url=>url.pathname==='/api/monitor',async route=>{
    const req=route.request();
    if(req.method()==='GET')return route.continue();
    const body=req.postDataJSON();
    if(req.method()!=='POST'||body.action!=='start'){otherWrites.push(req.method());return route.abort()}
    starts.push({id:body.spaceId,trigger:body.trigger});
    const endpoint=new URL(req.url());endpoint.search='?spaceId='+body.spaceId;
    const r=await page.request.get(endpoint.href,{maxRetries:1});
    const {monitor}=await r.json();
    expect(monitor.automation.userEnabled).toBe(false);
    await route.fulfill({json:{monitor:{...monitor,status:'ready',lastRunAt:new Date().toISOString(),
      scanJob:{id:'manual-first',status:'ready',checkpoint:'complete',recommendedCount:0,progress:100}}}});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('新访客第一次检索');
  await page.getByRole('textbox',{name:'研究方向'}).fill('测量恒星光谱的公开观测');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  const card=page.locator('.pi-first-scan');
  await expect(card).toContainText('自动搜索已关闭');
  await expect(page.locator('.pi-research-digest')).toBeVisible();
  await expect(page.getByText(/点击「扫描新文献」/)).toHaveCount(0);
  await expect(page.getByRole('button',{name:'设置扫描模型',exact:true})).toHaveCount(1);
  await expect.poll(()=>card.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
  await card.getByRole('button',{name:'设置扫描模型'}).click();
  await page.getByLabel('个人密钥的签发平台').selectOption('bailian-cn');
  await page.locator('#pi-model-key').fill('sk-isolated-browser-fake-0000000000');
  await page.getByRole('button',{name:'验证并保存',exact:true}).click();
  await expect.poll(()=>settings).toBe(1);
  await page.locator('.pi-model-panel').getByRole('button',{name:'关闭',exact:true}).click();
  const action=card.getByRole('button',{name:'开始首次扫描'});
  await expect(action).toBeEnabled();
  await expect(page.getByText(/点击「扫描新文献」/)).toHaveCount(0);
  await expect(page.getByRole('button',{name:'开始首次扫描',exact:true})).toHaveCount(1);
  expect(starts).toEqual([]);
  await action.click();
  await expect(card).toHaveCount(0);
  await expect.poll(()=>starts.length).toBe(1);
  await expect(page.getByRole('button',{name:'扫描新文献',exact:true})).toBeVisible();
  await expect(card).toHaveCount(0);
  expect(starts[0].trigger).toBe('manual');
  expect(otherWrites).toEqual([]);
});

test('exploring and returning before the first scan keeps the correct action without starting a job',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:780});
  const writes=[];
  let connected=false;
  await page.route(url=>url.pathname==='/api/monitor',route=>{
    if(route.request().method()==='GET')return route.continue();
    writes.push(route.request().method());
    return route.abort();
  });
  await page.route(url=>url.pathname==='/api/model-settings',route=>route.fulfill({
    json:{configured:connected,source:connected?'browser':null,provider:connected?'bailian-cn':null,
      model:'deepseek-v4.1-flash',browserStored:connected}
  }));
  await page.route(url=>url.pathname==='/api/spaces',async route=>{
    if(route.request().method()!=='GET')return route.continue();
    const r=await route.fetch({maxRetries:1}),data=await r.json();
    await route.fulfill({response:r,json:{...data,modelConfigured:connected,modelCredentialSource:connected?'browser':null}});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('稍后再来');
  await page.getByRole('textbox',{name:'研究方向'}).fill('研究暗弱恒星的观测光谱');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await page.getByRole('button',{name:'先逛逛',exact:true}).click();
  const prompt=page.locator('.pi-first-return');
  const setup=prompt.getByRole('button',{name:'设置扫描模型',exact:true});
  await expect(setup).toBeEnabled();
  await page.reload();
  await expect(page.locator('.pi-first-scan')).toHaveCount(0);
  await setup.click();
  await page.locator('.pi-model-panel').getByRole('button',{name:'关闭',exact:true}).click();
  await page.getByRole('button',{name:'EN',exact:true}).click();
  await expect(prompt.getByRole('button',{name:'Set up a model',exact:true})).toBeEnabled();
  connected=true;
  await page.reload();
  await expect(prompt.getByRole('button',{name:'Start first scan',exact:true})).toBeEnabled();
  await expect(page.getByText(/Choose Scan for papers/)).toHaveCount(0);
  expect(await prompt.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
  expect(writes).toEqual([]);
});
