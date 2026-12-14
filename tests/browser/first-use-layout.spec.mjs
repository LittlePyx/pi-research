import {test,expect} from '@playwright/test';

test('a missing framework retries only once and keeps the original link for manual recovery',async({page})=>{
  let blocked=0,docs=0,session=0,offline=true;
  page.on('request',req=>{
    if(req.isNavigationRequest())docs++;
    if(new URL(req.url()).pathname==='/api/workspace-session')session++;
  });
  await page.route(/\/framework-[^/]+\.js(?:\?.*)?$/,route=>{
    if(!offline)return route.continue();
    blocked++;
    return route.abort('failed');
  });
  const hash='#today?space=return-from-offline';
  await page.goto('/'+hash,{waitUntil:'commit'});
  const retry=page.getByRole('button',{name:'刷新页面',exact:true});
  await expect(page.getByText('正在读取你的工作区',{exact:true})).toBeVisible();
  await expect(retry).toBeVisible({timeout:18000});
  expect(blocked).toBeGreaterThan(0);
  expect(docs).toBe(2);
  expect(session).toBe(0);
  offline=false;
  await retry.click();
  await expect(page.getByRole('heading',{name:'回到你的研究'})).toBeVisible();
  expect(new URL(page.url()).hash).toBe(hash);
  expect(docs).toBe(3);
});

test('a single runtime connection failure recovers before the first workspace request',async({page})=>{
  let docs=0,session=0,aborted=0;
  page.on('request',req=>{
    if(req.isNavigationRequest())docs++;
    if(new URL(req.url()).pathname==='/api/workspace-session')session++;
  });
  await page.route(/\/rolldown-runtime-[^/]+\.js(?:\?.*)?$/,route=>{
    if(docs!==1)return route.continue();
    aborted++;
    return route.abort('connectionfailed');
  });
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.getByRole('textbox',{name:'空间名称',exact:true})).toBeVisible({timeout:20000});
  expect(aborted).toBeGreaterThan(0);
  expect(docs).toBe(2);
  expect(session).toBe(1);
});

test('boot recovery stays manual when per-tab storage is unavailable',async({page})=>{
  let docs=0;
  page.on('request',req=>{if(req.isNavigationRequest())docs++});
  await page.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new Error('blocked')}}));
  await page.route(/\/framework-[^/]+\.js(?:\?.*)?$/,route=>route.abort('failed'));
  await page.goto('/',{waitUntil:'commit'});
  await expect(page.getByRole('button',{name:'刷新页面',exact:true})).toBeVisible({timeout:18000});
  expect(docs).toBe(1);
});

test('failure to load access does not offer a placeholder workspace or private tools',async({page})=>{
  let available=false;
  const extra=[];
  await page.route('**/api/**',route=>{
    if(available)return route.continue();
    const path=new URL(route.request().url()).pathname;
    if(path!=='/api/workspace-session')extra.push(path);
    return route.fulfill({status:403,json:{error:'access unavailable'}});
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('研究空间暂时未能载入');
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'询问 Pi'})).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(extra).toEqual([]);
  available=true;
  await page.getByRole('button',{name:'重新载入',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'空间名称',exact:true})).toBeVisible();
});

test('a delayed first open leaves the link intact and offers a readable public briefing before access', async ({page,context,isMobile})=>{
  if (isMobile) await page.setViewportSize({width:320,height:720});
  const api=[];
  context.on('request',request=>{
    const {pathname}=new URL(request.url());
    if (pathname.startsWith('/api/')) api.push(request.method()+' '+pathname);
  });
  let release;
  const pending=new Promise(resolve=>{ release=resolve; });
  await context.route(url=>url.pathname.endsWith('.js'), async route=>{
    if (route.request().frame().page()!==page) return route.abort();
    if (/\/framework-[^/]+\.js$/.test(new URL(route.request().url()).pathname)) await pending;
    await route.continue();
  });
  const hash='#today?space=delayed-first-open';
  try {
    await page.goto('/'+hash,{waitUntil:'commit'});
    const sample=page.getByRole('link',{name:'先读一篇研究快报样刊'});
    // IntersectionObserver can be paused with the page's rendering clock.
    // Check the actual visible rectangle and hit target before clicking.
    const reachable=async locator=>expect.poll(async()=>{
      if (!await locator.isVisible()) return false;
      return locator.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.top>=0 && rect.left>=0 && rect.bottom<=innerHeight && rect.right<=innerWidth
          && el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      });
    }).toBe(true);
    await reachable(sample);
    await expect(sample).toHaveAttribute('rel','noopener noreferrer');
    const rect=await sample.boundingBox();
    const next=context.waitForEvent('page');
    await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
    const brief=await next;
    await expect(brief).toHaveURL(/\/demo\/brief$/);
    await expect(brief.getByRole('heading',{name:/固态电池里的锂枝晶/})).toBeVisible();
    await expect(brief.locator('figure a').first()).toHaveAttribute('href',/\/figures\/5$/);
    await expect.poll(()=>brief.locator('figure img').first().evaluate(el=>el.naturalWidth)).toBeGreaterThan(0);
    expect(new URL(page.url()).hash).toBe(hash);
    expect(api).toEqual([]);
    await brief.close();
    await reachable(page.getByRole('button',{name:'刷新页面',exact:true}));
    expect(api).toEqual([]);
  } finally { release(); }
  await expect(page.getByRole('heading',{name:'回到你的研究'})).toBeVisible();
  expect(new URL(page.url()).hash).toBe(hash);
  expect(api).toEqual(['POST /api/workspace-session','GET /api/spaces']);
});

test('a visitor can preview the demo above the form without creating a space or losing their draft',async({page,context},testInfo)=>{
  const unexpected=[];
  context.on('request',req=>{
    const u=new URL(req.url());
    if(u.pathname==='/api/spaces' && req.method()!=='GET')unexpected.push(req.method());
    if(u.pathname==='/api/monitor'||u.pathname==='/api/model-settings')unexpected.push(u.pathname);
  });
  await page.setViewportSize({width:testInfo.project.name==='mobile'?320:1280,height:720});
  await page.goto('/');
  const name=page.getByRole('textbox',{name:'空间名称',exact:true});
  await name.fill('My draft');
  await page.locator('.pi-welcome-card textarea').fill('A question that is not sent to the demo');
  await page.getByRole('button',{name:'EN',exact:true}).click();
  const preview=page.getByRole('link',{name:'Explore the demo'});
  await expect(preview).toBeInViewport();
  expect((await preview.boundingBox()).y).toBeLessThan((await page.locator('.pi-welcome-card').boundingBox()).y);
  const [demo]=await Promise.all([context.waitForEvent('page'),preview.click()]);
  await expect(demo.getByRole('heading',{name:'Today’s brief',exact:true})).toBeVisible();
  expect(await demo.evaluate(()=>window.opener===null)).toBe(true);
  expect(demo.url()).not.toContain('draft');
  expect(await demo.locator('body').innerText()).not.toContain('A question that is not sent');
  await demo.close();
  await expect(page.getByRole('textbox',{name:'Space name',exact:true})).toHaveValue('My draft');
  await expect(page.locator('.pi-welcome-card textarea')).toHaveValue('A question that is not sent to the demo');
  expect(unexpected).toEqual([]);
});

test('a demo visitor can distinguish a published article and its preprint from the details panel',async({page})=>{
  await page.goto('/demo?lang=zh#paper/chen-kls?space=demo-mathematics');
  await expect(page.getByRole('link',{name:'期刊原文 · DOI'})).toHaveAttribute('href','https://doi.org/10.1007/s00039-021-00558-4');
  await expect(page.getByRole('link',{name:'arXiv 预印本'})).toHaveAttribute('href','https://arxiv.org/abs/2011.13661');
  await page.getByRole('navigation',{name:'论文内容'}).getByRole('button',{name:'依据',exact:true}).click();
  const record=page.locator('.pi-paper-evidence-details');
  await record.locator('summary').click();
  await expect(record.getByText('2021年3月24日',{exact:true})).toBeVisible();
  await expect(record.getByText('2020年11月27日',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
});

test('brand, sign-in and language stay legible before first use in both languages',async({page},testInfo)=>{
  const small=testInfo.project.name==='mobile';
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'开始你的研究'})).toBeVisible();
  const form=page.getByRole('textbox',{name:'空间名称',exact:true});
  await form.fill('QA');
  const header=page.locator('.pi-workspace-welcome>header');
  for (const width of small?[320,390]:[820,1280]) {
    await page.setViewportSize({width,height:850});
    for(const en of [false,true]){
      await header.getByRole('button',{name:en?'EN':'中文',exact:true}).click();
      const login=header.getByRole('link',{name:en?'Sign in with ChatGPT':'登录 ChatGPT',exact:true});
      await expect(login).toBeVisible();
      await expect(page.getByRole('textbox',{name:en?'Space name':'空间名称',exact:true})).toHaveValue('QA');
      await expect(page.locator('.pi-welcome-form-note')).toContainText(en?'personal model key':'个人模型密钥');
      await expect(page.locator('.pi-welcome-form-note')).toContainText(/ChatGPT.*DeepSeek/);
      const contrast=await page.locator('.pi-welcome-form-note').evaluate(node=>{
        const luminance=el=>{
          const rgb=el.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255)
            .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
          return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
        };
        return (luminance(getComputedStyle(node.closest('.pi-welcome-card')).backgroundColor)+0.05)/
          (luminance(getComputedStyle(node).color)+0.05);
      });
      expect(contrast).toBeGreaterThanOrEqual(4.5);
      const result=await header.evaluate(h=>{
        const lines=[...h.querySelectorAll('strong,button,a')].map(el=>{
          const r=document.createRange();r.selectNodeContents(el);
          return new Set([...r.getClientRects()].map(rect=>Math.round(rect.top))).size;
        });
        const brand=h.querySelector('.pi-welcome-brand').getBoundingClientRect();
        const lang=h.querySelector('.pi-welcome-language').getBoundingClientRect();
        const account=h.querySelector('.pi-welcome-account').getBoundingClientRect();
        return {lines,overlap:brand.right>lang.left || account.top<brand.bottom&&account.left<brand.right,
          overflow:document.documentElement.scrollWidth>window.innerWidth+1};
      });
      expect(result.lines).toEqual([1,1,1,1,1]);
      expect(result.overflow).toBe(false);
      expect(result.overlap).toBe(false);
      if(width===390||width===1280)await page.screenshot({path:testInfo.outputPath('entry-'+width+'-'+(en?'en':'zh')+'.png'),animations:'disabled'});
    }
  }
  await page.reload();
  await expect(page.getByRole('textbox',{name:'Space name',exact:true})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await header.getByRole('button',{name:'中文',exact:true}).click();
  await page.reload();
  await expect(form).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang','zh-CN');
});

for (const lang of ['zh','en']) test('reading starts above a missing figure and keeps source controls reachable in '+lang,async({page},testInfo)=>{
  const widths=testInfo.project.name==='mobile'?[320,390]:[820,1280];
  const view=page.locator('main.pi-paper-workspace');
  const more=view.locator('.v2-paper-more-actions');
  const trigger=more.locator('summary');
  for(const [paper,doi,preprint] of [['chen-kls','10.1007/s00039-021-00558-4',true],['kls-localization','10.1007/bf02574061',false]]){
    await page.goto('/demo?lang='+lang+'#paper/'+paper+'?space=demo-mathematics');
    await expect(view.locator('.v2-original-link')).toHaveAttribute('href','https://doi.org/'+doi);
    await expect(view.locator('.pi-preprint-link')).toHaveCount(preprint?1:0);
    await expect(view.locator('.pi-paper-abstract p').first()).toBeVisible();
    await expect(view.locator('.pi-paper-lead .pi-paper-figure-state')).toBeVisible();
    await expect(view.locator('.pi-paper-reading-guide + .pi-paper-lead')).toHaveCount(1);
    await page.evaluate(()=>document.fonts.ready);
    for(const width of widths){
      await page.setViewportSize({width,height:780});
      const layout=await view.evaluate(el=>{
        const bounds=q=>el.querySelector(q).getBoundingClientRect();
        const date=document.createRange();
        date.selectNodeContents(el.querySelector('.pi-paper-date'));
        const targets=Array.from(el.querySelectorAll('.v2-paper-primary-actions > :is(a,button), .v2-paper-more-actions > summary'));
        const actions=targets.map(node=>node.getBoundingClientRect());
        const nav=bounds('.pi-paper-panel-navigation');
        const title=el.querySelector('h1');
        return {
          overflow:document.documentElement.scrollWidth-innerWidth,
          dateLines:new Set(Array.from(date.getClientRects(),r=>Math.round(r.top))).size,
          clipped:title.scrollWidth>title.clientWidth+1||title.scrollHeight>title.clientHeight+1,
          controls:targets.map(target=>[target.offsetWidth,target.offsetHeight]),
          sameLine:actions.every((r,i)=>Math.abs(r.top-actions[0].top)<2 && (!i||r.left>=actions[i-1].right-1)),
          ordered:nav.bottom<=actions[0].top+1 || nav.right<=actions[0].left+1,
          abstract:bounds('.pi-paper-abstract').top+scrollY,
        };
      });
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.dateLines).toBe(1);
      expect(layout.clipped).toBe(false);
      expect(layout.sameLine).toBe(true);
      expect(layout.ordered).toBe(true);
      expect(layout.controls).toHaveLength(preprint?4:3);
      for(const [w,h] of layout.controls){
        expect(w).toBeGreaterThanOrEqual(44);
        expect(h).toBeGreaterThanOrEqual(44);
      }
      expect(layout.abstract).toBeLessThan(680);
      await trigger.focus();
      await page.keyboard.press('Enter');
      const menu=more.locator('.pi-action-list');
      await expect(menu).toBeVisible();
      const rect=await menu.boundingBox();
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x+rect.width).toBeLessThanOrEqual(width+1);
      await menu.getByRole('button').first().focus();
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(trigger).toBeFocused();
    }
  }
});

test('a stalled stylesheet cannot hide a first visit or stop the welcome form',async({page})=>{
  const held=Promise.withResolvers(),start=Promise.withResolvers();
  const requests=[];
  page.on('request',r=>{
    const {pathname}=new URL(r.url());
    if(pathname.startsWith('/api/'))requests.push([r.method(),pathname]);
  });
  await page.route(u=>u.pathname.endsWith('.css'),async r=>{await held.promise;await r.continue()});
  await page.route(/\/index-[^/]+\.js(?:\?.*)?$/,async r=>{await start.promise;await r.continue()});
  try{
    await page.goto('/',{waitUntil:'commit'});
    await expect(page.getByText('Pi Research',{exact:true}).first()).toBeVisible();
    await expect(page.locator('.pi-workspace-welcome')).toHaveCSS('background-color','rgb(247, 248, 250)');
    expect(await page.locator('body').evaluate(e=>getComputedStyle(e).margin)).toBe('0px');
    start.resolve();
    const name=page.getByRole('textbox',{name:'空间名称',exact:true});
    await name.fill('资料检索');
    await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('资料检索');
    expect(requests).toEqual([['POST','/api/workspace-session'],['GET','/api/spaces']]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }finally{held.resolve();start.resolve()}
});
