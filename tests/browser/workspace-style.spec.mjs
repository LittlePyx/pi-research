import {test,expect} from '@playwright/test';

const theme=/\/research-app\.[\w-]+\.css$/;
const title='首次打开样式验证';
async function setUp(page){
  const requests={pages:0,created:0,scans:0,tools:0};
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())requests.pages++;
    if(r.method()==='POST'&&path==='/api/spaces')requests.created++;
    if(path==='/api/monitor'&&r.method()!=='GET')requests.scans++;
    if(path==='/api/research-entry'||path==='/api/task-brief')requests.tools++;
  });
  // Catch even a short render before the stylesheet is attached.
  await page.addInitScript(()=>{
    window.__missingTheme=false;
    new MutationObserver(()=>{
      if(!document.querySelector('.pi-workspace'))return;
      if(![...document.styleSheets].some(s=>s.href&&/\/research-app\.[\w-]+\.css$/.test(s.href)))
        window.__missingTheme=true;
    }).observe(document,{subtree:true,childList:true});
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill(title);
  return requests;
}
const submit=page=>page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
async function checkUI(page){
  const add=page.locator('.pi-first-scan,.pi-first-return').getByRole('button',{name:'添加已有论文',exact:true});
  await expect(add).toBeVisible();
  await expect(page.locator('.v2-space-switch').first()).toHaveAttribute('title',title);
  expect(await page.evaluate(()=>window.__missingTheme)).toBe(false);
  expect(await add.evaluate(el=>el.offsetHeight)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await add.click();
  await expect(page.locator('.pi-library-add').getByRole('textbox')).toBeFocused();
}

for(const returning of [false,true])test('a warm import waits for the stylesheet on '+(returning?'revisit':'creation'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:760});
  const requests=await setUp(page);
  const gate=Promise.withResolvers();
  let styles=0;
  if(returning){
    await submit(page);
    await expect(page.locator('.pi-first-scan')).toBeVisible();
    // The first page may still issue reads until the new document commits.
    const reset=frame=>{
      if(frame!==page.mainFrame())return;
      requests.tools=0;
      page.off('framenavigated',reset);
    };
    page.on('framenavigated',reset);
  }
  await page.route(theme,async r=>{styles++;await gate.promise;await r.continue().catch(()=>{})});
  const script=page.waitForResponse(r=>/\/research-app-[^/]+\.js$/.test(new URL(r.url()).pathname)&&r.ok());
  try{
    if(returning)await page.reload({waitUntil:'commit'});
    else await submit(page);
    await (await script).finished();
    await expect.poll(()=>styles).toBe(1);
    await expect(page).toHaveURL(/#today\?space=/);
    // The rest of the app must not appear unstyled while the CSS is held.
    await expect(page.getByRole('heading',{name:'正在打开研究空间'})).toBeVisible({timeout:3500});
    await page.waitForTimeout(500);
    expect(requests.tools).toBe(0);
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
  }finally{gate.resolve()}
  await checkUI(page);
  expect(styles).toBe(1);
  expect(requests.created).toBe(1);
  expect(requests.pages).toBe(returning?2:1);
  expect(requests.scans).toBe(0);
});

for(const persistent of [false,true])test('a failed theme load after creation '+(persistent?'allows manual retry after one reload':'recovers once'),async({page})=>{
  const requests=await setUp(page);
  let loads=0,missing=true;
  await page.route(theme,r=>{
    loads++;
    if(!missing)return r.continue();
    missing=persistent;
    return r.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
  });
  await submit(page);
  await expect.poll(()=>requests.pages,{timeout:7200}).toBe(2);
  if(persistent){
    const alert=page.getByRole('alert').filter({hasText:'研究工具暂未载入'});
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('无需再次创建');
    expect(await alert.getByRole('button').evaluate(el=>el.offsetHeight)).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator('.pi-workspace')).toHaveCount(0);
    expect(requests.created).toBe(1);
    expect(requests.tools).toBe(0);
    missing=false;
    await alert.getByRole('button',{name:'重新加载页面'}).click();
  }
  await checkUI(page);
  expect(loads).toBe(persistent?3:2);
  expect(requests.pages).toBe(loads);
  expect(requests.created).toBe(1);
  expect(requests.scans).toBe(0);
});

test('a failed warm stylesheet never reloads an unconfirmed creation',async({page})=>{
  const requests=await setUp(page);
  const failed=Promise.withResolvers();
  await page.route(theme,async r=>{
    await r.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
    failed.resolve();
  });
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='POST')return r.continue();
    await failed.promise;
    return r.fulfill({status:503,json:{error:'offline'}});
  });
  await submit(page);
  const name=page.getByRole('textbox',{name:'空间名称'});
  await expect(name).toBeEditable();
  await expect(name).toHaveValue(title);
  await name.fill('保留文字');
  await page.waitForTimeout(800);
  await expect(name).toHaveValue('保留文字');
  expect(requests).toEqual({pages:1,created:1,scans:0,tools:0});
});
