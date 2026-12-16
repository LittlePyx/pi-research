import {test,expect} from '@playwright/test';

const snapshot='/share/legacy-share-format-regression';
const entries=[
  ['public exit page','/signed-out','进入工作区'],
  ['English exit page','/signed-out?lang=en','Open workspace'],
  ['invalid link','/unknown-research-page','返回研究工作区 →'],
  ['snapshot header',snapshot,'Pi Research'],
  ['snapshot footer',snapshot,'打开研究工作区'],
];

for(const [entry,url,label] of entries){
  test('enter a private workspace from the '+entry,async({page,baseURL})=>{
    const errors=[],access=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{
      const path=new URL(request.url()).pathname;
      if(/^\/api\/(?:workspace-session|spaces|monitor)$/.test(path))access.push(request.method()+' '+path);
    });
    await page.goto(url);
    const link=page.getByRole('link',{name:label,exact:true});
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href','/');
    // Exercise the hydrated link too. A plain HTML link can work well
    // before the navigation runtime has attached its click handler.
    await link.scrollIntoViewIfNeeded();
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    expect(access).toEqual([]);
    if(entry==='English exit page'){await link.focus();await page.keyboard.press('Enter')}
    else await link.click();
    await expect.poll(()=>errors[0]||page.url()).toBe(new URL('/',baseURL).href);
    const name=page.getByRole('textbox',{name:'空间名称',exact:true});
    await name.fill('从公开页面返回');
    await expect(page.getByRole('button',{name:'创建并进入空间',exact:true})).toBeEnabled();
    await expect(name).toHaveValue('从公开页面返回');
    expect(errors).toEqual([]);
    expect(access).toEqual(['POST /api/workspace-session','GET /api/spaces']);
  });
}
