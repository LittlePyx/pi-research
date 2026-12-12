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
