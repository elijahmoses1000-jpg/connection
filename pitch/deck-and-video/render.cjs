const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: Number(process.argv[2] || 1) });
  await p.goto('file://' + __dirname + '/deck.html'); await p.waitForTimeout(1200);
  const n = await p.locator('.slide').count();
  for (let i = 0; i < n; i++) await p.locator('.slide').nth(i).screenshot({ path: `${__dirname}/out/slide-${i + 1}.png` });
  if (process.argv[3] === 'pdf') await p.pdf({ path: __dirname + '/out/deck.pdf', width: '1920px', height: '1080px', printBackground: true });
  await b.close(); console.log('rendered', n);
})();
