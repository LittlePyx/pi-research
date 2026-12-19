import {expect, test} from '@playwright/test';

const entry=/\/research-entry-[^/]+\.js$/;
const style=/\/research-entry\.[\w-]+\.css$/;
const home='1ed5574a-afdd-4be1-b282-f7a434247f31';

// Keep the rest of the browser timings real, and vary the capacity signal
// without making a local socket's exact throughput part of the assertion.
async function boot(page,scenario,space=home){
  await page.addInitScript(({scenario,home})=>{
    localStorage.setItem('pi-active-space',home);
    if(!localStorage.getItem('pi-anonymous-workspace'))localStorage.setItem('pi-anonymous-workspace','0123456789abcdef0123456789abcdef');
    const native=performance.getEntriesByType.bind(performance);
    performance.getEntriesByType=kind=>{
      const list=native(kind);
      if(kind!=='resource')return list;
      return list.map(item=>{
        if(!item.name.endsWith('.js'))return item;
        return {name:item.name,entryType:kind,decodedBodySize:42000,responseStatus:200,
          transferSize:scenario==='cache'?0:16500,encodedBodySize:16000,
          responseStart:20,responseEnd:scenario==='slow'?520:25};
      });
    };
    Object.defineProperty(navigator,'connection',{configurable:true,
      value:{saveData:scenario==='save',effectiveType:scenario==='3g'?'3g':'4g'}});
  },{scenario,home:space});
  await page.route(/\/index-[^/]+\.js$/,async r=>{
    await new Promise(resolve=>setTimeout(resolve,870));
    await r.continue().catch(()=>{});
  });
}

test('a new browser can read a sample as soon as the public heading is painted',async({page,context})=>{
  const gate=Promise.withResolvers();
  await page.route('**/api/workspace-session',async r=>{await gate.promise;await r.continue()});
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(page.locator('.pi-welcome-heading h1')).toBeVisible();
    const sample=page.locator('a[href="/demo/brief"]');
    await expect(sample).toBeVisible({timeout:1200});
    await expect(page.locator('form,input:visible,textarea:visible')).toHaveCount(0);
    const [opened]=await Promise.all([context.waitForEvent('page'),sample.click()]);
    await expect(opened.getByRole('heading',{name:/固态电池里的锂枝晶/})).toBeVisible();
    await opened.close();
  }finally{gate.resolve()}
  await expect(page.getByRole('button',{name:'恢复工作区'})).toBeEnabled();
});

for(const step of ['directory','program','drag']){
  test('a press on the public link survives the return transition, '+step,async({page:setup,browser,baseURL,isMobile})=>{
    await setup.goto('/');
    await setup.getByRole('textbox',{name:'空间名称',exact:true}).fill('链接检查');
    await setup.getByRole('button',{name:'创建并进入空间',exact:true}).click();
    await expect(setup.locator('.pi-first-scan')).toBeVisible();
    // Keep the identity but not the module cache from the creation page.
    const storageState=await setup.context().storageState();
    await setup.close();
    const page=await browser.newPage({baseURL,storageState,isMobile,hasTouch:isMobile,serviceWorkers:'block',
      viewport:isMobile?{width:320,height:760}:{width:1280,height:920}});
    const context=page.context();
    const gate=Promise.withResolvers();
    let blocked=false,arrived=false;
    const match=step==='program'?/\/research-app-[^/]+\.js$/:/\/api\/spaces$/;
    await page.route(match,async route=>{
      blocked=true;
      await gate.promise;
      await route.continue();
    });
    page.on('requestfinished',r=>{if(match.test(r.url()))arrived=true});
    try{
      await page.goto('/',{waitUntil:'commit'});
      await expect.poll(()=>blocked,{timeout:8000}).toBe(true);
      if(step==='program'){
        await expect(page.getByRole('heading',{name:'正在打开研究空间'})).toBeVisible();
      }
      const link=page.locator('a[href="/demo/brief"]');
      await expect(link).toBeVisible();
      const start=await link.elementHandle();
      const r=await start.boundingBox();
      const x=r.x+r.width/2,y=r.y+r.height/2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      gate.resolve();
      await expect.poll(()=>arrived,{timeout:8000}).toBe(true);
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      expect(await start.evaluate((el,{x,y})=>el.isConnected&&el.contains(document.elementFromPoint(x,y)),{x,y})).toBe(true);
      if(step==='drag'){
        await page.mouse.move(5,5,{steps:5});
        await page.mouse.up();
      }else{
        const [opened]=await Promise.all([context.waitForEvent('page'),page.mouse.up()]);
        await expect(opened).toHaveURL(/\/demo\/brief$/);
        await expect(opened.getByRole('heading',{name:/固态电池里的锂枝晶/})).toBeVisible();
        await opened.close();
      }
      await expect(page.locator('.pi-first-return')).toBeVisible();
      await expect(page.locator('.v2-space-switch').first()).toHaveAttribute('title',/链接检查/);
      expect(context.pages()).toHaveLength(1);
    }finally{gate.resolve();await page.close()}
  });
}

for(const scenario of ['long','cache','slow','3g','save','paper']){
  test('a long return respects access and available bandwidth for Today, '+scenario,async({page})=>{
    await boot(page,scenario);
    const api=[],files=[],wait=Promise.withResolvers();
    page.on('request',request=>{
      const path=new URL(request.url()).pathname;
      if(path.startsWith('/api/'))api.push(path);
      if(entry.test(path)||style.test(path))files.push(path);
    });
    await page.route('**/api/workspace-session',async r=>{
      await wait.promise;
      await r.fulfill({status:403,json:{error:'unavailable'}});
    });
    try{
      await page.goto(scenario==='paper'?'/#paper-detail?space='+home+'&paper=one':'/');
      await expect.poll(()=>api.length).toBe(1);
      if(scenario==='long')await expect.poll(()=>files.length).toBe(2);
      await expect(page.locator('.pi-workspace')).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
    }finally{wait.resolve()}
    await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
    expect(api).toEqual(['/api/workspace-session']);
    expect(files.filter(f=>entry.test(f))).toHaveLength(scenario==='long'?1:0);
    expect(files.filter(f=>style.test(f))).toHaveLength(scenario==='long'?1:0);
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
  });
}

for(const broken of [false,true])test('a '+(broken?'failed':'delayed')+' Today style is shared on return',async({page:setup,browser,isMobile,baseURL})=>{
  await setup.goto('/');
  await setup.getByRole('textbox',{name:'空间名称',exact:true}).fill('回访研究');
  await setup.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(setup.locator('.pi-first-scan')).toBeVisible();
  const space=await setup.evaluate(()=>localStorage.getItem('pi-active-space'));
  expect(space).toMatch(/^[0-9a-f-]{36}$/i);
  // Keep the new document's reads separate from any last requests in
  // the first one. Simulate reopening with only the browser state.
  const storageState=await setup.context().storageState();
  await setup.close();
  const page=await browser.newPage({baseURL,storageState,isMobile,hasTouch:isMobile,serviceWorkers:'block',
    viewport:isMobile?{width:320,height:760}:{width:1280,height:920}});
  try{await checkReturn(page,space,broken)}finally{await page.close()}
});

async function checkReturn(page,space,broken){
  await boot(page,'long',space);
  const access=Promise.withResolvers(),css=Promise.withResolvers();
  let scripts=0,styles=0,docs=0;
  const api=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())docs++;
    if(entry.test(path))scripts++;
    if(docs&&path.startsWith('/api/'))api.push(r.method()+' '+path);
  });
  await page.route('**/api/spaces',async r=>{
    await access.promise;
    await r.continue();
  });
  await page.route(style,async r=>{
    styles++;
    await css.promise;
    if(broken&&styles===1)return r.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
    await r.continue();
  });
  const add=page.locator('.pi-first-return').getByRole('button',{name:'添加已有论文',exact:true});
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect.poll(()=>styles).toBe(1);
    await expect.poll(()=>scripts).toBe(1);
    await expect.poll(()=>api).toContain('GET /api/spaces');
    expect(api).toEqual(['POST /api/workspace-session','GET /api/spaces']);
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
    access.resolve();
    await expect(page.locator('.v2-space-switch').first()).toHaveAttribute('title','回访研究');
    await expect(add).toHaveCount(0);
    expect(scripts).toBe(1);
  }finally{access.resolve();css.resolve()}
  if(broken){
    const warning=page.getByRole('alert').filter({hasText:'这部分暂未载入'});
    await expect(warning).toBeVisible();
    expect(docs).toBe(1);
    await warning.getByRole('button',{name:'重新加载页面'}).click();
  }
  await expect(add).toBeVisible();
  await add.click();
  const input=page.locator('.pi-library-add').getByRole('textbox');
  await expect(input).toBeFocused();
  await input.pressSequentially('2201.03980');
  await expect(input).toHaveValue('2201.03980');
  await expect(input).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  expect([styles,scripts,docs]).toEqual(broken?[2,2,2]:[1,1,1]);
  expect(api).not.toContain('POST /api/spaces');
  expect(api).not.toContain('POST /api/monitor');
}

const token='0123456789abcdef0123456789abcdef';
for(const verdict of ['empty','locked','changed','denied']){
  test('a slow app only reuses the same browser check on return, '+verdict,async({page})=>{
    await page.addInitScript(({space,token})=>{
      localStorage.setItem('pi-anonymous-workspace',token);
      localStorage.setItem('pi-active-space',space);
    },{space:home,token});
    const api=[],ids=[];
    const hold=Promise.withResolvers();
    await page.route(/\/index-[^/]+\.js$/,async r=>{await hold.promise;await r.continue().catch(()=>{})});
    await page.route('**/api/**',r=>{
      const p=new URL(r.request().url()).pathname;
      api.push(p);
      if(p==='/api/workspace-session'){
        const body=r.request().postDataJSON();
        expect(body.action).toBe('initialize');
        ids.push(body.legacyWorkspaceId);
        if(verdict==='denied'||ids.length>1)return r.fulfill({status:403,json:{error:'unavailable'}});
        return r.fulfill({json:{mode:verdict==='locked'?'locked':'browser',spaceCount:0,signedIn:false,
          accountLabel:null,linked:false,differentWorkspace:false,accountAvailable:true}});
      }
      if(p==='/api/spaces'&&r.request().method()==='GET')
        return r.fulfill({json:{spaces:[],deletedSpaces:[],deletionAvailable:true,modelConfigured:false}});
      return r.abort();
    });
    try{
      await page.goto('/',{waitUntil:'commit'});
      await expect.poll(()=>ids.length).toBe(1);
      expect(ids).toEqual([token]);
      expect(await page.evaluate(()=>window.__piFirstVisit?.active())).toBe(false);
      await expect(page.locator('#pi-first-draft')).toBeHidden();
      await expect(page.getByRole('textbox')).toHaveCount(0);
      if(verdict==='changed')await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','browser-changed-while-waiting'));
      expect(api).toEqual(['/api/workspace-session']);
    }finally{hold.resolve()}
    if(verdict==='empty')await expect(page.getByRole('textbox',{name:'空间名称',exact:true})).toBeEditable();
    else if(verdict==='locked')await expect(page.locator('.pi-welcome-card')).toBeVisible();
    else await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
    expect(await page.evaluate(()=>Boolean(window.__piFirstVisit))).toBe(false);
    const calls=verdict==='changed'?[token,'browser-changed-while-waiting']:[token];
    expect(ids).toEqual(calls);
    expect(api).toEqual([...calls.map(()=>'/api/workspace-session'),...(verdict==='empty'?['/api/spaces']:[])]);
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
  });
}

for(const why of ['link','recover','partial','exit','view','out','stream','metered','3g','narrow']){
  test('a return waits for app startup on '+why,async({page})=>{
    const calls=[];
    await page.route('**/api/workspace-session',r=>{
      calls.push(r.request().method());
      return r.fulfill({status:403,json:{error:'denied'}});
    });
    const paths=[];
    page.on('request',r=>{const p=new URL(r.url()).pathname;if(p.startsWith('/api/'))paths.push(p)});
    await page.addInitScript(({home,token,why})=>{
      if(location.pathname!=='/')return;
      localStorage.setItem('pi-active-space',why==='partial'?'not-a-real-space':home);
      localStorage.setItem('pi-anonymous-workspace',token);
      if(why==='stream'){
        const entries=performance.getEntriesByType.bind(performance);
        performance.getEntriesByType=kind=>kind==='navigation'?[{responseStart:125,responseEnd:0}]:entries(kind);
      }
      if(['metered','3g','narrow'].includes(why))Object.defineProperty(navigator,'connection',{configurable:true,
        value:{downlink:why==='narrow'?1:10,saveData:why==='metered',effectiveType:why==='3g'?'3g':'4g'}});
      if(why==='exit')localStorage.setItem('pi-workspace-exit','logged-out');
      if(why==='view')document.cookie='pi_workspace_view=other; Path=/; SameSite=Lax';
      if(why==='out')document.cookie='pi_workspace_signed_out=1; Path=/; SameSite=Lax';
    },{home,token,why});
    const gate=Promise.withResolvers();
    const hold=async r=>{await gate.promise;await r.continue().catch(()=>{})};
    await page.route(/\/index-[^/]+\.js$/,hold);
    try{
      await page.goto(why==='link'?'/#today?space='+home:why==='recover'?'/?workspace-access=1':'/',{waitUntil:'commit'});
      await expect(page.locator('.pi-workspace-welcome')).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>performance.getEntriesByType('resource')
        .some(r=>r.name.includes('/rolldown-runtime-')))).toBe(true);
      expect(calls).toHaveLength(0);
      expect(await page.evaluate(()=>Boolean(window.__piFirstVisit))).toBe(false);
    }finally{gate.resolve()}
    if(why==='out'){
      await expect(page).toHaveURL(/\/signed-out$/);
      await expect(page.locator('.pi-exit-card')).toBeVisible();
      expect(paths).toEqual([]);
      expect(calls).toEqual([]);
    }else{
      await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
      expect(calls).toEqual(['POST']);
    }
    await expect(page.getByRole('textbox')).toHaveCount(0);
  });
}
