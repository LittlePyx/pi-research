import {expectCenteredDialog} from './assert-centered-dialog.mjs';
import { test, expect } from '@playwright/test';

test('workspace dialogs open centered and restore keyboard focus on dismissal',async({page})=>{
 await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='POST'?route.abort():route.continue());
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const openAndClose=async(trigger,id)=>{
  await trigger.click();
  const dialog=page.locator(`[data-pi-dialog="${id}"]`);
  await expect(dialog).toHaveAttribute('aria-modal','true');
  await expectCenteredDialog(dialog.locator(':scope > div'));
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const source=await trigger.isVisible()?trigger:page.getByRole('button',{name:'菜单',exact:true});
  if(id!=='feedback')await expect(source).toBeFocused();
 };
 const ask=page.getByRole('button',{name:'询问 Pi',exact:true});
 await openAndClose(ask,'ask');
 await expect(ask).toBeFocused();

 const menu=page.getByRole('button',{name:'菜单',exact:true}),sidebar=page.locator('.v2-sidebar');
 if(await menu.isVisible())await menu.click();
 await openAndClose(sidebar.getByRole('button',{name:'打开 AI 模型设置',exact:true}),'model');
 if(await menu.isVisible())await menu.click();
 const spaces=sidebar.getByRole('button',{name:/切换或管理研究空间/});
 await expect(spaces).toHaveCount(1);
 await expect(sidebar.locator('.v2-account')).toHaveCount(0);
 await openAndClose(spaces,'space');
 if(await menu.isVisible())await menu.click();
 await sidebar.getByRole('button',{name:'研究记忆',exact:true}).click();
 await openAndClose(page.getByRole('button',{name:'补充资料',exact:true}),'import');
 await openAndClose(page.getByRole('button',{name:'关注来源',exact:true}),'sources');

 const paper=await (await page.request.get('/api/monitor?spaceId=acceptance-library')).json();
 await page.goto('/#paper/'+paper.monitor.historyPapers[0].id+'?space=acceptance-library&from=library');
 await page.getByLabel('更多操作',{exact:true}).click();
 const feedback=page.getByRole('button',{name:'标记与我相关',exact:true});
 await openAndClose(feedback,'feedback');
});

test('an owned deep link takes priority over the browser default and a foreign link offers recovery',async({page})=>{
  const own='acceptance-second-space',other='acceptance-unavailable-space';
  await page.goto('/__acceptance/start');
  await page.evaluate(()=>localStorage.setItem('pi-active-space','acceptance-library'));
  await page.route('**/api/spaces',async route=>{
    if(route.request().method()!=='GET')return route.continue();
    const response=await route.fetch(),body=await response.json();
    return route.fulfill({response,json:{...body,spaces:[...body.spaces,{...body.spaces[0],id:own,name:'链接指定的空间'}]}});
  });
  const opening = page.waitForRequest(req => {
    const url = new URL(req.url());
    return req.method() === 'GET' && url.pathname === '/api/monitor' && url.searchParams.get('spaceId') === own;
  });
  await page.goto('/?acceptance=linked#today?space='+own);
  await opening;
  await expect(page.locator('.v2-space-switch')).toContainText('链接指定的空间');
  await expect(page.locator('.pi-navigation-notice')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp('space='+own+'$'));

  const calls=[];
  await page.route(url=>['/api/monitor','/api/task-brief','/api/model-settings'].includes(url.pathname),route=>{
    calls.push(new URL(route.request().url()).pathname);
    return route.continue();
  });
  await page.goto('/?acceptance=unavailable#today?space='+other);
  const notice=page.getByRole('alert').filter({hasText:'当前工作区无法访问这个链接'});
  await expect(notice).toBeVisible();
  await expect(page.locator('main.v2-today,.v2-sidebar,.v2-topbar')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await notice.getByRole('button',{name:'访问与恢复',exact:true}).click();
  const signIn=page.getByRole('link',{name:'登录 ChatGPT',exact:true});
  const url=new URL(await signIn.getAttribute('href'),page.url());
  expect(url.searchParams.get('return_to')).toBe('/?workspace-access=1#today?space='+other+'&tab=start');
  await expect(page).toHaveURL(new RegExp('space='+other+'$'));
  expect(calls).toEqual([]);
  await notice.getByRole('button',{name:'返回当前空间'}).click();
  await expect(page.locator('main.v2-today')).toBeVisible();
  await expect.poll(()=>calls.includes('/api/monitor')).toBe(true);
  await page.goBack();
  await expect(notice).toBeVisible();
  await page.goForward();
  await expect(page.locator('main.v2-today')).toBeVisible();
});

test('a fresh browser opening a Today link reaches account recovery with the original link',async({page})=>{
  const foreign='acceptance-unavailable-space';
  await page.goto('/#today?space='+foreign);
  await expect(page.getByRole('heading',{name:'回到你的研究',exact:true})).toBeVisible();
  const signIn=page.getByRole('link',{name:'登录 ChatGPT',exact:true});
  const url=new URL(await signIn.getAttribute('href'),page.url());
  expect(url.searchParams.get('return_to')).toBe('/?workspace-access=1#today?space='+foreign+'&tab=start');
  await expect(page.getByRole('textbox',{name:'空间名称'})).toBeHidden();
});

async function research(page) {
  await page.locator('.v2-app.pi-workspace').waitFor();
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  if(await menu.isVisible())await menu.click();
  await page.getByRole('navigation',{name:'主导航'}).getByRole('button',{name:'研究',exact:true}).click();
}

test('a new visitor can enter Research with an empty space and recover from busy storage',async({page})=>{
  await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library');
  await expect(page.getByRole('heading',{name:'开始你的研究',exact:true})).toBeVisible();
  await page.getByRole('textbox',{name:'空间名称'}).fill('访客导航验收');
  await page.getByRole('textbox',{name:'研究方向'}).fill('有限码长条件和通信误差');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  let busy=true;
  await page.route('**/api/research-map',route=>{
    if(!busy||route.request().postDataJSON()?.action!=='read')return route.continue();
    busy=false;
    return route.fulfill({status:503,headers:{'Retry-After':'10'},json:{code:'workspace_busy'}});
  });
  const mapWrites=[];
  page.on('request',request=>{if(new URL(request.url()).pathname==='/api/research-map'&&request.method()!=='GET'&&request.postDataJSON()?.action!=='read')mapWrites.push(request.postDataJSON()?.action);});
  await research(page);
  await expect(page.getByRole('heading',{name:'研究路线',exact:true})).toBeVisible();
  await expect(page.getByRole('alert').filter({hasText:'研究数据暂时繁忙'})).toBeVisible();
  await page.getByRole('button',{name:'重试读取路线'}).click();
  await expect(page.getByRole('heading',{name:'你想研究什么？'})).toBeVisible();
  await expect(page.getByRole('button',{name:'帮我梳理方向',exact:true})).toBeEnabled();
  expect(mapWrites).toEqual([]);
});

test('a transient map read recovers and progress is one step from materials',async({page},info)=>{
  await page.goto('/__acceptance/start');
  let attempts=0;
  await page.route('**/api/research-map',route=>{
    if(route.request().method()==='POST' && route.request().postDataJSON()?.action==='read' && ++attempts===1)
      return route.abort('connectionreset');
    return route.continue();
  });
  await research(page);
  await page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
  expect(attempts).toBeGreaterThanOrEqual(2);
  const nav=page.getByRole('navigation',{name:'路线工作台'});
  await nav.getByRole('button',{name:'研究进展'}).click();
  await expect(page.getByRole('heading',{name:'研究进展',exact:true})).toBeVisible();
  await expect(nav.getByRole('button',{name:'研究进展'})).toHaveAttribute('aria-current','page');
  await nav.screenshot({path:info.outputPath('route-navigation.png')});
  await nav.getByRole('button',{name:'材料'}).click();
  await expect(page.getByRole('heading',{name:'路线材料',exact:true})).toBeVisible();
});
test('research design resumes, refines the goal and saves only the approved route',async({page})=>{
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('量子');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await page.getByRole('button',{name:'先逛逛',exact:true}).click();
  await research(page);
  const panel=page.getByRole('region',{name:'设计研究路线',exact:true});
  await panel.getByRole('button',{name:'暂时不设计'}).click();
  await page.reload();
  await page.getByRole('button',{name:'设计第一条研究路线',exact:true}).click();
  await panel.getByRole('button',{name:'帮我梳理方向'}).click();
  await panel.getByRole('button',{name:'先看全貌'}).click();
  await panel.getByLabel('补充或纠正').fill('其实我想了解现场光纤链路的量子存储节点');
  await panel.getByRole('button',{name:'按补充重新整理'}).click();
  await expect(panel.getByLabel('你想做的事 · 可修改')).toHaveValue(/存储节点/);
  await panel.getByRole('button',{name:'稍后继续'}).click();
  await page.reload();
  await page.getByRole('button',{name:'继续设计路线'}).click();
  await panel.getByLabel('你想做的事 · 可修改').fill('我关注光纤存储实验的存储时间');
  await panel.getByRole('button',{name:'按这个理解推荐路线'}).click();
  await expect(panel.getByRole('radio')).toBeChecked();
  await expect(panel.getByText('比较两项实验的存储时间。',{exact:false})).toBeVisible();
  const space=new URLSearchParams(page.url().split('?').at(-1)).get('space')||await page.evaluate(()=>localStorage.getItem('pi-active-space'));
  const read=async()=>await (await page.request.get('/api/research-map?spaceId='+space)).json();
  expect((await read()).tracks).toHaveLength(0);
  await panel.getByRole('button',{name:'采用这条路线'}).click();
  await expect(page.getByRole('heading',{name:'现场量子存储',exact:true})).toBeVisible();
  expect((await read()).tracks.map(t=>t.titleZh)).toEqual(['现场量子存储']);
});

test('opening Today defers study tools and a missing planner stays local until manual recovery',async({page})=>{
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  const panels=[],visits=[];
  let attempts=0;
  page.on('request',request=>{
    if(request.isNavigationRequest()&&request.frame()===page.mainFrame())visits.push(request.url());
    const asset=new URL(request.url()).pathname.split('/').pop();
    if(request.method()==='GET'&&/^(?:learning-goal-planner|workbook-practice|research-preferences-panel|research-maintenance|research-source-suggestions|route-materials|route-similarity-explorer|citation-flow-workbench)-[^/]+\.js$/.test(asset))panels.push(asset);
  });
  await page.route(/\/learning-goal-planner-[^/]+\.js$/,route=>{
    if(route.request().method()!=='GET'||attempts++)return route.continue();
    return route.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
  });
  const today='/#today?space=acceptance-library';
  const learn='/#learn?space=acceptance-library&track=acceptance-quantum';
  await page.goto(today);
  const ask=page.getByRole('button',{name:'询问 Pi',exact:true});
  await expect(ask).toBeVisible();
  expect(panels).toEqual([]);
  await page.goto(learn);
  const warning=page.getByRole('alert').filter({hasText:'这部分暂未载入'}).first();
  await expect(warning).toContainText('未保存的内容');
  expect(visits).toHaveLength(1);
  expect(attempts).toBe(1);
  await expect(page).toHaveURL(/#learn\?.*track=acceptance-quantum/);
  await expect(ask).toBeVisible();
  await page.goto(today);
  await expect(warning).toHaveCount(0);
  await expect(ask).toBeVisible();
  await page.goto(learn);
  await expect(warning).toBeVisible();
  expect(visits).toHaveLength(1);
  await warning.getByRole('button',{name:'重新加载页面'}).click();
  await expect(page.locator('.pi-goal-toggle')).toBeVisible();
  await expect(warning).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(visits).toHaveLength(2);
  await expect(page).toHaveURL(/#learn\?.*track=acceptance-quantum/);
  await expect(page.locator('#learning-goal-fields select').first()).toHaveValue('acceptance-quantum');
});

test('an unavailable research panel reloads only on request and restores the selected library context',async({page})=>{
  await page.goto('/__acceptance/start');
  const initialUrl=page.url();
  await page.getByRole('button',{name:'比较选材',exact:true}).click();
  const compareRoute=page.getByRole('combobox',{name:'比较所属路线',exact:true});
  await compareRoute.selectOption('acceptance-quantum');
  const choice=page.getByRole('checkbox',{name:/^选择比较 Finite-blocklength/});
  await choice.check();
  const sessionURL=page.url();
  let missing=0, reloads=0, revalidations=0;
  page.on('request',request=>{if(request.isNavigationRequest()&&request.frame()===page.mainFrame())reloads++;});
  await page.route(/research-leads-[^/]+\.js$/,route=>{
    if(route.request().method()==='HEAD'){revalidations++;return route.continue()}
    if(missing++)return route.continue();
    return route.fulfill({status:404,body:'old asset removed'});
  });
  await research(page);
  const alert=page.getByRole('alert').filter({hasText:'这部分暂未载入'});
  await expect(alert).toContainText('未保存的内容');
  await expect(page).toHaveURL(/#threads\?/);
  expect(missing).toBe(1);
  expect(reloads).toBe(0);
  await alert.getByRole('button',{name:'重新加载页面'}).click();
  await expect(page.getByRole('region',{name:'研究线索'})).toBeVisible();
  await expect(page).toHaveURL(/#threads\?/);
  expect(missing).toBe(2);
  expect(revalidations).toBeLessThanOrEqual(1);
  expect(reloads).toBe(1);
  await page.goto(sessionURL);
  await expect(compareRoute).toHaveValue('acceptance-quantum');
  await expect(choice).toBeChecked();
  await expect(page.getByRole('textbox',{name:/搜索标题、作者/})).toHaveValue(new URLSearchParams(new URL(initialUrl).hash.split('?')[1]).get('q'));
});

test('legacy search and Today links reach the consolidated screens',async({page})=>{
  await page.goto('/__acceptance/start');
  await page.goto('/#threads?space=acceptance-library&graph=all&graphCompareTrack=acceptance-quantum&q=erasure&page=2');
  await expect(page).toHaveURL(/#library\?.*page=2/);
  await expect(page.getByRole('textbox',{name:/搜索标题、作者/})).toHaveValue('erasure');
  await expect(page.getByRole('combobox',{name:'比较所属路线',exact:true})).toHaveValue('acceptance-quantum');
  await page.goto('/demo#today?space=demo-mathematics&panel=reading');
  await expect(page.getByRole('heading',{name:'今日快报',exact:true})).toBeVisible();
  await expect(page.locator('main.pi-today-home').getByRole('link',{name:'阅读记录',exact:true})).toHaveCount(0);
  const utilities=page.getByRole('navigation',{name:'今日工具'});
  await expect(utilities.getByRole('link',{name:'全部阅读'})).toHaveCount(0);
  await expect(utilities.getByRole('link',{name:'研究记录'})).toHaveCount(0);
  await page.goto('/demo#today?space=demo-mathematics&panel=records');
  await expect(page.getByRole('heading',{name:'研究提醒',exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'本期主推'})).toHaveCount(0);
  await page.getByRole('link',{name:'返回今日',exact:true}).click();
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  if(await menu.isVisible())await menu.click();
  await page.locator('.v2-sidebar').getByRole('button',{name:'研究记忆',exact:true}).click();
  await page.getByRole('navigation',{name:'研究记忆分类'}).getByRole('button',{name:'阅读笔记',exact:true}).click();
  await expect(page).toHaveURL(/#memory\?.*section=reading/);
  await expect(page.getByText('按日期回看阅读')).toBeVisible();
});

test('legacy insights bookmarks open unified reading notes and restore a search after reading',async({page})=>{
  await page.goto('/demo#memory?space=demo-mathematics&section=insights&q=Eldan');
  const sections=page.getByRole('navigation',{name:'研究记忆分类'});
  await expect(sections.getByRole('button',{name:'阅读笔记',exact:true})).toHaveAttribute('aria-current','page');
  await expect(sections.getByRole('button',{name:'笔记整理',exact:true})).toHaveCount(0);
  await expect(page).toHaveURL(/section=reading&q=Eldan/);
  const search=page.getByRole('search');
  await expect(search.getByRole('textbox')).toHaveValue('Eldan');
  await search.getByRole('textbox').fill('建立定义与条件对照表');
  await search.getByRole('button',{name:'搜索记忆',exact:true}).click();
  const entry=page.locator('.pi-memory-notebook article').filter({hasText:'已梳理问题定义'});
  await expect(entry.locator('.pi-memory-original')).toBeVisible();
  const method=entry.getByText('建立定义与条件对照表。',{exact:true});
  await expect(method).toBeHidden();
  await entry.locator('summary').click();
  await expect(method).toBeVisible();
  await expect(entry.getByRole('button',{name:/KLS 与 Eldan 使用的归一化条件/})).toBeVisible();
  const saved=page.url();
  await entry.getByRole('button',{name:/^打开论文/}).click();
  await expect(page).toHaveURL(/#paper\/kls-localization\?/);
  await page.reload();
  await page.getByRole('button',{name:'← 研究记忆',exact:true}).click();
  await expect(page).toHaveURL(saved);
  await expect(search.getByRole('textbox')).toHaveValue('建立定义与条件对照表');
  await expect(entry.locator('.pi-memory-original')).toBeVisible();
});

test('the route workbench restores legacy task and learning links in focused subpages',async({page})=>{
  await page.goto('/__acceptance/start');
  await research(page);
  const leads=page.getByRole('region',{name:'研究线索',exact:true});
  await expect(leads.getByRole('button',{name:'学习路径',exact:true})).toHaveCount(0);
  await leads.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
  const current=page.getByRole('region',{name:'当前任务',exact:true});
  await expect(current.getByRole('button')).toHaveCount(1);
  await expect(page.getByRole('button',{name:'补充基础阅读',exact:true})).toHaveCount(0);
  await expect(page.locator('.v2-research-decision-next')).toHaveCount(0);
  const panels=page.getByRole('navigation',{name:'路线工作台'});
  await expect(panels.getByRole('button')).toHaveText(['材料','阅读指南','研究进展','下一步研究']);
  await panels.getByRole('button',{name:'阅读指南',exact:true}).click();
  const nextSteps=page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'下一步研究',exact:true});
  await expect(nextSteps).toBeVisible();
  await nextSteps.click();
  await expect(page).toHaveURL(/#thread\/acceptance-quantum\/problem\?.*routeFocus=tasks/);
  const action=page.locator('#route-current-research-action');
  await expect(action).toContainText('核对反馈约束');
  await expect(action).toBeFocused();
  await expect(panels.getByRole('button',{name:'下一步研究'})).toHaveAttribute('aria-current','page');
  await page.goto('/#thread/acceptance-quantum/agenda?space=acceptance-library');
  await expect(page.getByRole('heading',{name:'下一步研究',exact:true})).toBeVisible();
  await expect(action).toBeFocused();
  await expect(page.locator('#route-research-actions')).toContainText('Preserve qualifications');
  await page.getByRole('button',{name:'编辑研究问题',exact:true}).click();
  await expect(page).toHaveURL(/routeFocus=question/);
  await expect(page.locator('.pi-problem-edit').getByRole('textbox',{name:'当前要回答的问题',exact:true})).toBeVisible();
  await expect(action).toHaveCount(0);
  await page.getByRole('navigation',{name:'路线工作台'}).getByRole('button',{name:'阅读指南',exact:true}).click();
  const guide=page.getByRole('region',{name:'建议先读',exact:true});
  await expect(guide.getByRole('article')).toHaveCount(2);
  await expect(guide.getByText('起读论文',{exact:true})).toBeVisible();
  await expect(guide.getByText('对照论文',{exact:true})).toBeVisible();
  const nextCheck=page.getByRole('region',{name:'下一步核查',exact:true});
  await expect(nextCheck.getByRole('button')).toHaveCount(1);
  const tools=page.getByRole('navigation',{name:'路线工具',exact:true});
  await expect(page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'研究进展',exact:true})).toBeVisible();
  await expect(page.locator('#route-synthesis-details')).toHaveCount(0);
  const reading=page.getByRole('button',{name:'补充基础阅读',exact:true});
  await reading.click();
  await expect(page).toHaveURL(/#learn\?.*track=acceptance-quantum/);
  const origin=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('returnTo');
  expect(origin).toMatch(/#thread\/acceptance-quantum\/problem\?.*routeFocus=reading/);
  await page.reload();
  const target=page.locator('#learning-goal-fields select').first();
  await expect(target).toHaveValue('acceptance-quantum');
  await expect(target.locator('option:checked')).toHaveText('量子编码条件比较');
  await page.getByRole('link',{name:'返回路线工作台',exact:true}).click();
  await expect.poll(()=>new URL(page.url()).hash).toBe(origin);
  await expect(reading).toBeFocused();
  await expect(reading).toBeInViewport();
  await tools.getByRole('button',{name:'延伸路线',exact:true}).click();
  await expect(page).toHaveURL(/routeFocus=related/);
  const extensions=page.getByRole('region',{name:'延伸路线',exact:true});
  await expect(extensions).toContainText('条件核对');
  await extensions.getByRole('button',{name:'另一条研究路线',exact:true}).click();
  await expect(page).toHaveURL(/#thread\/acceptance-other\/evidence/);
});

test('route summary shows all finding groups and each exposes its sources',async({page},info)=>{
  const source={
    claimId:'claim-for-check',paperId:'paper-for-check',title:'Feedback-assisted quantum communication',
    authors:'A. Researcher',venue:'arXiv',publishedAt:'2024-01-01',evidenceQuote:'The measurement assumes ideal feedback.',
    locator:'Abstract',sourceUrl:'https://example.test/feedback',evidenceLevel:'abstract',
  };
  const duplicate={...source,claimId:'second-claim',evidenceQuote:'Feedback cost is excluded from the model.'};
  const later={...source,claimId:'second-paper',paperId:'later-paper',title:'A second feedback model',publishedAt:'2025-03-01',sourceUrl:'https://example.test/later',evidenceLevel:'fulltext',evidenceQuote:'A different feedback model.'};
  const statement=(id,kind,title,text)=>({id,kind,titleZh:title,titleEn:title,textZh:text,textEn:text,confidence:80,
    sources:kind==='method_lineage'?[source,duplicate,later]:[source,duplicate]});
  let finishRead;
  const readBlocked=new Promise(resolve=>{finishRead=resolve;});
  await page.route(url=>url.pathname==='/api/research-synthesis',async route=>{
    await readBlocked;
    await route.fulfill({json:{synthesis:{
    status:'ready',stale:false,canGenerate:true,availablePaperCount:2,sourcePaperCount:2,confidence:1,
    questionZh:'反馈条件怎样约束比较？',overviewZh:'两篇论文的反馈设定不同。',changeSummaryZh:'本版补充了反馈开销的适用条件。',
    nextSearchQuery:'erasure channel feedback',nextSearchSourceStatementId:'feedback-gap',
    statements:[
      statement('progress','method_lineage','反馈方法的进展','两种方法处理了不同任务。'),
      statement('conditions','qualification','理想反馈假设','需要区分是否假设理想反馈。'),
      statement('feedback-gap','evidence_gap','反馈开销尚需核实','摘要没有报告反馈开销。'),
    ],
    }}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library');
  const entry=page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'研究进展',exact:true});
  const evidence=page.getByRole('region',{name:'小结内容',exact:true});
  await entry.click();
  await expect(page).toHaveURL(/routeFocus=judgment/);
  await expect(page.locator('#route-follow-up')).toHaveCount(0);
  await expect(evidence.getByText(/共同发现、结论在什么条件下成立/)).toBeVisible();
  await expect(evidence.getByRole('status')).toHaveText('正在读取论文小结…');
  await expect(evidence.getByRole('button')).toHaveCount(0);
  expect((await evidence.boundingBox())?.height).toBeLessThan(150);
  finishRead();
  await expect(evidence.getByText('Pi 整理 · 引用前请核对原文',{exact:true})).toBeVisible();
  await expect(evidence.getByRole('heading',{name:'从这些论文看',exact:true})).toBeVisible();
  await expect(evidence.getByText(/反馈条件怎样约束比较？/)).toBeHidden();
  await expect(evidence.getByText('两篇论文的反馈设定不同。',{exact:true})).toBeVisible();
  const version=evidence.getByText('本版补充了反馈开销的适用条件。',{exact:true});
  await expect(version).toBeHidden();
  const versionToggle=evidence.getByText('本次更新',{exact:true});
  await versionToggle.click();
  await expect(version).toBeVisible();
  await expect(evidence.getByText(/反馈条件怎样约束比较？/)).toHaveCount(0);
  await versionToggle.click();
  await expect(evidence.getByText(/置信度|1%/)).toHaveCount(0);
  const findings=evidence.getByRole('region',{name:'证据判断与来源',exact:true});
  const progress=findings.getByRole('region',{name:'主要进展',exact:true});
  await expect(evidence.getByText('本次引用 2 篇论文 · 2024–2025 · 1 篇核对到正文',{exact:true})).toBeVisible();
  const condition=progress.getByRole('region',{name:'适用条件',exact:true});
  const gap=findings.getByRole('region',{name:'还有哪些问题',exact:true});
  await expect(progress.getByRole('heading',{name:'反馈方法的进展',exact:true})).toBeVisible();
  await expect(condition.getByRole('heading',{name:/理想反馈假设/})).toBeVisible();
  await expect(gap.getByRole('heading',{name:'反馈开销尚需核实',exact:true})).toBeVisible();
  for(const section of [progress,condition,gap]){
    const disclosure=section.locator('details.pi-synthesis-source-disclosure').first();
    await disclosure.locator('summary').click();
    await expect(disclosure.getByText(source.evidenceQuote,{exact:true})).toBeVisible();
    await expect(disclosure.getByText(duplicate.evidenceQuote,{exact:true})).toBeVisible();
    await expect(disclosure.getByRole('link',{name:source.title,exact:true})).toHaveAttribute('href',source.sourceUrl);
  }
  await expect(condition.getByRole('button',{name:'检索相关材料',exact:true})).toHaveCount(0);
  await expect(gap.getByRole('button',{name:'检索相关材料',exact:true})).toBeVisible();
  await gap.getByText('查看检索式',{exact:true}).click();
  await expect(gap.locator('code')).toHaveText('erasure channel feedback');
  expect(await evidence.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:info.outputPath('route-judgment.png')});
  const explore=evidence.getByRole('navigation',{name:'继续探索这条路线'});
  await explore.getByRole('button',{name:'围绕这些论文追问',exact:true}).click();
  const dialog=page.getByRole('dialog').filter({has:page.getByRole('textbox',{name:'向 Pi 提问'})});
  const question=dialog.getByRole('textbox',{name:'向 Pi 提问'});
  await expect(dialog).toContainText('量子编码条件比较');
  await expect(question).toHaveValue('');
  await question.fill('能补充介绍这条路线里的实验基准吗？');
  await expect(question).toHaveValue('能补充介绍这条路线里的实验基准吗？');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await explore.getByRole('button',{name:'编辑我的研究问题',exact:true}).click();
  await expect(page).toHaveURL(/routeFocus=question/);
  await expect(page.getByRole('textbox',{name:'当前要回答的问题'})).not.toHaveValue('');
  await page.goBack();
  await expect(evidence.getByRole('heading',{name:'从这些论文看',exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading',{name:'研究进展',exact:true})).toBeVisible();
  await page.goBack();
  await expect(entry).toBeVisible();
});

test('changed progress hides old claims, retains the question and requires explicit regeneration',async({page})=>{
  let changed=false, generations=0, questions=0, body;
  const questionText='这个结果需要哪些边界条件？';
  const source={claimId:'ca',paperId:'a',title:'Paper A',authors:'A. Author',venue:'Fixture',publishedAt:'2025-01-01',
    evidenceQuote:'The estimate holds in the specified regime.',locator:'Abstract',sourceUrl:'https://example.test/a',evidenceLevel:'abstract'};
  await page.route(url=>url.pathname==='/api/research-synthesis',async route=>{
    if(route.request().method()==='POST'){generations++;changed=false;}
    await route.fulfill({json:{synthesis:{status:'ready',stale:changed,canGenerate:true,availablePaperCount:2,sourcePaperCount:2,
      overviewZh:generations?'边界条件已核对。':'旧版综合依据。',nextSearchQuery:'',
      statements:[{id:'s',kind:'qualification',titleZh:'试验条件',textZh:'原文仅限特定条件。',confidence:55,sources:[source]}]}}});
  });
  await page.route(url=>url.pathname==='/api/ask',async route=>{
    questions++;body=route.request().postDataJSON();changed=true;
    await route.fulfill({status:404,json:{code:'context_unavailable'}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library');
  await page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'研究进展',exact:true}).click();
  const evidence=page.getByRole('region',{name:'小结内容',exact:true});
  const ask=evidence.getByRole('button',{name:'围绕这些论文追问',exact:true});
  await expect(evidence.getByText('旧版综合依据。',{exact:true})).toBeVisible();
  await ask.click();
  const dialog=page.getByRole('dialog').filter({has:page.getByRole('textbox',{name:'向 Pi 提问'})});
  const field=dialog.getByRole('textbox',{name:'向 Pi 提问'});
  await field.fill(questionText);
  await dialog.locator('button[type=submit]').click();
  await expect(dialog.getByRole('alert')).toContainText('论文小结的依据已变化');
  expect(body.evidenceView).toBe('progress');
  await expect(field).toHaveValue(questionText);
  await dialog.getByRole('button',{name:'返回研究进展'}).click();
  await expect(evidence.getByText(/旧版小结已停用/)).toBeVisible();
  await expect(evidence.getByText('旧版综合依据。')).toHaveCount(0);
  await expect(ask).toHaveCount(0);
  expect(generations).toBe(0);
  await evidence.getByRole('button',{name:'重新生成论文小结'}).click();
  await expect(evidence.getByText('边界条件已核对。',{exact:true})).toBeVisible();
  await ask.click();
  await expect(field).toHaveValue(questionText);
  expect(generations).toBe(1);expect(questions).toBe(1);
});

test('route figures show both setups and only appear under matching evidence',async({page},info)=>{
  const doi='10.1038/s41467-022-33919-0', publisher='https://www.nature.com/articles/s41467-022-33919-0';
  const title='Continuous entanglement distribution over a transnational 248 km fiber link';
  const comparisonTitle='Long-distance coherent quantum communications in deployed telecom networks';
  const figure={label:'2',version:'published',url:'/brief-demo/transnational-entanglement-figure-2.png',caption:'误码率和符合计数随时间的变化。',
    credit:'Neumann et al.',license:'by/4.0',sourceUrl:publisher+'/figures/2'};
  const source={claimId:'cross-border-run',paperId:'fixture-cross-border-run',title,authors:'Neumann et al.',venue:'Nature Communications',
    publishedAt:'2022-10-17',evidenceQuote:'Despite 79 dB loss, we observe stable detected pair rates of 9 s⁻¹ over 110 h.',
    locator:'Abstract',sourceUrl:publisher+'#Abs1',evidenceLevel:'abstract'};
  const finding=(id,titleZh,entry)=>({id,kind:'qualification',titleZh,titleEn:titleZh,textZh:titleZh,sources:[entry]});
  await page.route('**/api/research-map',async route=>{
    const response=await route.fetch(),data=await response.json();
    if(!response.ok()||!data.tracks)return route.fulfill({response});
    const tracks=data.tracks.map(track=>track.id!=='acceptance-quantum'?track:{...track,papers:[
      {...track.papers[0],doi,canonicalId:'doi:'+doi,title,url:publisher},
      {...track.papers[1],doi:'10.1038/s41586-025-08801-w',title:comparisonTitle},
    ]});
    await route.fulfill({response,json:{...data,tracks}});
  });
  await page.route(url=>url.pathname==='/api/research-synthesis',route=>route.fulfill({json:{synthesis:{
    status:'ready',stale:false,sourcePaperCount:1,statements:[finding('run','跨境链路长期运行',source),
      finding('layout','布局见图 1',{...source,evidenceQuote:'The two links span 129 km and 119 km.'}),
      finding('window','误码率的测量条件',{...source,locator:'Fig. 2',evidenceLevel:'fulltext',evidenceQuote:'Fig. 2 shows the variation in the measured error rate.'}),
      finding('other-edition','另一版的测量条件',{...source,sourceUrl:'https://arxiv.org/abs/2207.00001v1',locator:'Fig. 2',evidenceLevel:'fulltext',evidenceQuote:'Fig. 2 shows the measured error rate.'}),
      finding('saved','正文图 3 的计数曲线',{...source,paperId:'fixture-saved-panel',sourceUrl:'https://arxiv.org/html/2401.12345v2#S2.F3',locator:'Figure 3',evidenceLevel:'fulltext',evidenceQuote:'Figures 3 and 4 show counts.'}),
      finding('link-only','在图 4 中核对计数',{...source,evidenceQuote:'Recorded counts are reported.'}),
      finding('unlinked','缺少图号的证据',{...source,evidenceQuote:'This source does not reference a figure.'})],
  }}}));
  let releaseSaved;
  const waitForSaved=new Promise(resolve=>{releaseSaved=resolve});
  await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')==='fixture-saved-panel',async route=>{
    await waitForSaved;
    await route.fulfill({json:{status:'available',figure:{...figure,label:'3',sourceUrl:'https://arxiv.org/html/2401.12345v2#S2.F3',version:'preprint'}}});
  });
  const reads=[];
  await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===source.paperId,route=>{
    reads.push({method:route.request().method(),saved:new URL(route.request().url()).searchParams.get('saved')});
    return route.fulfill({json:{status:'available',figure:{...figure,label:'1'},moreFigures:[figure]}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library');
  const guide=page.getByRole('region',{name:'建议先读',exact:true});
  const start=guide.getByRole('article').filter({has:page.getByRole('heading',{name:title,exact:true})});
  const comparison=guide.getByRole('article').filter({has:page.getByRole('heading',{name:comparisonTitle,exact:true})});
  const startFigure=start.getByRole('button',{name:'放大原文图 1',exact:true});
  const comparisonFigure=comparison.getByRole('button',{name:'放大原文图 1',exact:true});
  await expect(start.getByText(/129 公里与 119 公里光纤/)).toBeVisible();
  await expect(comparison.getByText(/对照经典服务链路和量子链路/)).toBeVisible();
  await expect(start.getByRole('button',{name:'放大原文图 2',exact:true})).toHaveCount(0);
  if(info.project.name==='desktop'){
    expect(Math.abs((await startFigure.boundingBox()).y-(await comparisonFigure.boundingBox()).y)).toBeLessThan(2);
  }
  for(const [button,width] of [[startFigure,1351],[comparisonFigure,1465]]){
    await button.scrollIntoViewIfNeeded();
    await expect.poll(()=>button.getByRole('img').evaluate(image=>image.naturalWidth)).toBe(width);
    const preview=await button.getByRole('img').boundingBox();
    const label=await button.getByText('原文图 1 · 点击放大',{exact:true}).boundingBox();
    expect(label.y).toBeGreaterThan(preview.y+preview.height);
    await button.click();
    const setup=page.getByRole('dialog',{name:'原文图 1',exact:true});
    await expectCenteredDialog(setup);
    await expect.poll(()=>setup.getByRole('img').evaluate(image=>image.naturalWidth)).toBe(width);
    await setup.getByRole('button',{name:'关闭图片',exact:true}).click();
  }
  const followUp=start.getByText('图 2 · 长时间运行',{exact:true});
  await followUp.click();
  await expect(start.getByRole('button',{name:'放大原文图 2',exact:true})).toBeVisible();
  await followUp.click();
  await guide.screenshot({path:info.outputPath('aligned-route-figures.png')});
  await page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'研究进展',exact:true}).click();
  const evidence=page.getByRole('region',{name:'小结内容',exact:true});
  const findingCard=label=>evidence.locator('.pi-synthesis-finding').filter({
    has:page.getByRole('heading',{name:label,exact:true}),
  });
  const openSource=card=>card.getByText('核对出处 · 1 篇论文',{exact:true}).click();
  const figureButton=card=>card.getByRole('button',{name:'放大原文图 2',exact:true});
  const run=findingCard('跨境链路长期运行');
  await expect(run).toBeVisible();
  await run.scrollIntoViewIfNeeded();
  await expect(figureButton(run)).toBeVisible();
  await expect(run.locator('aside')).toContainText(title);
  await expect(run.locator('aside')).toContainText('2022');
  await openSource(run);
  await expect(figureButton(run)).toHaveCount(1);
  await expect(run.getByText(/114 ps 符合窗/)).toBeVisible();
  await figureButton(run).click();
  const dialog=page.getByRole('dialog',{name:'原文图 2',exact:true});
  await expectCenteredDialog(dialog);
  await expect.poll(()=>dialog.getByRole('img').evaluate(image=>image.naturalWidth)).toBe(1994);
  await expect(dialog.getByRole('link',{name:'查看原论文图注',exact:true})).toHaveAttribute('href',figure.sourceUrl);
  await dialog.getByRole('button',{name:'关闭图片',exact:true}).click();
  const layout=findingCard('布局见图 1');
  await layout.scrollIntoViewIfNeeded();
  await expect(layout.getByRole('button',{name:'放大原文图 1',exact:true})).toBeVisible();
  await expect(figureButton(layout)).toHaveCount(0);
  const window=findingCard('误码率的测量条件');
  await openSource(window);
  await expect(figureButton(window)).toBeVisible();
  const other=findingCard('另一版的测量条件');
  await openSource(other);
  await expect(other.getByRole('link',{name:/到原文查看图 2/})).toHaveAttribute('href',/arxiv\.org\/html\/2207\.00001v1#/);
  await expect(figureButton(other)).toHaveCount(0);
  const saved=findingCard('正文图 3 的计数曲线');
  await saved.scrollIntoViewIfNeeded();
  await expect(saved.getByRole('heading')).toBeVisible();
  await expect(saved.getByRole('link',{name:/到原文查看图 3/})).toHaveAttribute('href','https://arxiv.org/html/2401.12345v2#S2.F3');
  releaseSaved();
  await expect(saved.getByRole('button',{name:'放大原文图 3'})).toBeVisible();
  await openSource(saved);
  await expect(saved.getByRole('button',{name:'放大原文图 3'})).toHaveCount(1);
  await expect(saved.getByRole('link',{name:/到原文查看图 4/})).toBeVisible();
  const linkOnly=findingCard('在图 4 中核对计数');
  await expect(linkOnly.getByRole('link',{name:/到原文查看图 4/})).toHaveAttribute('href',publisher+'/figures/4');
  await expect(linkOnly.getByRole('button',{name:'放大原文图 4'})).toHaveCount(0);
  const unlinked=findingCard('缺少图号的证据');
  await openSource(unlinked);
  await expect(figureButton(unlinked)).toHaveCount(0);
  await expect.poll(()=>reads.length).toBe(1);
  expect(reads[0]).toEqual({method:'GET',saved:'1'});
});

test('a failed summary shows the reason beside retry and keeps it after reopening',async({page},info)=>{
  let posts=0;
  await page.route(url=>url.pathname==='/api/research-synthesis',async route=>{
    if(route.request().method()==='POST'){
      posts++;
      return route.fulfill({status:502,json:{error:posts===1?'Generation returned an incomplete result after one retry':
        'Synthesis did not pass independent evidence review: statement:1, overview\nstatement:1 — 引文报告探测速率，无法推出密钥生成速率。'}});
    }
    return route.fulfill({json:{synthesis:{
      status:'error',stale:false,canGenerate:true,availablePaperCount:2,statements:[],
      error:'Generation returned an incomplete result after one retry',
    }}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library&routeFocus=judgment');
  const evidence=page.getByRole('region',{name:'小结内容',exact:true});
  const retry=evidence.getByRole('button',{name:'重试生成',exact:true});
  await expect(evidence.getByRole('alert')).toHaveText('模型返回的内容不完整。');
  expect(posts).toBe(0);
  await retry.click();
  await expect.poll(()=>posts).toBe(1);
  await expect(retry).toBeVisible();
  await expect(evidence.getByText('尚未生成小结。',{exact:true})).toHaveCount(0);
  await expect(page.getByText(/已有研判仍可使用/)).toHaveCount(0);
  await page.screenshot({path:info.outputPath('summary-retry.png')});
  await page.reload();
  await expect(evidence.getByRole('alert')).toHaveText('模型返回的内容不完整。');
  expect(posts).toBe(1);
  await retry.click();
  await expect(evidence.getByRole('alert')).toHaveText('新版小结仍有内容缺少论文出处支持。');
  await evidence.getByText('查看错误详情',{exact:true}).click();
  await expect(evidence.getByText('草稿第 2 条、方向概览未通过出处核验。',{exact:true})).toBeVisible();
  await expect(evidence.getByText('草稿第 2 条 · 引文报告探测速率，无法推出密钥生成速率。',{exact:true})).toBeVisible();
});

for (const disconnect of [false,true]) test('scope review puts the decision ahead of expandable evidence and searches'+(disconnect?' after a lost map read':''),async({page},info)=>{
  let reads=0;
  await page.route(url=>url.pathname==='/api/research-map',async route=>{
    const request=route.request();
    if (request.method()!=='POST' || request.postDataJSON()?.action!=='read') return route.continue();
    reads++;
    // A browser-visible reset must recover in the app. Only the test
    // proxy's own transport may repeat a read to obtain the fixture.
    if (disconnect && reads===1) return route.abort('connectionreset');
    const response=await route.fetch({maxRetries:1});
    expect(response.ok()).toBe(true);
    const data=await response.json();
    const track=data.tracks?.find(item=>item.id==='acceptance-quantum');
    if(track) track.routeRevisions=[{
      id:'scope-preview',status:'proposed',version:2,inputRevision:'route-evolution-v3:test',confidence:1,
      previousTitleZh:'量子通信与纠缠分发',previousSummaryZh:'对照多种平台的光纤通信实验。',previousSearchQueries:['fiber entanglement'],
      titleZh:'光纤链路上的纠缠分发',summaryZh:'跟踪光纤通信链路上纠缠的产生、传输与分发。',
      rationaleZh:'多篇相关工作都研究纠缠分发，按传输介质限定范围可以过滤偏题结果。',
      searchQueries:['entanglement distribution optical fiber'],sourcePapers:[{paperId:'a',title:'Fiber entanglement experiment',venue:'Nature'}],
      sourceStatements:[{statementId:'s',titleZh:'适用条件',textZh:'比较时需要区分不同的速率口径。'}],
    },...(track.routeRevisions||[]).filter(item=>item.status!=='proposed')];
    await route.fulfill({response,json:data});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library&routeFocus=manage');
  const review=page.locator('.pi-scope-review');
  await expect(review.getByRole('heading',{name:'光纤链路上的纠缠分发'})).toBeVisible();
  await expect(review.getByRole('button',{name:'采用这项调整'})).toBeVisible();
  expect(reads).toBe(disconnect?2:1);
  const paper=review.getByRole('button',{name:'Fiber entanglement experiment'});
  await expect(paper).toBeHidden();
  await review.locator('summary').filter({hasText:'已确认论文证据'}).click();
  await expect(paper).toBeVisible();
  await review.locator('summary').filter({hasText:'已确认论文证据'}).click();
  expect(await review.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await review.screenshot({path:info.outputPath('route-scope.png')});
});

test('generating a route suggestion presents the result in place without a toast',async({page})=>{
  let map;
  await page.route(url=>url.pathname==='/api/research-map',async route=>{
    const req=route.request();
    if(req.method()==='POST' && req.postDataJSON().action==='read'){
      const response=await route.fetch();
      map=await response.json();
      const track=map.tracks.find(item=>item.id==='acceptance-quantum');
      track.confirmedEvidenceCount=2;
      return route.fulfill({response,json:map});
    }
    if(req.method()==='POST' && req.postDataJSON().action==='propose-evolution'){
      const data=structuredClone(map);
      data.tracks.find(item=>item.id==='acceptance-quantum').routeRevisions=[{
        id:'inline-proposal',status:'proposed',version:2,inputRevision:'route-evolution-v3:test',titleZh:'量子网络编码',
        summaryZh:'跟踪量子网络的编码方法。',sourcePapers:[],sourceStatements:[],searchQueries:[],previousSearchQueries:[]
      }];
      return route.fulfill({json:data});
    }
    return route.continue();
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library&routeFocus=manage');
  await page.getByRole('button',{name:'评估当前范围'}).click();
  await expect(page.getByRole('heading',{name:'量子网络编码'})).toBeVisible();
  await expect(page.getByRole('button',{name:'采用这项调整'})).toBeVisible();
  await expect(page.locator('.v2-toast')).toHaveCount(0);
});

test('old comparison suggestions stay folded behind the current route on both screen sizes',async({page})=>{
  await page.route(url=>url.pathname==='/api/research-map',async route=>{
    const response=await route.fetch(), data=await response.json();
    const track=data.tracks?.find(item=>item.id==='acceptance-quantum');
    if(track) track.routeRevisions=[{id:'old',status:'proposed',version:3,inputRevision:'route-evolution-v2:old',
      titleZh:'物质节点与光子源方案对比',summaryZh:'实验平台对比',rationaleZh:'旧版说明'}];
    await route.fulfill({response,json:data});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library&routeFocus=manage');
  const review=page.locator('.pi-scope-review');
  await expect(review.getByRole('button',{name:'重新评估范围'})).toBeVisible();
  await expect(review.getByRole('button',{name:'采用这项调整'})).toHaveCount(0);
  const comparison=review.getByText('物质节点与光子源方案对比',{exact:true});
  await expect(comparison).toBeHidden();
  await review.locator('summary').filter({hasText:'查看旧建议'}).click();
  await expect(comparison).toBeVisible();
});

test('opening add papers survives the current task loading between press and release',async({page})=>{
 let settle;
 const held=new Promise(resolve=>{settle=resolve});
 let loading=false;
 await page.route(/\/route-start-[^/?]+\.js(?:\?|$)/,async route=>{
   loading=true;
   await held;
   return route.continue();
 });
 try{
   await page.goto('/__acceptance/start');
   await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library',{waitUntil:'domcontentloaded'});
   const toggle=page.getByRole('button',{name:'补充论文',exact:true});
   await expect(toggle).toBeVisible();
   await expect.poll(()=>loading).toBeTruthy();
   await page.evaluate(()=>document.fonts.ready);
   await toggle.scrollIntoViewIfNeeded();
   const before=await toggle.boundingBox();
   await page.mouse.move(before.x+before.width/2,before.y+before.height/2);
   await page.mouse.down();
   try{
     settle();
     await expect(page.getByRole('region',{name:'当前任务',exact:true})).toBeVisible();
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
   }finally{await page.mouse.up()}
   const after=await toggle.boundingBox();
   expect(Math.abs(after.y-before.y)).toBeLessThan(1);
   await expect(toggle).toHaveAttribute('aria-expanded','true');
   await expect(page.getByRole('button',{name:'按路线查找一次'})).toBeEnabled();
 }finally{
   settle();
 }
});

// A failed interaction can leave the shared local fixture paused. Each
// independent test that expects an active route establishes it first.
async function prepareActiveTestRoute(page){
  const response=await page.request.patch('/api/research-map',{data:{
    spaceId:'acceptance-library',trackId:'acceptance-quantum',monitoringStatus:'active'
  }});
  expect(response.ok()).toBeTruthy();
  const state=await response.json();
  expect(state.tracks.find(row=>row.id==='acceptance-quantum')?.monitoringStatus).toBe('active');
}

test('the route list toggles discovery in place and stays in sync with route materials',async({page},info)=>{
  await page.goto('/__acceptance/start');
  await prepareActiveTestRoute(page);
  await page.goto('/#threads?space=acceptance-library');
  const list=page.getByRole('region',{name:'研究线索'});
  const heading=page.locator('.pi-route-list-heading');
  await expect(heading.getByRole('heading',{name:'研究路线'})).toBeVisible();
  await expect(heading.getByRole('button',{name:'设计新路线'})).toBeVisible();
  expect(await heading.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:info.outputPath('research-route-overview.png')});
  const row=list.locator('.pi-lead-row').filter({has:page.getByRole('button',{name:'进入研究：量子编码条件比较'})});
  const toggle=row.getByRole('switch',{name:'每日扫描 · 量子编码条件比较'});
  const group=row.locator('..');
  await expect(toggle).toBeChecked();
  await toggle.focus();
  await expect(row.getByRole('tooltip')).toBeVisible();
  await expect(toggle).toHaveAccessibleDescription(/关闭后，仍可/);
  await toggle.press('Escape');
  await expect(row.getByRole('tooltip')).toBeHidden();
  if (await page.evaluate(()=>matchMedia('(hover:hover)').matches)) {
    await toggle.hover();
    await expect(row.getByRole('tooltip')).toBeVisible();
  }
  const enabled=await group.getByRole('switch',{checked:true}).count();
  await toggle.press('Space');
  await expect(toggle).not.toBeChecked();
  await expect(group.locator('header')).toContainText(`${enabled-1} 条开启每日扫描`);
  await expect(page).toHaveURL(/#threads\?/);
  await page.reload();
  await expect(toggle).not.toBeChecked();
  const filter=list.getByRole('textbox',{name:'查找研究线索'});
  await filter.fill('量子编码');
  const listSearch=row.getByRole('button',{name:'查找一次 · 量子编码条件比较'});
  await expect(listSearch).toHaveText('');
  await expect(listSearch).toHaveAccessibleDescription('为这条路线查找一次论文');
  const searchHint=row.locator('[role="tooltip"]').filter({hasText:'为这条路线查找一次论文'});
  await expect(searchHint).toBeHidden();
  await listSearch.focus();
  await expect(searchHint).toBeVisible();
  await listSearch.press('Escape');
  await expect(searchHint).toBeHidden();
  if (await page.evaluate(()=>matchMedia('(hover:hover)').matches)) {
    await listSearch.hover();
    await expect(searchHint).toBeVisible();
  }
  const listResult=page.waitForResponse(response=>response.url().endsWith('/api/research-map')
    && response.request().method()==='POST' && response.request().postDataJSON()?.oneOff===true);
  await listSearch.click();
  const response=await listResult;
  expect(response.request().postDataJSON().trackId).toBe('acceptance-quantum');
  expect(response.status()).toBe(200);
  await expect(row.locator('.pi-lead-search-result')).toBeVisible();
  await expect(filter).toHaveValue('量子编码');
  await expect(page).toHaveURL(/#threads\?/);
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toHaveText('');
  const bounds=await row.locator('.pi-lead-actions button').evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().toJSON()));
  const [searchBox,switchBox]=bounds;
  expect(searchBox.left).toBeGreaterThanOrEqual(0);
  expect(searchBox.right).toBeLessThanOrEqual(switchBox.left);
  expect(switchBox.right).toBeLessThanOrEqual(await page.evaluate(()=>document.documentElement.clientWidth));
  expect(Math.abs((searchBox.top+searchBox.height/2)-(switchBox.top+switchBox.height/2))).toBeLessThanOrEqual(1);
  expect(searchBox.width).toBeGreaterThanOrEqual(44);
  expect(searchBox.height).toBeGreaterThanOrEqual(44);
  await row.screenshot({path:info.outputPath('route-list-actions.png')});
  await row.getByRole('button',{name:'进入研究：量子编码条件比较'}).click();
  await expect(page.getByRole('switch',{name:'每日扫描',exact:true})).not.toBeChecked();
  await page.getByRole('button',{name:'补充论文',exact:true}).click();
  const searchOnce=page.getByRole('button',{name:'按路线查找一次'});
  await expect(searchOnce).toBeEnabled();
  const requestBody={spaceId:'acceptance-library',trackId:'acceptance-quantum',action:'expand'};
  const background=await page.request.post('/api/research-map',{data:requestBody});
  expect(background.status()).toBe(409);
  const searchResponse=page.waitForResponse(response=>response.url().endsWith('/api/research-map')
    && response.request().method()==='POST' && response.request().postDataJSON()?.oneOff===true);
  await searchOnce.click();
  const result=await searchResponse;
  expect(result.status(),await result.text()).toBe(200);
  const state=await result.json();
  expect(state.tracks.find(track=>track.id===requestBody.trackId)?.monitoringStatus).toBe('paused');
  await expect(page.getByRole('switch',{name:'每日扫描',exact:true})).not.toBeChecked();
  await expect(page.getByRole('button',{name:'从论文库补充'})).toBeEnabled();
  await expect(page.getByRole('button',{name:'在 arXiv 搜索'})).toBeEnabled();
  await page.getByRole('button',{name:/返回路线列表/}).click();
  await expect(toggle).not.toBeChecked();
  await page.route('**/api/research-map',route=>route.request().method()==='PATCH'
    ? route.fulfill({status:503,json:{error:'unavailable'}}) : route.continue());
  await toggle.click();
  await expect(row.getByRole('alert')).toContainText('未能保存');
  await expect(toggle).not.toBeChecked();
  await page.unroute('**/api/research-map');
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(row.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveURL(/#threads\?/);
});

test('discovery is directly controllable and activity stays secondary to route adjustments',async({page},info)=>{
  await page.goto('/__acceptance/start');
  await prepareActiveTestRoute(page);
  await page.goto('/#thread/acceptance-quantum/evidence?space=acceptance-library&materialQuery=erasure');
  const toggle=page.getByRole('switch',{name:'每日扫描'});
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.locator('.v2-toast')).toHaveCount(0);
  await page.getByRole('navigation',{name:'路线工具',exact:true}).getByRole('button',{name:/^调整路线/}).click();
  await expect(page.getByRole('heading',{name:'路线定位',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'路线调整建议',exact:true})).toBeVisible();
  await expect(page.getByRole('group',{name:'管理内容'})).toHaveCount(0);
  const records=page.locator('.pi-route-records');
  if (!await records.evaluate(el=>el.open)) await records.locator('summary').first().click();
  await expect(records.getByText('自动整理详情',{exact:false}).first()).toBeVisible();
  await expect(records.getByText('四条发现通道共同服务今日推荐')).toHaveCount(0);
  await expect(records.locator('.v2-route-discovery-loop,.v2-route-pipeline')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('route-management.png')});
  await page.getByRole('navigation',{name:'路线工作台'}).getByRole('button',{name:'材料',exact:true}).click();
  await expect(page).toHaveURL(/materialQuery=erasure/);
  await page.getByRole('button',{name:'补充论文',exact:true}).click();
  const find=page.getByRole('button',{name:'按路线查找一次'});
  await expect(find).toBeEnabled();
  await page.route(url=>url.pathname==='/api/research-map', route=>route.request().method()==='GET'
    ? route.continue() : route.fulfill({status:503,json:{error:'unavailable'}}));
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page.getByRole('alert').filter({hasText:'每日扫描设置未能保存'})).toBeVisible();
  await find.click();
  const toast=page.locator('.v2-toast');
  await expect(toast.getByRole('alert')).toBeVisible();
  expect(await toast.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
  await toast.getByRole('button',{name:'关闭提示'}).click();
  await expect(toast).toHaveCount(0);
});

test('check results keep the conclusion visible and reveal supporting detail on demand',async({page},info)=>{
  await page.route(url=>url.pathname==='/api/research-problem',async route=>{
    if(route.request().method()!=='GET')return route.continue();
    const response=await route.fetch({maxRetries:1});
    const data=await response.json();
    if(data.problemState?.actions?.length){
      data.problemState.actions[0].run={
        status:'ready',headlineZh:'反馈条件核查',verificationStatus:'verified',
        resultZh:'比较过程说明。',decisionZh:'需区分理想反馈和实际反馈。',
        limitationsZh:'现有摘要没有报告反馈开销。',searchQuery:'channel feedback overhead',
        deliverable:{comparisonRows:[{dimensionZh:'反馈条件',dimensionEn:'Feedback',findingZh:'两篇论文的反馈设定不同。'}]},
        sourcePapers:[{id:'proof-paper',title:'Study of feedback conditions',url:'https://example.test/check-source',venue:'arXiv'}],
      };
    }
    await route.fulfill({response,json:data});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library&routeFocus=tasks');
  const result=page.locator('.pi-check-result');
  await expect(result.getByText('需区分理想反馈和实际反馈。',{exact:true})).toBeVisible();
  await expect(page.getByRole('navigation',{name:'路线工作台'}).getByRole('button',{name:'阅读指南',exact:true})).toBeInViewport();
  await expect(result).toHaveCSS('text-align','start');
  await expect(result.getByText('现有摘要没有报告反馈开销。',{exact:true})).toBeVisible();
  await expect(result.getByRole('button',{name:'确认完成',exact:true})).toBeVisible();
  await expect(result.getByText('比较过程说明。',{exact:true})).toBeHidden();
  await result.getByText('查看出处 · 1 篇',{exact:true}).click();
  await expect(result.getByRole('link',{name:/Study of feedback conditions/})).toHaveAttribute('href','https://example.test/check-source');
  await result.getByText('查看核查过程',{exact:true}).click();
  await expect(result.getByText('比较过程说明。',{exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('route-check.png')});
});

test('the next research action is styled on first visit and keeps route maintenance secondary',async({page})=>{
  const title='量子存储与量子互联';
  let structureRequests=0,finishStructure,routeState;
  const organizing=new Promise(resolve=>{finishStructure=resolve});
  await page.route('**/api/research-map',async route=>{
    const input=route.request().method()==='POST'?route.request().postDataJSON():null;
    if(input?.action==='structure'){
      expect(input.spaceId).toBe('acceptance-library');
      structureRequests++;
      await organizing;
      return route.fulfill({json:{...routeState,needsStructure:false}});
    }
    const response=await route.fetch(),body=await response.json();
    if(!response.ok()||!body.tracks)return route.fulfill({response});
    routeState={...body,needsStructure:true,tracks:body.tracks.map(prepareTrack)};
    return route.fulfill({response,json:routeState});
  });
  function prepareTrack(track){
    return {...track,recommendedCandidateCount:track.id==='acceptance-quantum'?12:0,
      ...(track.id==='acceptance-quantum'?{titleZh:title}:{}),automaticEvidencePendingCount:0};
  }
  await page.goto('/__acceptance/start');
  await prepareActiveTestRoute(page);
  await page.goto('/#threads?space=acceptance-library');
  const next=page.getByRole('region',{name:'下一步研究',exact:true});
  const heading=next.getByRole('heading',{name:title,exact:true});
  const primary=next.getByRole('button',{name:'查看推荐',exact:true});
  const secondary=next.getByRole('button',{name:'整理路线关系',exact:true});
  await expect(heading).toBeVisible();
  await expect(next).toHaveCSS('display','grid');
  await expect(primary).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(secondary).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  const [card,label,action]=await Promise.all([next.boundingBox(),heading.boundingBox(),primary.boundingBox()]);
  expect(action.x+action.width).toBeLessThanOrEqual(card.x+card.width);
  if(page.viewportSize().width<=700){
    expect(action.y).toBeGreaterThan(label.y+label.height);
    expect(action.width).toBeGreaterThan(card.width-36);
  }else{
    expect(action.x).toBeGreaterThanOrEqual(label.x+label.width);
  }
  await secondary.press('Enter');
  await expect(next.getByRole('button',{name:'正在整理…',exact:true})).toBeDisabled();
  expect(structureRequests).toBe(1);
  finishStructure();
  await expect(secondary).toHaveCount(0);
  await primary.press('Enter');
  await expect(page).toHaveURL(/#today/);
});

test('opening Research starts a candidate review and refreshes the route counts',async({page},info)=>{
  let completed=false,runs=0;
  await page.route('**/api/research-map',async route=>{
    const response=await route.fetch(),body=await response.json();
    if(!response.ok()||!body.tracks)return route.fulfill({response});
    const tracks=body.tracks.map(track=>track.id==="acceptance-quantum"?{
      ...track,pendingEvidenceCount:completed?1:2,automaticEvidencePendingCount:completed?0:1,
      automaticEvidenceConfirmedCount:completed?1:0,
    }:track);
    return route.fulfill({response,json:{...body,tracks}});
  });
  let finish;
  const modelResult=new Promise(resolve=>{finish=resolve});
  await page.route('**/api/research-maintenance',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    expect(route.request().postDataJSON()).toEqual({spaceId:'acceptance-library'});
    runs++;
    await modelResult;
    completed=true;
    return route.fulfill({json:{reviewed:1,confirmed:1,nextAt:Date.now()+120000}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#threads?space=acceptance-library');
  const lead=page.getByRole('region',{name:'研究线索'}).getByRole('article')
    .filter({has:page.getByRole('heading',{name:'量子编码条件比较',exact:true})});
  const entry=lead.getByRole('heading',{name:'量子编码条件比较',exact:true})
    .getByRole('button',{name:'进入研究：量子编码条件比较',exact:true});
  await expect(lead.getByRole('button',{name:/进入研究/})).toHaveCount(1);
  await expect(lead.getByRole('button',{name:/查找一次/})).toBeVisible();
  await expect(entry).toBeVisible();
  expect((await entry.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await lead.evaluate(row=>row.scrollWidth<=row.clientWidth+1)).toBe(true);
  await expect(lead.getByText('1 篇待后台复核',{exact:true})).toBeVisible();
  await expect(lead.getByText('1 篇可选论文',{exact:true})).toBeVisible();
  await lead.screenshot({path:info.outputPath('research-route-row.png')});
  await expect.poll(()=>runs).toBe(1);
  finish();
  await expect(lead.getByText('其中 1 篇自动收录',{exact:true})).toBeVisible();
  await expect(lead.getByText('1 篇待后台复核',{exact:true})).toHaveCount(0);
});

test('route materials show the exact pending papers and keep old search links usable',async({page})=>{
  await page.goto('/__acceptance/start');
  const route='/#thread/acceptance-quantum/';
  await page.goto(route+'evidence?space=acceptance-library');
  const supplement=page.getByRole('button',{name:'补充论文',exact:true});
  const list=page.getByRole('region',{name:'路线论文列表'});
  await expect(supplement).toHaveAttribute('aria-expanded','false');
  await expect(list.getByRole('heading',{name:'Search intake fixture Alpha'})).toHaveCount(0);
  await list.getByRole('button',{name:/^候选论文\s*1$/}).click();
  await expect(page).toHaveURL(/materialGroup=pending/);
  const paper=list.getByRole('button',{name:'Search intake fixture Alpha'});
  await expect(paper).toBeVisible();
  await expect(list.getByText('核对擦除信道的反馈约束。')).toBeVisible();
  await expect(list.getByText('可选参考',{exact:true})).toBeVisible();
  const menu=list.getByLabel('更多操作：Search intake fixture Alpha',{exact:true});
  await menu.click();
  for(const label of ['纳入主干','收为补充','不纳入本路线']){
    await expect(list.getByRole('button',{name:label,exact:true})).toBeVisible();
  }
  await expect(list.getByRole('button',{name:'不纳入本路线',exact:true})).toBeInViewport();
  await menu.press('Escape');
  await expect(list.getByRole('button',{name:'纳入主干',exact:true})).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(list.getByRole('heading',{name:'Search intake fixture Beta'})).toHaveCount(0);
  await list.getByRole('searchbox').fill('intake fixture');
  await paper.click();
  await expect(page).toHaveURL(/#paper\/acceptance-intake-alpha/);
  await page.reload();
  await page.getByRole('button',{name:'← 返回原路线',exact:true}).click();
  await expect(list.getByRole('searchbox')).toHaveValue('intake fixture');
  await expect(list.getByRole('button',{name:/^候选论文\s*1$/})).toHaveAttribute('aria-pressed','true');
  await expect(paper).toBeVisible();
  await expect(page).toHaveURL(/materialPaper=acceptance-intake-alpha/);
  const panels=page.getByRole('navigation',{name:'路线工作台'});
  await panels.getByRole('button',{name:'阅读指南',exact:true}).click();
  await page.reload();
  await panels.getByRole('button',{name:'材料',exact:true}).click();
  await expect(list.getByRole('searchbox')).toHaveValue('intake fixture');
  await expect(list.getByRole('button',{name:/^候选论文\s*1$/})).toHaveAttribute('aria-pressed','true');
  await expect(paper).toBeInViewport();

  const back=page.getByRole('button',{name:'← 返回路线列表',exact:true});
  const search=page.getByRole('textbox',{name:'查找研究线索',exact:true});
  const quantum=page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true});
  await back.click();
  await expect(page.getByText('1 篇可选论文',{exact:true}).first()).toBeVisible();
  await search.fill('量子编码');
  await quantum.click();
  await page.reload();
  await back.click();
  await expect(search).toHaveValue('量子编码');
  await search.fill('');
  await page.getByRole('button',{name:'进入研究：另一条研究路线',exact:true}).click();
  await expect(page).toHaveURL(/#thread\/acceptance-other\/evidence/);
  await expect(list.getByRole('searchbox')).toHaveValue('');
  await list.getByRole('searchbox').fill('only on second route');
  await back.click();
  await quantum.click();
  await expect(list.getByRole('searchbox')).toHaveValue('intake fixture');
  await expect(paper).toBeInViewport();
  await page.goto(route+'gaps?space=acceptance-library');
  await expect(supplement).toHaveAttribute('aria-expanded','true');
  await supplement.click();
  await expect(supplement).toHaveAttribute('aria-expanded','false');
  await expect(page).toHaveURL(/#thread\/acceptance-quantum\/evidence/);
});

test('Today groups papers around one question and preserves the reading links',async({page})=>{
  await page.goto('/demo#today?space=demo-mathematics');
  await expect(page.getByRole('heading',{name:'今日快报'})).toBeVisible();
  const feature=page.getByRole('region',{name:'本期主推'});
  await expect(feature).toHaveAttribute('data-edition','topic');
  await expect(feature.getByRole('article')).toHaveCount(2);
  await expect(feature.getByText('Annals of Mathematics',{exact:false})).toBeVisible();
  const read=feature.getByRole('article').first().getByRole('heading').getByRole('button');
  await read.click();
  await expect(page).toHaveURL(/#paper\//);
  await page.getByRole('button',{name:'← 返回今日',exact:true}).click();
  await expect(feature).toBeVisible();
});

test('the engineering sample has a legible real figure and supports peers of equal priority',async({page})=>{
  await page.goto('/demo/brief');
  const feature=page.getByRole('region',{name:'本期主推'});
  await expect(feature).toHaveAttribute('data-edition','single');
  const figure=feature.getByRole('img');
  await expect(figure).toBeVisible();
  await expect.poll(()=>figure.evaluate(image=>image.naturalWidth)).toBeGreaterThan(0);
  await expect(feature.getByRole('link',{name:'CC BY 4.0'})).toBeVisible();
  await page.getByRole('link',{name:'并列主推'}).click();
  await expect(feature).toHaveAttribute('data-edition','independent');
  await expect(feature.getByRole('article')).toHaveCount(2);
  await expect(feature.getByRole('link',{name:'查看依据 ↗'})).toHaveCount(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(await page.evaluate(()=>document.documentElement.clientWidth));
});

test('Today has field picks without a question and the optional editor preserves them',async({page})=>{
  await page.goto('/demo?preview=field#today?space=demo-mathematics');
  const field=page.getByRole('region',{name:'领域精选',exact:true});
  const feature=page.getByRole('region',{name:'本期主推',exact:true});
  const scope=field.locator('summary');
  const action=field.getByRole('button',{name:'提出研究问题',exact:true});
  await expect(field).toContainText('KLS 猜想、函数不等式与随机局部化');
  await expect(scope).toBeVisible();
  await expect(action).toBeVisible();
  const [scopeBox,actionBox]=await Promise.all([scope.boundingBox(),action.boundingBox()]);
  expect(actionBox.y).toBe(scopeBox.y);
  expect(actionBox.height).toBe(scopeBox.height);
  await scope.click();
  await expect(field.getByText(/KLS 猜想、函数不等式与随机局部化/)).toBeVisible();
  expect(await action.boundingBox()).toEqual(actionBox);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(await page.evaluate(()=>document.documentElement.clientWidth));
  await scope.click();
  await expect(feature).toHaveAttribute('data-edition','independent');
  await expect(feature.getByRole('article')).toHaveCount(3);
  await expect(page.getByRole('textbox',{name:'你想弄清什么问题？'})).toHaveCount(0);
  await action.click();
  await expect(page.getByRole('textbox',{name:'你想弄清什么问题？'})).toBeFocused();
  await page.getByRole('button',{name:'放弃输入',exact:true}).click();
  await expect(action).toBeFocused();
  await expect(feature.getByRole('article')).toHaveCount(3);
});


test('archived evaluation links open the matching published report',async({page})=>{
  for (const [path,version] of [['/research-evaluation','v1'],['/research-evaluation/v2','v2']]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp('/demo/process\\?view=pilot&version='+version+'$'));
    await expect(page.getByRole('combobox',{name:'运行记录'})).toHaveValue(version);
  }
});

test('changing the link while the monitor is pending starts no background reads for either space',async({page})=>{
  const own='acceptance-library', other='acceptance-unavailable-space';
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  await page.addInitScript(({own,other})=>{
    localStorage.setItem('pi-active-space',own);
    // A request that was already in flight can reach page.route after the URL changes.
    // Check the actual dispatch inside this document as well.
    const fetch=window.fetch;
    window.lateReads=[];window.completedBriefReads=0;
    window.fetch=function(input){
      const url=new URL(input instanceof Request?input.url:input,document.baseURI);
      if(location.hash.includes(other)&&url.pathname.startsWith('/api/'))window.lateReads.push(url.pathname);
      const response=fetch.apply(this,arguments);
      if(url.pathname==='/api/task-brief' && url.searchParams.has('archive'))
          response.then(r=>r.clone().text()).then(()=>window.completedBriefReads++).catch(()=>{});
      return response;
    };
  },{own,other});
  const held=Promise.withResolvers(), release=Promise.withResolvers();
  const foreign=[];
  let pending=false;
  await page.route('**/api/**',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.searchParams.get('spaceId')===other||request.postData()?.includes(other))foreign.push(url.pathname);
    if(!pending&&url.pathname==='/api/monitor'&&request.method()==='GET'&&url.searchParams.get('spaceId')===own){
      pending=true;
      held.resolve();
      await release.promise;
    }
    await route.continue().catch(()=>{});
  });
  try {
    await page.goto('/?acceptance=linked#today?space='+own,{waitUntil:'domcontentloaded'});
    await held.promise;
    await page.waitForFunction(()=>window.completedBriefReads>0);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    // A focus event can reach the previous page before the hashchange handler.
    await page.evaluate(id=>{
      location.hash='#paper/missing?space='+id;
      window.dispatchEvent(new Event('focus'));
    },other);
    const notice=page.getByRole('alert').filter({hasText:'当前工作区无法访问这个链接'});
    await expect(notice).toBeVisible();
    release.resolve();
    await notice.getByRole('button',{name:'访问与恢复',exact:true}).click();
    await expect(page.getByRole('link',{name:'登录 ChatGPT',exact:true})).toBeVisible();
    await expect(page.locator('main.v2-today,.v2-sidebar,.v2-topbar')).toHaveCount(0);
    expect(await page.evaluate(()=>localStorage.getItem('pi-active-space'))).toBe(own);
    expect(await page.evaluate(()=>window.lateReads)).toEqual([]);
    const resumed=page.waitForRequest(req=>{
      const url=new URL(req.url());
      return url.pathname==='/api/research-entry'&&url.searchParams.get('spaceId')===own;
    });
    await notice.getByRole('button',{name:'返回当前空间'}).click();
    await expect(page.locator('main.v2-today')).toBeVisible();
    await resumed;
    await page.goBack();
    await expect(notice).toBeVisible();
    expect(foreign).toEqual([]);
    expect(await page.evaluate(()=>window.lateReads)).toEqual([]);
  } finally { release.resolve(); }
});
