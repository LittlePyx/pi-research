import {test, expect} from "@playwright/test";
import {emptyBrowserSession} from './empty-browser.mjs';

const runtime = /\/rolldown-runtime-[\w-]+\.js$/;
const framework = /\/framework-[\w-]+\.js$/;
const input = page => page.getByRole("textbox", {name:"空间名称",exact:true});
const question = page => page.getByRole("textbox", {name:/研究方向/});
const text = "星团的多波段光谱\n包括红外观测";
const fresh = {mode:"browser",signedIn:false,linked:false,differentWorkspace:false,spaceCount:0};

// Fields can be editable before the empty directory request starts.
// Check the first action that actually needs a confirmed empty directory.
async function expectReadyToContinue(page) {
  await expect(page.locator("#pi-create-space")).toBeVisible();
  await input(page).fill("声学分析");
  await question(page).fill(text);
  await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
  await expect(input(page)).toHaveValue("声学分析");
  await expect(question(page)).toHaveValue(text);
}

async function hold(page, {failure=false, session=fresh, second=false, target="/"}={}) {
  const entry = Promise.withResolvers(), companion = Promise.withResolvers(), events = [];
  const state = {visits:0,held:0,checks:0,lists:0,writes:0};
  page.on("request", r => {if(r.isNavigationRequest()) state.visits++;});
  await page.route(runtime, async route => {
    state.held++;
    await entry.promise;
    if(failure==="syntax")return route.fulfill({status:200,contentType:"text/javascript",body:"export const invalid = )"}).catch(()=>{});
    if(failure==="empty")return route.fulfill({status:200,contentType:"text/javascript",body:""}).catch(()=>{});
    if(failure) return route.fulfill({status:503,contentType:"text/plain",body:"unavailable"}).catch(()=>{});
    await route.continue().catch(()=>{});
  });
  if (second) await page.route(framework, async route => {
    state.held++;
    await companion.promise;
    await route.continue().catch(()=>{});
  });
  await page.route("**/api/**", route => {
    const r=route.request(), path=new URL(r.url()).pathname;
    events.push([r.method(),path]);
    if (path==="/api/workspace-session" && r.method()==="POST" && r.postDataJSON().action==="initialize") {
      state.checks++;
      return route.fulfill({json:session===fresh?emptyBrowserSession(r):session});
    }
    if (path==="/api/spaces" && r.method()==="GET") {
      state.lists++;
      return route.fulfill({json:{spaces:[],deletedSpaces:[],deletionAvailable:true,modelConfigured:false}});
    }
    state.writes++;
    return route.abort();
  });
  await page.goto(target,{waitUntil:"commit"});
  return {state,events,release:()=>entry.resolve(),other:()=>companion.resolve()};
}

test("an isolated runtime delay counts time already spent opening the page",async({page})=>{
  const start=new Date("2026-02-12T12:00:00.000Z");
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+1000));
  // Playwright's clock returns empty timing lists. Replay only the native
  // resource entries observed on this navigation, without inventing hits.
  await page.addInitScript(()=>{
    const resources=[];
    new PerformanceObserver(list=>resources.push(...list.getEntries())).observe({type:"resource",buffered:true});
    performance.getEntriesByName=(name,type)=>resources.filter(r=>r.name===name&&(!type||type===r.entryType));
    performance.getEntriesByType=type=>resources.filter(r=>type===r.entryType);
  });
  const {state,release}=await hold(page);
  try {
    await page.locator("#pi-first-draft").waitFor({state:"attached"});
    await expect.poll(()=>page.evaluate(()=>{
      const urls=new Set(Array.from(document.querySelectorAll('script[type="module"][src],link[rel="modulepreload"]'),
        n=>n.src||n.href).filter(url=>url.includes("/_next/static/chunks/")&&!url.includes("rolldown-runtime-")));
      return urls.size>=2&&Array.from(urls).every(url=>performance.getEntriesByName(url,"resource").at(-1)?.decodedBodySize>0);
    })).toBe(true);
    await page.clock.runFor(400);
    await expect.poll(()=>state.checks,{timeout:2200}).toBe(1);
    await page.clock.runFor(320);
    await expect(input(page)).toBeVisible({timeout:2200});
    expect(state).toEqual({visits:1,held:1,checks:1,lists:0,writes:0});
  } finally {release();await page.clock.resume();}
  await expectReadyToContinue(page);
  expect(state).toEqual({visits:1,held:1,checks:1,lists:1,writes:0});
});

test("a lone delayed runtime lets a verified new guest type before loading the list",async({page})=>{
  const {state,events,release}=await hold(page);
  try {
    await expect(input(page)).toBeVisible({timeout:4500});
    await input(page).fill("延迟网络");
    await question(page).fill(text);
    await question(page).evaluate(element=>{element.setSelectionRange(2,5);window.originalField=element;});
    await expect(page.locator("form")).toHaveCount(0);
    expect(state).toEqual({visits:1,held:1,checks:1,lists:0,writes:0});
  } finally {release();}
  await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
  await expect(input(page)).toHaveValue("延迟网络");
  await expect(question(page)).toHaveValue(text);
  await expect(question(page)).toBeFocused();
  expect(await question(page).evaluate(f=>[f===window.originalField,f.selectionStart,f.selectionEnd])).toEqual([true,2,5]);
  expect(events).toEqual([["POST","/api/workspace-session"],["GET","/api/spaces"]]);
});

test("a runtime that recovers during a slow guest check unlocks only the two local fields", async ({page}) => {
  const entry=Promise.withResolvers(), access=Promise.withResolvers(), events=[];
  await page.route(runtime, async route=>{
    await entry.promise;
    await route.continue().catch(()=>{});
  });
  await page.route("**/api/**", async route=>{
    const request=route.request(), path=new URL(request.url()).pathname;
    events.push([request.method(),path]);
    if(path==="/api/workspace-session"&&request.method()==="POST"&&request.postDataJSON().action==="initialize"){
      await access.promise;
      return route.continue().catch(()=>{});
    }
    if(path==="/api/spaces"&&request.method()==="GET")return route.continue();
    await route.abort();
  });
  const check=[["POST","/api/workspace-session"]];
  try {
    await page.goto("/",{waitUntil:"commit"});
    await expect.poll(()=>events).toEqual(check);
    await page.waitForFunction(()=>{
      const visit=window.__piFirstVisit;
      return visit && performance.now()>Math.max(1150,visit.startedAt+300);
    },null,{timeout:3500,polling:50});
    await expect(input(page)).toHaveCount(0);
    entry.resolve();
    await expect(input(page)).toBeVisible({timeout:3500});
    await input(page).fill("迟到的脚本");
    await question(page).fill(text);
    await question(page).evaluate(el=>{window.sameField=el; el.setSelectionRange(3,6)});
    await expect(page.locator("form")).toHaveCount(0);
    expect(events).toEqual(check);
  } finally {entry.resolve();access.resolve()}
  await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
  await expect(input(page)).toHaveValue("迟到的脚本");
  await expect(question(page)).toHaveValue(text);
  await expect(question(page)).toBeFocused();
  expect(await question(page).evaluate(el=>[el===window.sameField,el.selectionStart,el.selectionEnd])).toEqual([true,3,6]);
  expect(events).toEqual([...check,["GET","/api/spaces"]]);
});

test("a timer cannot establish a visitor while a second startup file is pending",async({page})=>{
  const {state,release,other}=await hold(page,{second:true});
  try {
    await expect.poll(()=>state.held).toBe(2);
    await page.locator("#pi-first-draft").waitFor({state:"attached"});
    await page.evaluate(()=>new Promise(r=>setTimeout(r,1250)));
    expect(state.checks).toBe(0);
    expect(await page.evaluate(()=>localStorage.getItem("pi-anonymous-workspace"))).toBeNull();
    other();
    await expect(input(page)).toBeVisible({timeout:4500});
    expect(state).toEqual({visits:1,held:2,checks:1,lists:0,writes:0});
  } finally {other();release();}
  await expectReadyToContinue(page);
  expect(state).toEqual({visits:1,held:2,checks:1,lists:1,writes:0});
});

for(const failure of ["503","empty","syntax"])test("a late runtime failure cannot discard edits or run another initialization - "+failure,async({page})=>{
  const {state,release}=await hold(page,{failure});
  try {
    await expect(input(page)).toBeVisible({timeout:4500});
    await input(page).fill("观察网络");
    await question(page).fill(text);
  } finally {release();}
  await expect(page.getByRole("button",{name:"带上文字重试",exact:true})).toBeVisible();
  await expect(input(page)).toHaveValue("观察网络");
  await expect(question(page)).toHaveValue(text);
  expect(state).toEqual({visits:1,held:1,checks:1,lists:0,writes:0});
});

test("an existing identity never gets an empty draft from the delayed runtime path",async({page})=>{
  const {state,release}=await hold(page,{session:{...fresh,mode:"locked",spaceCount:1}});
  try {
    await expect.poll(()=>state.checks,{timeout:4500}).toBe(1);
    await expect(input(page)).toHaveCount(0);
    expect(state.lists).toBe(0);
  } finally {release();}
  await page.waitForLoadState("load");
  await expect(input(page)).toHaveCount(0);
  expect(state.checks).toBe(1);
  expect(state.lists).toBe(0);
});

test("a disconnected runtime is detected even when another deferred script holds its error event",async({page})=>{
  const barrier=Promise.withResolvers();
  let docs=0, blocked=0, scripts=0;
  const checks=[],lists=[];
  await page.route(url=>url.pathname==="/",async route=>{
    if(!route.request().isNavigationRequest() || ++docs!==1)return route.continue();
    const response=await route.fetch(), html=await response.text();
    await route.fulfill({response,body:html.replace("<head>",'<head><script defer src="/ordering.js"></script>')});
  });
  await page.route("**/ordering.js",async route=>{
    blocked++;
    await barrier.promise;
    await route.fulfill({contentType:"text/javascript",body:"/* released */"}).catch(()=>{});
  });
  await page.route(runtime,route=>++scripts===1?route.abort("connectionfailed"):route.continue());
  page.on("request",req=>{
    const path=new URL(req.url()).pathname;
    if(path==="/api/workspace-session")checks.push(docs);
    if(path==="/api/spaces")lists.push(docs);
  });
  try{
    await page.goto("/",{waitUntil:"commit"});
    await expect.poll(()=>blocked).toBe(1);
    // Do not unblock script execution to get the error event. A retry
    // needs a real failure signal from this request, never a timeout.
    await expect.poll(()=>docs,{timeout:10000}).toBe(2);
    await expect(input(page)).toBeVisible();
    await input(page).fill("恢复后输入");
    await expect(page.locator('#pi-create-space button[type="submit"]')).toBeEnabled();
    await expect(input(page)).toHaveValue("恢复后输入");
    expect(scripts).toBe(2);
    expect(docs).toBe(2);
    expect(checks).toEqual([2]);
    expect(lists).toEqual([2]);
  }finally{barrier.resolve()}
});

test("a failed runtime during the last companion's disconnect grace creates no visitor",async({page})=>{
  const start=new Date("2026-02-12T12:00:00Z");
  await page.clock.install({time:start});
  await page.clock.pauseAt(new Date(start.getTime()+1000));
  await page.addInitScript(()=>{
    // The installed clock hides the native time line. Keep only actual
    // arrivals, recorded on the test clock shared with the grace timer.
    const resources=[];
    new PerformanceObserver(list=>{
      for(const r of list.getEntries()){
        resources.push({name:r.name,entryType:r.entryType,initiatorType:r.initiatorType,
          decodedBodySize:r.decodedBodySize,responseStatus:r.responseStatus,responseEnd:performance.now()});
      }
    }).observe({type:"resource",buffered:true});
    performance.getEntriesByName=(name,type)=>resources.filter(r=>r.name===name&&(!type||type===r.entryType));
    performance.getEntriesByType=type=>type==="navigation"?[{domInteractive:1}]:resources.filter(r=>r.entryType===type);
  });
  const {state,release,other}=await hold(page,{second:true,failure:true});
  try{
    await expect.poll(()=>state.held).toBe(2);
    await expect.poll(()=>page.evaluate(()=>document.readyState)).toBe("interactive");
    await page.clock.runFor(800);
    other();
    await expect.poll(()=>page.evaluate(()=>{
      const urls=[...document.querySelectorAll('script[type="module"][src],link[rel="modulepreload"]')]
        .map(el=>el.src||el.href).filter(url=>url.includes("/_next/static/chunks/")&&!url.includes("rolldown-runtime-"));
      return urls.some(url=>url.includes("/framework-")) &&
        urls.every(url=>performance.getEntriesByName(url,"resource").at(-1)?.decodedBodySize>0);
    })).toBe(true);
    await page.clock.runFor(160);
    release();
    await expect.poll(()=>page.evaluate(()=>Boolean(window.__piBootFailed))).toBe(true);
    await page.clock.runFor(180);
    expect(await page.evaluate(()=>localStorage.getItem("pi-anonymous-workspace"))).toBeNull();
    expect(state).toEqual({visits:1,held:2,checks:0,lists:0,writes:0});
  } finally {other();release()}
});

test("a second delayed runtime after automatic recovery must arrive before a guest can start",async({page})=>{
  await page.addInitScript(()=>sessionStorage.setItem("pi:bootstrap-reload-at",String(Date.now())));
  const {state,release}=await hold(page);
  try {
    await page.locator("#pi-first-draft").waitFor({state:"attached"});
    await page.evaluate(()=>new Promise(r=>setTimeout(r,1200)));
    expect(state).toEqual({visits:1,held:1,checks:0,lists:0,writes:0});
    expect(await page.evaluate(()=>localStorage.getItem("pi-anonymous-workspace"))).toBeNull();
  } finally {release();}
  await expectReadyToContinue(page);
  expect(state).toEqual({visits:1,held:1,checks:1,lists:1,writes:0});
});

test("the delayed runtime path still leaves recovery links alone",async({page})=>{
  const {state,release}=await hold(page,{target:"/?workspace-access=1",session:{...fresh,mode:"locked"}});
  try {
    await page.locator("#pi-first-draft").waitFor({state:"attached"});
    await page.evaluate(()=>new Promise(r=>setTimeout(r,1250)));
    expect(state.checks).toBe(0);
    expect(await page.evaluate(()=>localStorage.getItem("pi-anonymous-workspace"))).toBeNull();
  } finally {release();}
  await page.waitForLoadState("load");
  await expect(input(page)).toHaveCount(0);
  expect(state.lists).toBe(0);
});
