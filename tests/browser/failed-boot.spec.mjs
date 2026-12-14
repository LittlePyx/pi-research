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

// Keep the second module blocked until the whole scenario has finished.
// Waiting for window.load would leave both flows here indefinitely.
test('a missing entry can retry once while a second module is still stalled',async({page})=>{
  const gate=Promise.withResolvers();
  let hits=0,files=0,visits=0,lists=0;
  page.on('request',req=>{
    if(req.isNavigationRequest())visits++;
    if(new URL(req.url()).pathname==='/api/spaces')lists++;
  });
  await page.route(/\/index-[\w-]+\.js(?:\?.*)?$/,async r=>{
    if(++files===1)await gate.promise;
    await r.continue().catch(()=>{});
  });
  await page.route(bundle,r=>++hits===1?missing(r):r.continue());
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(page.locator('#pi-create-space')).toBeVisible({timeout:11000});
    await first(page).fill(name);
    await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
    expect({visits,files,hits,lists}).toEqual({visits:2,files:2,hits:2,lists:1});
  }finally{gate.resolve()}
});

test('an explicit failure and a pending dependency preserve both fields on a manual retry',async({page,context,hasTouch})=>{
  const gate=Promise.withResolvers();
  let held=false;
  await page.setViewportSize({width:320,height:720});
  await page.route(/\/index-[\w-]+\.js(?:\?.*)?$/,async r=>{
    held=true;
    await gate.promise;
    await r.continue().catch(()=>{});
  });
  try{
    const state=await prepare(context,page);
    expect(held).toBe(true);
    await expect(page.getByRole('heading',{name:'工作区未能载入'})).toBeVisible({timeout:4800});
    const {x,y}=await again(page).evaluate(el=>{
      const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(r.top<0||r.bottom>innerHeight||document.elementFromPoint(x,y)!==el)throw Error('button covered');
      return {x,y};
    });
    const next=context.waitForEvent('page');
    if(hasTouch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    const target=await next;
    await expect(first(target)).toHaveValue(name,{timeout:10500});
    await expect(second(target)).toHaveValue(topic);
    await expect(target.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    await expect(first(page)).toHaveValue(name);
    await expect(second(page)).toHaveValue(topic);
    await expect(page.locator('form')).toHaveCount(0);
    expect(state()).toEqual({checks:2,lists:1,writes:0,navigations:['/','/']});
  }finally{gate.resolve()}
});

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

for (const action of ['resume','retry','blocked']) test('an entry script with no response protects a live draft on '+action,async({page,context,hasTouch})=>{
  const gate=Promise.withResolvers();
  const errors=[],calls=[],navigation=[];
  let delayed=false;
  await page.setViewportSize({width:320,height:720});
  context.on('request',r=>{
    if(r.isNavigationRequest())navigation.push(new URL(r.url()).pathname);
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{
    if(msg.type()==='error'&&/hydration|Minified React|hydrated/.test(msg.text()))errors.push(msg.text());
  });
  await context.route('**/api/**',async r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    calls.push([req.method(),path]);
    if(path==='/api/workspace-session'&&req.method()==='POST'&&req.postDataJSON().action==='initialize')return r.fulfill({json:guest});
    if(path==='/api/spaces'&&req.method()==='GET')return r.fulfill({json:empty});
    return r.abort();
  });
  await page.route(/\/index-[\w-]+\.js(?:\?.*)?$/,async r=>{
    if(!delayed){delayed=true;await gate.promise}
    await r.continue().catch(()=>{});
  });
  try{
    await page.goto('/',{waitUntil:'commit'});
    await first(page).fill(name);
    await second(page).fill(topic);
    const field=await second(page).elementHandle();
    const before=await field.evaluate(e=>{e.focus();e.setSelectionRange(2,5);return e.getBoundingClientRect().y});
    expect(delayed).toBe(true);
    // An unfinished WebKit module can pause IntersectionObserver. Check
    // the complete hit target and exercise it with a native pointer.
    const point=await page.waitForFunction(()=>{
      const button=document.querySelector('#pi-first-draft button');
      if(!button||button.hidden||button.disabled||button.innerText!=='带上文字重试')return null;
      const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return r.width>=44&&r.height>=44&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&
        r.right<=innerWidth&&document.elementFromPoint(x,y)===button?{x,y}:null;
    },null,{polling:100,timeout:12500});
    const {x,y}=await point.jsonValue();
    const activate=()=>hasTouch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    expect(await field.evaluate(e=>e.getBoundingClientRect().y)).toBeCloseTo(before,0);
    expect(await field.evaluate(e=>[e===document.activeElement,e.selectionStart,e.selectionEnd])).toEqual([true,2,5]);
    expect(calls).toEqual([['POST','/api/workspace-session']]);
    expect(navigation).toEqual(['/']);
    await expect(page.locator('form')).toHaveCount(0);
    if(action==='retry'){
      const next=context.waitForEvent('page');
      await activate();
      const target=await next;
      await expect(first(target)).toHaveValue(name);
      await expect(second(target)).toHaveValue(topic);
      await expect(target.locator('#pi-create-space button[type=submit]')).toBeEnabled();
      expect(calls).toEqual([['POST','/api/workspace-session'],['POST','/api/workspace-session'],['GET','/api/spaces']]);
      expect(navigation).toEqual(['/','/']);
      expect(await target.evaluate(()=>opener===null)).toBe(true);
      await expect(first(page)).toHaveValue(name);
      await expect(second(page)).toHaveValue(topic);
      await expect(page.getByText(/文字已带入新页/)).toBeVisible();
      await expect(page.locator('form')).toHaveCount(0);
      expect(errors).toEqual([]);
      return;
    }else if(action==='blocked'){
      await page.evaluate(()=>{window.open=()=>null});
      await activate();
      await expect(page.getByText(/未带入文字/)).toBeVisible();
    }
    gate.resolve();
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    expect(await field.evaluate(e=>e.isConnected&&e===document.querySelector('textarea[form=pi-create-space]'))).toBe(true);
    if(action==='resume')expect(await field.evaluate(e=>[e===document.activeElement,e.selectionStart,e.selectionEnd])).toEqual([true,2,5]);
    await expect(again(page)).toHaveCount(0);
    await expect(first(page)).toHaveValue(name);
    await expect(second(page)).toHaveValue(topic);
    expect(errors).toEqual([]);
    expect(calls.filter(([m,p])=>m==='POST'&&p!=='/api/workspace-session')).toEqual([]);
    expect(calls.filter(([,p])=>p==='/api/spaces')).toHaveLength(1);
  }finally{gate.resolve()}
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
