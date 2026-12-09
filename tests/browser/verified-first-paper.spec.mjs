import {test,expect} from '@playwright/test';

test('a visible latest edition receives another tab’s verified paper and hands off to its archive',async({page})=>{
  await page.goto('/__acceptance/start');
  const monitor=(await (await page.request.get('/api/monitor?spaceId=acceptance-library')).json()).monitor;
  const paper={id:'live-paper',title:'TESS mass measurement',whyZh:'径向速度验证',contributionZh:'测得行星质量'};
  const issue={snapshotId:'finished',capturedAt:'2026-12-09T01:00:00Z',job:{id:'scan',trigger:'manual'},
    scope:{problemId:null},summary:{briefDate:'2026-12-09'},records:[{paperId:paper.id,title:paper.title,selected:true,queries:[]}],
    currentStates:[],coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}};
  let phase='idle', polls=0, starts=0;
  await page.route('**/api/monitor*',route=>{
    if(route.request().method()==='POST') starts++;
    return route.fulfill({json:{monitor:{...monitor,status:'idle',scanJob:null,automation:{...monitor.automation,userEnabled:false}}}});
  });
  await page.route('**/api/task-brief?*',route=>{
    const url=new URL(route.request().url());
    if(url.searchParams.has('live')){
      polls++;
      return route.fulfill({json:{jobId:phase==='reading'?'scan':null,running:phase==='reading',
        lastRunAt:phase==='ready'?issue.capturedAt:null,papers:phase==='reading'?[paper]:[]}});
    }
    return route.fulfill({json:{brief:phase==='ready'?issue:null,archive:{editions:[],currentId:null,changes:null}}});
  });
  await page.goto('/#today?space=acceptance-library');
  await expect.poll(()=>polls).toBeGreaterThan(0);
  await expect(page.locator('.pi-bulletin-paper')).toHaveCount(0);
  phase='reading';
  const card=page.locator('.pi-bulletin-paper');
  // Keep the browser's real User Timing implementation and wait for its idle poll.
  await expect(card).toHaveCount(1,{timeout:40000});
  await expect(card.getByRole('button',{name:paper.title})).toBeVisible();
  await expect(card).toContainText('本轮已核验');
  await expect.poll(() => page.evaluate(() => performance.getEntriesByName('pi:first-verified-home:scan', 'mark').length)).toBe(1);
  phase='ready';
  await expect(card).not.toContainText('本轮已核验');
  await expect(card.getByRole('button',{name:paper.title})).toBeVisible();
  await expect(card).toHaveCount(1);
  expect(await page.evaluate(() => performance.getEntriesByName('pi:first-verified-home:scan', 'mark').length)).toBe(1);
  expect(starts).toBe(0);
});
