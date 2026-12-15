import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('journal page links the borrowed abstract and the verified quotation to the preprint',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:780});
  const paper=sample.sources[0],url='https://arxiv.org/abs/2501.00005';
  const quote='This text describes a more general estimate before review.';
  const abstractText=('Earlier version. '+quote+' ').repeat(5).trim();
  const criteria=[{label:'查验估计条件',citations:[{quote,sourceUrl:url}]}];
  await page.route(url=>url.pathname==='/api/paper-reading',route=>route.fulfill({
    json:{paper:{criteria,abstractText,abstractPreprintUrl:url},recovery:null}
  }));
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
  const abstract=page.locator('.pi-paper-abstract');
  await expect(abstract).toContainText(quote);
  await expect(abstract.getByRole('link',{name:/摘要出处 · arXiv 预印本/})).toHaveAttribute('href',url);
  const first=await abstract.locator('a').first().boundingBox();
  const body=await abstract.locator('p').filter({hasText:quote}).first().boundingBox();
  expect(first.y+first.height).toBeLessThanOrEqual(body.y+1);
  const nav=page.locator('nav.pi-paper-panel-navigation');
  await nav.getByRole('button',{name:'依据',exact:true}).click();
  const proof=page.locator('.pi-scope-citations');
  await proof.getByText('核对推荐条件',{exact:true}).click();
  await expect(proof.getByRole('link',{name:/预印本摘要/})).toHaveAttribute('href',url);
  await expect(proof).toContainText(quote);
  await expect(proof).not.toContainText('预印本正文');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});

test('the source tab reuses the open reading module but rechecks access to the saved evidence',async({page})=>{
  const paper=sample.sources[0];
  let reads=0;
  const verified='Only the second authorized response has this verified result.';
  const first='First view of a saved abstract. '.repeat(11);
  const wait=Promise.withResolvers();
  await page.route(url=>url.pathname==='/api/paper-reading',async route=>{
    if(route.request().method()!=='GET')return route.abort();
    const initial=++reads===1;
    if(!initial)await wait.promise;
    const summary={kind:'source-excerpt',en:verified,zh:verified,sourceUrl:'https://arxiv.org/abs/2501.00005',locatorZh:'出处链接',locatorEn:'Link'};
    await route.fulfill({json:{paper:{abstractText:first,...(initial?{}:{readingSummary:summary})},recovery:null}});
  });
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
  await expect(page.locator('.pi-paper-abstract')).toContainText('First view of a saved abstract.');
  await page.evaluate(()=>{
    window.loadingPlaceholders=[];
    new MutationObserver(rows=>{
      for(const row of rows)for(const n of row.addedNodes)
        if(n.nodeType===1&&n.matches('.pi-deferred-surface'))window.loadingPlaceholders.push(n.textContent);
    }).observe(document.body,{childList:true,subtree:true});
  });
  try {
    await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:'依据',exact:true}).click();
    await expect(page.locator('#pi-paper-citation-title')).toBeVisible();
    await expect(page.getByText('正在读取已保存的出处…')).toBeVisible();
    await expect(page.getByText(verified)).toHaveCount(0);
    expect(await page.evaluate(()=>window.loadingPlaceholders)).toEqual([]);
  } finally {wait.resolve()}
  await expect(page.locator('.pi-paper-evidence-section blockquote')).toHaveText(verified);
  await expect(page.getByRole('link',{name:/出处链接/})).toHaveAttribute('href','https://arxiv.org/abs/2501.00005');
  expect(reads).toBe(2);
});

test('a delayed quotation keeps the bibliographic disclosure under a pointer or tap',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:740});
  const paper=sample.sources[0];
  let reads=0;
  const verified='A statement from a test fixture. '.repeat(8).trim();
  const first='First view of a saved abstract. '.repeat(11);
  const wait=Promise.withResolvers();
  await page.route(url=>url.pathname==='/api/paper-reading',async route=>{
    if(route.request().method()!=='GET')return route.abort();
    const initial=++reads===1;
    if(!initial)await wait.promise;
    const summary={kind:'source-excerpt',en:verified,zh:verified,sourceUrl:'https://arxiv.org/abs/2501.00005',locatorZh:'出处链接',locatorEn:'Link'};
    await route.fulfill({json:{paper:{abstractText:first,...(initial?{}:{readingSummary:summary})},recovery:null}});
  });
  await page.request.get('/__acceptance/start',{maxRedirects:0});
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
  await expect(page.locator('.pi-paper-abstract')).toContainText('First view of a saved abstract.');
  const record=page.locator('.pi-paper-evidence-details'),control=record.locator('summary');
  await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:'依据',exact:true}).click();
  try {
    await expect(page.getByText('正在读取已保存的出处…')).toBeVisible();
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport();
    const box=await control.boundingBox(), x=box.x+box.width*.43,y=box.y+box.height/2;
    expect(await control.evaluate((el,{x,y})=>document.elementFromPoint(x,y)===el,{x,y})).toBeTruthy();
    if(!isMobile){await page.mouse.move(x,y);await page.mouse.down()}
    wait.resolve();
    await expect(page.locator('.pi-paper-evidence-section blockquote')).toHaveText(verified);
    const current=await control.boundingBox();
    const stable=await control.evaluate((el,{x,y})=>document.elementFromPoint(x,y)===el,{x,y});
    if(isMobile)await page.touchscreen.tap(x,y);else await page.mouse.up();
    expect(stable).toBeTruthy();
    expect(Math.abs(current.y-box.y)).toBeLessThanOrEqual(1);
    await expect(record).toHaveAttribute("open","");
    await expect(record.getByText('评审状态',{exact:true})).toBeVisible();
    expect(reads).toBe(2);
    await control.focus();await page.keyboard.press('Space');
    await expect(record).not.toHaveAttribute('open','');
    await page.keyboard.press('Enter');await expect(record).toHaveAttribute('open','');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  } finally {wait.resolve()}
});
