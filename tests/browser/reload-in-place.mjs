// On Firefox the automation protocol can perform a navigation and add a
// history entry. Use the browser's reload action for Back/Forward scenarios.
export async function reloadInPlace(page) {
  const before=await page.evaluate(()=>[location.href,history.length]);
  await Promise.all([page.waitForEvent('load'),page.evaluate(()=>location.reload())]);
  const after=await page.evaluate(()=>[location.href,history.length]);
  if(before[0]!==after[0]||before[1]!==after[1])throw Error('Reload changed the URL or history depth');
}
