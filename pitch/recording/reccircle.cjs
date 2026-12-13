const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await b.newContext({viewport:{width:1080,height:1080},recordVideo:{dir:'clips/tmpc',size:{width:1080,height:1080}}});
await ctx.addInitScript(()=>{document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=`
body>*:not(#root){display:none!important} #circle{position:fixed!important;inset:0;z-index:9999;background:#1b1a3f;margin:0!important;padding:84px 76px 40px!important;overflow:hidden}
#circle .circle-section,#circle .section-head{display:flex!important;flex-direction:column;gap:6px;max-width:none!important;width:100%!important;margin:0!important;text-align:left}
#circle .section-head p{display:none} #circle .eyebrow{font-size:26px!important;letter-spacing:.14em} #circle h2{font-size:64px!important;line-height:1.05!important;margin-top:14px!important}
#circle .circle-people{width:100%;max-width:none!important;margin:0 auto} #circle .circle-people svg{width:640px!important;height:640px!important;max-width:none!important;display:block;margin:0 auto}
#circle figcaption{max-width:none!important;margin-top:4px!important} #circle figcaption span{font-size:32px!important;line-height:1.25} #circle figcaption b{font-size:28px!important}
.site-nav,header,.tour,.zap-cursor{display:none!important}`;document.head.appendChild(s);});});
const p=await ctx.newPage();const t0=Date.now();await p.goto('http://localhost:4174/#/');
await p.waitForTimeout(16000);
console.log('load', Date.now()-t0);
await p.screenshot({path:'circ-check.png'});await ctx.close();await b.close();})();
