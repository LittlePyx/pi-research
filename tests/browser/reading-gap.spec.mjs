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

test('history navigation retires the previous paper while the requested record is still loading',async({page})=>{
 const [a,b]=sample.sources;
 const routeFor=id=>'#paper/'+id+'?space=acceptance-library&from=library';
 const gate=Promise.withResolvers();
 const started=Promise.withResolvers();
 const writes=[];
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===b.id,async route=>{
   started.resolve();
   await gate.promise;
   return route.continue();
 });
 page.on('request',request=>{if(request.method()==='POST'&&/\/(feedback|paper-reading)$/.test(new URL(request.url()).pathname))writes.push(request.url())});
 try{
   await page.request.get('/__acceptance/start',{maxRedirects:0});
   await page.goto('/'+routeFor(a.id));
   const title=page.locator('.v2-paper-head h1');
   const nav=page.locator('nav.pi-paper-panel-navigation');
   await expect(title).toHaveText(a.title);
   await expect(nav).toBeVisible();
   await page.evaluate(hash=>{window.location.hash=hash;},routeFor(b.id));
   await started.promise;
   await expect(title).toHaveCount(0,{timeout:1600});
   await expect(nav).toHaveCount(0);
   await expect(page.locator('.pi-paper-reading-tools textarea')).toHaveCount(0);
   await expect(page.getByRole('status').filter({hasText:'正在打开论文'})).toBeVisible();
   gate.resolve();
   await nav.getByRole('button',{name:'依据',exact:true}).click();
   await expect(title).toHaveText(b.title);
   await expect(page.locator('.pi-paper-evidence')).toBeVisible();
   expect(writes).toEqual([]);
 }finally{gate.resolve();}
});

test('pending and failed saves belong to their paper, with independent editing and explicit draft recovery',async({page})=>{
 const [a,b]=sample.sources;
 const routeFor=id=>'#paper/'+id+'?space=acceptance-library&from=library&paperPanel=notes';
 const gate=Promise.withResolvers(), started=Promise.withResolvers();
 const writes=[];
 await page.route(url=>url.pathname==='/api/library',async route=>{
   if(route.request().method()!=='PATCH')return route.continue();
   const {paperId,note,status}=route.request().postDataJSON();
   writes.push([paperId,note]);
   if(paperId===a.id){
     started.resolve();await gate.promise;
     return route.fulfill({status:503,json:{error:'offline'}});
   }
   return route.fulfill({json:{ok:true,status,note:note.trim()}});
 });
 try{
   await page.request.get('/__acceptance/start',{maxRedirects:0});
   await page.goto('/'+routeFor(a.id));
   const title=page.locator('.v2-paper-head h1');
   const edit=page.locator('.pi-paper-reading-tools textarea');
   const save=page.getByRole('button',{name:'保存笔记',exact:true});
   const state=page.locator('.pi-paper-reading-tools .pi-save-state');
   const recovery=page.locator('.pi-paper-reading-tools .pi-draft-recovery');
   await expect(title).toHaveText(a.title);
   await edit.fill('对照反馈与无反馈方案');
   await save.click();
   await started.promise;
   await expect(state).toContainText('正在保存');
   await page.evaluate(hash=>{window.location.hash=hash;},routeFor(b.id));
   await expect(title).toHaveText(b.title);
   await expect(edit).toBeEditable({timeout:2000});
   await expect(edit).not.toHaveValue('对照反馈与无反馈方案');
   await expect(recovery).toHaveCount(0);
   await edit.fill('  第二篇单独核对  ');
   await save.click();
   await expect(state).toContainText('与已保存内容一致');
   await expect(edit).toHaveValue('第二篇单独核对');
   const failed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/library'&&r.status()===503);
   gate.resolve();
   await failed;
   await expect(state).toContainText('与已保存内容一致');
   await expect(edit).toHaveValue('第二篇单独核对');
   await page.goBack();
   await expect(title).toHaveText(a.title);
   await recovery.getByRole('button',{name:'恢复到编辑区'}).click();
   await expect(edit).toHaveValue('对照反馈与无反馈方案');
   await expect(state).toContainText('有未保存修改');
   expect(writes).toEqual([[a.id,'对照反馈与无反馈方案'],[b.id,'  第二篇单独核对  ']]);
 }finally{gate.resolve();}
});

test('back cancels a slow paper and repeated tab changes do not reload the current draft',async({page})=>{
 const [a,b]=sample.sources;
 const routeFor=id=>'#paper/'+id+'?space=acceptance-library&from=library&paperPanel=notes';
 const gate=Promise.withResolvers(),started=Promise.withResolvers();
 let reads=0;
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.has('paperId'),async route=>{
   if(new URL(route.request().url()).searchParams.get('paperId')===b.id){
     started.resolve();
     await gate.promise;
   }else reads++;
   return route.continue();
 });
 try{
   await page.request.get('/__acceptance/start',{maxRedirects:0});
   await page.goto('/'+routeFor(a.id));
   const title=page.locator('.v2-paper-head h1');
   const edit=page.locator('.pi-paper-reading-tools textarea');
   await expect(title).toHaveText(a.title);
   await edit.fill('尚未提交的笔记');
   const before=reads;
   await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:'依据',exact:true}).click();
   await expect(page.locator('.pi-paper-evidence')).toBeVisible();
   await page.goBack();
   await expect(edit).toHaveValue('尚未提交的笔记');
   await expect(edit).toBeVisible();
   expect(reads).toBe(before);
   await page.evaluate(hash=>{window.location.hash=hash;},routeFor(b.id));
   await started.promise;
   await expect(title).toHaveCount(0);
   await page.goBack();
   await expect(title).toHaveText(a.title);
   gate.resolve();
   await page.locator('.pi-paper-reading-tools .pi-draft-recovery').getByRole('button',{name:'恢复到编辑区'}).click();
   await expect(edit).toHaveValue('尚未提交的笔记');
   await expect(title).toHaveText(a.title);
   await expect(page.locator('.pi-navigation-notice')).toHaveCount(0);
 }finally{gate.resolve();}
});

test('a failed reader stays recoverable until retry, including a merged record',async({page})=>{
 const [a,b]=sample.sources;
 let mode='offline';
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===b.id,async route=>{
   if(mode==='offline')return route.fulfill({status:503,json:{error:'retry'}});
   const url=new URL(route.request().url());
   url.searchParams.set('paperId',a.id);
   const response=await route.fetch({url:url.toString()});
   const json=await response.json();
   json.monitor.resolvedPaperId=a.id;
   return route.fulfill({response,json});
 });
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 await page.goto('/#paper/'+b.id+'?space=acceptance-library&from=library');
 const notice=page.locator('.pi-navigation-notice');
 await expect(notice).toContainText('论文暂时无法读取');
 await expect(page.locator('.v2-paper-head h1')).toHaveCount(0);
 mode='merged';
 await notice.getByRole('button',{name:'重试'}).click();
 await expect(page.locator('.v2-paper-head h1')).toHaveText(a.title);
 await expect(notice).toHaveCount(0);
 expect(new URL(page.url()).hash).toContain('#paper/'+a.id+'?');
});
