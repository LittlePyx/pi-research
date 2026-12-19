import {test,expect} from '@playwright/test';

test('demo navigation, source labels and English sort choices stay usable on narrow screens',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const api=[];
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.pathname.startsWith('/api/')){api.push(url.pathname);return route.abort();}
  return url.hostname==='127.0.0.1'?route.continue():route.abort();
 });
 await page.goto('/demo?lang=zh#today?space=demo-mathematics');
 const main=page.locator('main.pi-today-home');
 await expect(main.locator('.pi-bulletin-lead h2').first()).toBeVisible();
 const skip=page.getByRole('link',{name:'跳到主要内容'});
 await skip.focus();
 await skip.press('Enter');
 await expect(main.locator('h1')).toBeFocused();
 await expect(page).toHaveURL(/#today/);
 if(isMobile){
  await expect(page.locator('.pi-demo-label')).toBeVisible();
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  await expect(menu).toHaveAttribute('aria-expanded','false');
  await menu.click();
  const panel=page.getByRole('dialog',{name:'功能导航'});
  await expect(panel.getByRole('navigation',{name:'主导航'})).toBeVisible();
  const close=panel.locator('.v2-logo > button');
  await expect(close).toBeVisible();
  const box=await close.boundingBox();
  // WebKit reports fractional bounds during compositing (43.999992px at 44px).
  const size=Math.min(box.width,box.height);
  if(size<44)expect(size).toBeCloseTo(44,4);
  expect(await close.evaluate(el=>Math.min(el.offsetWidth,el.offsetHeight))).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(panel).toBeHidden();
  await expect(menu).toBeFocused();
 }else{
  await expect(page.getByRole('complementary',{name:'功能导航'}).getByRole('navigation',{name:'主导航'})).toBeVisible();
 }
 await page.goto('/demo?lang=zh#paper/chen-kls?space=demo-mathematics');
 await expect(page.locator('.v2-paper-head .v2-tier-badge')).toHaveText('演示文献');
 const summary=page.locator('.pi-paper-abstract');
 await expect(summary.getByRole('heading',{name:'摘要概述'})).toBeVisible();
 await expect(summary).toContainText('KLS');
 await expect(summary.getByRole('link',{name:/查看来源/})).toHaveAttribute('href','https://arxiv.org/abs/2011.13661');
 await expect(page.locator('.pi-paper-workspace')).not.toContainText('暂未保存可核实的介绍');
 await page.getByRole('navigation',{name:'论文内容'}).getByRole('button',{name:'依据',exact:true}).click();
 const evidence=page.locator('.pi-paper-evidence-details');
 await evidence.locator('summary').click();
 await expect(evidence.getByText(/未运行自动评审/).first()).toBeVisible();
 await expect(evidence).not.toContainText('等待质量评审');
 await expect(page.getByText(/导读为转述/)).toBeVisible();
 await expect(page.getByRole('link',{name:/核对导读出处/})).toHaveAttribute('href','https://arxiv.org/abs/2011.13661');
 await expect(page.locator('.pi-paper-evidence blockquote')).toHaveCount(0);
 await page.goto('/demo?lang=en#library?space=demo-information');
 const sort=page.getByRole('combobox',{name:'Sort history'});
 await expect(sort).toBeVisible();
 await expect(page.locator('.v2-library-paper-main .v2-tier-badge').first()).toHaveText('Sample paper');
 await expect(page.locator('.v2-breadcrumb')).toContainText('Information theory · Demo');
 // This select can resize with the current value. Measure the rendered
 // choice after each switch, including the CSS-drawn arrow's padding.
 const values=['priority','published','newest','quality'];
 expect(await sort.evaluate(s=>Array.from(s.options,o=>o.value))).toEqual(values);
 for(const value of values){
  await sort.selectOption(value);
  await expect(sort).toHaveValue(value);
  await expect.poll(()=>sort.evaluate(async select=>{
   await document.fonts.ready;
   const ctx=document.createElement('canvas').getContext('2d'),style=getComputedStyle(select);
   ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
   const available=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
   return available-ctx.measureText(select.selectedOptions[0].text).width;
  })).toBeGreaterThanOrEqual(0);
 }
 if(!isMobile){
  await page.setViewportSize({width:810,height:800});
  const workspace=page.locator('.v2-space-switch');
  await expect(workspace).toBeInViewport();
  await expect(workspace.locator('small')).toHaveText('Workspaces');
  expect(await workspace.locator('strong').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.locator('.pi-library-search input').evaluate(el=>el.clientWidth)).toBeGreaterThan(230);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
 expect(api).toEqual([]);
});
