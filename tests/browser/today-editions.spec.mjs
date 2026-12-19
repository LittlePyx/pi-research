import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};
import {researchSourcePlan} from '../../lib/research-source-plan.ts';

const editionTrigger=page=>page.getByRole('button',{name:/^快报期次 ·/});
const editionList=page=>page.getByRole('list',{name:'快报期次',exact:true});
const editionOption=(page,id)=>editionList(page).locator(`button[data-edition-id="${id}"]`);

test('deferred first review explains the saved candidates and keeps an older edition separate',async({page})=>{
 const paper=sample.sources[0],title='Earlier paper before deferred review';
 const issue={snapshotId:'earlier',capturedAt:'2026-10-21T08:00:00Z',job:{id:'prior-job',trigger:'manual'},
  scope:{problemId:null},summary:{briefDate:'2026-10-21'},records:[{paperId:paper.id,title,selected:true,url:paper.url,
   signalZh:'已保存的论文',queries:[]}],currentStates:[],coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}};
 const archive={currentId:issue.snapshotId,changes:null,editions:[{id:issue.snapshotId,publishedAt:issue.capturedAt,trigger:'manual'}]};
 let prior=false,writes=0;
 await page.route('**/api/task-brief*',route=>route.fulfill({json:prior?{brief:issue,archive}:{brief:null,archive:{currentId:'',changes:null,editions:[]}}}));
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()!=='GET'){writes++;return route.abort()}
  const response=await route.fetch(),data=await response.json();
  const monitor={...data.monitor,status:'ready',lastRunAt:'2026-10-22T08:00:00Z',
   automation:{...data.monitor.automation,userEnabled:false,dailySearchEnabled:false,paused:true,pauseReason:'user_paused'},
   scanJob:{id:'later-job',status:'ready',progress:100,
   checkpoint:'complete',scanMode:'full',discoveredCount:1,reviewedCount:1,deepCompletedCount:0,deepDeferredCount:1,recommendedCount:0}};
  return route.fulfill({json:{monitor}});
 });
 try {
  await page.goto('/__acceptance/start');await page.goto('/#today?space=acceptance-library');
  const notice=page.locator('.pi-review-deferred');
  await expect(notice).toContainText('1 篇候选已保存，等待续评');
  await expect(page.getByText(/开始首次扫描|点击「扫描新文献」开始检索|本轮暂无入选/)).toHaveCount(0);
  await expect(notice).not.toContainText('上次发布');
  await notice.getByRole('button',{name:/查看论文库/}).click();
  await expect(page).toHaveURL(/#library/);
  await expect(page.locator('[data-library-paper]').first()).toBeVisible();
  prior=true;await page.reload();await page.goto('/#today?space=acceptance-library');
  await expect(notice).toContainText('下方显示上次发布的快报');
  await expect(page.getByText(title,{exact:true}).first()).toBeVisible();
  expect(writes).toBe(0);
 } finally {await page.unrouteAll({behavior:'wait'})}
});

test('Today recovers saved reads and keeps the last edition visible across a failed refresh',async({page})=>{
 const paper=sample.sources[0],title='Saved edition recovery paper';
 const issue={snapshotId:'recovery-edition',capturedAt:'2026-10-21T08:00:00Z',job:{id:'published-job',trigger:'manual'},
  scope:{problemId:null},summary:{briefDate:'2026-10-21'},records:[{paperId:paper.id,title,selected:true,url:paper.url,
   signalZh:'已保存的论文',queries:[]}],currentStates:[],coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}};
 const archive={currentId:issue.snapshotId,changes:null,editions:[{id:issue.snapshotId,publishedAt:issue.capturedAt,trigger:'manual'}]};
 let offline=false,denied=false,scans=0;
 const reads=new Map();
 await page.route(url=>url.pathname==='/api/spaces',async route=>{
  const response=await route.fetch(),body=await response.json();
  return route.fulfill({response,json:{...body,modelConfigured:false}});
 });
 const dataRoutes=['/api/monitor','/api/task-brief','/api/workspace-continuation'];
 await page.route(url=>dataRoutes.includes(url.pathname)&&!url.searchParams.has('paperId'),async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(request.method()!=='GET'){if(path==='/api/monitor')scans++;return route.continue()}
  const count=(reads.get(path)||0)+1;reads.set(path,count);
  if(denied&&path==='/api/task-brief')return route.fulfill({status:403});
  if(offline||count===1)return route.fulfill({status:503,contentType:'text/html',body:'Service unavailable'});
  if(path==='/api/task-brief')return route.fulfill({json:{brief:issue,archive}});
  if(path==='/api/workspace-continuation')return route.fulfill({json:{continuation:null}});
  return route.continue();
 });
 await page.route('**/api/paper-figure?*',route=>route.fulfill({json:{status:'no_figure',figure:null}}));
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const feature=page.getByRole('region',{name:'本期主推',exact:true});
 const paperTitle=feature.getByText(title,{exact:true});
 await expect(paperTitle).toBeVisible();
 for(const path of dataRoutes)await expect.poll(()=>reads.get(path)).toBeGreaterThanOrEqual(2);
 await expect(page.getByText(/暂时未能载入|暂未更新|上次比较暂未载入/)).toHaveCount(0);

 offline=true;
 await page.reload();
 await expect(paperTitle).toBeVisible();
 await expect(page.getByText('论文列表暂未更新',{exact:true})).toBeVisible();
 await expect(paperTitle).toBeVisible();
 await expect(page.getByText(/论文暂时未能载入|上次比较暂未载入/)).toHaveCount(0);

 offline=false;
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByText('论文列表暂未更新',{exact:true})).toHaveCount(0);
 await expect(paperTitle).toBeVisible();
 expect(scans).toBe(0);

 denied=true;
 await page.reload();
 await expect(page.getByText('快报暂时未能载入。',{exact:false})).toBeVisible();
 await expect(paperTitle).toHaveCount(0);
 expect(await page.evaluate(()=>sessionStorage.getItem('pi-latest-today-edition-v1'))).toBeNull();
});

test('followed journals retain drafts and scan history when model suggestions are added',async({page})=>{
 const plan=researchSourcePlan('量子物理实验','研究量子网络、量子存储、纠缠分发和时钟同步');
 const initial=['My journal','Optica'];
 let automatic=true;
 const scans=[{key:'optica',lastScannedAt:'2026-11-25 08:03:00',lastSuccessfulScanAt:null}];
 let refreshes=0,saved,latestMonitor;
 await page.route(url=>url.pathname==='/api/research-sources',route=>{
  if(route.request().method()==='POST'){
   refreshes++;
   const support=plan.suggestions.find(source=>source.title==='PRX Quantum');
   return route.fulfill({json:{ranked:[{...support,modelReason:{zh:'优先查存储与中继的实验设计。',en:'Review memory and repeater experiments.'}}]}});
  }
  return route.fulfill({json:{plan,activity:[],scans}});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()==='PATCH'){
   saved=route.request().postDataJSON();
   return route.fulfill({json:{monitor:{...latestMonitor,preferences:{...latestMonitor.preferences,priorityVenues:saved.priorityVenues}}}});
  }
  if(route.request().method()!=='GET')return route.abort();
  const response=await route.fetch(),body=await response.json();
  latestMonitor={...body.monitor,status:'ready',scanJob:null,qualityQueue:null,lastRunAt:new Date().toISOString(),
   preferences:{...body.monitor.preferences,priorityVenues:automatic?plan.defaultVenues:initial,userModified:!automatic,trackedAuthors:['Kept Author']}};
  return route.fulfill({response,json:{...body,monitor:latestMonitor}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library&panel=discovery');
 await page.getByRole('button',{name:'设置重点来源',exact:true}).click();
 const modal=page.getByRole('dialog');
 const followed=modal.getByRole('region',{name:'已关注',exact:true});
 const additions=modal.getByRole('region',{name:'建议补充',exact:true});
 await expect(modal.getByText(/已按研究方向自动启用/)).toBeVisible();
 await expect(followed.getByRole('checkbox',{name:'Nature Physics',exact:true})).toBeChecked();
 await expect(followed.getByRole('checkbox',{name:'Optica Quantum',exact:true})).toBeChecked();
 expect(saved).toBeUndefined();
 automatic=false;
 await page.reload();
 await page.getByRole('button',{name:'设置重点来源',exact:true}).click();
 await expect(modal.getByText(/使用你保存的关注名单/)).toBeVisible();
 await expect(followed.getByRole('checkbox',{name:'My journal',exact:true})).toBeChecked();
 await expect(followed.getByText(/上次检索.*本次未成功/)).toBeVisible();
 await expect(additions.getByRole('checkbox',{name:'Optica Quantum',exact:true})).not.toBeChecked();
 expect(refreshes).toBe(0);
 await modal.getByRole('button',{name:'更新建议',exact:true}).click();
 await expect(additions.getByText('优先查存储与中继的实验设计。',{exact:true})).toBeVisible();
 await additions.getByRole('button',{name:/^添加 \d+ 本建议$/}).click();
 await expect(followed.getByRole('checkbox',{name:'My journal',exact:true})).toBeChecked();
 await expect(additions.getByRole('checkbox',{name:'PRX Quantum',exact:true})).toBeChecked();
 expect(saved).toBeUndefined();
 await modal.getByRole('button',{name:/^保存关注来源/}).click();
 await expect(modal).toHaveCount(0);
 const notice=page.getByRole('status').filter({hasText:'关注来源已保存'});
 await expect(notice).toHaveText('关注来源已保存');
 const panel=page.locator('.v2-toast').filter({has:notice});
 await expect(panel).toHaveCSS('background-color','rgb(255, 255, 255)');
 const box=await panel.boundingBox(),width=page.viewportSize().width;
 expect(box.x).toBeGreaterThanOrEqual(16);
 expect(box.x+box.width).toBeLessThanOrEqual(width-16);
 if(width<=600) expect(Math.abs(box.x+box.width/2-width/2)).toBeLessThan(1);
 expect(saved.priorityVenues).toEqual([...initial,...plan.defaultVenues.filter(title=>!initial.includes(title))]);
 expect(saved.trackedAuthors).toEqual(['Kept Author']);
 expect(refreshes).toBe(1);
});

test('Today groups all remaining selections and unread recommendations with original figure thumbnails',async({page})=>{
 const [first,last]=sample.sources;
 const savedCover='/api/library-thumbnail?spaceId=acceptance-library&paperId='+first.id;
 const savedFigure={url:savedCover,originalUrl:savedCover+'&variant=pdf',label:'1',caption:'已保存的快报主图',credit:'Fixture author',
  sourceUrl:'https://example.test/figure/1',version:'published'};
 const priorCover=savedCover.replace(first.id,'earlier-unread');
 const coverLookups=[];
 const papers=[first,...Array.from({length:5},(_,index)=>({id:'issue-extra-'+index,title:'入选论文 '+(index+2),url:first.url})),last];
 const secondCover=savedCover.replace(first.id,papers[1].id);
 const secondFigure={...savedFigure,url:secondCover,originalUrl:secondCover+'&variant=pdf',caption:'第二张已保存的主推图'};
 // A delayed lookup is covered in paper-figures.spec.mjs. Observe the
 // initial state on the first saved-cover read, then respond immediately.
 // Holding it through all header assertions can trigger the 750 ms fallback.
 let beforeCover;
 const fullImage=Promise.withResolvers();
 const issue={snapshotId:'reading-list-issue',capturedAt:'2026-10-21T08:00:00Z',job:{id:'published-job',trigger:'manual'},scope:{problemId:null},
  summary:{briefDate:'2026-10-21'},records:papers.map(paper=>({paperId:paper.id,title:paper.title,selected:true,
   ...(paper.id===first.id?{review:{contributionZh:'对照两种测量误差界。',readingFocusZh:'对照两种测量误差界。'}}:{}),
   signalZh:'比较不同设定下的误差界。',venue:'Fixture Journal',publishedAt:'2026-10-01',url:paper.url,
   doi:paper.id==='issue-extra-2'?'10.1364/PRJ.601824':undefined,queries:[]})),currentStates:[],
  coverage:{bounded:false,capturedCount:7,candidateCount:7,reviewCount:7}};
 const history={...issue,snapshotId:'earlier-reading-list'};
 const archive={currentId:issue.snapshotId,changes:null,editions:[issue,history].map(item=>({id:item.snapshotId,publishedAt:item.capturedAt,trigger:'manual'}))};
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>
  route.fulfill({json:{archive,brief:new URL(route.request().url()).searchParams.get('editionId')?history:issue}}));
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('evidence'),route=>{
  const url=new URL(route.request().url());
  const edition=[issue,history].find(item=>url.searchParams.get('snapshotId')===item.snapshotId);
  expect(edition).toBeTruthy();
  return route.fulfill({json:{brief:{...edition,records:edition.records.map(record=>({...record,canonicalId:record.paperId,abstractText:edition===issue?'本期保存的论文摘要依据':'旧期保存的论文摘要依据'}))}}});
 });
 const priorTitle='之前保存的未读推荐';
 const citationLabel='引用了关注论文《Continuous entanglement distribution over deployed fibre with round-trip timing and correlated phase stabilization》';
 const citedByLabel='被关注论文《Independent verification of cavity coupling》引用';
 const noImageTitle='没有配图的未读推荐';
 await page.route(url=>url.pathname==='/api/library-thumbnail',async route=>{
  const query=new URL(route.request().url()).searchParams;
  if(query.has('coverId')){
   if(beforeCover===undefined&&query.getAll('coverId').includes(first.id)){
    beforeCover=await page.getByRole('img',{name:savedFigure.caption,exact:true}).count();
   }
   const covers={[first.id]:savedFigure,[papers[1].id]:secondFigure,
    'earlier-unread':{...savedFigure,url:priorCover,originalUrl:priorCover+'&variant=pdf'}};
   return route.fulfill({json:{covers:Object.fromEntries(query.getAll('coverId').flatMap(id=>covers[id]?[[id,covers[id]]]:[]))}});
  }
  if(query.has('variant')){
   if(query.get('paperId')===first.id)await fullImage.promise;
   return route.fulfill({path:'public/brief-demo/fitzke-star-qkd-figure-1.png',contentType:'image/png'});
  }
  return route.fulfill({path:'public/brief-demo/thumbs/fitzke-star-qkd-figure-1.webp',contentType:'image/webp'});
 });
 await page.route(url=>url.pathname==='/api/paper-figure',route=>{
  const query=new URL(route.request().url()).searchParams;
  const id=query.get('paperId');
  if(query.has('thumbnail')&&(id===first.id||id==='earlier-unread')){
   coverLookups.push(id);
   return route.abort();
  }
  const figure=id==='earlier-unread'?{url:'/brief-demo/prj-601824-figure-1.png',label:'1',caption:'芯片与实验装置',
   credit:'Wang et al.',sourceUrl:'https://doi.org/10.1364/PRJ.601824',version:'published'}:null;
  return route.fulfill({json:{status:figure?'available':'source_only',figure,sourceUrl:'https://doi.org/10.1364/PRJ.601824'}});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const response=await route.fetch({maxRetries:1}),body=await response.json();
  const prior={...body.monitor.historyPapers[0],id:'earlier-unread',title:priorTitle,qualityStage:'recommended',readingStatus:'unread',
   feedback:null,userState:'unseen',doi:null,url:first.url,whyReadZh:'先核对实验的基准设置。',
   discoveryOrigin:{kind:'route_network',trackId:'network-track',trackTitleZh:'量子通信与纠缠分发',trackTitleEn:'Quantum communication and entanglement distribution'},
   discoverySources:[{key:'citation',labelZh:citationLabel,labelEn:'Cites a monitored paper'},
    {key:'citation',labelZh:citedByLabel,labelEn:'Referenced by a monitored paper'},
    {key:'database',labelZh:'学术数据库检索',labelEn:'Scholarly database search'}],
   verificationStatus:'verified',verificationCoverageScore:91};
  const withoutImage={...prior,id:'earlier-unread-no-image',title:noImageTitle};
  const dailyBrief={date:'2026-10-19',updatedAt:'2026-10-19',status:'ready',isCurrent:false,model:'fixture',
   headlineZh:'旧简报标题',overviewZh:'旧简报内容',signalsZh:[],signalsEn:[],readingPlanZh:[],readingPlanEn:[],
   paperIds:[first.id,prior.id],metrics:{}};
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,status:'ready',lastRunAt:new Date().toISOString(),qualityQueue:null,scanJob:null,
   dailyBrief,historyPapers:[prior,withoutImage,...body.monitor.historyPapers],
   notifications:[{id:'alert-one',kind:'must_read',createdAt:'2026-10-21T08:00:00Z',titleZh:'一篇论文值得优先读',
    bodyZh:'这篇论文直接关联当前问题。',actionView:'today',readAt:null}]}}});
 });
 // Set the test workspace without opening and immediately abandoning a
 // library view and its unrelated network calls.
 const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
 expect(session.status()).toBe(302);
 await page.goto('/#today?space=acceptance-library',{waitUntil:'domcontentloaded'});
 const feature=page.getByRole('region',{name:'本期主推',exact:true});
 const recommendations=page.getByRole('region',{name:'更多推荐',exact:true});
 const remainder=recommendations.getByRole('region',{name:'本期其他入选',exact:true});
 const unread=recommendations.getByRole('region',{name:'其他未读推荐',exact:true});
 await expect(recommendations.getByRole('heading',{name:'更多推荐',exact:true})).toHaveCount(0);
 await expect(remainder.getByRole('heading',{name:'本期其他入选',level:2})).toBeVisible();
 await expect(unread.getByRole('heading',{name:'其他未读推荐',level:2})).toBeVisible();
 await expect(feature.getByRole('article')).toHaveCount(3);
 const main=page.locator('main.pi-today-home');
 const header=main.locator('.pi-home-heading');
 await expect(header.getByRole('heading',{name:'今日快报',level:1})).toBeVisible();
 await expect(header.locator('time')).toHaveAttribute('datetime',issue.capturedAt);
 await expect(editionTrigger(header)).toBeVisible();
 await expect(main.getByRole('heading',{name:'Pi 研究快报',exact:true})).toHaveCount(0);
 await expect(header.getByRole('link',{name:/更多推荐/})).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 expect((await feature.boundingBox()).y-(await header.boundingBox()).y).toBeLessThan(230);
 const story=feature.getByRole('article').first();
 const cover=story.getByRole('img',{name:'已保存的快报主图'});
 try{
  await expect(cover).toHaveAttribute('src',savedCover);
  expect(beforeCover).toBe(0);
  await expect(story.getByRole('button',{name:first.title,exact:true})).toBeEnabled();
  await expect.poll(()=>cover.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  await expect(header.getByRole('link',{name:/更多推荐/})).toBeEnabled();
 }finally{fullImage.resolve()}
 await expect(cover).toHaveAttribute('src',savedFigure.originalUrl);
 await expect.poll(()=>cover.evaluate(img=>img.naturalWidth)).toBe(800);
 const secondary=feature.getByRole('img',{name:secondFigure.caption,exact:true});
 await expect(secondary).toHaveAttribute('loading','lazy');
 await secondary.scrollIntoViewIfNeeded();
 await expect(secondary).toHaveAttribute('src',secondFigure.originalUrl);
 await expect.poll(()=>secondary.evaluate(img=>img.naturalWidth)).toBe(800);
 await expect(story.getByRole('button',{name:'阅读提示',exact:true})).toHaveCount(0);
 const evidence=story.locator('.pi-bulletin-finding-header').getByRole('button',{name:'摘要依据',exact:true});
 await expect(feature.getByRole('article').nth(1).locator('.pi-bulletin-copy').getByRole('button',{name:'摘要依据',exact:true})).toBeVisible();
 await expect(evidence).toHaveAttribute('aria-expanded','false');
 await evidence.click();
 const excerpt=story.locator('.pi-bulletin-finding').getByRole('region',{name:/^摘要依据：/});
 await expect(excerpt.getByText('本期保存的论文摘要依据',{exact:true})).toBeVisible();
 await expect(excerpt).toBeFocused();
 await evidence.click();
 await expect(excerpt).toHaveCount(0);
 await expect(remainder.getByRole('listitem')).toHaveCount(4);
 await expect(remainder.getByText('Fixture Journal · 2026').first()).toBeVisible();
 await expect(unread.getByRole('button',{name:priorTitle,exact:true})).toBeVisible();
 await expect(unread.getByRole('button',{name:last.title,exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:/更多推荐 · \d+ 篇/}).click();
 await expect(recommendations).toBeFocused();
 await expect(remainder.getByRole('heading',{name:'本期其他入选',exact:true})).toBeInViewport();
 const thumbnail=(row)=>row.locator('.pi-figure-thumbnail > button');
 const selectedRow=remainder.getByRole('listitem').filter({hasText:'入选论文 4'});
 const unreadRow=unread.getByRole('article').filter({hasText:priorTitle});
 const sources=unreadRow.locator('.pi-recommendation-sources');
 const summary=sources.locator(':scope > summary');
 await expect(summary).toContainText('来源与评审');
 await expect(summary.getByText('已核验',{exact:true})).toBeVisible();
 await expect(sources.getByText(citationLabel,{exact:true})).toBeHidden();
 await summary.press('Enter');
 await expect(sources).toHaveAttribute('open','');
 await expect(summary.getByText('已核验',{exact:true})).toBeHidden();
 await expect(sources.locator('dt')).toHaveText(['发现来源','引用关系','内容核验']);
 await expect(sources.getByText('量子通信与纠缠分发',{exact:true})).toBeVisible();
 await expect(sources.getByText('学术数据库检索',{exact:true})).toBeVisible();
 await expect(sources.getByText(citationLabel,{exact:true})).toBeVisible();
 await expect(sources.getByText(citedByLabel,{exact:true})).toBeVisible();
 await expect(sources.getByText('关键表述证据覆盖 91%',{exact:true})).toBeVisible();
 expect(await sources.locator('dd').evaluateAll(items=>items.every(item=>item.scrollWidth<=item.clientWidth+1))).toBe(true);
 const citationWidth=await sources.locator('dd').nth(1).evaluate(node=>node.clientWidth);
 const paperWidth=await unreadRow.evaluate(node=>node.clientWidth);
 expect(citationWidth/paperWidth).toBeGreaterThan(page.viewportSize().width<600?.85:.70);
 await summary.press('Enter');
 await expect(sources.getByText(citationLabel,{exact:true})).toBeHidden();
 await expect(unreadRow.locator('img')).toHaveAttribute('src',priorCover);
 await expect(unreadRow.locator('img')).toHaveAttribute('loading','lazy');
 for(const row of [selectedRow,unreadRow]){
  await thumbnail(row).scrollIntoViewIfNeeded();
  const image=thumbnail(row).locator('img');
  await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
  await thumbnail(row).click();
  const dialog=page.getByRole('dialog',{name:'原文图 1',exact:true});
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('期刊正式版');
  const sourceLabel=row===selectedRow?'查看 PDF 原页':'查看原论文图注';
  await expect(dialog.getByRole('link',{name:sourceLabel})).toHaveAttribute('href',/https:\/\//);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
 }
 const noImage=remainder.getByRole('listitem').filter({hasText:'入选论文 5'});
 await expect(noImage.locator('.pi-figure-thumbnail,.pi-paper-figure-state')).toHaveCount(0);
 const unreadTitleWithImage=unread.getByRole('button',{name:priorTitle,exact:true});
 const unreadTitleWithoutImage=unread.getByRole('button',{name:noImageTitle,exact:true});
 await expect(unread.getByRole('button',{name:/阅读与笔记/})).toHaveCount(0);
 await expect(unreadTitleWithoutImage).toBeVisible();
 expect((await unreadTitleWithImage.boundingBox()).x).toBeCloseTo((await unreadTitleWithoutImage.boundingBox()).x);
 for(const [title,id] of [[priorTitle,'earlier-unread'],[noImageTitle,'earlier-unread-no-image']]){
  await unread.getByRole('button',{name:title,exact:true}).press('Enter');
  await expect(page).toHaveURL(new RegExp('#paper/'+id+'\\?'));
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await page.goBack();
  await expect(unread.getByRole('button',{name:title,exact:true})).toBeVisible();
 }
 await expect(page.getByText('本期选文依据',{exact:true})).toHaveCount(0);
 await expect(page.getByText(/简报记录与已读参考|检索线索|查看检索文献库/)).toHaveCount(0);
 await expect(main.getByRole('link',{name:'阅读记录',exact:true})).toHaveCount(0);
 await expect(page.locator('.pi-today-legacy-brief,#today-reminders')).toHaveCount(0);
 await page.getByRole('button',{name:/^待处理研究提醒/}).click();
 await expect(page).toHaveURL(/panel=records/);
 await expect(page.getByRole('heading',{name:'研究提醒',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'一篇论文值得优先读',exact:true})).toBeVisible();
 await expect(feature).toHaveCount(0);
 await page.goBack();
 await expect(feature).toBeVisible();
 await remainder.getByRole('button',{name:last.title,exact:true}).click();
 await expect(page).toHaveURL(/#paper\//);
 await page.goBack();
 await expect(remainder.getByRole('button',{name:last.title,exact:true})).toBeVisible();
 const trigger=editionTrigger(page);
 await trigger.press('Enter');
 const list=editionList(page);
 await expect(list).toBeVisible();
 const bounds=await list.boundingBox();
 expect(bounds.x).toBeGreaterThanOrEqual(0);
 expect(bounds.x+bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
 await expect(editionOption(page,'')).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(trigger).toBeFocused();
 await expect(list).toHaveCount(0);
 await trigger.click();
 await header.getByRole('heading',{name:'今日快报',exact:true}).click();
 await expect(list).toHaveCount(0);
 await trigger.press('ArrowDown');
 await page.keyboard.press('ArrowDown');
 await expect(editionOption(page,history.snapshotId)).toBeFocused();
 await page.keyboard.press('Enter');
 await expect(remainder.getByRole('listitem')).toHaveCount(4);
 await expect(unread).toHaveCount(0);
 await header.getByRole('link',{name:'发现进度',exact:true}).click();
 await expect(page).toHaveURL(/panel=discovery/);
 await expect(page).toHaveURL(/edition=earlier-reading-list/);
 await page.getByText('本期选文依据',{exact:true}).click();
 await expect(page.getByText('旧期保存的论文摘要依据',{exact:true}).first()).toBeVisible();
 await page.getByRole('link',{name:'返回今日',exact:true}).click();
 await expect(page).toHaveURL(/edition=earlier-reading-list/);
 await expect(main.getByText('本期选文依据',{exact:true})).toHaveCount(0);
 await page.reload();
 await expect(cover).toHaveAttribute('src',savedFigure.originalUrl);
 await expect.poll(()=>cover.evaluate(img=>img.naturalWidth)).toBe(800);
 expect(coverLookups).toEqual([]);
 await page.unrouteAll({behavior:'wait'});
});

test('published paper status tracks feedback without replacing evidence or a later decision',async({page})=>{
 const first=sample.sources[0],last=sample.sources[1],initial={paperId:first.id,readingStatus:'unread',feedback:null,saved:false,recommended:true,snoozed:false};
 const papers=[first,{id:'brief-second',title:'Second in this issue'}, {id:'brief-third',title:'Third in this issue'},last];
 const reasons=papers.map((_,index)=>'当期入选理由 '+(index+1));
 const records=papers.map((p,index)=>({paperId:p.id,title:p.title,selected:true,signalZh:reasons[index],url:first.url,queries:[]}));
 const issue={snapshotId:'feedback-issue',capturedAt:'2026-10-21T08:00:00Z',job:{id:'published-job',trigger:'manual'},
  scope:{problemId:null},summary:{briefDate:'2026-10-21'},records,
  coverage:{bounded:false,capturedCount:4,candidateCount:4,reviewCount:4}};
 const archive={currentId:issue.snapshotId,changes:null,editions:[{id:issue.snapshotId,publishedAt:issue.capturedAt,trigger:'manual'}]};
 const state={...initial,feedback:'not_relevant'},updates=[],writes=[];
 let hold,conflicting=false;
 await page.route('**/api/task-brief*',async route=>{
  const currentStates=[{...initial,paperId:last.id,readingStatus:'cited'},{...state},
   {...initial,paperId:papers[2].id,readingStatus:'mastered',feedback:'not_relevant'},
   {...initial,paperId:papers[1].id,snoozed:true}];
  if(hold)await hold.promise;
  return route.fulfill({json:{brief:{...issue,currentStates},archive}});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()!=='GET'){writes.push('scan');return route.abort()}
  const response=await route.fetch(),result=await response.json();
  return route.fulfill({response,json:{...result,monitor:{...result.monitor,status:'ready',lastRunAt:issue.capturedAt,qualityQueue:null,scanJob:null,
   automation:{...result.monitor.automation,userEnabled:false,dailySearchEnabled:false,paused:true,pauseReason:'user_paused'}}}});
 });
 await page.route('**/api/feedback',route=>{
  const b=route.request().postDataJSON();
  if(['open','shown','detail_dwell','engaged_view'].includes(b.kind))return route.fulfill({json:{ok:true}});
  updates.push(b);
  const clash=conflicting&&!b.value;
  if(clash){state.feedback='not_relevant';state.saved=true}
  else state.feedback=b.value?'relevant':null;
  const paperState={feedback:state.feedback,saved:Number(state.saved),readingStatus:'unread',snoozedUntil:null};
  return route.fulfill({status:clash?409:200,json:{ok:!clash,paperState,...(clash?{code:'feedback_changed'}:{})}});
 });
 try{
  await page.goto('/__acceptance/start');await page.goto('/#today?space=acceptance-library');
  const top=page.locator('.pi-bulletin-paper'),main=top.first(),status=main.locator('.pi-bulletin-role');
  const tail=page.locator('.pi-bulletin-more .pi-recommendation-row').first();
  const check=async()=>{
   await expect(top).toHaveCount(3);
   for(const [i,p] of papers.entries()){
    const item=i===3?tail:top.nth(i);
    await expect(item).toContainText(p.title);
    await expect(item).toContainText(reasons[i]);
   }
   await expect(top.nth(1).locator('.pi-bulletin-role')).toContainText('已推迟阅读');
   await expect(top.nth(2).locator('.pi-bulletin-role')).toContainText('已掌握');
   await expect(tail.locator('.pi-bulletin-more-meta')).toContainText('已引用');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  };
  await check();
  await expect(status).toContainText('已反馈排除');await expect(status).not.toContainText('建议先读');
  for(const changed of [false,true]){
   conflicting=changed;
   await main.getByRole('heading').first().getByRole('button').click();
   const actions=page.locator('.v2-paper-more-actions');
   await actions.locator('summary').click();
   await actions.getByRole('button',{name:'标记与我相关',exact:true}).click();
   await page.getByRole('dialog',{name:'反馈原因'}).getByRole('button',{name:/方法值得借鉴/}).click();
   const receipt=page.locator('.pi-feedback-receipt');
   await receipt.getByRole('button',{name:'撤回判断'}).click();
   await expect(receipt).toHaveCount(0);
   if(changed){
    await expect(page.getByText(/已保留最新判断/)).toBeVisible();
    await expect(page.locator('.pi-paper-bookmark')).toHaveAttribute('aria-pressed','true');
   }
   expect(updates.at(-1)).toMatchObject({spaceId:'acceptance-library',paperId:first.id,kind:'relevant',value:false,withdrawal:{reasonCode:'method_fit',note:''}});
   hold=Promise.withResolvers();
   await page.getByRole('button',{name:/^← 返回今日$/}).click({timeout:10000});
   await check();
   if(changed)await expect(status).toContainText('已反馈排除 · 已收藏');
   else await expect(main).not.toContainText(/已反馈排除|已标记相关|已收藏/);
   hold.resolve();hold=null;
  }
  expect(updates).toHaveLength(4);expect(writes).toEqual([]);
 }finally{hold?.resolve();await page.unrouteAll({behavior:'wait'})}
});

test('two browsers reconcile the latest issue on focus and keep a pinned issue unchanged',async({browser,baseURL})=>{
 const first=await browser.newPage({baseURL}),second=await browser.newPage({baseURL});
 try{
  const editions=sample.sources.slice(0,2).map((paper,index)=>{
   const id='shared-edition-'+index,capturedAt='2026-10-2'+index+'T08:00:00Z';
   return {snapshotId:id,capturedAt,job:{trigger:'manual'},scope:{problemId:null},summary:{briefDate:capturedAt.slice(0,10)},
    records:[{paperId:paper.id,title:paper.title,selected:true,signalZh:'冻结的推荐理由',url:paper.url,queries:[]}],currentStates:[],
    coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}};
  });
  let latest=editions[0];
  const scans=[];
  for(const page of [first,second]){
   await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
    if(route.request().method()!=='GET')return route.abort();
    const response=await route.fetch();
    const body=await response.json();
    return route.fulfill({response,json:{...body,monitor:{...body.monitor,status:'ready',lastRunAt:new Date().toISOString(),qualityQueue:null,scanJob:null}}});
   });
   await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>{
    const id=new URL(route.request().url()).searchParams.get('editionId');
    return route.fulfill({json:{brief:id?editions.find(item=>item.snapshotId===id):latest,archive:{
     currentId:latest.snapshotId,changes:null,editions:editions.slice(0,latest===editions[0]?1:2).reverse().map(item=>({id:item.snapshotId,publishedAt:item.capturedAt,trigger:'manual'})),
    }}});
   });
   page.on('request',request=>{if(request.method()==='POST'&&new URL(request.url()).pathname==='/api/monitor')scans.push(request.postDataJSON())});
   await page.goto('/__acceptance/start');
   await page.goto('/#today?space=acceptance-library');
   await expect(page.getByRole('region',{name:'本期主推',exact:true})).toContainText(sample.sources[0].title);
  }
  latest=editions[1];
  const focus=async page=>{await page.bringToFront();await page.evaluate(()=>window.dispatchEvent(new Event('focus')))};
  await focus(first);
  await expect(first.getByRole('region',{name:'本期主推',exact:true})).toContainText(sample.sources[1].title);
  await focus(second);
  await expect(second.getByRole('region',{name:'本期主推',exact:true})).toContainText(sample.sources[1].title);
  await editionTrigger(first).click();
  await editionOption(first,editions[0].snapshotId).click();
  await focus(first);
  await expect(first.getByRole('region',{name:'本期主推',exact:true})).toContainText(sample.sources[0].title);
  await expect(first).toHaveURL(/edition=shared-edition-0/);
  expect(scans).toEqual([]);
 }finally{
  await Promise.all([first.unrouteAll({behavior:'wait'}),second.unrouteAll({behavior:'wait'})]);
  await Promise.all([first.close(),second.close()]);
 }
});

test('Today scans once on entry, continues review and archives separate same-day manual scans',async({page})=>{
 const [first,second]=sample.sources;
 const issue=(source,id,day)=>({snapshotId:id,capturedAt:`2026-10-${day}T08:00:00Z`,job:{trigger:'manual'},scope:{problemId:null},
  summary:{briefDate:`2026-10-${day}`,overviewZh:'从保存的摘要证据选择论文。',overviewEn:''},records:[{paperId:source.id,title:source.title,selected:true,
   signalZh:'冻结的入选理由',url:source.url,authors:source.authors,queries:[],abstractText:''}],currentStates:[],
  coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}});
 const original=issue(first,'edition-first','20');
 const todayClock=new Date().toISOString();
 const automatic={...issue(second,'edition-auto','21'),capturedAt:todayClock,job:{trigger:'visit'}};
 const next={...issue(first,'edition-next','21'),capturedAt:todayClock};
 let current=original,scans=[],lastRunAt=null,queuePending=false;
 const queue=()=>({pendingCount:queuePending?1:0, verificationCount:0,retryCount:0,awaitingAbstractCount:0});
 await page.route(url=>url.pathname==='/api/spaces',async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const saved=await route.fetch();
  return route.fulfill({response:saved,json:{...await saved.json(),modelConfigured:true,model:'deepseek-flash'}});
 });
 await page.route(url=>url.pathname==='/api/model-settings',route=>route.fulfill({json:{configured:true,model:'deepseek-flash'}}));
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>{
  const id=new URL(route.request().url()).searchParams.get('editionId');
  return route.fulfill({json:{brief:id===original.snapshotId?original:current,archive:{
   currentId:current.snapshotId,
   editions:(current===original?[original]:current===automatic?[automatic,original]:[next,automatic,original]).map(item=>({id:item.snapshotId,date:item.summary.briefDate,publishedAt:item.capturedAt,trigger:item.job.trigger})),
   changes:current===next&&id!==original.snapshotId?{added:1,removed:1}:null,
  }}});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  const saved=await page.request.get('/api/monitor?spaceId=acceptance-library');
  const body=await saved.json();
  const status=()=>({ ...body.monitor,status:'ready',scanJob:null,automationDeferred:false,
   analysisBudget:{available:true,backgroundAvailable:true},lastRunAt,nextRunAt:todayClock,qualityQueue:queue() });
  if(route.request().method()!=='POST')return route.fulfill({json:{...body,monitor:status()}});
  const start=route.request().postDataJSON();
  scans.push(start);
  if(start.dailyVisit&&!lastRunAt){
   current=automatic;
   lastRunAt=todayClock;
   queuePending=true;
  }else if(start.dailyVisit){
   queuePending=false;
  }else{
   current=next;
   lastRunAt=new Date(Date.parse(todayClock)+1000).toISOString();
  }
  return route.fulfill({json:{...body,monitor:status()}});
 });
 const today='/#today?space=acceptance-library';
 const featured=page.getByRole('region',{name:'本期主推',exact:true});
 await page.goto('/__acceptance/start');
 await page.goto(today);
 await expect(featured).toContainText(second.title);
 await page.reload();
 await expect(featured).toContainText(second.title);
 await expect.poll(()=>scans.length).toBe(2);
 expect(scans.map(({trigger,dailyVisit})=>({trigger,dailyVisit}))).toEqual([{trigger:'visit',dailyVisit:true},{trigger:'visit',dailyVisit:true}]);
 await page.goto('/#library?space=acceptance-library');
 await page.goto(today);
 await expect(featured).toContainText(second.title);
 expect(scans).toHaveLength(2);
 await page.getByRole('button',{name:'扫描新文献',exact:true}).click();
 await expect(featured).toContainText(first.title);
 await expect(page.getByText('较上期新增 1 篇，移出 1 篇',{exact:false})).toBeVisible();
 expect(scans.at(-1)).toMatchObject({trigger:'manual',action:'start'});
 await editionTrigger(page).click();
 await expect(editionList(page).getByRole('button',{name:/自动扫描/})).toHaveCount(1);
 await editionOption(page,original.snapshotId).click();
 await expect(page).toHaveURL(/edition=edition-first/);
 await expect(featured).toContainText(first.title);
 await expect(featured.getByRole('button',{name:/阅读与笔记|查看摘要依据/})).toHaveCount(0);
 await featured.getByRole('heading').getByRole('button').click();
 await expect(page).toHaveURL(/#paper\//);
 await page.goBack();
 await expect(page).toHaveURL(/edition=edition-first/);
 await expect(featured).toContainText(first.title);
 await page.reload();
 await expect(featured).toContainText(first.title);
 expect(scans).toHaveLength(3);
 await page.unrouteAll({behavior:'wait'});
});

test('Today keeps the saved view stable during repeated automatic checks that start no work',async({page})=>{
 const now=new Date();
 let checks=0;
 let release;
 const hold=new Promise(resolve=>{release=resolve});
 await page.clock.install({time:now});
 await page.route(url=>url.pathname==='/api/spaces',async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const response=await route.fetch();
  return route.fulfill({response,json:{...await response.json(),modelConfigured:true,model:'deepseek-flash'}});
 });
 await page.route(url=>url.pathname==='/api/model-settings',route=>route.fulfill({json:{configured:true,model:'deepseek-flash'}}));
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  const body=await(await page.request.get('/api/monitor?spaceId=acceptance-library')).json();
  const monitor={...body.monitor,status:'ready',scanJob:null,automationDeferred:false,
   lastRunAt:now.toISOString(),nextRunAt:now.toISOString(),qualityQueue:{pendingCount:1},
   analysisBudget:{available:true,backgroundAvailable:true}};
  if(route.request().method()==='POST'){
   expect(route.request().postDataJSON()).toMatchObject({action:'start',trigger:'visit',dailyVisit:true});
   checks++;
   if(checks===1)await hold;
  }
  return route.fulfill({json:{...body,monitor}});
 });
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library');
  await expect.poll(()=>checks).toBe(1);
  const toolbar=page.locator('main.pi-today-home .pi-home-heading');
  const scan=toolbar.getByRole('button',{name:'扫描新文献',exact:true});
  await expect(scan).toBeVisible();
  await expect(scan).toBeDisabled();
  await expect(toolbar.getByRole('status')).toHaveCount(0);
  release();
  await expect(scan).toBeEnabled();
  await page.clock.fastForward(16_000);
  await expect.poll(()=>checks).toBe(2);
  await expect(toolbar.getByRole('status')).toHaveCount(0);
 }finally{
  release();
  await page.unrouteAll({behavior:'wait'});
 }
});

test('Today keeps the tools in place while discovery waits, runs, or needs recovery',async({page})=>{
 let scanState='ready';
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()!=='GET')return route.abort();
  const response=await route.fetch(),body=await response.json();
  const error=scanState==='error';
  const monitor={...body.monitor,status:scanState,lastRunAt:new Date().toISOString(),
   ...(error?{error:'deepseek_insufficient_balance',automation:{...body.monitor.automation,userEnabled:false,paused:true,pauseReason:'user_paused'}}:{}),
   leaseExpiresAt:new Date(Date.now()+120_000).toISOString(),
   scanJob:scanState==='ready'?null:{id:'quality-follow-up',status:scanState,checkpoint:error?'retry_pending':'verifying_recommendations',
    scanMode:'quality_queue',triggerSource:'visit',discoveredCount:218,reviewedCount:56,candidateCount:56,
    startedAt:new Date().toISOString(),progress:92}};
  return route.fulfill({response,json:{...body,monitor}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const toolbar=page.locator('main.pi-today-home .pi-home-heading');
 const tools=toolbar.getByRole('navigation',{name:'今日工具'});
 const geometry=()=>tools.locator('.pi-edition-trigger,.pi-today-tool').evaluateAll(elements=>elements.map(node=>{
  const {x,y,width,height}=node.getBoundingClientRect();
  return [x,y,width,height].map(Math.round);
 }));
 const discovery=tools.getByRole('link',{name:'发现进度',exact:true});
 const scan=tools.locator('.pi-today-scan-button');
 await expect(scan).toHaveAccessibleName('扫描新文献');
 await expect(discovery).toBeVisible();
 const before=await geometry();
 const idleHeight=(await toolbar.boundingBox()).height;
 expect(before).toHaveLength(6);
 scanState='deep_reviewing';
 await page.reload();
 const progress=toolbar.getByRole('status');
 await expect(progress).toHaveCount(1);
 await expect(toolbar.locator('.pi-today-scan-status')).toHaveCount(0);
 await expect(scan).toHaveAttribute('title','正在核对推荐依据 · 自动接续已有候选');
 await expect(scan).toHaveAccessibleDescription('正在核对推荐依据 · 自动接续已有候选');
 await expect(scan).toHaveAccessibleName('扫描进行中');
 await expect(scan).toBeDisabled();
  await expect(scan.locator('.pi-today-tool-caption')).toHaveText('进行中');
 expect(await geometry()).toEqual(before);
 expect((await toolbar.boundingBox()).height).toBe(idleHeight);
 await expect(toolbar.getByText(/218|每日首次/)).toHaveCount(0);
 const viewport=page.viewportSize();
 expect((await toolbar.boundingBox()).width).toBeLessThanOrEqual(viewport.width);
 scanState='error';
 await page.reload();
 await expect(progress).toHaveText('上次扫描因模型余额不足中断 · 自动搜索已关闭');
 await expect(toolbar.locator('.pi-today-scan-status')).toBeVisible();
 await expect(scan).toHaveAccessibleName('从断点继续');
 await expect(discovery).toHaveAttribute('href',/focus=recovery/);
  await expect(scan.locator('.pi-today-tool-caption')).toHaveText('继续');
 expect(await geometry()).toEqual(before);
 scanState='deep_reviewing';
 await page.reload();
 await expect(scan).toHaveAccessibleDescription('正在核对推荐依据 · 自动接续已有候选');
 await discovery.click();
 await expect(page).toHaveURL(/panel=discovery/);
 await expect(page.locator('.v2-scan-progress')).toContainText('218 条候选');
 await expect(page.locator('.v2-scan-progress')).toContainText('自动接续已有候选');
});

test('discovery resumes the same released checkpoint after an interrupted advance',async({page})=>{
 const jobId='saved-abstract-enrichment';
 const starts=[], advances=[];
 const today=new Date().toISOString(),startedAt=new Date(Date.now()-48*60_000).toISOString();
 let stage='enriching_abstracts';
 const savedJob=()=>({id:jobId,status:stage==='complete'?'ready':'deep_reviewing',checkpoint:stage,
  progress:stage==='complete'?100:76,currentSource:'正在为 8 篇高潜力论文补全摘要证据',startedAt,
  discoveredCount:25,reviewedCount:25,candidateCount:25,deepCompletedCount:0});
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  const body=await(await page.request.get('/api/monitor?spaceId=acceptance-library')).json();
  const state={...body.monitor,status:savedJob().status,scanJob:savedJob(),leaseExpiresAt:null,lastRunAt:today,
   qualityQueue:null,analysisBudget:{available:true,backgroundAvailable:true}};
  if(route.request().method()==='GET')return route.fulfill({json:{monitor:state}});
  const input=route.request().postDataJSON();
  if(input.action==='start'){
   starts.push(input);
   return route.fulfill({json:{monitor:{...state,leaseOwner:true,leaseToken:'fixture-owner',leaseGeneration:starts.length}}});
  }
  if(input.action==='advance'){
   advances.push(input);
   if(advances.length===1)return route.fulfill({status:504,contentType:'text/html',body:'Gateway timeout'});
   stage='complete';
   return route.fulfill({json:{monitor:{...state,status:'ready',scanJob:savedJob()}}});
  }
  return route.abort();
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library&panel=discovery');
 await expect.poll(()=>advances.length).toBe(2);
 expect(starts).toEqual(Array.from({length:2},()=>({spaceId:'acceptance-library',trigger:'visit',action:'start',jobId})));
 expect(advances.map(x=>[x.jobId,x.leaseGeneration])).toEqual([[jobId,1],[jobId,2]]);
 await expect(page.locator('.v2-scan-progress')).toHaveCount(0);
 await page.unrouteAll({behavior:'wait'});
});


test('Today retries the question independently and recovers after a connection returns',async({page})=>{
 let mode='transient',reads=0,initializations=0,spacesReads=0;
 await page.route('**/api/workspace-session',route=>++initializations===1?route.fulfill({status:503,body:'Busy'}):route.continue());
 await page.route('**/api/spaces',route=>++spacesReads===1?route.fulfill({status:503,body:'Busy'}):route.continue());
 await page.route('**/api/research-entry?*',route=>{
  reads++;
  if(mode==='offline')return route.abort('internetdisconnected');
  if(mode==='transient'&&reads===1)return route.fulfill({status:503,body:'Busy'});
  return route.fulfill({json:{goal:{id:'saved-goal',trackId:'test-track',question:'已保存的验收问题',status:'active',monitoringStatus:'active'},papers:[]}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const question=page.getByText('已保存的验收问题',{exact:true});
 const warning=page.getByText(/研究问题暂未载入/);
 await expect(question).toBeVisible();await expect(warning).toHaveCount(0);expect(initializations).toBeGreaterThan(1);expect(spacesReads).toBeGreaterThan(1);
 mode='offline';
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(warning).toBeVisible();await expect(question).toBeVisible();
 mode='healthy';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(warning).toHaveCount(0);await expect(question).toBeVisible();
});

test('Today labels distinguish scan from navigation without hiding or moving a tool on a small screen',async({page})=>{
 for(const locale of ['zh','en']){
  await page.goto('/demo?lang='+locale+'#today?space=demo-mathematics');
  const bar=page.locator('.pi-today-home .pi-home-heading');
  await expect(bar.locator('h1')).toHaveText(locale==='zh'?'今日快报':'Today’s brief');
  const captions=bar.locator('.pi-today-tool-caption');
  await expect(captions).toHaveText(locale==='zh'?['更多','进度','设置','分享','扫描']:['More','Progress','Settings','Share','Scan']);
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,390,690,820,1280]){
   await page.setViewportSize({width,height:800});
   const layout=await bar.evaluate(node=>{
    const tools=[...node.querySelectorAll('.pi-today-tool')];
    const boxes=tools.map(button=>button.getBoundingClientRect());
    const title=node.querySelector('h1').getBoundingClientRect();
    const edition=node.querySelector('.pi-edition-trigger').getBoundingClientRect();
    const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
    return {
     titleOverlaps:overlap(title,edition),horizontal:document.documentElement.scrollWidth-innerWidth,
     row:boxes.every(b=>Math.abs(b.top-boxes[0].top)<1&&!overlap(edition,b)),
     interactive:tools.every((t,i)=>{
       const r=boxes[i],label=t.querySelector('.pi-today-tool-caption').getBoundingClientRect();
       return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&label.width>0&&label.height>0&&
        label.left>=r.left-1&&label.right<=r.right+1&&label.bottom<=r.bottom+1&&label.top>=t.querySelector('svg').getBoundingClientRect().bottom-1;
     })
    };
   });
   expect(layout,locale+' '+width).toEqual({titleOverlaps:false,horizontal:0,row:true,interactive:true});
  }
 }
});

test('Today offers direct recovery for a model hold and only enables it after success',async({page})=>{
 let writes=0, restored=false;
 await page.route('**/api/workspace-session*',async route=>{
  const response=await route.fetch(),data=await response.json();
  return route.fulfill({response,json:{...data,mode:'account',linked:true,signedIn:true}});
 });
 await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
  if(route.request().method()==='PATCH'){
   expect(route.request().postDataJSON()).toEqual({spaceId:'acceptance-library',autoSearchEnabled:true});
   if(++writes===1)return route.fulfill({status:402,json:{code:'deepseek_insufficient_balance'}});
   restored=true;
  }
  if(!['PATCH','GET'].includes(route.request().method()))return route.abort();
  const response=await page.request.get('/api/monitor?spaceId=acceptance-library',{maxRetries:1}),data=await response.json();
  const monitor={...data.monitor,status:restored?'idle':'error',error:restored?null:'deepseek_insufficient_balance',scanJob:null,
   automation:{...data.monitor.automation,userEnabled:true,paused:!restored,pauseReason:restored?null:'model_unavailable'}};
  return route.fulfill({json:{monitor}});
 });
 try {
 await page.goto('/__acceptance/start');await page.goto('/#today?space=acceptance-library');
 const resume=page.getByRole('button',{name:'恢复自动搜索',exact:true});
 await expect(resume).toBeVisible();expect(writes).toBe(0);await resume.click();
 await expect(page.getByText(/后台模型余额仍不足/)).toBeVisible();await expect(resume).toBeEnabled();
 await resume.click();await expect(resume).toHaveCount(0);expect(writes).toBe(2);
 await page.reload();await expect(page.getByRole('button',{name:'扫描新文献',exact:true})).toBeVisible();await expect(resume).toHaveCount(0);
 } finally { await page.unrouteAll({behavior:'wait'}); }
});
