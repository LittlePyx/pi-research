import {expectCenteredDialog} from './assert-centered-dialog.mjs';
import {reloadInPlace} from './reload-in-place.mjs';
import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const sample=JSON.parse(await readFile(new URL('../fixtures/library-comparison.json',import.meta.url),'utf8'));
const question='比较反馈擦除信道和通用编码的适用条件；不跨设定直接排序。';
const controls=`http://127.0.0.1:${process.env.PI_BROWSER_TEST_CONTROL_PORT||8147}`;
const pageErrors=new WeakMap();
const route=page=>page.getByRole('combobox',{name:'比较所属路线',exact:true});
async function selectLibraryRoute(page,id){
  const picker=route(page);
  if(!await picker.isVisible())await page.getByRole('button',{name:'比较选材',exact:true}).click();
  await picker.selectOption(id);
}
const query=page=>page.getByRole('textbox',{name:'搜索标题、作者、期刊或论文介绍',exact:true});
const choose=(page,index)=>page.getByRole('checkbox',{name:'选择比较 '+sample.sources[index].title,exact:true});
const tray=page=>page.getByRole('complementary',{name:'已选比较论文',exact:true});
async function expandTask(page){
 const button=tray(page).getByRole('button',{name:'展开任务',exact:true});
 if(await button.isVisible())await button.click();
}
async function taskClick(page,options){
 const button=tray(page).getByRole('button',options);
 if(!await button.isVisible())await expandTask(page);
 await button.click();
}
async function questionField(page){
  const panel=page.getByRole('region',{name:'从论文库开始比较',exact:true});
  if(new URL(page.url()).hash.startsWith('#library')){
    await expect(panel).toBeVisible();
    const details=panel.locator('details');
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
  }else if(new URL(page.url()).hash.startsWith('#workbook/')){
    const details=page.locator('.pi-workbook-picker');
    await expect(details).toBeVisible();
    if(await details.getAttribute('open')===null)await details.locator('summary').click();
  }
  return page.getByRole('textbox',{name:'本次比较问题',exact:true});
}
async function setQuestion(page,value){await (await questionField(page)).fill(value);}
async function checkQuestion(page,value){await expect(await questionField(page)).toHaveValue(value);}
async function primaryNavigation(page,name){
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  if(await menu.isVisible())await menu.click();
  await page.getByRole('navigation',{name:'主导航',exact:true}).getByRole('button',{name}).click();
}
async function selectFromSearch(page,{expand=true}={}){
  await page.goto('/__acceptance/start');
  await selectLibraryRoute(page,'acceptance-quantum');
  await setQuestion(page,question);
  await page.getByRole('button',{name:/^已接受/}).click();
  await page.getByRole('combobox',{name:'资料筛选',exact:true}).selectOption('notes');
  await page.getByRole('combobox',{name:'历史记录排序',exact:true}).selectOption('newest');
  await expect(query(page)).toHaveValue('erasure');
  await choose(page,0).check();
  await page.getByRole('button',{name:'下一页',exact:true}).click();
  await choose(page,1).check();
  await expect(tray(page)).toContainText('2/3');
  await expect(async()=>{
    if (expand) await expandTask(page);
    await expect(tray(page).getByRole('button',{name:/^(开始新比较|继续这次比较) →$/})).toBeEnabled({timeout:1000});
  }).toPass({timeout:15000});
}
async function enterComparison(page){
  await selectFromSearch(page);
  await taskClick(page,{name:/^(开始新比较|继续这次比较) →$/});
  await checkQuestion(page,question);
  await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();
}
// Only the local acceptance control is idempotent. Verify its reply
// before exercising the normal refresh and recovery buttons.
async function releaseComparisonLock(page) {
  const response = await page.request.get('/__acceptance/release', {maxRetries: 1});
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe('released');
}
async function ready(page){await expect(page.getByRole('region',{name:'比较成果概览',exact:true})).toBeVisible();if(!await page.getByRole('textbox',{name:'目前的判断及依据',exact:true}).isVisible())await page.getByRole('region',{name:'比较成果概览',exact:true}).getByRole('button',{name:/^(记录我的判断|编辑我的判断|查看本地草稿)$/}).click();await expect(page.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toBeVisible();}
async function saveComparison(page,button){
 const response=page.waitForResponse(r=>{
  const request=r.request();
  return request.method()==='POST'&&new URL(r.url()).pathname==='/api/research-workbook'
    && request.postDataJSON()?.action==='save-artifact';
 });
 await button.click();
 const result=await response;
 expect(result.status()).toBe(200);
 const revision=(await result.json()).workbook.artifact.revision;
 expect(revision).toBeGreaterThan(0);
 await expect(page.locator('.pi-overview-judgment .pi-overview-label')).toContainText('已保存 · 版本 '+revision);
}
async function assertSearchRestored(page){
  await expect(page).toHaveURL(/#library\?/);
  await expect(query(page)).toHaveValue('erasure');
  await expect(route(page)).toHaveValue('acceptance-quantum');
  await expect(page.getByRole('combobox',{name:'资料筛选',exact:true})).toHaveValue('notes');
  await expect(page.getByRole('combobox',{name:'历史记录排序',exact:true})).toHaveValue('newest');
  await expect(page.locator('.v2-library-tabs button[aria-pressed="true"]')).toContainText('已接受');
  await expect(page).toHaveURL(/page=2/);
  await expect(choose(page,1)).toBeChecked();
  await expect(tray(page)).toContainText(sample.sources[0].title);
  await expect(tray(page)).toContainText(sample.sources[1].title);
}
test.beforeEach(async({page,request})=>{
  const errors=[];pageErrors.set(page,errors);page.on('pageerror',error=>errors.push(error.message));
  // The local fixture resets are idempotent. Allow one retry on a dropped
  // loopback socket and always check the HTTP response before opening the UI.
  await expect(await request.get('/__acceptance/reset',{maxRetries:1})).toBeOK();
  await expect(await request.get(controls+'/scenario',{maxRetries:1})).toBeOK();
  await page.route('**/*',async routed=>{const url=new URL(routed.request().url());if(['127.0.0.1','localhost'].includes(url.hostname))await routed.continue();else await routed.abort();});
});
test.afterEach(async({page})=>{expect(pageErrors.get(page)||[],'browser must not report unhandled application errors').toEqual([]);});
test('Today distinguishes discarding a draft, keeping a question and stopping tracking',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const spaceId=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  const savedQuestion='What determines the boundary of the finite-blocklength coding result?';
  const receipt=await page.request.post('/api/research-entry',{data:{spaceId,question:savedQuestion}});
  expect(receipt.ok()).toBeTruthy();
  const {goal}=await receipt.json();
  const note=async()=>{
    const response=await page.request.get('/api/monitor?'+new URLSearchParams({spaceId,paperId:sample.sources[0].id}),{maxRetries:1});
    return (await response.json()).monitor.historyPapers.find(p=>p.id===sample.sources[0].id).readingNote;
  };
  const savedNote=await note();
  expect(savedNote).toContain('offline browser acceptance source');
  await page.goto('/#today?space='+spaceId+'&panel=home');
  const card=page.locator('.pi-today-question');
  const stop=card.getByRole('button',{name:'取消跟踪',exact:true});
  const keep=card.getByRole('button',{name:'保留问题',exact:true});
  const deletes=[];
  page.on('request',r=>{if(r.method()==='DELETE'&&r.url().includes('/api/research-entry'))deletes.push(r);});
  await expect(card.getByText(savedQuestion,{exact:true})).toBeVisible();
  await card.getByRole('button',{name:'提出另一个问题',exact:true}).click();
  const input=card.getByRole('textbox',{name:'你想弄清什么问题？',exact:true});
  await expect(input).toBeFocused();
  await input.fill('An isolated unsubmitted replacement');
  await card.getByRole('button',{name:'放弃输入',exact:true}).click();
  await expect(card.getByText(savedQuestion,{exact:true})).toBeVisible();
  await expect(input).toHaveCount(0);
  await stop.click();
  await expect(keep).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(stop).toBeFocused();
  expect(deletes).toHaveLength(0);
  await stop.click();
  await page.screenshot({path:info.outputPath('today-question-confirmation.png')});
  await card.getByRole('button',{name:'确认取消跟踪',exact:true}).click();
  await expect(card.getByText('已取消跟踪。论文和笔记可继续阅读。')).toBeVisible();
  await expect(card.getByText(savedQuestion,{exact:true})).toHaveCount(0);
  expect(deletes).toHaveLength(1);
  await expect(page.getByRole('heading',{name:'今日快报',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:sample.sources[0].title,exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('today-reading-after-stop.png')});
  await page.goto('/#today?space='+spaceId+'&panel=reading');
  await expect(page.getByRole('heading',{name:'今日快报',exact:true})).toBeVisible();
  await expect(input).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('region',{name:'领域精选',exact:true}).getByRole('button',{name:'提出研究问题',exact:true})).toBeVisible();
  await expect(card.getByText(savedQuestion,{exact:true})).toHaveCount(0);
  expect(await note()).toBe(savedNote);
  const removed=await page.request.get('/api/research-entry?'+new URLSearchParams({spaceId,goalId:goal.id}),{maxRetries:1});
  expect(removed.status()).toBe(410);
});
test('a library paper opens its citation network first and keeps the starting point through reading and refresh',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const origin=page.locator('[data-library-paper]').filter({has:page.getByRole('heading',{name:sample.sources[0].title,exact:true})});
  await origin.getByRole('button',{name:'更多',exact:true}).click();
  await origin.getByRole('button',{name:'在图谱中探索',exact:true}).click();
  const network=page.getByRole('region',{name:'引用网络',exact:true});
  const references=network.locator('[data-kind="reference"]'),citations=network.locator('[data-kind="citation"]');
  await expect(network.locator('.pi-citation-origin')).toContainText(sample.sources[0].title);
  await expect(network.locator('.pi-citation-origin')).toBeInViewport();
  await expect(page.locator('.pi-library-catalog-switch')).toHaveCount(0);
  await expect(query(page)).toHaveCount(0);
  await expect(references.getByRole('listitem')).toHaveCount(3);
  await expect(citations).toContainText('Later citing study');
  await page.screenshot({path:info.outputPath('citation-network.png')});
  const details=network.getByRole('region',{name:'关系详情',exact:true});
  await citations.getByRole('button',{name:/Later citing study/}).click();
  await expect(details).toBeInViewport();
  await expect(details).toContainText('此文引用起点论文');
  await references.getByRole('button',{name:'查看全部 4 篇 →'}).click();
  await expect(references.getByRole('listitem')).toHaveCount(4);
  await references.getByRole('button',{name:/External reference 3/}).click();
  await expect(details).toContainText('起点论文引用此文');
  await expect(details).toContainText('Semantic Scholar');
  await expect(details.getByRole('link',{name:'打开来源 ↗'})).toBeVisible();
  await expect(details.getByRole('button',{name:'以此为起点',exact:true})).toHaveCount(0);
  await references.getByRole('button',{name:new RegExp(sample.sources[1].title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).click();
  await details.getByRole('button',{name:'以此为起点',exact:true}).click();
  await expect(network.locator('.pi-citation-origin')).toContainText(sample.sources[1].title);
  await expect(citations).toContainText(sample.sources[0].title);
  await expect(page).toHaveURL(new RegExp('libraryFocus='+sample.sources[1].id));
  await network.getByRole('button',{name:'阅读起点论文',exact:true}).click();
  await expect(page).toHaveURL(/#paper\//);
  await page.reload();
  await page.locator('.v2-back').click();
  await expect(network.locator('.pi-citation-origin')).toContainText(sample.sources[1].title);
  await page.getByRole('button',{name:'← 返回论文库',exact:true}).click();
  await expect(query(page)).toHaveValue('erasure');
});
test('similarity explorer opens underlying papers and preserves the selection between graph and list',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  await page.goto('/#threads?'+new URLSearchParams({space,graph:sample.sources[0].id,graphFrom:'library',graphMode:'similarity',libraryFocus:sample.sources[0].id}));
  const panel=page.getByRole('region',{name:'相似论文网络',exact:true});
  const title=sample.sources[1].title;
  await panel.getByRole('button',{name:title,exact:true}).click();
  const detail=panel.getByRole('region',{name:'相似关系详情'});
  await detail.getByText('两篇都引用了',{exact:true}).click();
  await expect(detail.locator('.sim-evidence[open] li').first()).toBeVisible();
  const common=panel.getByRole('button',{name:/^共同基础文献/});
  await common.click();
  const reading=panel.locator('.sim-reading');
  await reading.locator('summary').first().click();
  await reading.getByRole('button',{name:title,exact:true}).first().click();
  await expect(detail).toContainText(title);
  if(info.project.name==='mobile'){
    await panel.getByRole('button',{name:'展开图谱',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'相似关系图'});
    await expectCenteredDialog(dialog);
    await dialog.getByRole('button',{name:sample.sources[0].title,exact:true}).click();
    await expect(dialog.getByRole('region',{name:'相似关系详情'})).toContainText('当前起点');
    await dialog.getByRole('button',{name:'关闭',exact:true}).click();
    await expect(dialog).toHaveCount(0);
  }else{
    await panel.getByRole('button',{name:'查看列表',exact:true}).click();
    await expect(panel.getByRole('button',{name:title,exact:true})).toHaveAttribute('aria-pressed','true');
    await panel.getByRole('button',{name:'查看图谱',exact:true}).click();
  }
  await panel.scrollIntoViewIfNeeded();
  await panel.screenshot({path:info.outputPath('similarity-evidence.png')});
  const widths=await panel.evaluate(el=>[el.clientWidth,el.scrollWidth]);
  expect(widths[1]).toBeLessThanOrEqual(widths[0]+1);
});
test('external paper opens a sourced graph without importing and returns to its recommendations',async({page})=>{
  const external={id:'a'.repeat(40),canonicalId:'doi:10.1234/external',title:'External origin fixture',authors:'Source Author',year:'2025',url:'https://doi.org/10.1234/external',external:true};
  const peer={id:sample.sources[1].id,canonicalId:'doi:10.1234/local',title:sample.sources[1].title,authors:'Library Author',year:'2023',url:'https://doi.org/10.1234/local'};
  const actions=[];
  await page.route('**/api/paper-discovery',async route=>{
    const body=route.request().postDataJSON();actions.push(body.action);
    const result=body.action==='discover'?{papers:[external],status:'ready',checkedAt:1,originTitle:'Local seed',tracks:[]}:
      {map:{origin:external,papers:[peer],edges:[{from:external.id,to:peer.id,weight:.7,source:'Semantic Scholar',references:2}]},
       status:'sampled',references:50,citations:0,scanned:2,originHasLinks:true,limit:768};
    await route.fulfill({json:result});
  });
  await page.goto('/__acceptance/start');
  const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  await page.goto('/#threads?'+new URLSearchParams({space,graph:sample.sources[0].id,graphFrom:'library',graphMode:'similarity',libraryFocus:sample.sources[0].id}));
  await page.getByRole('button',{name:'查找外部论文',exact:true}).click();
  await page.getByRole('button',{name:/External origin fixture/}).click();
  await page.getByRole('button',{name:'查看共同文献图谱',exact:true}).click();
  const graph=page.getByRole('region',{name:'外部论文的共同文献图谱'});
  await expect(graph).toContainText('每个方向取前 50 条记录');
  await graph.getByRole('button',{name:peer.title,exact:true}).click();
  await expect(graph.getByRole('region',{name:'相似关系详情'})).toContainText('共享 2 篇参考文献');
  await graph.getByRole('button',{name:'返回外部推荐',exact:true}).click();
  await expect(page.getByRole('button',{name:'查看共同文献图谱',exact:true})).toBeVisible();
  expect(actions).toEqual(['discover','evidence']);
});
test('graph comparison preserves two papers, the question and the selected similarity after returning',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const origin=page.locator('[data-library-paper]').filter({has:page.getByRole('heading',{name:sample.sources[0].title,exact:true})});
  await origin.getByRole('button',{name:'更多',exact:true}).click();
  await origin.getByRole('button',{name:'在图谱中探索',exact:true}).click();
  const controls=page.getByRole('region',{name:'从图谱开始比较',exact:true});
  await controls.getByRole('combobox',{name:'比较所属路线'}).selectOption('acceptance-quantum');
  await controls.locator('summary').click();
  await controls.getByRole('textbox',{name:'本次比较问题'}).fill(question);
  const citations=page.getByRole('region',{name:'引用网络',exact:true});
  const add=(region,index)=>region.getByRole('button',{name:'加入比较 '+sample.sources[index].title,exact:true});
  await add(citations,0).click();
  await page.getByRole('button',{name:'相似论文',exact:true}).click();
  await expect(citations).toHaveCount(0);
  const similarity=page.getByRole('region',{name:'相似论文网络',exact:true});
  const details=similarity.getByRole('region',{name:'相似关系详情'});
  await similarity.getByRole('button',{name:sample.sources[1].title,exact:true}).click();
  await expect(details).toContainText('共享 2 篇参考文献');
  await add(details,1).click();
  await expect(tray(page)).toContainText('2/3');
  await page.screenshot({path:info.outputPath('similarity-network.png')});
  await page.reload();
  await expect(details).toContainText(sample.sources[1].title);
  await expect(tray(page)).toContainText('2/3');
  await taskClick(page,{name:/^(开始新比较|继续这次比较) →$/});
  await expect(page).toHaveURL(/#workbook\/acceptance-quantum/);
  await checkQuestion(page,question);
  await expect(page.locator('.pi-workbook-picker')).toContainText(sample.sources[0].title);
  await expect(page.locator('.pi-workbook-picker')).toContainText(sample.sources[1].title);
  await page.reload();
  await checkQuestion(page,question);
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await expect(page).toHaveURL(/graphMode=similarity/);
  await expect(details).toContainText(sample.sources[1].title);
  await expect(tray(page)).toContainText('2/3');
  await controls.getByRole('combobox',{name:'比较所属路线'}).selectOption('acceptance-other');
  await expect(tray(page)).toHaveCount(0);
  await controls.getByRole('combobox',{name:'比较所属路线'}).selectOption('acceptance-quantum');
  await expect(tray(page)).toContainText('2/3');
});
test('exploration offers two views and old reading links go to the focused citations',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  await page.goto('/#threads?space='+space+'&graph=all&graphSurface=routes&graphMode=similarity&graphTrack=acceptance-quantum&graphFocus=acceptance-route-0');
  const panel=page.getByRole('region',{name:'论文关系',exact:true});
  const navigation=page.getByRole('navigation',{name:'论文关系类型'});
  await expect(navigation.getByRole('button')).toHaveCount(2);
  const similarity=panel.getByRole('region',{name:'相似论文网络'});
  const citations=panel.getByRole('region',{name:'知识引用流工作台'});
  await expect(page.getByRole('combobox',{name:'探索范围'})).toHaveValue('acceptance-quantum');
  await similarity.getByRole('button',{name:sample.sources[1].title,exact:true}).click();
  await expect(similarity).toContainText('共享 2 篇参考文献');
  await expect(citations).toHaveCount(0);
  await page.screenshot({path:info.outputPath('route-materials.png')});
  await navigation.getByRole('button',{name:'直接引用',exact:true}).click();
  await expect(similarity).toHaveCount(0);
  await expect(citations).toContainText(sample.sources[1].title);
  await expect(citations.getByRole('region',{name:'已核验引用关系'})).toBeVisible();
  await expect(citations).toContainText('Later citing study');
  await citations.getByRole('button',{name:'仅本路线',exact:true}).click();
  await expect(citations).not.toContainText('Later citing study');
  await citations.getByRole('button',{name:'全部已查到',exact:true}).click();
  await expect(citations).toContainText('Later citing study');
  const focus=panel.getByRole('combobox',{name:'焦点论文'});
  await focus.selectOption('acceptance-route-1');
  await expect(citations).not.toContainText('Later citing study');
  const lookup=citations.getByRole('button',{name:'继续查询上下游',exact:true});
  await expect(lookup).toBeInViewport();
  await lookup.click();
  await expect(citations.locator('[data-kind="reference"]')).toContainText('New external reference');
  await expect(citations.locator('[data-kind="citation"]')).toContainText('New external citing work');
  await page.reload();
  await expect(focus).toHaveValue('acceptance-route-1');
  await expect(citations).toContainText('New external reference');
  await page.screenshot({path:info.outputPath('route-citations.png')});
  await page.goto(page.url().replace('graphMode=citations','graphMode=path'));
  await expect(page).toHaveURL(/graphMode=citations/);
  await expect(focus).toHaveValue('acceptance-route-1');
  await expect(citations).toContainText('New external reference');
  await citations.getByRole('button',{name:'研究计划 →',exact:true}).click();
  await expect(page).toHaveURL(/#thread\/acceptance-quantum\/problem\?.*routeFocus=tasks/);
  await page.goBack();
  await expect(citations).toBeVisible();
  await expect(focus).toHaveValue('acceptance-route-1');
});
test('route paper list filters, reads and compares without choosing the route twice',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  await page.goto('/#threads?space='+space+'&graph=all&graphSurface=routes&graphTrack=acceptance-quantum');
  const list=page.getByRole('region',{name:'路线论文列表'});
  const search=list.getByRole('searchbox',{name:'搜索路线材料'});
  const add=index=>list.getByRole('button',{name:'加入比较 '+sample.sources[index].title,exact:true});
  await expect(page).toHaveURL(/#thread\/acceptance-quantum\/evidence/);
  await expect(page.getByRole('combobox',{name:'探索范围'})).toHaveCount(0);
  await expect(list.getByRole('link',{name:/Route-only source/})).toBeVisible();
  const layout=await search.evaluate(input=>{
    const heading=document.querySelector('.v2-route-workspace-head');
    const {left,top}=heading.querySelector('h1').getBoundingClientRect();
    const kicker=heading.querySelector('.v2-kicker').getBoundingClientRect();
    return {
      stacked:kicker.left===left&&kicker.bottom<=top,
      searchInset:parseFloat(getComputedStyle(input).paddingInlineStart),
      horizontalOverflow:document.documentElement.scrollWidth>innerWidth,
    };
  });
  expect(layout).toEqual({stacked:true,searchInset:38,horizontalOverflow:false});
  await expect(list.getByRole('button',{name:'加入比较 Route-only source',exact:true})).toHaveCount(0);
  await list.getByRole('button',{name:'补充材料',exact:true}).click();
  await expect(list.getByText('暂无已收录的补充材料')).toBeVisible();
  await expect(list.getByRole('button',{name:'从论文库补充',exact:true})).toBeVisible();
  await search.fill('Erasure pagination fixture 59');
  const materials=page.getByRole('region',{name:'路线材料',exact:true});
  const addPapers=materials.getByRole('button',{name:'补充论文',exact:true});
  const libraryLink=materials.getByRole('button',{name:'从论文库补充',exact:true});
  await expect(libraryLink).toBeHidden();
  await addPapers.click();
  await expect(addPapers).toHaveAttribute('aria-expanded','true');
  await expect(page).toHaveURL(/materialSearch=1/);
  await expect(materials.getByRole('button',{name:'在 arXiv 搜索',exact:true})).toBeVisible();
  await addPapers.press('Enter');
  await expect(libraryLink).toBeHidden();
  await expect(page).not.toHaveURL(/materialSearch=1/);
  await addPapers.press('Enter');
  await libraryLink.click();
  await expect(page).toHaveURL(/#library\?/);
  await expect(query(page)).toHaveValue('Erasure pagination fixture 59');
  const membership=page.getByRole('combobox',{name:'归类并加入文献集合'});
  await membership.selectOption('method');
  await expect(membership).toHaveValue('method');
  await page.reload();
  await expect(membership).toHaveValue('method');
  await page.getByRole('button',{name:'返回路线材料',exact:true}).click();
  await expect(search).toHaveValue('Erasure pagination fixture 59');
  await list.getByRole('button',{name:'补充材料',exact:true}).click();
  await expect(list.getByRole('heading',{name:'Erasure pagination fixture 59'})).toBeVisible();
  const exclusion=list.getByRole('button',{name:'从集合排除',exact:true});
  await list.getByLabel('更多操作：Erasure pagination fixture 59',{exact:true}).click();
  await exclusion.click();
  await expect(list.getByText('没有匹配的论文')).toBeVisible();
  await search.clear();
  await list.getByRole('button',{name:'路线主干',exact:true}).click();
  await add(0).click();
  await add(1).click();
  await page.screenshot({path:info.outputPath('route-paper-list.png')});
  await search.fill('universality');
  const result=list.getByRole('listitem').filter({has:page.getByRole('heading',{name:sample.sources[1].title,exact:true})});
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await result.getByLabel('更多操作：'+sample.sources[1].title,{exact:true}).click();
  await result.getByRole('button',{name:'查看论文关系',exact:true}).click();
  await expect(page.getByRole('region',{name:'知识引用流工作台'})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'← 返回路线材料',exact:true}).click();
  await expect(search).toHaveValue('universality');
  await result.getByRole('button',{name:sample.sources[1].title,exact:true}).click();
  await expect(page).toHaveURL(/#paper\//);
  await page.reload();
  await page.getByRole('button',{name:'← 返回原路线',exact:true}).click();
  await expect(search).toHaveValue('universality');
  await expect(result).toBeInViewport();
  const current=page.getByRole('region',{name:'当前任务',exact:true});
  await expect(current).toContainText('已选 2/3 篇论文');
  const questionEditor=page.locator('.pi-materials-edit-question');
  await questionEditor.locator('summary').click();
  const editor=questionEditor.getByRole('textbox',{name:'本次比较问题'});
  await editor.fill('');
  await editor.pressSequentially('Compare both');
  await expect(editor).toHaveValue('Compare both');
  await editor.fill(sample.content.questionZh);
  await current.getByRole('button',{name:/^(开始新比较|继续这次比较)$/}).click();
  await expect(page).toHaveURL(/#workbook\/acceptance-quantum/);
  await checkQuestion(page,sample.content.questionZh);
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await expect(search).toHaveValue('universality');
  await page.goto('/#thread/acceptance-other/evidence?space='+space);
  await expect(search).toHaveValue('');
  await expect(current).not.toContainText('已选 2/3 篇论文');
  await expect(list.getByText('这条路线还没有材料')).toBeVisible();
  await page.goto('/#thread/acceptance-quantum/evidence?space='+space);
  await expect(current).toContainText('已选 2/3 篇论文');
});
test('research memory finds an older saved comparison after a new draft and returns to that exact record',async({page})=>{
  test.setTimeout(90000);
  await enterComparison(page);await ready(page);
  const overview=page.getByRole('region',{name:'比较成果概览',exact:true});
  const decision='旧比较的可核对判断：原文条件以摘要为准。';
  await overview.getByRole('textbox',{name:'目前的判断及依据',exact:true}).fill(decision);
  await overview.getByRole('button',{name:'保存判断与笔记',exact:true}).click();
  await expect(overview).toContainText('已保存 · 版本 1');
  const workbookId=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('workbookId');
  const scope={spaceId:'acceptance-library',trackId:'acceptance-quantum'};
  const workbook=await (await page.request.get('/api/research-workbook?'+new URLSearchParams({...scope,workbookId}))).json();
  const newer='新比较草稿：两篇论文的假设与约束如何界定？';
  const response=await page.request.post('/api/research-workbook',{data:{...scope,action:'prepare',focusQuestion:newer,paperIds:workbook.workbook.sources.map(source=>source.id)}});
  expect(response.ok()).toBe(true);
  expect((await response.json()).workbook.id).not.toBe(workbookId);
  await page.goto('/#thread/acceptance-quantum/problem?space=acceptance-library');
  const assessment=page.locator('#route-synthesis-details');
  await page.getByRole('button',{name:'跳到下一步核查',exact:true}).click();
  await expect(page.locator('#route-assessment-check')).toBeFocused();
  await page.getByRole('navigation',{name:'路线工作台',exact:true}).getByRole('button',{name:'研究进展',exact:true}).click();
  await expect(assessment).toContainText(decision);
  await assessment.getByRole('button',{name:'查看比较与依据',exact:true}).click();
  await expect.poll(()=>new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('workbookId')).toBe(workbookId);
  await primaryNavigation(page,/^研究记忆$/);
  const memory=page.getByRole('region',{name:'已保存比较',exact:true}),search=memory.getByRole('textbox',{name:'搜索比较记录',exact:true}),filter=memory.getByRole('combobox',{name:'研究路线',exact:true});
  await filter.selectOption('acceptance-quantum');
  await search.fill('可核对判断');await memory.getByRole('button',{name:'搜索',exact:true}).click();
  const record=memory.getByRole('link',{name:question,exact:true});
  await expect(record).toBeVisible();
  await expect(memory.getByRole('link',{name:newer,exact:true})).toHaveCount(0);
  const sections=page.getByRole('navigation',{name:'研究记忆分类',exact:true});
  await expect(sections.getByRole('button')).toHaveCount(3);
  await expect(page.getByRole('navigation',{name:'研究记录分类',exact:true})).toHaveCount(0);
  await sections.getByRole('button',{name:'阅读笔记',exact:true}).click();
  await expect(page).toHaveURL(/section=reading/);
  await sections.getByRole('button',{name:'比较记录',exact:true}).click();
  await expect(search).toHaveValue('可核对判断');await expect(filter).toHaveValue('acceptance-quantum');
  await page.reload();await expect(search).toHaveValue('可核对判断');await expect(filter).toHaveValue('acceptance-quantum');
  await record.click();await expect(page).toHaveURL(new RegExp('workbookId='+encodeURIComponent(workbookId)));
  await expect(overview).toContainText(decision);
  const trigger=page.getByRole('region',{name:'条件比较',exact:true}).locator('button[data-evidence-id]').first();
  await trigger.click();
  const evidence=page.getByRole('dialog',{name:'证据与核查笔记',exact:true});
  await evidence.getByRole('button',{name:'带着这项核查打开论文 →',exact:true}).click();
  await page.reload();await page.getByRole('button',{name:'← 返回原比较项与学习任务',exact:true}).click();
  await evidence.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(trigger).toBeFocused();
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await expect(record).toBeFocused();await expect(record).toBeInViewport();
  await expect(search).toHaveValue('可核对判断');
  await filter.selectOption('acceptance-other');
  await expect(memory).toContainText('当前筛选没有匹配的比较记录');
  await expect(record).toHaveCount(0);
  await filter.selectOption('acceptance-quantum');await expect(record).toBeVisible();
});
for(const outcome of ['resolved','stalled','denied'])test('opening the same paper while its cover is pending keeps a separate gallery check '+outcome,async({page})=>{
 const hold=Promise.withResolvers(),seen=Promise.withResolvers(),requests=[];
 const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
 expect(session.status()).toBe(302);
 const url='/api/library/search?spaceId=acceptance-library&q=&filter=all&stage=all&inbox=all&sort=priority&tag=all&offset=0';
 const data=await (await page.request.get(url)).json();
 const first=data.papers[0];delete first.thumbnail;
 const photo={url:'/brief-demo/fitzke-star-qkd-figure-1.png',label:'1',caption:'Current gallery figure.',
   sourceUrl:'https://doi.org/10.1103/PRXQuantum.3.020341',version:'published'};
 await page.route(u=>u.pathname+u.search===url,route=>route.fulfill({json:data}));
 let released=false;
 await page.route(u=>u.pathname==='/api/paper-figure',async route=>{
  const q=new URL(route.request().url()).searchParams;
  if(q.get('paperId')!==first.id)return route.fulfill({json:{status:'no_figure',figure:null}});
  if(q.has('thumbnail')){
    requests.push('cover');seen.resolve();await hold.promise;
    await route.fulfill({json:{status:'available',figure:{...photo,caption:'Cover only.'}}}).catch(()=>{});
    return;
  }
  if(q.has('gallery'))requests.push(released?'gallery':'concurrent');
  if(outcome==='denied')return route.fulfill({status:403,json:{}});
  await route.fulfill({json:{status:'available',figure:photo}});
 });
 try{
  await page.goto('/#library?space=acceptance-library');
  const row=page.locator('[data-library-paper="'+first.id+'"]');
  await expect(row).toBeVisible();
  await seen.promise;
  await row.locator('.v2-library-paper-main').click();
  await expect(page.locator('nav.pi-paper-panel-navigation')).toBeVisible();
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  expect(requests).toEqual(['cover']);
  if(outcome==='stalled'){
    await expect(page.getByRole('img',{name:'Current gallery figure.'})).toBeVisible({timeout:4500});
    expect(requests).toEqual(['cover','concurrent']);
  }
  released=true;
  hold.resolve();
  if(outcome==='denied'){
    await expect(page.locator('.pi-paper-figure-state[data-status="unavailable"]')).toBeVisible();
    await expect(page.getByRole('img',{name:'Current gallery figure.'})).toHaveCount(0);
  }else await expect(page.getByRole('img',{name:'Current gallery figure.'})).toBeVisible();
  expect(requests).toEqual(['cover',outcome==='stalled'?'concurrent':'gallery']);
  await expect(page.getByRole('img',{name:'Cover only.'})).toHaveCount(0);
 }finally{hold.resolve()}
});

test('library reuses saved thumbnails and automatically finds covers near the viewport',async({page})=>{
 // Prepare a real unfiltered result once. Opening a paper cancels the library's
 // background refresh. A second, uncancellable route.fetch() could otherwise
 // try to fulfill the cancelled request after the user has gone back.
 const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
 expect(session.status()).toBe(302);
 const url='/api/library/search?spaceId=acceptance-library&q=&filter=all&stage=all&inbox=all&sort=priority&tag=all&offset=0';
 const response=await page.request.get(url);
 expect(response.ok()).toBe(true);
 const data=await response.json();
 const [saved,missing]=data.papers;
 const savedId=saved.id,missingId=missing.id;
 saved.thumbnail={url:'/brief-demo/thumbs/fitzke-star-qkd-figure-1.webp',label:'1',
  sourceUrl:'https://doi.org/10.1103/PRXQuantum.3.020341',version:'published'};
 await page.route(u=>u.pathname+u.search===url,route=>route.fulfill({json:data}));
 const requests=[];
 let active=0,maxActive=0,simulateLatency=true;
 await page.route(url=>url.pathname==='/api/paper-figure',async route=>{
  const query=new URL(route.request().url()).searchParams;
  if(!query.has('thumbnail'))return route.fulfill({json:{status:'unavailable',figure:null}});
  const paperId=query.get('paperId');
  requests.push(paperId);
  maxActive=Math.max(maxActive,++active);
  try{
   if(simulateLatency)await new Promise(resolve=>setTimeout(resolve,100));
   const figure=paperId===missingId?{url:'/brief-demo/fitzke-star-qkd-figure-1.png',
    label:'1',sourceUrl:'https://doi.org/10.1103/PRXQuantum.3.020341',version:'published'}:null;
   await route.fulfill({json:{status:figure?'available':'no_figure',figure}}).catch(error=>{if(!(error instanceof Error)||!/already handled|has been closed/i.test(error.message))throw error;});
  }finally{active--}
 });
 await page.goto('/#library?space=acceptance-library');
 const rows=page.locator('[data-library-paper]');
 const first=rows.first(),second=rows.nth(1),third=rows.nth(2);
 const thumbnail=first.getByRole('button',{name:'查看原文图 1',exact:true});
 await expect(thumbnail).toBeVisible();
 await expect.poll(()=>thumbnail.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 const recovered=second.getByRole('button',{name:'查看原文图 1',exact:true});
 await second.scrollIntoViewIfNeeded();
 await expect.poll(()=>recovered.locator('img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
 await expect(third.locator('.pi-library-thumbnail')).toHaveCount(0);
 const title=row=>row.getByRole('heading',{level:2}).boundingBox();
 expect((await title(first)).x).toBeCloseTo((await title(third)).x);
 expect(requests).toContain(missingId);
 expect(requests).not.toContain(savedId);
 expect(requests).not.toContain(await rows.last().getAttribute('data-library-paper'));
 expect(maxActive).toBeLessThanOrEqual(2);
 // Firefox cancels delayed route handlers during reload. Drain the
 // concurrent thumbnail fixture after checking it and before navigating.
 simulateLatency=false;
 await expect.poll(()=>active).toBe(0);
 await page.reload();
 await expect(thumbnail).toBeVisible();
 await thumbnail.click();
 await expect(page).toHaveURL(/#paper\//);
 await page.goBack();
 await expect(thumbnail).toBeVisible();
 await page.unrouteAll({behavior:'wait'});
});

test('one More button reveals paper actions, rationale and sources inside the library card',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:780});
  await page.route(url=>url.pathname==='/api/library/search',async route=>{
    const response=await route.fetch();
    const data=await response.json();
    if(data.papers?.length)data.papers[0].discoverySources=[
      {key:'journal',labelZh:'跟踪期刊',labelEn:'Followed journal'},
      {key:'citation',labelZh:'被跟踪论文引用',labelEn:'Citation'},
    ];
    await route.fulfill({response,json:data});
  });
  await page.goto('/__acceptance/start');
  const cards=page.locator('[data-library-paper]');
  const first=cards.first(),next=cards.nth(1);
  const manage=card=>card.getByRole('button',{name:'更多',exact:true});
  const actions=card=>card.getByRole('group',{name:'论文管理操作',exact:true});
  const rationale=first.locator('.pi-library-context');
  await expect(rationale).toBeHidden();
  await expect(manage(first)).toHaveAttribute('title','更多操作、说明与来源');
  await manage(first).press('Enter');
  await expect(rationale.locator('.v2-library-paper-why')).toBeVisible();
  await expect(rationale.getByText(/跟踪期刊 · 被跟踪论文引用/)).toBeVisible();
  await expect(manage(first)).toHaveAttribute('aria-expanded','true');
  await expect(actions(first).getByRole('combobox',{name:'阅读状态',exact:true})).toBeVisible();
  const layout=await actions(first).evaluate(panel=>{
    const rect=panel.getBoundingClientRect();
    const card=panel.closest('[data-library-paper]').getBoundingClientRect();
    const rationale=panel.querySelector('.pi-library-context').getBoundingClientRect();
    return rect.left>=card.left&&rect.right<=card.right&&rect.bottom<=card.bottom&&
      rationale.left>=rect.left&&rationale.right<=rect.right&&rationale.bottom<=rect.bottom;
  });
  expect(layout).toBe(true);
  const buttons=await actions(first).getByRole('button').all();
  expect(buttons.length).toBeGreaterThan(1);
  for(const button of buttons)await button.click({trial:true});
  await manage(next).click();
  await expect(manage(first)).toHaveAttribute('aria-expanded','false');
  await expect(actions(first)).toBeHidden();
  await expect(actions(next)).toBeVisible();
  await manage(next).press('Space');
  await expect(actions(next)).toBeHidden();
});
test('library previews pause in a hidden tab and resume only for rows still near the reader',async({page})=>{
 const calls=[];
 await page.addInitScript(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('thumbnail')==='1',async route=>{
   const id=new URL(route.request().url()).searchParams.get('paperId');
   calls.push(id);
   await route.fulfill({json:{status:'unavailable'}});
 });
 await page.goto('/__acceptance/start');
 const rows=page.locator('[data-library-paper][data-find-thumbnail]');
 await expect(rows.first()).toBeVisible();
 await rows.first().scrollIntoViewIfNeeded();
 const hiddenId=await rows.first().getAttribute('data-library-paper');
 const painted=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))));
 await painted();
 expect(calls).toEqual([]);
 await page.getByRole('button',{name:'下一页',exact:true}).click();
 await expect(page).toHaveURL(/page=2/);
 await expect(page.locator('[data-library-paper="'+hiddenId+'"]')).toHaveCount(0);
 await expect(rows.first()).toBeVisible();
 await rows.first().scrollIntoViewIfNeeded();
 const shownId=await rows.first().getAttribute('data-library-paper');
 await painted();
 expect(calls).toEqual([]);
 await page.evaluate(()=>{
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
 });
 await expect.poll(()=>calls.includes(shownId)).toBe(true);
 expect(calls).not.toContain(hiddenId);
});

test('search, filters, pagination, exact selections and drafts survive reading, refresh, save and route switches',async({page},info)=>{
  const draftNote = '核对反馈与初始纠缠条件；全文中继续确认适用范围。' + info.project.name;
  const decision = '不同信道和编码限制下的性能量不作直接排序。' + info.project.name;
  const unresolved = '下一步核对全文中的编码器限制及定理编号。' + info.project.name;
  await selectFromSearch(page);
  const card=await page.locator('.v2-library-paper').first().evaluate(node=>({width:node.getBoundingClientRect().width,titleWidth:node.querySelector('.v2-library-paper-main').getBoundingClientRect().width}));
  expect(card.titleWidth).toBeGreaterThan(card.width*.55);
  await page.locator('body').press('Control+Home');
  await page.screenshot({path:info.outputPath('library-selection.png'),fullPage:false});
  const origin=page.url();
  await page.getByRole('button').filter({has:page.getByRole('heading',{name:sample.sources[1].title,exact:true})}).click();
  await expect(page.getByRole('heading',{name:sample.sources[1].title,exact:true})).toBeVisible();
  await page.reload();
  await expect(tray(page)).toContainText('2/3');
  await page.getByRole('button',{name:'← 论文库',exact:true}).click();
  await assertSearchRestored(page);await expect(page).toHaveURL(origin);
  await page.reload();await assertSearchRestored(page);
  await taskClick(page,{name:/^(开始新比较|继续这次比较) →$/});
  await page.reload();
  await checkQuestion(page,question);
  await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();await ready(page);
  await page.locator('.pi-workbook-comparison button[data-evidence-id]').first().click();
  const note=page.getByRole('textbox',{name:'这一项的核查笔记',exact:true});
  await note.fill(draftNote);
  await page.reload();
  await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
  await expect(note).toHaveValue(draftNote);
  await page.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
  await expect(page.locator('.pi-workbook-comparison button[data-evidence-id]').first()).toBeFocused();
  await page.getByRole('textbox',{name:'目前的判断及依据',exact:true}).fill(decision);
  await page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true}).fill(unresolved);
  await page.getByRole('button',{name:'保存并返回原任务',exact:true}).click();await assertSearchRestored(page);
  await expect(tray(page).getByRole('button',{name:'查看已保存判断 →',exact:true})).toBeVisible();
  await expect(tray(page).locator('.pi-selection-compare:visible')).toHaveCount(0);
  await selectLibraryRoute(page,'acceptance-other');
  await expect(tray(page)).toHaveCount(0);
  await checkQuestion(page,'通用编码需要哪些信道未知条件？');
  await expect(choose(page,1)).not.toBeChecked();
  await setQuestion(page,'');
  await page.reload();
  await checkQuestion(page,'');
  await setQuestion(page,'另一条路线的独立问题');
  await selectLibraryRoute(page,'acceptance-quantum');await checkQuestion(page,question);
  await selectLibraryRoute(page,'acceptance-other');await checkQuestion(page,'另一条路线的独立问题');
  await selectLibraryRoute(page,'acceptance-quantum');
  await assertSearchRestored(page);await page.reload();await assertSearchRestored(page);
  // A saved judgment is the primary action after the route and selection
  // finish loading. The pre-lookup action is disabled and can disappear.
  const saved=tray(page).getByRole('button',{name:'查看已保存判断 →',exact:true});
  await expect(saved).toBeVisible();
  await expect(tray(page).locator('.pi-selection-compare:visible')).toHaveCount(0);
  await saved.click();await ready(page);
  await expect(page.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toHaveValue(decision);
  await expect(page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true})).toHaveValue(unresolved);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('saved-comparison.png'),fullPage:true});
});
test('an initial comparison read failure can refresh without losing the chosen papers and question',async({page})=>{
  const addressLeaks=[],lookups=[],searches=[];
  page.on('request',request=>{
    const url=new URL(request.url());
    if(['/api/research-memory','/api/library/search','/api/library-catalog','/api/workspace-continuation'].includes(url.pathname)){
      if(url.searchParams.get('q')||url.searchParams.get('location'))addressLeaks.push(url.pathname);
      if(url.pathname==='/api/library/search'&&request.method()==='POST')searches.push(request.postDataJSON());
    }
    if(url.pathname!=='/api/research-workbook')return;
    if(url.searchParams.has('focus')||url.searchParams.has('canonicalIds'))addressLeaks.push(url.pathname);
    if(url.searchParams.get('lookup')==='1')lookups.push({method:request.method(),...request.postDataJSON()});
  });
  await selectFromSearch(page);
  await expect.poll(()=>lookups.some(l=>l.mode==='intent'&&l.focus===question&&l.canonicalIds.length===2)).toBeTruthy();
  let dropped=false;
  await page.route('**/api/research-workbook?lookup=1',async routed=>{
    if(routed.request().postDataJSON().mode==='selection'&&!dropped){dropped=true;await routed.abort()}
    else await routed.continue();
  });
  await taskClick(page,{name:/^(开始新比较|继续这次比较) →$/});
  await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('本次操作未完成');
  await page.getByRole('button',{name:'刷新进度',exact:true}).click();
  await checkQuestion(page,question);
  await expect(page.locator('.pi-workbook-picker input[type="checkbox"]:checked')).toHaveCount(2);
  expect(searches.some(body=>body.action==='lookup'&&body.fields.q==='erasure')).toBe(true);
  expect(addressLeaks).toEqual([]);
  expect(lookups.filter(l=>l.mode==='selection'&&l.focus===question)).toHaveLength(2);
  expect(lookups.every(l=>l.method==='POST'&&l.action==='lookup')).toBe(true);
  await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();await ready(page);
});

test('task entries preserve local comparison drafts, distinguish saved records and isolate routes',async({page,request})=>{
  await selectFromSearch(page);
  await expect(tray(page)).toContainText('量子编码条件比较');
  await expect(tray(page)).toContainText('选材草稿');
  await taskClick(page,{name:'开始新比较 →',exact:true});
  const refined='仅依据摘要，核对反馈擦除信道与通用编码各自的编码器条件和性能指标。';
  await setQuestion(page,refined);
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await expect(tray(page)).toContainText(refined);
  await assertSearchRestored(page);
  await page.reload();
  await expect(tray(page).getByRole('button',{name:'继续本地比较草稿 →',exact:true})).toBeVisible();
  await primaryNavigation(page,/^研究$/);
  const openRoute=name=>page.getByRole('button',{name:'进入研究：'+name,exact:true}).click();
  await openRoute('另一条研究路线');
  const current=page.getByRole('region',{name:'当前任务',exact:true});
  await expect(current).not.toContainText(refined);
  await expect(current.getByRole('button',{name:'继续本地比较草稿',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'← 返回路线列表',exact:true}).click();
  await openRoute('量子编码条件比较');
  await expect(current).toContainText(refined);
  await page.reload();
  await expect(current).toContainText(refined);
  await current.getByRole('button',{name:'继续本地比较草稿',exact:true}).click();
  await checkQuestion(page,refined);
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await expect(current).toContainText(refined);
  await primaryNavigation(page,/^论文库/);
  await selectLibraryRoute(page,'acceptance-other');
  await expect(page.getByRole('button',{name:'继续本地比较草稿 →',exact:true})).toHaveCount(0);
  await selectLibraryRoute(page,'acceptance-quantum');
  await taskClick(page,{name:'继续本地比较草稿 →',exact:true});
  await checkQuestion(page,refined);
  await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();await ready(page);
  const id=new URLSearchParams(page.url().split('?')[1]).get('workbookId');
  await page.getByRole('textbox',{name:'目前的判断及依据',exact:true}).fill('分开核对编码设定，暂不比较不同任务的界。');
  await page.getByRole('button',{name:'保存并返回原任务',exact:true}).click();
  await expect(tray(page)).toContainText('已保存判断');
  await expect(page.getByRole('button',{name:'继续本地比较草稿 →',exact:true})).toHaveCount(0);
  await taskClick(page,{name:'继续已有比较 →',exact:true});await ready(page);
  await expect(page).toHaveURL(new RegExp(encodeURIComponent(id)));
  await expect(page.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toHaveValue('分开核对编码设定，暂不比较不同任务的界。');
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await setQuestion(page,'新的未生成比较问题');
  await taskClick(page,{name:'开始新比较 →',exact:true});
  await setQuestion(page,'另一份比较草稿的问题改写');
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await taskClick(page,{name:'继续已有比较 →',exact:true});await ready(page);
  await checkQuestion(page,refined);
  await expect(page.getByRole('button',{name:'恢复到编辑区',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'← 返回原任务',exact:true}).click();
  await taskClick(page,{name:'继续本地比较草稿 →',exact:true});
  await checkQuestion(page,'另一份比较草稿的问题改写');
  expect((await (await request.get(controls+'/counts')).json()).draft).toBe(1);
});

test('a delayed comparison bar keeps the same paper under the pointer',async({page,hasTouch,browserName})=>{
  const arrived=Promise.withResolvers(),ready=Promise.withResolvers();
  await page.route(/\/route-selection-bar-[\w-]+\.js(?:\?.*)?$/,async route=>{
    arrived.resolve();
    await ready.promise;
    await route.continue().catch(()=>{});
  });
  try{
    await page.goto('/__acceptance/start');
    await selectLibraryRoute(page,'acceptance-quantum');
    await arrived.promise;
    await expect(page.locator('.pi-library-result-count')).toContainText('共 63 篇');
    const paper=page.getByRole('button').filter({has:page.getByRole('heading',{name:sample.sources[0].title,exact:true})});
    await expect(paper).toBeVisible();
    const row=paper.locator('xpath=ancestor::article[1]');
    // Wait for the preview and any pending tool indicator to be painted.
    await page.waitForTimeout(650);
    await paper.scrollIntoViewIfNeeded();
    const point=await paper.evaluate(button=>{
      const box=button.getBoundingClientRect();
      const x=box.x+box.width/2, y=Math.min(box.bottom-14,innerHeight-18);
      return {x,y,top:box.top,hit:button.contains(document.elementFromPoint(x,y))};
    });
    expect(point.hit).toBe(true);
    const before=await row.evaluate(e=>e.getBoundingClientRect().top);
    const {x,y}=point;
    const mobile=hasTouch&&browserName==='chromium'?await page.context().newCDPSession(page):null;
    if(mobile)await mobile.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    else if(!hasTouch){await page.mouse.move(x,y);await page.mouse.down()}
    const response=page.waitForResponse(r=>r.url().includes('/route-selection-bar-'));
    ready.resolve();
    expect((await response).ok()).toBe(true);
    await expect(page.locator('#workspace-content > .pi-deferred-surface, .pi-selection-wait')).toHaveCount(0);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const after=await row.evaluate(e=>e.getBoundingClientRect().top);
    const same=await paper.evaluate((button,{x,y})=>button.contains(document.elementFromPoint(x,y)),point);
    if(mobile){await mobile.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await mobile.detach()}
    else if(hasTouch)await page.touchscreen.tap(x,y);
    else await page.mouse.up();
    expect(Math.abs(after-before),'article top before/after '+before+' / '+after).toBeLessThan(2);
    expect(same).toBe(true);
    await expect(page.locator('.pi-paper-reading-guide blockquote').first()).toContainText('optimal success probability is equal to');
    await page.getByRole('button',{name:'← 论文库',exact:true}).click();
    await expect(paper).toBeFocused();
    await expect.poll(async()=>Math.abs(await row.evaluate(e=>e.getBoundingClientRect().top)-before)).toBeLessThan(8);
  }finally{ready.resolve()}
});

for (const broken of [false,true]) test('paper selection remains accessible while the comparison bar '+(broken?'fails':'loads'),async({page})=>{
  const release=Promise.withResolvers();
  let calls=0;
  await page.route(/\/route-selection-bar-[\w-]+\.js(?:\?.*)?$/,async request=>{
    calls++;
    await release.promise;
    if(broken)return request.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
    await request.continue();
  });
  const waiting=page.locator('.pi-selection-wait');
  let before;
  try {
    await page.goto('/__acceptance/start');
    await selectLibraryRoute(page,'acceptance-quantum');
    await expect(waiting).toHaveText('正在载入比较选材栏…');
    const item=choose(page,0);
    await item.check();
    await expect(item).toBeChecked();
    await expect(waiting).toHaveCSS('position','fixed');
    await expect(waiting).toHaveCSS('pointer-events','none');
    before=await item.evaluate(e=>e.getBoundingClientRect().top);
    expect(calls).toBe(1);
  } finally { release.resolve() }
  const bar=broken?page.getByRole('alert').filter({hasText:'比较选材栏暂未载入'}):tray(page);
  await expect(bar).toBeVisible();
  await expect(bar).toHaveCSS('position','fixed');
  await expect(waiting).toHaveCount(0);
  await expect(choose(page,0)).toBeChecked();
  const after=await choose(page,0).evaluate(e=>e.getBoundingClientRect().top);
  expect(Math.abs(after-before)).toBeLessThan(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBe(0);
  if(broken){
    await expect(bar).toContainText('未保存的内容');
    await expect(bar.getByRole('button',{name:'重新加载页面'})).toBeEnabled();
    await expect(query(page)).toHaveValue('erasure');
  } else {
    await expect(bar).toContainText('1/3');
    await expandTask(page);
    await expect(bar).toContainText(sample.sources[0].title);
  }
});

test('compact library and paper position survive reading refresh, draft recovery and return',async({page},info)=>{
  await page.goto('/__acceptance/start');
  await selectLibraryRoute(page,'acceptance-quantum');
  await expect(page.locator('.pi-library-comparison details')).not.toHaveAttribute('open','');
  await expect(page.locator('.pi-library-result-count')).toContainText('第 1–60 篇 / 共 63 篇');
  const paper=page.getByRole('button').filter({has:page.getByRole('heading',{name:sample.sources[0].title,exact:true})});
  await paper.scrollIntoViewIfNeeded();
  const row=paper.locator('xpath=ancestor::article[1]');
  const paperId=await row.getAttribute('data-library-paper');
  const position=await row.evaluate(e=>e.getBoundingClientRect().top);
  await paper.click();
  const guide=page.locator('.pi-paper-reading-guide');
  await expect(guide.getByRole('heading',{name:'阅读要点'})).toBeVisible();
  await expect(guide.locator('.pi-paper-abstract')).toHaveCSS('padding-top','12px');
  const excerpt=guide.locator('.pi-source-excerpt');
  await expect(excerpt.locator('blockquote')).toContainText('optimal success probability is equal to');
  await expect(excerpt.getByRole('link',{name:/摘要 · 结果/})).toHaveAttribute('href',sample.sources[0].url);
  await expect(excerpt).toContainText('结果的等式');
  const savedAbstract=guide.locator('.pi-paper-saved-description').filter({hasText:'展开已保存的摘要'});
  await savedAbstract.locator('summary').click();
  await expect(savedAbstract).toContainText('erasure channel');
  await page.getByRole('button',{name:'笔记',exact:true}).click();
  await page.getByRole('textbox',{name:'我的阅读笔记',exact:true}).fill('等待核对全文中的反馈与编码器限制。');
  await page.reload();
  await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'我的阅读笔记',exact:true})).toHaveValue('等待核对全文中的反馈与编码器限制。');
  await page.getByRole('button',{name:'← 论文库',exact:true}).click();
  const returned=page.locator('[data-library-paper="'+paperId+'"] .v2-library-paper-main');
  await expect(returned).toBeFocused();
  await expect.poll(async()=>Math.abs(await returned.locator('xpath=ancestor::article[1]').evaluate(e=>e.getBoundingClientRect().top)-position)).toBeLessThan(8);
  await page.reload();
  await expect(returned).toBeFocused();
  await expect.poll(async()=>Math.abs(await returned.locator('xpath=ancestor::article[1]').evaluate(e=>e.getBoundingClientRect().top)-position)).toBeLessThan(8);
  await page.screenshot({path:info.outputPath('restored-library-position.png'),fullPage:false});
});

test('a dropped route overview and eligibility check recover without changing selections or starting work',async({page})=>{
 await selectFromSearch(page);
 await primaryNavigation(page,/^研究$/);
 const attempts={overview:0,eligibility:0,intent:0};
 const writes=[];
 const bodies=[];
 await page.route(url=>url.pathname==='/api/research-workbook',async routed=>{
   const r=routed.request(),url=new URL(r.url());
   if(url.searchParams.get('overview')==='1'){
     if(++attempts.overview===1)return routed.abort('connectionreset');
   }else if(url.searchParams.get('lookup')==='1'){
     const data=r.postDataJSON();
     bodies.push({action:data.action,body:r.postData(),method:r.method(),url:url.search,mode:data.mode});
     if(data.mode==='eligibility'&&++attempts.eligibility===1)return routed.abort('connectionreset');
     if(data.mode==='intent'&&++attempts.intent===1)return routed.fulfill({status:503});
   }else if(r.method()!=='GET'){
     writes.push(r.method());return routed.abort();
   }
   return routed.continue();
 });
 await page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
 const current=page.getByRole('region',{name:'当前任务',exact:true});
 await expect(current.getByRole('button',{name:'开始新比较',exact:true})).toBeEnabled({timeout:6000});
 await expect(current).toContainText('已选 2/3 篇论文');
 await expect(current).not.toContainText('比较状态暂未载入');
 expect(attempts).toEqual({overview:2,eligibility:2,intent:2});
 expect(writes).toEqual([]);
 expect(bodies.every(r=>r.method==='POST'&&r.action==='lookup'&&r.url==='?lookup=1')).toBe(true);
 for(const kind of ['eligibility','intent'])expect(new Set(bodies.filter(r=>r.mode===kind).map(r=>r.body)).size).toBe(1);
});

test('an incomplete comparison response cannot be mistaken for permission to start over',async({page})=>{
 await selectFromSearch(page);
 await primaryNavigation(page,/^研究$/);
 let invalid=true,reads=0;
 const writes=[];
 await page.route(url=>url.pathname==='/api/research-workbook',async routed=>{
   const r=routed.request(),u=new URL(r.url());
   if(r.method()==='GET')return routed.continue();
   if(u.searchParams.get('lookup')!=='1'||r.postDataJSON().action!=='lookup'){
     writes.push(r.method());return routed.abort();
   }
   const {spaceId,trackId,mode}=r.postDataJSON();
   if(mode==='intent'){
     reads++;
     if(invalid)return routed.fulfill({json:{spaceId,trackId}});
   }
   return routed.continue();
 });
 await page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
 const current=page.getByRole('region',{name:'当前任务',exact:true});
 const retry=current.getByRole('button',{name:'重试核对选材',exact:true});
 await expect(retry).toBeVisible();
 await expect(current.getByRole('button',{name:'开始新比较',exact:true})).toHaveCount(0);
 expect(reads).toBe(1);
 invalid=false;
 await retry.click();
 await expect(current.getByRole('button',{name:'开始新比较',exact:true})).toBeEnabled();
 await expect(current).toContainText('已选 2/3 篇论文');
 expect(reads).toBe(2);
 expect(writes).toEqual([]);
});

test('library and route selection stay synchronized in both directions without mixing routes',async({page})=>{
  await selectFromSearch(page);
  await primaryNavigation(page,/^研究$/);
  await page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
  const current=page.getByRole('region',{name:'当前任务',exact:true});
  await expect(current.getByRole('button')).toHaveCount(1);
  await expect(current.getByRole('button',{name:'开始新比较',exact:true})).toBeEnabled();
  await expect(tray(page)).toHaveCount(0);
  const panels=page.getByRole('navigation',{name:'路线工作台'});
  await expect(panels.getByRole('button')).toHaveText(['材料','阅读指南','研究进展','下一步研究']);
  await expect(current).toContainText('已选 2/3 篇论文');
  const selection=page.locator('.pi-route-picked');
  await selection.locator('summary').click();
  await selection.getByRole('button',{name:'移除 '+sample.sources[0].title,exact:true}).click();
  await expect(current).toContainText('已选 1/3 篇论文');
  await panels.getByRole('button',{name:'阅读指南',exact:true}).click();
  await expect(current.getByRole('button',{name:'继续选材',exact:true})).toBeVisible();
  await current.getByRole('button',{name:'继续选材',exact:true}).click();
  await expect(panels.getByRole('button',{name:'材料',exact:true})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('searchbox',{name:'搜索路线材料'})).toBeFocused();
  await primaryNavigation(page,/^论文库/);
  await expect(tray(page)).toContainText('1/3');
  await expect(tray(page)).not.toContainText(sample.sources[0].title);
  await selectLibraryRoute(page,'acceptance-other');
  await expect(tray(page)).toHaveCount(0);
  await setQuestion(page,'另一条路线的独立草稿');
  await selectLibraryRoute(page,'acceptance-quantum');
  await expect(tray(page)).toContainText('1/3');
  await checkQuestion(page,question);
  await taskClick(page,{name:'移除 '+sample.sources[1].title,exact:true});
  await expect(tray(page)).toHaveCount(0);
  await primaryNavigation(page,/^研究$/);
  await page.getByRole('button',{name:'进入研究：量子编码条件比较',exact:true}).click();
  await expect(tray(page)).toHaveCount(0);
  await expect(panels.getByRole('button',{name:'材料',exact:true})).toHaveAttribute('aria-current','page');
  await page.reload();
  await expect(page.getByRole('button',{name:'加入比较 '+sample.sources[0].title,exact:true})).toBeEnabled();
  await expect(tray(page)).toHaveCount(0);
  await primaryNavigation(page,/^论文库/);
  await selectLibraryRoute(page,'acceptance-other');
  await checkQuestion(page,'另一条路线的独立草稿');
});
test('a dropped review request refreshes the same checkpoint without regenerating the draft',async({page,request})=>{
  let dropped=false;
  await page.route('**/api/research-workbook',async routed=>{const req=routed.request();if(req.method()==='POST'&&req.postDataJSON().action==='advance'&&!dropped){dropped=true;await routed.abort();}else await routed.continue();});
  await enterComparison(page);
  const progress=page.getByRole('region',{name:'比较进度与恢复',exact:true});
  await expect(progress).toContainText('核对暂时中断');await expect(progress).toContainText('比较草稿已保存');
  const id=new URLSearchParams(page.url().split('?')[1]).get('workbookId');
  await page.getByRole('button',{name:'刷新进度',exact:true}).click();
  await page.getByRole('button',{name:'继续核对',exact:true}).click();await ready(page);
  await expect(page).toHaveURL(new RegExp(encodeURIComponent(id)));
  expect((await (await request.get(controls+'/counts')).json()).draft).toBe(1);
});
test('a lost generation response discovers the saved checkpoint instead of generating again',async({page,request})=>{
  await selectFromSearch(page);let dropped=false;
  await page.route('**/api/research-workbook',async routed=>{const req=routed.request();if(req.method()==='POST'&&req.postDataJSON().action==='prepare'&&!dropped){dropped=true;await routed.fetch();await routed.abort();}else await routed.continue();});
  await taskClick(page,{name:/^(开始新比较|继续这次比较) →$/});
  await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();
  await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('本次操作未完成');
  await page.getByRole('button',{name:'刷新进度',exact:true}).click();
  await expect(page.getByRole('button',{name:'继续核对',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'继续核对',exact:true}).click();await ready(page);
  expect((await (await request.get(controls+'/counts')).json()).draft).toBe(1);
});
test('provider cooldown is explained and review resumes with its original sources',async({page,request})=>{
  await request.get(controls+'/scenario?mode=review-rate-limit');await enterComparison(page);
  await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('模型请求较多');
  await expect(page.getByRole('button',{name:'继续核对',exact:true})).toBeDisabled();
  await releaseComparisonLock(page);
  await page.getByRole('button',{name:'刷新进度',exact:true}).click();
  await page.getByRole('button',{name:'继续核对',exact:true}).click();await ready(page);
  expect((await (await request.get(controls+'/counts')).json()).draft).toBe(1);
});
test('a real saved-version conflict retains local input and allows explicit recovery after refresh',async({page})=>{
  await enterComparison(page);await ready(page);
  const params=new URLSearchParams(page.url().split('?')[1]),workbookId=params.get('workbookId');
  const workbook=(await (await page.request.get('/api/research-workbook?'+new URLSearchParams({spaceId:'acceptance-library',trackId:'acceptance-quantum',workbookId}))).json()).workbook;
  const concurrent=await page.request.post('/api/research-workbook',{data:{spaceId:'acceptance-library',trackId:'acceptance-quantum',action:'save-artifact',workbookId,sourceRevision:workbook.revision,baseRevision:0,value:{observations:{},decision:'另一个标签页已保存的判断',unresolved:''}}});
  expect(concurrent.ok()).toBe(true);
  const decision=page.getByRole('textbox',{name:'目前的判断及依据',exact:true});await decision.fill('这个标签页尚未提交的核查判断');
  await page.getByRole('button',{name:'保存记录',exact:true}).click();
  await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('保存版本有变化');
  await expect(decision).toHaveValue('这个标签页尚未提交的核查判断');
  await page.reload();await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
  await expect(decision).toHaveValue('这个标签页尚未提交的核查判断');
  await page.getByRole('button',{name:'保存记录',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'已保存到工作区 · 版本 2'})).toBeVisible();
});

test('compact task disclosure has one continuation and retains selections across refresh and routes',async({page},info)=>{
 await selectFromSearch(page,{expand:false});
 await expect(tray(page).getByRole('button')).toHaveCount(2);
 await expect(tray(page).getByRole('button',{name:'展开任务',exact:true})).toHaveAttribute('aria-expanded','false');
 expect(await tray(page).evaluate(e=>e.getBoundingClientRect().height)).toBeLessThan(165);
 await expandTask(page);await expect(tray(page).getByRole('button',{name:'移除 '+sample.sources[0].title,exact:true})).toBeVisible();
 await page.reload();await expect(tray(page).getByRole('button',{name:'展开任务',exact:true})).toBeVisible();
 await assertSearchRestored(page);
 await selectLibraryRoute(page,'acceptance-other');await expect(tray(page)).toHaveCount(0);
 await selectLibraryRoute(page,'acceptance-quantum');await expect(tray(page)).toContainText('2/3');
 await page.screenshot({path:info.outputPath('compact-task.png'),fullPage:false});
});

test('one malformed generation automatically recovers and still independently reviews every field',async({page,request})=>{
 await request.get(controls+'/scenario?mode=draft-json-once');await enterComparison(page);await ready(page);
 await page.locator('.pi-workbook-processing > summary').click();
 await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('已自动恢复 1 次格式或引用异常');
 const counts=await (await request.get(controls+'/counts')).json();expect(counts.draft).toBe(2);expect(counts.review).toBeGreaterThan(1);
 await page.reload();await ready(page);await expect(page.locator('.pi-workbook-round')).toContainText('第 1 轮核对');
});

test('persistent malformed output stops after one retry and restores the same comparison on manual continuation',async({page,request})=>{
 await request.get(controls+'/scenario?mode=draft-json-always');await enterComparison(page);
 await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('JSON 格式有误');
 expect((await (await request.get(controls+'/counts')).json()).draft).toBe(2);
 const origin=page.url();await checkQuestion(page,question);await page.reload();await checkQuestion(page,question);
 await request.get(controls+'/scenario');await releaseComparisonLock(page);
 await page.getByRole('button',{name:'刷新进度',exact:true}).click();await page.getByRole('button',{name:'继续生成',exact:true}).click();await ready(page);
 await expect(page).toHaveURL(origin);
});

test('repair and round two are explicit and only the failed field changes',async({page,request})=>{
 await request.get(controls+'/scenario?mode=repair');await selectFromSearch(page);
 await taskClick(page,{name:'开始新比较 →',exact:true});
 await page.getByRole('checkbox',{name:/允许根据评审反馈修订一次/}).check();
 const snapshots=[];
 page.on('response',async response=>{if(response.url().endsWith('/api/research-workbook')&&response.request().method()==='POST'){try{snapshots.push((await response.json()).workbook);}catch{/* A navigation can discard its response body; final state is asserted below. */}}});
 await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();await ready(page);
 await expect(page.locator('.pi-workbook-round')).toContainText('第 2 轮核对');
 await expect(page.locator('.pi-workbook-preservation')).toContainText('保留');
 expect(snapshots.some(s=>s?.revisionFlow?.next==='repair')).toBe(true);
 const final=snapshots.findLast(s=>s?.status==='ready');expect(final.revisionFlow.revisedFields).toBe(1);
 const {comparison,...unchanged}=final.content;const {comparison:original,...expected}=sample.content;
 expect(unchanged).toEqual(expected);expect(comparison.textEn).not.toBe(original.textEn);
 expect((await (await request.get(controls+'/counts')).json()).repair).toBe(1);
});

test('invalid task references explain the cause and resume the same comparison without relaxing evidence validation',async({page,request})=>{
 await request.get(controls+'/scenario?mode=draft-invalid-reference-always');await enterComparison(page);
 const progress=page.getByRole('region',{name:'比较进度与恢复',exact:true});
 await expect(progress).toContainText('引用了不存在或缺少出处的比较项');
 await progress.locator('summary').filter({hasText:'查看具体原因'}).click();
 await expect(progress).toContainText('继续时将重新生成并核对引用');
 const origin=page.url();await page.reload();await checkQuestion(page,question);
 expect((await (await request.get(controls+'/counts')).json()).draft).toBe(2);
 await request.get(controls+'/scenario');await releaseComparisonLock(page);await page.getByRole('button',{name:'刷新进度',exact:true}).click();
 await page.getByRole('button',{name:'继续生成',exact:true}).click();await ready(page);await expect(page).toHaveURL(origin);
 expect((await (await request.get(controls+'/counts')).json()).draft).toBe(1);
});

test('a single invalid task reference recovers automatically before independent review',async({page,request})=>{
 await request.get(controls+'/scenario?mode=draft-invalid-reference-once');await selectFromSearch(page);
 await taskClick(page,{name:'开始新比较 →',exact:true});await page.getByRole('checkbox',{name:/允许根据评审反馈修订一次/}).check();
 await page.getByRole('button',{name:'准备有据的比较与任务',exact:true}).click();await ready(page);
 await page.locator('.pi-workbook-processing > summary').click();
 await expect(page.getByRole('region',{name:'比较进度与恢复',exact:true})).toContainText('已自动恢复 1 次格式或引用异常');
 const counts=await (await request.get(controls+'/counts')).json();expect(counts.draft).toBe(2);expect(counts.review).toBeGreaterThan(1);
});

test('resuming a failed generation announces active work while the request is pending',async({page,request})=>{
 await request.get(controls+'/scenario?mode=draft-invalid-reference-always');await enterComparison(page);
 const progress=page.getByRole('region',{name:'比较进度与恢复',exact:true});await expect(progress).toContainText('引用了不存在');
 await request.get(controls+'/scenario');await releaseComparisonLock(page);await page.getByRole('button',{name:'刷新进度',exact:true}).click();
 let release;const held=new Promise(resolve=>{release=resolve;});let waiting=false;
 await page.route('**/api/research-workbook',async routed=>{if(routed.request().method()==='POST'&&routed.request().postDataJSON().action==='advance'&&!waiting){waiting=true;await held;}await routed.continue();});
 try {await page.getByRole('button',{name:'继续生成',exact:true}).click();await expect(progress.getByRole('status').first()).toHaveText('正在重新生成有据的比较');}
 finally {release();}
 await ready(page);
});

test('evidence switches papers and dimensions in place, restores drafts and returns to the original trigger after refresh',async({page},info)=>{
 await enterComparison(page);await ready(page);await page.getByRole('button',{name:'核查与保存',exact:true}).click();
 const card=page.locator('.pi-workbook-task-card').first(),origin=card.locator('button[data-evidence-id]').first();
 const originId=await origin.getAttribute('data-evidence-id'),originAnchor=await origin.getAttribute('data-evidence-origin');
 const firstSource=sample.sources.find(s=>originId.endsWith(':'+s.id)),other=sample.sources.find(s=>s.id!==firstSource.id);
 const dimension=sample.content.dimensions.find(d=>originId===`${d.id}:${firstSource.id}`),index=sample.content.dimensions.indexOf(dimension);
 await origin.click();const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true}),note=inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true});
 const paperButton=source=>inspector.getByRole('group',{name:'依据论文',exact:true}).getByRole('button',{name:new RegExp(source.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))});
 await note.fill('A：原维度第一篇的草稿。');await paperButton(other).click();await expect(note).toHaveValue('');await note.fill('B：原维度第二篇的草稿。');
 await inspector.getByRole('button',{name:'下一个比较维度',exact:true}).click();
 await expect(inspector.getByRole('combobox',{name:'比较维度',exact:true})).toHaveValue(sample.content.dimensions[index+1].id);await expect(note).toHaveValue('');await note.fill('C：下一维度第二篇的草稿。');
 await paperButton(firstSource).click();await expect(note).toHaveValue('');await note.fill('D：下一维度第一篇的草稿。');
 await inspector.getByRole('button',{name:'上一个比较维度',exact:true}).click();await expect(note).toHaveValue('A：原维度第一篇的草稿。');
 await paperButton(other).click();await expect(note).toHaveValue('B：原维度第二篇的草稿。');
 await inspector.getByRole('button',{name:'下一个比较维度',exact:true}).click();await expect(note).toHaveValue('C：下一维度第二篇的草稿。');
 await inspector.getByRole('button',{name:'带着这项核查打开论文 →',exact:true}).click();await expect(page).toHaveURL(/#paper\//);
 await page.reload();await page.getByRole('button',{name:'← 返回原比较项与学习任务',exact:true}).click();
 await inspector.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(note).toHaveValue('C：下一维度第二篇的草稿。');
 await inspector.getByRole('button',{name:'保存笔记与判断',exact:true}).click();await expect(inspector.locator('.pi-inspector-save')).toContainText('已保存到工作区');
 await expect(inspector.getByRole('combobox',{name:'比较维度',exact:true})).toBeInViewport();
 await expect(paperButton(other)).toBeInViewport();
 await inspector.screenshot({path:info.outputPath('inspector-navigation.png')});
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
 await expect(origin).toBeFocused();expect(await origin.getAttribute('data-evidence-origin')).toBe(originAnchor);await expect(origin).toBeInViewport();
 await expect.poll(()=>origin.evaluate(node=>node.getBoundingClientRect().bottom-document.querySelector('.pi-workbook-savebar').getBoundingClientRect().top)).toBeLessThanOrEqual(0);
 const bar=page.locator('.pi-workbook-savebar');
 await expect(bar).toHaveAttribute('data-mode','saved');await expect(bar.getByRole('button',{name:'保存记录',exact:true})).toHaveCount(0);
 await origin.click();await expect(note).toHaveValue('A：原维度第一篇的草稿。');await paperButton(other).click();await expect(note).toHaveValue('B：原维度第二篇的草稿。');
 await inspector.getByRole('combobox',{name:'比较维度',exact:true}).selectOption(sample.content.dimensions[index+1].id);await expect(note).toHaveValue('C：下一维度第二篇的草稿。');
 await paperButton(firstSource).click();await expect(note).toHaveValue('D：下一维度第一篇的草稿。');
 if(info.project.name==='desktop'){
  await page.setViewportSize({width:1440,height:1000});await expect(inspector).not.toHaveAttribute('aria-modal','true');await expect(note).toHaveValue('D：下一维度第一篇的草稿。');
  expect(await page.evaluate(()=>document.body.style.overflow)).not.toBe('hidden');
  await paperButton(other).click();await expect(note).toHaveValue('C：下一维度第二篇的草稿。');
  await inspector.evaluate(node=>node.scrollIntoView({block:'start',behavior:'instant'}));
  await expect.poll(()=>inspector.evaluate(node=>node.getBoundingClientRect().bottom-document.querySelector('.pi-workbook-savebar').getBoundingClientRect().top)).toBeLessThanOrEqual(0);
  await inspector.screenshot({path:info.outputPath('inspector-wide.png')});
 }
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
});

test('task cards and saved results share confirmed progress while the clean save bar exposes no disabled save actions',async({page})=>{
 await enterComparison(page);await ready(page);await page.getByRole('button',{name:'核查与保存',exact:true}).click();
 const panel=page.getByRole('region',{name:'研究核查任务',exact:true}),first=panel.locator('.pi-workbook-task-card').first(),bar=page.locator('.pi-workbook-savebar');
 await expect(first).toContainText('未开始');await expect(panel.locator('.pi-workbook-task-progress')).toContainText('0/2');await expect(bar.getByRole('button',{name:'保存记录',exact:true})).toHaveCount(0);
 await first.getByRole('button',{name:'开始核查 →',exact:true}).click();await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill('摘要核查记录：条件待全文确认，尚未完成。');
 await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();await expect(first).toContainText('已保存，待继续');await expect(first.getByRole('button',{name:'继续核查 →',exact:true})).toBeEnabled();await expect(panel.locator('.pi-workbook-task-progress')).toContainText('0/2');
 await first.getByRole('button',{name:'继续核查 →',exact:true}).click();await page.getByRole('button',{name:'保存并确认完成，继续下一项',exact:true}).click();
 await expect(page.getByRole('main',{name:'比较练习',exact:true})).toContainText('1/2');await page.getByRole('button',{name:'← 返回原比较',exact:true}).click();
 await expect(first).toContainText('已确认完成');await expect(first.getByRole('button',{name:'查看成果 →',exact:true})).toBeEnabled();await expect(panel.locator('.pi-workbook-task-progress')).toContainText('1/2');
 await page.reload();await expect(first.getByRole('button',{name:'查看成果 →',exact:true})).toBeEnabled();await expect(panel.locator('.pi-workbook-task-card').nth(1)).toContainText('未开始');
 await expect(bar.getByRole('button',{name:'返回原任务',exact:true})).toBeEnabled();await expect(bar.getByRole('button',{name:'保存并返回原任务',exact:true})).toHaveCount(0);
 await panel.locator('.pi-workbook-task-card').nth(1).getByRole('button',{name:'开始核查 →',exact:true}).click();
 await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill('第二项的有据核查记录，配套学习仍未开始。');await page.getByRole('button',{name:'保存并确认完成',exact:true}).click();
 await expect(page.getByRole('main',{name:'比较练习',exact:true})).toContainText('研究核查已完成');await expect(page.getByRole('navigation',{name:'练习任务',exact:true}).getByRole('button',{name:/研究核查 2$/})).toHaveAttribute('aria-current','step');
 await page.getByRole('button',{name:'← 返回原比较',exact:true}).click();await expect(panel.locator('.pi-workbook-task-progress')).toContainText('2/2');await expect(panel.locator('.pi-workbook-lesson')).toContainText('未开始');
 await page.reload();await expect(page.getByRole('region',{name:'比较成果概览',exact:true})).toContainText('已确认完成 · 回顾成果');await expect(panel.locator('.pi-workbook-lesson')).toContainText('未开始');
});

test('task evidence groups each dimension once and opens the correct paper without mixing check notes',async({page},info)=>{
 await enterComparison(page);await ready(page);
 await page.getByRole('button',{name:'核查与保存',exact:true}).click();
 const panel=page.getByRole('region',{name:'研究核查任务',exact:true}),card=panel.locator('.pi-workbook-task-card').first();
 const step=sample.content.task.steps[0],dimensions=sample.content.dimensions.filter(d=>step.evidenceIds.some(id=>id.startsWith(d.id+':')));
 await expect(card.locator('.pi-workbook-evidence-group')).toHaveCount(dimensions.length);
 const dimension=dimensions.find(d=>sample.sources.every(s=>step.evidenceIds.includes(`${d.id}:${s.id}`)));
 const group=card.getByRole('group',{name:dimension.labelZh,exact:true});
 await expect(group.locator('.pi-workbook-evidence-dimension')).toHaveCount(1);
 await expect(group.getByRole('button')).toHaveCount(2);
 const first=group.getByRole('button').first(),second=group.getByRole('button').nth(1);
 const firstId=await first.getAttribute('data-evidence-id'),secondId=await second.getAttribute('data-evidence-id');expect(firstId).not.toBe(secondId);
 const sourceFor=id=>sample.sources.find(s=>id===`${dimension.id}:${s.id}`);
 expect(await first.getAttribute('aria-label')).toContain(sourceFor(firstId).title);
 await first.click();const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true});
 await expect(inspector.getByRole('heading',{name:sourceFor(firstId).title,exact:true})).toBeVisible();
 await inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true}).fill('第一篇论文的独立依据笔记。');
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
 await second.click();await expect(inspector.getByRole('heading',{name:sourceFor(secondId).title,exact:true})).toBeVisible();
 await expect(inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true})).toHaveValue('');
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
 await expect(panel.locator('.pi-workbook-task-standard')).not.toHaveAttribute('open');
 await panel.locator('.pi-workbook-task-standard summary').click();await expect(panel.locator('.pi-workbook-task-standard')).toContainText(sample.content.task.criterionZh);
 await expect(panel.locator('.pi-workbook-lesson')).not.toHaveAttribute('open');
 await panel.locator('.pi-workbook-lesson summary').click();await expect(panel.getByRole('button',{name:'开始这项学习练习 →',exact:true})).toBeVisible();
 await saveComparison(page,page.getByRole('button',{name:'保存记录',exact:true}));await page.reload();
 await first.click();await expect(inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true})).toHaveValue('第一篇论文的独立依据笔记。');
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await panel.screenshot({path:info.outputPath('comparison-tasks.png')});
});

test('keeping the saved judgment immediately unlocks checks and a draft can be previewed safely',async({page})=>{
 await enterComparison(page);await ready(page);
 const decision=page.getByRole('textbox',{name:'目前的判断及依据',exact:true});
 const question=page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true});
 await decision.fill('已保存的原判断');await question.fill('仍需核对适用条件');
 await page.getByRole('button',{name:'保存记录',exact:true}).click();
 await expect(page.locator('.pi-workbook-savebar')).toHaveAttribute('data-mode','saved');
 await ready(page);
 await decision.fill('只存在本机的修订意见');
 await reloadInPlace(page);await ready(page);
 const recovery=page.locator('.pi-workbook-artifact .pi-draft-recovery');
 await expect(recovery).toBeVisible();
 await expect(decision).not.toBeEditable();
 await expect(question).not.toBeEditable();
 await recovery.locator('summary').click();
 await expect(recovery.locator('pre')).toContainText('只存在本机的修订意见');
 await expect(recovery.locator('pre')).not.toContainText('"observations"');
 const next=page.getByRole('region',{name:'继续核查待查问题',exact:true}).getByRole('button',{name:'开始核查 01 →',exact:true});
 await expect(next).toBeDisabled();
 await recovery.getByRole('button',{name:'保留已保存内容',exact:true}).click();
 await expect(recovery).toHaveCount(0);
 await expect(decision).toHaveValue('已保存的原判断');
 await expect(decision).toBeEditable();
 await expect(next).toBeEnabled();
 await next.click();
 await expect(page).toHaveURL(/#learn\?/);
 await expect(page.getByRole('complementary',{name:'原判断中的待查问题',exact:true})).toContainText('仍需核对适用条件');
});

test('open question, source reading, saved check and explicit result links form one recoverable task',async({page})=>{
 await enterComparison(page);await ready(page);
 const judgment='保留原判断：不同任务的性能界暂不排序。',pending='全文中反馈与编码器限制的条件、定理编号尚待核对。';
 const decision=page.getByRole('textbox',{name:'目前的判断及依据',exact:true});
 await decision.fill(judgment);await page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true}).fill(pending);
 await page.getByRole('button',{name:'保存记录',exact:true}).click();
 await expect(page.locator('.pi-workbook-savebar')).toHaveAttribute('data-mode','saved');
 await page.getByRole('region',{name:'继续核查待查问题',exact:true}).getByRole('button',{name:'开始核查 01 →',exact:true}).click();
 await expect(page).toHaveURL(/#learn\?/);await expect(page.getByRole('complementary',{name:'原判断中的待查问题',exact:true})).toContainText(pending);
 const result='原文位置：摘要。已核对量子擦除信道与通用编码的设定；定理编号仍待全文补证。';
 await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill(result);
 await page.getByRole('textbox',{name:'仍需查证的问题',exact:true}).fill('仍需核对正文中的编码器限制。');
 await page.reload();await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 const evidence=page.getByRole('main',{name:'比较练习',exact:true}).locator('details').filter({has:page.locator('summary').filter({hasText:'核对原文与比较依据'})});
 await evidence.locator('summary').click();await evidence.getByRole('button',{name:'带着任务打开论文 →',exact:true}).first().click();
 await expect(page).toHaveURL(/#paper\//);await expect(page.locator('.pi-paper-workspace')).toContainText('仍需核对正文中的编码器限制。');
 await expect(page.locator('.pi-paper-abstract')).toBeVisible();
 await page.reload();await page.getByRole('button',{name:'← 返回原核查任务',exact:true}).click();
 await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(page).toHaveURL(/#workbook\//);const results=page.getByRole('region',{name:'已保存核查成果',exact:true});
 await expect(results).toBeFocused();await expect(results).toContainText(result);await expect(results).toContainText('已保存，待继续');await ready(page);
 await expect(decision).toHaveValue(judgment);
 await results.getByRole('button',{name:'关联到判断',exact:true}).click();
 await expect(results.getByRole('button',{name:'关联待保存',exact:true}).last()).toBeDisabled();
 await expect(results.getByRole('button',{name:'继续这项核查 →',exact:true})).toBeDisabled();
 const appended=await decision.inputValue();expect(appended.startsWith(judgment)).toBe(true);expect(appended).toBe(judgment);
 await expect(page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true})).toHaveValue(pending);
 await results.getByRole('button',{name:'关联到待查问题',exact:true}).click();
 await expect(results.getByRole('button',{name:'关联待保存',exact:true}).last()).toBeDisabled();
 const appendedQuestion=await page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true}).inputValue();
 expect(appendedQuestion.startsWith(pending)).toBe(true);
 await page.getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByRole('region',{name:'Saved check results',exact:true}).getByRole('button',{name:'Link not saved',exact:true}).last()).toBeDisabled();
 await expect(page.getByRole('region',{name:'Saved check results',exact:true}).getByRole('button',{name:'Link not saved',exact:true}).last()).toBeDisabled();
 await page.getByRole('button',{name:'中文',exact:true}).click();await expect(decision).toHaveValue(appended);
 await page.reload();await page.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(decision).toHaveValue(appended);
 // Lose the reply only after the test database has committed both links.
 // The next task must never resurrect this acknowledged version as a draft.
 let committed;
 const posted=new Promise(resolve=>{committed=resolve});
 await page.route('**/api/research-workbook',async route=>{
   const response=await route.fetch();
   const body=await response.json();
   await route.abort('failed');
   committed([response.status(),body.workbook?.artifact?.value?.links?.length]);
 },{times:1});
 await page.getByRole('button',{name:'保存记录',exact:true}).click();
 expect(await posted).toEqual([200,2]);
 await reloadInPlace(page);
 await ready(page);await expect(decision).toHaveValue(appended);
 await expect(page.getByRole('button',{name:'恢复到编辑区',exact:true})).toHaveCount(0);
 await expect(results.getByRole('button',{name:'已关联',exact:true}).last()).toBeDisabled();
 await expect(results.getByRole('button',{name:'已关联',exact:true}).last()).toBeDisabled();
 await expect(page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true})).toHaveValue(appendedQuestion);
 await page.getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByRole('region',{name:'Saved check results',exact:true}).getByRole('button',{name:'Linked',exact:true}).last()).toBeDisabled();
 await page.getByRole('button',{name:'中文',exact:true}).click();
 await results.getByRole('button',{name:'继续这项核查 →',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 await page.getByRole('navigation',{name:'练习任务',exact:true}).getByRole('button',{name:/^02 ·/}).click();
 await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill('第二项的独立核查结果，不能带入第一项。');
 await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 const firstRecord=results.getByRole('article').filter({has:page.getByRole('heading',{name:'研究核查 1 · 已保存，待继续',exact:true})});
 await firstRecord.getByRole('button',{name:'继续这项核查 →',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 await page.reload();await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 await expect(page.getByRole('navigation',{name:'练习任务',exact:true}).getByRole('button',{name:/^01 ·/})).toHaveAttribute('aria-current','step');
});

test('judgment edits stay in the overview and dimension navigation survives refresh and reading return',async({page},info)=>{
 await enterComparison(page);await ready(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true}),decision=overview.getByRole('textbox',{name:'目前的判断及依据',exact:true}),gap=overview.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true});
 await expect(page.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toHaveCount(1);await decision.fill('概览内编辑的判断草稿。');await gap.fill('概览内编辑的待查问题。');
 const nav=page.getByRole('navigation',{name:'比较维度导航',exact:true}),select=nav.getByRole('combobox',{name:'定位比较维度',exact:true}),target=sample.content.dimensions.at(-1),row=page.locator(`[data-comparison-dimension="${target.id}"]`);
 const length=await page.evaluate(()=>history.length);await select.selectOption(target.id);await expect(page).toHaveURL(new RegExp('workbookDimension='+target.id));expect(await page.evaluate(()=>history.length)).toBe(length);
 await page.reload();await expect(select).toHaveValue(target.id);await expect(row.locator('th')).toBeInViewport();await overview.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(decision).toHaveValue('概览内编辑的判断草稿。');await expect(gap).toHaveValue('概览内编辑的待查问题。');
 await overview.getByRole('button',{name:'保存判断与笔记',exact:true}).click();await expect(overview).toContainText('已保存 · 版本 1');await overview.getByRole('button',{name:'收起编辑',exact:true}).click();await expect(overview.locator('.pi-overview-editor')).toHaveAttribute('hidden');
 await select.selectOption(target.id);await row.locator('button[data-evidence-id]').first().click();const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true});await inspector.getByRole('button',{name:'带着这项核查打开论文 →',exact:true}).click();await page.reload();await page.getByRole('button',{name:'← 返回原比较项与学习任务',exact:true}).click();await expect(select).toHaveValue(target.id);await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(row.locator('button[data-evidence-id]').first()).toBeFocused();await expect(row.locator('button[data-evidence-id]').first()).toBeInViewport();
 await row.locator('button[data-evidence-id]').first().click();await inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true}).fill('目录定位维度的笔记。');await inspector.getByRole('button',{name:'保存笔记与判断',exact:true}).click();await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await nav.getByRole('button',{name:/^定位有笔记的维度/}).click();await expect(select).toHaveValue(target.id);
 await overview.getByRole('button',{name:'编辑我的判断',exact:true}).click();await expect(decision).toBeInViewport();await page.screenshot({path:info.outputPath('inline-judgment.png'),fullPage:false});
});

test('a saved practice result returns to its exact workbook without relying on a hash event',async({page})=>{
 await page.addInitScript(()=>{
  // Model a delayed browser notification around a replace followed by a return.
  function pause(event){
   if(window.delayWorkbookEvent&&location.hash.startsWith('#workbook/'))event.stopImmediatePropagation();
  }
  for(const name of ['hashchange','popstate'])window.addEventListener(name,pause,true);
  window.restoreEvents=()=>{for(const name of ['hashchange','popstate'])window.removeEventListener(name,pause,true)};
 });
 await enterComparison(page);
 await ready(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true});
 const original=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('workbookId');
 expect(original).toBeTruthy();
 await overview.getByRole('button',{name:'开始核查 01 →',exact:true}).click();
 const input=page.getByRole('textbox',{name:'本项成果与依据',exact:true});
 await input.fill("核对第一版摘要。");
 await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 // The edit control was open before practice. Wait for this save to
 // reach the workbook and assert the UI without reopening the editor.
 await expect(page.getByRole('region',{name:'已保存核查成果',exact:true})).toContainText("核对第一版摘要。");
 await expect(overview.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toBeVisible();
 await overview.getByRole('button',{name:'继续核查 01 →',exact:true}).click();
 await expect(input).toHaveValue("核对第一版摘要。");
 const result='核对前提条件并保留原文页码。';
 await input.fill(result);
 const before=await page.evaluate(()=>{
  window.delayWorkbookEvent=true;
  return history.length;
 });
 await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(page).toHaveURL(/#workbook\//);
 const results=page.getByRole('region',{name:'已保存核查成果',exact:true});
 await expect(results).toContainText(result);
 const after=new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
 expect(after.get('workbookId')).toBe(original);
 expect(after.get('workbookFocus')).toBe('practice-results');
 expect(await page.evaluate(()=>{window.restoreEvents();return history.length})).toBe(before+1);
 await page.goBack();
 await expect(input).toHaveValue(result);
 await page.goForward();
 await expect(results).toContainText(result);
});

test('legacy judgments acquire stable links and revised checks require an explicit saved update',async({page},info)=>{
 await enterComparison(page);await ready(page);const overview=page.getByRole('region',{name:'比较成果概览',exact:true});await overview.getByRole('button',{name:'开始核查 01 →',exact:true}).click();
 const first='原核查成果：只依据摘要，完整条件仍待查。',second='修订核查成果：摘要中的条件已定位，原文定理编号仍待查。';
 await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill(first);await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(page.getByRole('region',{name:'已保存核查成果',exact:true})).toContainText(first);
 await expect(overview.getByRole('textbox',{name:'目前的判断及依据',exact:true})).toBeVisible();
 const decision=overview.getByRole('textbox',{name:'目前的判断及依据',exact:true}),legacy='保留旧判断正文。\n\n研究核查 1 · 核查材料：'+sample.sources.map(s=>s.title).join(' / ')+'\n'+first;
 await decision.fill(legacy);await overview.getByRole('button',{name:'保存判断与笔记',exact:true}).click();
 const results=page.getByRole('region',{name:'已保存核查成果',exact:true});await results.getByRole('button',{name:'为旧记录建立关联',exact:true}).click();await expect(decision).toHaveValue(legacy);await overview.getByRole('button',{name:'保存判断与笔记',exact:true}).click();
 const links=overview.getByRole('region',{name:'关联核查成果',exact:true}),detail=links.locator('[data-result-link="decision:task-0"]');await expect(detail).toContainText(first);await overview.getByRole('button',{name:'继续核查 01 →',exact:true}).click();await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill(second);await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(detail).toContainText('成果已有修订');await expect(detail).toContainText(first);await expect(detail).toContainText(second);await ready(page);await expect(decision).toHaveValue(legacy);await detail.screenshot({path:info.outputPath('result-revision.png')});
 await detail.getByRole('button',{name:'更新到当前成果',exact:true}).click();await page.reload();await overview.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(decision).toHaveValue(legacy);await expect(detail).toContainText('关联待保存');await saveComparison(page,overview.getByRole('button',{name:'保存判断与笔记',exact:true}));await page.reload();
 await expect(detail).toContainText(second);await expect(detail).not.toContainText('成果已有修订');
 if(info.project.name==='desktop')await page.setViewportSize({width:1440,height:1000});
 await detail.locator('summary').click();const evidence=detail.locator('button[data-evidence-id]').first(),origin=await evidence.getAttribute('data-evidence-origin');await evidence.click();await expect(page.getByRole('region',{name:'本项比较陈述',exact:true})).toBeInViewport();await page.reload();await expect(page.getByRole('region',{name:'本项比较陈述',exact:true})).toBeInViewport();await page.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(evidence).toBeFocused();await expect(evidence).toBeInViewport();expect(await evidence.getAttribute('data-evidence-origin')).toBe(origin);
 await detail.getByRole('button',{name:'取消关联',exact:true}).click();await page.locator('.pi-workbook-savebar').getByRole('button',{name:'保存记录',exact:true}).click();await ready(page);await expect(decision).toHaveValue(legacy);await expect(links).toHaveCount(0);
});


test('result-first overview keeps processing and editing secondary and restores the judgment draft',async({page},info)=>{
 await enterComparison(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true});await expect(overview).toBeVisible();
 await expect(page.locator('.pi-workbook-comparability')).toContainText(sample.content.comparison.textZh);await expect(overview).toContainText('研究核查 0/2');await expect(overview).toContainText('配套学习（可选） · 未开始');
 await expect(page.locator('.pi-workbook-processing')).not.toHaveAttribute('open');await expect(page.locator('.pi-overview-editor')).toHaveAttribute('hidden');
 expect(await overview.evaluate(node=>node.getBoundingClientRect().top)).toBeLessThan(await page.locator('.pi-workbook-processing').evaluate(node=>node.getBoundingClientRect().top));
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0);await page.screenshot({path:info.outputPath('comparison-overview.png'),fullPage:false});
 await overview.getByRole('button',{name:'记录我的判断',exact:true}).click();
 const decision=page.getByRole('textbox',{name:'目前的判断及依据',exact:true});const text='用户判断：摘要设定不同，尚不能直接排序；全文定义仍待核查。';await decision.fill(text);
 await expect(overview).toContainText('编辑区有未保存修改');await page.reload();await expect(overview.getByRole('button',{name:'恢复到编辑区',exact:true})).toBeVisible();
 await overview.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(decision).toHaveValue(text);
 await page.locator('.pi-workbook-savebar').getByRole('button',{name:'保存记录',exact:true}).click();await expect(overview).toContainText('已保存 · 版本 1');await expect(overview.locator('.pi-overview-judgment')).toContainText(text);
 await page.reload();await expect(overview.locator('.pi-overview-judgment')).toContainText(text);await expect(page.locator('.pi-overview-editor')).toHaveAttribute('hidden');
});

test('legacy relation links open the comparison table and keep its sources inspectable',async({page})=>{
  await enterComparison(page);
  await expect(page.getByRole('region',{name:'条件比较',exact:true})).toBeVisible();
  const url=new URL(page.url()),[target,queryString]=url.hash.split('?');
  const params=new URLSearchParams(queryString);
  params.set('workbookPanel','relations');
  await page.goto(`${url.pathname}${target}?${params}`);
  const navigation=page.getByRole('navigation',{name:'比较工作视角',exact:true});
  await expect(navigation.getByRole('button')).toHaveText(['比较与依据','核查与保存']);
  await expect(navigation.getByRole('button',{name:'比较与依据',exact:true})).toHaveAttribute('aria-pressed','true');
  const papers=page.getByRole('list',{name:'参与比较的论文',exact:true});
  for(const source of sample.sources)await expect(papers).toContainText(source.title);
  const comparability=page.locator('.pi-workbook-comparability');
  const table=page.getByRole('region',{name:'条件比较',exact:true});
  const overview=page.getByRole('region',{name:'比较成果概览',exact:true});
  for(const [first,second] of [[comparability,table],[table,overview]]) {
    expect((await first.boundingBox())?.y).toBeLessThan((await second.boundingBox())?.y);
  }
  await comparability.getByText('查看可比性判断的出处',{exact:true}).click();
  const trigger=comparability.locator('button[data-evidence-id]').first();
  await trigger.click();
  const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true});
  await expect(inspector).toBeVisible();
  await page.reload();
  await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
  await expect(trigger).toBeFocused();
});

test('evidence switches replace history so one Back restores the original cell after refresh',async({page})=>{
 await enterComparison(page);await ready(page);
 const original=page.url(),origin=page.locator('.pi-workbook-comparison button[data-evidence-id]').first(),anchor=await origin.getAttribute('data-evidence-origin');
 await origin.click();const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true}),note=inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true});
 const originalId=await origin.getAttribute('data-evidence-id');await note.fill('原比较项：刷新、切换和后退后保留的核查草稿。');
 const papers=inspector.getByRole('group',{name:'依据论文',exact:true}).getByRole('button');
 for(let i=0;i<3;i++){
  await papers.nth(1).click();await inspector.getByRole('button',{name:'下一个比较维度',exact:true}).click();
  await papers.nth(0).click();await inspector.getByRole('button',{name:'上一个比较维度',exact:true}).click();
 }
 await expect(note).toHaveValue('原比较项：刷新、切换和后退后保留的核查草稿。');
 await papers.nth(1).click();const last=page.url();await reloadInPlace(page);await expect(inspector).toBeVisible();await inspector.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
 await page.goBack();await expect(page).toHaveURL(original);await expect(inspector).not.toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-evidence-origin'))).toBe(anchor);await expect(origin).toBeInViewport();
 await page.goForward();await expect(page).toHaveURL(last);await expect(inspector).toBeVisible();await expect(note).toHaveValue('');
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(page).toHaveURL(original);await expect(origin).toBeFocused();
 await origin.click();await expect(note).toHaveValue('原比较项：刷新、切换和后退后保留的核查草稿。');await expect(page).toHaveURL(new RegExp('workbookFocus='+encodeURIComponent(originalId)));await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
 await page.goBack();await expect(page).toHaveURL(/#library\?/);await expect(tray(page)).toContainText('2/3');
});


test('closing evidence opened from saved results restores its task trigger instead of jumping back to the results',async({page},info)=>{
 if(info.project.name==='desktop')await page.setViewportSize({width:633,height:871});
 await enterComparison(page);await ready(page);await page.getByRole('button',{name:'核查与保存',exact:true}).click();
 const panel=page.getByRole('region',{name:'研究核查任务',exact:true});await panel.locator('.pi-workbook-task-card').first().getByRole('button',{name:'开始核查 →',exact:true}).click();
 await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill('已保存但尚未确认完成的研究核查成果。');await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(page.getByRole('region',{name:'已保存核查成果',exact:true})).toBeFocused();const original=page.url();expect(original).toContain('workbookFocus=practice-results');
 await page.locator('.pi-workbook-savebar').getByRole('button',{name:'编辑判断',exact:true}).click();await page.getByRole('textbox',{name:'目前的判断及依据',exact:true}).fill('临时判断草稿仍保留。');
 const origin=panel.locator('button[data-evidence-origin]').first(),anchor=await origin.getAttribute('data-evidence-origin');await origin.click();
 const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true});await inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true}).fill('本论文原维度的笔记草稿。');await inspector.getByRole('button',{name:'下一个比较维度',exact:true}).click();await reloadInPlace(page);await expect(inspector).toBeVisible();await inspector.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(page).toHaveURL(original);await expect(origin).toBeFocused();await expect(origin).toBeInViewport();await expect.poll(()=>origin.evaluate(node=>node.getBoundingClientRect().bottom-document.querySelector('.pi-workbook-savebar').getBoundingClientRect().top)).toBeLessThanOrEqual(0);
 await origin.click();await expect(inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true})).toHaveValue('本论文原维度的笔记草稿。');await page.goBack();await expect(page).toHaveURL(original);await expect.poll(()=>page.evaluate(()=>document.activeElement?.getAttribute('data-evidence-origin'))).toBe(anchor);
});


test('dimension cards and the wide table share exact notes, context and return anchors',async({page},info)=>{
 if(info.project.name==='desktop')await page.setViewportSize({width:633,height:871});
 await enterComparison(page);await ready(page);
 const comparison=page.getByRole('region',{name:'条件比较',exact:true}),table=comparison.locator('table'),row=comparison.locator('tbody tr').first(),cells=row.locator('button[data-evidence-id]');
 await expect(cells).toHaveCount(2);await expect.poll(()=>row.evaluate(node=>getComputedStyle(node).display)).toBe('grid');
 const widths=await comparison.locator('.pi-workbook-table-scroll').evaluate(node=>({client:node.clientWidth,scroll:node.scrollWidth}));expect(widths.scroll).toBeLessThanOrEqual(widths.client+1);
 for(const cell of await cells.all()){
  const rect=await cell.boundingBox();expect(rect.x).toBeGreaterThanOrEqual(0);expect(rect.x+rect.width).toBeLessThanOrEqual(page.viewportSize().width);await expect(cell.locator('.pi-cell-paper')).toBeVisible();
 }
 await comparison.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('dimension-cards.png'),fullPage:false});
 const origin=cells.first(),originId=await origin.getAttribute('data-evidence-id'),anchor=await origin.getAttribute('data-evidence-origin');
 const dimension=sample.content.dimensions.find(d=>d.cells.some(c=>`${d.id}:${c.paperId}`===originId)),source=sample.sources.find(s=>originId===`${dimension.id}:${s.id}`),other=sample.sources.find(s=>s.id!==source.id);
 await origin.click();const inspector=page.getByRole('dialog',{name:'证据与核查笔记',exact:true}),statement=inspector.getByRole('region',{name:'本项比较陈述',exact:true}),quotes=inspector.getByRole('region',{name:'对应摘要依据',exact:true}),note=inspector.getByRole('textbox',{name:'这一项的核查笔记',exact:true});
 await expectCenteredDialog(inspector);
 const current=dimension.cells.find(c=>c.paperId===source.id);await expect(statement).toContainText(current.textZh);await expect(quotes).toContainText(current.quote);await expect(statement).toContainText(dimension.purposeZh);
 await note.fill('原论文、原维度的本地核查笔记。');
 const papers=inspector.getByRole('group',{name:'依据论文',exact:true}).getByRole('button');await papers.nth(1).click();await expect(statement).toContainText(dimension.cells.find(c=>c.paperId===other.id).textZh);await expect(note).toHaveValue('');await note.fill('另一篇论文的独立笔记。');
 await page.reload();await inspector.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(note).toHaveValue('另一篇论文的独立笔记。');await papers.nth(0).click();await expect(note).toHaveValue('原论文、原维度的本地核查笔记。');
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(origin).toBeFocused();await expect(origin).toHaveAttribute('data-evidence-origin',anchor);await expect(origin).toBeInViewport();
 if(info.project.name==='desktop'){
  await page.setViewportSize({width:1440,height:1000});await expect.poll(()=>table.evaluate(node=>getComputedStyle(node).display)).toBe('table');await expect.poll(()=>row.evaluate(node=>getComputedStyle(node).display)).toBe('table-row');
  await origin.click();await expect(note).toHaveValue('原论文、原维度的本地核查笔记。');await page.setViewportSize({width:390,height:844});await expect(inspector).toHaveAttribute('aria-modal','true');await expect(note).toHaveValue('原论文、原维度的本地核查笔记。');
  await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();await expect(origin).toBeFocused();await expect(origin).toBeInViewport();
 }
 await saveComparison(page,page.locator('.pi-workbook-savebar').getByRole('button',{name:'保存记录',exact:true}));await page.reload();await origin.click();await expect(note).toHaveValue('原论文、原维度的本地核查笔记。');await expect(statement).toContainText(current.textZh);
 await inspector.getByRole('button',{name:'关闭依据 ×',exact:true}).click();
});

test('an interrupted judgment save survives reload as an editable draft until confirmed',async({page})=>{
 await enterComparison(page);await ready(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true});
 const decision=overview.getByRole('textbox',{name:'目前的判断及依据',exact:true});
 const save=overview.getByRole('button',{name:'保存判断与笔记',exact:true});
 const value='只核对了定理适用范围，实验条件尚待查证。';
 await decision.fill(value);
 let intercepted=false;
 const abortSave=async route=>{
  const request=route.request();
  if(request.method()==='POST'&&request.postDataJSON()?.action==='save-artifact'){
   intercepted=true;await route.abort('aborted');return;
  }
  await route.continue();
 };
 await page.route('**/api/research-workbook',abortSave);
 await save.click();
 await expect(page.getByText('本次操作未完成，输入仍保留在当前页。',{exact:true})).toBeVisible();
 expect(intercepted).toBeTruthy();
 await expect(decision).toHaveValue(value);
 await page.unroute('**/api/research-workbook',abortSave);
 await page.reload();
 await overview.getByRole('button',{name:'恢复到编辑区',exact:true}).click();
 await expect(decision).toHaveValue(value);
 await saveComparison(page,save);
 await page.reload();
 await expect(overview.locator('.pi-overview-judgment')).toContainText(value);
 await expect(overview.getByRole('button',{name:'恢复到编辑区',exact:true})).toHaveCount(0);
});

test('saving a practice result switches to its pinned comparison without waiting for scroll frames',async({page})=>{
 await enterComparison(page);await ready(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true});
 await overview.getByRole('button',{name:'开始核查 01 →',exact:true}).click();
 const editor=page.getByRole('textbox',{name:'本项成果与依据',exact:true});
 const value='保留任务一的证据，尚未确认完成。';
 await editor.fill(value);
 const practiceUrl=new URL(page.url()),version=new URLSearchParams(practiceUrl.hash.split('?')[1]).get('workbookId');
 expect(version).toBeTruthy();
 const writes=[];
 page.on('request',r=>{
   if(new URL(r.url()).pathname==='/api/research-workbook'&&r.method()==='POST'&&r.postDataJSON().action==='save-practice')
     writes.push(r.postDataJSON().workbookId);
 });
 // Simulate delayed animation frames after the save changes the address.
 // The active panel must change even if scroll and focus run much later.
 await page.evaluate(()=>{
   const frame=window.requestAnimationFrame.bind(window),waiting=[];
   window.requestAnimationFrame=fn=>{
     if(!location.hash.startsWith('#workbook/'))return frame(fn);
     waiting.push(fn);return -waiting.length;
   };
   window.resumeFrames=()=>{window.requestAnimationFrame=frame;for(const fn of waiting)frame(fn)};
 });
 try{
   await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
   await expect.poll(()=>page.evaluate(()=>window.location.hash.split('/')[0])).toBe('#workbook');
   await expect.poll(()=>page.evaluate(()=>Boolean(document.querySelector('.pi-practice')?.closest('[hidden]'))||
     !document.querySelector('.pi-practice')),{timeout:2500}).toBe(true);
 }finally{await page.evaluate(()=>window.resumeFrames())}
 const destination=new URLSearchParams(new URL(page.url()).hash.split('?')[1]);
 expect(destination.get('workbookId')).toBe(version);
 expect(destination.get('workbookFocus')).toBe('practice-results');
 await expect(overview.getByRole('button',{name:'继续核查 01 →',exact:true})).toBeEnabled();
 await page.goBack();
 await expect(editor).toHaveValue(value);
 await page.reload();
 await expect(editor).toHaveValue(value);
 expect(writes).toEqual([version]);
});

test('overview and open-question continuation go straight to the same saved or next research check',async({page})=>{
 await enterComparison(page);await ready(page);
 const overview=page.getByRole('region',{name:'比较成果概览',exact:true});await overview.getByRole('button',{name:'开始核查 01 →',exact:true}).click();await expect(page).toHaveURL(/#learn\?/);await expect(page).toHaveURL(/practice=task-0/);
 const result='摘要中的对象和限定条件已记录，全文仍待核对。';await page.getByRole('textbox',{name:'本项成果与依据',exact:true}).fill(result);await page.getByRole('button',{name:'保存成果并返回原判断',exact:true}).click();
 await expect(overview.getByRole('button',{name:'继续核查 01 →',exact:true})).toBeEnabled();await overview.getByRole('button',{name:'继续核查 01 →',exact:true}).click();await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue(result);
 await page.getByRole('button',{name:'保存并确认完成，继续下一项',exact:true}).click();await expect(page).toHaveURL(/practice=task-1/);await page.getByRole('button',{name:'← 返回原比较',exact:true}).click();
 await expect(overview).toContainText('研究核查 1/2');await expect(overview.getByRole('button',{name:'开始核查 02 →',exact:true})).toBeEnabled();await ready(page);
 const decision=page.getByRole('textbox',{name:'目前的判断及依据',exact:true});await decision.fill('保留判断草稿，不能绕过保存进入下一项。');await expect(overview.getByRole('button',{name:'开始核查 02 →',exact:true})).toBeDisabled();await expect(overview).toContainText('先保存当前判断与笔记');
 await page.reload();await expect(overview).toContainText('先恢复或保留已保存内容');await expect(overview.getByRole('button',{name:'开始核查 02 →',exact:true})).toBeDisabled();await overview.getByRole('button',{name:'恢复到编辑区',exact:true}).click();await expect(decision).toHaveValue('保留判断草稿，不能绕过保存进入下一项。');
 await page.getByRole('textbox',{name:'仍缺的条件或待解决问题',exact:true}).fill('下一项需要核对的原文条件。');await page.locator('.pi-workbook-savebar').getByRole('button',{name:'保存记录',exact:true}).click();
 const followup=page.getByRole('region',{name:'继续核查待查问题',exact:true});await expect(followup.getByRole('button',{name:'开始核查 02 →',exact:true})).toBeEnabled();await followup.getByRole('button',{name:'开始核查 02 →',exact:true}).click();await expect(page).toHaveURL(/practice=task-1/);await expect(page.getByRole('textbox',{name:'本项成果与依据',exact:true})).toHaveValue('');
 await page.getByRole('button',{name:'← 返回原比较',exact:true}).click();await expect(overview.locator('.pi-overview-judgment')).toContainText('保留判断草稿，不能绕过保存进入下一项。');await expect(overview).toContainText('研究核查 1/2');
});


test('three-paper layout replay keeps every long statement readable in dimension cards',async({page},info)=>{
 await enterComparison(page);await ready(page);
 // Layout-only replay after the real two-source fixture has passed. No replay data is saved.
 await page.route(url=>url.pathname==='/api/research-workbook' &&
   (url.searchParams.has('workbookId')||url.searchParams.get('lookup')==='1'),async routed=>{
  const response=await routed.fetch(),data=await response.json();if(data.workbook?.content){
   const third={...data.workbook.sources[0],id:'ui-third-layout',title:'UI layout replay · '+sample.sources[0].title+' · A long title for the third paper'};data.workbook.sources.push(third);
   for(const dimension of data.workbook.content.dimensions)dimension.cells.push({...dimension.cells[0],paperId:third.id,textZh:'三篇布局验收内容。'+dimension.cells[0].textZh.repeat(3)});
   data.workbook.content.dimensions[1].cells[0]={...data.workbook.content.dimensions[1].cells[0],status:'missing',quote:'',quotes:[]};
  }await routed.fulfill({response,json:data});
 });
 await page.reload();const comparison=page.getByRole('region',{name:'条件比较',exact:true});await expect(comparison.locator('tbody tr').first().locator('td')).toHaveCount(3);
 const directory=page.getByRole('navigation',{name:'比较维度导航',exact:true});await directory.getByRole('button',{name:/^定位摘要缺失维度/}).click();await expect(directory.getByRole('combobox')).toHaveValue(sample.content.dimensions[1].id);
 for(const width of [633,390]){
  await page.setViewportSize({width,height:871});const row=comparison.locator('tbody tr').first();await expect.poll(()=>row.evaluate(node=>getComputedStyle(node).display)).toBe('grid');
  const sizes=await comparison.locator('.pi-workbook-table-scroll').evaluate(node=>({scroll:node.scrollWidth,client:node.clientWidth}));expect(sizes.scroll).toBeLessThanOrEqual(sizes.client+1);
  for(const button of await row.locator('button').all()){
   await expect(button.locator('.pi-cell-paper')).toBeVisible();const bounds=await button.boundingBox();expect(bounds.x).toBeGreaterThanOrEqual(0);expect(bounds.x+bounds.width).toBeLessThanOrEqual(width);
   const claim=await button.locator('.pi-cell-claim').evaluate(node=>({scroll:node.scrollWidth,client:node.clientWidth,clamp:getComputedStyle(node).webkitLineClamp}));expect(claim.scroll).toBeLessThanOrEqual(claim.client+1);expect(claim.clamp).toBe('none');
  }
 }
 if(info.project.name==='desktop'){await page.setViewportSize({width:1440,height:1000});await expect.poll(()=>comparison.locator('table').evaluate(node=>getComputedStyle(node).display)).toBe('table');await expect(comparison.locator('thead th')).toHaveCount(4);}
});
