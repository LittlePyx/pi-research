import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('library keeps the visible range during a failed page transition and focuses the cleared search',async({page})=>{
 let fail=false;
 let release;
 const paused=new Promise(resolve=>{release=resolve});
 await page.route(url=>url.pathname==='/api/library/search'&&url.searchParams.get('offset')==='60',async route=>{
  if(!fail)return route.continue();
  await paused;
  return route.fulfill({status:503});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/?audit=library#library?space=acceptance-library');
 const library=page.locator('main.pi-library-workspace');
 const count=library.locator('.pi-library-result-count');
 await expect(count).toHaveText('第 1–60 篇 / 共 65 篇');
 fail=true;
 await library.getByRole('button',{name:'下一页',exact:true}).click();
 await expect(count).toHaveText('第 1–60 篇 / 共 65 篇 · 正在更新');
 release();
 const retry=library.getByRole('button',{name:'重试查询',exact:true});
 await expect(retry).toBeVisible();
 await expect(count).toHaveText('第 1–60 篇 / 共 65 篇');
 fail=false;
 await retry.click();
 await expect(count).toHaveText('第 61–65 篇 / 共 65 篇');
 const input=library.locator('.pi-library-search input');
 await input.fill('quantum');
 await library.getByRole('button',{name:'清除搜索',exact:true}).click();
 await expect(input).toBeFocused();
 await expect(input).toHaveValue('');
});

test('quick actions dismiss on Escape and outside click and fit a narrow viewport',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 await page.goto('/__acceptance/start');
 const library=page.locator('main.pi-library-workspace');
 const exported=library.locator('.v2-library-export'),exportTrigger=exported.locator('summary');
 await exportTrigger.click();
 await expect(exported).toHaveAttribute('open','');
 await exported.getByRole('button',{name:/全库文献与笔记/}).focus();
 await page.keyboard.press('Escape');
 await expect(exported).not.toHaveAttribute('open','');
 await expect(exportTrigger).toBeFocused();
 await exportTrigger.click();
 await library.getByRole('heading',{name:'论文库',exact:true}).click();
 await expect(exported).not.toHaveAttribute('open','');
 const filters=await library.locator('.pi-library-filters select').evaluateAll(items=>items.map(el=>{
  const {left,right,width,height}=el.getBoundingClientRect();return {left,right,width,height};
 }));
 expect(filters[0].right).toBeLessThan(filters[1].left);
 for(const control of filters)expect(control.height).toBeGreaterThanOrEqual(44);
 if(isMobile)expect(filters[0].width).toBeCloseTo(filters[1].width,0);

 await page.goto('/#paper/'+sample.sources[0].id+'?space=acceptance-library&from=library');
 const actions=page.locator('.v2-paper-more-actions'),trigger=actions.locator('summary');
 await trigger.click();
 const feedback=actions.getByRole('button',{name:'标记与我相关',exact:true});
 await feedback.focus();
 await page.keyboard.press('Escape');
 await expect(actions).not.toHaveAttribute('open','');
 await expect(trigger).toBeFocused();
 await trigger.click();
 await page.locator('.pi-paper-workspace').getByRole('heading',{level:1}).click();
 await expect(actions).not.toHaveAttribute('open','');
 await trigger.click();
 await feedback.click();
 const modal=page.getByRole('dialog',{name:'反馈原因'});
 await expect(modal).toBeVisible();
 await expect(actions).not.toHaveAttribute('open','');
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
});

test('Today uses one loading message and keeps the edition changes readable on a narrow screen',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 let unblock;
 const gate=new Promise(resolve=>{unblock=resolve});
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('spaceId')==='acceptance-share',async route=>{
  if(route.request().method()==='GET')await gate;
  return route.continue();
 });
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),async route=>{
  await gate;
  const response=await route.fetch(),body=await response.json();
  return route.fulfill({response,json:{...body,archive:{...body.archive,changes:{added:3,removed:17}}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/?audit=today#today?space=acceptance-share');
 const main=page.locator('main.pi-today-home');
 await expect(main.getByText('正在读取已发布快报…',{exact:true})).toHaveCount(1);
 await expect(main.getByText('正在读取已保存的论文…',{exact:true})).toHaveCount(0);
 unblock();
 const meta=main.locator('.pi-today-edition-meta');
 await expect(meta).toContainText('较上期新增 3 篇，移出 17 篇');
 expect(await meta.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
