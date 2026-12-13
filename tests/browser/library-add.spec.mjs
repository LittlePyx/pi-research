import {test,expect} from '@playwright/test';

const button=(target,name)=>target.getByRole('button',{name,exact:true});
const panel=page=>page.locator('.pi-library-add');
const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);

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
 await expect(add).toContainText('未评审');
 expect(await overflow(page)).toBe(false);
 await button(add,'保存并阅读').click();
 await expect(page.locator('.v2-paper-head h1')).toContainText('Stable estimates');
 await expect(page.locator('.v2-paper-head')).toContainText('手动添加 · 未评审');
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
