import {test,expect} from '@playwright/test';

for (const start of ['sign out','empty after exit','blocked after exit','Chinese after exit']) {
  test('create a clean browser workspace in the requested language after '+start,async({page,baseURL})=>{
    const en = start !== 'Chinese after exit';
    const suffix = en ? '?lang=en' : '';
    const failures = [], actions = [], blocked = [];
    page.on('pageerror',e=>failures.push(e.message));
    await page.context().route('**/*',r=>{
      const req=r.request(), u=new URL(req.url());
      const downstream=u.pathname==='/api/workspace-session';
      const yes=u.origin===new URL(baseURL).origin &&
        (req.method()==='GET' && (!u.pathname.startsWith('/api/') || u.pathname==='/api/spaces') ||
         req.method()==='POST' && downstream && (u.searchParams.has('action')?
          ['logout','guest'].includes(u.searchParams.get('action')):req.postDataJSON().action==='initialize'));
      if(!yes){blocked.push(req.method()+' '+u.pathname);return r.abort()}
      if (downstream)actions.push(u.searchParams.get('action')||'initialize');
      return r.continue();
    });
    const button=name=>page.getByRole('button',{name,exact:true});
    if(start==='sign out'){
      await page.goto('/');
      await button('EN').click();
      await page.getByRole('textbox',{name:'Space name',exact:true}).fill('old draft must not return');
      await button('Account & sign out').click();
      await button('Sign out of this browser').click();
      await button('Confirm sign out').click();
      await expect(page).toHaveURL('/signed-out?lang=en');
      await expect(page.getByRole('heading',{level:1})).toHaveText('Signed out of Pi Research');
    } else {
      if (start==='blocked after exit') await page.addInitScript(()=>{
        Object.defineProperty(window,'localStorage',{get(){throw new DOMException("Blocked","SecurityError")}});
      });
      await page.context().addCookies([{name:'pi_workspace_signed_out',value:'1',url:baseURL}]);
      await page.goto('/signed-out'+suffix);
    }
    await button(en?'Start a new browser workspace':'开始新浏览器工作区').click();
    await expect.poll(()=>new URL(page.url()).pathname).toBe('/');
    const input=page.locator('input[maxlength="80"]:visible').first();
    await expect(input).toBeEditable();
    await expect(input).toHaveValue('');
    await expect.poll(()=>actions.length).toBe(start==='sign out'?4:2);
    expect(actions).toEqual(start==='sign out'?['initialize','logout','guest','initialize']:['guest','initialize']);
    expect(blocked).toEqual([]);
    expect(failures).toEqual([]);
    const choice=button(en?'EN':'中文');
    await expect(choice).toBeVisible();
    await expect(choice).toHaveAttribute('aria-pressed','true');
    await expect(page.getByRole('textbox',{name:en?'Space name':'空间名称',exact:true})).toBeEditable();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    if (start==="blocked after exit") {
      await button("中文").click();
      await expect(button("中文")).toHaveAttribute("aria-pressed","true");
      await page.reload();
      await expect(page.getByRole("textbox",{name:"空间名称",exact:true})).toBeEditable();
      expect(blocked).toEqual([]);
      expect(failures).toEqual([]);
    }
  });
}
