import {test,expect} from '@playwright/test';

async function workspaceFixture(page,{connected=true,afterSave={}}={}){
 await page.goto('/__acceptance/start');
 const a='acceptance-library',b='acceptance-alternate';
 const monitor=(await (await page.request.get('/api/monitor?spaceId='+a,{maxRetries:1})).json()).monitor;
 const spaces=(await (await page.request.get('/api/spaces',{maxRetries:1})).json()).spaces;
 const names={[a]:'First lab',[b]:'Other lab'};
 const source=journal=>({...monitor,status:'ready',scanJob:null,throttled:false,analysisBudget:{available:true,backgroundAvailable:true},
  automation:{...monitor.automation,userEnabled:false,enabled:false},
  preferences:{...monitor.preferences,userModified:true,priorityVenues:[journal],trackedAuthors:[]}});
 const all=page.locator('.v2-space-switch');
 const menu=page.getByRole('button',{name:'菜单',exact:true});
 const loads=[],writes=[],scans=[],preferences=[];
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 const model={configured:connected,model:connected?'deepseek-flash':null,provider:connected?'deepseek':null,source:connected?'browser':null};
 await page.route(url=>url.pathname==='/api/model-settings',route=>route.fulfill({json:model}));
 await page.route('**/api/spaces',route=>route.fulfill({json:{modelConfigured:connected,modelCredentialSource:model.source,
   spaces:[a,b].map(id=>({...spaces[0],id,name:names[id]}))}}));
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
   const req=route.request();
   if(req.method()==='PATCH'){
     writes.push(req.postDataJSON().spaceId);
     preferences.push(req.postDataJSON());
     await pending;
     return route.fulfill({json:{monitor:{...source('Old response from first lab'),...afterSave}}});
   }
   if(req.method()==='POST'){
     const body=req.postDataJSON();
     if(body.trigger==='manual')scans.push(body);
     return route.fulfill({json:{monitor:source('Journal A')}});
   }
   if(req.method()!=='GET')return route.abort();
   const id=new URL(req.url()).searchParams.get('spaceId');
   loads.push(id);
   return route.fulfill({json:{monitor:source(id===b?'Journal B':'Journal A')}});
 });
 const switchTo=async id=>{
   if(await menu.isVisible())await menu.click();
   await all.click();
   await page.locator('.pi-space-select').filter({hasText:names[id]}).click();
   await expect(page.locator('[data-pi-dialog="space"]')).toHaveCount(0);
   await expect(all).toContainText(names[id]);
 };
 const sources=async id=>{
   await page.evaluate(id=>{window.location.hash='#today?space='+id+'&panel=discovery'},id);
   const button=page.getByRole('button',{name:'设置重点来源',exact:true});
   await expect(button).toBeEnabled();
   await button.click();
   const modal=page.locator('[data-pi-dialog="sources"]');
   await modal.getByRole('button',{name:'来源与作者',exact:true}).click();
   await expect(modal.locator('textarea').first()).toHaveValue(id===b?'Journal B':'Journal A');
   return modal;
 };
 await page.goto('/?visit=qa#today?space='+a+'&panel=discovery');
 await expect(all).toContainText(names[a]);
 return {a,b,sources,switchTo,loads,writes,release,preferences,scans};
}

for(const back of [false,true])test('a late source save cannot change '+(back?'a reopened visit':'a different workspace'),async({page})=>{
 const {a,b,sources,switchTo,loads,writes,release}=await workspaceFixture(page);
 try{
  const original=await sources(a);
  await original.getByRole('button',{name:/^保存关注来源/}).click();
  await expect.poll(()=>writes.length).toBe(1);
  await page.keyboard.press('Escape');
  await expect(original).toHaveCount(0);
  await switchTo(b);
  await expect.poll(()=>loads.at(-1)).toBe(b);
  if(back){await switchTo(a);await expect.poll(()=>loads.at(-1)).toBe(a)}
  const target=back?a:b;
  const next=await sources(target);
  const saved=page.waitForResponse(response=>response.url().endsWith('/api/monitor')&&response.request().method()==='PATCH');
  release();
  await (await saved).finished();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  // If a pending response closed the new editor, collect its persisted
  // source too. Preserve the failure even when the next open is correct.
  if(!(await next.isVisible())){await sources(target);throw Error('A stale response closed the new editor')}
  await expect(next).toBeVisible();
  await expect(next.locator('textarea').first()).toHaveValue(back?'Journal A':'Journal B');
  await expect(next.getByRole('button',{name:/^保存关注来源/})).toBeEnabled();
  await page.keyboard.press('Escape');
  await sources(target);
  expect(writes).toEqual([a]);
  await expect(page.getByText('关注来源已保存',{exact:true})).toHaveCount(0);
 }finally{release()}
});

for(const delayed of ['discovery records','review panel'])test(`${delayed} arriving during a press leave the source button under the pointer`,async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 const hold=Promise.withResolvers();
 const records=delayed==='discovery records';
 let waiting=false;
 if(!records)await page.route(url=>/\/quality-review-status-[^/]+\.js$/.test(url.pathname),async route=>{
   waiting=true;
   await hold.promise;
   await route.continue();
 });
 const question='Which measurements support the result?';
 await page.route(url=>url.pathname==='/api/research-entry',async route=>{
   if(records){waiting=true;await hold.promise}
   await route.fulfill({json:{goal:records?{id:'test-goal',trackId:'test-track',question,scope:question,status:'active',monitoringStatus:'active'}:null,papers:[]}}).catch(()=>{});
 });
 await page.route(url=>url.pathname==='/api/problem-discovery',route=>route.fulfill({json:{job:null}}));
 try{
   await workspaceFixture(page);
   const button=page.getByRole('button',{name:'设置重点来源',exact:true});
   await expect(button).toBeEnabled();
   await expect.poll(()=>waiting).toBe(true);
   const loading=page.locator('.pi-today-discovery .pi-deferred-surface');
   await expect(loading).toHaveCount(records?0:1);
   await button.scrollIntoViewIfNeeded();
   const box=await button.boundingBox();
   const x=box.x+box.width/2,y=box.y+box.height/2;
   await page.mouse.move(x,y);
   await page.mouse.down();
   hold.resolve();
   if(records)await expect(page.locator('.pi-question-discovery')).toContainText('最近任务没有保存');
   await expect(loading).toHaveCount(0);
   const onTarget=await button.evaluate((el,[x,y])=>el.contains(document.elementFromPoint(x,y)),[x,y]);
   await page.mouse.up();
   expect(onTarget).toBe(true);
   await expect(page.locator('[data-pi-dialog="sources"]')).toBeVisible();
 }finally{hold.resolve()}
});

test('selecting the current workspace keeps its saved content available',async({page})=>{
 const {a,sources,switchTo}=await workspaceFixture(page);
 await sources(a);await page.keyboard.press('Escape');
 await switchTo(a);
 await sources(a);
});
test('editing while a source save is in flight keeps the new unsaved text',async({page})=>{
 const {a,release,writes,sources,scans}=await workspaceFixture(page);
 try{
   const editor=await sources(a);
   const field=editor.locator('textarea').first();
   await field.fill('Journal A edited');
   const save=editor.locator('button[type="submit"]');
   await save.click();
   await expect.poll(()=>writes.length).toBe(1);
   await field.fill('A later choice');
   release();
   await expect(save).toBeEnabled();
   await expect(field).toHaveValue('A later choice');
   expect(scans).toHaveLength(0);
 }finally{release()}
});

test('save and scan goes through a single manual start after saving the choices',async({page})=>{
 const {a,release,sources,scans,preferences}=await workspaceFixture(page);
 try{
   const modal=await sources(a);
   await modal.locator('textarea').first().fill('Journal A edited');
   await modal.getByRole('button',{name:'保存并扫描',exact:true}).click();
   await expect.poll(()=>preferences.length).toBe(1);
   expect(scans).toHaveLength(0);
   release();
   await expect(modal).toHaveCount(0);
   await expect.poll(()=>scans.length).toBe(1);
   expect(scans[0]).toMatchObject({spaceId:a,action:'start',trigger:'manual',force:true});
   expect(preferences[0].priorityVenues).toEqual(['Journal A edited']);
   expect(preferences[0]).not.toHaveProperty('rescan');
 }finally{release()}
});

test('save and scan preserves the sources and asks an unconnected visitor to set up a model',async({page})=>{
 const {a,sources,release,scans,writes}=await workspaceFixture(page,{connected:false});
 try{
   const modal=await sources(a);
   await expect(modal.getByText('连接模型后可手动扫描',{exact:true})).toBeVisible();
   await modal.getByRole('button',{name:'保存并扫描',exact:true}).click();
   await expect.poll(()=>writes.length).toBe(1);
   release();
   const settings=page.getByRole('dialog',{name:'AI 模型设置'});
   await expect(settings).toBeVisible();
   await expect(settings).toContainText('扫描尚未开始');
   await expect(settings.getByRole('button',{name:'连接 ChatGPT，使用站点 DeepSeek'})).toBeVisible();
   expect(scans).toHaveLength(0);
 }finally{release()}
});

for(const [name,afterSave,reason] of [
  ['cooldown',{throttled:true,retryAfterMinutes:37,automationDeferred:false},'约 37 分钟后可再扫描'],
  ['analysis limit',{analysisBudget:{available:false}},'今日扫描额度已用完'],
  ['concurrent scan',{status:'scanning'},'已有扫描在进行']
])test('save and scan honours the latest '+name+' returned when the save completes',async({page})=>{
 const {a,sources,release,scans,writes}=await workspaceFixture(page,{afterSave});
 try{
   const modal=await sources(a);
   await modal.getByRole('button',{name:'保存并扫描',exact:true}).click();
   await expect.poll(()=>writes.length).toBe(1);
   release();
   await expect(modal).toHaveCount(0);
   await expect(page.getByText('关注来源已保存。'+reason+'。',{exact:true})).toBeVisible();
   expect(scans).toHaveLength(0);
 }finally{release()}
});
