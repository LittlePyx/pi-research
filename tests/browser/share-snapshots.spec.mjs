import {expectCenteredDialog} from './assert-centered-dialog.mjs';
import {test,expect} from '@playwright/test';

test('shares a historical edition in order and opens it in a new visitor session',async({page,browser,baseURL})=>{
  const starts=[];
  await page.route(url=>url.pathname==='/api/monitor',route=>{
    if(route.request().method()!=='POST')return route.continue();
    starts.push(route.request().method());
    return route.abort();
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-share');
  const header=page.locator('main.pi-today-home .pi-home-heading');
  const selector=header.getByRole('button',{name:/^快报期次 ·/});
  const share=header.getByRole('button',{name:'分享本期'});
  await expect(share).toBeEnabled();
  await expect(header.getByRole('button',{name:'扫描新文献'})).toBeVisible();
  expect(starts).toEqual([]);
  const slots=()=>header.locator('.pi-edition-trigger,.pi-today-tool').evaluateAll(nodes=>nodes.map(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    return [x,y,width,height].map(Math.round);
  }));
  const latestSlots=await slots();
  await selector.click();
  const choice=header.getByRole('list',{name:'快报期次',exact:true}).getByRole('button').last();
  const oldId=await choice.getAttribute('data-edition-id');
  await choice.click();
  await expect(page).toHaveURL(new RegExp('edition='+oldId));
  await expect(share).toBeVisible();
  await expect(header.getByRole('button',{name:'扫描新文献'})).toBeDisabled();
  expect(await slots()).toEqual(latestSlots);
  await share.click();
  const dialog=page.getByRole('dialog',{name:'分享这期快报'});
  await expectCenteredDialog(dialog);
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(dialog.getByRole('listitem').last()).toHaveText('快报论文 7');
  const viewport=page.viewportSize();
  await page.setViewportSize({...viewport,height:300});
  await expectCenteredDialog(dialog);
  await dialog.getByRole('button',{name:'生成公开链接'}).scrollIntoViewIfNeeded();
  await page.setViewportSize(viewport);
  await page.keyboard.press('Escape');
  await expect(share).toBeFocused();
  await share.click();
  await page.route('**/api/shares',async route=>{
    const response=await route.fetch();
    const snapshot=await response.json();
    await route.fulfill({response,json:{...snapshot,url:`https://internal-release.invalid/share/${snapshot.token}`}});
  });
  await expect(dialog.getByLabel('显示我的空间名称')).not.toBeChecked();
  await dialog.getByLabel('显示我的空间名称').check();
  const creation=page.waitForResponse(response=>response.url().endsWith('/api/shares') && response.request().method()==='POST' && !response.request().postDataJSON().preview);
  await dialog.getByRole('button',{name:'生成公开链接'}).click();
  const response=await creation;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toEqual({spaceId:'acceptance-share',kind:'daily',editionId:oldId,locale:'zh',showSpaceName:true,validDays:7,fingerprint:expect.stringMatching(/^[a-f0-9]{64}$/)});
  const {token}=await response.json();
  const url=new URL('/share/'+token,baseURL).href;
  await expect(dialog.getByLabel('公开快照链接')).toHaveValue(url);
  await expect(dialog.getByLabel('公开快照链接')).toBeFocused();
  await expectCenteredDialog(dialog);
  const preview=dialog.getByRole('link',{name:'打开访客预览'});
  await expect(preview).toHaveAttribute('href',url);
  await preview.click();
  await expect(page).toHaveURL(url);
  await expect(page.getByRole('heading',{level:1})).toHaveText('分享验收空间 · 研究快报');

  const visitor=await browser.newPage({baseURL,viewport:page.viewportSize()});
  try{
    const lookups=[];
    await visitor.route(url=>url.pathname==='/api/share-figure'&&url.searchParams.get('resolve')==='1'&&
      url.searchParams.get('paperId')==='acceptance-share-paper-3',route=>{
      lookups.push(Date.now());
      return lookups.length===1?route.fulfill({status:503,headers:{'Retry-After':'1'}}):route.continue();
    });
    await visitor.route(url=>url.hostname==='arxiv.org'&&url.pathname.endsWith('.png'),route=>route.fulfill({
      path:'public/brief-demo/thumbs/fitzke-star-qkd-figure-1.webp',contentType:'image/webp',
    }));
    expect((await visitor.request.post('/api/shares',{data:{spaceId:'acceptance-share',kind:'daily',editionId:oldId}})).status()).toBe(401);
    await visitor.goto(url);
    await expect(visitor.getByRole('heading',{level:1})).toHaveText('分享验收空间 · 研究快报');
    await expect(visitor.getByRole('article')).toHaveCount(7);
    await expect(visitor.getByRole('article').nth(2).getByRole('heading')).toHaveText('快报论文 3');
    await expect(visitor.getByRole('article').nth(2).getByRole('img')).toHaveCount(0);
    await expect(visitor.getByRole('article').first().getByRole('heading')).toHaveText('快报论文 1');
    await expect(visitor.getByRole('article').first().getByRole('link',{name:'查看论文原文'})).toHaveAttribute('href','https://example.test/shared/0');
    await expect(visitor.getByText('旧期快报保存的推荐理由',{exact:false})).toHaveCount(7);
    await expect(visitor.getByText(/最新一期的推荐理由|仅供空间查看的候选|工作区私有检索范围|内部评审描述/)).toHaveCount(0);
    const image=visitor.getByRole('article').first().getByRole('img',{name:'原文图 1',exact:true});
    await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
    await expect(image).toHaveAttribute('src',/\/brief-demo\/fitzke-star-qkd-figure-1\.png$/);
    const remote=visitor.getByRole('article').nth(1).locator('figure');
    await expect(remote.getByRole('img')).toHaveCount(8);
    await expect(remote.getByRole('link')).toHaveAttribute('href','https://arxiv.org/html/2606.09805v1#S1.F1');
    await remote.getByRole('img').first().scrollIntoViewIfNeeded();
    await expect.poll(()=>remote.getByRole('img').first().evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
    await expect(remote.locator('figcaption')).toContainText('预印本');
    const discovered=visitor.getByRole('article').nth(3).getByRole('img',{name:'原文图 1'});
    await expect(discovered).toHaveCount(1,{timeout:15000});
    expect(lookups.length).toBeGreaterThanOrEqual(2);
    expect(lookups.length).toBeLessThanOrEqual(3);
    expect(lookups[1]-lookups[0]).toBeGreaterThanOrEqual(990);
    await discovered.scrollIntoViewIfNeeded();
    await expect(discovered).toHaveAttribute('src','https://arxiv.org/html/9901.12345v1/setup.png');
    await expect.poll(()=>discovered.evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
    const cachedImage=visitor.getByRole('img',{name:'原文图 2'});
    await cachedImage.scrollIntoViewIfNeeded();
    await expect.poll(()=>cachedImage.evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
    const cachedUrl=await cachedImage.getAttribute('src');
    expect(cachedUrl).toContain('/api/share-figure?');
    const direct=await visitor.request.get(cachedUrl);
    expect(direct.status()).toBe(200);
    expect(direct.headers()['content-type']).toBe('image/webp');
    await expect(cachedImage.locator('..')).toHaveAttribute('href','https://example.test/figure/4');
    const otherPaper=new URL(cachedUrl,baseURL);
    otherPaper.searchParams.set('resolve','1');
    otherPaper.searchParams.set('paperId','acceptance-share-paper-7');
    expect((await visitor.request.get(otherPaper.href)).status()).toBe(404);
    otherPaper.searchParams.set('paperId','acceptance-share-paper-4');
    otherPaper.searchParams.set('token','invalid-share-token-not-a-match');
    expect((await visitor.request.get(otherPaper.href)).status()).toBe(404);
    expect(await visitor.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(visitor.viewportSize().width);
    await visitor.reload();
    await expect(visitor.getByRole('article')).toHaveCount(7);
    await visitor.goto('/share/legacy-share-format-regression');
    await expect(visitor.getByRole('heading',{level:1})).toHaveText('快报论文 1');
    await expect(visitor.getByText('旧版保存的速览')).toBeVisible();
    const archive=await (await page.request.get('/api/task-brief?spaceId=acceptance-share&archive=1')).json();
    const latestShare=await page.request.post('/api/shares',{data:{spaceId:'acceptance-share',kind:'daily',editionId:archive.archive.currentId}});
    expect(latestShare.status()).toBe(201);
    await visitor.goto((await latestShare.json()).url);
    await expect(visitor.locator('meta[property="og:image"]')).toHaveAttribute('content',/\/api\/share-figure\?/);
    await expect(visitor.getByRole('article').first().getByRole('img',{name:'原文图 2'})).toBeVisible();
  }finally{
    await visitor.close();
  }
});
