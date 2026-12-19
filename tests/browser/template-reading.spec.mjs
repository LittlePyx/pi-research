import {test,expect} from '@playwright/test';

test('sample reading remains distinct from a verified scan on creation and return',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:760});
  const scans=[];
  await page.route(url=>url.pathname==='/api/monitor',route=>{
    if(route.request().method()==='GET')return route.continue();
    scans.push(route.request().method());
    return route.abort();
  });
  await page.goto('/');
  const saved=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/spaces');
  await page.getByRole('button',{name:'添加「量子物理实验」空间',exact:true}).click();
  const {space}=await (await saved).json();
  const reading=page.getByRole('region',{name:'选编阅读',exact:true});
  await expect(reading).toBeVisible();
  await expect(reading).toContainText('随示例空间提供');
  const rows=reading.locator('article');
  const first=rows.first();
  await expect(first.locator('summary')).toHaveText('人工选编');
  await expect(reading).not.toContainText('已核验');
  await first.locator('summary').click();
  await expect(first).toContainText('对照原文核实');
  const shelf=await page.evaluate(async id=>(await (await fetch('/api/library-catalog?spaceId='+id)).json()).items.length,space.id);
  expect(shelf).toBe(17);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.reload();
  await expect(reading).toBeVisible();
  await first.locator('h3 button').click();
  await page.getByRole('button',{name:'依据',exact:true}).click();
  const details=page.locator('.pi-paper-evidence-details');
  await details.locator(':scope > summary').click();
  await expect(details).toContainText('人工选编');
  await expect(details).not.toContainText('已入选推荐');
  await expect(details).not.toContainText('已核验');
  expect(scans).toEqual([]);
});
