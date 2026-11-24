import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

test('Today reads one published issue across routes and only changes after a manual scan',async({page})=>{
 const [first,second]=sample.sources;
 const issue=(source,id,day)=>({snapshotId:id,capturedAt:`2026-10-${day}T08:00:00Z`,job:{trigger:'manual'},scope:{problemId:null},
  summary:{briefDate:`2026-10-${day}`,overviewZh:'从保存的摘要证据选择论文。',overviewEn:''},records:[{paperId:source.id,title:source.title,selected:true,
   signalZh:'冻结的入选理由',url:source.url,authors:source.authors,queries:[],abstractText:''}],currentStates:[],
  coverage:{bounded:false,capturedCount:1,candidateCount:1,reviewCount:1}});
 const original=issue(first,'edition-first','20'),next=issue(second,'edition-next','21');
 let current=original,scans=[];
 await page.route(url=>url.pathname==='/api/task-brief'&&url.searchParams.has('archive'),route=>{
  const id=new URL(route.request().url()).searchParams.get('editionId');
  return route.fulfill({json:{brief:id===original.snapshotId?original:current,archive:{
   currentId:current.snapshotId,
   editions:(current===original?[original]:[next,original]).map(item=>({id:item.snapshotId,date:item.summary.briefDate,publishedAt:item.capturedAt,trigger:'manual'})),
   changes:current===next&&id!==original.snapshotId?{added:1,removed:1}:null,
  }}});
 });
 await page.route(url=>url.pathname==='/api/monitor',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  const start=route.request().postDataJSON();
  scans.push(start);
  current=next;
  const saved=await page.request.get('/api/monitor?spaceId=acceptance-library');
  const body=await saved.json();
  return route.fulfill({json:{...body,monitor:{...body.monitor,status:'ready',lastRunAt:'2026-10-21T08:00:00Z'}}});
 });
 const today='/#today?space=acceptance-library';
 const featured=page.getByRole('region',{name:'本期主推',exact:true});
 await page.goto('/__acceptance/start');
 await page.goto(today);
 await expect(featured).toContainText(first.title);
 await page.reload();
 await expect(featured).toContainText(first.title);
 await page.goto('/#library?space=acceptance-library');
 await page.goto(today);
 await expect(featured).toContainText(first.title);
 expect(scans).toEqual([]);
 await page.getByRole('button',{name:'扫描新文献',exact:true}).click();
 await expect(featured).toContainText(second.title);
 await expect(page.getByText('较上期新增 1 篇，移出 1 篇',{exact:false})).toBeVisible();
 expect(scans.map(({trigger,action})=>({trigger,action}))).toEqual([{trigger:'manual',action:'start'}]);
 await page.getByRole('combobox',{name:'快报期次',exact:true}).selectOption(original.snapshotId);
 await expect(page).toHaveURL(/edition=edition-first/);
 await expect(featured).toContainText(first.title);
 await featured.getByRole('button',{name:'阅读与笔记 →'}).click();
 await expect(page).toHaveURL(/#paper\//);
 await page.goBack();
 await expect(page).toHaveURL(/edition=edition-first/);
 await expect(featured).toContainText(first.title);
 await page.reload();
 await expect(featured).toContainText(first.title);
 expect(scans).toHaveLength(1);
});
