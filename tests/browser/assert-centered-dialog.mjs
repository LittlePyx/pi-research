import {expect} from '@playwright/test';

export async function expectCenteredDialog(panel){
 await expect(panel).toBeVisible();
 await expect(async()=>{
  const {left,right,top,bottom}=await panel.evaluate(node=>{
   const {left,right,top,bottom}=node.getBoundingClientRect();
   return {left,right:document.documentElement.clientWidth-right,top,bottom:window.innerHeight-bottom};
  });
  expect(Math.min(left,right,top,bottom)).toBeGreaterThanOrEqual(8);
  expect(Math.abs(left-right)).toBeLessThanOrEqual(2);
  expect(Math.abs(top-bottom)).toBeLessThanOrEqual(2);
 }).toPass();
}
