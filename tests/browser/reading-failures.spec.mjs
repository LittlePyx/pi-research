import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('reader distinguishes abstract, preprint and archived journal sources on the evidence tab',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:780});
 const paper=sample.sources[0];
 const journal='https://pmc.ncbi.nlm.nih.gov/articles/PMC123456/#Sec2';
 const preprint='https://arxiv.org/html/2404.12345#S1';
 const quote='All test instruments were calibrated at each field site before measurements.';
 const criteria=[{label:'查验实验数据和校准条件',citations:[{quote:'We report an experimental comparison.'},
   {quote,context:'In the field, '+quote,sourceUrl:journal},{quote:'with probability at least',context:'The experiment succeeds with probability at least \\(1-\\delta\\).',sourceUrl:preprint}]}];
 await page.route(url=>url.pathname==='/api/paper-reading',route=>route.fulfill({json:{paper:{criteria,abstractText:quote}}}));
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const nav=page.locator('nav.pi-paper-panel-navigation');
 await nav.getByRole('button',{name:'依据',exact:true}).click();
 const proof=page.locator('.pi-scope-citations');
 await proof.getByText('核对推荐条件',{exact:true}).click();
 await expect(proof.getByText('摘要',{exact:true})).toBeVisible();
 await expect(proof.getByRole('link',{name:/期刊正文 · PMC/})).toHaveAttribute('href',journal);
 await expect(proof.getByRole('link',{name:/预印本正文/})).toHaveAttribute('href',preprint);
 await expect(proof.getByRole('link',{name:/CC BY 4.0/})).toHaveAttribute('href','https://creativecommons.org/licenses/by/4.0/');
 await expect(proof).toContainText(quote);
 await expect(proof.locator('mark')).toHaveText(quote);
 await expect(proof.locator('.katex').first()).toBeVisible();
 const lastLink=proof.getByRole('link').last();
 await lastLink.scrollIntoViewIfNeeded();
 await expect(lastLink).toBeInViewport({ratio:.95});
 expect(await proof.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
});

test('model timeout keeps the saved issuer and permits a manual verification without changing the key',async({page})=>{
 const probes=[];
 await page.route(url=>url.pathname==='/api/spaces',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,json:{...await response.json(),modelConfigured:true,provider:'bailian-cn',model:'deepseek-v4.1-flash',modelCredentialSource:'browser'}});
 });
 await page.route(url=>url.pathname==='/api/model-settings',route=>{
  const url=new URL(route.request().url());
  probes.push([route.request().method(),url.searchParams.get('reuse')]);
  return probes.length===1?route.fulfill({status:504,json:{error:'deepseek_timeout',phase:'chat'}}):
   route.fulfill({json:{configured:true,provider:'bailian-cn',source:'browser',model:'deepseek-v4.1-flash'}});
 });
 await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='POST'?route.abort():route.continue());
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const menu=page.getByRole('button',{name:'Menu',exact:true});
 await expect(menu.or(page.locator('.v2-sidebar')).first()).toBeAttached();
 if(await menu.isVisible())await menu.click();
 const trigger=page.locator('.v2-sidebar').getByRole('button',{name:'打开 AI 模型设置',exact:true});
 await expect(trigger).toContainText('检测超时');
 await trigger.click();
 const dialog=page.locator('[data-pi-dialog="model"]');
 await expect(dialog.getByRole('combobox')).toHaveValue('bailian-cn');
 await expect(dialog).toContainText('检测超时');
 await expect(dialog).not.toContainText('认证失败');
 await expect(dialog.locator('#pi-model-key')).toHaveValue('');
 await dialog.getByRole('button',{name:'检测已保存连接'}).click();
 await expect(dialog.locator('.pi-model-connection')).toContainText('已验证');
 expect(probes).toEqual([['GET','1'],['GET',null]]);
});

test('a failed batch cover and a failed image lookup do not block reading the verified paper',async({page})=>{
 const paper=sample.sources[0];
 const issue={snapshotId:'no-cover',capturedAt:'2026-12-11T01:20:00Z',job:{id:'book',trigger:'manual'},
  scope:{problemId:null},summary:{briefDate:'2026-12-11'},records:[{paperId:paper.id,title:paper.title,doi:'10.9999/example',url:'https://doi.org/10.9999/example',selected:true,
   review:{contributionZh:'用户可以在等待配图时直接读到这段结论。',whyReadZh:'用来检验检索条件。'},queries:[]}],
  currentStates:[],coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}};
 let failures=0;
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>route.fulfill({json:{brief:issue,archive:{editions:[],currentId:issue.snapshotId,changes:null}}}));
 await page.route(url=>url.pathname==='/api/library-thumbnail'&&url.searchParams.has('coverId'),route=>{
  failures++;return route.fulfill({status:500,body:'unavailable'});
 });
 await page.route(url=>url.pathname==='/api/paper-figure',route=>route.fulfill({status:503,json:{error:'temporarily_unavailable'}}));
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const lead=page.locator('.pi-bulletin-paper').first();
 await expect(lead.getByRole('button',{name:paper.title})).toBeVisible();
 await expect.poll(()=>failures).toBeGreaterThan(0);
 await expect(lead).toContainText('读到这段结论');
 await lead.getByRole('button',{name:paper.title}).click();
 await expect(page.locator('.v2-paper-head h1')).toHaveText(paper.title);
 expect(errors).toEqual([]);
});
