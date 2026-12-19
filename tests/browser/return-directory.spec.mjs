import {test,expect} from "@playwright/test";

const id="verified-returning-browser-guest";
const empty={spaces:[],deletedSpaces:[],deletionAvailable:true,modelConfigured:false};
const session={mode:"browser",signedIn:false,linked:false,differentWorkspace:false,spaceCount:0};
const index=page=>page.getByRole("textbox",{name:"空间名称",exact:true});
const create=page=>page.locator("#pi-create-space button[type=submit]");

async function open(page,reply) {
  await page.addInitScript(value=>localStorage.setItem("pi-anonymous-workspace",value),id);
  const requests=[];
  await page.route("**/api/workspace-session",async r=>{
    requests.push(r.request().postDataJSON());
    await r.fulfill({json:await reply()});
  });
  await page.route("**/api/spaces",async r=>{
    requests.push(r.request().method());
    await r.fulfill({status:403, json:{error:"No separate operation expected"}});
  });
  const options={waitUntil:"commit"};
  await page.goto("/",options);
  await expect.poll(()=>requests.length).toBeGreaterThan(0);
  return requests;
}
const opening={action:"initialize",legacyWorkspaceId:id,includeSpaces:true};

test("a confirmed empty directory still protects a local draft during a visitor switch", async({page,context})=>{
  const seen=await open(page,()=>({...session,initialSpaces:empty}));
  await index(page).fill("旧窗口的草稿");
  await expect(create(page)).toBeEnabled();
  expect(seen).toEqual([opening]);
  const other=await context.newPage();
  try {
    await other.goto("/privacy",{waitUntil:"domcontentloaded"});
    await other.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","different-visitor-after-refresh"));
  } finally {await other.close()}
  await expect(page.getByRole("alert")).toContainText("工作区已变化");
  await expect(index(page)).toHaveCount(0);
  await expect(create(page)).toHaveCount(0);
  expect(seen).toEqual([opening]);
});

test("a combined response for an earlier visitor is discarded before showing it",async({page})=>{
  const held=Promise.withResolvers();
  let seen;
  try {
    seen=await open(page,()=>held.promise);
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","different-visitor-after-request"));
  } finally {
    held.resolve({...session,spaceCount:1,initialSpaces:{...empty,spaces:[{id:"earlier",name:"先前窗口的资料"}]}});
  }
  await expect(page.locator("main [role=alert],main[role=alert]")).toBeVisible();
  await expect(page.getByText("先前窗口的资料")).toHaveCount(0);
  await expect(create(page)).toHaveCount(0);
  expect(seen).toEqual([opening]);
});

test("an inconsistent directory cannot be accepted as a verified empty browser",async({page})=>{
  const seen=await open(page,()=>({...session,spaceCount:1,initialSpaces:empty}));
  await expect(page.locator("main [role=alert],main[role=alert]")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(seen).toEqual([opening]);
});
