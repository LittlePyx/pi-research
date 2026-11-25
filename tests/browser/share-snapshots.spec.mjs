import {test,expect} from '@playwright/test';

test('shares a historical edition in order and opens it in a new visitor session',async({page,browser,baseURL})=>{
  await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='POST'?route.abort():route.continue());
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-share');
  const header=page.locator('main.pi-today-home .pi-home-heading');
  const selector=header.getByRole('button',{name:/^快报期次 ·/});
  const share=header.getByRole('button',{name:'分享本期'});
  await expect(share).toBeVisible();
  await expect(header.getByRole('button',{name:'扫描新文献'})).toBeVisible();
  await selector.click();
  const choice=header.getByRole('list',{name:'快报期次',exact:true}).getByRole('button').last();
  const oldId=await choice.getAttribute('data-edition-id');
  await choice.click();
  await expect(page).toHaveURL(new RegExp('edition='+oldId));
  await expect(share).toBeVisible();
  await expect(header.getByRole('button',{name:'扫描新文献'})).toHaveCount(0);
  await share.click();
  const dialog=page.getByRole('dialog',{name:'分享这期快报'});
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(dialog.getByRole('listitem').last()).toHaveText('快报论文 7');
  await page.keyboard.press('Escape');
  await expect(share).toBeFocused();
  await share.click();
  const creation=page.waitForResponse(response=>response.url().endsWith('/api/shares'));
  await dialog.getByRole('button',{name:'生成公开链接'}).click();
  const response=await creation;
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toEqual({spaceId:'acceptance-share',kind:'daily',editionId:oldId,locale:'zh'});
  const {url}=await response.json();
  await expect(dialog.getByLabel('公开快照链接')).toHaveValue(url);
  await expect(dialog.getByLabel('公开快照链接')).toBeFocused();
  await expect(dialog.getByRole('link',{name:'打开访客预览'})).toHaveAttribute('href',url);

  const visitor=await browser.newPage({baseURL,viewport:page.viewportSize()});
  try{
    expect((await visitor.request.post('/api/shares',{data:{spaceId:'acceptance-share',kind:'daily',editionId:oldId}})).status()).toBe(401);
    await visitor.goto(url);
    await expect(visitor.getByRole('heading',{level:1})).toHaveText('分享验收空间 · 研究快报');
    await expect(visitor.getByRole('article')).toHaveCount(7);
    await expect(visitor.getByRole('article').first().getByRole('heading')).toHaveText('快报论文 1');
    await expect(visitor.getByRole('article').first().getByRole('link',{name:'查看论文原文'})).toHaveAttribute('href','https://example.test/shared/0');
    await expect(visitor.getByText('旧期快报保存的推荐理由',{exact:false})).toHaveCount(7);
    await expect(visitor.getByText(/最新一期的推荐理由|仅供空间查看的候选|工作区私有检索范围|内部评审描述/)).toHaveCount(0);
    const image=visitor.getByRole('img',{name:'原文图 1'});
    await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(0);
    expect(await visitor.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(visitor.viewportSize().width);
    await visitor.reload();
    await expect(visitor.getByRole('article')).toHaveCount(7);
    await visitor.goto('/share/legacy-share-format-regression');
    await expect(visitor.getByRole('heading',{level:1})).toHaveText('快报论文 1');
    await expect(visitor.getByText('旧版保存的速览')).toBeVisible();
  }finally{
    await visitor.close();
  }
});
