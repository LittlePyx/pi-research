import {test,expect} from '@playwright/test';

test('a browser-only owner sees the legacy automatic setting and can turn it off without starting a scan',async({page})=>{
  let off=false,updates=0,starts=0;
  const serverErrors=[];
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith('/api/')&&response.status()>=500)serverErrors.push([path,response.status()]);
  });
  await page.route(url=>url.pathname==='/api/monitor',async route=>{
    const method=route.request().method();
    if(method==='PATCH'){
      expect(route.request().postDataJSON()).toEqual({spaceId:'acceptance-library',autoSearchEnabled:false});
      updates++;
      off=true;
    }else if(method!=='GET'){starts++;return route.abort()}
    const endpoint=new URL(route.request().url());
    endpoint.search='?spaceId=acceptance-library';
    // Read with the same browser cookies without forwarding the PATCH body into a GET.
    const r=await page.request.get(endpoint.href,{maxRetries:1}),{monitor}=await r.json();
    await route.fulfill({json:{monitor:{...monitor,status:'idle',lastRunAt:null,scanJob:null,
      automation:{...monitor.automation,dailySearchEnabled:false,userEnabled:!off,paused:off,pauseReason:off?'user_paused':null}}}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library&panel=settings');
  const toggle=page.getByRole('switch',{name:'本空间自动搜索'});
  await expect(toggle).toBeChecked();
  await expect(page.getByText(/沿用旧版自动搜索设置/)).toBeVisible();
  expect([updates,starts]).toEqual([0,0]);
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeDisabled();
  await page.reload();
  await expect(page.locator('#pi-automatic-search-state')).toContainText('已关闭');
  await expect(toggle).not.toBeChecked();
  expect([updates,starts]).toEqual([1,0]);
  expect(serverErrors).toEqual([]);
});

test('an interrupted start releases the manual action and never silently switches on automatic search',async({page})=>{
  const starts=[];
  await page.route(url=>url.pathname==='/api/monitor',async route=>{
    if(route.request().method()!=='GET'){
      starts.push(route.request().postDataJSON().trigger);
      return route.abort('internetdisconnected');
    }
    const response=await route.fetch({maxRetries:1}),{monitor}=await response.json();
    await route.fulfill({response,json:{monitor:{...monitor,status:'idle',lastRunAt:null,scanJob:null,
      automation:{...monitor.automation,dailySearchEnabled:false,userEnabled:false,paused:true,pauseReason:'user_paused'}}}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library');
  const scan=page.getByRole('button',{name:'扫描新文献',exact:true});
  await expect(scan).toBeEnabled();
  await scan.click();
  await expect.poll(()=>starts).toEqual(['manual']);
  await expect(page.locator('.v2-toast')).toBeVisible();
  await expect(scan).toBeEnabled();
  await expect(page.getByRole('button',{name:'扫描进行中'})).toHaveCount(0);
  await scan.click();
  await expect.poll(()=>starts).toEqual(['manual','manual']);
  await expect(scan).toBeEnabled();
});
