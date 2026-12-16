import {test,expect} from '@playwright/test';
import {emptyBrowserSession} from './empty-browser.mjs';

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
      return r.fulfill({json:checks===1?emptyBrowserSession(req):{...guest,...changes.user}});
    }
    if(pathname==='/api/spaces'&&req.method()==='GET'){
      lists++;
      if(changes.list)return changes.list(r);
      return r.fulfill({json:{...empty,...changes.data}});
    }
    writes++;
    return r.fulfill({status:403,json:{}});
  });
  await page.route(changes.missing||bundle,async r=>{await pause.promise;await missing(r)});
  try {
    await page.goto('/',{waitUntil:'commit'});
    await first(page).fill(name);
    await second(page).fill(topic);
    if(changes.missing)await first(page).evaluate(field=>{window.typedField=field});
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

// The head and the error listener do not necessarily arrive together.
// A real, interrupted module fetch must be recognized before window.load.
for(const stalled of [true,false])test('recover from an early disconnect during a streamed document '+(stalled?'without waiting for the entry':'with all companions ready'),async({page,baseURL})=>{
  const {createServer}=await import('node:http');
  const html=await (await page.request.get('/')).text();
  const cut=html.indexOf('<style data-pi-base');
  expect(cut).toBeGreaterThan(html.indexOf('rolldown-runtime-'));
  const lost=Promise.withResolvers(),gate=Promise.withResolvers();
  let visits=0,entries=0,runtimes=0,checks=0,lists=0;
  const entryLoads=[],sessions=[];
  const listener=createServer(async(req,res)=>{
    if(req.url!=='/'){res.writeHead(404).end();return}
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    if(++visits>1){res.end(html);return}
    res.write(html.slice(0,cut));
    await lost.promise;
    res.end(html.slice(cut));
  });
  await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+listener.address().port;
  page.on('request',req=>{
    if(req.url().includes('/index-'))entryLoads.push(visits);
    if(req.url().endsWith('/api/workspace-session'))sessions.push(visits);
  });
  page.on('requestfailed',req=>{
    if(req.url().includes('/rolldown-runtime-'))setTimeout(lost.resolve,stalled?200:650);
  });
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/')return route.continue();
    if(url.pathname==='/api/workspace-session'){checks++;return route.fulfill({json:emptyBrowserSession(route.request())})}
    if(url.pathname==='/api/spaces'){lists++;return route.fulfill({json:empty})}
    if(url.pathname.startsWith('/api/')||route.request().method()!=='GET')return route.abort();
    if(url.pathname.includes('/rolldown-runtime-')&&++runtimes===1)return route.abort('connectionfailed');
    if(url.pathname.includes('/index-')&&++entries===1&&stalled){await gate.promise;return route.abort().catch(()=>{})}
    const response=await page.request.get(new URL(url.pathname+url.search,baseURL).href);
    await route.fulfill({response}).catch(()=>{});
  });
  try{
    await page.goto(origin,{waitUntil:'commit'});
    await expect(page.locator('#pi-create-space')).toBeVisible({timeout:10000});
    await first(page).fill(name);
    await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
    // WebKit can supply a successful companion from its module preload on
    // reload without going through route() a second time.
    expect({visits,runtimes,checks,lists,sessions}).toEqual({visits:2,runtimes:2,checks:1,lists:1,sessions:[2]});
    expect(entryLoads).toEqual([1,2]);
    if(stalled)expect(entries).toBe(2);
    else expect([1,2]).toContain(entries);
  }finally{
    lost.resolve();gate.resolve();
    listener.closeAllConnections();listener.close();
  }
});

for(const issue of ['empty','syntax','exception','persistent'])test('an unusable 200 runtime recovers at most once - '+issue,async({page})=>{
  const seen={visits:0,scripts:0,checks:[],lists:[],other:0};
  page.on('request',req=>{if(req.isNavigationRequest())seen.visits++});
  await page.route('**/api/**',r=>{
    const req=r.request(),path=new URL(req.url()).pathname;
    if(path==='/api/workspace-session'&&req.method()==='POST'&&req.postDataJSON().action==='initialize'){
      seen.checks.push(seen.visits);
      return r.fulfill({json:emptyBrowserSession(req)});
    }
    if(path==='/api/spaces'&&req.method()==='GET'){
      seen.lists.push(seen.visits);
      return r.fulfill({json:empty});
    }
    seen.other++;
    return r.abort();
  });
  await page.route(/\/rolldown-runtime-[\w-]+\.js$/,r=>{
    seen.scripts++;
    if(seen.visits>1&&issue!=='persistent')return r.continue();
    const body=issue==='syntax'?'export const x = )':issue==='exception'?'throw Error("broken runtime")':'';
    return r.fulfill({status:200,contentType:'text/javascript',headers:{'cache-control':'no-store'},body});
  });
  await page.goto('/',{waitUntil:'commit'});
  if(issue==='persistent'){
    await expect(page.getByRole('heading',{name:'工作区未能载入'})).toBeVisible({timeout:9000});
    await expect(page.locator('#pi-bootstrap-retry')).toBeVisible();
    await expect(first(page)).toHaveCount(0);
    expect(await page.evaluate(()=>localStorage.getItem('pi-anonymous-workspace'))).toBeNull();
    expect(seen).toEqual({visits:2,scripts:2,checks:[],lists:[],other:0});
  }else{
    await expect(page.locator('#pi-create-space')).toBeVisible({timeout:9000});
    await first(page).fill(name);
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    expect(seen).toEqual({visits:2,scripts:2,checks:[2],lists:[2],other:0});
  }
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
  await expect(again(page)).toHaveCSS('background-color','rgb(40, 80, 121)');
  const discard=page.getByRole('button',{name:'放弃输入并刷新',exact:true});
  await expect(discard).toHaveAttribute('id','pi-bootstrap-retry');
  await expect(discard).not.toHaveCSS('background-color','rgb(40, 80, 121)');
  const confirm=page.waitForEvent('dialog').then(async dialog=>{
    const message=dialog.message();await dialog.dismiss();return message;
  });
  await discard.click();
  expect(await confirm).toMatch(/清空/);
  await expect(first(page)).toHaveValue(name);
  await expect(second(page)).toHaveValue(topic);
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

for (const action of ['resume','retry','blocked']) test('an entry script with no response protects a live draft on '+action,async({page,context,hasTouch,browserName})=>{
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
    if(path==='/api/workspace-session'&&req.method()==='POST'&&req.postDataJSON().action==='initialize')return r.fulfill({json:emptyBrowserSession(req)});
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
    // A real mobile tap can start on "retry with draft" and end over
    // "recover workspace" if the stalled module arrives in between.
    const touch=action==='resume'&&hasTouch&&browserName==='chromium'
      ? await context.newCDPSession(page) : null;
    if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    gate.resolve();
    await expect(page.locator('#pi-create-space button[type=submit]')).toBeEnabled();
    if(touch){
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await expect(page.getByRole('button',{name:'创建研究空间',exact:true})).toHaveAttribute('aria-pressed','true');
      await expect(second(page)).toBeFocused();
      expect(navigation).toEqual(['/']);
    }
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

// A missing route component, unlike the recovery bundle itself, mounts
// React's error boundary and detaches the original server-rendered fields.
const shell=/\/workspace-shell-[\w-]+\.js(?:\?.*)?$/;
test('the route error boundary keeps both original fields for an explicit safe retry',async({context,page})=>{
  const state=await prepare(context,page,{missing:shell});
  await expect(page.getByRole('heading',{name:'工作区未能载入'})).toBeVisible();
  await expect(first(page)).toHaveValue(name);
  await expect(second(page)).toHaveValue(topic);
  expect(await page.evaluate(()=>window.typedField===document.querySelector('#pi-first-draft input'))).toBe(true);
  await expect(again(page)).toBeInViewport();
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  await expect(first(target)).toHaveValue(name);
  await expect(second(target)).toHaveValue(topic);
  await expect(first(page)).toHaveValue(name);
  await expect(second(page)).toHaveValue(topic);
  expect(await target.evaluate(()=>opener===null)).toBe(true);
  expect(state()).toEqual({checks:2,lists:1,writes:0,navigations:['/','/']});
});

test('a replacement account cannot receive text kept by the route error boundary',async({context,page})=>{
  const state=await prepare(context,page,{missing:shell,user:{mode:'account',signedIn:true}});
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  await expect(page.getByText(/未带入文字/)).toBeVisible();
  await expect(first(target)).toHaveValue('');
  await expect(second(target)).toHaveValue('');
  await expect(second(page)).toHaveValue(topic);
  expect(state().writes).toBe(0);
});

test('a change in another tab removes the retained route draft without submission',async({context,page})=>{
  const state=await prepare(context,page,{missing:shell});
  const tab=await context.newPage();
  await tab.goto('/privacy',{waitUntil:'domcontentloaded'});
  await tab.evaluate(()=>localStorage.setItem('pi-anonymous-workspace','new-guest-changed-fixture'));
  await expect(again(page)).not.toBeVisible();
  await expect(page.getByRole('button',{name:'重新加载',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.typedField.value)).toBe('');
  expect(state()).toEqual({checks:1,lists:0,writes:0,navigations:['/','/privacy']});
});

test('a delayed site icon and pending workspace do not turn completed script preloads into reloads',async({page})=>{
  let visits=0,checks=0,lists=0;
  page.on('request',r=>{
    if(r.isNavigationRequest())visits++;
    const path=new URL(r.url()).pathname;
    if(path==='/api/workspace-session')checks++;
    if(path==='/api/spaces')lists++;
  });
  const gate=Promise.withResolvers();
  const hold=async r=>{await gate.promise;await r.continue().catch(()=>{})};
  await page.route('**/pi-research-mark.png',hold);
  await page.route(shell,hold);
  try{
    await page.goto('/',{waitUntil:'commit'});
    await first(page).fill(name,{timeout:7000});
    expect(await first(page).evaluate(f=>!f.form)).toBe(true);
    expect([visits,checks,lists]).toEqual([1,1,0]);
  }finally{gate.resolve()}
  await expect(page.locator('#pi-create-space')).toBeVisible();
  await expect(first(page)).toHaveValue(name);
  expect([visits,checks,lists]).toEqual([1,1,1]);
});

for (const firstFailure of ['recovery','workspace-shell']) test('a failure in a different module after '+firstFailure+' gets a manual retry',async({page})=>{
  const blocked=[];
  // A new release has different chunk URLs. Give the second document a
  // distinct set of names, including imports, so a warm module cannot
  // satisfy the next deliberately missing URL from WebKit's memory cache.
  const aliases=new Map();
  const secondBuild=body=>body.replace(/([\w-]+)-([\w-]{8})\.js\b/g,(name,stem,hash)=>{
    const alias=stem+'-'+(hash[0]==='A'?'B':'A')+hash.slice(1)+'.js';
    aliases.set(alias,name);
    return alias;
  });
  let visits=0;
  await page.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url());
    if(req.isNavigationRequest()){
      if(++visits!==2)return r.continue();
      const response=await r.fetch();
      return r.fulfill({response,body:secondBuild(await response.text())});
    }
    if(!url.pathname.startsWith('/_next/static/chunks/')||req.method()!=='GET')return r.continue();
    const name=url.pathname.split('/').at(-1);
    const file=name.startsWith('recovery-')?'recovery':name.startsWith('workspace-shell-')?'workspace-shell':'';
    if(file&&visits===(firstFailure===file?1:2)){
      blocked.push(file);return missing(r);
    }
    const original=aliases.get(name);
    if(!original)return r.continue();
    url.pathname='/_next/static/chunks/'+original;
    const response=await r.fetch({url:url.href});
    await r.fulfill({response,body:secondBuild(await response.text())}).catch(()=>{});
  });
  await page.goto('/',{waitUntil:'commit'});
  await expect.poll(()=>new Set(blocked).size,{timeout:8000}).toBe(2);
  const manual=page.getByRole('button',{name:/^(重新加载|刷新页面)$/});
  await expect(manual).toBeVisible({timeout:6000});
  // Wait past the delayed auto-reload guard on the second page.
  await page.waitForTimeout(950);
  expect(visits).toBe(2);
  await manual.click();
  await expect(page.locator('#pi-create-space')).toBeVisible();
  expect(visits).toBe(3);
});

// The server may be reachable, but not answering the first list request.
for (const mode of ['manual','automatic','owner']) test('an unanswered list keeps draft ownership during '+mode+' recovery',async({page})=>{
  const hold=Promise.withResolvers();
  let session=0,lists=0,writes=0;
  // Let the normal API confirm the local draft if the browser began
  // typing before the access response. Only the list is unresponsive.
  await page.route('**/api/workspace-session',r=>{
    expect(r.request().postDataJSON().action).toBe('initialize');
    session++;
    return r.continue();
  });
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

for (const action of ['copy','edited','cleared','other space','failed']) test('a replacement with a delayed list protects both drafts on '+action,async({page,context})=>{
  const hold=Promise.withResolvers();
  const state=await prepare(context,page,{list:async r=>{
    await hold.promise;
    if(action==='failed')return r.fulfill({status:403,json:{error:'unavailable'}});
    const spaces=action==='other space'?[{id:'another-space',name:'别处已建'}]:[];
    return r.fulfill({json:{...empty,spaces}});
  }});
  const next=context.waitForEvent('page');
  await again(page).click();
  const target=await next;
  const create=target.locator('#pi-create-space button[type=submit]');
  try{
    await expect(first(target)).toBeEditable();
    await expect.poll(()=>state().lists).toBe(1);
    await expect(create).toBeDisabled();
    // The original window checks for a destination every 250 ms. A pending
    // guest form can be visible for many such checks before the list arrives.
    await page.waitForTimeout(950);
    await expect(first(target)).toHaveValue('');
    await expect(second(target)).toHaveValue('');
    if(action==='edited'||action==='cleared'){
      await second(target).fill('这里只保留我自己写的');
      if(action==='cleared')await second(target).fill('');
      await second(target).blur();
    }
    expect(state().writes).toBe(0);
  } finally {hold.resolve()}
  if(action==='copy'){
    await expect(first(target)).toHaveValue(name,{timeout:7500});
    await expect(second(target)).toHaveValue(topic);
    await expect(create).toBeEnabled();
    await expect(page.getByText(/文字已带入新页/)).toBeVisible();
  }else{
    if(action==='failed'||action==='other space')await expect(target.getByRole('alert')).toBeVisible();
    else await expect(target.getByRole('button',{name:'恢复工作区',exact:true})).toBeEnabled();
    await expect(page.getByText(/未带入文字/)).toBeVisible();
    await expect(first(target)).toHaveValue('');
    await expect(second(target)).toHaveValue(action==='edited'?'这里只保留我自己写的':'');
  }
  await expect(first(page)).toHaveValue(name);
  await expect(second(page)).toHaveValue(topic);
  expect(state()).toEqual({checks:2,lists:1,writes:0,navigations:['/','/']});
});
