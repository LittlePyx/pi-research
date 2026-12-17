import {test,expect} from '@playwright/test';

const short={width:320,height:302};
const tall={width:320,height:568};
const inView=field=>field.evaluate(el=>{
  const r=el.getBoundingClientRect(),v=window.visualViewport;
  const y=r.top-(v?.offsetTop||0);
  return r.height>0&&y>=-1&&y+r.height<=(v?.height||innerHeight)+1;
});

for (const delayed of [true,false]) test('a shorter visible area keeps the active welcome field in view '+(delayed?'before startup':'after startup'),async({page})=>{
  const requests=[],hold=Promise.withResolvers();
  await page.setViewportSize(tall);
  if (delayed) await page.route(/\/_next\/static\/chunks\/[^/?]+\.js$/,async route=>{
    await hold.promise;
    await route.continue();
  });
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if (path.startsWith('/api/')) requests.push(r.method()+' '+path);
  });
  const first=page.getByRole('textbox',{name:'空间名称',exact:true});
  const second=page.getByRole('textbox',{name:/研究方向/});
  const submit=page.locator('#pi-create-space button[type=submit]');
  try {
    await page.goto('/',{waitUntil:'commit'});
    if (!delayed) await expect(submit).toBeVisible();
    await expect(first).toBeVisible();
    await first.focus();
    await page.keyboard.insertText("短");
    expect(await inView(first)).toBe(true);
    await page.setViewportSize(short);
    // A user may just look at the keyboard. Some browsers defer both
    // resize notifications until every module has finished downloading.
    await expect.poll(()=>inView(first),{timeout:1400}).toBe(true);
    await page.keyboard.insertText("窗口");
    await expect.poll(()=>inView(first),{timeout:2200}).toBe(true);
    await page.keyboard.press("Tab");
    await expect(second).toBeFocused();
    await page.keyboard.insertText("观测记录");
    await second.evaluate(el=>el.setSelectionRange(1,3));
    await expect.poll(()=>inView(second),{timeout:2200}).toBe(true);
    if(delayed){
      expect(requests).toEqual([]);
      expect(await first.evaluate(el=>el.form===null)).toBe(true);
    }
  } finally {
    hold.resolve();
  }
  await expect(submit).toBeEnabled();
  await expect(first).toHaveValue("短窗口");
  await expect(second).toHaveValue("观测记录");
  await expect(second).toBeFocused();
  expect(await second.evaluate(el=>[el.selectionStart,el.selectionEnd])).toEqual([1,3]);
  await expect.poll(()=>inView(second)).toBe(true);
  expect(requests).toEqual(["POST /api/workspace-session","GET /api/spaces"]);
  // Scrolling by itself must not cause another focus correction.
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);
  await page.waitForTimeout(250);
  expect(await page.evaluate(()=>scrollY)).toBe(0);
  await expect(second).toBeFocused();
});
