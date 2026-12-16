import {expectCenteredDialog} from './assert-centered-dialog.mjs';
import {reloadInPlace} from './reload-in-place.mjs';
import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

const paper=sample.sources[0];
const images='https://figures.example.test/';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><rect width="480" height="240" fill="teal"/></svg>';
const figure=(label,caption)=>({label,caption,url:images+label+'.svg',sourceUrl:paper.url+'#figure-'+label});
const galleryResult={status:'available',figure:figure('2','Experimental setup'),moreFigures:[figure('1','Main result'),figure('S1','Instrument workflow')]};

// WebKit reports an SVG's fitted width (58px in a library row). Verify
// that the real element loaded and is visible, then decode this same
// synthetic image outside the CSS layout to check its intrinsic size.
async function expectFigureWidth(locator,width,syntheticSvg=false){
 await expect(locator).toBeVisible();
 await expect.poll(()=>locator.evaluate(async (element,isSvg)=>{
  if(!element.complete||!element.naturalWidth)return 0;
  if(!isSvg)return element.naturalWidth;
  const source=new Image();
  source.src=element.currentSrc;
  await source.decode();
  return source.naturalWidth;
 },syntheticSvg)).toBe(width);
}


test('a publication DOI alone must not label the preprint submission as the journal date',async({page})=>{
  const doi='10.1234/sample',archive='https://arxiv.org/abs/2510.12345';
  const update=item=>item?.id===paper.id?{...item,venue:'arXiv · math',title:'A study with two editions',
    doi,journalDoi:doi,journalPublishedOnline:null,url:'https://doi.org/'+doi,publishedAt:'2025-10-22',
    preprintUrl:archive,preprintPublishedAt:'2025-10-22'}:item;
  await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
    const response=await route.fetch(),body=await response.json();
    return route.fulfill({response,json:{...body,paper:update(body.paper),monitor:{...body.monitor,
      papers:body.monitor.papers?.map(update),historyPapers:body.monitor.historyPapers?.map(update)}}});
  });
  await page.route(url=>url.pathname==='/api/publication-versions',route=>route.fulfill({status:503}));
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
  await expect(page.getByRole('heading',{name:'A study with two editions',exact:true})).toBeVisible();
  await expect(page.locator('a.v2-original-link')).toHaveAttribute('href','https://doi.org/'+doi);
  await expect(page.getByRole('link',{name:'arXiv 预印本'})).toHaveAttribute('href',archive);
  await page.getByRole('navigation',{name:'论文内容'}).getByRole('button',{name:'依据',exact:true}).click();
  const info=page.locator('.pi-paper-evidence-details');
  await info.locator('summary').click();
  await expect(info.getByText('预印本提交',{exact:true})).toBeVisible();
  await expect(info.getByText('2025年10月22日',{exact:true})).toHaveCount(1);
  await expect(info.getByText('发表日期',{exact:true})).toHaveCount(0);
  await expect(info.getByText('期刊上线',{exact:true})).toHaveCount(0);
  await expect(page.locator('.v2-paper-head small')).toContainText('预印本');
});

test('a checked theory paper displays the verified no-figure state even when figure lookup is offline',async({page})=>{
 const title='How Much Entanglement Is Needed for Quantum Error Correction?';
 const doi='10.1103/PhysRevLett.134.210602';
 let lookups=0;
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const update=item=>item.id===paper.id?{...item,title,doi,url:'https://doi.org/'+doi}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(update),historyPapers:body.monitor.historyPapers?.map(update)}}});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,route=>{lookups++;return route.fulfill({status:503})});
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
 const state=page.locator('.pi-paper-figure-state[data-status="no_figure"]');
 await expect(state).toContainText('已核对的全文版本无配图。');
 await expect(page.locator('.pi-paper-reading-guide + .pi-paper-lead')).toContainText('已核对的全文版本无配图。');
 await expect(state.getByRole('link',{name:'查看已核对的全文'})).toHaveAttribute('href','https://arxiv.org/html/2405.01332v2');
 expect(lookups).toBe(0);
});

test('the library retries a temporary failure and replaces a dead image with an open figure',async({page,request})=>{
 const calls=[];
 let useSavedPreview=false,savedLookup;
 const auditUrl='/api/library?format=figure-audit&spaceId=acceptance-library';
 // Only the page receives the simulated previews. The shared test Worker
 // may have a 20 s miss from a previous test. Start the comparison after
 // it expires so the two snapshots have the same effective lookup state.
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 const readOriginal=async()=>{
  const response=await page.request.get(auditUrl);
  expect(response.ok()).toBeTruthy();
  const {papers}=await response.json();
  const original=papers.find(item=>item.paperId===paper.id);
  expect(original.sourceUrl).toBe(paper.url);
  expect(['unchecked','temporary_failure','unresolved']).toContain(original.outcome);
  return original;
 };
 let stored=await readOriginal();
 if(stored.outcome!=='unchecked'){
  await expect.poll(async()=>{
   stored=await readOriginal();
   return stored.outcome;
  },{timeout:25000,intervals:[500,1500,2500]}).toBe('unchecked');
 }
 expect(stored.outcome).toBe('unchecked');
 await page.route(url=>url.pathname==='/api/library/search',async route=>{
  if(!useSavedPreview||route.request().method()!=='POST'||new URL(route.request().url()).search!=='?lookup=1')return route.continue();
  savedLookup=route.request().postDataJSON();
  const response=await route.fetch({maxRetries:1}),body=await response.json();
  const thumbnail={...figure('1','Stored publisher image'),url:images+'missing.svg'};
  return route.fulfill({response,json:{...body,papers:body.papers.map(item=>item.id===paper.id?{...item,thumbnail}:item)}});
 });
 await page.route(images+'**',route=>route.request().url().endsWith('/missing.svg')
  ?route.fulfill({status:404}):route.fulfill({contentType:'image/svg+xml',body:svg}));
 await page.route(url=>url.pathname==='/api/paper-figure',route=>{
  const query=new URL(route.request().url()).searchParams;
  if(!query.has('thumbnail')||query.get('paperId')!==paper.id)return route.fulfill({json:{status:'unavailable',figure:null}});
  const phase=query.has('tier')?'alternate':query.has('retry')?'retry':'initial';
  calls.push(phase);
  if(phase==='initial')return route.fulfill({status:503});
  const candidate=phase==='retry'?{...figure('1','Unavailable publisher image'),url:images+'missing.svg'}:figure('2','Verified alternative');
  return route.fulfill({json:{status:'available',figure:candidate}});
 });
 await page.goto('/__acceptance/start');
 const row=page.locator('[data-library-paper="'+paper.id+'"]');
 await row.scrollIntoViewIfNeeded();
 const image=row.locator('.pi-library-thumbnail img');
 await expect(image).toHaveAttribute('src',images+'2.svg');
 await expectFigureWidth(image,480,true);
 expect(calls).toEqual(['initial','retry','alternate']);
 useSavedPreview=true;
 calls.length=0;
 await page.reload();
 await row.scrollIntoViewIfNeeded();
 await expect(image).toHaveAttribute('src',images+'2.svg');
 await expectFigureWidth(image,480,true);
 expect(savedLookup).toMatchObject({action:'lookup',fields:{spaceId:'acceptance-library',q:'erasure'}});
 expect(calls).toEqual(['alternate']);

 expect((await request.get(auditUrl)).status()).toBe(404);
 const response=await page.request.get(auditUrl);
 expect(response.ok()).toBeTruthy();
 const audit=await response.json();
 expect(audit.papers).toHaveLength(audit.total);
 expect(audit.total).toBeGreaterThan(0);
 expect(Object.values(audit.outcomes).reduce((sum,count)=>sum+count,0)).toBe(audit.total);
 const rowResult=audit.papers.find(item=>item.paperId===paper.id);
 expect(rowResult).toEqual(stored);
 expect(JSON.stringify(rowResult)).not.toContain(images);
 expect(rowResult).not.toHaveProperty('readingNote');
});

test('Today and the paper reader display the same mathematical figure caption once',async({page})=>{
 const title=String.raw`Mathematical paper on the limits of correcting repeated measurements with the metacheck $m_{1} = f_{1}+f_{2}+f_{3}$`;
 const longFormula=Array(100).fill('x').join('+');
 const caption='<p>Metacheck <math alttext="m_{1}"><semantics><msub><mi>m</mi><mn>1</mn></msub><annotation encoding="application/x-tex">m_{1}</annotation></semantics></math>. The original diagram shows the relation between the measurement steps. This final sentence is part of the full figure caption. Inline: $'+longFormula+'$. Display: $$'+longFormula+'$$</p>';
 const reason='适合比较不同测量策略的误差来源。';
 const readingDetail='把单次测量和重复测量分别纳入比较，核对每次测量引入的误差如何影响解码。然后对照论文里用于验证这一判断的噪声模型，以及模型中对相关误差的处理方法。重点记录该模型的约束如何影响最终的比较结果。';
 await page.route(images+'**',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
 await page.route(url=>url.pathname==='/api/paper-figure',route=>route.fulfill({json:{status:'available',
  figure:{...figure('1',caption),credit:'Source authors',version:'preprint'}}}));
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
  if(route.request().method()!=='GET')return route.abort();
  const response=await route.fetch(),body=await response.json();
  const change=item=>item.id===paper.id?{...item,title}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,status:'ready',lastRunAt:new Date().toISOString(),scanJob:null,qualityQueue:null,
   papers:body.monitor.papers?.map(change),historyPapers:body.monitor.historyPapers?.map(change)}}});
 });
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>route.fulfill({json:{
  brief:{snapshotId:'math-figure-issue',capturedAt:'2026-11-25T03:00:00Z',job:{trigger:'manual'},scope:{problemId:null},
   summary:{briefDate:'2026-11-25'},records:[{paperId:paper.id,selected:true,title,url:paper.url,queries:[],
    review:{contributionZh:'论文用重复测量识别综合征中的误差。',whyReadZh:reason+readingDetail,
     readingFocusZh:'先核对图中的测量步骤。',limitationsZh:'回到原文核对噪声假设。'}}],
   currentStates:[],coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}},
  archive:{editions:[],currentId:'math-figure-issue',changes:null},
 }}));
 await page.goto('/__acceptance/start');
 await page.goto('/#today?space=acceptance-library');
 const card=page.getByRole('region',{name:'本期主推'}).getByRole('article').first();
 await expect(card.getByRole('heading').locator('.katex math')).toHaveCount(1);
 await expect(card.locator('figcaption .katex math msub')).toHaveCount(1);
 const inline=card.locator('figcaption .pi-math:not(.pi-math-display)').first();
 await expect(inline).toHaveCSS('display','inline');
 await expect(inline).toHaveCSS('overflow-x','visible');
 await expect(card.locator('figcaption')).not.toContainText('m 1');
 await expect(card.locator('.pi-figure-caption-text')).toHaveCSS('-webkit-line-clamp','2');
 await expect(card.getByText(reason,{exact:true})).toBeVisible();
 await expect(card.getByText(readingDetail,{exact:true})).toBeHidden();
 const story=card.locator('.pi-bulletin-story'), finding=card.locator('.pi-bulletin-finding'), artwork=card.locator('.pi-bulletin-artwork');
 const [headingBox,findingBox,figureBox]=await Promise.all([story.boundingBox(),finding.boundingBox(),artwork.boundingBox()]);
 expect(findingBox.y).toBeGreaterThanOrEqual(headingBox.y+headingBox.height);
 if(headingBox.width>600)expect(figureBox.x).toBeGreaterThan(findingBox.x+findingBox.width);
 else expect(figureBox.y).toBeGreaterThanOrEqual(findingBox.y+findingBox.height);
 const guide=card.getByRole('button',{name:'阅读提示',exact:true});
 const evidence=card.locator('.pi-bulletin-finding-header').getByRole('button',{name:'摘要依据',exact:true});
 await expect(evidence).toBeVisible();
 await expect(guide.locator('[data-icon="lightbulb"]')).toBeVisible();
 const guidePanel=card.locator('.pi-bulletin-reading-guide');
 await expect(guidePanel).toBeHidden();
 await guide.click();
 await expect(guide).toHaveAttribute('aria-expanded','true');
 await expect(guidePanel.getByText('先看哪里',{exact:true})).toBeVisible();
 await expect(guidePanel.getByText('仍需核对',{exact:true})).toBeVisible();
 await expect(card.getByText(readingDetail,{exact:true})).toBeVisible();
 await expect(guidePanel).toContainText('回到原文核对噪声假设。');
 await guide.press('Enter');
 await expect(guidePanel).toBeHidden();
 await card.getByRole('heading').getByRole('button').click();
 const reader=page.locator('main').filter({hasText:'Mathematical paper'});
 await expect(reader.getByRole('heading',{level:1}).locator('.katex math')).toHaveCount(1);
 await expect(reader.locator('figcaption .katex math msub')).toHaveCount(1);
 await reader.getByRole('button',{name:'放大原文图 1'}).click();
 await expectCenteredDialog(reader.getByRole('dialog'));
 await expect(reader.getByRole('dialog').locator('p .katex math msub')).toHaveCount(1);
 await expect(reader.getByRole('dialog')).toContainText('This final sentence is part of the full figure caption.');
 const dialog=reader.getByRole('dialog');
 const longInline=dialog.locator('p .pi-math:not(.pi-math-display)').last();
 const lines=await longInline.locator('.katex-html > .katex-base').evaluateAll(parts=>parts.map(part=>part.getBoundingClientRect().top));
 expect(lines.length).toBeGreaterThan(90);
 expect(Math.max(...lines)-Math.min(...lines)).toBeGreaterThan(15);
 const display=dialog.locator('p .pi-math-display');
 await expect(display).toHaveCSS('overflow-x','auto');
 expect(await display.evaluate(node=>{node.scrollLeft=node.scrollWidth;return node.scrollLeft})).toBeGreaterThan(0);
 expect(await dialog.evaluate(node=>node.scrollWidth-node.clientWidth)).toBeLessThanOrEqual(1);
 await expect(dialog).toHaveAttribute('closedby','any');
 await page.mouse.click(1,1);
 await expect(dialog).toBeHidden();
 await expect(reader.getByRole('button',{name:'放大原文图 1'})).toBeFocused();
});

test('Today displays the lead original while the cover index and thumbnail are stalled',async({page})=>{
 const [lead,other]=sample.sources;
 const filename='fitzke-star-qkd-figure-1';
 const preview='/brief-demo/thumbs/'+filename+'.webp';
 const original='/brief-demo/'+filename+'.png';
 const release=Promise.withResolvers();
 const batches=[];
 let previewRequested=false;
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>route.fulfill({json:{
  brief:{snapshotId:'slow-figure',capturedAt:'2026-11-25T03:00:00Z',job:{trigger:'manual'},scope:{problemId:null},
   summary:{briefDate:'2026-11-25'},records:[lead,other].map(p=>({paperId:p.id,title:p.title,doi:'10.9999/slow',url:'https://doi.org/10.9999/slow',selected:true,queries:[]})),currentStates:[],
   coverage:{bounded:false,capturedCount:2,candidateCount:2,reviewCount:2}},
  archive:{editions:[],currentId:'slow-figure',changes:null}}}));
 await page.route(url=>url.pathname==='/api/library-thumbnail'&&url.searchParams.has('coverId'),async route=>{
  batches.push(new URL(route.request().url()).searchParams.getAll('coverId'));
  await release.promise;
  await route.fulfill({json:{covers:{}}});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===lead.id,route=>
  route.fulfill({json:{status:'available',figure:{label:'1',url:original,caption:'Fast original',sourceUrl:'https://example.test/figure/1'}}}));
 await page.route(url=>url.pathname===preview,async route=>{
  previewRequested=true;
  await release.promise;
  await route.continue();
 });
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library',{waitUntil:'domcontentloaded'});
  const story=page.getByRole('region',{name:'本期主推',exact:true}).getByRole('article').first();
  await expect(story.getByRole('button',{name:lead.title,exact:true})).toBeEnabled();
  const image=story.getByRole('img',{name:'Fast original'});
  await expect.poll(()=>previewRequested).toBe(true);
  await expect(image).toHaveAttribute('src',original);
  await expect.poll(()=>image.evaluate(el=>el.naturalWidth)).toBe(800);
  expect(batches).toContainEqual([lead.id]);
  expect(batches.some(ids=>ids.includes(other.id)&&!ids.includes(lead.id))).toBe(true);
 }finally{
  release.resolve();
  await page.unrouteAll({behavior:'wait'});
 }
});

const originalFigureCases=[
 ['the verified chip and Berlin papers',[
  {title:'Chip-to-Chip Entanglement Distribution Over an 80-km Multicore Fiber Link',doi:'10.1103/594z-74r2',width:1335,figures:3,version:'预印本图版'},
  {title:'High-fidelity quantum entanglement distribution in metropolitan fiber networks with co-propagating classical traffic',doi:'10.1364/jocn.575396',width:582,figures:2,version:'预印本图版'},
 ]],
 ['the Nature source and the Cambridge accepted manuscript',[
  {title:'High-fidelity parallel entangling gates on a neutral-atom quantum computer',doi:'10.1038/s41586-023-06481-y',width:1400,figures:2,version:'期刊正式版'},
  {title:'Long-distance coherent quantum communications in deployed telecom networks',doi:'10.1038/s41586-025-08801-w',width:1465,figures:2,version:'作者接受稿'},
 ]],
 ['the Google Quantum AI surface-code paper',[
  {title:'Suppressing quantum errors by scaling a surface code logical qubit',doi:'10.1038/s41586-022-05434-1',width:1048,figures:4,version:'期刊正式版'},
 ]],
 ['the NIST-hosted time-lens paper',[
  {title:'Picosecond-resolution single-photon time lens for temporal mode quantum processing',doi:'10.1364/OPTICA.439827',lead:'1',width:3018,figures:2,version:'期刊正式版',setup:'3',setupCaption:'布拉格散射四波混频'},
 ]],
 ['the 250 km time-transfer paper',[
  {title:'Quantum two-way time transfer over a 250 km direct fiber-optic link',doi:'10.1364/OE.536691',lead:'4',width:1093,figures:2,version:'期刊正式版',setup:'6',setupCaption:'双向时间偏差与传递稳定度'},
 ]],
 ['the Talcott paper',[
  {title:'Quantum entanglement distribution coexisting with high-rate, broadband classical optical communications over a real-world fiber connecting remote, synchronized nodes',doi:'10.1364/opticaq.592786',width:480,figures:7,version:'预印本图版',arxiv:'2602.00253v2',setup:'5',setupCaption:'实验装置图，展示纠缠光源'},
 ]],
 ['the Fitzke paper',[
  {title:'Scalable Network for Simultaneous Pairwise Quantum Key Distribution via Entanglement-Based Time-Bin Coding',doi:'10.1103/prxquantum.3.020341',width:800,figures:8,version:'期刊正式版',setup:'2',setupCaption:'四用户星形网络的实验装置'},
 ]],
 ['the Rahmouni paper',[
  {title:'100-km entanglement distribution with coexisting quantum and classical signals in a single fiber',doi:'10.1364/jocn.518226',width:1020,figures:2,version:'预印本图版',setup:'2',setupCaption:'NIST 园区光纤路径与三节点实验装置',verifyReload:true},
 ]],
 ['the spin-rephased quantum memory paper',[
  {title:'Long-Lived Telecom-Heralded Single-Photon Storage in an Absorptive Spin-Rephased Quantum Memory',doi:'10.1103/ftkb-pkvp',width:1600,figures:3,version:'期刊正式版',verifyPreviewFallback:true},
 ]],
];

for(const [title,cases] of originalFigureCases)test(title+' show the lead figure in Today and in the reader',async({page})=>{
 const sources=cases.map((source,index)=>({...sample.sources[index],...source,url:'https://doi.org/'+source.doi}));
 const today='/#today?space=acceptance-library';
 const fullSizePath='/brief-demo/spin-rephased-memory-figure-1.png';
 const thumbnailPath='/brief-demo/thumbs/spin-rephased-memory-figure-1.webp';
 let failOriginal=false;
 if(sources.some(source=>source.verifyPreviewFallback)){
  await page.route(url=>url.pathname===fullSizePath,route=>failOriginal?route.fulfill({status:503}):route.continue());
 }
 for(const source of sources.filter(item=>item.setup)){
  if(source.arxiv)await page.route('https://arxiv.org/html/'+source.arxiv+'/**',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
  await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===source.id,
   route=>route.fulfill({status:503,json:{status:'unavailable'}}));
 }
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
  if(route.request().method()!=='GET')return route.abort();
  // Only retry an ECONNRESET from the loopback fixture on this idempotent read.
  const response=await route.fetch({maxRetries:1}),body=await response.json();
  const replace=item=>{const source=sources.find(p=>p.id===item.id);return source?{...item,title:source.title,doi:source.doi,url:source.url}:item};
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,status:'ready',lastRunAt:new Date().toISOString(),qualityQueue:null,scanJob:null,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>route.fulfill({json:{
  brief:{snapshotId:'optics-figure-fixture',capturedAt:'2026-11-25T03:00:00Z',job:{trigger:'manual'},scope:{problemId:null},
   summary:{briefDate:'2026-11-25'},records:sources.map(p=>({paperId:p.id,selected:true,title:p.title,doi:p.doi,url:p.url,signalZh:'核对装置。',queries:[]})),currentStates:[],
   coverage:{bounded:false,capturedCount:sources.length,candidateCount:sources.length,reviewCount:sources.length}},
  archive:{editions:[],currentId:'optics-figure-fixture',changes:null},
 }}));
 await page.goto('/__acceptance/start');
 await page.goto(today);
 for(const source of sources){
  const card=page.getByRole('region',{name:'本期主推',exact:true}).getByRole('article').filter({hasText:source.title});
  const cover=card.getByRole('img');
  if(source.verifyPreviewFallback)await expect(cover).toHaveAttribute('src',fullSizePath);
  // A trip back from paper one can restore the top of the list. Bring
  // each subsequent cover into view before checking the decoded original.
  await cover.scrollIntoViewIfNeeded();
  await expect(cover).toBeInViewport();
  await expectFigureWidth(cover,source.width,Boolean(source.arxiv));
  if(!source.arxiv){
   await card.getByRole('button',{name:'放大原文图 '+(source.lead||'1'),exact:true}).click();
   const original=page.getByRole('dialog',{name:'原文图 '+(source.lead||'1'),exact:true});
   await expectFigureWidth(original.getByRole('img'),source.width,Boolean(source.arxiv));
   await expect.poll(()=>original.evaluate(dialog=>{
    const bounds=dialog.getBoundingClientRect();
    return Math.max(Math.abs((bounds.left+bounds.right-innerWidth)/2),Math.abs((bounds.top+bounds.bottom-innerHeight)/2));
   })).toBeLessThan(2);
   await original.getByRole('button',{name:'关闭图片'}).click();
  }
  await expect(card.getByRole('button',{name:/阅读与笔记|查看摘要依据/})).toHaveCount(0);
  await card.getByRole('heading').getByRole('button').click();
  const gallery=page.getByRole('region',{name:'论文原图'});
  await expect(gallery.locator('.pi-figure-gallery-position')).toHaveText('1 / '+source.figures);
  await expect(gallery.getByRole('button',{name:'图 '+(source.lead||'1'),exact:true})).toHaveAttribute('aria-current','true');
  await expectFigureWidth(gallery.locator('.pi-figure-slide').first().getByRole('img'),source.width,Boolean(source.arxiv));
  await expect(gallery.locator('.pi-figure-slide').first().locator('figcaption')).toContainText(source.version);
  if(source.setup){
   const setup=gallery.getByRole('button',{name:'图 '+source.setup,exact:true});
   await setup.click();
   await expect(setup).toHaveAttribute('aria-current','true');
   await expect(gallery.getByRole('img',{name:new RegExp(source.setupCaption)})).toBeInViewport();
  }
  if(source.verifyReload){
   await reloadInPlace(page);
   await expect(gallery.locator('.pi-figure-slide').first().getByRole('img')).toHaveAttribute('src',/^\/brief-demo\/rahmouni-fiber-coexistence-figure-1\.png$/);
   await expectFigureWidth(gallery.locator('.pi-figure-slide').first().getByRole('img'),source.width,Boolean(source.arxiv));
  }
  await page.goBack();
  await expect(page).toHaveURL(/#today/);
  if(source.verifyPreviewFallback){
   failOriginal=true;
   const rejected=page.waitForResponse(response=>new URL(response.url()).pathname===fullSizePath&&response.status()===503);
   await page.reload();
   await rejected;
   await expect(cover).toHaveAttribute('src',thumbnailPath);
   await expect.poll(()=>cover.evaluate(img=>img.naturalWidth)).toBe(288);
   expect(await cover.evaluate(img=>img.getBoundingClientRect().width)).toBeLessThanOrEqual(288);
  }
 }
 await page.unrouteAll({behavior:'wait'});
});

for(const [title,doi,arxiv,anchor] of [
 ['Realizing repeated quantum error correction in a distance-three surface code','10.1038/s41586-022-04566-8','2112.03708','Sx1.F1'],
 ['Real-time quantum error correction beyond break-even','10.1038/s41586-023-05782-6','2211.09116','S0.F1'],
])test(title+' links directly to the preprint figures during a lookup outage',async({page})=>{
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const replace=item=>item.id===paper.id?{...item,title,doi,url:'https://doi.org/'+doi}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
  route=>route.fulfill({status:503,json:{status:'unavailable'}}));
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const figures=page.locator('.pi-paper-figure-state[data-status="source_only"]');
 await expect(figures.getByRole('link')).toHaveCount(4);
 await expect(figures.getByRole('link',{name:/^图 1 ·/})).toHaveAttribute('href',
  'https://arxiv.org/html/'+arxiv+'v1#'+anchor);
});

test('the 250 km time-transfer paper keeps six numbered source links through a lookup outage and reload',async({page})=>{
 const doi='10.1364/OE.536691';
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const replace=item=>item.id===paper.id?{...item,title:'Quantum two-way time transfer over a 250 km direct fiber-optic link',doi,url:'https://doi.org/'+doi}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
  route=>route.fulfill({status:503,json:{status:'unavailable'}}));
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const sources=page.locator('.pi-public-figure-links');
 for(const reload of [false,true]){
  if(reload)await page.reload();
  await expect.poll(()=>page.getByRole('img',{name:'250 公里双向时间传递实验装置',exact:true}).first().evaluate(img=>img.naturalWidth)).toBe(1093);
  await page.getByText('图号与原文入口',{exact:true}).click();
  await expect(sources.getByRole('link',{name:/^图 [1-6] ·/})).toHaveCount(6);
  await expect(sources.getByRole('link',{name:/^图 4 ·/})).toHaveAttribute('href',/oe-32-25-43805&seq=0#page=6$/);
  await expect(sources.getByRole('link',{name:/^图 6 ·/})).toHaveAttribute('href',/#page=8$/);
  await expect(sources.getByRole('link',{name:'在线阅读全文与图表'})).toHaveAttribute('href',/researchgate.net\/publication\/385716258_/);
 }
});

test('the Duan–Kimble arXiv record shows the formal loading diagram without calling the figure API',async({page})=>{
 const title='The Duan-Kimble cavity-atom quantum memory loading scheme revisited';
 const doi='10.48550/arXiv.2406.12201',url='https://arxiv.org/abs/2406.12201';
 let lookups=0;
 await page.route(target=>target.pathname==='/api/monitor'&&target.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const replace=item=>item.id===paper.id?{...item,title,doi,url}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,
  route=>{lookups++;return route.fulfill({status:503})});
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const gallery=page.getByRole('region',{name:'论文原图'});
 await expect(gallery.getByRole('button',{name:'图 2',exact:true})).toHaveAttribute('aria-current','true');
 await expect(gallery.locator('.pi-figure-gallery-position')).toHaveText('1 / 8');
 await expect.poll(()=>gallery.locator('.pi-figure-slide').first().getByRole('img').evaluate(img=>img.naturalWidth)).toBe(800);
 await expect(page.getByRole('link',{name:/^图 1 ·/})).toHaveAttribute('href',/044013#page=2$/);
 expect(lookups).toBe(0);
});

test('zoom, pan, reset and close a figure without switching the gallery', async({page,isMobile})=>{
 if(isMobile)await page.setViewportSize({width:320,height:740});
 const title='The Duan-Kimble cavity-atom quantum memory loading scheme revisited';
 const doi='10.48550/arXiv.2406.12201',url='https://arxiv.org/abs/2406.12201';
 await page.route(target=>target.pathname==='/api/monitor'&&target.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const replace=item=>item.id===paper.id?{...item,title,doi,url}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const gallery=page.getByRole('region',{name:'论文原图'});
 const launcher=gallery.getByRole('button',{name:'放大原文图 2',exact:true});
 await launcher.click();
 const dialog=page.getByRole('dialog',{name:'原文图 2'});
 await expectCenteredDialog(dialog);
 const viewport=dialog.locator('.pi-figure-pan');
 const image=viewport.getByRole('img').first();
 const actual=()=>image.evaluate(img=>img.getBoundingClientRect().width);
 const left=()=>viewport.evaluate(box=>box.scrollLeft);
 const zoom=dialog.getByRole('button',{name:'放大图片',exact:true});
 const reset=dialog.getByRole('button',{name:'恢复适合窗口',exact:true});
 await expect(dialog.getByRole('button',{name:'关闭图片'})).toBeFocused();
 await expect.poll(()=>image.evaluate(img=>img.naturalWidth)).toBe(800);
 const fitted=await actual();
 await zoom.click();
 await expect(reset).toHaveText('200%');
 await expect.poll(actual).toBeGreaterThan(fitted*1.75);
 await expect.poll(left).toBeGreaterThan(0);
 await viewport.focus();
 const start=await left();
 await page.keyboard.press('ArrowRight');
 await expect.poll(left).toBeGreaterThan(start+20);
 await page.keyboard.press('=');
 await expect(reset).toHaveText('300%');
 await expect.poll(actual).toBeGreaterThan(fitted*2.6);
 await expect(dialog.getByRole('button',{name:'关闭图片'})).toBeInViewport();
 const before=await left();
 const box=await viewport.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;
 if(isMobile){
   // Deliver the same touch events used for swiping the underlying rail.
   await viewport.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:x,clientY:y}]});
   await viewport.dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:x-76,clientY:y}]});
 }else{
   await page.mouse.move(x,y);
   await page.mouse.down();
   await page.mouse.move(x+65,y,{steps:3});
   await page.mouse.up();
   await expect.poll(left).toBeLessThan(before-30);
 }
 await zoom.click();
 await expect(reset).toHaveText('400%');
 await expect(zoom).toBeDisabled();
 await expect.poll(actual).toBeGreaterThan(fitted*3.5);
 await expect.poll(()=>dialog.evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await reset.click();
 await expect(reset).toHaveText('100%');
 await expect.poll(left).toBe(0);
 await zoom.click();
 await dialog.getByRole('button',{name:'关闭图片'}).click();
 await expect(launcher).toBeFocused();
 await expect(gallery.locator('.pi-figure-gallery-position')).toHaveText('1 / 8');
 await launcher.click();
 await expect(reset).toHaveText('100%');
 await page.keyboard.press('Escape');
 await expect(dialog).toBeHidden();
 await expect(launcher).toBeFocused();
});

test('the transatlantic paper shows eight original panels and its relay illustration',async({page})=>{
 const title='On the viability of transatlantic quantum entanglement distribution using combined satellite and stratospheric relay nodes';
 const doi='10.1088/2058-9565/aec62d';
 const original=page.getByRole('region',{name:'论文原图'});
 await page.route('https://arxiv.org/html/2606.09805v1/Figures/**',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const update=item=>item.id===paper.id?{...item,title,doi,url:'https://doi.org/'+doi}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(update),historyPapers:body.monitor.historyPapers?.map(update)}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(original.getByRole('button',{name:'图 1',exact:true})).toHaveAttribute('aria-current','true');
 await expect(original.locator('.pi-figure-slide').first().getByRole('img')).toHaveCount(8);
 await expect(original.locator('.pi-figure-slide').first().getByRole('link',{name:'查看原文图注'}))
  .toHaveAttribute('href','https://arxiv.org/html/2606.09805v1#S1.F1');
 await original.getByRole('button',{name:'图 4',exact:true}).click();
 await expect(original.getByRole('img',{name:/卫星携带纠缠光源/})).toBeInViewport();
});

test('a library record saved from an arXiv preprint displays verified journal PDF crops',async({page})=>{
 const title='Hierarchical memories: Simulating quantum LDPC codes with local gates';
 const doi='10.48550/arxiv.2303.04798';
 await page.route(url=>url.pathname==='/api/monitor'&&url.searchParams.get('paperId')===paper.id,async route=>{
  const response=await route.fetch(),body=await response.json();
  const replace=item=>item.id===paper.id?{...item,title,doi,url:'https://arxiv.org/abs/2303.04798'}:item;
  return route.fulfill({response,json:{...body,monitor:{...body.monitor,
   papers:body.monitor.papers?.map(replace),historyPapers:body.monitor.historyPapers?.map(replace)}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
 const gallery=page.getByRole('region',{name:'论文原图'});
 const architecture=gallery.getByRole('img',{name:/双层架构示意/});
 await expect.poll(()=>architecture.evaluate(img=>img.naturalWidth)).toBeGreaterThan(1000);
 await expect(gallery.locator('.pi-figure-gallery-position')).toHaveText('1 / 3');
 const lead=gallery.locator('.pi-figure-slide').filter({has:page.getByRole('img',{name:/双层架构示意/})});
 await expect(lead.getByRole('link',{name:'查看 PDF 原页'})).toHaveAttribute('href',/hierarchical\.pdf#page=5$/);
 await gallery.getByRole('button',{name:'图 6',exact:true}).click();
 await expect(gallery.getByRole('button',{name:'图 6',exact:true})).toHaveAttribute('aria-current','true');
 await expect(gallery.getByRole('img',{name:/串接码的三个层次/})).toBeInViewport();
});

test('changing figures during the transition to the saved abstract keeps the control under the pointer',async({page})=>{
 let allowReader,allowText;
 const readerReady=new Promise(resolve=>{allowReader=resolve});
 const dataReady=new Promise(resolve=>{allowText=resolve});
 await page.route(url=>url.pathname==='/api/paper-figure',route=>route.fulfill({json:galleryResult}));
 await page.route(url=>url.hostname==='figures.example.test',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
 await page.route(url=>/\/paper-reading-content[-.][^/]*\.js$/u.test(url.pathname),async route=>{
   await readerReady;
   await route.continue();
 });
 await page.route(url=>url.pathname==='/api/paper-reading',async route=>{
   await dataReady;
   await route.continue();
 });
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today',{waitUntil:'domcontentloaded'});
  const guide=page.locator('.pi-paper-reading-guide');
  const button=page.getByRole('region',{name:'论文原图'}).getByRole('button',{name:'图 1',exact:true});
  await expect(button).toBeVisible();
  await expect(page.locator('.pi-paper-lead + .pi-paper-reading-guide')).toHaveCount(1);
  await expect(guide.locator('.pi-deferred-surface')).toBeVisible();
  await page.evaluate(async()=>{
   await document.fonts.ready;
   window.scrollTo(0,document.documentElement.scrollHeight);
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  const before=await button.boundingBox();
  const x=before.x+before.width/2,y=before.y+before.height/2;
  expect(y).toBeGreaterThan(0);
  expect(y).toBeLessThan(page.viewportSize().height);
  await page.mouse.move(x,y);
  await page.mouse.down();
  allowReader();
  await expect(guide.getByText('正在读取已保存摘要…')).toBeVisible();
  const after=await button.boundingBox();
  await page.mouse.up();
  expect(Math.abs(after.y-before.y)).toBeLessThan(2);
  await expect(button).toHaveAttribute('aria-current','true');
 }finally{allowReader();allowText()}
});

test('an uncurated paper recovers its cover and keeps gallery position when switching reading tabs',async({page,isMobile})=>{
  let rejectCover=true;
  const lookups=[];
  await page.route(url=>url.hostname==='figures.example.test',route=>
    rejectCover&&new URL(route.request().url()).pathname==='/2.svg'
      ?route.fulfill({status:503})
      :route.fulfill({contentType:'image/svg+xml',body:svg}));
  await page.route(url=>url.pathname==='/api/paper-figure',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('paperId')!==paper.id)return route.continue();
    lookups.push(query.has('gallery')?'detail':'cover');
    return route.fulfill({json:galleryResult});
  });
  await page.route(url=>url.pathname==='/api/research-entry',route=>{
    if(route.request().method()!=='GET')return route.continue();
    return route.fulfill({json:{
      goal:{id:'acceptance-question',trackId:'acceptance-quantum',question:sample.content.questionZh,status:'active',monitoringStatus:'active'},
      papers:[{id:paper.id,title:paper.title,whyZh:'核对装置和结果。',whyEn:'Check the setup and results.'}],
    }});
  });
  await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>route.fulfill({json:{
    brief:{snapshotId:'figure-fixture',capturedAt:'2026-10-20T00:00:00Z',job:{trigger:'manual'},scope:{problemId:null},
      summary:{briefDate:'2026-10-20',overviewZh:'',overviewEn:''},records:[{paperId:paper.id,selected:true,title:paper.title,url:paper.url,authors:paper.authors,queries:[],abstractText:''}],currentStates:[],
      coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}},
    archive:{editions:[],currentId:'figure-fixture',changes:null},
  }}));
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library');
  const card=page.getByRole('region',{name:'本期主推',exact:true}).getByRole('article').filter({hasText:paper.title});
  const cover=card.getByRole('img',{name:'Main result'});
  await expect(cover).toBeVisible();
  await expectFigureWidth(cover,480,true);
  rejectCover=false;
  await card.getByRole('heading').getByRole('button').click();
  const gallery=page.getByRole('region',{name:'论文原图'});
  const rail=gallery.locator('.pi-figure-rail');
  const next=gallery.getByRole('button',{name:'下一张图'});
  const prev=gallery.getByRole('button',{name:'上一张图'});
  const position=gallery.locator('.pi-figure-gallery-position');
  const index=gallery.getByRole('group',{name:'选择图号'});
  await expect(position).toHaveText('1 / 3');
  await expect(prev).toBeDisabled();
  await expect(next).toHaveCSS('width','44px');
  await expect(next).toHaveCSS('height','44px');
  await expect(next).toHaveCSS('background-image','none');
  const selected=index.getByRole('button',{name:'图 2',exact:true});
  await expect(selected).toHaveAttribute('aria-current','true');
  await expect(selected).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(selected).toHaveCSS('border-radius','0px');
  await expect.poll(()=>selected.evaluate(button=>getComputedStyle(button,'::after').height)).toBe('2px');
  await expect(gallery.getByRole('img',{name:'Experimental setup'})).toBeVisible();
  if(isMobile){
    await next.tap();
  }else{
    await page.mouse.move(1,1);
    await expect(next).toHaveCSS('opacity','0');
    await rail.hover();
    await expect(next).toHaveCSS('opacity','1');
    await next.click();
  }
  await expect(gallery.getByRole('button',{name:'图 1',exact:true})).toHaveAttribute('aria-current','true');
  await expect.poll(()=>rail.evaluate(node=>Math.abs(node.scrollLeft-node.clientWidth))).toBeLessThan(1);
  await page.getByRole('button',{name:'笔记',exact:true}).click();
  await expect(gallery).toBeHidden();
  await page.getByRole('button',{name:'阅读',exact:true}).click();
  await expect(position).toHaveText('2 / 3');
  await next.click();
  await expect(position).toHaveText('3 / 3');
  await expect(next).toBeDisabled();
  const third=index.getByRole('button').nth(2);
  await third.focus();
  await page.keyboard.press('Home');
  await expect(selected).toBeFocused();
  await expect(position).toHaveText('1 / 3');
  await expect(selected).toHaveAttribute('aria-current','true');
  await page.keyboard.press('ArrowRight');
  await expect(index.getByRole('button').nth(1)).toBeFocused();
  await expect(position).toHaveText('2 / 3');
  await page.keyboard.press('End');
  await expect(third).toBeFocused();
  await expect(third).toHaveAttribute('aria-current','true');
  await expect(position).toHaveText('3 / 3');
  expect(lookups).toEqual(['cover','detail']);
});

test('detail lookup exposes a deliberate retry and reopens its original figure',async({page})=>{
  const attempts=[];
  await page.route(url=>url.hostname==='figures.example.test',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
  await page.route(url=>url.pathname==='/api/paper-figure',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('paperId')!==paper.id)return route.continue();
    if(query.has('gallery'))attempts.push(query.has('retry'));
    return route.fulfill({json:query.has('retry')?galleryResult:{status:'unavailable',figure:null}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
  await expect(page.getByText('暂未取得可在此展示的原文图。')).toBeVisible();
  await page.getByRole('button',{name:'重新查找',exact:true}).click();
  await expect(page.getByRole('region',{name:'论文原图'}).getByRole('img',{name:'Experimental setup'})).toBeVisible();
  expect(attempts).toEqual([false,true]);
});

test('a temporary source failure retries once and displays an inline original without a click',async({page})=>{
  const attempts=[];
  await page.route(url=>url.pathname==='/api/paper-figure',route=>{
    const query=new URL(route.request().url()).searchParams;
    if(query.get('paperId')!==paper.id)return route.continue();
    if(query.has('gallery'))attempts.push(query.has('retry'));
    const inline={...figure('1','Original protocol diagram'),url:'data:image/svg+xml,'+encodeURIComponent(svg)};
    return route.fulfill({json:query.has('retry')
      ?{status:'available',figure:inline}
      :{status:'unavailable',figure:null,retryAfterMs:1000}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
  const image=page.getByRole('img',{name:'Original protocol diagram'});
  await expect(image).toBeVisible();
  await expectFigureWidth(image,480,true);
  expect(attempts).toEqual([false,true]);
});

test('a journal figure that fails to load falls back to the checked open version',async({page})=>{
 const tiers=[];
 await page.route(url=>url.hostname==='figures.example.test',route=>{
  if(new URL(route.request().url()).pathname==='/journal.svg')return route.fulfill({status:403});
  return route.fulfill({contentType:'image/svg+xml',body:svg});
 });
 await page.route(url=>url.pathname==='/api/paper-figure',route=>{
  const query=new URL(route.request().url()).searchParams;
  if(query.get('paperId')!==paper.id)return route.continue();
  const fallback=query.get('tier')==='open';
  if(query.has('gallery'))tiers.push(fallback?'open':'publisher');
  return route.fulfill({json:{status:'available',figure:fallback?{...figure('1','Open original diagram'),version:'preprint'}:
   {...figure('1','Publisher diagram'),url:images+'journal.svg',version:'published'}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const found=page.getByRole('img',{name:'Open original diagram'});
 await expect(found).toBeVisible();
 await expectFigureWidth(found,480,true);
 await expect(page.getByText('预印本图版',{exact:false})).toBeVisible();
 expect(tiers).toEqual(['publisher','open']);
});

test('a failed open figure automatically requests an approved PDF and retains its source link',async({page})=>{
 const stages=[];
 const pdfUrl='https://arxiv.org/pdf/2610.00440';
 await page.route(url=>url.hostname==='figures.example.test',route=>route.fulfill({status:403}));
 await page.route(url=>url.pathname==='/api/paper-figure',route=>{
  const query=new URL(route.request().url()).searchParams;
  if(query.get('paperId')!==paper.id)return route.continue();
  if(query.has('pdf')){
   stages.push('pdf');
   return route.fulfill({status:404});
  }
  const fallback=query.get('tier')==='open';
  if(query.has('gallery'))stages.push(fallback?'open':'publisher');
  return route.fulfill({json:{status:'available',
   figure:fallback?{...figure('1','Open original diagram'),version:'preprint'}:
    {...figure('1','Journal diagram'),url:images+'journal.svg',version:'published'},
   ...(fallback?{pdf:{url:pdfUrl,version:'preprint',credit:'Author et al.',figures:[{label:'1',caption:'Open original diagram'}]}}:{}),
  }});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect.poll(()=>stages).toEqual(['publisher','open','pdf']);
 await expect(page.getByRole('link',{name:'到原文 PDF 查看图表'})).toHaveAttribute('href',pdfUrl);
 await expect(page.getByRole('button',{name:'重新定位原图'})).toBeVisible();
});

for(const phase of ['download','save'])test('an edition change at '+phase+' on the same PDF URL never reuses the stale crop',async({page})=>{
 const url='https://arxiv.org/pdf/1706.02458';
 const old={url,version:'preprint',credit:'Earlier edition',figures:[]};
 const next={url,version:'accepted',credit:'Updated attribution',sourceUrl:'https://arxiv.org/abs/1706.02458v2',figures:[]};
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const gets=[],posts=[];
 await page.route(u=>u.pathname==='/api/paper-figure'&&u.searchParams.get('paperId')===paper.id,route=>{
  const q=new URL(route.request().url()).searchParams;
  const revision=q.get('pdfRevision');
  if(route.request().method()==='POST'){
   posts.push(revision);
   if(phase==='save'&&revision===gets[0])return route.fulfill({status:409,json:{code:'source_changed'}});
   return route.fulfill({status:204});
  }
  if(!q.has('pdf'))return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:url,pdf:old}});
  gets.push(revision);
  if((phase==='download'||gets.length>1)&&revision===gets[0])
   return route.fulfill({status:404,json:{code:'source_changed',pdf:next}});
  return route.fulfill({path:fixture,contentType:'application/pdf'});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 if(phase==='save'){
  const changed=page.getByText('原图来源信息已变化，请重新定位原图。',{exact:true});
  await expect(changed).toBeVisible();
  await expect(page.getByText(/Earlier edition/)).toHaveCount(0);
  expect(posts).toEqual([gets[0]]);
  await page.getByRole('button',{name:'重新定位原图'}).click();
 }
 await expect(page.getByRole('img',{name:'Circuit layout for robust verification.'})).toBeVisible();
 await expect(page.locator('figcaption').filter({hasText:'Updated attribution'}).first()).toBeVisible();
 await expect(page.locator('a[href="'+next.sourceUrl+'#page=1"]').first()).toBeVisible();
 await expect(page.getByText(/Earlier edition/)).toHaveCount(0);
 await expect.poll(()=>posts.length).toBe(phase==='save'?2:1);
 expect(gets.length).toBe(phase==='save'?3:2);
 if(phase==='save')expect(gets[1]).toBe(gets[0]);
 expect(gets.at(-1)).not.toBe(gets[0]);
 expect(posts.at(-1)).toBe(gets.at(-1));
 expect(gets.every(x=>/^[a-f0-9]{64}$/.test(x))).toBe(true);
});

for(const change of ['reordered','removed','rotating'])test('PDF identity survives a '+change+' source list',async({page})=>{
 const old={url:'https://www.mdpi.com/1099-4300/19/7/364/pdf?version=1',version:'published',credit:'Journal owner',figures:[]};
 const copy={url:'https://arxiv.org/pdf/1706.02458',version:'preprint',credit:'Manuscript author',figures:[]};
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const downloads=[],saves=[],revisions=[];
 let lookups=0;
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const q=new URL(route.request().url()).searchParams,url=q.get('pdfSource');
  if(route.request().method()==='POST'){
   saves.push([url,q.get('page'),q.get('label'),q.get('pdfRevision')]);return route.fulfill({status:204});
  }
  if(!q.has('pdf')){
   lookups++;
   return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:old.url,pdf:old}});
  }
  downloads.push(q.getAll('pdfSource'));revisions.push(q.get('pdfRevision'));
  // Without a selection the current default is the other edition.
  if(url===old.url&&change!=='reordered'||url===copy.url&&change==='rotating')
   return route.fulfill({status:404,json:{code:'source_changed',pdf:url===copy.url?old:copy}});
  return route.fulfill({path:fixture,contentType:'application/pdf'});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 if(change==='rotating'){
  await expect(page.getByRole('button',{name:'重新定位原图'})).toBeVisible();
  await expect(page.getByRole('button',{name:/从我的 PDF 取图/})).toBeVisible();
  expect(saves).toEqual([]);
 }else{
  const source=change==='reordered'?old:copy;
  await expect(page.getByRole('img',{name:'Circuit layout for robust verification.'})).toBeVisible();
  await expect.poll(()=>saves).toHaveLength(1);
  expect(saves).toEqual([[source.url,'1','1',revisions.at(-1)]]);
  await expect(page.locator('a[href="'+source.url+'#page=1"]').first()).toBeVisible();
 }
 expect(downloads).toEqual(change==='reordered'?[[old.url]]:[[old.url],[copy.url]]);
 expect(lookups).toBe(1);
 expect(revisions.every(x=>/^[a-f0-9]{64}$/.test(x))).toBe(true);
 expect(new Set(revisions).size).toBe(downloads.length);
});

test('a short busy PDF then no download keeps the readable copy without fetching it twice',async({page})=>{
 const url='https://www.mdpi.com/1099-4300/19/7/364/pdf',other='https://arxiv.org/pdf/1706.02458';
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const actions=[];
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const q=new URL(route.request().url()).searchParams;
  if(route.request().method()==='POST'){actions.push('unexpected save');return route.abort()}
  if(q.has('pdf')){
   actions.push(q.get('pdfSource'));
   if(actions.length===1)return route.fulfill({status:429,headers:{'Retry-After':'1'}});
   if(q.get('pdfSource')===other)return route.fulfill({path:fixture,contentType:'application/pdf'});
   return route.fulfill({status:404,json:{code:'no_download'}});
  }
  return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:url,
   pdf:{url,version:'published',credit:'Author',figures:[]},
   alternatePdfs:[{url:other,version:'preprint',credit:'Author',figures:[{label:'9',caption:'Missing figure'}]}]}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(page.getByRole('button',{name:'重新定位原图'})).toBeVisible();
 await expect(page.getByRole('link',{name:'查看预印本 PDF'})).toHaveAttribute('href',other);
 expect(actions).toEqual([url,other,url]);
});

test('a busy PDF does not re-download a readable preprint without a matching figure',async({page})=>{
 const journal='https://www.mdpi.com/1099-4300/19/7/364/pdf',backup='https://arxiv.org/pdf/1706.02458';
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const downloads=[];
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const query=new URL(route.request().url()).searchParams;
  if(route.request().method()==='POST'){downloads.push('unexpected save');return route.abort()}
  if(query.has('pdf')){
   const url=query.get('pdfSource')||journal;
   downloads.push(url);
   return url===backup?route.fulfill({path:fixture,contentType:'application/pdf'}):route.fulfill({status:429,headers:{'Retry-After':'90'}});
  }
  return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:journal,
   pdf:{url:journal,version:'published',credit:'A. Author',figures:[]},
   alternatePdfs:[{url:backup,version:'preprint',credit:'A. Author',figures:[{label:'9',caption:'Missing figure'}]}]}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(page.getByRole('button',{name:'重新定位原图'})).toBeVisible();
 expect(downloads).toEqual([journal,backup]);
 await expect(page.getByRole('link',{name:'查看预印本 PDF'})).toHaveAttribute('href',backup);
 await expect(page.locator('.pi-paper-figure-state').filter({hasText:'查看预印本 PDF'})).toContainText('未能定位');
});

test('a short PDF Retry-After delays the one automatic recovery',async({page})=>{
 const url='https://arxiv.org/pdf/2610.00440v2',times=[];
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  if(route.request().method()==='POST')return route.fulfill({status:204});
  if(new URL(route.request().url()).searchParams.has('pdf')){
   times.push(Date.now());
   return times.length===1?route.fulfill({status:429,headers:{'Retry-After':'3'}}):route.fulfill({path:fixture,contentType:'application/pdf'});
  }
  return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:url,
   pdf:{url,version:'preprint',credit:'A. Author',figures:[]}}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(page.getByRole('img',{name:'Circuit layout for robust verification.'})).toBeVisible();
 expect(times).toHaveLength(2);
 expect(times[1]-times[0]).toBeGreaterThanOrEqual(2950);
});

test('a temporary PDF download failure recovers with the bundled PDF renderer',async({page})=>{
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const url='https://arxiv.org/pdf/2610.00440v2';
 let downloads=0;
 let savedOriginal,split;
 const receipt='/__acceptance/figure-bytes?id='+crypto.randomUUID();
 const originalUrl='/api/library-thumbnail?spaceId=acceptance-library&paperId='+paper.id+'&variant=pdf';
 await page.route(target=>target.pathname==='/api/library-thumbnail'&&target.searchParams.get('variant')==='pdf',route=>
  route.fulfill({body:savedOriginal,contentType:'image/png'}));
 await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const query=new URL(route.request().url()).searchParams;
  if(route.request().method()==='POST'){
   split=Number(query.get('thumbBytes'));
   expect(query.get('pdfSource')).toBe(url);
   expect(query.get('label')).toBe('1');
   expect(query.get('page')).toBe('1');
   return route.continue({url:new URL(receipt,route.request().url()).href});
  }
  if(query.has('pdf'))return ++downloads===1?route.fulfill({status:502}):route.fulfill({path:fixture,contentType:'application/pdf'});
  if(savedOriginal&&query.has('gallery'))return route.fulfill({json:{status:'available',figure:{url:originalUrl,
   label:'1',caption:'Circuit layout for robust verification.',sourceUrl:url+'#page=1',method:'pdf_crop',version:'preprint'}}});
  return route.fulfill({json:query.has('gallery')?{status:'source_only',figure:null,sourceUrl:url,sourceNote:'public_pdf',
   pdf:{url,version:'preprint',credit:'Test authors',figures:[]}}:{status:'unavailable',figure:null}});
 });
 await page.goto('/__acceptance/start');
 const worker=page.waitForResponse(response=>/\/pdf\.worker\.min[-.]/.test(new URL(response.url()).pathname));
 const uploaded=page.waitForResponse(response=>new URL(response.url()).pathname==='/__acceptance/figure-bytes'||
  response.request().method()==='POST'&&new URL(response.url()).pathname==='/api/paper-figure');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const image=page.getByRole('img',{name:'Circuit layout for robust verification.'});
 await expect(image).toBeVisible();
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(150);
 await expect(page.getByRole('link',{name:'查看 PDF 原页'})).toHaveAttribute('href',url+'#page=1');
 expect(downloads).toBe(2);
 expect(new URL((await worker).url()).origin).toBe(new URL(page.url()).origin);
 expect((await uploaded).status()).toBe(204);
 const record=await page.request.get(receipt);
 expect(record.status()).toBe(200);
 const bytes=await record.body();
 expect(bytes.subarray(0,4).toString()).toBe('RIFF');
 expect(bytes.subarray(8,12).toString()).toBe('WEBP');
 savedOriginal=bytes.subarray(split);
 expect(savedOriginal.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
 await page.evaluate(async()=>{for(const key of await caches.keys())await caches.delete(key)});
 await page.reload();
 await expect(image).toBeVisible();
 await expect(image).toHaveAttribute('src',originalUrl);
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(150);
 expect(downloads).toBe(2);
});

test('a publisher PDF link remains available while an alternate figure can be retried',async({page})=>{
 const pdfUrl='https://publisher.example.test/article.pdf';
 const attempts=[];
 await page.route(url=>url.hostname==='figures.example.test',route=>route.fulfill({contentType:'image/svg+xml',body:svg}));
 await page.route(url=>url.pathname==='/api/paper-figure',route=>{
  const query=new URL(route.request().url()).searchParams;
  if(query.get('paperId')!==paper.id)return route.continue();
  const retry=query.get('retry')==='1';
  if(query.has('gallery'))attempts.push(retry);
  return route.fulfill({json:retry?{status:'available',figure:{...figure('1','Verified alternate diagram'),version:'preprint'}}:
   {status:'source_only',sourceNote:'public_pdf',sourceUrl:pdfUrl,linkedFigures:[{label:'1',sourceUrl:pdfUrl+'#page=2'}]}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 await expect(page.getByRole('link',{name:'打开公开全文 PDF'})).toHaveAttribute('href',pdfUrl);
 await page.getByRole('button',{name:'重新查找',exact:true}).click();
 const image=page.getByRole('img',{name:'Verified alternate diagram'});
 await expectFigureWidth(image,480,true);
 expect(attempts).toEqual([false,true]);
});

test('a second PDF recovers a split Figure 2 caption past page fourteen and saves its source',async({page})=>{
 const primary='https://arxiv.org/pdf/2401.01234v1',backup='https://www.beilstein-journals.org/bjnano/content/pdf/test.pdf';
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-split-caption.pdf',import.meta.url));
 let stored,saveAttempts=0;
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const query=new URL(route.request().url()).searchParams;
  if(route.request().method()==='POST'){
   if(++saveAttempts===1)return route.fulfill({status:503});
   stored={source:query.get('pdfSource'),page:query.get('page'),label:query.get('label'),caption:decodeURIComponent(route.request().headers()['x-figure-caption'])};
   return route.fulfill({status:204});
  }
  if(query.has('pdf'))return query.get('pdfSource')===backup?route.fulfill({path:fixture,contentType:'application/pdf'}):route.fulfill({status:502});
  return route.fulfill({json:{status:'source_only',figure:null,sourceNote:'public_pdf',sourceUrl:primary,
   pdf:{url:primary,version:'preprint',credit:'Test author',figures:[]},
   alternatePdfs:[{url:backup,version:'published',credit:'Test author',figures:[]}]}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const image=page.getByRole('img',{name:'Optical cavity timing diagram.'});
 await expect.poll(()=>image.evaluate(el=>el.naturalWidth)).toBeGreaterThan(250);
 await expect.poll(()=>stored).toEqual({source:backup,page:'16',label:'2',caption:'Optical cavity timing diagram.'});
});

test('a private PDF restores its complete full-width figure on this device and never uploads it',async({page})=>{
 let uploads=0;
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,route=>{
  if(route.request().method()==='POST')uploads++;
  return route.fulfill({json:{status:'source_only',sourceNote:'subscription',sourceUrl:paper.url,figure:null}});
 });
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const panel=page.locator('.pi-private-figure');
 const input=panel.locator('input[type=file]');
 await input.setInputFiles(fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url)));
 await expect(panel).toContainText('文件题名与这篇论文不符');
 await input.setInputFiles(fileURLToPath(new URL('../fixtures/private-full-width-figure.pdf',import.meta.url)));
 const picture=panel.getByRole('img',{name:'Three stations connected by fiber.'});
 await expect.poll(()=>picture.evaluate(img=>{
  if(!img.naturalWidth)return [];
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
  return [.12,.49,.88].map(ratio=>Array.from(ctx.getImageData(canvas.width*ratio,canvas.height/2,1,1).data).slice(0,3));
 })).toEqual([[255,0,0],[0,128,0],[0,0,255]]);
 await expect(panel).toContainText('第 1 页');
 await page.reload();
 await expect(picture).toBeVisible();
 await panel.getByRole('button',{name:'移除本机存图'}).click();
 await page.reload();
 await expect(panel.getByRole('button',{name:/从我的 PDF 取图/})).toBeVisible();
 await expect(picture).toHaveCount(0);
 await expect.poll(()=>storedCropCount(page)).toBe(0);
 expect(uploads).toBe(0);
});

// The browser uses a synthetic PDF in the local fixture.
async function localPaper(page){
 const writes=[];
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,route=>
  route.fulfill({json:{status:'source_only',sourceNote:'subscription',sourceUrl:paper.url,figure:null}}));
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const panel=page.locator('.pi-private-figure');
 await expect(panel).toBeVisible();
 page.on('request',request=>{
  const path=new URL(request.url()).pathname;
  if(request.method()!=='GET'&&(
    path.includes('figure')||path.includes('thumbnail')||
    /octet-stream|application\/pdf|multipart/.test(request.headers()['content-type']||'')||
    /Three stations connected by fiber|%PDF-|data:image\/png;base64,/.test(request.postData()||'')
  ))writes.push(path);
 });
 const load=()=>panel.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../fixtures/private-full-width-figure.pdf',import.meta.url)));
 return {panel,writes,load};
}

async function storedCropCount(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('pi-private-paper-figures-v2');
  open.onupgradeneeded=()=>{open.transaction.abort();resolve(0)};
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const all=db.transaction('crops').objectStore('crops').getAll();
   all.onsuccess=()=>{
    for(const item of all.result){
     if(Object.keys(item).sort().join(',')!=='crop,title'||
        Object.keys(item.crop).sort().join(',')!=='caption,label,pageNumber,url'||
        !item.crop.url.startsWith('data:image/png;base64,'))return reject(Error('unexpected private storage fields'));
    }
    resolve(all.result.length);
   };
   all.onerror=()=>reject(all.error);
   db.close();
  };
 }));
}

test('a private crop is device-only and cleared when the browser signs out',async({page})=>{
 const {panel,writes,load}=await localPaper(page);
 await load();
 await expect(panel.getByRole('button',{name:'移除本机存图'})).toBeVisible();
 await expect.poll(()=>storedCropCount(page)).toBe(1);
 await page.evaluate(()=>{
  const form=document.createElement('form');
  form.method='post';form.action='/api/workspace-session?action=logout';
  document.body.append(form);form.submit();
 });
 await expect(page).toHaveURL(/\/signed-out/);
 await expect(page.getByRole('heading',{level:1})).toHaveText('已退出 Pi Research');
 await expect.poll(()=>storedCropCount(page)).toBe(0);
 expect(writes).toEqual([]);
});

test('interrupted private crop removal survives a reload and can be retried while storage is blocked',async({page})=>{
 // Override the factory prototype before navigation. A temporary wrapper
 // for window.indexedDB may not survive until a later open in WebKit.
 await page.addInitScript(()=>{
  const open=IDBFactory.prototype.open;
  const blocked=sessionStorage.getItem('qa-block-figure-delete')==='yes';
  window.privateCropTest=blocked?'blocked':'available';
  IDBFactory.prototype.open=function(name,...args){
   if(name==='pi-private-paper-figures-v2'){
    if(window.holdDelete)return {};
    if(blocked&&!window.allowDelete){
     window.deniedPrivateRemoval=true;
     throw new DOMException('Storage unavailable','SecurityError');
    }
   }
   return open.call(this,name,...args);
  };
 });
 const {panel,writes,load}=await localPaper(page);
 await load();
 const remove=panel.getByRole('button',{name:'移除本机存图'});
 await expect(remove).toBeVisible();
 await expect.poll(()=>storedCropCount(page)).toBe(1);
 expect(await page.evaluate(()=>window.privateCropTest)).toBe('available');
 await page.evaluate(()=>{
  window.holdDelete=true;
  sessionStorage.setItem('qa-block-figure-delete','yes');
 });
 await remove.click();
 await page.reload();
 expect(await page.evaluate(()=>window.privateCropTest)).toBe('blocked');
 const retry=panel.getByRole('button',{name:'重试移除本机存图'});
 await expect.poll(()=>page.evaluate(()=>window.deniedPrivateRemoval)).toBe(true);
 await expect(retry).toBeVisible();
 await expect(panel).toContainText('上次移除尚未完成');
 await expect(panel.getByRole('img')).toHaveCount(0);
 await page.evaluate(()=>{window.allowDelete=true});
 await expect.poll(()=>storedCropCount(page)).toBe(1);
 await retry.click();
 await expect(panel.getByRole('button',{name:/从我的 PDF 取图/})).toBeVisible();
 await expect.poll(()=>storedCropCount(page)).toBe(0);
 expect(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(key=>key.startsWith('pi-figure-removal:')))).toEqual([]);
 expect(writes).toEqual([]);
});

test('a private crop first saved by an earlier release can still be viewed and removed',async({page})=>{
 const {panel,writes}=await localPaper(page);
 const path='/__local-paper-figure/acceptance-library/'+encodeURIComponent(paper.id);
 const direct=page.url();
 // Stay within this document because temporary WebKit profiles can lose
 // old CacheStorage entries during navigation. Exercise the actual v1 API.
 await page.evaluate(()=>{location.hash='memory?space=acceptance-library'});
 await expect(panel).toHaveCount(0);
 await page.evaluate(async({path,title})=>{
  const canvas=document.createElement('canvas');
  const crop={url:canvas.toDataURL('image/png'),label:'1',pageNumber:2,caption:'Saved with a previous reader.'};
  const cache=await caches.open('pi-private-paper-figures-v1');
  await cache.put(path,Response.json({title,crop}));
 },{path,title:paper.title});
 const exists=()=>page.evaluate(async path=>!!(await caches.match(path,{cacheName:'pi-private-paper-figures-v1'})),path);
 expect(await exists()).toBe(true);
 await page.evaluate(url=>{location.hash=new URL(url).hash},direct);
 await expect(panel.getByRole('img',{name:'Saved with a previous reader.'})).toBeVisible();
 expect(await storedCropCount(page)).toBe(0);
 await panel.getByRole('button',{name:'移除本机存图'}).click();
 await expect(panel.getByRole('button',{name:/从我的 PDF 取图/})).toBeVisible();
 await expect.poll(exists).toBe(false);
 expect(writes).toEqual([]);
});

test('private PDF stays readable without local storage and explains the reload limit',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Unavailable','SecurityError')}}));
 const {panel,writes,load}=await localPaper(page);
 await load();
 await expect(panel.getByRole('img',{name:'Three stations connected by fiber.'})).toBeVisible();
 await expect(panel).toContainText('刷新后需重新选择 PDF');
 await expect(panel.getByRole('button',{name:'移除本机存图'})).toHaveCount(0);
 await panel.getByRole('button',{name:'关闭图片'}).click();
 await expect(panel.getByRole('button',{name:/从我的 PDF 取图/})).toBeVisible();
 expect(writes).toEqual([]);
});

test('the gallery fetches only the chosen images and keeps the source while a figure is slow',async({page})=>{
 const requested=[];
 let release;
 const pending=new Promise(done=>{release=done});
 await page.route(url=>url.hostname==='figures.example.test',async route=>{
  const file=new URL(route.request().url()).pathname;
  requested.push(file);
  if(file==='/2.svg')await pending;
  return route.fulfill({contentType:'image/svg+xml',body:svg});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
  route=>route.fulfill({json:galleryResult}));
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
  const gallery=page.getByRole('region',{name:'论文原图'});
  await gallery.scrollIntoViewIfNeeded();
  const first=gallery.locator('.pi-figure-slide').first();
  await expect.poll(()=>requested.includes('/2.svg')).toBe(true);
  await expect(first.getByRole('link',{name:'查看原文图注'})).toBeVisible();
  await expect(first.getByText(/正在载入原图/)).toBeVisible();
  expect(requested).toEqual(['/2.svg']);
  await expect(page.locator('.v2-paper-head h1')).toBeVisible();
  release();
  await expect(first.getByText(/点击放大/)).toBeVisible();
  await gallery.getByRole('group',{name:'选择图号'}).getByRole('button').last().click();
  await expect(gallery.getByRole('img',{name:'Instrument workflow'})).toBeInViewport();
  await expect.poll(()=>requested).toEqual(['/2.svg','/S1.svg']);
  await gallery.getByRole('button',{name:'图 2',exact:true}).click();
  await expect(first.getByRole('img')).toBeInViewport();
  expect(requested).toEqual(['/2.svg','/S1.svg']);
 }finally{release()}
});

test('a stalled figure allows a deliberate retry of just the unfinished panel without losing the source',async({page},testInfo)=>{
 if(testInfo.project.name==='mobile')await page.setViewportSize({width:320,height:740});
 const requested=[];
 let release;
 const stalled=new Promise(done=>{release=done});
 const lead={...galleryResult.figure,additionalUrls:[images+'panel.svg?edition=1']};
 await page.route(url=>url.hostname==='figures.example.test',async route=>{
  const u=new URL(route.request().url());
  requested.push(u.pathname+u.search);
  if(u.pathname==='/panel.svg'&&!u.searchParams.has('pi-figure-retry'))await stalled;
  await route.fulfill({contentType:'image/svg+xml',body:svg});
 });
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
  route=>route.fulfill({json:{...galleryResult,figure:lead}}));
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
  const gallery=page.getByRole('region',{name:'论文原图'});
  await gallery.scrollIntoViewIfNeeded();
  const first=gallery.locator('.pi-figure-slide').first();
  const enlarge=first.getByRole('button',{name:'放大原文图 2'});
  const retry=first.getByRole('button',{name:'重新加载未完成的图片'});
  await expect(first.getByText(/正在载入原图/)).toBeVisible();
  await expect(enlarge).toBeDisabled();
  await expect(retry).toHaveCount(0);
  await expect(retry).toBeVisible();
  await expect(first.getByRole('status')).toContainText('图片还没加载完整');
  await expect(first.getByRole('link',{name:'查看原文图注'})).toHaveAttribute('href',lead.sourceUrl);
  expect(requested.slice().sort()).toEqual(['/2.svg','/panel.svg?edition=1']);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await retry.click();
  await expect(first.getByText(/点击放大/)).toBeVisible();
  await expect(retry).toHaveCount(0);
  await expect(enlarge).toBeEnabled();
  expect(requested.slice().sort()).toEqual(['/2.svg','/panel.svg?edition=1','/panel.svg?edition=1&pi-figure-retry=1']);
  release();
  await expect.poll(()=>first.locator('img').evaluateAll(nodes=>nodes.filter(n=>n.complete&&n.naturalWidth>0).length)).toBe(2);
  await enlarge.click();
  const dialog=page.getByRole('dialog',{name:'原文图 2'});
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img').last()).toHaveAttribute('src',/edition=1&pi-figure-retry=1$/);
  await dialog.getByRole('button',{name:'关闭图片'}).click();
  await expect(enlarge).toBeFocused();
  await expect(first.getByRole('status')).toHaveCount(0);
 }finally{release()}
});

test('a direct figure choice shows its number, slot and caption together even when its image is late',async({page,isMobile})=>{
 const requested=[];
 const delay=Promise.withResolvers();
 await page.route(url=>url.hostname==='figures.example.test',async route=>{
  const file=new URL(route.request().url()).pathname;
  requested.push(file);
  if(file==='/5.svg')await delay.promise;
  await route.fulfill({contentType:'image/svg+xml',body:svg}).catch(()=>{});
 });
 const selection={status:'available',figure:figure('1','Overview'),moreFigures:[2,3,4,5,6,7].map(n=>figure(String(n),'Device '+n))};
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
   route=>route.fulfill({json:selection}));
 try{
  await page.goto('/__acceptance/start');
  await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
  const gallery=page.getByRole('region',{name:'论文原图'});
  const rail=gallery.locator('.pi-figure-rail');
  const choose=n=>gallery.getByRole('button',{name:'图 '+n,exact:true});
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.getByRole('img',{name:'Overview'})).toBeInViewport();
  await choose(5).evaluate(button=>{
   const gallery=button.closest('section'),rail=gallery.querySelector('.pi-figure-rail');
   // Observe the actual next paint. There must be no trip past
   // unrequested, empty slides when choosing a distant figure by number.
   window.figurePaint=new Promise(resolve=>button.addEventListener('click',()=>requestAnimationFrame(()=>{
    const slide=rail.children[4];
    const bounds=rail.getBoundingClientRect();
    resolve([button.getAttribute('aria-current'),gallery.querySelector('.pi-figure-gallery-position').textContent,
     !slide.inert,!!slide.querySelector('figcaption'),Math.abs(slide.getBoundingClientRect().left-bounds.left)<1]);
   }),{once:true}));
  });
  if(isMobile)await choose(5).tap();else await choose(5).click();
  expect(await page.evaluate(()=>window.figurePaint)).toEqual(['true','5 / 7',true,true,true]);
  await expect.poll(()=>requested).toEqual(['/1.svg','/5.svg']);
  await expect(rail.locator('.pi-figure-slide').nth(4)).toBeInViewport();
  await choose(5).focus();
  await page.keyboard.press('End');
  await expect(choose(7)).toBeFocused();
  await expect(choose(7)).toHaveAttribute('aria-current','true');
  await expect(gallery.getByRole('img',{name:'Device 7'})).toBeInViewport();
  const fifth=page.waitForResponse(images+'5.svg');
  delay.resolve();
  expect(await (await fifth).text()).toBe(svg);
  // WebKit may report the size at which it laid out an SVG. Check the
  // actual bytes above and decoding of that very source in the target slot.
  const image=rail.locator('.pi-figure-slide').nth(4).locator('img').first();
  await expect(image).toHaveAttribute('src',images+'5.svg');
  expect(await image.evaluate(async img=>{
   await img.decode();
   return img.complete && img.naturalWidth>0 && img.naturalHeight>0 && img.currentSrc===img.src;
  })).toBe(true);
  await expect(choose(7)).toHaveAttribute('aria-current','true');
  await expect(gallery.getByRole('img',{name:'Device 7'})).toBeInViewport();
  await page.keyboard.press('Home');
  await expect(choose(1)).toBeFocused();
  await expect(choose(1)).toHaveAttribute('aria-current','true');
  await expect(gallery.getByRole('img',{name:'Overview'})).toBeInViewport();
  expect(requested).toEqual(['/1.svg','/5.svg','/7.svg']);
 }finally{delay.resolve()}
});

test('scrolling to a distant slide on a fractional-width rail opens only the snapped image',async({page,isMobile})=>{
 const requested=[];
 await page.route(url=>url.hostname==='figures.example.test',async route=>{
 const file=new URL(route.request().url()).pathname;
 requested.push(file);
 await route.fulfill({contentType:'image/svg+xml',body:svg}).catch(()=>{});
 });
 const selection={status:'available',figure:figure('1','Overview'),moreFigures:[2,3,4,5,6,7].map(n=>figure(String(n),'Device '+n))};
 await page.route(url=>url.pathname==='/api/paper-figure'&&url.searchParams.get('paperId')===paper.id,
  route=>route.fulfill({json:selection}));
 await page.goto('/__acceptance/start');
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=today');
 const gallery=page.getByRole('region',{name:'论文原图'});
 const rail=gallery.locator('.pi-figure-rail');
 const choose=n=>gallery.getByRole('button',{name:'图 '+n,exact:true});
 await gallery.scrollIntoViewIfNeeded();
 await expect(gallery.getByRole('img',{name:'Overview'})).toBeInViewport();
 const geometry=await rail.evaluate(async viewport=>{
  viewport.style.width='246.5px';
  await new Promise(resolve=>requestAnimationFrame(resolve));
  const left=viewport.children[6].offsetLeft;
  viewport.scrollTo({left,behavior:'instant'});
  return Math.abs(left-viewport.clientWidth*6);
 });
 expect(geometry).toBeGreaterThan(1);
 await expect(choose(7)).toHaveAttribute('aria-current','true');
 await expect(gallery.getByRole('img',{name:'Device 7'})).toBeInViewport();
 await expect.poll(()=>requested).toEqual(['/1.svg','/7.svg']);
 if(isMobile){
  await rail.dispatchEvent('touchstart',{touches:[{identifier:4,clientX:40,clientY:100}]});
  await rail.dispatchEvent('touchend',{changedTouches:[{identifier:4,clientX:148,clientY:100}]});
 }else{
  await gallery.getByRole('button',{name:'上一张图'}).click();
 }
 await expect(choose(6)).toHaveAttribute('aria-current','true');
 await expect(gallery.getByRole('img',{name:'Device 6'})).toBeInViewport();
 await expect(gallery.getByRole('button',{name:'下一张图'})).toBeEnabled();
 expect(requested).toEqual(['/1.svg','/7.svg','/6.svg']);
});
