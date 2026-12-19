import {test,expect} from '@playwright/test';

const main=/\/index-[^/]+\.js$/;
const name=page=>page.getByRole('textbox',{name:'空间名称',exact:true});
const subject=page=>page.getByRole('textbox',{name:/研究方向/});
const submit=page=>page.locator('#pi-create-space button[type=submit]');
const check=['POST /api/workspace-session'];
const full=[...check,'GET /api/spaces'];
const waitText='可见光与红外观测';

function watch(page) {
  const api=[], headers=[], requests=[];
  page.on('request', r=>{
    const path=new URL(r.url()).pathname;
    if(!path.startsWith('/api/'))return;
    api.push(r.method()+' '+path);
    requests.push([r.url(),r.postData()||'',r.headers()]);
    if(path==='/api/spaces')headers.push(r.headers()['x-pi-draft-check']);
  });
  return {api,headers,requests};
}
async function open(page,pattern=main){
  const hold=Promise.withResolvers();
  await page.route(pattern,async r=>{await hold.promise;await r.continue().catch(()=>{})});
  const {api,headers,requests}=watch(page);
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/workspace-session');
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(name(page)).toBeVisible();
    await name(page).focus();
    await page.keyboard.insertText('原子谱线');
    await page.keyboard.press('Tab');
    await page.keyboard.insertText(waitText);
    await subject(page).evaluate(el=>{el.setSelectionRange(1,4);window.retained=el});
    const guest=await (await response).json();
    expect(guest.mode).toBe("browser");
    expect(guest.draftCheck).toMatch(/^[a-f0-9]{32}\.[a-f0-9]{64}$/);
    return {release:hold.resolve,api,headers,requests,guest};
  }catch(error){hold.resolve();throw error}
}
for(const [kind,blocked,route] of [
  ['main',true,main],['main',false,main],['shell',true,/\/workspace-shell-[^/]+\.js$/],['runtime',true,/\/rolldown-runtime-[^/]+\.js$/],
])test('a late '+kind+' script overlaps the checked empty directory '+(blocked?'in flight':'already here'),async({page})=>{
  const wait=Promise.withResolvers();
  if(blocked)await page.route('**/api/spaces',async r=>{
    await wait.promise;
    await r.continue();
  });
  const list=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/spaces',{timeout:6500});
  void list.catch(()=>{});
  const {api,headers,requests,guest,release}=await open(page,route);
  try{
    await expect.poll(()=>api.slice(),{timeout:3000}).toEqual(full);
    expect(headers).toEqual([guest.draftCheck]);
    if(!blocked)expect((await list).ok()).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('form')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await subject(page).evaluate(el=>el.setSelectionRange(1,4));
    expect(api).toEqual(full);
    release();
    if(blocked){
      await expect(submit(page)).toBeVisible();
      await expect(submit(page)).toBeDisabled();
    }
  }finally{release();wait.resolve()}
  await expect(submit(page)).toBeEnabled();
  await expect(name(page)).toHaveValue('原子谱线');
  await expect(subject(page)).toHaveValue(waitText);
  await expect(subject(page)).toBeFocused();
  expect(await subject(page).evaluate(el=>[el===window.retained,el.selectionStart,el.selectionEnd])).toEqual([true,1,4]);
  expect(api).toEqual(full);
  expect(JSON.stringify(requests)).not.toMatch(/原子|红外/);
});

for(const code of [401,412])test("a rejected directory before the script cannot enable creation "+code,async({page})=>{
  await page.route('**/api/spaces',r=>r.fulfill({status:code,json:{error:'Workspace changed'}}));
  const {api,release}=await open(page);
  try {
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    await expect(page.locator("form")).toHaveCount(0);
  } finally {release()}
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(name(page)).toHaveCount(0);
  await expect(submit(page)).toHaveCount(0);
  expect(api).toEqual(full);
});

test("an untouched new browser still waits for startup before its directory read",async({page})=>{
  const hold=Promise.withResolvers();
  const {api}=watch(page);
  await page.route(main,async r=>{await hold.promise;await r.continue()});
  try{
    const access=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/workspace-session');
    await page.goto('/',{waitUntil:'commit'});
    expect((await access).ok()).toBe(true);
    await expect(name(page)).toBeVisible();
    await page.waitForTimeout(1160);
    expect(api).toEqual(check);
    await expect(page.locator('form')).toHaveCount(0);
  }finally{hold.resolve()}
  await expect(submit(page)).toBeVisible();
  await expect(submit(page)).toBeDisabled();
  expect(api).toEqual(full);
});

test("a changed browser cannot adopt the early directory or the typed values",async({page})=>{
  const {api,release}=await open(page);
  try{
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    await page.evaluate(()=>localStorage.setItem("pi-anonymous-workspace","different-browser-fixture"));
  }finally{release()}
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(name(page)).toHaveCount(0);
  await expect(page.locator('form')).toHaveCount(0);
  expect(api).toEqual(full);
});

test("a temporary failure before hydration uses the normal single retry and keeps the fields",async({page})=>{
  let reads=0;
  await page.route('**/api/spaces',async r=>{
    if(++reads===1)return r.fulfill({status:503,json:{error:'test'}});
    return r.continue();
  });
  const {api,headers,requests,guest,release}=await open(page);
  try{
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    await expect(page.locator('form')).toHaveCount(0);
  }finally{release()}
  await expect(submit(page)).toBeEnabled();
  await expect(name(page)).toHaveValue('原子谱线');
  await expect(subject(page)).toHaveValue(waitText);
  await expect(subject(page)).toBeFocused();
  expect(api).toEqual([...full,'GET /api/spaces']);
  expect(headers).toEqual([guest.draftCheck,guest.draftCheck]);
  expect(JSON.stringify(requests)).not.toMatch(/原子|红外/);
});

test("a stale early read cannot stand in for the directory at takeover",async({page})=>{
  let reads=0;
  await page.route('**/api/spaces',r=>{
    if(++reads===2)return r.fulfill({status:412,json:{error:'Workspace changed'}});
    return r.continue();
  });
  const {api,release}=await open(page);
  try{
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    // Age just this response, without depending on a browser timer.
    await page.evaluate(()=>{window.__piFirstVisit.listStarted-=4100});
  }finally{release()}
  await expect(page.getByRole("alert")).toBeVisible();
  expect(reads).toBe(2);
  await expect(submit(page)).toHaveCount(0);
  await expect(name(page)).toHaveCount(0);
});

for(const action of ['background','hash','blur'])test("no early directory after "+action,async({page})=>{
  const {api,release}=await open(page);
  try{
    await page.evaluate(action=>{
      if (action==='background') {
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
        document.dispatchEvent(new Event('visibilitychange'));
      } else if(action==='hash') location.hash='more';
      else document.activeElement.blur();
    },action);
    await page.waitForTimeout(1080);
    expect(api).toEqual(check);
    await expect(page.locator('form')).toHaveCount(0);
    if(action==='background')await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }finally{release()}
  if(action==='hash') {
    await expect(name(page)).not.toHaveValue('原子谱线');
    await expect(submit(page)).not.toBeEnabled();
    return;
  }
  await expect(submit(page)).toBeEnabled();
  await expect(name(page)).toHaveValue('原子谱线');
  expect(api).toEqual(full);
});

test("losing the page before startup abandons the pending read",async({page})=>{
  const waiting=Promise.withResolvers();
  await page.route('**/api/spaces',async r=>{
    await waiting.promise;
    await r.continue().catch(()=>{});
  });
  const {api,release}=await open(page);
  try{
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    const result=await page.evaluate(()=>{
      const visit=window.__piFirstVisit;
      window.dispatchEvent(new Event("pagehide"));
      return [Boolean(visit.takeList),Boolean(window.__piFirstVisit),window.retained.value,window.retained.form];
    });
    expect(result).toEqual([false,false,'',null]);
    expect(api).toEqual(full);
  }finally{waiting.resolve();release()}
});

test("an empty-only refusal defers the full check to the mounted page",async({page})=>{
  const flags=[];
  await page.route('**/api/spaces',r=>{
    flags.push(r.request().headers()['x-pi-empty-only']);
    if(flags.length===1)return r.fulfill({status:204});
    return r.continue();
  });
  const {api,headers,guest,release}=await open(page);
  try{
    await expect.poll(()=>flags.slice()).toEqual(['1']);
    await expect(page.locator('form')).toHaveCount(0);
  }finally{release()}
  await expect(submit(page)).toBeEnabled();
  expect(api).toEqual([...full,'GET /api/spaces']);
  expect(flags).toEqual(['1',undefined]);
  expect(headers).toEqual([guest.draftCheck,guest.draftCheck]);
  await expect(subject(page)).toHaveValue(waitText);
});

test("a background transition discards the unclaimed response",async({page})=>{
  const {api,release}=await open(page);
  try{
    await expect.poll(()=>api.slice(),{timeout:3500}).toEqual(full);
    expect(await page.evaluate(()=>{
      const visit=window.__piFirstVisit;
      document.dispatchEvent(new Event('visibilitychange'));
      return !!visit.takeList;
    })).toBe(false);
  }finally{release()}
  await expect(submit(page)).toBeEnabled();
  expect(api).toEqual([...full,'GET /api/spaces']);
  await expect(subject(page)).toHaveValue(waitText);
});
