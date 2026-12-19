import {test,expect} from "@playwright/test";

const modules=/\/_next\/static\/chunks\/[^/]+\.js$/;
const name=p=>p.getByRole("textbox",{name:"空间名称",exact:true});
const topic=p=>p.getByRole("textbox",{name:/研究方向/});
const subject="星团光谱\n低分辨率和近红外";
const stored=page=>page.evaluate(()=>[localStorage.getItem("pi-anonymous-workspace"),localStorage.getItem("pi-active-space")]);

async function holdScripts(page,held=()=>true) {
 const gate=Promise.withResolvers();
 const api=[],scripts=[],errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("request",req=>{
   const path=new URL(req.url()).pathname;
   if(path.startsWith("/api/"))api.push([path,req.method(),req.headers()["x-pi-local-draft"],req.postData()]);
 });
 await page.route(modules,async route=>{
   const src=route.request().url();
   if(!held(src))return route.continue();
   scripts.push(src);
   const fail=await gate.promise;
   if(fail&&src.includes("/rolldown-runtime-"))return route.fulfill({status:503,body:"temporarily unavailable"}).catch(()=>{});
   await route.continue().catch(()=>{});
 });
 return {api,scripts,errors,release:gate.resolve};
}

async function write(page,state) {
 await page.goto("/",{waitUntil:"commit"});
 await expect(name(page)).toBeVisible({timeout:3400});
 expect(state.scripts.length).toBeGreaterThan(1);
 await name(page).fill("近红外样本");
 await name(page).press("Enter");
 await topic(page).fill(subject);
 await topic(page).evaluate(e=>{window.typedHere=e;e.setSelectionRange(2,6)});
 await expect(page.locator("form, a[href^='/signin-with-chatgpt']")).toHaveCount(0);
 await expect(page.getByRole("button",{name:"带上文字重试"})).toHaveCount(0);
 expect(await stored(page)).toEqual([null,null]);
 expect(state.api).toEqual([]);
}

for(const [label,held] of [
 ["a delayed group of scripts",()=>true],
 ["a delayed runtime and framework",url=>/\/(?:rolldown-runtime|framework)-/.test(url)],
 ["a delayed runtime and entry",url=>/\/(?:rolldown-runtime|index)-/.test(url)],
 ["all scripts except recovery",url=>!url.includes("/recovery-")],
])test(label+" allows two unsent fields before a visitor exists",async({page})=>{
 const state=await holdScripts(page,held);
 try{
   await write(page,state);
   if(label!=="a delayed group of scripts"){
     const arrived=await page.evaluate(()=>performance.getEntriesByType("resource").filter(r=>
       r.name.includes("/_next/static/chunks/")&&r.name.endsWith(".js")&&r.decodedBodySize>0).map(r=>r.name));
     expect(arrived.some(url=>!held(url))).toBe(true);
     expect(arrived.some(held)).toBe(false);
   }
 }finally{state.release(false)}
 await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
 await expect(name(page)).toHaveValue("近红外样本");
 await expect(topic(page)).toHaveValue(subject);
 await expect(topic(page)).toBeFocused();
 expect(await topic(page).evaluate(e=>[e===window.typedHere,e.selectionStart,e.selectionEnd])).toEqual([true,2,6]);
 expect(state.api.map(row=>row.slice(0,2))).toEqual([["/api/workspace-session","POST"],["/api/spaces","GET"]]);
 expect(state.api[0][2]).toBe("1");
 expect(JSON.stringify(state.api)).not.toMatch(/光谱|近红外/);
 expect(state.errors).toEqual([]);
});

test("the first runtime failure preserves these fields without a guest or automatic reload",async({page})=>{
 const state=await holdScripts(page);
 try{await write(page,state)}finally{state.release(true)}
 await expect(page.getByRole("button",{name:"放弃输入并刷新"})).toBeVisible();
 await expect(topic(page)).toHaveValue(subject);
 expect(state.api).toEqual([]);
 expect(await stored(page)).toEqual([null,null]);
 await expect(page.getByRole("button",{name:"带上文字重试"})).toHaveCount(0);
});

test("an ownership change during the delayed group closes these fields before initialization",async({page})=>{
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","a-different-visitor-0123456789123"));
 }finally{state.release(false)}
 await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
 await expect(page.getByRole("button",{name:"重新载入",exact:true})).toBeEnabled();
 await expect(name(page)).toHaveCount(0);
 await expect(page.locator("textarea")).toHaveCount(0);
 expect(state.api).toEqual([]);
});

for(const block of ["signed out","existing cookie","stored browser","recovery","cache reload","no hint"])test("no provisional fields for "+block+" with every public script delayed",async({page,baseURL})=>{
 const state=await holdScripts(page);
 if(block==="existing cookie")await page.context().addCookies([{url:baseURL,name:"pi_anonymous_workspace",value:"a-previous-visitor-000000000000",httpOnly:true}]);
 if(block==="stored browser")await page.addInitScript(()=>localStorage.setItem("pi-anonymous-workspace","a-previous-visitor-000000000000"));
 if(block==="signed out")await page.addInitScript(()=>localStorage.setItem("pi-workspace-exit","signed-out"));
 if(block==="cache reload")await page.addInitScript(()=>sessionStorage.setItem("pi:bootstrap-reload-at",String(Date.now())));
 if(block==="no hint")await page.route(baseURL+"/",async r=>{
   const response=await r.fetch(),headers=response.headers();
   delete headers["server-timing"];
   return r.fulfill({response,headers});
 });
 try{
   await page.goto(block==="recovery"?"/?workspace-access=1":"/",{waitUntil:"commit"});
   await page.locator("#pi-first-draft textarea").waitFor({state:"attached"});
   await expect.poll(()=>state.scripts.length).toBeGreaterThan(1);
   await page.waitForTimeout(1050);
   await expect(name(page)).toHaveCount(0);
   expect(state.api).toEqual([]);
 }finally{state.release(false)}
});

test("a hidden browser cookie arriving while scripts are blocked cannot receive this draft",async({page,baseURL})=>{
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await page.context().addCookies([{url:baseURL,name:"pi_anonymous_workspace",value:"a-previous-visitor-000000000000",httpOnly:true}]);
 }finally{state.release(false)}
 await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
 await expect(name(page)).toHaveCount(0);
 await expect(page.locator("textarea")).toHaveCount(0);
 expect(state.api.map(x=>x.slice(0,3))).toEqual([["/api/workspace-session","POST","1"]]);
 expect(JSON.stringify(state.api)).not.toMatch(/光谱|近红外/);
});

// Changes in another tab can be short-lived. A return to the old values
// must not make a prior pair of fields transferable again.
async function peerFor(page) {
 const peer=await page.context().newPage();
 await peer.route("**/__empty",route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Other tab</title>"}));
 await peer.goto("/__empty");
 await page.bringToFront();
 return peer;
}

test("a brief change in another tab permanently closes unclaimed fields",async({page})=>{
 const peer=await peerFor(page);
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await peer.evaluate(()=>{
     localStorage.setItem("pi-active-space","dfabfaf2-fffa-4f1e-a752-afe9a4d87d1c");
     localStorage.removeItem("pi-active-space");
   });
   await expect(page.locator("#pi-first-changed")).toBeVisible();
   await expect(name(page)).toHaveCount(0);
   expect(await page.locator("#pi-first-draft textarea").inputValue()).toBe("");
 }finally{state.release(false);await peer.close()}
 await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
 expect(state.api).toEqual([]);
});

test("a locale update in another tab keeps these fields available to the original guest",async({page})=>{
 const peer=await peerFor(page);
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await peer.evaluate(()=>localStorage.setItem("pi-locale","zh"));
   await expect(topic(page)).toHaveValue(subject);
 }finally{state.release(false);await peer.close()}
 await expect(page.locator("#pi-create-space button[type=submit]")).toBeEnabled();
 await expect(topic(page)).toHaveValue(subject);
 expect(await topic(page).evaluate(el=>el===window.typedHere)).toBe(true);
 expect(state.api.map(row=>row[0])).toEqual(["/api/workspace-session","/api/spaces"]);
});

test("a navigation before early fields cancels the pending offer",async({page})=>{
 const state=await holdScripts(page);
 await page.addInitScript(()=>{
   document.addEventListener("readystatechange",()=>{
     if(document.readyState==="interactive") {
       window.wasHidden=true;
       dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
     }
   });
 });
 try{
   await page.goto("/",{waitUntil:"commit"});
   await page.waitForFunction(()=>window.wasHidden);
   await page.locator("#pi-first-draft textarea").waitFor({state:"attached"});
   await page.waitForTimeout(1050);
   await expect(name(page)).toHaveCount(0,{timeout:500});
   expect(await stored(page)).toEqual([null,null]);
   expect(state.api).toEqual([]);
 }finally{state.release(false)}
});

test("returning to a page with a previously offered draft cannot reclaim its contents",async({page})=>{
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await page.evaluate(()=>{
     dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true}));
     dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true}));
   });
   await expect(page.locator("#pi-first-changed")).toBeVisible();
   expect(await page.locator("#pi-first-draft textarea").inputValue()).toBe("");
 }finally{state.release(false)}
 await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
 expect(state.api).toEqual([]);
});

test("a URL changed without a storage event cannot claim the two fields",async({page})=>{
 const state=await holdScripts(page);
 try{
   await write(page,state);
   await page.evaluate(()=>history.pushState(null,"","/?workspace-access=1"));
 }finally{state.release(false)}
 await expect(page.getByRole("heading",{name:"浏览器中的工作区已变化"})).toBeVisible();
 await expect(page.locator("textarea")).toHaveCount(0);
 expect(await stored(page)).toEqual([null,null]);
 expect(state.api).toEqual([]);
});

for(const editing of ["unused","focused","typed"])test("a background tab keeps only active input during the list check: "+editing,async({page})=>{
 const state=await holdScripts(page,url=>url.includes("/index-"));
 const allow=Promise.withResolvers(),directory=Promise.withResolvers();
 const seen=Promise.withResolvers();
 const submit=page.locator("#pi-create-space button[type=submit]");
 await page.route("**/api/workspace-session",async route=>{await allow.promise;await route.continue()});
 await page.route("**/api/spaces",async route=>{seen.resolve();await directory.promise;await route.continue()});
 let field;
 try{
   const checked=page.waitForResponse("**/api/workspace-session");
   await page.goto("/",{waitUntil:"commit"});
   // Force the race. The first local offer has already appeared but
   // neither the identity response nor the entry module has arrived.
   await expect(topic(page)).toBeVisible({timeout:7000});
   await expect.poll(()=>state.api.length).toBe(1);
   await expect(page.locator("form")).toHaveCount(0);
   if(editing==="typed")await name(page).fill("近红外样本");
   if(editing!=="unused"){
     await topic(page).focus();
     if(editing==="typed")await topic(page).fill(subject);
     field=await topic(page).elementHandle();
     await field.evaluate(el=>el.setSelectionRange(1,3));
   }
   await page.evaluate(()=>{
     Object.defineProperty(document,"hidden",{value:true,configurable:true});
     document.dispatchEvent(new Event("visibilitychange"));
   });
   allow.resolve();
   expect((await checked).ok()).toBe(true);
   state.release(false);
   await seen.promise;
   await page.waitForLoadState("load");
   if(editing==="unused"){
     await expect(page.locator("#pi-first-draft")).toBeHidden({timeout:2600});
     await expect(page.locator("form")).toHaveCount(0,{timeout:2600});
     await expect(topic(page)).toBeHidden();
   }else{
     await expect(submit).toBeDisabled();
     await expect(topic(page)).toHaveValue(editing==="typed"?subject:"");
     expect(await field.evaluate(el=>el.isConnected&&document.activeElement===el)).toBe(true);
   }
   await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))});
   expect(await page.locator("#pi-create-space button[type=submit]:enabled").count()).toBe(0);
 }finally{allow.resolve();state.release(false);directory.resolve()}
 await expect(page.getByRole("button",{name:"账号与退出"})).toBeEnabled();
 await expect(topic(page)).toHaveValue(editing==="typed"?subject:"");
 if(field){
   expect(await field.evaluate(el=>el.isConnected&&document.activeElement===el)).toBe(true);
   if(editing==="typed")expect(await field.evaluate(el=>[el.selectionStart,el.selectionEnd])).toEqual([1,3]);
 }
 if(editing!=="typed"){
   await expect(submit).toBeDisabled();
   await name(page).fill("近红外样本");
 }
 await expect(submit).toBeEnabled();
 expect(state.api.map(row=>row.slice(0,2))).toEqual([["/api/workspace-session","POST"],["/api/spaces","GET"]]);
 expect(JSON.stringify(state.api)).not.toMatch(/光谱|近红外/);
 expect(state.errors).toEqual([]);
});

