const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const keys = JSON.parse(fs.readFileSync(__dirname + '/scenes.json'));
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 2 });
  await p.goto('file://' + __dirname + '/video.html'); await p.waitForTimeout(1200);
  fs.mkdirSync(__dirname + '/vid', { recursive: true });
  for (const k of keys) await p.locator('#s-' + k).screenshot({ path: `${__dirname}/vid/${k}.png`, omitBackground: true });
  await b.close(); console.log('ok', keys.length);
})();
