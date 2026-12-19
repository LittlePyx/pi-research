import {test,expect} from '@playwright/test';

const name = page => page.getByRole('textbox',{name:'空间名称',exact:true});
const topic = page => page.getByRole('textbox',{name:/研究方向/});
const identity = '**/api/workspace-session';
const shell = /\/index-[^/]+\.js$/;

for (const late of [false,true]) test('slow identity allows local typing with '+(late?'delayed':'ready')+' shell, without enabling submission', async({page})=>{
  const access=Promise.withResolvers(),entry=Promise.withResolvers(),list=Promise.withResolvers();
  const seen=[],errors=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/api/'))seen.push(r.method()+' '+path);
  });
  page.on('pageerror',e=>errors.push(e.message));
  if(late) await page.route(shell, async r=>{await entry.promise;await r.continue()});
  await page.route(identity, async r=>{await access.promise;await r.continue()});
  await page.route('**/api/spaces', async r=>{
    if (r.request().method()!=='GET') return r.abort();
    await list.promise;await r.continue()
  });
  try {
    const req=page.waitForRequest(identity);
    const result=page.waitForResponse(identity);
    await page.goto('/',{waitUntil:'commit'});
    const started=await req;
    expect(started.headers()['x-pi-local-draft']).toBe('1');
    await expect(page.locator('#pi-first-draft')).toBeAttached();
    await expect(name(page)).toBeVisible({timeout:3500});
    await expect(page.locator('form, a[href^="/signin-with-chatgpt"]')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'带上文字重试'})).toHaveCount(0);
    await name(page).fill('示例研究');
    await name(page).press('Enter');
    await topic(page).fill('来自本页的测试文字');
    await topic(page).evaluate(n=>n.setSelectionRange(1,4));
    const first=await name(page).elementHandle(),second=await topic(page).elementHandle();
    expect(await page.evaluate(()=>[...document.querySelectorAll('input,textarea')].every(f=>f.form===null))).toBe(true);
    expect(seen).toEqual(['POST /api/workspace-session']);
    if(late) {
      entry.resolve();
      await page.waitForFunction(()=>window.__piStartupClaimed===true);
    }
    await expect(topic(page)).toBeFocused();
    access.resolve();
    const verified=await result;
    expect((await verified.json()).draftCheck).toMatch(/^[a-f0-9]{32}\.[a-f0-9]{64}$/);
    await expect(page.locator('#pi-create-space')).toBeAttached();
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeDisabled();
    await expect(topic(page)).toBeFocused();
    list.resolve();
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    await expect(name(page)).toHaveValue('示例研究');
    await expect(topic(page)).toHaveValue('来自本页的测试文字');
    expect(await first.evaluate(n=>n.isConnected)).toBe(true);
    expect(await second.evaluate(n=>[n.isConnected,n===document.activeElement,n.selectionStart,n.selectionEnd])).toEqual([true,true,1,4]);
    expect(seen).toEqual(['POST /api/workspace-session','GET /api/spaces']);
    expect(errors).toEqual([]);
  } finally {access.resolve();entry.resolve();list.resolve()}
});

test('a returning browser cannot retry the old identity after switching workspace in the backoff',async({page})=>{
  const first=Promise.withResolvers();
  let checks=0,lists=0;
  await page.addInitScript(()=>{
    localStorage.setItem('pi-anonymous-workspace','returning-guest-browser-id');
    localStorage.setItem('pi-active-space','first-space');
  });
  await page.route(identity,async route=>{
    checks++;
    if(checks===1)await first.promise;
    await route.abort().catch(()=>{});
  });
  await page.route('**/api/spaces',route=>{lists++;return route.abort()});
  try {
    await page.goto('/',{waitUntil:'commit'});
    const retry=page.getByRole('button',{name:'重新核对身份',exact:true});
    await expect(retry).toBeVisible({timeout:7200});
    await retry.evaluate(button=>{
      button.click();
      localStorage.setItem('pi-anonymous-workspace','replacement-guest-browser-id');
    });
    await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible({timeout:2500});
    expect([checks,lists]).toEqual([1,0]);
  }finally{first.resolve()}
});

for(const finish of ['manual','settled','changed'])test('stalled access keeps this draft on '+finish+' recovery',async({page})=>{
 const held=Promise.withResolvers(),seen=[],errors=[];
 const checking=page.getByRole('button',{name:'重新核对身份',exact:true});
 let loads=0;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{
  const path=new URL(req.url()).pathname;
  if(req.isNavigationRequest())loads++;
  if(path.startsWith('/api/'))seen.push([req.method(),path,req.postData()||'']);
 });
 await page.route(identity,async route=>{
  if(seen.filter(x=>x[1]==='/api/workspace-session').length===1){
   await held.promise;
   if(finish==='manual')return route.abort().catch(()=>{});
  }
  if(finish==='changed')return route.fulfill({json:{mode:'account',signedIn:true,linked:true,spaceCount:1}});
  return route.continue();
 });
 try{
  await page.goto('/',{waitUntil:'commit'});
  await name(page).fill('本页试填空间');
  await topic(page).fill('正在等候的研究方向');
  await topic(page).evaluate(n=>{window.waitingTopic=n;n.setSelectionRange(2,5)});
  await expect(checking).toBeVisible({timeout:7500});
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'刷新页面'})).toHaveCount(0);
  await expect(topic(page)).toBeFocused();
  expect(seen.map(x=>x[1])).toEqual(['/api/workspace-session']);
  const handle=await checking.elementHandle();
  if(finish==='settled')held.resolve();
  else if(finish==='changed'){
   await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','different-guest-local-identifier'));
   await checking.click();
   await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible();
   await expect(page.locator('input,textarea,form')).toHaveCount(0);
   expect(seen).toHaveLength(1);
   return;
  }else{
   await checking.click();
   await handle.evaluate(b=>b.click());
  }
  await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
  if(finish==='settled')await handle.evaluate(b=>b.click());
  await expect(checking).toHaveCount(0);
  await expect(name(page)).toHaveValue('本页试填空间');
  await expect(topic(page)).toHaveValue('正在等候的研究方向');
  expect(await topic(page).evaluate(n=>[window.waitingTopic===n,n.selectionStart,n.selectionEnd])).toEqual([true,2,5]);
  expect(seen.map(x=>x.slice(0,2))).toEqual([
   ['POST','/api/workspace-session'],...(finish==='manual'?[['POST','/api/workspace-session']]:[]),['GET','/api/spaces']
  ]);
  expect(JSON.stringify(seen)).not.toMatch(/本页试填空间|正在等候的研究方向/);
  if(finish==='manual')expect(JSON.parse(seen[1][2])).toEqual(JSON.parse(seen[0][2]));
  expect(loads).toBe(1);
  expect(errors).toEqual([]);
 }finally{held.resolve()}
});

async function pending(page,confirm){
  const hold=Promise.withResolvers();
  const seen=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/api/'))seen.push(r.method()+' '+path);
  });
  await page.route(identity,async r=>{await hold.promise;await confirm(r)});
  const request=page.waitForRequest(identity);
  await page.goto('/',{waitUntil:'commit'});
  await request;
  return {release:hold.resolve,seen};
}

for (const change of ['cookie','storage','account','locked','missing']) test('an unverified draft cannot follow a change in '+change,async({page})=>{
  const guest={mode:'browser',signedIn:false,spaceCount:0,linked:false,differentWorkspace:false};
  const {release,seen}=await pending(page,async r=>{
    if (change==='storage'||change==='cookie') return r.continue();
    await r.fulfill({json:change==='account'?{...guest,mode:'account',signedIn:true,linked:true}:
      change==='locked'?{...guest,mode:'locked'}:guest});
  });
  try {
    await name(page).fill('页面内的试写');
    await page.waitForFunction(()=>window.__piStartupClaimed===true);
    if (change==='cookie') {
      await page.context().addCookies([{name:'pi_anonymous_workspace',value:'a-different-browser-identity',url:page.url(),httpOnly:true}]);
    }
    if (change==='storage') {
      await page.evaluate(()=>{
        localStorage.setItem('pi-anonymous-workspace','another-browser-credential');
        window.dispatchEvent(new StorageEvent('storage',{key:'pi-anonymous-workspace'}));
      });
    }
    release();
    await expect(page.getByRole('heading',{name:'浏览器中的工作区已变化'})).toBeVisible();
    await expect(page.locator('input, textarea, form')).toHaveCount(0);
    expect(seen).toEqual(['POST /api/workspace-session']);
  } finally {release()}
});

test('a failed check retries in this page without posting the draft or starting over',async({page})=>{
  let disconnected=true;
  let loads=0;
  page.on('request',req=>{if(req.isNavigationRequest())loads++});
  const {release,seen}=await pending(page,async r=>disconnected?r.abort('internetdisconnected'):r.continue());
  try {
    await name(page).fill('断网前');
    await topic(page).fill('连接恢复后再核对');
    release();
    const retry=page.getByRole('button',{name:'重新核对空间'});
    await expect(retry).toBeVisible();
    await expect(name(page)).toHaveValue('断网前');
    await expect(page.locator('form')).toHaveCount(0);
    await name(page).fill('离线时也能修改');
    expect(seen.every(x=>x==='POST /api/workspace-session')).toBe(true);
    disconnected=false;
    await retry.click();
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    await expect(name(page)).toHaveValue('离线时也能修改');
    await expect(topic(page)).toHaveValue('连接恢复后再核对');
    expect(loads).toBe(1);
    expect(seen.slice(-2)).toEqual(['POST /api/workspace-session','GET /api/spaces']);
  } finally {release()}
});

for (const blocked of ['hidden cookie','local identity','exit','query','no hint']) test('wait for verification when the visit has '+blocked,async({page,baseURL})=>{
  if (blocked==='hidden cookie') await page.context().addCookies([{url:baseURL,name:'pi_anonymous_workspace',value:'old-browser-access-credential',httpOnly:true}]);
  if (blocked==='local identity') await page.addInitScript(()=>localStorage.setItem('pi-anonymous-workspace','original-browser-workspace-12345'));
  if (blocked==='exit') await page.addInitScript(()=>localStorage.setItem('pi-workspace-exit','signed-out'));
  if (blocked==='no hint') await page.route(baseURL+'/',async r=>{
    const res=await r.fetch(),headers=res.headers();
    delete headers['server-timing'];
    await r.fulfill({response:res,headers});
  });
  const hold=Promise.withResolvers();
  await page.route(identity,async r=>{await hold.promise;await r.continue()});
  try {
    const request=page.waitForRequest(identity);
    await page.goto(blocked==='query'?'/?lang=en':'/',{waitUntil:'commit'});
    const req=await request;
    expect(req.headers()['x-pi-local-draft']).not.toBe('1');
    await page.waitForTimeout(1200);
    await expect(name(page)).toHaveCount(0);
    await expect(page.locator('form')).toHaveCount(0);
  } finally {hold.resolve()}
});

for(const reason of ["missing","locked","account"])test("a local draft rejected before hydration stays closed for "+reason,async({page})=>{
  const shellRelease=Promise.withResolvers(),arrived=Promise.withResolvers();
  await page.route(shell,async r=>{
    await shellRelease.promise;
    await r.continue().catch(()=>{});
    arrived.resolve();
  });
  const guest={mode:"browser",signedIn:false,spaceCount:0,linked:false,differentWorkspace:false};
  const user=reason==="locked"?{...guest,mode:"locked"}:reason==="account"?{...guest,mode:"account",signedIn:true}:guest;
  const {release,seen}=await pending(page,r=>r.fulfill({json:user}));
  const retry=page.getByRole("link",{name:"重新核对工作区",exact:true});
  try{
    await name(page).fill("本页未提交的名称");
    await topic(page).fill("本页未提交的内容");
    expect(await page.evaluate(()=>window.__piStartupClaimed)).toBeFalsy();
    release();
    await expect(retry).toBeVisible({timeout:3500});
    await expect(retry).toHaveAttribute("href","/");
    await expect(page.getByRole("alert")).toContainText("未提交");
    await expect(page.locator("#pi-first-draft")).toBeHidden();
    expect(await page.locator("#pi-first-draft input,#pi-first-draft textarea").evaluateAll(xs=>xs.map(x=>x.value))).toEqual(["",""]);
    expect(seen).toEqual(["POST /api/workspace-session"]);
  }finally{release();shellRelease.resolve()}
  await arrived.promise;
  await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
  await expect(page.locator("input,textarea,form")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"重新载入",exact:true})).toBeVisible();
  expect(seen).toEqual(["POST /api/workspace-session"]);
});
