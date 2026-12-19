import {expect,test} from "@playwright/test";

test("a returning reader recovers three missing workspace preloads without another creation",async({page,context,browser,baseURL})=>{
  await page.goto("/");
  await page.getByRole("textbox",{name:"空间名称",exact:true}).fill("回访论文集");
  await page.getByRole("button",{name:"创建并进入空间",exact:true}).click();
  await expect(page.locator("main.pi-today-home")).toBeVisible();
  const storageState=await context.storageState();
  const viewport=page.viewportSize();
  await page.close();

  // A fresh cache with the saved identity, as on a return after a release.
  const returning=await browser.newContext({storageState,baseURL,serviceWorkers:"block",
    viewport:viewport??{width:390,height:844}});
  const reader=await returning.newPage();
  let navigations=0;
  const missed=new Set(),refreshed=[],writes=[];
  const dependencies=/\/(workspace-text|research-map|today-figures)-[\w-]+\.js$/;
  const held=Promise.withResolvers();
  try{
    reader.on("request",request=>{
      const path=new URL(request.url()).pathname;
      if(request.isNavigationRequest()&&request.frame()===reader.mainFrame())navigations++;
      if(request.method()==="HEAD")refreshed.push(path);
      if(request.method()==="POST"&&["/api/spaces","/api/monitor"].includes(path))writes.push(path);
    });
    await reader.route(dependencies,async route=>{
      const req=route.request();
      if(navigations!==1||req.method()!=="GET")return route.continue();
      missed.add(new URL(req.url()).pathname);
      if(missed.size===3)held.resolve();
      // Fail the preloads together, after the server-side retry allowance.
      await held.promise;
      await route.fulfill({status:404,contentType:"text/plain",body:"missing"}).catch(()=>{});
    });
    await reader.goto("/",{waitUntil:"commit"});
    await expect.poll(()=>missed.size).toBe(3);
    await expect(reader.locator("main.pi-today-home")).toBeVisible();
    await expect(reader.locator(".v2-space-switch").first()).toHaveAttribute("title","回访论文集");
    await reader.getByRole("button",{name:"添加已有论文",exact:true}).click();
    await expect(reader.locator(".pi-library-add :focus")).toBeVisible();
    expect(navigations).toBe(2);
    expect(writes).toEqual([]);
    expect(refreshed.every(p=>missed.has(p))).toBe(true);
    expect(refreshed.length).toBeLessThanOrEqual(3);
  }finally{
    held.resolve();
    await returning.close();
  }
});
