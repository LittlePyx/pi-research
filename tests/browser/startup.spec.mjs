import {expect, test} from '@playwright/test';

test('first use can create exactly once before the research tools load and restore after a missing chunk',async({page})=>{
  const scripts=[], initializations=[], changes=[], monitor=[];
  let unavailable=true;
  await page.route(url=>/\/research-app-[^/]+\.js$/.test(url.pathname),async route=>{
    scripts.push(unavailable);
    if(!unavailable)return route.continue();
    unavailable=false;
    await route.abort('failed');
  });
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/workspace-session'&&r.method()==='POST')initializations.push(r.method());
    if(path==='/api/spaces'&&r.method()==='POST')changes.push(r.postDataJSON().name);
    if(path==='/api/monitor'&&r.method()!=='GET')monitor.push(r.method());
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('断线恢复验证');
  await page.getByRole('textbox',{name:'研究方向'}).fill('星团的多波段光谱');
  expect(scripts).toEqual([]);
  expect(initializations).toHaveLength(1);
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await expect(page.locator('main.pi-today-home')).toBeVisible({timeout:30000});
  await expect(page).toHaveURL(/#today\?space=[0-9a-f-]+/);
  await expect(page.getByText('断线恢复验证',{exact:true}).first()).toBeAttached();
  expect(scripts).toEqual([true,false]);
  expect(changes).toEqual(['断线恢复验证']);
  expect(monitor).toEqual([]);
});

test('an existing workspace initializes only once and keeps the selected location',async({page})=>{
  let identity=0;
  page.on('request',r=>{
    if(new URL(r.url()).pathname==='/api/workspace-session'&&r.method()==='POST')identity++;
  });
  await page.goto('/__acceptance/start');
  await expect(page.getByRole('button',{name:'比较选材',exact:true})).toBeVisible();
  expect(identity).toBe(1);
  await expect(page).toHaveURL(/#library\?.*space=acceptance-library/);
});
