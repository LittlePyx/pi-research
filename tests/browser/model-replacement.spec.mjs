import {test,expect} from '@playwright/test';

for(const saved of [true,false])test('a rejected Bailian replacement explains the region '+(saved?'and preserves the verified provider':'without claiming a first connection'),async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:760});
  const probes=[];
  await page.route('**/api/spaces',async route=>{
    const response=await route.fetch({maxRetries:1});
    await route.fulfill({response,json:{...await response.json(),modelConfigured:saved,
      provider:saved?'deepseek':null,model:saved?'deepseek-flash':null,modelCredentialSource:saved?'browser':null}});
  });
  await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='GET'?route.continue():route.abort());
  await page.route(url=>url.pathname==='/api/model-settings',route=>{
    if(route.request().method()==='POST'){
      probes.push(route.request().postDataJSON().provider);
      return route.fulfill({status:422,json:{error:'deepseek_credential_invalid',phase:'models'}});
    }
    probes.push('saved');
    return route.fulfill({json:{configured:saved,source:saved?'browser':null,provider:saved?'deepseek':null,model:'deepseek-flash'}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library');
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  const trigger=page.locator('.v2-sidebar').getByRole('button',{name:'打开 AI 模型设置',exact:true});
  async function open(){
    await expect(menu.or(trigger).filter({visible:true}).first()).toBeVisible();
    if(!await trigger.isVisible())await menu.click();
    await trigger.click();
  }
  await open();
  const panel=page.locator('.pi-model-panel');
  const key=panel.locator('#pi-model-key');
  const provider=panel.getByRole('combobox');
  const status=panel.locator('.pi-model-connection');
  if(saved){
    await expect(status).toHaveText('已配置');
    expect(probes).toEqual([]);
    await panel.getByRole('button',{name:'检测已保存连接'}).click();
    await expect(status).toHaveText('已验证');
  }
  await provider.selectOption('bailian-cn');
  await key.fill('isolated-disabled-credential');
  if(saved)await expect(panel.getByRole('button',{name:'检测已保存连接'})).toBeDisabled();
  else await expect(panel.getByRole('button',{name:'检测已保存连接'})).toHaveCount(0);
  await panel.getByRole('button',{name:'显示',exact:true}).click();
  await panel.getByRole('button',{name:'验证并保存',exact:true}).click();
  const error=panel.getByRole('alert');
  await expect(error).toContainText('百炼北京地域');
  await expect(key).toHaveAttribute('type','password');
  await expect(status).toHaveText(saved?'已验证':'认证失败');
  if(saved)await expect(error).toContainText('原连接设置已保留');
  else await expect(error).not.toContainText('原连接设置已保留');
  await expect(error).not.toContainText('isolated-disabled');
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(probes).toEqual(saved?['saved','bailian-cn']:['bailian-cn']);
  await panel.getByRole('button',{name:'关闭',exact:true}).click();
  await open();
  if(saved)await expect(provider).toHaveValue('deepseek');
  await expect(key).toHaveValue('');
  await expect(panel.getByRole('alert')).toHaveCount(0);
});

test('reading, reloading and removing a personal key do not verify the key or the fallback model',async({page,isMobile})=>{
  if(isMobile)await page.setViewportSize({width:320,height:760});
  let removed=false;
  const requests=[];
  await page.route(url=>url.pathname==='/api/spaces',async route=>{
    const response=await route.fetch({maxRetries:1});
    await route.fulfill({response,json:{...await response.json(),modelConfigured:true,
      provider:removed?'deepseek':'bailian-cn',model:removed?'deepseek-flash':'deepseek-v4.1-flash',
      modelCredentialSource:removed?'server':'browser'}});
  });
  await page.route(url=>url.pathname==='/api/monitor',route=>route.request().method()==='GET'?route.continue():route.abort());
  await page.route(url=>url.pathname==='/api/model-settings',route=>{
    const request=route.request(), url=new URL(request.url());
    requests.push(request.method()+url.search);
    if(request.method()==='DELETE'){
      removed=true;
      return route.fulfill({json:{configured:false,source:null,browserStored:false}});
    }
    return route.fulfill({json:{configured:true,verified:false,source:'server',provider:'deepseek',model:'deepseek-flash'}});
  });
  await page.goto('/__acceptance/start');
  await page.goto('/#today?space=acceptance-library');
  const menu=page.getByRole('button',{name:'菜单',exact:true});
  const trigger=page.locator('.v2-sidebar').getByRole('button',{name:'打开 AI 模型设置',exact:true});
  const panel=page.locator('.pi-model-panel');
  async function open(){
    await expect(menu.or(trigger).filter({visible:true}).first()).toBeVisible();
    if(!await trigger.isVisible())await menu.click();
    await expect(trigger).toContainText('已配置');
    await trigger.click();
    await expect(panel.locator('.pi-model-connection')).toHaveText('已配置');
    await expect(panel.locator('#pi-model-key')).toHaveValue('');
  }
  await open();
  await expect(panel.getByRole('combobox')).toHaveValue('bailian-cn');
  await page.reload();
  await open();
  expect(requests).toEqual([]);
  await panel.getByRole('button',{name:'移除 Key'}).click();
  await expect(panel.locator('.pi-model-provider')).toContainText('使用站点额度');
  await expect(panel.locator('.pi-model-connection')).toHaveText('已配置');
  await expect(panel.getByRole('combobox')).toHaveValue('deepseek');
  await expect(panel.getByRole('button',{name:'移除 Key'})).toHaveCount(0);
  await page.reload();
  await open();
  expect(requests).toEqual(['DELETE','GET']);
});
