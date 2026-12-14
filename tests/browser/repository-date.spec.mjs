import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

const paper=sample.sources[0];
const doi='10.36227/techrxiv.21090100.v1';
const source='https://doi.org/'+doi;

for(const legacy of [false,true])test('a repository DOI never labels the paper as a journal article '+(legacy?'in an older record':'without edition fields'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:740});
  const update=x=>x?.id===paper.id?{...x,venue:'TechRxiv',title:'A research report in a repository',
    doi,journalDoi:legacy?doi:null,journalPublishedOnline:null,journalPublishedAt:legacy?'2022-09-15':null,
    url:source,publishedAt:'2022-09-15',preprintUrl:null,preprintPublishedAt:null}:x;
  await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
    const response=await route.fetch(),body=await response.json();
    return route.fulfill({response,json:{...body,paper:update(body.paper),monitor:{...body.monitor,
      papers:body.monitor.papers?.map(update),historyPapers:body.monitor.historyPapers?.map(update)}}});
  });
  await page.route(url=>url.pathname==='/api/publication-versions',route=>route.fulfill({status:503}));
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
  await expect(page.getByRole('heading',{name:'A research report in a repository',exact:true})).toBeVisible();
  const link=page.locator('a.v2-original-link');
  await expect(link).toHaveAttribute('href',source);
  await expect(link).toHaveText('预印本 · DOI');
  await expect(page.locator('.pi-paper-date')).toContainText('预印本');
  await page.getByRole('navigation',{name:'论文内容'}).getByRole('button',{name:'依据',exact:true}).click();
  const info=page.locator('.pi-paper-evidence-details');
  await info.locator('summary').click();
  await expect(info.getByText('预印本提交',{exact:true})).toBeVisible();
  await expect(info.getByText('正式版日期',{exact:true})).toHaveCount(0);
  await expect(info.getByText('2022年9月15日',{exact:true})).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});
