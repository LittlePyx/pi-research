import {expect, test} from '@playwright/test';
import {emptyBrowserSession} from './empty-browser.mjs';

const script = /\/index-[^/]+\.js$/;
const name = page => page.getByRole('textbox',{name:'空间名称',exact:true});
const topic = page => page.getByRole('textbox',{name:/研究方向/});
const guest = {mode:'browser',signedIn:false,spaceCount:0,linked:false,differentWorkspace:false};

async function stall(page, fail = false) {
  const hold = Promise.withResolvers();
  await page.route(script, async route => {
    await hold.promise;
    if (fail) await route.abort('failed'); else await route.continue();
  });
  return hold.resolve;
}

test('empty guest can start a draft after one short pause, before a late entry loads',async({page})=>{
  const release=await stall(page);
  const start=new Date('2026-02-12T12:00:00.000Z');
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+1000));
  const seen=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/api/')) seen.push(r.method()+' '+path);
  });
  try{
    const ready=page.waitForResponse(r=>r.url().endsWith('/api/workspace-session'));
    await page.goto('/',{waitUntil:'commit'});
    expect((await ready).ok()).toBe(true);
    await page.clock.runFor(400);
    await expect(name(page)).toBeVisible({timeout:2000});
    await expect(page.locator('form')).toHaveCount(0);
    expect(seen).toEqual(['POST /api/workspace-session']);
  }finally{
    release();
    await page.clock.resume();
  }
  await expect(name(page)).toBeVisible();
  await expect.poll(()=>seen.length).toBe(2);
  expect(seen).toEqual(['POST /api/workspace-session','GET /api/spaces']);
});

test('a confirmed new guest can type locally before the entry module and retain selection through hydration',async({page})=>{
  const release=await stall(page);
  const requests=[],errors=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path.startsWith('/api/'))requests.push(r.method()+' '+path);
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/hydration|hydrated|Minified React/.test(m.text()))errors.push(m.text())});
  const spaces=Promise.withResolvers();
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET')return r.abort();
    await spaces.promise;
    await r.fulfill({json:{spaces:[]}});
  });
  let first,second,position;
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(name(page)).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
    await expect(page.getByText('登录 ChatGPT')).toHaveCount(0);
    await expect(page.getByText(/内容只保留在本页/)).toBeVisible();
    await name(page).fill('首次观测');
    await name(page).press('Enter');
    await topic(page).fill('红外观测和光谱');
    first=await name(page).elementHandle();second=await topic(page).elementHandle();
    await second.evaluate(el=>{
      el.setSelectionRange(2,4);
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:'观测'}));
    });
    position=await second.evaluate(el=>el.getBoundingClientRect().top+scrollY);
    expect(await first.evaluate(el=>el.form===null)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    expect(requests).toEqual(['POST /api/workspace-session']);
    release();
    await expect(page.locator('#pi-create-space button')).toBeDisabled();
    expect(await second.evaluate(el=>[el.isConnected,document.activeElement===el,el.selectionStart,el.selectionEnd])).toEqual([true,true,2,4]);
    const after=await second.evaluate(el=>el.getBoundingClientRect().top+scrollY);
    expect(Math.abs(after-position)).toBeLessThanOrEqual(3);
    await second.evaluate(el=>el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'观测'})));
    await page.keyboard.insertText('测量');
    await name(page).press('Enter');
    expect(requests).toEqual(['POST /api/workspace-session','GET /api/spaces']);
    await topic(page).focus();
  }finally{release();spaces.resolve()}
  await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
  await expect(topic(page)).toBeFocused();
  await expect(topic(page)).toHaveValue('红外测量和光谱');
  await expect(name(page)).toHaveValue('首次观测');
  expect(await first.evaluate(el=>el.isConnected&&el.form?.id==='pi-create-space')).toBe(true);
  expect(await second.evaluate(el=>el.isConnected&&el.form?.id==='pi-create-space')).toBe(true);
  expect(await page.evaluate(()=>[localStorage,sessionStorage].some(store=>JSON.stringify(store).includes('首次观测')||JSON.stringify(store).includes('红外')))).toBe(false);
  expect(requests).toEqual(['POST /api/workspace-session','GET /api/spaces']);
  expect(errors).toEqual([]);
});

test('a failed module never reloads over a draft, and a cancelled manual reload keeps the text',async({page})=>{
  const release=await stall(page,true);
  let loads=0;
  page.on('request',r=>{if(r.isNavigationRequest())loads++});
  try{
    await page.goto('/',{waitUntil:'commit'});
    await name(page).fill('等待的输入');
  }finally{release()}
  await page.waitForLoadState('load');
  await page.waitForTimeout(1750);
  expect(loads).toBe(1);
  await expect(name(page)).toHaveValue('等待的输入');
  let warning='';
  page.on('dialog',async d=>{warning=d.message();await d.dismiss()});
  await page.locator('#pi-bootstrap-retry').click();
  expect(warning).toContain('清空');
  expect(loads).toBe(1);
  await expect(name(page)).toHaveValue('等待的输入');
});

test('different guest credentials before hydration cannot inherit typed text or submit',async({page})=>{
  const release=await stall(page);
  let writes=0;
  await page.route('**/api/spaces',r=>{
    if(r.request().method()!=='GET')writes++;
    return r.fulfill({json:{spaces:[]}});
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    await name(page).fill('不交给其他人');
    await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','replacement-identity-fixture'));
  }finally{release()}
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(name(page)).toHaveCount(0);
  await expect(page.locator('form')).toHaveCount(0);
  expect(writes).toBe(0);
});

test('nonempty, account, recovery, ambiguous and rejected sessions stay neutral without the module',async({page})=>{
  test.setTimeout(85000);
  const release=await stall(page);
  const samples=[{...guest,spaceCount:2},{...guest,mode:'account'}, {...guest,signedIn:true}, {...guest,linked:true},
     {...guest,canReturnToBrowser:true}, {...guest,differentWorkspace:true}, {...guest,signedOut:true}, {mode:'browser'}, null];
  let n=0;
  await page.route('**/api/workspace-session',r=>{
    const json=samples[n++];
    return r.fulfill({json:json||guest,status:json?200:403});
  });
  try{
    for(let i=0;i<samples.length;i++){
      if(i)await page.evaluate(()=>localStorage.clear());
      const access=page.waitForResponse(r=>r.url().endsWith('/api/workspace-session'));
      await page.goto('/',{waitUntil:'commit'});
      await access;
      await page.waitForTimeout(1470);
      await expect(name(page)).toHaveCount(0);
      await expect(page.locator('form')).toHaveCount(0);
    }
    expect(n).toBe(samples.length);
  }finally{release()}
});


// The response may come after the local-only typing threshold but before
// hydration. A failed check must never invite someone to start a new draft.
for(const result of ["denied","unavailable","malformed","connection","focused","written","changed"])test("a failed early check closes untouched fields and protects current input - "+result,async({page})=>{
  const release=await stall(page);
  const first=Promise.withResolvers(),sent=Promise.withResolvers(), events=[],errors=[];
  let attempts=0,documents=0;
  const engaged=["focused","written","changed"].includes(result);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(r.isNavigationRequest())documents++});
  await page.route('**/api/**',async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    events.push([req.method(),path,req.postData()]);
    if(path==="/api/workspace-session"&&req.method()==="POST"&&req.postDataJSON().action==="initialize"){
      if(++attempts>1)return r.continue().catch(()=>{});
      await first.promise;
      try{
        if(result==="connection")await r.abort("connectionfailed");
        else if(result==="malformed")await r.fulfill({status:200,contentType:"application/json",body:"{"});
        else await r.fulfill({status:result==="unavailable"?503:403,json:{error:"unavailable"}});
      }finally{sent.resolve()}
      return;
    }
    if(path==="/api/spaces"&&req.method()==="GET")return r.continue().catch(()=>{});
    await r.abort().catch(()=>{});
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect.poll(()=>attempts).toBe(1);
    await expect(name(page)).toBeVisible();
    if(engaged){
      await name(page).focus();
      if(result!=="focused"){
        await name(page).fill("星团笔记");
        await topic(page).fill("只留在本页的文字");
        await topic(page).evaluate(e=>{window.slowField=e;e.setSelectionRange(1,5)});
      }
    }
    first.resolve();
    await sent.promise;
    if(!engaged){
      await expect(name(page)).toHaveCount(0,{timeout:2500});
      await expect(page.locator("#pi-first-changed")).toBeHidden();
    }else{
      await expect(page.locator("#pi-first-draft [role=status]")).toContainText("核对",{timeout:2500});
      if(result==="focused"){
        await expect(name(page)).toBeFocused();
        await name(page).fill("星团笔记");
      }else{
        await expect(topic(page)).toHaveValue("只留在本页的文字");
        expect(await topic(page).evaluate(e=>[document.activeElement===e,e===window.slowField,e.selectionStart,e.selectionEnd])).toEqual([true,true,1,5]);
      }
      if(result==="changed"){
        await page.evaluate(()=>{localStorage.setItem("pi-anonymous-workspace",crypto.randomUUID());window.dispatchEvent(new Event("focus"))});
        await expect(page.locator("#pi-first-changed")).toBeVisible();
        await expect(name(page)).toHaveCount(0);
        expect(await page.locator("#pi-first-draft input,#pi-first-draft textarea").evaluateAll(xs=>xs.map(x=>x.value))).toEqual(["",""]);
      }
    }
    expect(events.length).toBe(1);
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByRole("button",{name:"带上文字重试"})).toHaveCount(0);
  }finally{first.resolve();release()}
  if(result==="focused"||result==="written"){
    const retry=page.getByRole("button",{name:"重新核对空间",exact:true});
    await expect(retry).toBeVisible();
    await expect(name(page)).toHaveValue("星团笔记");
    await expect(page.locator("form")).toHaveCount(0);
    await retry.click();
    await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
    await expect(name(page)).toHaveValue("星团笔记");
    if(result==="written")await expect(topic(page)).toHaveValue("只留在本页的文字");
    expect(events.map(v=>v[1])).toEqual(["/api/workspace-session","/api/workspace-session","/api/spaces"]);
  }else if(result==="changed"){
    await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
    expect(events).toHaveLength(1);
  }
  expect(JSON.stringify(events)).not.toMatch(/星团笔记|只留在本页的文字/);
  expect(documents).toBe(1);
  expect(errors).toEqual([]);
});

test('Enter submits the current fields exactly once only after the space list is verified',async({page})=>{
  const release=await stall(page);
  const submitted=[];
  await page.route('**/api/spaces',r=>{
    if(r.request().method()==='GET')return r.fulfill({json:{spaces:[]}});
    submitted.push(r.request().postDataJSON());
    return r.fulfill({status:503,json:{error:'try again'}});
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    await name(page).fill('交接前');
    await topic(page).fill('仅页面草稿');
    await name(page).press('Enter');
    expect(submitted).toEqual([]);
  }finally{release()}
  await expect(page.getByRole('button',{name:'创建并进入空间'})).toBeEnabled();
  await topic(page).fill('提交这一版');
  await name(page).fill('交接后');
  await name(page).press('Enter');
  await expect(page.getByText(/创建暂未确认/)).toBeVisible();
  expect(submitted).toEqual([{name:'交接后',description:'提交这一版',preferredLocale:'zh'}]);
  await expect(topic(page)).toHaveValue('提交这一版');
  await expect(name(page)).toHaveValue('交接后');
  await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','different-local-identity'));
  await name(page).press('Enter');
  await expect(name(page)).toHaveCount(0);
  expect(submitted).toHaveLength(1);
});

// An access response can arrive just after hydration. The normal form must
// keep the same ownership check as the fields already visible before it.
for (const stage of ['pending','ready','submit']) test('a hydrated first draft stays with its browser during '+stage,async({page,context})=>{
  const access=Promise.withResolvers(),list=Promise.withResolvers();
  let writes=0;
  await page.route('**/api/workspace-session',async r=>{
    await access.promise;
    await r.fulfill({json:emptyBrowserSession(r.request())});
  });
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET'){writes++;return r.fulfill({status:403,json:{}})}
    await list.promise;
    await r.fulfill({json:{spaces:[]}});
  });
  try{
    await page.goto('/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('pi-bootstrap-retry')?.dataset.ready==='true'&&!window.__piFirstVisit);
    access.resolve();
    await name(page).fill('仅当前访客');
    await topic(page).fill('不跨工作区');
    if(stage!=='pending'){
      list.resolve();
      await expect(page.getByRole('button',{name:'创建并进入空间'})).toBeEnabled();
    }
    if(stage==='submit'){
      await page.evaluate(()=>{
        localStorage.setItem('pi-anonymous-workspace','different-local-identity');
        document.querySelector('#pi-create-space').requestSubmit();
      });
    }else{
      const partner=await context.newPage();
      try{
        await partner.goto('/privacy',{waitUntil:'domcontentloaded'});
        await partner.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','another-local-identity'));
      }finally{await partner.close()}
    }
  }finally{list.resolve();access.resolve()}
  await expect(page.getByRole('alert')).toContainText('工作区已变化');
  await expect(page.locator('form,input,textarea')).toHaveCount(0);
  expect(writes).toBe(0);
});

test('changing language during the list check keeps the current guest draft',async({page})=>{
  const list=Promise.withResolvers();
  await page.route('**/api/spaces',async r=>{await list.promise;await r.fulfill({json:{spaces:[]}})});
  try{
    await page.goto('/');
    await name(page).fill('同一位访客');
    await topic(page).fill('研究方向不变');
    await page.evaluate(()=>localStorage.setItem('pi-locale','en'));
  }finally{list.resolve()}
  await expect(page.getByRole('textbox',{name:'Space name'})).toHaveValue('同一位访客');
  await expect(page.getByRole('textbox',{name:/Research direction/})).toHaveValue('研究方向不变');
  await expect(page.getByRole('button',{name:'Create & enter space'})).toBeEnabled();
});

for (const input of ["pointer","keyboard"]) {
  test("sample briefing keeps its target through hydration for "+input,async({page,context,isMobile})=>{
    if (isMobile) await page.setViewportSize({width:320,height:780});
    const release=await stall(page);
    const sample=page.locator('a[href="/demo/brief"]');
    try {
      await page.goto('/',{waitUntil:'commit'});
      await expect(name(page)).toBeVisible();
      await expect(page.locator("form")).toHaveCount(0);
      await expect(sample).toBeVisible();
      const initial=await sample.elementHandle();
      const box=await initial.boundingBox();
      const center={x:box.x+box.width/2,y:box.y+box.height/2};
      if (input==="pointer") {
        await page.mouse.move(center.x,center.y);
        await page.mouse.down();
      } else {
        await sample.focus();
        await expect(sample).toBeFocused();
      }
      release();
      await expect(page.getByRole("button",{name:"恢复工作区"})).toBeEnabled();
      expect(await initial.evaluate((link,{x,y})=>link.isConnected&&link.contains(document.elementFromPoint(x,y)),center)).toBe(true);
      if (input==="keyboard") await expect(sample).toBeFocused();
      const [briefing]=await Promise.all([context.waitForEvent("page"),
        input==="pointer"?page.mouse.up():page.keyboard.press("Enter")]);
      try {
        await expect(briefing).toHaveURL(/\/demo\/brief$/);
        await expect(briefing.getByRole('heading',{name:/固态电池里的锂枝晶/})).toBeVisible();
        expect(await briefing.evaluate(()=>window.opener===null)).toBe(true);
      } finally {
        await briefing.close();
      }
    } finally {
      release();
    }
  });
}
