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
  await expect(dialog.locator('#pi-model-hint')).toContainText(en?'sends your key to your chosen provider':'密钥会经本站发给所选平台');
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

for(const en of [false,true]) test('a guest can set up a model directly from a research draft and return without submitting it '+(en?'EN':'ZH'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:680});
  await page.setExtraHTTPHeaders({'X-Acceptance-Credential':'none'});
  const attempted=[];
  await page.route(url=>['/api/research-map','/api/monitor','/api/model-settings','/signin-with-chatgpt'].includes(url.pathname),route=>{
    const req=route.request(),url=new URL(req.url());
    const design=url.pathname==='/api/research-map'&&req.method()==='POST'&&req.postDataJSON()?.action?.startsWith('design-');
    if(design||url.pathname==='/signin-with-chatgpt'||(url.pathname!=='/api/research-map'&&(req.method()!=='GET'||url.searchParams.has('verify')))){
      attempted.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('Draft');
  if(en)await page.getByRole('button',{name:'EN',exact:true}).click();
  await page.getByRole('button',{name:en?'Create & enter space':'创建并进入空间',exact:true}).click();
  await page.locator('.pi-first-scan').getByRole('button',{name:en?'Design your first research route':'设计第一条研究路线'}).click();
  const designer=page.getByRole('region',{name:en?'Design a research route':'设计研究路线',exact:true});
  const text=designer.getByRole('textbox').first();
  const note='Compare the convergence rates for block Krylov methods.';
  await text.fill(note);
  const setup=designer.getByRole('button',{name:en?'Set up a model to continue':'设置模型以继续',exact:true});
  await expect(setup).toBeEnabled();
  await expect(setup).toHaveAttribute('aria-haspopup','dialog');
  await setup.click();
  await expect(page.locator('.pi-model-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(setup).toBeFocused();
  await expect(text).toHaveValue(note);
  await page.reload();
  await expect(text).toHaveValue(note);
  await expect(setup).toBeEnabled();
  expect(await designer.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  expect(attempted).toEqual([]);
});

test('losing a model after entering the designer preserves the question and opens setup once',async({page})=>{
  let requests=0;
  await page.route(url=>url.pathname==='/api/research-map',route=>{
    const req=route.request();
    if(req.method()!=='POST'||req.postDataJSON()?.action!=='design-review')return route.continue();
    requests++;
    return route.fulfill({status:503,json:{error:'model_unconfigured'}});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('气候');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await page.locator('.pi-first-scan').getByRole('button',{name:'设计第一条研究路线'}).click();
  const designer=page.getByRole('region',{name:'设计研究路线',exact:true});
  const note='北半球过去一千年的夏季气温';
  const text=designer.getByRole('textbox').first();
  await text.fill(note);
  await designer.getByRole('button',{name:'帮我梳理方向'}).click();
  await expect(page.locator('.pi-model-panel')).toContainText('输入已保留');
  await page.keyboard.press('Escape');
  await expect(text).toHaveValue(note);
  await expect(designer.getByRole('button',{name:'设置模型以继续'})).toBeVisible();
  expect(requests).toBe(1);
});

for(const en of [false,true])test('model setup stays under the pointer as the automatic search preference arrives '+(en?'EN':'ZH'),async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:620});
 const gate=Promise.withResolvers(),seen=Promise.withResolvers(),writes=[];
 await page.setExtraHTTPHeaders({'X-Acceptance-Credential':'none'});
 await page.route(url=>['/api/model-settings','/api/monitor','/signin-with-chatgpt'].includes(url.pathname),async route=>{
   const r=route.request(),u=new URL(r.url());
   if(r.method()!=='GET'||u.searchParams.has('verify')||u.pathname==='/signin-with-chatgpt'){
     writes.push(u.pathname);return route.abort();
   }
   if(u.pathname==='/api/monitor'){
     seen.resolve();await gate.promise;
   }
   return route.continue();
 });
 try{
   await page.goto('/');
   await page.getByRole('textbox',{name:'空间名称'}).fill('Stable setup');
   if(en)await page.getByRole('button',{name:'EN',exact:true}).click();
   await page.getByRole('button',{name:en?'Create & enter space':'创建并进入空间',exact:true}).click();
   const panel=page.locator('.pi-first-scan');
   const entry=panel.getByRole('button',{name:en?'Set up a model':'设置扫描模型'});
   await expect(entry).toBeEnabled();
   await seen.promise;
   const positions=()=>panel.getByRole('button').evaluateAll(nodes=>nodes.map(b=>{
     const {x,y,width,height}=b.getBoundingClientRect();
     return [x,y,width,height].map(v=>Math.round(v));
   }));
   await expect(panel.getByText(en?'Automatic search is off.':'自动搜索已关闭。',{exact:false})).toBeHidden();
   const before=await positions();
   const [x,y,w,h]=before[0];
   await page.mouse.move(x+w/2,y+h/2);await page.mouse.down();
   gate.resolve();
   await expect(panel.getByText(en?'Automatic search is off.':'自动搜索已关闭。',{exact:false})).toBeVisible();
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
   const after=await positions();
   await page.mouse.up();
   const dialog=page.locator('.pi-model-panel');
   await expect.soft(dialog).toBeVisible({timeout:3500});
   if(await dialog.isVisible()){
     await page.keyboard.press("Escape");
     await expect(dialog).toHaveCount(0);
   }
   expect.soft(after).toEqual(before);
   await expect(entry).toBeFocused({timeout:3000});
   expect(writes).toEqual([]);
 }finally{gate.resolve()}
});

for(const en of [false,true])test('route entry works before optional styles and model status arrive '+(en?'EN':'ZH'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:620});
  const gate=Promise.withResolvers();
  const writes=[];
  await page.route(u=>/\/route-designer[^/]*\.css$/u.test(u.pathname)||['/api/model-settings','/api/monitor'].includes(u.pathname),
    async route=>{
      const req=route.request(),url=new URL(req.url());
      // The local Worker supplies a simulated model status over GET.
      if(req.method()!=='GET'){
        writes.push(url.pathname);
        return route.abort();
      }
      await gate.promise;
      return route.continue();
    });
  try{
    await page.route(/\.woff2?(?:\?|$)/u,async route=>{await gate.promise;return route.continue();});
    await page.goto('/',{waitUntil:"domcontentloaded"});
    await page.getByRole('textbox',{name:'空间名称'}).fill('First visit');
    if(en)await page.getByRole('button',{name:'EN',exact:true}).click();
    await page.getByRole('button',{name:en?'Create & enter space':'创建并进入空间',exact:true}).click();
    const panel=page.locator('.pi-first-scan');
    const routeButton=panel.getByRole('button',{name:en?'Design your first research route':'设计第一条研究路线'});
    await expect(routeButton).toBeVisible();
    const positions=()=>panel.getByRole('button').evaluateAll(buttons=>buttons.map(button=>{
      const {x,y,width,height}=button.getBoundingClientRect();
      return [x,y,width,height].map(v=>Math.round(v));
    }));
    const before=await positions();
    const [x,y,width,height]=before[1];
    await page.mouse.move(x+width/2,y+height/2);
    await page.mouse.down();
    gate.resolve();
    await expect(panel.getByRole('button',{name:en?'Start first scan':'开始首次扫描'})).toBeEnabled();
    await page.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))));
    const after=await positions();
    await page.mouse.up();
    expect.soft(Math.min(height,...before.map(area=>area[3]))).toBeGreaterThanOrEqual(44);
    expect.soft(after).toEqual(before);
    await expect(page.locator('.pi-designer textarea').first()).toBeVisible({timeout:5000});
    expect(writes).toEqual([]);
  }finally{gate.resolve()}
});
