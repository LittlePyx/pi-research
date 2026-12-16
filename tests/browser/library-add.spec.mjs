import {test,expect} from '@playwright/test';

const button=(target,name)=>target.getByRole('button',{name,exact:true});
const panel=page=>page.locator('.pi-library-add');
const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);

test('an owned library link restores its search without fetching Today or waiting for the monitor',async({page})=>{
 const release=Promise.withResolvers(),requested=Promise.withResolvers();
 const searches=[],today=[],errors=[];
 const monitor=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/monitor'&&r.request().method()==='GET');
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{
   const url=new URL(r.url());
   if(url.pathname==='/api/library/search')searches.push({queryInUrl:url.searchParams.has('q'),read:r.method()==='POST'?r.postDataJSON()?.fields?.q:null});
   if(['/api/task-brief','/api/workspace-continuation','/api/live-recommendations'].includes(url.pathname))today.push(url.pathname);
 });
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
   if(route.request().method()==='GET'){
     requested.resolve();
     await release.promise;
   }
   await route.continue().catch(()=>{});
 });
 try{
   await page.goto('/__acceptance/start');
   await requested.promise;
   await expect(page.locator('.pi-library-search input')).toHaveValue('erasure');
   await expect(page.locator('[data-library-paper]').first()).toBeVisible();
   expect(searches).toEqual([{queryInUrl:false,read:'erasure'}]);
   expect(today).toEqual([]);
 }finally{release.resolve()}
 await (await monitor).finished();
 // Let a second debounced search have time to fire when the first snapshot arrives.
 await page.waitForTimeout(450);
 await expect(page.locator('.pi-library-search input')).toHaveValue('erasure');
 expect(today).toEqual([]);
 expect(searches).toEqual([{queryInUrl:false,read:'erasure'}]);
 expect(errors).toEqual([]);
});

test('a library link outside the directory never looks up its query in another space',async({page})=>{
 await page.goto('/__acceptance/empty-library');
 await expect(page.locator('.pi-library-workspace')).toContainText('论文库还是空的');
 const requests=[];
 page.on('request',r=>{
   const path=new URL(r.url()).pathname;
   if(['/api/library/search','/api/task-brief','/api/workspace-continuation','/api/monitor'].includes(path))requests.push(path);
 });
 await page.goto('/?lang=zh&workspace-access=1#library?space=71dad568-2351-437d-a400-15755dff0001&q=unavailable-document');
 await expect(page.locator('.pi-link-recovery h1')).toHaveText('当前工作区无法访问这个链接');
 await expect(page.locator('.pi-library-search input')).toHaveCount(0);
 await expect(page.locator('.pi-manual-library')).toHaveCount(0);
 await page.waitForTimeout(450);
 expect(requests).toEqual([]);
});

test('a confirmed save never brings back the empty library while a slow count is pending',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 await page.goto('/__acceptance/empty-library');
 const library=page.locator('.pi-library-workspace'),all=library.locator('.v2-library-tabs button').first();
 await expect(library).toContainText('论文库还是空的');
 const gate=Promise.withResolvers();
 let saves=0,reads=0,unavailable=isMobile;
 page.on('request',r=>{if(r.url().endsWith('/api/library/add')&&r.postDataJSON()?.action==='save')saves++});
 await page.route(url=>url.pathname==='/api/library/search',async route=>{
   reads++;await gate.promise;
   if(unavailable)await route.fulfill({status:503,json:{error:'Unavailable'}}).catch(()=>{});
   else await route.continue().catch(()=>{});
 });
 try{
   await button(library,'添加论文').click();
   const add=panel(page),field=add.getByRole('textbox');
   await field.fill('10.5555/manual.001');await field.press('Enter');
   await button(add,'保存并阅读').click();
   await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
   await page.locator('.v2-back:visible').filter({hasText:'论文库'}).click();
   await expect(library).toBeVisible();
   await button(library,'添加论文').click();
   await field.fill('doi:10.5555/MANUAL.001');await field.press('Enter');
   await expect(add).toContainText('论文已在库中');
   await expect.poll(()=>reads).toBeGreaterThan(0);
   await expect(all).toHaveText(/全部发现\s*—$/);
   await expect(library.locator('.pi-library-result-count')).toContainText('正在查询全库');
   await button(add,'取消').click();
   await expect(library).not.toContainText('论文库还是空的');
   gate.resolve();
   if(isMobile){
     await expect(library.locator('.pi-library-result-count')).toContainText('全库查询暂未成功');
     await expect(all).toHaveText(/全部发现\s*—$/);
     await expect(library).not.toContainText('论文库还是空的');
     unavailable=false;
     await button(library,'重试查询').click();
   }
   await expect(all).toHaveText(/全部发现\s*1$/);
   await expect(library.locator('[data-library-paper]')).toHaveCount(1);
   expect(saves).toBe(1);expect(await overflow(page)).toBe(false);
 }finally{gate.resolve()}
});

test('an empty library accepts one DOI without a model, saves a private note and reopens the same paper',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:780});
 const calls=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',r=>{
  const p=new URL(r.url()).pathname;
  if(p==='/api/library/add'||p==='/api/model-settings'||p==='/api/monitor'&&r.method()==='POST')calls.push([p,r.postDataJSON()?.action]);
 });
 await page.goto('/__acceptance/empty-library');
 const library=page.locator('.pi-library-workspace');
 await expect(library).toContainText('论文库还是空的');
 await expect(library).not.toContainText('当前筛选没有匹配论文');
 await button(library,'添加第一篇论文 →').click();
 const add=panel(page),field=add.getByRole('textbox'),look=button(add,'查找论文');
 await expect(field).toBeFocused();
 await field.fill('https://example.org/bad?id=private');
 await look.click();await expect(add.getByRole('alert')).toContainText('单个 DOI');
 expect(calls.filter(([path])=>path==='/api/library/add')).toHaveLength(0);
 await field.fill('https://doi.org/10.5555/manual.001?unused=1#reader');
 const [request]=await Promise.all([page.waitForRequest(r=>r.url().endsWith('/api/library/add')),look.click()]);
 expect(request.postData()).not.toContain('unused');
 await expect(add.getByRole('heading')).toContainText('Stable estimates');
 await expect(add).toContainText('Ada Li');
 await expect(add).toContainText('2024-03');
 await expect(add).toContainText('含来源摘要');
 await expect(add).toContainText('Pi 尚未评估');
 expect(await overflow(page)).toBe(false);
 await button(add,'保存并阅读').click();
 await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
 await expect(page.locator('.v2-paper-head')).toContainText('手动添加 · Pi 尚未评估');
 await expect(page.locator('.pi-paper-abstract')).toContainText('0 < ε < 1 and r > k');
 await expect(page.locator('.v2-original-link')).toHaveAttribute('href','https://doi.org/10.5555/manual.001');
 const here=page.url();
 await button(page,'笔记').click();
 const note='核对定理条件。不要把期望界当作一致界。';
 await page.locator('.pi-paper-reading-tools textarea').fill(note);
 await button(page,'保存笔记').click();
 await expect(page.getByRole('region',{name:'读后下一步'})).toBeVisible();
 await page.reload();await expect(page.locator('.pi-paper-reading-tools textarea')).toHaveValue(note);
 await page.locator('.v2-back:visible').filter({hasText:'论文库'}).click();
 await expect(library.locator('[data-library-paper]')).toHaveCount(1);
 await expect(library.locator('.v2-library-paper-meta')).toHaveText(/2024年3月$/);
 await expect(library.locator('.pi-library-pagination')).toHaveCount(0);
 await expect(library.locator('.pi-library-result-count')).toContainText('1 篇论文');
 await button(library,'添加论文').click();
 await field.fill('doi:10.5555/MANUAL.001');await field.press('Enter');
 await expect(add).toContainText('论文已在库中');
 await expect(button(add,'保存并阅读')).toHaveCount(0);
 await button(add,'打开论文').click();
 await expect(page).toHaveURL(here);
 await button(page,'笔记').click();
 await expect(page.locator('.pi-paper-reading-tools textarea')).toHaveValue(note);
 expect(calls.filter(([p,a])=>p==='/api/library/add'&&a==='save')).toHaveLength(1);
 expect(calls.filter(([p,a])=>p==='/api/model-settings'&&a||p==='/api/monitor'&&/scan|start|resume/.test(a||''))).toEqual([]);
 expect(errors).toEqual([]);
});

test('the manual library identifies an absent abstract and a withdrawn work and explains versioned arXiv links',async({page})=>{
 await page.goto('/__acceptance/empty-library');
 await button(page,'添加论文').click();
 const add=panel(page),field=add.getByRole('textbox');
 for(const [id,reason] of [['missing','没有找到'],['withdrawn','撤稿']]){
  await field.fill('10.5555/manual.'+id);await field.press('Enter');
  await expect(add.getByRole('alert')).toContainText(reason);
  await expect(button(add,'保存并阅读')).toHaveCount(0);
 }
 await field.fill('10.5555/manual.brief');await field.press('Enter');
 await expect(add).toContainText('来源未提供可用摘要');
 await field.fill('https://arxiv.org/pdf/2401.12345v2.pdf');
 await expect(add.getByRole('heading')).toHaveCount(0);
 await expect(add).toContainText('v2');
 await field.press('Enter');
 await expect(add.getByRole('heading')).toContainText('A preprint');
 await expect(add.locator('a[href="https://arxiv.org/abs/2401.12345"]')).toBeVisible();
 await button(add,'保存并阅读').click();
 await expect(page.locator('.v2-paper-head h1')).toContainText('A preprint');
 await expect(page.locator('.v2-original-link')).toHaveAttribute('href','https://arxiv.org/abs/2401.12345');
});

for(const en of [false,true])test('a new guest reaches the manual paper form directly without configuring a model '+(en?'EN':'ZH'),async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:620});
 await page.setExtraHTTPHeaders({'X-Acceptance-Credential':'none'});
 const forbidden=[];
 await page.route(url=>['/api/model-settings','/api/monitor'].includes(url.pathname),async route=>{
   const req=route.request();
   if(req.method()!=="GET"||new URL(req.url()).searchParams.has('verify')){
     forbidden.push(new URL(req.url()).pathname);return route.abort();
   }
   return route.continue();
 });
 await page.goto('/');
 await page.getByRole('textbox',{name:'空间名称'}).fill('Low rank approximation');
 if(en)await button(page,'EN').click();
 await expect(page.locator('.pi-welcome-form-note')).toContainText(en?'without a model':'添加论文无需模型');
 await button(page,en?'Create & enter space':'创建并进入空间').click();
 const direct=button(page.locator('.pi-first-scan'),en?'Add a paper':'添加已有论文');
 await expect(direct).toBeInViewport();
 expect(await overflow(page)).toBe(false);
 if(en){
   await button(page,'Explore first').click();
   await button(page.locator('.pi-first-return'),'Add a paper').click();
 }else await direct.click();
 const field=panel(page).getByRole('textbox');
 await expect(field).toBeFocused();
 await expect(field).toBeInViewport();
 await expect(page).toHaveURL(/#library\?/);
 expect(await overflow(page)).toBe(false);
 await field.fill('10.5555/manual.001');
 await field.press('Enter');
 await expect(panel(page).getByRole('heading')).toContainText('Stable estimates');
 await button(panel(page),en?'Save and read':'保存并阅读').click();
 await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
 expect(await overflow(page)).toBe(false);
 expect(forbidden).toEqual([]);
});

for(const slow of ['figures','source'])test('an imported paper leads with its abstract and keeps a keyboard path to figures with delayed '+slow,async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 let release;
 const waiting=new Promise(resolve=>{release=resolve});
 const source='The experiment reduces estimation error for all three cases. '.repeat(22);
 await page.route(url=>url.pathname==='/api/paper-reading',async route=>{
   if(slow==='source')await waiting;
   await route.fulfill({json:{paper:{abstractText:source,analysisSource:'library'},recovery:null}});
 });
 await page.route(url=>url.pathname==='/api/paper-figure',async route=>{
   if(slow==='figures')await waiting;
   await route.fulfill({json:{status:'no_figure',figure:null}});
 });
 try{
   await page.goto('/__acceptance/empty-library');
   await button(page,'添加论文').click();
   const add=panel(page),field=add.getByRole('textbox');
   await field.fill('10.5555/manual.001');
   await field.press('Enter');
   await button(add,'保存并阅读').click();
   await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
   const body=page.locator('.pi-paper-abstract');
   const jump=button(body,'图表');
   const target=page.locator('#pi-import-figures');
   await expect(jump).toBeVisible();
   if(slow==='source')await expect(target).toBeHidden();
   if(slow==='figures')await expect(body).toContainText('estimation error');
   release();
   await expect(body).toContainText('estimation error');
   await expect(body.locator('p').first()).toBeInViewport();
   await expect(target).toBeVisible();
   const distance=()=>page.evaluate(()=>document.getElementById('pi-import-figures').getBoundingClientRect().top-
      document.querySelector('.pi-paper-abstract').getBoundingClientRect().bottom);
   expect(await distance()).toBeGreaterThan(0);
   await jump.press('Enter');
   await expect(target).toBeFocused();
   await expect(target).toBeInViewport();
   expect(await overflow(page)).toBe(false);
 }finally{release()}
});


test('jumping before the gallery arrives keeps loading, retry and the original image in view',async({page,isMobile},testInfo)=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 const gallery=Promise.withResolvers(),image=Promise.withResolvers();
 const figure=label=>({label,caption:'Measured levels across the catchment.',
   url:'https://figures.example.test/'+label+'.svg',sourceUrl:'https://doi.org/10.5555/manual.001#figure-'+label});
 const source='The experiment reduces estimation error for all three cases. '.repeat(22);
 let requests=0;
 await page.route(url=>url.pathname==='/api/paper-reading',r=>r.fulfill({json:{paper:{abstractText:source,analysisSource:'library'},recovery:null}}));
 await page.route(url=>url.pathname==='/api/paper-figure',async route=>{
   await gallery.promise;
   await route.fulfill({json:{status:'available',figure:figure('1'),moreFigures:[figure('2'),figure('3')]}});
 });
 await page.route(url=>url.hostname==='figures.example.test',async route=>{
   requests++;
   if(!new URL(route.request().url()).searchParams.has('pi-figure-retry'))await image.promise;
   await route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><rect width="480" height="240" fill="teal"/></svg>'}).catch(()=>{});
 });
 try{
   await page.goto('/__acceptance/empty-library');
   await button(page,'添加论文').click();
   const add=panel(page), field=add.getByRole('textbox');
   await field.fill('10.5555/manual.001');
   await field.press('Enter');
   await button(add,'保存并阅读').click();
   const body=page.locator('.pi-paper-abstract'),target=page.locator('#pi-import-figures');
   await expect(body).toContainText('estimation error');
   await button(body,'图表').click();
   await expect(target).toBeFocused();
   gallery.resolve();
   const current=target.locator('.pi-figure-slide').first();
   const retry=button(current,'重新加载未完成的图片');
   const state=current.getByText(/正在载入原图/);
   const bounds=loc=>loc.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:innerHeight};
   });
   await expect(state).toBeVisible();
   const wait=await bounds(state);
   await expect(retry).toBeVisible();
   const slow=await bounds(retry);
   console.log('figure position',JSON.stringify({wait,slow}));
   await page.screenshot({path:testInfo.outputPath('incomplete.png')});
   expect(requests).toBe(1);
   await expect(target).toBeFocused();
   expect(wait.bottom).toBeLessThanOrEqual(wait.height);
   expect(slow.bottom).toBeLessThanOrEqual(slow.height);
   expect(slow.top).toBeGreaterThanOrEqual(60);
   await retry.click();
   await expect(current.getByText(/点击放大/)).toBeVisible();
   await expect(current.locator('img')).toBeInViewport({ratio:0.95});
   await expect(current.getByRole('link',{name:'查看原文图注'})).toHaveAttribute('href',figure('1').sourceUrl);
   expect(requests).toBe(2);
   expect(await overflow(page)).toBe(false);
   await page.screenshot({path:testInfo.outputPath('completed.png')});
 }finally{gallery.resolve();image.resolve()}
});

test('opening a saved paper retries only a transient read, and shows the saved abstract while reader code loads',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 let focusReads=0, saves=0, reading=0, chunk=0;
 const gate=Promise.withResolvers();
 await page.route(url=>url.pathname.includes('/paper-reading-content-')&&url.pathname.endsWith('.js'),async route=>{
   chunk++;await gate.promise;await route.continue().catch(()=>{});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.has('paperId'),async route=>{
   expect(route.request().method()).toBe('GET');
   expect(new URL(route.request().url()).searchParams.get('view')).toBe('paper');
   if(++focusReads===1)return route.fulfill({status:503,headers:{'Retry-After':'1'},json:{code:'workspace_busy'}});
   await route.continue();
 });
 page.on('request',r=>{if(r.url().endsWith('/api/library/add')&&r.postDataJSON()?.action==='save')saves++});
 await page.route(url=>url.pathname==='/api/paper-reading',async route=>{
   if(++reading===1)return route.fulfill({status:503,json:{code:'workspace_busy'}});
   await route.fulfill({json:{paper:{abstractText:'Recovered version of this abstract. '.repeat(14),analysisSource:'library'},recovery:null}});
 });
 try{
   await page.goto('/__acceptance/empty-library');
   await button(page,'添加论文').click();
   const add=panel(page),field=add.getByRole('textbox');
   await field.fill('10.5555/manual.001');await field.press('Enter');
   const began=Date.now();
   await button(add,'保存并阅读').click();
   await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
   const saved=page.locator('.pi-paper-abstract[data-saved-preview]');
   await expect(saved).toContainText('0 < ε < 1 and r > k');
   await expect(saved).toBeInViewport();
   expect(Date.now()-began).toBeGreaterThanOrEqual(1000);
   expect(chunk).toBeGreaterThan(0);expect(focusReads).toBe(2);expect(saves).toBe(1);
   expect(reading).toBe(0);expect(await overflow(page)).toBe(false);
   gate.resolve();
   await expect(page.locator('.pi-paper-abstract')).toContainText('Recovered version');
   expect(reading).toBe(2);expect(saves).toBe(1);
   await expect(saved).toHaveCount(0);
 }finally{gate.resolve()}
});

test('a denied paper read cannot repeat a save, reveal the abstract or trigger a background retry',async({page})=>{
 let opens=0,saves=0;
 page.on('request',r=>{if(r.url().endsWith('/api/library/add')&&r.postDataJSON()?.action==='save')saves++});
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.has('paperId'),async route=>{
   opens++;await route.fulfill({status:403,json:{error:'Denied'}});
 });
 await page.goto('/__acceptance/empty-library');
 await button(page,'添加论文').click();
 const add=panel(page),field=add.getByRole('textbox');
 await field.fill('10.5555/manual.001');await field.press('Enter');
 await button(add,'保存并阅读').click();
 await expect(add.getByRole('alert')).toContainText('暂时无法打开');
 await expect(button(add,'打开论文')).toBeVisible();
 await expect(button(add,'保存并阅读')).toHaveCount(0);
 expect(opens).toBe(1);expect(saves).toBe(1);
 await expect(page.locator('.v2-paper-head')).toHaveCount(0);
 await expect(page.getByText(/0 < ε < 1 and r > k/)).toHaveCount(0);
});

test('returning before a first scan lets the owner read a manual paper from Today',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:760});
 const errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{
   const p=new URL(r.url()).pathname;
   if(p==='/api/model-settings'||p==='/api/monitor'&&r.method()==='POST'&&r.postDataJSON()?.action!=='read')writes.push(p);
 });
 await page.goto('/__acceptance/empty-library');
 const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
 expect(space).toBeTruthy();
 await button(page.locator('.pi-library-workspace'),'添加第一篇论文 →').click();
 const add=panel(page),input=add.getByRole('textbox');
 await input.fill('10.5555/manual.001');
 await input.press('Enter');
 await button(add,'保存并阅读').click();
 await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
 const saved=new URL(page.url()).hash.split('?')[0];
 await page.goto('/?lang=zh#today?space='+space);
 const card=page.getByRole('region',{name:'手动添加的论文',exact:true});
 await expect(card).toBeVisible({timeout:6000});
 await expect(card).toContainText('手动添加 · Pi 尚未评估');
 const title=card.getByRole('button',{name:/Stable estimates/});
 await expect(title).toBeInViewport();
 expect(await overflow(page)).toBe(false);
 await title.focus();
 await page.keyboard.press('Enter');
 await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
 await expect(page.locator('.pi-paper-abstract')).toContainText('0 < ε < 1 and r > k');
 expect(new URL(page.url()).hash.split('?')[0]).toBe(saved);
 expect(new URL(page.url()).hash).toContain('from=today');
 await page.goBack();
 await expect(card).toBeVisible();
 await button(card,'打开论文库').click();
 await expect(page.locator('.v2-library-paper-main')).toContainText('Stable estimates');
 await expect(panel(page).getByRole('textbox')).toHaveCount(0);
 expect(await overflow(page)).toBe(false);
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});
