import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('a confirmed paper link loads public reading code while its own record is pending',async({page})=>{
 const paper=sample.sources[0];
 const held=Promise.withResolvers();
 const started=Promise.withResolvers();
 let chunks=0,focus=0,reading=0;
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  focus++;started.resolve();
  await held.promise;
  await route.continue().catch(()=>{});
 });
 await page.route(url=>url.pathname.includes('/paper-reading-content-')&&url.pathname.endsWith('.js'),route=>{
  chunks++;
  return route.continue();
 });
 page.on('request',request=>{if(new URL(request.url()).pathname==='/api/paper-reading')reading++});
 try{
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today',{waitUntil:'commit'});
  await started.promise;
  await expect.poll(()=>chunks,{timeout:3200}).toBe(1);
  expect(reading).toBe(0);
  await expect(page.locator('.v2-paper-head h1')).toHaveCount(0);
 }finally{held.resolve()}
 await expect(page.locator('.v2-paper-head h1')).toContainText('Finite-blocklength');
 await expect.poll(()=>reading).toBe(1);
 expect({chunks,focus}).toEqual({chunks:1,focus:1});
});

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
  probes.push([route.request().method(),url.searchParams.get('verify')]);
  return probes.length===1?route.fulfill({status:504,json:{error:'deepseek_timeout',phase:'chat'}}):
   route.fulfill({json:{configured:true,provider:'bailian-cn',source:'browser',model:'deepseek-v4.1-flash'}});
 });
 await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='POST'?route.abort():route.continue());
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const menu=page.getByRole('button',{name:'菜单',exact:true});
 await expect(menu.or(page.locator('.v2-sidebar')).first()).toBeAttached();
 if(await menu.isVisible())await menu.click();
 const trigger=page.locator('.v2-sidebar').getByRole('button',{name:'打开 AI 模型设置',exact:true});
 await expect(trigger).toContainText('已配置');
 expect(probes).toEqual([]);
 await trigger.click();
 const dialog=page.locator('[data-pi-dialog="model"]');
 await expect(dialog.getByRole('combobox')).toHaveValue('bailian-cn');
 await expect(dialog.locator('.pi-model-connection')).toHaveText('已配置');
 await dialog.getByRole('button',{name:'检测已保存连接'}).click();
 await expect(dialog).toContainText('检测超时');
 await expect(dialog).not.toContainText('认证失败');
 await expect(dialog.locator('#pi-model-key')).toHaveValue('');
 await dialog.getByRole('button',{name:'检测已保存连接'}).click();
 await expect(dialog.locator('.pi-model-connection')).toContainText('已验证');
 expect(probes).toEqual([['GET','1'],['GET','1']]);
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

test('a damaged legacy abstract can be retried without mislabeling its source',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:720});
 const paper=sample.sources[0],source='https://arxiv.org/abs/2301.12345';
 const fragment='We evaluate rates in a finite alphabet. '.repeat(12)+'For a channel $W$, the theorem requires $R';
 let attempts=0;
 await page.route(url=>url.pathname==='/api/paper-reading',route=>{
   if(route.request().method()==='POST' && ++attempts===1)
     return route.fulfill({json:{paper:{abstractText:fragment},recovery:{status:'source_error',source_url:'',retry_at:0,
       attempted_json:JSON.stringify([{source:'datacite',outcome:'truncated'},{source:'arxiv',outcome:'timeout'}])}}});
   const ready=attempts>1;
   return route.fulfill({json:{paper:{abstractText:fragment+(ready?'<C$. Under this condition the conclusion is valid.':'')},
     recovery:{status:'found',retry_at:0,source_url:ready?source:''}}});
 });
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const region=page.locator('.pi-paper-abstract');
 await expect(region).toContainText('这段摘要可能被截断');
 await expect(region).toContainText('arXiv：请求超时');
 await expect(region.getByRole('heading',{name:/待核对/})).toBeVisible();
 await region.getByRole('button',{name:'重试读取'}).click();
 const link=region.getByRole('link',{name:/arXiv 预印本/});
 await expect(link).toHaveAttribute('href',source);
 await expect(region).toContainText('the conclusion is valid.');
 await expect(region).not.toContainText('暂不用于评审');
 await expect(region.getByRole('button',{name:'重试读取'})).toHaveCount(0);
 expect(await region.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 const formula=region.locator('.pi-math').last();
 await expect(formula.locator('.katex')).toHaveCount(1);
 await page.evaluate(()=>document.fonts.ready);
 expect(await formula.evaluate(el=>el.getClientRects().length)).toBe(1);
 expect(attempts).toBe(2);
});
test("a question shows one copy of a sentence with all its verified phrases and a separate source for each paper version",async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:780});
 const paper=sample.sources[0];
 const context="The first measurement was recorded before an independent second measurement.";
 const sourceUrl="https://arxiv.org/html/2404.12345#S1";
 const criteria=[{label:"两次独立测量",forQuestion:true,citations:[
   {quote:"second measurement",context,sourceUrl},
   {quote:"first measurement",context,sourceUrl},
   {quote:"first measurement",context},
 ]}];
 await page.route(url=>url.pathname==="/api/paper-reading",route=>route.fulfill({json:{paper:{abstractText:context,criteria}}}));
 await page.request.get("/__acceptance/start",{maxRedirects:0});
 await page.goto("/#paper/"+paper.id+"?space=acceptance-library&from=library");
 await page.locator("nav.pi-paper-panel-navigation").getByRole("button",{name:"依据",exact:true}).click();
 const proof=page.locator(".pi-scope-citations");
 await proof.getByText("核对推荐条件",{exact:true}).click();
 const question=proof.locator('[data-question-evidence="true"]');
 await expect(question.locator("dt")).toContainText("研究问题 · 两次独立测量");
 await expect(question.locator("q")).toHaveText([context,context]);
 await expect(question.locator("dd a")).toHaveAttribute("href",sourceUrl);
 await expect(question.locator("q").first().locator("mark")).toHaveText(["first measurement","second measurement"]);
 await expect(question.locator("q").last().locator("mark")).toHaveText("first measurement");
 expect(await proof.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});

async function showCriteria(page,criteria,en=false) {
 const paper=sample.sources[0];
 if(en)await page.addInitScript(()=>localStorage.setItem('pi-locale','en'));
 await page.route(url=>url.pathname==='/api/paper-reading',route=>route.fulfill({json:{paper:{abstractText:first.context,criteria}}}));
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await page.locator('nav.pi-paper-panel-navigation').getByRole('button',{name:en?'Evidence':'依据',exact:true}).click();
 const proof=page.locator('.pi-scope-citations');
 await proof.getByText(en?'Check selection criteria':'核对推荐条件',{exact:true}).click();
 await page.evaluate(()=>document.fonts.ready);
 return proof;
}
const first={quote:'size estimate',context:'We give a size estimate for finite graphs.',sourceUrl:'https://arxiv.org/abs/2404.12345'};
const second={quote:'two passes',context:'We use two passes over the stream.',sourceUrl:'https://arxiv.org/html/2404.12345#S2'};
for(const en of [false,true])test('matching abstract citations share the DOI record without a full text label '+en,async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const paper={quote:first.quote,context:first.context,recordDoi:'10.1234/work'};
 const evidence=[paper,{quote:'a second estimate',recordDoi:'10.1234/work'}];
 const proof=await showCriteria(page,[{label:'Methods',citations:evidence},{label:'Limits',forQuestion:true,citations:evidence}],en);
 await expect(proof.locator('dt')).toHaveCount(2);
 await expect(proof.locator('q')).toHaveCount(2);
 const evidencePanel=page.locator('section[aria-labelledby="pi-paper-citation-title"]');
 await expect(evidencePanel).not.toContainText(/暂无可定位|No located source excerpt/);
 await expect(evidencePanel).toContainText(en?'Source passages are grouped by selection criterion.':'下方按推荐条件列出原句。');
 const links=proof.getByRole('link',{name:en?/Abstract · DOI/:/摘要 · DOI/});
 await expect(links).toHaveCount(2);
 for(const link of await links.all()){
  await expect(link).toHaveAttribute('href','https://doi.org/10.1234/work');
  await expect(link).toHaveAttribute('rel','noreferrer');
  await link.click({trial:true});
  const size=await link.boundingBox();
  expect(size.height).toBeGreaterThanOrEqual(isMobile?44:24);
  expect(size.width).toBeGreaterThanOrEqual(44);
  expect(await link.evaluate(a=>{
    const r=a.getBoundingClientRect(),q=a.parentElement.querySelector('q');
    return !!q&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('a')===a&&
      ![...q.getClientRects()].some(s=>s.top<r.bottom-1&&s.bottom>r.top+1&&s.left<r.right&&s.right>r.left);
  })).toBe(true);
 }
 await expect(proof).not.toContainText(/预印本|正文|Preprint|PMC/);
 expect(await proof.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});

test('an uncertain abstract and a confirmed publication record cannot be grouped',async({page})=>{
 const quote=first.quote;
 const proof=await showCriteria(page,[
  {label:'Methods',citations:[{quote,recordDoi:'10.1234/work'}]},
  {label:'Limits',forQuestion:true,citations:[{quote}]}
 ]);
 await expect(proof.locator('q')).toHaveCount(2);
 await expect(proof.locator('a')).toHaveCount(1);
 await expect(proof.locator('[data-question-evidence] a')).toHaveCount(0);
});

test('shared source evidence keeps both criteria, each original text and each link',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:640});
 const proof=await showCriteria(page,[
   {label:'Methods',citations:[first,second]},
   {label:'Pass count',forQuestion:true,citations:[first,second]},
 ],true);
 await expect(proof.locator('dl > div')).toHaveCount(1);
 const group=proof.locator('[data-question-evidence="true"]');
 await expect(group.locator('dt')).toHaveText(['Research question · Pass count','Research scope · Methods']);
 await expect(group.locator('dt[data-space-evidence]')).toHaveCount(1);
 await expect(group.locator('q')).toHaveText([first.context,second.context]);
 await expect(group.locator('mark')).toHaveText([first.quote,second.quote]);
 const links=group.locator('dd a');
 await expect(links).toHaveCount(2);
 if(isMobile){
  for(const el of [proof.locator('summary'),links.first(),links.last()]){
   await el.click({trial:true});
   expect((await el.boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
 }
 await expect(links.first()).toHaveAttribute('href',first.sourceUrl);
 await expect(links.last()).toHaveAttribute('href',second.sourceUrl);
 await links.last().click({trial:true});
 expect(await proof.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});
test('each criterion retains its own excerpts for partially shared, unlocated and distinct passages',async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:640});
 const missing={quote:'two passes'};
 const rows=[[first,second],[first],[first,{...second,sourceUrl:second.sourceUrl+'b'}],
   [first,{...second,context:'The earlier method required two passes.'}],
   [first,{...second,quote:'stream'}],[second,first],[missing],[missing],[first,second]];
 const proof=await showCriteria(page,rows.map((citations,i)=>({
   label:'条件 '+(i+1),forQuestion:!i||i===6||i===8,citations,
 })));
 const groups=proof.locator('dl > div');
 await expect(groups).toHaveCount(rows.length);
 for(const [i,refs] of rows.entries()){
   const row=groups.nth(i);
   await expect(row.locator('dt')).toHaveCount(1);
   await expect(row.locator('dt')).toContainText('条件 '+(i+1));
   await expect(row.locator('q')).toHaveText(refs.map(ref=>ref.context||ref.quote));
   expect(await row.locator('dd a').evaluateAll(links=>links.map(link=>link.href))).toEqual(refs.map(ref=>ref.sourceUrl).filter(Boolean));
 }
 await groups.last().locator('dd a').last().click({trial:true});
 expect(await proof.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});

for(const en of [false,true])test('one pair of sources stays readable for a question and consecutive scope checks '+en,async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:640});
 const rows=[
   {label:'Observation',forQuestion:true,citations:[first,second]},
   {label:'Method',citations:[first,second]},
   {label:'Measurement',citations:[{...first},{...second}]},
   {label:'Different order',citations:[second,first]},
   {label:'Other source',citations:[first,{...second,sourceUrl:second.sourceUrl+'b'}]},
   {label:'Later check',citations:[first,second]},
 ];
 const proof=await showCriteria(page,rows,en);
 const groups=proof.locator('dl > div');
 await expect(proof.locator('dt')).toHaveCount(6);
 await expect(groups).toHaveCount(4);
 const group=groups.first();
 await expect(group).toHaveAttribute('data-question-evidence','true');
 const q=en?'Research question · ':'研究问题 · ', s=en?'Research scope · ':'研究方向 · ';
 await expect(group.locator('dt')).toHaveText([q+'Observation',s+'Method',s+'Measurement']);
 await expect(group.locator('[data-space-evidence]')).toHaveCount(2);
 await expect(group.locator('q')).toHaveText([first.context,second.context]);
 await expect(group.locator('mark')).toHaveText([first.quote,second.quote]);
 await expect(group.locator('a')).toHaveCount(2);
 await expect(groups.nth(1).locator('q')).toHaveText([second.context,first.context]);
 await expect(groups.nth(2).locator('a').last()).toHaveAttribute('href',second.sourceUrl+'b');
 await expect(groups.nth(3).locator('dt')).toHaveText('Later check');
 await expect(groups.nth(3).locator('q')).toHaveText([first.context,second.context]);
 for(const link of await group.locator('a').all())await link.click({trial:true});
 expect(await proof.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
});
