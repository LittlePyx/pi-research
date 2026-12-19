import {test,expect} from '@playwright/test';

test('a scan starting during a press leaves the tracked question actionable',async({page})=>{
  await page.goto('/__acceptance/start');
  const spaceId=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  const question='Which boundary conditions are required by the finite-blocklength result?';
  // Isolate this pointer timing test from saved and removed goals in the shared space.
  const goal={id:'press-goal',trackId:'press-track',question,scope:question,status:'active',monitoringStatus:'active'};
  await page.route(url=>url.pathname==='/api/research-entry',route=>{
    expect(route.request().method()).toBe('GET');
    return route.fulfill({json:{goal,papers:[]}});
  });
  const body=await(await page.request.get('/api/monitor?spaceId='+spaceId)).json();
  const monitor={...body.monitor,status:'ready',scanJob:null,lastRunAt:null,nextRunAt:new Date().toISOString(),
    automation:{...body.monitor.automation,userEnabled:true,dailySearchEnabled:true,pauseReason:null},
    automationDeferred:false,analysisBudget:{available:true,backgroundAvailable:true}};
  const hold=Promise.withResolvers();
  let pending=false,running=false;
  await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
    if(route.request().method()==='POST'){
      const input=route.request().postDataJSON();
      expect(input).toMatchObject({action:'start',trigger:'visit',dailyVisit:true});
      pending=true;
      await hold.promise;
      running=true;
    }
    return route.fulfill({json:{...body,monitor:running?{...monitor,status:'scanning',alreadyRunning:true}:monitor}});
  });
  const card=page.locator('.pi-today-question');
  const add=card.getByRole('button',{name:'提出另一个问题',exact:true});
  try{
    await page.goto('/#today?space='+spaceId+'&panel=home');
    await expect(card.getByText(question,{exact:true})).toBeVisible();
    await expect.poll(()=>pending).toBe(true);
    await add.scrollIntoViewIfNeeded();
    await add.hover();
    const rect=await add.boundingBox();
    await page.mouse.down();
    hold.resolve();
    await expect(page.locator('.pi-review-result')).toContainText('首篇通过核验后会自动显示');
    const next=await add.boundingBox();
    await page.mouse.up();
    expect(Math.abs(next.y-rect.y)).toBeLessThan(3);
    await expect(card.getByRole('textbox',{name:'你想弄清什么问题？',exact:true})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(add).toBeFocused();
    await expect(card.getByText(question,{exact:true})).toBeVisible();
  } finally {
    hold.resolve();
  }
});

test('a newer scan phase does not replace the workspace with a render error',async({page})=>{
  await page.clock.install();
  await page.goto('/__acceptance/start');
  const data=await(await page.request.get('/api/monitor?spaceId=acceptance-library')).json();
  let starts=0;
  await page.route(url=>url.pathname==='/api/monitor'&&!url.searchParams.has('paperId'),async route=>{
    if(route.request().method()!=='GET'){starts++;return route.abort()}
    return route.fulfill({json:{...data,monitor:{...data.monitor,status:'new_provider_phase',scanJob:null,alreadyRunning:true,
      automation:{...data.monitor.automation,userEnabled:true,dailySearchEnabled:true,pauseReason:null},
      analysisBudget:{available:true,backgroundAvailable:true},automationDeferred:false}}});
  });
  await page.goto('/#today?space=acceptance-library&panel=home');
  await expect(page.locator('.pi-review-result')).toContainText('扫描状态无法识别，请刷新页面查看进度');
  await expect(page.locator('.pi-review-result').getByRole('button',{name:/查看发现进度/})).toBeVisible();
  await page.clock.fastForward(17_000);
  await expect(page.locator('.pi-review-result')).toContainText('扫描状态无法识别，请刷新页面查看进度');
  expect(starts).toBe(0);
});
