import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('the library comparison button survives a late scan status between press and release',async({page})=>{
 const gate=Promise.withResolvers();
 const completed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/monitor'&&r.status()===200);
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
   if(route.request().method()!=='GET')return route.abort();
   await gate.promise;
   return route.continue();
 });
 try{
   await page.goto('/__acceptance/start');
   const trigger=page.getByRole('button',{name:'比较选材',exact:true});
   await expect(trigger).toBeVisible();
   await trigger.scrollIntoViewIfNeeded();
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   const before=await trigger.boundingBox();
   await page.mouse.move(before.x+before.width/2,before.y+before.height/2);
   await page.mouse.down();
   gate.resolve();
   await completed;
   await expect(page.getByText('正在读取已保存的论文…',{exact:true})).toHaveCount(0);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   const after=await trigger.boundingBox();
   await page.mouse.up();
   expect.soft(Math.abs(before.y-after.y)).toBeLessThanOrEqual(1);
   await expect(page.getByRole('combobox',{name:'比较所属路线',exact:true})).toBeVisible({timeout:5000});
 }finally{gate.resolve()}
});

test('a published field edition keeps its saved context and layout when the current question arrives late',async({page})=>{
 const gate=Promise.withResolvers();
 const scope='保存时的研究范围';
 const brief={snapshotId:'fixed-issue',capturedAt:'2026-10-21T08:00:00Z',job:{id:'issue',trigger:'manual'},
   scope:{problemId:null,description:scope},summary:{briefDate:'2026-10-21'},records:sample.sources.slice(0,2).map((p,i)=>({
     paperId:p.id,title:p.title,selected:true,url:p.url,signalZh:'保存的摘要 '+i,queries:[]})),
   currentStates:[],coverage:{bounded:false,capturedCount:2,candidateCount:2,reviewCount:2}};
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),
   route=>route.fulfill({json:{brief,archive:{currentId:brief.snapshotId,changes:null,editions:[]}}}));
 await page.route(url=>url.pathname==='/api/research-entry',async route=>{
   await gate.promise;
   return route.fulfill({json:{goal:null,papers:[]}});
 });
 try{
   await page.goto('/__acceptance/start');
   await page.goto('/#today?space=acceptance-library');
   const lead=page.getByRole('region',{name:'本期主推',exact:true});
   const papers=lead.getByRole('article');
   await expect(papers).toHaveCount(2);
   const layout=()=>lead.evaluate(el=>[el.getAttribute('data-layout'),getComputedStyle(el.querySelector('.pi-bulletin-grid')).gridTemplateColumns]);
   const before=await layout();
   gate.resolve();
   const field=page.getByRole('region',{name:'领域精选',exact:true});
   await expect(field.getByRole('button',{name:'提出研究问题',exact:true})).toBeVisible({timeout:5000});
   expect.soft(await layout()).toEqual(before);
   expect.soft(before[0]).toBe('field');
   await field.locator('summary').click();
   await expect(field).toContainText(scope,{timeout:3500});
 }finally{gate.resolve()}
});
