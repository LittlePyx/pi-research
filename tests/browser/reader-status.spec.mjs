import {test,expect} from "@playwright/test";

test("a full paper read and reload include its saved review status without starting a second lookup",async({page})=>{
  const id="4c0fc56a-c684-4209-808e-b8f83c7d910c";
  const path=url=>new URL(url).pathname;
  const lookups=[],errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("request",r=>{if(path(r.url())==="/api/paper-review-refresh")lookups.push(r.method())});
  await page.goto("/__acceptance/start");
  await page.goto("/#library?space=acceptance-library");
  const row=page.locator('[data-library-paper="'+id+'"]');
  const title=page.locator(".v2-paper-head h1");
  for(const visit of ["open","reload"]){
    const response=page.waitForResponse(r=>{
      const url=new URL(r.url());
      return r.request().method()==="GET"&&url.pathname==="/api/paper-reading"&&
        url.searchParams.get("paperId")===id&&url.searchParams.get("review")==="1";
    });
    if(visit==="open")await row.locator(".v2-library-paper-main").click();
    else await page.reload({waitUntil:"domcontentloaded"});
    const body=await (await response).json();
    expect(body.paper.analysisSource).toBe("deepseek");
    expect(body.review).toMatchObject({eligible:expect.any(Boolean),needsRefresh:expect.any(Boolean)});
    expect(body.review).not.toHaveProperty("draft_json");
    await expect(title).toContainText("Finite-blocklength");
    await expect(page.locator(".pi-paper-abstract")).toBeVisible();
  }
  await page.locator(".v2-back:visible").filter({hasText:"论文库"}).click();
  await expect(row).toBeVisible();
  expect(lookups).toEqual([]);
  expect(errors).toEqual([]);
});
