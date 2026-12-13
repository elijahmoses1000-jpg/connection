const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:3,reducedMotion:'reduce'});
const p=await ctx.newPage();await p.goto('http://localhost:4174/#/');await p.locator('#circle svg').scrollIntoViewIfNeeded();await p.waitForTimeout(1500);
await p.evaluate(()=>{document.querySelector('#circle svg').style.background='transparent';document.querySelectorAll('.cp-name').forEach(t=>t.style.display='none');});
const bg=await p.evaluate(()=>getComputedStyle(document.body).backgroundColor);console.log(bg);
await p.locator('#circle svg').screenshot({path:'../pitch/img/circle.png',omitBackground:true});await b.close();})();
