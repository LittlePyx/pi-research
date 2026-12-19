import {test, expect} from "@playwright/test";

test("unopened tools stay off the first visit and a failed comparison cannot take the paper draft with it", async ({page}) => {
  await page.request.get("/__acceptance/start", {maxRedirects:0});
  await page.route("**/api/task-brief*", route => route.fulfill({
    json:{brief:null,archive:{currentId:"",changes:null,editions:[]}},
  }));
  const panels = [], visits = [];
  page.on("request", request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) visits.push(request.url());
    const file = new URL(request.url()).pathname.split("/").pop();
    if (/^(task-brief-evidence|library-comparison-controls|route-selection-bar|learning-stage-workspace|email-subscription)-[\w-]+\.js$/.test(file)) panels.push(file);
  });
  await page.route(/\/library-comparison-controls-[\w-]+\.js$/, route =>
    route.fulfill({status:503, contentType:"text/plain",body:"unavailable"}));
  await page.goto("/#today?space=acceptance-library");
  await expect(page.getByRole("button", {name:"询问 Pi", exact:true})).toBeVisible();
  await page.goto("/#library?space=acceptance-library");
  const library = page.locator("main.pi-library-workspace");
  await expect(library.locator("[data-library-paper]").first()).toBeVisible();
  await library.getByRole("button",{name:/^添加(论文)?$/}).first().click();
  const id = library.locator(".pi-library-add input");
  await expect(id).toBeFocused();
  await id.fill("2510.19794");
  const toggle = library.getByRole("button",{name:"比较选材",exact:true});
  expect(panels).toEqual([]);
  await toggle.click();
  const warning = library.getByRole("alert").filter({hasText:"这部分暂未载入"});
  await expect(warning).toContainText("未保存的内容");
  await expect(id).toHaveValue("2510.19794");
  await toggle.click();
  await expect(warning).toHaveCount(0);
  await expect(id).toBeEditable();
  await id.press("End");
  await id.press("Backspace");
  await expect(id).toHaveValue("2510.1979");
  expect(panels).toHaveLength(1);
  expect(visits).toHaveLength(1);
});
