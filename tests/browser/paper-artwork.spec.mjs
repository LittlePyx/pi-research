import {test,expect} from '@playwright/test';
import sample from '../fixtures/library-comparison.json' with {type:'json'};

const paper=sample.sources[0];

test("late or missing artwork leaves the original, the text and the note editor usable", async({page,isMobile})=>{
  if(isMobile) await page.setViewportSize({width:320,height:780});
  const hold=Promise.withResolvers(), writes=[],today=[];
  let downloads=0, visits=0, lookups=0;
  await page.route(/\/paper-artwork-[\w-]+\.js$/, async route=>{
    downloads++;
    await hold.promise;
    await route.fulfill({status:503,contentType:"text/plain",body:"offline"}).catch(()=>{});
  });
  page.on("request",request=>{
    if(request.isNavigationRequest() && request.frame()===page.mainFrame()) visits++;
    const path=new URL(request.url()).pathname;
    if(path==="/api/paper-figure") lookups++;
    if(path==="/api/task-brief"||/\/research-entry-[\w-]+\.js$/.test(path))today.push(path);
  });
  await page.route(url=>url.pathname==="/api/library", route=>{
    if(route.request().method()!=="PATCH") return route.continue();
    const {paperId,note,status}=route.request().postDataJSON();
    writes.push([paperId,note]);
    return route.fulfill({json:{ok:true,status,note:note.trim()}});
  });
  await page.request.get("/__acceptance/start",{maxRedirects:0});
  const note="核对有反馈和无反馈的条件。";
  const edit=page.locator(".pi-paper-reading-tools textarea");
  const panel=name=>page.locator("nav.pi-paper-panel-navigation").getByRole("button",{name,exact:true});
  try {
    await page.goto("/#paper/"+paper.id+"?space=acceptance-library&from=library",{waitUntil:"commit"});
    await expect(page.locator(".v2-paper-head h1")).toHaveText(paper.title);
    await expect.poll(()=>downloads).toBe(1);
    await expect(page.locator("a.v2-original-link")).toHaveAttribute("href",paper.url);
    await expect(page.locator(".pi-paper-abstract")).toContainText(paper.abstractText.slice(0,24));
    await panel("笔记").click();
    await edit.fill(note);
    await expect(edit).toBeFocused();
  } finally {hold.resolve();}
  await page.waitForLoadState("load");
  await expect(edit).toHaveValue(note);
  await expect(edit).toBeFocused();
  await page.getByRole("button",{name:"保存笔记",exact:true}).click();
  await expect.poll(()=>writes).toEqual([[paper.id,note]]);
  await panel("阅读").click();
  await expect(page.getByText("图表暂未载入，可以继续阅读正文或查看原文。")).toBeVisible();
  await expect(page.locator(".pi-paper-abstract")).toContainText(paper.abstractText.slice(0,24));
  expect(today).toEqual([]);
  expect({visits,downloads,lookups}).toEqual({visits:1,downloads:1,lookups:0});
});

test("library opens and recovers a broken saved preview without the reading module",async({page,isMobile})=>{
  if(isMobile) await page.setViewportSize({width:320,height:780});
  const jobs=[],prefix="https://figures.example.test/preview-",requested=[];
  let previews=0;
  await page.route(/\/paper-artwork-[\w-]+\.js$/,route=>{
    requested.push(route.request().url());
    return route.fulfill({status:503,body:"offline"});
  });
  await page.route(url=>url.pathname==="/api/library/search", async route=>{
    if(route.request().method()!=="POST"||new URL(route.request().url()).search!=="?lookup=1")return route.continue();
    const response=await route.fetch(),body=await response.json();
    const thumbnail={url:prefix+"bad.svg",sourceUrl:paper.url,label:"1",caption:"Missing saved preview"};
    previews++;
    return route.fulfill({response,json:{...body,papers:body.papers.map(p=>p.id===paper.id?{...p,thumbnail}:p)}});
  });
  await page.route(prefix+"**",route=>route.request().url().endsWith("bad.svg")
    ?route.fulfill({status:404}):route.fulfill({contentType:"image/svg+xml",body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="240"><rect width="480" height="240" fill="teal"/></svg>'}));
  await page.route(url=>url.pathname==="/api/paper-figure",route=>{
    const query=new URL(route.request().url()).searchParams;
    if(!query.has("thumbnail")||query.get("paperId")!==paper.id)return route.fulfill({json:{status:"unavailable",figure:null}});
    jobs.push(query.has("tier")?"alternate":"other");
    return route.fulfill({json:{status:"available",figure:{url:prefix+"ok.svg",sourceUrl:paper.url,label:"2",caption:"Alternate figure"}}});
  });
  await page.goto("/__acceptance/start");
  const row=page.locator('[data-library-paper="'+paper.id+'"]');
  await row.scrollIntoViewIfNeeded();
  const cover=row.locator(".pi-library-thumbnail img");
  await expect(cover).toHaveAttribute("src",prefix+"ok.svg");
  // WebKit reports the fitted width for a row SVG. Verify this element
  // loaded, then decode its source independently of the narrow layout.
  await expect(cover).toBeVisible();
  await expect.poll(()=>cover.evaluate(async image=>{
    if(!image.complete||!image.naturalWidth)return 0;
    const full=new Image();full.src=image.currentSrc;
    await full.decode();return full.naturalWidth;
  })).toBe(480);
  expect(previews).toBeGreaterThan(0);
  expect(jobs).toEqual(["alternate"]);
  expect(requested).toEqual([]);
});
