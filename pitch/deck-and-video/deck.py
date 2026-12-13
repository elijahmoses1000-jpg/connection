import json, re, pathlib
HERE = pathlib.Path(__file__).parent
ICONS = json.loads((HERE / 'icons.json').read_text())

def I(name, size=64, color='currentColor', cls=''):
    svg = ICONS[name].replace('width="64"', f'width="{size}"').replace('height="64"', f'height="{size}"')
    return f'<span class="icon {cls}" style="display:inline-block;width:{size}px;height:{size}px;color:{color};flex:none">{svg}</span>'

CSS = (HERE / 'theme.css').read_text() + r'''
@page { size: 1920px 1080px; margin: 0; }
.slide { width: 1920px; height: 1080px; position: relative; overflow: hidden; page-break-after: always; padding: 70px 96px 60px; display: flex; flex-direction: column; }
.slide:last-child { page-break-after: auto; }
.kicker { font-family: 'Azeret', monospace; font-size: 26px; letter-spacing: .14em; color: var(--volt); text-transform: uppercase; display: flex; align-items: center; gap: 18px; }
.kicker .n { background: var(--volt); color: var(--indigo); padding: 6px 14px; border-radius: 10px; }
.title { font-size: 76px; margin-top: 22px; max-width: 1720px; }
.foot span:first-child { max-width: 1250px; } .foot { position: absolute; left: 96px; right: 96px; bottom: 30px; display: flex; justify-content: space-between; font-family: 'Azeret', monospace; font-size: 19px; color: rgba(242,235,221,.62); letter-spacing: .04em; }
.brand { display: flex; align-items: center; gap: 12px; }
.brand b { font-family: 'Brico'; font-weight: 800; font-size: 22px; color: var(--bone); letter-spacing: 0; }
.logo { width: 34px; height: 34px; border-radius: 10px; background: var(--volt); display: grid; place-items: center; color: var(--indigo); font-weight: 800; font-size: 22px; transform: rotate(-6deg); }
'''

def foot(src):
    return f'<div class="foot"><span>{src}</span><span class="brand"><span class="logo">≈</span><b>Connection</b> · Team JETS</span></div>'

slides = []

# ---------- 1. PROBLEM ----------
steps = [
    ('UserFocus', 'Recognised', 'at the service'),
    ('Armchair', 'Lounge', 'first-timers’ lounge'),
    ('HandsPraying', 'Pastor', 'talks and prays'),
    ('Gift', 'Red Carpet', 'welcome pack + card'),
    ('Table', 'Google Sheet', 'card typed in'),
    ('PhoneCall', 'Calls', 'Mon–Tue, Sat–Sun'),
]
leaks = {3: 'Paper card,<br>typed again later', 4: 'A tick shows who called,<br>not what they said', 5: 'Each caller starts<br>from zero'}
step_html = ''
for i, (ic, a, b) in enumerate(steps):
    leak = leaks.get(i)
    colr = 'var(--verm)' if leak else 'var(--bio)'
    step_html += f'''<div style="flex:1;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative">
      <div style="width:128px;height:128px;border-radius:36px;background:{'#3a2030' if leak else '#26255a'};border:4px solid {colr};display:grid;place-items:center">{I(ic, 66, colr)}</div>
      <div style="font-size:36px;font-weight:800;margin-top:20px">{a}</div>
      <div style="font-size:27px;color:rgba(242,235,221,.8);margin-top:4px">{b}</div>
      {f'<div style="margin-top:14px;background:var(--verm);color:#fff;font-size:24px;font-weight:700;line-height:1.18;padding:10px 14px;border-radius:16px;width:300px">{leak}</div>' if leak else ''}
    </div>'''
    if i < len(steps) - 1:
        step_html += f'<div style="padding-top:44px;color:rgba(242,235,221,.45)">{I("ArrowRight", 40)}</div>'

stat = lambda big, colr, txt, src: f'''<div class="card lip" style="flex:1;padding:22px 28px;display:flex;flex-direction:column;gap:6px">
  <div class="big" style="font-size:64px;color:{colr}">{big}</div>
  <div style="font-size:29px;font-weight:600;line-height:1.2">{txt}</div>
  <div class="mono" style="font-size:17px;color:var(--muted);margin-top:auto;text-transform:none;letter-spacing:.02em">{src}</div></div>'''
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">01</span> The problem · from our user discovery at TWB</div>
  <h1 class="title">TWB already welcomes people well.<br><span class="volt">The week after Sunday</span> is where we lose them.</h1>
  <div style="display:flex;align-items:flex-start;margin-top:36px;gap:6px">{step_html}</div>
  <div style="display:flex;gap:30px;margin-top:auto;margin-bottom:50px">
    {stat('Ikeja', '#4b3bd6', 'Where most first-timers live, per our discovery talk', 'TWB member interview, Dec 2026')}
    {stat(I('TrendDown', 74, 'var(--verm)'), 'var(--verm)', 'First-timer retention is dropping', 'TWB member interview, Dec 2026')}
    {stat('24%', '#4b3bd6', 'of church guests who left details got any follow-up in 30 days', 'Faith Perceptions, 504 guests (Outreach Magazine)')}
    {stat('36 h', '#4b3bd6', 'the first-contact window church leaders aim for', 'H. Miller, B. Easum; practitioner rule, no primary study')}
  </div>
  {foot('Journey as described by a TWB member who knows the follow-up system')}
</section>''')

# ---------- 2. SOLUTION ----------
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">02</span> The solution</div>
  <h1 class="title" style="font-size:56px;line-height:1.12;max-width:1740px">For TWB’s Red Carpet team, <span class="volt">Connection</span> joins the welcome card, the Google Sheet and the call rotation in <span class="bio">one shared desk</span>, so every first-timer hears from a person within 36 hours and finds a group.</h1>
  <div style="display:flex;gap:44px;margin-top:44px;align-items:flex-start">
    <div style="width:300px;flex:none">
      <div class="shot" style="border-radius:34px;height:420px"><img src="img/m-card.png" style="height:100%;object-fit:cover;object-position:top"></div>
      <div style="font-size:30px;font-weight:800;margin-top:22px">1-minute card</div>
      <div style="font-size:26px;color:rgba(242,235,221,.8)">QR on their phone, or a specialist fills it in the lounge</div>
    </div>
    <div style="flex:1">
      <div class="shot"><img src="img/desk.png"></div>
      <div style="font-size:30px;font-weight:800;margin-top:22px">This week, for the whole team</div>
      <div style="font-size:26px;color:rgba(242,235,221,.8)">Who needs a welcome, who is due a call, who has gone quiet</div>
    </div>
    <div style="flex:1">
      <div class="shot"><img src="img/rotation.png"></div>
      <div style="font-size:30px;font-weight:800;margin-top:22px">The rotation TWB already runs</div>
      <div style="font-size:26px;color:rgba(242,235,221,.8)">Mon–Tue and Sat–Sun waves, 3 touchpoints, a handoff note each time</div>
    </div>
  </div>
  {foot('Screens from the working app, with fictional sample data')}
</section>''')

# ---------- 3. SPECIAL FEATURES: one journey ----------
flow = [
    ('QrCode', 'Card', 'No paper, no retyping', 'var(--volt)'),
    ('Sparkle', 'Welcome', 'Group + message, a person approves', 'var(--lilac)'),
    ('ArrowsClockwise', 'Rotation', '3 touches, notes travel along', 'var(--bio)'),
    ('CalendarCheck', 'Attendance', 'Midweek and Sunday check-ins', 'var(--volt)'),
    ('UsersThree', 'Ministries', 'Joined, integrated, serving', 'var(--lilac)'),
]
flow_html = ''
for i, (ic, a, b, c) in enumerate(flow):
    flow_html += f'''<div style="flex:1;display:flex;gap:18px;align-items:center">
      <div style="width:92px;height:92px;border-radius:26px;background:{c};display:grid;place-items:center;flex:none;transform:rotate({-3 if i%2 else 3}deg)">{I(ic, 50, 'var(--indigo)')}</div>
      <div><div style="font-size:34px;font-weight:800">{a}</div><div style="font-size:24px;color:rgba(242,235,221,.82);line-height:1.2">{b}</div></div></div>'''
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">03</span> Special features · one journey, card to community</div>
  <h1 class="title">Every touchpoint, <span class="bio">one place, one team.</span></h1>
  <div style="display:flex;gap:22px;margin-top:40px">{flow_html}</div>
  <div style="display:flex;gap:40px;margin-top:40px;flex:1;min-height:0">
    <div style="flex:1.05;display:flex;flex-direction:column;gap:14px">
      <div class="shot"><img src="img/crm_kpi.png"></div>
      <div style="font-size:28px;font-weight:800">Command centre: speed, reach, who came back</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:14px">
      <div class="shot"><img src="img/map.png"></div>
      <div style="font-size:28px;font-weight:800">Where first-timers live, and how many we reached</div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px">
        <span class="chip" style="background:var(--volt);color:var(--indigo);font-size:24px">{I('CalendarCheck',30)} Service attendance</span>
        <span class="chip" style="background:var(--bio);color:var(--indigo);font-size:24px">{I('Eye',30)} Members gone quiet</span>
        <span class="chip" style="background:var(--lilac);color:var(--indigo);font-size:24px">{I('Plant',30)} Plantable members (next)</span>
        <span class="chip" style="background:var(--bone);color:var(--indigo);font-size:24px">{I('Table',30)} Sheet kept as a mirror for leaders</span>
      </div>
    </div>
  </div>
  <div style="height:56px"></div>
  {foot('Counts only, never names or notes. Fictional sample data')}
</section>''')

# ---------- 4. HOW AI HELPS ----------
def col(colr, ic, head, items):
    lis = ''.join(f'<li style="margin-bottom:12px"><b>{a}</b> {b}</li>' for a, b in items)
    return f'''<div class="card lip" style="flex:1;padding:30px 32px">
      <div style="display:flex;align-items:center;gap:16px"><span style="width:62px;height:62px;border-radius:18px;background:{colr};display:grid;place-items:center">{I(ic, 38, 'var(--indigo)')}</span><span style="font-size:36px;font-weight:800">{head}</span></div>
      <ul style="list-style:none;margin-top:18px;font-size:27px;line-height:1.22">{lis}</ul></div>'''
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">04</span> How AI helps</div>
  <h1 class="title">AI reads and drafts. <span class="volt">People do the caring.</span></h1>
  <div style="display:flex;gap:30px;margin-top:40px">
    <div style="flex:2.15;display:flex;gap:26px">
      {col('var(--volt)', 'Sparkle', 'What the AI does', [('Reads', 'what each person hopes to find'), ('Suggests', 'a real TWB group, with reasons'), ('Drafts', 'welcome and check-in notes'), ('Writes', 'the leaders’ report')])}
      {col('var(--bio)', 'HandHeart', 'What people do', [('Approve', 'or edit every message'), ('Send', 'from their own WhatsApp'), ('Call, pray', 'and pass the note on'), ('Decide', 'who joins which group')])}
      {col('var(--lilac)', 'ShieldCheck', 'Guardrails', [('Never', 'sees prayer or pastor notes'), ('Removes', 'phone numbers first'), ('Drops', 'groups that do not exist'), ('Falls back', 'to rules, and says so')])}
    </div>
  </div>
  <div style="display:flex;gap:30px;margin-top:34px;align-items:center">
    <div class="shot" style="width:640px;flex:none;height:300px"><img src="img/approved.png" style="height:100%;object-fit:cover;object-position:top"></div>
    <div style="font-size:28px;line-height:1.3;color:rgba(242,235,221,.9)"><b class="volt">Nothing is sent by the app.</b> A named volunteer approves, then sends from their own phone.<br><br><span class="mono" style="font-size:20px;text-transform:none;letter-spacing:.02em;color:rgba(242,235,221,.65)">Tools: OpenAI when a key is set, AppDeploy’s built-in model otherwise, rules as the last fallback.</span></div>
  </div>
  {foot('Every AI output stays “proposed” until a person approves it')}
</section>''')

# ---------- 5. IMPACT + ROADMAP ----------
road = [
    ('v1.8', 'Pilot', 'Live desk with TWB Red Carpet, 4 Sundays; sheet bridge'),
    ('v1.9', 'Every service', 'QR check-in Sunday and midweek; volunteer reminders'),
    ('v2.0', 'Members', 'Gone-quiet alerts for current members; group leaders track attendance'),
    ('v2.1', 'Growth', 'Plantable-member signals; Ikeja-first neighbourhood circles; Yoruba, Igbo, Hausa, Pidgin'),
    ('v2.2', 'More churches', 'Onboard partner churches; shared case study and benchmarks'),
]
road_html = ''
colors = ['var(--volt)', 'var(--bio)', 'var(--lilac)', 'var(--volt)', 'var(--bio)']
for i, (v, a, b) in enumerate(road):
    road_html += f'''<div style="flex:1;position:relative;padding-top:34px">
      <div style="position:absolute;top:0;left:0;width:30px;height:30px;border-radius:50%;background:{colors[i]};border:5px solid var(--indigo);box-shadow:0 0 0 3px {colors[i]}"></div>
      <div class="mono" style="font-size:24px;color:{colors[i]};margin-top:12px">{v}</div>
      <div style="font-size:31px;font-weight:800;margin-top:4px">{a}</div>
      <div style="font-size:23px;line-height:1.22;color:rgba(242,235,221,.85);margin-top:6px;padding-right:18px">{b}</div></div>'''
benef = [('Armchair', 'First-timers', 'A real person within 36 hours'), ('PhoneCall', 'Red Carpet', 'No retyping, no double calls'), ('HandsPraying', 'Pastors', 'Care needs surface early'), ('ChartLineUp', 'Leaders', 'Weekly numbers they trust')]
ben_html = ''.join(f'''<div style="display:flex;gap:16px;align-items:center">{I(ic, 44, 'var(--bio)')}<div><div style="font-size:29px;font-weight:800">{a}</div><div style="font-size:23px;line-height:1.2;color:rgba(242,235,221,.85)">{b}</div></div></div>''' for ic, a, b in benef)
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">05</span> Impact · who benefits and what comes next</div>
  <div style="display:flex;gap:50px;margin-top:26px">
    <div class="card lip" style="width:760px;flex:none;padding:36px 40px;transform:rotate(-1.2deg)">
      <div class="mono" style="font-size:22px;color:var(--muted)">Our target, once fully deployed</div>
      <div class="big" style="font-size:150px;color:#4b3bd6;margin-top:6px">75–85%</div>
      <div style="font-size:36px;font-weight:800;line-height:1.15">more first-timers retained</div>
      <div style="font-size:24px;color:var(--muted);margin-top:12px;line-height:1.3">A goal, not a result. We measure it against TWB’s own Google Sheet baseline.</div>
      <div style="margin-top:22px;display:flex;gap:12px;flex-wrap:wrap"><span class="chip" style="background:#ece4f8;color:#4b3bd6;font-size:22px">Second Sunday</span><span class="chip" style="background:#d9f7f1;color:#0f6e60;font-size:22px">Joined a group</span><span class="chip" style="background:#fff2c2;color:#7a5a00;font-size:22px">Still here at 90 days</span></div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:22px;justify-content:center">
      <div style="display:flex;gap:26px;align-items:center">
        <div style="flex:none;text-align:center"><img src="img/circle.png" style="width:360px;height:auto;display:block" alt=""><div class="mono" style="font-size:20px;color:var(--bio);margin-top:6px">Everyone in the loop</div></div>
        <div style="display:flex;flex-direction:column;gap:20px">{ben_html}</div>
      </div>
      <div style="background:var(--volt);color:var(--indigo);border-radius:22px;padding:20px 26px;font-size:27px;font-weight:700;line-height:1.25">Next 30 days: run the live desk with the Red Carpet team for 4 Sundays, beside the sheet, and report weekly.</div>
    </div>
  </div>
  <div style="margin-top:auto;margin-bottom:56px">
    <div class="mono" style="font-size:22px;color:var(--volt);margin-bottom:14px">The next five versions</div>
    <div style="position:relative"><div style="position:absolute;top:14px;left:0;right:0;height:4px;background:rgba(242,235,221,.25)"></div><div style="display:flex">{road_html}</div></div>
  </div>
  {foot('Target to be checked in the pilot; no retention result is claimed yet')}
</section>''')

# ---------- 6. TEAM & ASK ----------
team = [
    ('E', 'Mr. Emmanuel', 'UX and product testing', 'var(--volt)'),
    ('J', 'Mr. Joshua', 'Product development, technical project management', 'var(--bio)'),
    ('J', 'Dr. Josephine', 'Product development, technical project management', 'var(--lilac)'),
    ('E', 'Elijah', 'Backend, AI and production deployment', 'var(--volt)'),
    ('C', 'Mr. Chukwudi', 'Frontend, AI and system design', 'var(--bio)'),
]
team_html = ''.join(f'''<div style="flex:1;text-align:center">
  <div style="width:150px;height:150px;margin:0 auto;border-radius:44px;background:{c};color:var(--indigo);display:grid;place-items:center;font-size:76px;font-weight:800;transform:rotate({(-4,3,-2,4,-3)[i]}deg)">{ini}</div>
  <div style="font-size:31px;font-weight:800;margin-top:18px">{n}</div>
  <div style="font-size:23px;line-height:1.2;color:rgba(242,235,221,.85);margin-top:6px;padding:0 6px">{r}</div></div>''' for i, (ini, n, r, c) in enumerate(team))
asks = [('MagnifyingGlass', 'Ongoing evaluation', 'of the TWB use case as a case study'), ('Plug', 'Production APIs', 'a few: WhatsApp Business, AI, SMS'), ('ChalkboardTeacher', 'Mentorship', 'product, church growth, go-to-market'), ('Storefront', 'Market access', 'introductions to church networks'), ('Buildings', 'Permission to expand', 'test with other churches, share results')]
ask_html = ''.join(f'''<div class="card" style="padding:18px 20px;border-radius:22px;display:flex;gap:16px;align-items:center">
  {I(ic, 44, '#4b3bd6')}<div><div style="font-size:27px;font-weight:800;line-height:1.1">{a}</div><div style="font-size:21px;color:var(--muted);margin-top:4px;line-height:1.2">{b}</div></div></div>''' for ic, a, b in asks)
slides.append(f'''<section class="slide">
  <div class="kicker"><span class="n">06</span> Team JETS · who built what, and what we need to take it further</div>
  <div style="display:flex;gap:10px;margin-top:40px">{team_html}</div>
  <div style="display:flex;gap:44px;margin-top:40px;align-items:stretch">
    <div style="flex:1;min-width:0">
      <div class="mono" style="font-size:22px;color:var(--volt);margin-bottom:14px">What we are asking for</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">{ask_html}</div>
      <div style="margin-top:26px;font-size:28px;line-height:1.3"><b class="volt">We are in R&amp;D, and not raising money yet.</b> Church growth is a long value chain. We need what money would buy: tools, mentors and access. With the right go-to-market, we expect to break even and stay liquid.</div>
    </div>
    <div class="card lip" style="width:390px;flex:none;align-self:center;padding:22px 22px 24px;text-align:center;transform:rotate(1.2deg);display:flex;flex-direction:column;align-items:center">
      <img src="img/qr.png" style="width:270px;height:270px;image-rendering:pixelated" alt="QR code for https://twbconnect.vercel.app">
      <div style="font-size:30px;font-weight:800;margin-top:8px;color:var(--indigo)">Scan to try it</div>
      <div style="font-size:24px;font-weight:700;color:#4b3bd6;margin-top:6px;letter-spacing:-.01em">https://twbconnect.vercel.app</div>
    </div>
  </div>
  {foot('Live: twbconnect.vercel.app · fictional sample data in the demo')}
</section>''')

html = f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(slides)}</body></html>'
(HERE / 'deck.html').write_text(html)
print('ok', len(slides))
