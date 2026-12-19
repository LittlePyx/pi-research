import {expect,test} from '@playwright/test';

test('dense similarity graphs keep positions across evidence and year filters',async({page},info)=>{
  await page.goto('/__acceptance/start');
  const space=new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('space');
  const record=(id,index)=>({id,canonicalId:id,title:'Study '+index,authors:'Author '+index,year:String(2020+index%3),url:''});
  const origin=record('origin',0),papers=Array.from({length:12},(_,i)=>record('neighbor-'+i,i+1));
  const edges=papers.flatMap((p,i)=>{
    const direct={from:'origin',to:p.id,weight:.75-i*.03,source:'Fixture',references:i%2?2:0,citing:i%2?0:2};
    return i%3===0?[direct]:[direct,{...direct,from:papers[i-1].id}];
  });
  await page.route('**/api/library-graph?**',r=>r.fulfill({json:{map:{origin,papers,edges},scanned:120,limit:768,originHasLinks:true}}));
  await page.goto('/#threads?'+new URLSearchParams({graph:'origin',space,graphMode:'similarity',libraryFocus:'origin'}));
  const panel=page.getByRole('region',{name:'相似论文网络',exact:true});
  const selected=panel.getByRole('button',{name:'Study 2',exact:true});
  let before;
  if(info.project.name==='desktop'){
    before=await selected.getAttribute('style');
    await selected.focus();
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('region',{name:'相似关系详情'})).toContainText('Study 2');
  }
  await panel.getByRole('combobox',{name:'依据',exact:true}).selectOption('reference');
  await expect(panel.getByRole('button',{name:'Study 1',exact:true})).toHaveCount(0);
  await panel.getByRole('combobox',{name:'年份',exact:true}).selectOption('2022');
  await expect(selected).toBeVisible();
  if(before)expect(await selected.getAttribute('style')).toBe(before);
  if(info.project.name==='mobile'){
    await panel.getByRole('combobox',{name:'排序',exact:true}).selectOption('recent');
    await panel.getByRole('button',{name:'展开图谱'}).click();
    await expect(page.getByRole('dialog').getByRole('button',{name:'Study 2',exact:true})).toBeVisible();
    await page.keyboard.press('Escape');
  }
  await panel.getByRole('combobox',{name:'年份',exact:true}).selectOption('');
  await panel.getByRole('combobox',{name:'依据',exact:true}).selectOption('all');
  if(info.project.name==='desktop')await panel.screenshot({path:info.outputPath('dense-similarity.png')});
});
