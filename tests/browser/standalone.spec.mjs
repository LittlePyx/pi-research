import {test,expect} from '@playwright/test';

test('standalone exit and privacy pages are legible in both languages without loading workspace data',async({page,baseURL},info)=>{
  if(info.project.name==='mobile') await page.setViewportSize({width:320,height:760});
  const failed=[],api=[];
  page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))api.push(new URL(r.url()).pathname)});
  page.on('response',r=>{if(r.status()>=400)failed.push(new URL(r.url()).pathname)});
  const fits=async()=>{
    const heading=page.getByRole('heading',{level:1});
    await expect(heading).toBeVisible();
    await expect.poll(()=>heading.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(24);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  };
  await page.context().addCookies([{name:'pi_workspace_signed_out',value:'1',url:baseURL}]);
  for(const en of [false,true]){
    const suffix=en?'?lang=en':'';
    await page.goto('/signed-out'+suffix);
    await fits();
    await expect(page.getByRole('heading',{level:1})).toHaveText(en?'Signed out of Pi Research':'已退出 Pi Research');
    for(const label of en?['Sign in with ChatGPT','Start a new browser workspace']:['登录 ChatGPT','开始新浏览器工作区']){
      const button=page.getByRole('button',{name:label});
      await expect(button).toBeVisible();
      expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole('link',{name:en?'Data & privacy':'数据与隐私'}).click();
    await expect(page).toHaveURL('/privacy'+suffix);
    await fits();
    await expect(page.getByRole('heading',{level:2,name:en?'Which key is used':'使用哪个密钥'})).toBeVisible();
    await expect(page.getByText(en?/Without one, a connected workspace/:/未配置个人密钥时，已连接账号的工作区/)).toBeVisible();
    await expect(page.getByRole('heading',{level:2,name:en?'How your personal key is sent':'个人密钥如何传输'})).toBeVisible();
    await expect(page.getByText(en?/includes it in requests to the site’s API/:/访问本站 API 时浏览器会附带此 Cookie/)).toBeVisible();
    await expect(page.getByRole('navigation').getByRole('link').last()).toHaveAttribute('lang',en?'zh-CN':'en');
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.reload();
    await expect(page.getByRole('heading',{level:1})).toHaveText(en?'Data & privacy':'数据与隐私');
    await page.getByRole('navigation').getByRole('link').first().click();
    await expect(page).toHaveURL('/signed-out'+suffix);
    await expect(page.getByRole('heading',{level:1})).toHaveText(en?'Signed out of Pi Research':'已退出 Pi Research');
  }
  expect(api).toEqual([]);
  expect(failed).toEqual([]);
});

test('first visit needs only the form styles and does not preload reader styles or unused fonts',async({page})=>{
  const resources=[],failed=[];
  page.on('request',r=>{
    const name=new URL(r.url()).pathname.split('/').at(-1);
    if(name?.endsWith('.css')||name?.endsWith('.woff2'))resources.push(name);
  });
  page.on('response',r=>{if(r.status()>=400)failed.push(new URL(r.url()).pathname)});
  await page.goto('/');
  const title=page.getByRole('textbox',{name:'空间名称'});
  await expect(title).toBeVisible();
  expect(await title.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  expect(resources.filter(name=>/research-app|workspace-theme|math-rendering|(?:geist|katex).+woff2/i.test(name))).toEqual([]);
  expect(failed).toEqual([]);
});
