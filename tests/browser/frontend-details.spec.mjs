import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('library browsing stays compact and comparison controls appear after choosing a route',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:780});
 let routeRequests=0;
 page.on('request',request=>{const url=new URL(request.url());if(url.pathname==='/api/research-workbook'&&url.searchParams.has('routes'))routeRequests++});
 await page.goto('/__acceptance/start');
 await page.goto('/?layout=library#library?space=acceptance-library');
 const library=page.locator('main.pi-library-workspace');
 const tabs=library.getByRole('group',{name:'论文状态'});
 const trigger=library.getByRole('button',{name:'比较选材',exact:true});
 const controls=library.getByRole('region',{name:'从论文库开始比较'});
 const route=controls.getByRole('combobox',{name:'比较所属路线'});
 const title=library.getByRole('heading',{name:'论文库',exact:true});
 const first=library.locator('[data-library-paper]').first();
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(controls).toHaveCount(0);
 await expect(library.locator('.pi-library-result-count')).toContainText('共 65 篇');
 expect(routeRequests).toBe(0);
 await expect(tabs.getByRole('button').first()).toHaveAttribute('aria-pressed','true');
 await expect(tabs.getByRole('button').first()).toHaveText(/全部发现/);
 await expect(controls.locator('summary')).toHaveCount(0);
 await expect(first.getByRole('checkbox')).toHaveCount(0);
 const measure=await library.evaluate(node=>{
  const rect=selector=>node.querySelector(selector).getBoundingClientRect();
  const header=rect('.pi-library-heading'),command=rect('.pi-library-command');
  const results=rect('.pi-library-result-count'),trigger=rect('.pi-library-compare-trigger');
  const title=rect('.pi-library-heading h1'),exportButton=rect('.v2-library-export summary');
  return {groupHeight:results.bottom-header.top,headerAligned:exportButton.left>title.right&&Math.abs(exportButton.bottom-title.bottom)<=1,
   order:header.bottom<=command.top&&command.bottom<=results.top&&trigger.left>=results.right,
   fits:document.documentElement.scrollWidth===document.documentElement.clientWidth};
 });
 expect(measure.order).toBe(true);
 expect(measure.headerAligned).toBe(true);
 expect(measure.fits).toBe(true);
 expect(measure.groupHeight).toBeLessThan(isMobile?325:265);
 await expect(title).toBeInViewport();
 await trigger.click();
 await expect(route).toBeEnabled();
 const flexPicker=await route.evaluate(node=>!CSS.supports('appearance: base-select')||getComputedStyle(node).display==='flex');
 expect(flexPicker).toBe(true);

 await route.selectOption('acceptance-quantum');
 await expect(first.getByRole('checkbox')).toBeVisible();
 await expect(controls.locator('summary')).toContainText('比较问题');
 await controls.locator('summary').press('Enter');
 const question=controls.getByRole('textbox',{name:'本次比较问题'});
 await expect(question).toBeVisible();
 await question.fill('检验两篇论文使用的不同条件');
 await page.reload();
 await controls.locator('summary').click();
 await expect(question).toHaveValue('检验两篇论文使用的不同条件');
 await trigger.click();
 await expect(controls).toHaveCount(0);
 await expect(first.getByRole('checkbox')).toBeVisible();
 await trigger.click();
 await expect(route).toHaveValue('acceptance-quantum');
 await controls.locator('summary').click();
 await expect(question).toHaveValue('检验两篇论文使用的不同条件');
});

test('a background refresh cannot swallow Next or replace the new page with an old response',async({page})=>{
  let openMonitor;
  const holdMonitor=new Promise(resolve=>{openMonitor=resolve});
  let secondPage=0,firstPage=0;
  await page.route(url=>url.pathname==='/api/monitor',async route=>{
    await holdMonitor;
    return route.continue();
  });
  await page.route(url=>url.pathname==='/api/library/search',async route=>{
    const offset=new URL(route.request().url()).searchParams.get('offset');
    if(offset==='60'){
      secondPage++;
      if(secondPage===1)return route.fulfill({status:503});
    }else if(offset==='0')firstPage++;
    return route.continue();
  });
  try{
    await page.goto('/__acceptance/paging-library',{waitUntil:'domcontentloaded'});
    const list=page.locator('main.pi-library-workspace');
    const count=list.locator('.pi-library-result-count');
    const next=list.getByRole('button',{name:'下一页',exact:true});
    await expect(count).toHaveText('第 1–60 篇 / 共 65 篇');
    // A matching initial catalog should not trigger an extra search.
    // Save in the same isolated guest while the monitor request is held.
    const {origin,hash}=new URL(page.url());
    const spaceId=new URLSearchParams(hash.split('?')[1]).get('space');
    expect(spaceId).toBeTruthy();
    const add=async(action,fingerprint)=>{
      const response=await page.request.post(origin+'/api/library/add',{
        headers:{origin},data:{spaceId,action,reference:'10.5555/manual.001',fingerprint}
      });
      expect(response.status()).toBe(200);
      return response.json();
    };
    const preview=await add('preview');
    expect(preview.kind).toBe('preview');
    expect((await add('save',preview.fingerprint)).kind).toBe('saved');
    expect(firstPage).toBe(1);
    // Buffer the real first-page response. A cancelled transport alone
    // must not make this stale-response check pass.
    await page.evaluate(()=>{
      const request=window.fetch.bind(window);
      window.fetch=async(...args)=>{
        const r=await request(...args);
        const url=new URL(r.url);
        if(url.pathname!=='/api/library/search'||url.searchParams.get('offset')!=='0')return r;
        const data=await r.json();
        window.bufferedPage=[data.offset,data.total];
        await new Promise(resolve=>{window.releasePage=resolve});
        return Response.json(data,{status:r.status});
      };
    });
    openMonitor();
    await expect.poll(()=>page.evaluate(()=>window.bufferedPage)).toEqual([0,66]);
    await expect(count).toContainText('正在更新');
    await expect(next).toBeEnabled({timeout:2500});
    await next.click();
    await expect(list.getByRole('button',{name:'重试查询'})).toBeVisible();
    await expect(count).toHaveText('第 1–60 篇 / 共 65 篇');
    await expect(page).toHaveURL(/[?&]page=2(?:&|$)/);
    await next.click();
    await expect(count).toHaveText('第 61–66 篇 / 共 66 篇');
    await page.evaluate(async()=>{
      window.releasePage();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    await expect(next).toBeDisabled();
    await expect(count).toHaveText('第 61–66 篇 / 共 66 篇');
    expect(secondPage).toBe(2);
    expect(firstPage).toBe(2);
  }finally{openMonitor()}
});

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
 await expect(exported.getByRole('button',{name:/Markdown \/ Obsidian/})).toBeVisible();
 await exported.getByRole('button',{name:'全库文献与笔记 · JSON',exact:true}).focus();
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

test.describe('bibliographic dates',()=>{
 test.use({timezoneId:'America/Los_Angeles'});
 test('library dates retain source precision across time zones and omit a redundant pager',async({page})=>{
  const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
  expect(session.status()).toBe(302);
  const url='/api/library/search?spaceId=acceptance-library&q=&filter=all&stage=all&inbox=all&sort=priority&tag=all&offset=0';
  const response=await page.request.get(url);
  expect(response.ok()).toBe(true);
  const data=await response.json();
  const dates=['1979','2024-03','2024-03-01','2026-02-30'];
  data.papers=data.papers.slice(0,dates.length).map((row,i)=>({...row,publishedAt:dates[i]}));
  data.total=dates.length;
  data.nextOffset=null;
  await page.route(u=>u.pathname+u.search===url,route=>route.fulfill({json:data}));
  await page.goto('/#library?space=acceptance-library');
  const library=page.locator('main.pi-library-workspace');
  const metadata=library.locator('[data-library-paper] .v2-library-paper-meta');
  await expect(metadata).toHaveCount(4);
  await expect(metadata.nth(0)).toHaveText(/1979年$/);
  await expect(metadata.nth(1)).toHaveText(/2024年3月$/);
  await expect(metadata.nth(2)).toHaveText(/2024年3月1日$/);
  await expect(metadata.nth(3)).toHaveText(/日期未提供$/);
  await expect(library.getByRole('navigation',{name:'文献分页'})).toHaveCount(0);
  await page.unrouteAll({behavior:'wait'});
 });
});
