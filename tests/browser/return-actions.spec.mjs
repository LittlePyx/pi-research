import {test,expect} from "@playwright/test";

for(const goal of [false,true])for(const en of [false,true]){
 test("adding a paper keeps its target during the question read "+(goal?"saved ":"empty ")+(en?"EN":"ZH"),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:720});
  const hold=Promise.withResolvers();let wait=false,requests=0;
  const forbidden=[];
  const question="What experimental signature is required by the proposed explanation?";
  const result={goal:goal?{id:"a",trackId:"test-track",question,scope:question,status:"active",monitoringStatus:"active"}:null,papers:[]};
  await page.route(url=>url.pathname==="/api/research-entry",async route=>{
    if(wait){requests++;await hold.promise;}
    await route.fulfill({json:result}).catch(()=>{});
  });
  await page.route(url=>["/api/model-settings","/api/monitor"].includes(url.pathname),route=>{
    if(route.request().method()!=="GET"||new URL(route.request().url()).searchParams.has("verify")){
      forbidden.push(route.request().method());return route.abort();
    }
    return route.continue();
  });
  await page.goto("/");
  await page.getByRole("textbox",{name:"空间名称",exact:true}).fill("论文阅读");
  if(en)await page.getByRole("button",{name:"EN",exact:true}).click();
  await page.getByRole("button",{name:en?"Create & enter space":"创建并进入空间",exact:true}).click();
  await expect(page.locator(".pi-first-scan")).toBeVisible();
  wait=true;
  await page.reload({waitUntil:"commit"});
  const actions=page.locator(".pi-first-return");
  const add=actions.getByRole("button",{name:en?"Add a paper":"添加已有论文",exact:true});
  const other=actions.locator(".pi-first-primary");
  let shift,spacing;
  try{
    await expect(add).toBeVisible();
    await expect.poll(()=>requests).toBeGreaterThan(0);
    await add.hover();
    const before=await add.boundingBox(), primary=await other.boundingBox();
    spacing=Math.max(before.x-primary.x-primary.width,before.y-primary.y-primary.height);
    await expect(add).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.mouse.down();
    hold.resolve();
    if(goal)await expect(page.getByText(question,{exact:true}).first()).toBeVisible();
    else await expect(page.getByRole("button",{name:en?"Add a research question":"提出研究问题",exact:true})).toBeVisible();
    const after=await add.boundingBox();
    shift=Math.max(Math.abs(after.x-before.x),Math.abs(after.y-before.y));
    const visible=await add.isVisible();
    await page.mouse.up();
    expect(visible).toBe(true);
    expect.soft(shift).toBeLessThan(2);
    expect.soft(spacing).toBeGreaterThanOrEqual(8);
    expect.soft(before.height).toBeGreaterThanOrEqual(44);
    expect.soft(before.width).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".pi-library-add").getByRole("textbox")).toBeFocused();
    await expect(page).toHaveURL(/#library\?/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    expect(forbidden).toEqual([]);
  }finally{hold.resolve()}
 });
}
