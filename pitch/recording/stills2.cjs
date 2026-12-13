const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('tok', 'utf8').trim();
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(t => { sessionStorage.setItem('connection.adminToken','demo-desk'); sessionStorage.setItem('connection.staff',t); sessionStorage.setItem('connection.volunteer','bisi'); for (const k of ['desk','person','crm']) localStorage.setItem('connection.tour.'+k,'1'); }, tok);
  const p = await ctx.newPage();
  await p.goto('http://localhost:4174/#/desk'); await p.waitForSelector('#welcome li.item');  await p.waitForTimeout(1500);
  await p.locator('li.item', { hasText: 'Chidi' }).getByRole('link', { name: /Suggest a group|Review/ }).click(); await p.waitForTimeout(2000);
  const btn = p.getByRole('button', { name: 'Suggest a group' }); if (await btn.count()) { await btn.click(); await p.waitForTimeout(2500); }
  const card = p.locator('.panel, section').filter({ has: p.getByRole('heading', { name: 'Group and welcome message' }) }).last();
  await card.screenshot({ path: 'stills/suggest.png' });
  await p.getByRole('button', { name: /Approve message/ }).click(); await p.waitForTimeout(2000);
  await card.screenshot({ path: 'stills/approved.png' });
  const rot = p.locator('.panel, section').filter({ has: p.getByRole('heading', { name: 'Rotation follow-up' }) }).last();
  await rot.screenshot({ path: 'stills/touchpanel.png' });
  await p.goto('http://localhost:4174/#/crm'); await p.waitForTimeout(2500); await p.getByText('Last 90 days', { exact: true }).click(); await p.waitForTimeout(2000);
  const map = p.locator('.city-map').first(); await map.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500); await map.screenshot({ path: 'stills/map.png' });
  const funnel = p.locator('.panel, section').filter({ has: p.getByRole('heading', { name: 'From card to community' }) }).last(); await funnel.screenshot({ path: 'stills/funnel.png' });
  await b.close();
})();
