import {test,expect} from '@playwright/test';

async function exportFile(page,name,filename,touch=false) {
  const menu=page.locator('.v2-library-export');
  const activate=target=>touch?target.tap():target.click();
  if(!await menu.evaluate(node=>node.open))await activate(menu.locator('summary'));
  const [download]=await Promise.all([
    page.waitForEvent('download'),
    activate(menu.getByRole('button',{name,exact:true})),
  ]);
  expect(download.suggestedFilename()).toBe(filename);
  expect(await download.failure()).toBeNull();
  const chunks=[];
  for await(const chunk of await download.createReadStream())chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

test('a demo reader downloads the same DOI, year and author list shown by the library',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:740});
  const outbound=[];
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))outbound.push(r.method())});
  await page.goto('/demo?lang=zh#library?space=demo-mathematics');
  const bar=page.locator('.pi-library-search input');
  await bar.fill('https://doi.org/10.1007/s00039-021-00558-4');
  const list=page.locator('.pi-library-workspace');
  const paper=list.locator('[data-library-paper="chen-kls"]');
  await expect(paper).toBeVisible();
  await expect(list.locator('[data-library-paper]')).toHaveCount(1);
  await bar.fill('https://arxiv.org/pdf/2011.13661v2.pdf');
  await expect(paper).toBeVisible();
  const data=JSON.parse(await exportFile(page,'全库文献与笔记 · JSON','PiResearch.json',isMobile));
  expect(data.papers).toHaveLength(15);
  const b=await exportFile(page,'全部文献 · BibTeX','PiResearch.bib');
  const r=await exportFile(page,'全部文献 · RIS / Zotero','PiResearch.ris');
  expect(b.match(/^@/gm)).toHaveLength(15);
  expect(r.match(/^TY {2}- /gm)).toHaveLength(15);
  expect(b).toContain('doi = {10.1007/s00039-021-00558-4}');
  expect(r).toContain('AU  - Chen, Yuansi');
  expect(r).toContain('PY  - 2021');
  expect(r.match(/^TY {2}- MANSCPT/gm)).toHaveLength(3);
  expect(r.match(/^TY {2}- CONF/gm)).toHaveLength(1);
  expect(r.match(/^TY {2}- CHAP/gm)).toHaveLength(1);
  const withNote=data.papers.find(p=>p.readingNote?.length>8);
  expect(withNote).toBeTruthy();
  expect(b+r).not.toContain(withNote.readingNote);
  expect(outbound).toEqual([]);
  expect(await list.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
});

test('empty saved citation exports and unexpected HTML offer a retry without downloading a bogus file',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:720});
  const downloads=[];
  page.on('download',d=>downloads.push(d.suggestedFilename()));
  let attempt=0;
  await page.route(u=>u.pathname==='/api/library'&&u.searchParams.get('format')==='bibtex',route=>{
    if(++attempt===1)return route.fulfill({body:'',contentType:'application/x-bibtex'});
    if(attempt===2)return route.fulfill({body:'<html>Unexpected</html>',contentType:'text/html'});
    return route.fulfill({body:'@article{entry, title={Sample}}\n',contentType:'application/x-bibtex; charset=utf-8'});
  });
  await page.goto('/__acceptance/start');
  const menu=page.locator('.v2-library-export');
  await menu.locator('summary').click();
  const saved=menu.getByRole('button',{name:'收藏与阅读资料 · BibTeX',exact:true});
  await saved.click();
  await expect(menu.getByRole('status')).toContainText('还没有收藏');
  await saved.click();
  await expect(menu.getByRole('alert')).toContainText('导出未完成');
  expect(downloads).toEqual([]);
  const data=await exportFile(page,'收藏与阅读资料 · BibTeX','PiResearch-saved.bib');
  expect(data).toContain('Sample');
  expect(downloads).toEqual(['PiResearch-saved.bib']);
  await expect(menu.getByRole('alert')).toHaveCount(0);
  await expect(menu.getByRole('status')).toHaveCount(0);
  await expect(saved).toBeEnabled();
});
