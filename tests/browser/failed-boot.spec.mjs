import {test,expect} from '@playwright/test';

const bundle=/\/recovery-[\w-]+\.js(?:\?.*)?$/;
const first=p=>p.getByRole('textbox',{name:'空间名称',exact:true});
const second=p=>p.getByRole('textbox',{name:/研究方向/});
const again=p=>p.getByRole('button',{name:'带上文字重试',exact:true});
const guest={mode:'browser',signedIn:false,linked:false,differentWorkspace:false,spaceCount:0};
const empty={spaces:[],deletedSpaces:[],deletionAvailable:true,modelConfigured:false};
const name='首开未保存文字',topic='第一行\n核对含括号 (x+1) 的第二行';
const missing=route=>route.fulfill({status:404,contentType:'text/plain',body:'missing'});

async function prepare(context,page,changes={}) {
  let checks=0,lists=0,writes=0;
  const pause=Promise.withResolvers(),navigations=[];
  context.on('request',r=>{
    if(r.isNavigationRequest())navigations.push(new URL(r.url()).pathname);
  });
  await context.route('**/api/**',r=>{
    const req=r.request(),{pathname}=new URL(req.url());
    if(pathname==='/api/workspace-session'&&req.method()==='POST'&&req.postDataJSON().action==='initialize'){
      checks++;
      return r.fulfill({json:checks===1?guest:{...guest,...changes.user}});
    }
    if(pathname==='/api/spaces'&&req.method()==='GET'){
      lists++;
      return r.fulfill({json:{...empty,...changes.data}});
    }
    writes++;
    return r.fulfill({status:403,json:{}});
  });
  await page.route(bundle,async r=>{await pause.promise;await missing(r)});
  try {
    await page.goto('/',{waitUntil:'commit'});
    await first(page).fill(name);
    await second(page).fill(topic);
  } finally {pause.resolve()}
  await expect(again(page)).toBeVisible();
  expect([checks,lists,writes]).toEqual([1,0,0]);
  await expect(page.locator('form')).toHaveCount(0);
  return ()=>({checks,lists,writes,navigations});
}

test('a missing startup chunk before typing gets a single automatic retry',async({page})=>{
  let hits=0,loads=0,lists=0;
  page.on('request',r=>{
    if(r.isNavigationRequest())loads++;
    if(r.url().endsWith('/api/spaces'))lists++;
  });
  await page.route(bundle,r=>++hits===1?missing(r):r.continue());
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.locator('#pi-create-space')).toBeVisible({timeout:18000});
  expect([loads,hits,lists]).toEqual([2,2,1]);
  await first(page).fill(name);
  await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
});

test('a missing startup chunk preserves multiline text only in a newly verified empty guest tab',async({page,context})=>{
  const state=await prepare(context,page);
  await expect(again(page)).toBeInViewport();
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  await expect(first(target)).toHaveValue(name);
  await expect(second(target)).toHaveValue(topic);
  await expect(target.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
  await expect(first(page)).toHaveValue(name);
  await expect(second(page)).toHaveValue(topic);
  for(const tab of [page,target]){
    expect(await tab.evaluate(()=>[location.search,location.hash,opener===null])).toEqual(['','',true]);
    expect(await tab.evaluate(v=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(v)),name)).toBe(false);
  }
  expect(state()).toEqual({checks:2,lists:1,writes:0,navigations:['/','/']});
  await target.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','identity-changed-while-retrying'));
  await first(target).press('Enter');
  await expect(first(target)).toHaveCount(0);
  expect(state().writes).toBe(0);
});

for (const [reason,changes] of Object.entries({
  account:{user:{mode:'account',signedIn:true}},
  model:{data:{modelConfigured:true}},
  deletion:{data:{deletedSpaces:[{id:'old',name:'以前的空间',deletedAt:'2026-01-01'}]}},
  incomplete:{data:{deletionAvailable:false}},
})) test('a missing startup chunk does not restore text for '+reason,async({page,context})=>{
  const state=await prepare(context,page,changes);
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  await expect(first(target)).toBeVisible();
  await expect(page.getByText(/未带入文字/)).toBeVisible();
  await expect(first(target)).toHaveValue('');
  await expect(second(target)).toHaveValue('');
  await expect(first(page)).toHaveValue(name);
  expect(state().writes).toBe(0);
});

test('a blocked new tab leaves the only copy editable, and a changed owner cannot retry',async({page,context})=>{
  const state=await prepare(context,page);
  await page.evaluate(()=>{window.open=()=>null});
  await again(page).click();
  await expect(page.getByText(/未带入文字/)).toBeVisible();
  await expect(second(page)).toHaveValue(topic);
  await page.evaluate(()=>{window.open=()=>{throw Error('unexpected retry')};localStorage.setItem('pi-anonymous-workspace','changed-between-tabs')});
  await again(page).click();
  expect(state()).toEqual({checks:1,lists:0,writes:0,navigations:['/']});
});

// The server may be reachable, but not answering the first list request.
for (const mode of ['manual','automatic','owner']) test('an unanswered list keeps draft ownership during '+mode+' recovery',async({page})=>{
  const hold=Promise.withResolvers();
  let session=0,lists=0,writes=0;
  await page.route('**/api/workspace-session',r=>{session++;return r.fulfill({json:guest})});
  await page.route('**/api/spaces',async r=>{
    if(r.request().method()!=='GET'){writes++;return r.fulfill({status:403,json:{}})}
    if(++lists===1){
      await hold.promise;
      return r.fulfill({json:{...empty,spaces:[{id:'stale',name:'过期访问'}]}}).catch(()=>{});
    }
    return r.fulfill({json:empty});
  });
  try {
    await page.goto('/');
    await first(page).fill(name);await second(page).fill(topic);
    await second(page).evaluate(e=>e.setSelectionRange(2,5));
    const retry=page.getByRole('button',{name:'重新核对',exact:true});
    const submit=page.locator('#pi-create-space button[type=submit]');
    await expect(retry).toBeVisible({timeout:10000});
    await expect(submit).toBeDisabled();
    expect([session,lists,writes]).toEqual([1,1,0]);
    if(mode==='owner'){
      await page.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','replacement-during-interrupted-read'));
      await retry.click();
      await expect(first(page)).toHaveCount(0);
      await expect(page.getByRole('alert')).toBeVisible();
      expect([session,lists,writes]).toEqual([1,1,0]);
      return;
    }
    if(mode==='manual'){
      await page.getByRole('button',{name:'EN',exact:true}).click();
      await page.getByRole('button',{name:'Retry list',exact:true}).click();
    }
    await expect(submit).toBeEnabled({timeout:22000});
    await expect(retry).toHaveCount(0);
    hold.resolve();
    await expect(page.locator('input[form=pi-create-space]')).toHaveValue(name);
    const text=page.locator('textarea[form=pi-create-space]');
    await expect(text).toHaveValue(topic);
    expect(await text.evaluate(e=>[e.selectionStart,e.selectionEnd])).toEqual([2,5]);
    if(mode==='automatic')await expect(text).toBeFocused();
    expect([session,lists,writes]).toEqual([1,2,0]);
  } finally {hold.resolve()}
});

test('a retry never transfers a draft edited in the source page after the click',async({page,context})=>{
  const state=await prepare(context,page);
  const gate=Promise.withResolvers();
  await context.route('**/api/spaces',async r=>{await gate.promise;await r.fallback()});
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  try{await second(page).fill('点击后改写')}finally{gate.resolve()}
  await expect(page.getByText(/未带入文字/)).toBeVisible();
  await expect(first(target)).toHaveValue('');
  await expect(second(target)).toHaveValue('');
  await expect(second(page)).toHaveValue('点击后改写');
  expect(state().writes).toBe(0);
});
