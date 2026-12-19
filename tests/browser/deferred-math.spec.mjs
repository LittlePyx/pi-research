import {test, expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

const math=/\/math-rendering[^/]*\.js$/;
const paper=sample.sources[0];

test('a new workspace can open Add paper without a formula renderer', async ({page})=>{
  const files=[],creates=[];
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(math.test(path)||path.includes('/typeset-text-'))files.push(path);
    if(path==='/api/spaces'&&r.method()==='POST')creates.push(path);
  });
  await page.goto('/');
  await page.getByRole('textbox',{name:'空间名称'}).fill('空白对照');
  await page.getByRole('button',{name:'创建并进入空间',exact:true}).click();
  await page.locator('.pi-first-scan').getByRole('button',{name:'添加已有论文',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>!!document.activeElement?.closest('.pi-library-add'))).toBe(true);
  expect(creates).toHaveLength(1);
  expect(files).toEqual([]);
});

test('a public paper still sends math and accessible metadata without client scripts', async ({page})=>{
  const response=await page.request.get('/share/math-share-format-regression');
  expect(response.status()).toBe(200);
  const html=await response.text();
  expect(html).toMatch(/<msub>/);
  expect(html).toMatch(/<mfrac>/);
  expect(html).toMatch(/<meta[^>]*property="og:title"[^>]*content="Measured m₁"/);
});

for (const status of ['delayed','failed']) test('a '+status+' equation download never hides the original paper or reloads the workspace',async({page})=>{
  const held=Promise.withResolvers();
  const expression=String.raw`$z_{2} = \frac{1}{2}$`;
  const source='The measurement was repeated on a new sample. The reported ratio is '+expression+'. The angle bracket <em data-test-math>is literal</em> here. All measurements were made using the same procedure.';
  const failures=[],loads=[],mathFiles=[];
  page.on('pageerror',e=>failures.push(e.message));
  page.on('request',r=>{
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())loads.push(new URL(r.url()).pathname);
  });
  await page.route(url=>math.test(url.pathname),async r=>{
    mathFiles.push(new URL(r.request().url()).pathname);
    await held.promise;
    return status==='failed'?r.fulfill({status:503,body:'Unavailable',contentType:'text/plain'}):r.continue();
  });
  await page.route(url=>url.pathname==='/api/paper-reading',r=>r.fulfill({json:{paper:{abstractText:source}}}));
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  const region=page.locator('.pi-paper-abstract');
  try {
    await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library',{waitUntil:'domcontentloaded'});
    await expect(region).toContainText(expression);
    await expect(region).toContainText('The measurement was repeated');
    await expect(region.locator('em[data-test-math]')).toHaveCount(0);
    await expect(region.locator('math')).toHaveCount(0);
    await expect.poll(()=>mathFiles.length).toBe(1);
    await expect(page.locator('nav.pi-paper-panel-navigation')).toBeVisible();
  }finally{held.resolve()}
  if(status==='failed'){
    await expect(region.locator('[title*="公式排版暂不可用"]').first()).toBeVisible();
    await expect(region).toContainText(expression);
  }else{
    await expect(region.locator('.pi-math math')).toHaveCount(1);
    await expect(region.locator('math msub')).toHaveCount(1);
    await expect(region.locator('math mfrac')).toHaveCount(1);
    await expect(region.locator('.katex-html')).toHaveCount(1);
  }
  await expect(region).toContainText('All measurements were made');
  await expect(region.locator('em[data-test-math]')).toHaveCount(0);
  await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:'依据',exact:true}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  expect(mathFiles).toHaveLength(1);
  expect(loads).toHaveLength(1);
  expect(failures).toEqual([]);
});

for (const fault of [false,true]) test('typing a private note survives an outstanding math response (unavailable='+fault+')',async({page})=>{
  const request=Promise.withResolvers(),release=Promise.withResolvers();
  const text='这是未提交的核对意见。保留原有结论与范围。';
  const paths=[],loads=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
    if(r.isNavigationRequest()&&r.frame()===page.mainFrame())loads.push(new URL(r.url()).pathname);
    if(r.postData()?.includes(text)||r.url().includes(encodeURIComponent(text)))paths.push(r.method());
  });
  await page.route(url=>math.test(url.pathname),async r=>{
    request.resolve();
    await release.promise;
    return fault?r.fulfill({status:503,contentType:'text/plain',body:'Not available'}):r.continue();
  });
  const original='We report an illustrative measurement of the value $x_{1} = y^2$. The preceding labels in this independent example identify the observed variables. The result only covers this region.';
  await page.route(url=>url.pathname==='/api/paper-reading',r=>r.fulfill({json:{paper:{abstractText:original}}}));
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  const nav=page.locator('nav.pi-paper-panel-navigation');
  try{
    await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library',{waitUntil:'domcontentloaded'});
    await expect(page.locator('.pi-paper-abstract')).toContainText('$x_{1} = y^2$');
    await request.promise;
    await nav.getByRole('button',{name:'笔记',exact:true}).click();
    const note=page.locator('.pi-paper-reading-tools textarea');
    await note.fill(text);
    const input=await note.elementHandle();
    await input.evaluate(el=>{el.focus();el.setSelectionRange(2,6)});
    // A failed ES module may never emit a response event on Firefox.
    const completed=Promise.withResolvers();
    const onEnd=req=>{if(math.test(new URL(req.url()).pathname))completed.resolve(req)};
    page.on('requestfinished',onEnd);
    page.on('requestfailed',onEnd);
    release.resolve();
    const result=await completed.promise;
    page.off('requestfinished',onEnd);
    page.off('requestfailed',onEnd);
    if(result.failure())expect(fault).toBe(true);
    else expect((await result.response())?.status()).toBe(fault?503:200);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await expect(note).toHaveValue(text);
    await expect(note).toBeFocused();
    expect(await input.evaluate(el=>[el.isConnected,el.selectionStart,el.selectionEnd])).toEqual([true,2,6]);
    // Reading unmounts when the note is active. Check it again after
    // checking the live selection, then verify the same draft survived.
    await nav.getByRole('button',{name:'阅读',exact:true}).click();
    const article=page.locator('.pi-paper-abstract');
    if(fault){
      await expect(article.locator('[title*="公式排版暂不可用"]').first()).toBeAttached();
      await expect(article).toContainText('$x_{1} = y^2$');
    }else{
      await expect(article.locator('math msub')).toHaveCount(1);
      await expect(article.locator('math msup')).toHaveCount(1);
    }
    await nav.getByRole('button',{name:'笔记',exact:true}).click();
    await expect(note).toHaveValue(text);
    expect(loads).toHaveLength(1);
    expect(paths).toEqual([]);
    expect(errors).toEqual([]);
  }finally{release.resolve()}
});
