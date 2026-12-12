import {expectCenteredDialog} from './assert-centered-dialog.mjs';
import {test,expect} from '@playwright/test';
import {fileURLToPath} from 'node:url';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

const paper=sample.sources[0];
const images='https://figures.example.test/';
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><rect width="480" height="240" fill="teal"/></svg>';
const figure=(label,caption)=>({label,caption,url:images+label+'.svg',sourceUrl:paper.url+'#figure-'+label});
const galleryResult={status:'available',figure:figure('2','Experimental setup'),moreFigures:[figure('1','Main result'),figure('S1','Instrument workflow')]};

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
 await expect(state.getByRole('link',{name:'查看已核对的全文'})).toHaveAttribute('href','https://arxiv.org/html/2405.01332v2');
 expect(lookups).toBe(0);
});

test('the library retries a temporary failure and replaces a dead image with an open figure',async({page,request})=>{
 const calls=[];
 let useSavedPreview=false;
 const auditUrl='/api/library?format=figure-audit&spaceId=acceptance-library';
 // Only the page receives the simulated previews. Snapshot the actual
 // publication record first, including any prior definitive source miss.
 await page.request.get('/__acceptance/start',{maxRedirects:0});
 const before=await (await page.request.get(auditUrl)).json();
 const stored=before.papers.find(item=>item.paperId===paper.id);
 expect(stored.sourceUrl).toBe(paper.url);
 expect(['unchecked','temporary_failure','unresolved']).toContain(stored.outcome);
 await page.route(url=>url.pathname==='/api/library/search',async route=>{
  if(!useSavedPreview||route.request().method()!=='GET')return route.continue();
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
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBe(480);
 expect(calls).toEqual(['initial','retry','alternate']);
 useSavedPreview=true;
 calls.length=0;
 await page.reload();
 await row.scrollIntoViewIfNeeded();
 await expect(image).toHaveAttribute('src',images+'2.svg');
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBe(480);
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
  await expect.poll(()=>cover.evaluate(img=>img.naturalWidth)).toBe(source.width);
  if(!source.arxiv){
   await card.getByRole('button',{name:'放大原文图 '+(source.lead||'1'),exact:true}).click();
   const original=page.getByRole('dialog',{name:'原文图 '+(source.lead||'1'),exact:true});
   await expect.poll(()=>original.getByRole('img').evaluate(img=>img.naturalWidth)).toBe(source.width);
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
  await expect.poll(()=>gallery.locator('.pi-figure-slide').first().getByRole('img').evaluate(img=>img.naturalWidth)).toBe(source.width);
  await expect(gallery.locator('.pi-figure-slide').first().locator('figcaption')).toContainText(source.version);
  if(source.setup){
   const setup=gallery.getByRole('button',{name:'图 '+source.setup,exact:true});
   await setup.click();
   await expect(setup).toHaveAttribute('aria-current','true');
   await expect(gallery.getByRole('img',{name:new RegExp(source.setupCaption)})).toBeInViewport();
  }
  if(source.verifyReload){
   await page.reload();
   await expect(gallery.locator('.pi-figure-slide').first().getByRole('img')).toHaveAttribute('src',/^\/brief-demo\/rahmouni-fiber-coexistence-figure-1\.png$/);
   await expect.poll(()=>gallery.locator('.pi-figure-slide').first().getByRole('img').evaluate(img=>img.naturalWidth)).toBe(source.width);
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
  await expect.poll(()=>cover.evaluate(image=>image.naturalWidth)).toBe(480);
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
  await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBe(480);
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
 await expect.poll(()=>found.evaluate(image=>image.naturalWidth)).toBe(480);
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

test('a temporary PDF download failure recovers with the bundled PDF renderer',async({page})=>{
 const fixture=fileURLToPath(new URL('../fixtures/paper-figure-recovery.pdf',import.meta.url));
 const url='https://arxiv.org/pdf/2610.00440v2';
 let downloads=0;
 let savedOriginal;
 const originalUrl='/api/library-thumbnail?spaceId=acceptance-library&paperId='+paper.id+'&variant=pdf';
 await page.route(target=>target.pathname==='/api/library-thumbnail'&&target.searchParams.get('variant')==='pdf',route=>
  route.fulfill({body:savedOriginal,contentType:'image/png'}));
 await page.route('https://cdn.jsdelivr.net/**',route=>route.abort());
 await page.route(target=>target.pathname==='/api/paper-figure'&&target.searchParams.get('paperId')===paper.id,route=>{
  const query=new URL(route.request().url()).searchParams;
  if(route.request().method()==='POST'){
   const bytes=route.request().postDataBuffer(), split=Number(query.get('thumbBytes'));
   expect(query.get('pdfSource')).toBe(url);
   expect(query.get('label')).toBe('1');
   expect(query.get('page')).toBe('1');
   expect(bytes.subarray(8,12).toString()).toBe('WEBP');
   savedOriginal=bytes.subarray(split);
   expect(savedOriginal.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
   return route.fulfill({status:204});
  }
  if(query.has('pdf'))return ++downloads===1?route.fulfill({status:502}):route.fulfill({path:fixture,contentType:'application/pdf'});
  if(savedOriginal&&query.has('gallery'))return route.fulfill({json:{status:'available',figure:{url:originalUrl,
   label:'1',caption:'Circuit layout for robust verification.',sourceUrl:url+'#page=1',method:'pdf_crop',version:'preprint'}}});
  return route.fulfill({json:query.has('gallery')?{status:'source_only',figure:null,sourceUrl:url,sourceNote:'public_pdf',
   pdf:{url,version:'preprint',credit:'Test authors',figures:[]}}:{status:'unavailable',figure:null}});
 });
 await page.goto('/__acceptance/start');
 const worker=page.waitForResponse(response=>/\/pdf\.worker\.min[-.]/.test(new URL(response.url()).pathname));
 await page.goto('/#paper/'+paper.id+'?space=acceptance-library&from=library');
 const image=page.getByRole('img',{name:'Circuit layout for robust verification.'});
 await expect(image).toBeVisible();
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBeGreaterThan(150);
 await expect(page.getByRole('link',{name:'查看 PDF 原页'})).toHaveAttribute('href',url+'#page=1');
 expect(downloads).toBe(2);
 expect(new URL((await worker).url()).origin).toBe(new URL(page.url()).origin);
 await expect.poll(()=>savedOriginal?.length||0).toBeGreaterThan(0);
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
 await expect.poll(()=>image.evaluate(element=>element.naturalWidth)).toBe(480);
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
 expect(uploads).toBe(0);
});
