const { chromium } = require('playwright'); const fs = require('fs');
const tok = fs.readFileSync('tok', 'utf8').trim(); const qr = fs.readFileSync('qrtok', 'utf8').trim();
const routes = process.env.R ? process.env.R.split(',') : ['', 'communities', `connect?e=sun-2026-12-13-2nd&t=${encodeURIComponent(qr)}`, 'app', 'privacy', 'join', 'desk', 'rotation', 'lounge', 'people', 'groups', 'group?id=kidstone', 'events', 'scan', 'demo', 'leaders', 'broadcasts', 'records', 'retention', 'crm', 'audit', 'team'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [vn, vp] of [['desk', { width: 1440, height: 900 }], ['mob', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, reducedMotion: 'reduce' });
    await ctx.addInitScript(t => { sessionStorage.setItem('connection.adminToken','demo-desk'); sessionStorage.setItem('connection.staff',t); sessionStorage.setItem('connection.volunteer','bisi'); for (const k of ['desk','app','member','lounge','rotation','crm','leaders','home','person','connect','communities','groups','team','broadcasts','events']) localStorage.setItem('connection.tour.'+k,'1'); }, tok);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(p.url().split('#')[1] + ': ' + e.message));
    for (const r of routes) {
      await p.goto('http://localhost:4174/#/' + r); await p.waitForTimeout(2200);
      const found = await p.evaluate(() => {
        const sel = 'h1,h2,h3,h4,p,label,button,a,.chip,.pill,.btn,input,select,textarea,.metric,.tile,.panel,.card,.feature,.ticket,.city-label,li,th,td,img,svg,figcaption,.preview';
        const els = [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0' && !e.closest('[aria-hidden=true]') && !e.closest('.site-nav') && !e.closest('.preview') && !e.closest('svg ~ *, svg *') && cs.position !== 'fixed' && cs.position !== 'sticky' && !e.closest('.skip-link'); }).filter(e => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n); if (c.opacity === '0' || c.visibility === 'hidden' || c.display === 'none') return false; } if (e.closest('details:not([open]) > :not(summary)')) return false; const r = e.getBoundingClientRect(); for (let n = e.parentElement; n; n = n.parentElement) { const c = getComputedStyle(n); if (/(auto|scroll|hidden|clip)/.test(c.overflowY + c.overflowX)) { const q = n.getBoundingClientRect(); if (r.bottom <= q.top + 2 || r.top >= q.bottom - 2 || r.right <= q.left + 2 || r.left >= q.right - 2) return false; } } return true; });
        const out = [];
        for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
          const a = els[i], c = els[j]; if (a.contains(c) || c.contains(a)) continue;
          const A = a.getBoundingClientRect(), B = c.getBoundingClientRect();
          const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
          if (w > 3 && h > 3) {
            // ignore rotated decoration (tickets), and labels on top of their own control
            if (a.closest('label') && a.closest('label') === c.closest('label')) continue;
            const d = e => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}"${(e.textContent||'').trim().slice(0,30)}"`;
            out.push(`${d(a)} x ${d(c)} (${Math.round(w)}x${Math.round(h)})`);
          }
        }
        // horizontal overflow
        const ov = document.documentElement.scrollWidth > innerWidth + 1 ? [`page overflows horizontally: ${document.documentElement.scrollWidth}`] : [];
        return ov.concat(out.slice(0, 12));
      });
      if (found.length) console.log(`\n[${vn}] #/${r.split('?')[0]}\n  ` + found.join('\n  '));
    }
    console.log(vn, 'page errors', errs.slice(0, 3));
    await ctx.close();
  }
  await b.close();
})();
