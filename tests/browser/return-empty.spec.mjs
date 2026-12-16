import {test,expect} from '@playwright/test';
import {emptyBrowserSession} from './empty-browser.mjs';

const identity='empty-guest-browser-after-refresh';
const guest={mode:'browser',signedIn:false,linked:false,spaceCount:0,differentWorkspace:false};
const empty={spaces:[],deletedSpaces:[],modelConfigured:false,deletionAvailable:true};
const name=page=>page.getByRole('textbox',{name:'空间名称',exact:true});
const submit=page=>page.locator('#pi-create-space button[type=submit]');

test('refresh before creating a first space allows local typing only after identity and keeps both fields on retry',async({page})=>{
  const access=Promise.withResolvers(), list=Promise.withResolvers();
  const checks=[], writes=[];
  let reads=0;
  await page.route('**/api/workspace-session',async r=>{
    checks.push(r.request().postDataJSON());
    if (checks.length===2) await access.promise;
    await r.fulfill({json:emptyBrowserSession(r.request())});
  });
  await page.route('**/api/spaces',async r=>{
    if (r.request().method()!=='GET') {
      writes.push(r.request().postDataJSON());
      return r.fulfill({status:503,json:{error:'retry'}});
    }
    if (++reads===2) {
      await list.promise;
      return r.fulfill({status:403,json:{error:'unavailable'}});
    }
    await r.fulfill({json:empty});
  });
  try {
    await page.goto('/');
    await expect(submit(page)).toBeVisible();
    await page.getByRole('button',{name:'EN',exact:true}).click();
    await expect(page.getByRole('textbox',{name:'Space name'})).toBeEditable();
    await page.reload();
    await expect.poll(()=>checks.length).toBe(2);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    expect(reads).toBe(1);
    access.resolve();
    const title=page.getByRole('textbox',{name:'Space name'});
    await expect(title).toBeEditable();
    await title.fill('访客准备创建');
    await page.getByRole('textbox',{name:/Research direction/}).fill('先核对原文');
    await title.press('Enter');
    await expect(submit(page)).toBeDisabled();
    await expect(page.getByRole('button',{name:'Add Quantum Physics Experiments'})).toBeDisabled();
    expect(writes).toEqual([]);
    await page.getByRole('button',{name:'中文',exact:true}).click();
    await expect(name(page)).toHaveValue('访客准备创建');
  } finally {access.resolve();list.resolve();}
  await expect(page.getByRole('alert')).toContainText('填写内容保留在本页');
  await page.getByRole('button',{name:'重新核对空间'}).click();
  await expect(submit(page)).toBeEnabled();
  await expect(name(page)).toHaveValue('访客准备创建');
  await expect(page.getByRole('textbox',{name:/研究方向/})).toHaveValue('先核对原文');
  expect(checks[0].legacyWorkspaceId).toBeTruthy();
  // Older servers still return only identity for the combined request.
  // A list retry must keep the same visitor ID, including manual retries.
  const initial={action:'initialize',legacyWorkspaceId:checks[0].legacyWorkspaceId};
  expect(checks).toEqual([initial,{...initial,includeSpaces:true},{...initial,includeSpaces:true}]);
  expect(reads).toBe(3);
  expect(writes).toEqual([]);
  await name(page).press('Enter');
  await expect(page.getByText(/创建暂未确认/)).toBeVisible();
  expect(writes).toEqual([{name:'访客准备创建',description:'先核对原文',preferredLocale:'zh'}]);
});

for (const step of ['identity','typing','submit','new space']) test('an empty browser returning cannot pass a draft to a new workspace during '+step,async({page,context})=>{
  await page.addInitScript(id=>localStorage.setItem('pi-anonymous-workspace',id),identity);
  const access=Promise.withResolvers(), list=Promise.withResolvers();
  let checks=0,reads=0,writes=0;
  await page.route('**/api/workspace-session',async r=>{
    checks++;
    await access.promise;
    await r.fulfill({json:emptyBrowserSession(r.request())});
  });
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET'){writes++;return r.abort();}
    reads++;
    await list.promise;
    await r.fulfill({json:step==='new space'?{...empty,spaces:[{id:'different',name:'其他窗口'}]}:empty});
  });
  const change=async()=>{
    const tab=await context.newPage();
    try {
      await tab.goto('/privacy',{waitUntil:'domcontentloaded'});
      await tab.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','replaced-while-refreshing'));
    } finally {await tab.close();}
  };
  try {
    await page.goto('/');
    await expect.poll(()=>checks).toBe(1);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    if(step==='identity')await change();
    access.resolve();
    if(step!=='identity')await expect.poll(()=>reads).toBe(1);
    if(step!=='identity'){
      await expect(name(page)).toBeEditable();
      await name(page).fill('仅用于此处');
      await name(page).press('Enter');
      await expect(submit(page)).toBeDisabled();
      if(step==='typing')await change();
    }
    if(step==='submit'){
      list.resolve();
      await expect(submit(page)).toBeEnabled();
      await page.evaluate(()=>{
        localStorage.setItem('pi-anonymous-workspace','moved-during-submit');
        document.querySelector('#pi-create-space').requestSubmit();
      });
    }
  } finally {access.resolve();list.resolve();}
  await expect(page.getByRole('alert')).toContainText('工作区已变化');
  if(step==='new space')await expect(name(page)).toHaveValue('仅用于此处');
  else await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.locator('.pi-workspace')).toHaveCount(0);
  await expect(submit(page)).toHaveCount(0);
  expect([checks,reads,writes]).toEqual([1,step==='identity'?0:1,0]);
});

test('a saved visitor id never establishes empty access by itself',async({page})=>{
  await page.addInitScript(id=>localStorage.setItem('pi-anonymous-workspace',id),identity);
  let session,wait;
  const lists=[];
  await page.route('**/api/workspace-session',r=>r.fulfill({json:session}));
  await page.route('**/api/spaces',async r=>{
    lists.push(r.request().method());
    await wait.promise;
    await r.fulfill({json:empty});
  });
  const cases=[{signedIn:true},{linked:true},{differentWorkspace:true},{canReturnToBrowser:true},
    {spaceCount:1},{mode:'account',signedIn:true},{spaceCount:undefined}];
  for (const [i,change] of cases.entries()) {
    session={...guest,...change};
    wait=Promise.withResolvers();
    try {
      await page.goto('/');
      await expect.poll(()=>lists.length).toBe(i+1);
      await expect(page.getByRole('status')).toContainText('正在读取你的工作区');
      await expect(page.getByRole('textbox')).toHaveCount(0);
      await expect(page.locator('#pi-create-space')).toHaveCount(0);
    } finally {wait.resolve();}
    await expect(name(page)).toBeEditable();
  }
  expect(lists).toEqual(Array(cases.length).fill('GET'));
});
