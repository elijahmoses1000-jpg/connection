const { chromium } = require('playwright');
const fs = require('fs');
const tok = fs.readFileSync('tok', 'utf8').trim();
const qr = fs.readFileSync('qrtok', 'utf8').trim();
const which = process.argv.slice(2);
const CURSOR = () => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;z-index:999999;left:0;top:0;width:26px;height:26px;border-radius:50%;background:rgba(255,201,20,.85);border:3px solid #1b1a3f;pointer-events:none;transform:translate(-50%,-50%);transition:transform .12s;box-shadow:0 0 0 6px rgba(255,201,20,.25)';
    document.body.appendChild(c);
    addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => (c.style.transform = 'translate(-50%,-50%) scale(.7)'), true);
    addEventListener('mouseup', () => (c.style.transform = 'translate(-50%,-50%)'), true);
  });
};
async function ctxFor(b, name, vp, dsf = 1, phone = false) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dsf, isMobile: phone, hasTouch: false,
    recordVideo: { dir: 'clips/tmp-' + name, size: { width: vp.width * dsf, height: vp.height * dsf } } });
  await ctx.addInitScript(t => { sessionStorage.setItem('connection.adminToken','demo-desk'); sessionStorage.setItem('connection.staff',t); sessionStorage.setItem('connection.volunteer','bisi'); for (const k of ['desk','app','member','lounge','rotation','crm','leaders','home','person','connect']) localStorage.setItem('connection.tour.'+k,'1'); }, tok);
  await ctx.addInitScript(CURSOR);
  return ctx;
}
const wait = (p, ms) => p.waitForTimeout(ms);
async function to(p, loc, click = true) {
  await loc.scrollIntoViewIfNeeded(); await wait(p, 250);
  const bx = await loc.boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2, { steps: 18 }); await wait(p, 250);
  if (click) { await p.mouse.down(); await wait(p, 90); await p.mouse.up(); }
}
async function scroll(p, px, steps = 30) { for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, px / steps); await wait(p, 35); } }
async function type(p, loc, text) { await to(p, loc); await loc.pressSequentially(text, { delay: 40 }); }
async function finish(ctx, p, name) {
  const v = p.video(); await ctx.close(); const path = await v.path();
  fs.renameSync(path, `clips/${name}.webm`); fs.rmSync(`clips/tmp-${name}`, { recursive: true, force: true }); console.log('saved', name);
}
const clips = {
  async card(b) {
    const ctx = await ctxFor(b, 'card', { width: 390, height: 780 }, 2);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(`http://localhost:4174/#/connect?e=sun-2026-12-13-2nd&t=${encodeURIComponent(qr)}`); await wait(p, 1800);
    await type(p, p.locator('#firstName'), 'Adaora'); await type(p, p.locator('#lastName'), 'Nwachukwu');
    await to(p, p.getByRole('radio', { name: 'Female' }).first()); await wait(p, 300);
    await to(p, p.getByRole('button', { name: 'Continue' })); await wait(p, 900);
    await type(p, p.locator('#phone'), '0803 555 0142');
    await to(p, p.locator('#area'), false); await p.locator('#area').selectOption({ label: 'Ikeja' }); await wait(p, 500);
    await to(p, p.getByRole('radio', { name: 'Staying close by' }).first()); await wait(p, 300);
    await to(p, p.getByRole('button', { name: 'Continue' })); await wait(p, 900);
    await to(p, p.getByRole('radio', { name: 'Single' }).first()); await to(p, p.getByRole('radio', { name: 'Professional' }).first());
    await scroll(p, 500); await wait(p, 300);
    await type(p, p.locator('#hoping'), 'Friends my age and a weekday group near Ikeja.');
    await to(p, p.getByRole('button', { name: 'Continue' })); await wait(p, 900);
    const boxes = p.locator('input[type=checkbox][name=consentStore], input[type=checkbox][name=consentContact]');
    for (let i = 0; i < await boxes.count(); i++) { const bx = boxes.nth(i); if (!(await bx.isChecked())) await to(p, bx); }
    await wait(p, 400);
    await to(p, p.getByRole('button', { name: 'Send my details' })); await wait(p, 3200);
    await finish(ctx, p, 'card');
  },
  async welcome(b) {
    const ctx = await ctxFor(b, 'welcome', { width: 1280, height: 800 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('http://localhost:4174/#/desk'); await p.waitForSelector('#welcome li.item', { timeout: 20000 }); await wait(p, 2000);
    console.log('n', await p.locator('li.item', { hasText: 'Adaora' }).count(), (await p.locator('#welcome').innerText()).length); await scroll(p, 420); await wait(p, 900);
    await to(p, p.locator('li.item', { hasText: 'Adaora' }).getByRole('link', { name: 'Suggest a group' })); await wait(p, 2200);
    await to(p, p.getByRole('button', { name: 'Suggest a group' })); await wait(p, 3500);
    await scroll(p, 250); await wait(p, 2500);
    const ap = p.getByRole('button', { name: /Approve message/ });
    if (await ap.count()) { await to(p, ap); await wait(p, 2500); }
    await scroll(p, 200); await wait(p, 2500);
    await finish(ctx, p, 'welcome');
  },
  async rotation(b) {
    const ctx = await ctxFor(b, 'rotation', { width: 1280, height: 800 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('http://localhost:4174/#/rotation'); await p.waitForSelector('text=Claim and follow up', { timeout: 20000 }); await wait(p, 1500);
    await to(p, p.getByRole('tab', { name: /Mon-Tue wave/ })); await wait(p, 1500);
    await to(p, p.getByRole('button', { name: /Claim and follow up/ }).first()); await wait(p, 2000);
    await to(p, p.getByRole('heading', { name: 'Rotation follow-up' }), false); await scroll(p, 260); await wait(p, 800);
    const panel = p.locator('section, div.panel, .card').filter({ has: p.getByRole('heading', { name: 'Rotation follow-up' }) }).last();
    await to(p, panel.getByRole('button', { name: 'Mon-Tue wave', exact: true }).first().or(panel.getByRole('radio', { name: 'Mon-Tue wave' }).first()).first()); await wait(p, 300);
    await to(p, panel.getByText('WhatsApp', { exact: true }).first()); await wait(p, 300);
    await to(p, panel.getByText('Warm chat', { exact: true }).first()); await wait(p, 600);
    const next = panel.getByPlaceholder('Invite to Wednesday midweek prayer');
    await next.fill(''); await type(p, next, 'Invite her to Kidstone with her children on Sunday');
    await wait(p, 500);
    await to(p, panel.getByRole('button', { name: 'Log touchpoint' })); await wait(p, 2500);
    await to(p, panel.getByText(/All \d+ touchpoints/)); await wait(p, 800); await scroll(p, 320); await wait(p, 2500);
    await p.screenshot({ path: 'rot-after-log.png' });
    await finish(ctx, p, 'rotation');
  },
  async crm(b) {
    const ctx = await ctxFor(b, 'crm', { width: 1280, height: 800 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('http://localhost:4174/#/crm'); await wait(p, 3000);
    await to(p, p.getByText('Last 90 days', { exact: true })); await wait(p, 2500);
    for (let i = 0; i < 6; i++) { await scroll(p, 420, 40); await wait(p, 1400); }
    await finish(ctx, p, 'crm');
  },
  async insights(b) {
    const ctx = await ctxFor(b, 'insights', { width: 1280, height: 800 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('http://localhost:4174/#/leaders'); await wait(p, 3000);
    for (let i = 0; i < 3; i++) { await scroll(p, 380, 40); await wait(p, 1500); }
    await finish(ctx, p, 'insights');
  },
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const w of which) await clips[w](b);
  await b.close();
})();
