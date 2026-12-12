import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('a saved review gap is explained on the evidence tab, stays readable and clears when reopening another paper',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:780});
 const [a,b]=sample.sources, gap={zh:'请核对重建使用的树轮指标，以及它是否只用于比较。',en:'Check the role of the tree proxy.'};
 await page.route(url=>url.pathname==='/api/paper-reading',route=>{
   const id=new URL(route.request().url()).searchParams.get('paperId');
   return route.fulfill({json:{paper:{abstractText:'A record in the library.',...(id===a.id?{gap}:{})}}});
 });
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 const reason=page.locator('.pi-paper-evidence .pi-reading-gap');
 const open=async id=>{
   await page.goto('/#paper/'+id+'?space=acceptance-library&from=library');
   await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:'依据',exact:true}).click();
   await expect(page.locator('.pi-paper-evidence-links a').first()).toBeVisible();
 };
 await open(a.id);
 await expect(reason).toContainText(gap.zh);
 expect(await reason.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await open(b.id);
 await expect(page.locator('.pi-paper-evidence').getByText(/当前记录暂无可定位的原文节选/)).toBeVisible();
 await expect(reason).toHaveCount(0);
});
