const { chromium } = require('playwright'); const fs=require('fs'); const tok=fs.readFileSync('tok','utf8').trim();
(async()=>{const b=await chromium.launch();const [route,w,h,out,clip]=process.argv.slice(2);
const ctx=await b.newContext({viewport:{width:+w,height:+h},reducedMotion:'reduce'});
await ctx.addInitScript(t=>{sessionStorage.setItem('connection.adminToken','demo-desk');sessionStorage.setItem('connection.staff',t);sessionStorage.setItem('connection.volunteer','bisi');for(const k of ['desk','app','member','lounge','rotation','crm','leaders','home','person','connect','communities','groups','team','broadcasts','events'])localStorage.setItem('connection.tour.'+k,'1');},tok);
const p=await ctx.newPage();await p.goto('http://localhost:4174/#/'+route);await p.waitForTimeout(2500);
if(process.env.EVAL) console.log(await p.evaluate(process.env.EVAL));
await p.screenshot({path:out,fullPage:!!process.env.FULL});await b.close();})();
