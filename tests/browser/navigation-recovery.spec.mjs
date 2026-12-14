import {expect,test} from '@playwright/test';

for(const resource of ['script','style'])for(const failure of [false,true]){
  test('leaving a pending workspace '+resource+(failure?' that fails during navigation':'')+' cannot restart the old address',async({page})=>{
    const session=await page.request.get('/__acceptance/start',{maxRedirects:0});
    expect(session.status()).toBe(302);
    const parked=Promise.withResolvers(),leaving=Promise.withResolvers();
    const loads=[];
    page.on('request',r=>{
      if(r.isNavigationRequest()&&r.frame()===page.mainFrame()){
        const url=new URL(r.url());
        loads.push(url.pathname+url.search);
      }
    });
    let once=false;
    await page.route(url=>resource==='style'?/\/research-app[.-][^/]+\.css$/.test(url.pathname):/\/research-app-[^/]+\.js$/.test(url.pathname),async route=>{
      if(once)return route.continue();
      once=true;
      parked.resolve();
      await leaving.promise;
      await route.abort('failed').catch(()=>{});
    });
    // Leave the old document alive while the destination is in flight.
    // A failed import at this point must not spend either page's retry.
    if(failure)await page.route(url=>url.pathname==='/privacy',async route=>{
      leaving.resolve();
      await new Promise(resolve=>setTimeout(resolve,350));
      await route.continue().catch(()=>{});
    });
    try{
      const listing=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/spaces');
      await page.goto('/?start=previous#library?space=acceptance-library',{waitUntil:'commit'});
      await Promise.all([parked.promise,listing]);
      await page.goto('/privacy',{timeout:7500});
      await expect(page).toHaveURL(/\/privacy$/);
      expect(loads).toEqual(['/?start=previous','/privacy']);
      expect(await page.evaluate(()=>sessionStorage.getItem('pi:bootstrap-reload-at'))).toBeNull();
    }finally{leaving.resolve()}
  });
}
