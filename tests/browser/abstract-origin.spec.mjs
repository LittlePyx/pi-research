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
