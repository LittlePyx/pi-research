import {test,expect} from '@playwright/test';

async function alerts(page,group=false) {
  const notice={id:'priority',kind:'must_read',priority:'high',createdAt:'2026-10-21T08:00:00Z',
    actionView:'today',titleZh:'优先阅读',bodyZh:'本期研究论文',readAt:null};
  const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
  expect(session.status()).toBe(302);
  await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
    if(route.request().method()!=='GET')return route.abort();
    const response=await route.fetch(),body=await response.json();
    const [p,...rest]=body.monitor.historyPapers;
    const paper={...p,qualityStage:'recommended',recommendationTier:'must_read',
      verificationStatus:'verified',readingStatus:'unread',feedback:null,userState:'unseen'};
    notice.entityId=paper.id;
    notice.bodyZh=paper.title;
    if (group) {
      rest[0]={...rest[0],qualityStage:"recommended",recommendationTier:"must_read",
        verificationStatus:"verified",readingStatus:"unread",feedback:null,userState:"unseen"};
      notice.paperIds=[paper.id,rest[0].id];
      notice.titleZh="优先阅读 · 2 篇";
    }
    return route.fulfill({response,json:{...body,monitor:{...body.monitor,
      status:'ready',qualityQueue:null,scanJob:null,historyPapers:[paper,...rest],
      notifications:[notice],unreadNotificationCount:1}}});
  });
  await page.route('**/api/task-brief*',r=>r.fulfill({json:{brief:null,archive:{editions:[]}}}));
  await page.route('**/api/paper-figure*',r=>r.fulfill({json:{status:'source_only'}}));
  await page.goto('/#today?space=acceptance-library&panel=records');
  const panel=page.getByRole('region',{name:'待处理提醒'});
  await expect(panel.getByRole('heading',{name:'1 条未读'})).toBeVisible();
  await expect(panel).toContainText(notice.bodyZh);
  return {panel,notice};
}

test('a failed bulk read retains the alert and a successful retry cannot insert stale alerts',async({page})=>{
  const {panel,notice}=await alerts(page);
  const wait=Promise.withResolvers();
  let attempts=0;
  await page.route('**/api/notifications',async r=>{
    expect(r.request().method()).toBe('PATCH');
    expect(r.request().postDataJSON()).toEqual({spaceId:'acceptance-library',readAll:true,notificationIds:[notice.id]});
    if(++attempts===1) {
      await wait.promise;
      return r.fulfill({status:503,json:{error:'Busy'}});
    }
    const seen={...notice,readAt:'2026-10-22T08:00:00Z'};
    const stale={...notice,id:'old',titleZh:'不应重新出现的旧提醒'};
    return r.fulfill({json:{notifications:[seen,stale],unreadCount:1}});
  });
  const read=panel.getByRole('button',{name:'全部标为已读'});
  try {
    await read.click();
    await expect(panel.getByRole('button',{name:'正在保存…'})).toBeDisabled();
    await expect(panel.getByRole('heading',{name:'1 条未读'})).toBeVisible();
  } finally {wait.resolve()}
  await expect(page.getByText('未能确认提醒已读，请稍后重试。',{exact:true})).toBeVisible();
  await expect(read).toBeEnabled();
  await read.click();
  await expect(panel.locator('li')).toHaveCount(0);
  await expect(panel).not.toContainText('不应重新出现的旧提醒');
  await expect(page.getByRole('button',{name:/^待处理研究提醒/})).toHaveCount(0);
  expect(attempts).toBe(2);
});

test('read first opens this paper before the acknowledgement and keeps it open on failure',async({page})=>{
  const {panel,notice}=await alerts(page);
  const wait=Promise.withResolvers();
  let writes=0;
  await page.route('**/api/notifications',async r=>{
    expect(r.request().method()).toBe('PATCH');
    expect(r.request().postDataJSON()).toEqual({spaceId:'acceptance-library',readAll:false,notificationId:notice.id});
    writes++;
    await wait.promise;
    return r.fulfill({status:503,json:{error:'Busy'}});
  });
  try{
    await panel.getByRole('button',{name:/开始阅读/}).click();
    await expect.poll(()=>writes).toBe(1);
    await expect.poll(()=>new URL(page.url()).hash.split('?')[0]).toBe('#paper/'+encodeURIComponent(notice.entityId));
    await expect(page.getByRole('heading',{name:notice.bodyZh,exact:true}).first()).toBeVisible();
  }finally{wait.resolve()}
  await expect(page.getByText('未能确认提醒已读，请稍后重试。',{exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:notice.bodyZh,exact:true}).first()).toBeVisible();
  expect(writes).toBe(1);
});

test('a second priority title is reachable and opening it does not mark the entire alert',async({page})=>{
  const {panel,notice}=await alerts(page,true);
  const other=panel.locator('.pi-alert-papers button').nth(1);
  await expect(other).toBeVisible();
  const title=await other.getAttribute('aria-label');
  let writes=0;
  await page.route('**/api/notifications',async route=>{
    writes++;
    expect(route.request().postDataJSON()).toEqual({spaceId:'acceptance-library',readAll:false,notificationId:notice.id});
    if(writes===1)return route.fulfill({status:503,json:{error:'busy'}});
    return route.fulfill({json:{notifications:[{...notice,readAt:'2026-10-22T08:00:00Z'}],unreadCount:0}});
  });
  await other.click();
  await expect.poll(()=>new URL(page.url()).hash.split('?')[0]).toBe('#paper/'+encodeURIComponent(notice.paperIds[1]));
  await expect(page.locator('.v2-paper-head h1')).toHaveText(title);
  await page.locator('.v2-paper-detail>.v2-back').click();
  await expect(panel).toContainText(title);
  await expect(panel).toContainText(notice.bodyZh);
  expect(writes).toBe(0);
  expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  const dismiss=panel.getByRole('button',{name:'标为已读',exact:true});
  await dismiss.click();
  await expect(page.getByText('未能确认提醒已读，请稍后重试。',{exact:true})).toBeVisible();
  await expect(other).toBeVisible();
  await dismiss.click();
  await expect(panel.getByText('暂无未读提醒')).toBeVisible();
  expect(writes).toBe(2);
});
