import {test,expect} from '@playwright/test';
const space='acceptance-library';

async function openEmpty(page,metrics,windowInfo={}){
 await page.goto('/__acceptance/start');
 const {monitor}=await (await page.request.get('/api/monitor?spaceId='+space)).json();
 const brief={snapshotId:'empty-saved',job:{id:'empty',trigger:'manual'},capturedAt:'2026-12-10T01:00:00Z',
   ...(metrics.checkedQueries?{plan:{days:['observed temperature series'],months:['one-month-term'],years:['older-term']},
     searchWindows:[{horizon:'days',returned:0,examined:0,eligible:0,retained:0,failedQueries:0,...windowInfo}]}:{}),
   scope:{problemId:null},summary:{briefDate:'2026-12-10',metrics},records:[],currentStates:[],
   coverage:{bounded:false,capturedCount:0,candidateCount:0,reviewCount:0}};
 await page.route('**/api/monitor*',route=>route.fulfill({json:{monitor:{...monitor,status:'ready',scanJob:null,automation:{...monitor.automation,userEnabled:false}}}}));
 await page.route('**/api/task-brief?*',route=>route.fulfill({json:new URL(route.request().url()).searchParams.has('live')?
   {jobId:null,running:false,papers:[]}:{brief,archive:{currentId:brief.snapshotId,editions:[{id:brief.snapshotId,publishedAt:brief.capturedAt,trigger:'manual'}],changes:null}}}));
 await page.goto('/#today?space='+space);
 const result=page.locator('.pi-review-result');
 await expect(result).toBeVisible();
 await expect(result).not.toContainText('上一期');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBeTruthy();
 return result;
}
for(const destination of ['discovery','library']) test('a late question cannot move the pressed '+destination+' link in an empty edition',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const hold=Promise.withResolvers();
 const question='哪些信道条件能支持已发表的有限码长结论？';
 const goal={id:'late-entry',trackId:'late-track',question,scope:question,status:'active',monitoringStatus:'active'};
 await page.route(url=>url.pathname==='/api/research-entry',async r=>{
   expect(r.request().method()).toBe('GET');
   await hold.promise;
   await r.fulfill({json:{goal,papers:[]}});
 });
 const progress=destination==='discovery';
 const entry=page.locator('.pi-today-question');
 try {
   const result=await openEmpty(page,progress?
     {checkedQueries:7,failedQueries:4,screened:0,deepReviewed:0,checked:0,newCandidates:0,recommended:0}:
     {screened:2,deepReviewed:0,reviewed:2,checked:0});
   const button=result.getByRole('button',{name:progress?/发现进度/:/查看论文库/});
   await button.hover();
   const before=await button.boundingBox();
   await page.mouse.down();
   hold.resolve();
   await expect(entry.getByText(question,{exact:true})).toBeVisible();
   const after=await button.boundingBox();
   await page.mouse.up();
   expect(Math.max(Math.abs(before.x-after.x),Math.abs(before.y-after.y))).toBeLessThan(2);
   await expect(page).toHaveURL(progress?/panel=discovery/:/#library/);
 } finally {hold.resolve()}
});
test('first empty result distinguishes a source delay and opens progress',async({page})=>{
 const result=await openEmpty(page,{screened:0,deepReviewed:0,awaitingAbstract:2,delayedAbstract:1,checked:0});
 await expect(result).toContainText('2 篇待补摘要');
 await expect(result).toContainText('重试时间');
 await result.getByRole('button',{name:/发现进度/}).click();
 await expect(page).toHaveURL(/panel=discovery/);
});
test('a partially completed search explains coverage and gives direct access to retained candidates',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const result=await openEmpty(page,{screened:41,deepReviewed:0,checked:0,delayedPassages:2,checkedQueries:35,failedQueries:30});
 await expect(result).toContainText('35 条来源查询中有 30 条未完成');
 await expect(result).not.toContainText('证据不足');
 await expect(result).toContainText('初筛 41 篇 · 深评 0 篇 · 核验 0 篇');
 expect(await result.evaluate(x=>x.scrollWidth<=x.clientWidth+1)).toBe(true);
 await result.getByRole('button',{name:/查看论文库/}).click();
 await expect(page).toHaveURL(/#library/);
});

test('a completed first screen with no full review links to candidates',async({page})=>{
 const result=await openEmpty(page,{screened:2,deepReviewed:0,reviewed:2,checked:0});
 await expect(result).toContainText('初筛 2 篇 · 深评 0 篇 · 核验 0 篇');
 await result.getByRole('button',{name:/论文库/}).click();
 await expect(page).toHaveURL(/#library/);
});

test('a completed search with no records explains where to inspect the actual queries',async({page})=>{
 const result=await openEmpty(page,{screened:0,deepReviewed:0,checked:0,checkedQueries:31,failedQueries:0,
   admissionExamined:0,scanned:0,newCandidates:0,recommended:0});
 await expect(result).toContainText('没有可供初筛的论文');
 await expect(result).toContainText('31 次来源查询');
 await expect(result).toContainText('检索词');
 await result.getByRole('button',{name:/发现进度/}).click();
 await expect(page).toHaveURL(/panel=discovery/);
 const panel=page.locator('details.pi-task-brief-evidence');
 await expect(panel).toHaveAttribute('open','');
 await expect(panel).toContainText('返回 0 · 合并后检查 0 · 符合范围 0 · 保留候选 0');
 await expect(panel.getByText('observed temperature series',{exact:true})).toBeVisible();
 await expect(panel).not.toContainText('older-term');
 await expect(panel).not.toContainText('one-month-term');
 await expect.poll(()=>panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
});

test('a partial window names only the affected providers and keeps the screening rule visible',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const counts={completed:0,limited:0,timedOut:0,quota:0,incomplete:0};
 const sources=[
   {...counts,source:'Crossref',completed:2},
   {...counts,source:'arXiv',completed:1,timedOut:1},
   {...counts,source:'Europe PMC',unavailable:1},
   {...counts,source:'Semantic Scholar',limited:1,quota:1},
 ];
 const result=await openEmpty(page,{checkedQueries:7,failedQueries:4,admissionExamined:0,scanned:0,
   screened:0,deepReviewed:0,checked:0,newCandidates:0,recommended:0},{failedQueries:4,sources});
 await expect(result).toContainText('7 条来源查询中有 4 条未完成');
 await result.getByRole('button',{name:/发现进度/}).click();
 const panel=page.locator('details.pi-task-brief-evidence');
 await expect(panel).toHaveAttribute('open','');
 await expect(panel).toContainText('查询完成 · Crossref 2');
 await expect(panel).toContainText('Europe PMC 完成 0/1，1 条因服务暂不可用而未完成');
 await expect(panel).toContainText('arXiv 完成 1/2，1 条超时');
 await expect(panel).toContainText('Semantic Scholar 完成 0/2，1 条限流，1 条受当日书目查询额度限制');
 await expect(panel).toContainText('已返回的论文仍按原条件评审');
 await expect(panel).not.toContainText('OpenAlex');
 await expect.poll(()=>panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
});
