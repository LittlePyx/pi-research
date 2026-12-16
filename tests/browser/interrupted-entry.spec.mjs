import {test,expect} from '@playwright/test';

const entry=/\/index-[\w-]+\.js(?:\?.*)?$/;
const guest={mode:'browser',signedIn:false,spaceCount:0,linked:false,differentWorkspace:false};
const title=p=>p.getByRole('textbox',{name:'空间名称',exact:true});
const subject=p=>p.getByRole('textbox',{name:/研究方向/});
const retry=p=>p.getByRole('heading',{name:'工作区未能载入'});

async function firstFailure(page,scenario,beforeResume){
  const held=Promise.withResolvers(), release=Promise.withResolvers();
  const observed={documents:0,checks:0,lists:0,writes:0};
  const edited=scenario==='edited',offline=scenario==='offline',twice=scenario==='twice';
  let failed=0;
  page.on('request',r=>{
    if(r.isNavigationRequest()&&new URL(r.url()).pathname==='/')observed.documents++;
  });
  await page.route('**/api/**',r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    if(path==='/api/workspace-session'&&req.method()==='POST'&&req.postDataJSON().action==='initialize'){
      observed.checks++;
      return r.fulfill({json:guest});
    }
    if(path==='/api/spaces'&&req.method()==='GET'){
      observed.lists++;
      return r.fulfill({json:{spaces:[],deletedSpaces:[],deletionAvailable:true,modelConfigured:false}});
    }
    observed.writes++;
    return r.fulfill({status:403,json:{}});
  });
  await page.route(entry,async r=>{
    if(r.request().method()!=='GET'||failed>=(twice?2:1))return r.continue();
    failed++;
    held.resolve();
    await release.promise;
    await r.fulfill({status:502,body:'temporarily unavailable',contentType:'text/plain'});
  });
  try {
    await page.goto('/',{waitUntil:'commit'});
    await held.promise;
    await expect(title(page)).toBeVisible();
    if(edited){
      await title(page).fill('图的匹配');
      await subject(page).fill('何时允许删除？');
    }
    if(offline)await page.context().setOffline(true);
    else await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
  } finally {release.resolve()}
  await expect(retry(page)).toBeVisible({timeout:6200});
  expect(observed).toEqual({documents:1,checks:1,lists:0,writes:0});
  await beforeResume?.();
  if(offline)await page.context().setOffline(false);
  else await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }).catch(error=>{if(!/execution context|navigation|navigat/i.test(error.message))throw error});
  return observed;
}

for(const mode of ['hidden','offline'])test('an interrupted entry resumes once when '+mode+' ends',async({page})=>{
  const seen=await firstFailure(page,mode);
  await expect(page.locator('#pi-create-space button[type=submit]')).toBeDisabled({timeout:7800});
  await title(page).fill('已回来');
  await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
  expect(seen).toEqual({documents:2,checks:2,lists:1,writes:0});
});

test('returning to an interrupted entry keeps existing text in this tab',async({page})=>{
  const seen=await firstFailure(page,'edited');
  await expect(page.getByRole('button',{name:'带上文字重试',exact:true})).toBeVisible();
  await page.waitForTimeout(950);
  await expect(title(page)).toHaveValue('图的匹配');
  await expect(subject(page)).toHaveValue('何时允许删除？');
  expect(seen).toEqual({documents:1,checks:1,lists:0,writes:0});
});

test('the recovery on return consumes the same reload allowance as foreground failures',async({page})=>{
  const seen=await firstFailure(page,'twice');
  await expect.poll(()=>seen.documents,{timeout:4900}).toBe(2);
  await expect(retry(page)).toBeVisible({timeout:6200});
  await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('online'))});
  await page.waitForTimeout(980);
  expect(seen.documents).toBe(2);
  expect(seen.writes).toBe(0);
});

// Browsers without resource status information may revalidate the public
// preload as the connection returns. Act while that request is in flight.
async function reconnect(page,act) {
  let checks=0;
  const applied=Promise.withResolvers();
  const seen=await firstFailure(page,'offline',async()=>{
    const rechecks=await page.evaluate(()=>!('responseStatus' in PerformanceResourceTiming.prototype));
    const run=async()=>{await act();applied.resolve()};
    await page.route(entry,async route=>{
      if(route.request().method()!=='HEAD')return route.fallback();
      checks++;
      if(rechecks&&checks===1)await run();
      await route.fallback();
    });
    if(!rechecks)await run();
  });
  await applied.promise;
  return {seen,checks:()=>checks};
}

test('focusing the input as connectivity returns stops automatic recovery',async({page})=>{
  const {seen}=await reconnect(page,()=>title(page).focus());
  await expect(page.getByRole('button',{name:'放弃输入并刷新'})).toBeVisible();
  await page.keyboard.insertText('新写下的方向');
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(1450);
  await expect(title(page)).toBeFocused();
  await expect(title(page)).toHaveValue('新写下的方向');
  expect(seen).toEqual({documents:1,checks:1,lists:0,writes:0});
});

test('a second interruption waits for the foreground without repeating the same preload check',async({page})=>{
  const {seen,checks}=await reconnect(page,()=>page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  }));
  await page.waitForTimeout(1450);
  expect(seen.documents).toBe(1);
  await page.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }).catch(error=>{if(!/execution context|navigation|navigat/i.test(error.message))throw error});
  await expect(page.locator('#pi-create-space button[type=submit]')).toBeDisabled({timeout:7800});
  expect(seen).toEqual({documents:2,checks:2,lists:1,writes:0});
  expect(checks()).toBeLessThanOrEqual(1);
});
