import json, pathlib
# v2 deck: 5 slides, three colours (navy, warm white, one yellow), icons first, plain words.
HERE = pathlib.Path(__file__).parent
ICONS = json.loads((HERE / 'icons.json').read_text())

def I(name, size=64, color='currentColor'):
    svg = ICONS[name].replace('width="64"', f'width="{size}"').replace('height="64"', f'height="{size}"')
    return f'<span class="icon" style="width:{size}px;height:{size}px;color:{color}">{svg}</span>'

CSS = (HERE / 'theme.css').read_text().split(':root')[0] + r'''
:root { --navy: #1b1a3f; --navy2: #26255a; --white: #f2ebdd; --soft: rgba(242,235,221,.72); --yellow: #ffc914; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: var(--navy); }
body { font-family: 'Brico', sans-serif; color: var(--white); -webkit-font-smoothing: antialiased; }
@page { size: 1920px 1080px; margin: 0; }
.slide { width: 1920px; height: 1080px; position: relative; overflow: hidden; page-break-after: always; padding: 96px 120px 80px; display: flex; flex-direction: column; }
.slide:last-child { page-break-after: auto; }
.kick { font-size: 28px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: var(--yellow); }
h1 { font-size: 84px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.04; margin-top: 20px; }
.y { color: var(--yellow); }
.icon { display: inline-block; flex: none; } .icon svg { width: 100%; height: 100%; display: block; }
.ring { width: 150px; height: 150px; border-radius: 50%; border: 4px solid var(--yellow); display: grid; place-items: center; margin: 0 auto; }
.ring.fill { background: var(--yellow); }
.lbl { font-size: 38px; font-weight: 800; margin-top: 26px; text-align: center; }
.sub { font-size: 28px; color: var(--soft); margin-top: 8px; text-align: center; line-height: 1.25; }
.foot { position: absolute; left: 120px; right: 120px; bottom: 40px; display: flex; justify-content: space-between; font-size: 20px; color: rgba(242,235,221,.5); }
.brand { font-weight: 800; color: var(--white); }
.shot { border-radius: 28px; overflow: hidden; background: #0e0d26; }
.shot img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top; }
'''

def foot(note=''):
    return f'<div class="foot"><span>{note}</span><span class="brand">Connection · Team JETS</span></div>'

def arrow():
    return f'<div style="padding-top:55px;opacity:.5">{I("ArrowRight", 54, "var(--white)")}</div>'

def steps(items, fill_last=False):
    out = []
    for i, (ic, a, b) in enumerate(items):
        fill = fill_last and i == len(items) - 1
        out.append(f'''<div style="flex:1"><div class="ring{' fill' if fill else ''}">{I(ic, 76, 'var(--navy)' if fill else 'var(--yellow)')}</div>
          <div class="lbl">{a}</div><div class="sub">{b}</div></div>''')
        if i < len(items) - 1: out.append(arrow())
    return '<div style="display:flex;align-items:flex-start;gap:10px">' + ''.join(out) + '</div>'

slides = []

def card(inner, style=''):
    return f'<div style="background:var(--navy2);border-radius:28px;padding:30px 34px;{style}">{inner}</div>'

# 1. THE PROBLEM: one guest's story, then the numbers
story = [('IdentificationCard', 'First Sunday', 'New to Lagos, Chidi visits. He fills in a welcome card and goes home. Nobody calls.'),
         ('Armchair', 'Next visits', 'He comes twice more, sits in the same seat and leaves early.'),
         ('TrendDown', 'Six months on', 'He says he never really &ldquo;got in&rdquo;.')]
story_html = ''.join(f'''<div style="display:flex;gap:24px;align-items:flex-start">
  <div class="ring" style="width:72px;height:72px;margin:0;flex:none;border-width:3px">{I(ic, 36, 'var(--yellow)')}</div>
  <div><div style="font-size:22px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--yellow)">{t}</div>
  <div style="font-size:29px;line-height:1.3;margin-top:4px">{d}</div></div></div>''' for ic, t, d in story)
stats = [('85%', 'come back when visited within 36 hours. 60% within 72 hours, 15% after a week.', 'Herb Miller, via ChurchLeadership.com (practitioner estimate)'),
         ('24%', 'Only 119 of 504 guests who left their details heard anything within 30 days.', 'Faith Perceptions survey of 1,321 first-time guests, Outreach Magazine'),
         ('25%+', 'of visitors join churches that run a structured follow-up plan.', 'Church follow-up practitioners (REACHRIGHT); a benchmark, not a study'),
         ('r&nbsp;=&nbsp;0.70', 'Discipleship (Bible study, mentors, new-convert classes) best predicts who stays.', 'Uganda study of 234 church members, IJRISS 2025: model explains 65.9%')]
stats_html = ''.join('''<div style="display:flex;gap:26px;align-items:center">
  <div style="font-size:66px;font-weight:800;color:var(--yellow);line-height:1;width:230px;flex:none;letter-spacing:-.03em;white-space:nowrap">{0}</div>
  <div><div style="font-size:25px;line-height:1.25">{1}</div><div style="font-size:17px;color:var(--soft);margin-top:6px">{2}</div></div></div>'''.format(*x) for x in stats)
slides.append(f'''<section class="slide">
  <div class="kick">The problem · Challenge 02: Connection Matters</div>
  <h1 style="font-size:64px">TWB welcomes new people well.<br><span class="y">Keeping them requires MORE.</span></h1>
  <div style="display:flex;gap:56px;margin-top:44px;flex:1;min-height:0;margin-bottom:56px;align-items:center">
    {card(f'<div style="font-size:40px;font-weight:800;margin-bottom:30px">Meet Chidi</div><div style="display:flex;flex-direction:column;gap:30px">{story_html}</div>', 'flex:0.9;min-width:0')}
    <div style="flex:1.1;display:flex;flex-direction:column;justify-content:center;gap:30px;min-width:0">{stats_html}</div>
  </div>
  {foot('Chidi is the case in TWB&#39;s Challenge 02 brief. Sales research agrees: call within the hour (Oldroyd, MIT; HBR 2011).')}
</section>''')

# 2. THE SOLUTION: value proposition, the nine-step flow, what makes it different
phases = [('First timer', [('QrCode', 'Scan the QR'), ('IdentificationCard', 'One-minute card'), ('Microphone', 'Pastor&#39;s note')]),
          ('Follow-up', [('Users', 'Team sees them'), ('PhoneCall', 'Welcome and calls')]),
          ('Retention', [('CalendarCheck', 'One-tap return'), ('BellRinging', 'Gone-quiet alert')]),
          ('Growth', [('UsersThree', 'Joins a group'), ('ChartLineUp', 'Leaders see growth')])]
rows, n = [], 0
for name, items in phases:
    chips = []
    for ic, lab in items:
        n += 1
        chips.append(f'''<div style="display:flex;align-items:center;gap:12px;background:var(--navy2);border-radius:999px;padding:10px 22px 10px 10px">
          <span style="width:46px;height:46px;border-radius:50%;background:var(--yellow);color:var(--navy);display:grid;place-items:center;font-size:20px;font-weight:800;flex:none">{n}</span>
          {I(ic, 30, 'var(--yellow)')}<span style="font-size:25px;font-weight:700;white-space:nowrap">{lab}</span></div>''')
    rows.append(f'''<div style="display:flex;align-items:center;gap:16px">
      <div style="width:170px;flex:none;font-size:20px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--yellow)">{name}</div>{''.join(chips)}</div>''')
slides.append(f'''<section class="slide">
  <div class="kick">Our solution</div>
  <h1 style="font-size:54px;line-height:1.12;max-width:1420px">For TWB&#39;s Red Carpet team, <span class="y">Connection</span> keeps every first-timer on one shared record, from the welcome card to a group, so no one who walks in stays a stranger.</h1>
  <div style="position:absolute;right:120px;top:96px;display:flex;flex-direction:column;gap:12px">
    <div style="display:flex;align-items:center;gap:12px;border:3px solid var(--yellow);border-radius:999px;padding:8px 22px 8px 16px;font-size:24px;font-weight:800">{I('WifiHigh',32,'var(--yellow)')} Online</div>
    <div style="display:flex;align-items:center;gap:12px;background:var(--yellow);color:var(--navy);border-radius:999px;padding:8px 22px 8px 16px;font-size:24px;font-weight:800">{I('WifiSlash',32,'var(--navy)')} Offline</div>
  </div>
  <div style="display:flex;gap:56px;margin-top:40px;flex:1;min-height:0;margin-bottom:54px">
    <div style="width:250px;flex:none;align-self:center"><div class="shot" style="aspect-ratio:1170/2532;border-radius:32px;border:3px solid rgba(242,235,221,.18)"><img src="img/m-card.png" style="object-fit:contain"></div></div>
    <div style="flex:1;display:flex;flex-direction:column;gap:18px;min-width:0;justify-content:center">
      {''.join(rows)}
      <div style="display:flex;gap:22px;align-items:center;margin-top:18px;font-size:25px;line-height:1.3">
        {I('ArrowsSplit' if 'ArrowsSplit' in ICONS else 'Sparkle', 44, 'var(--yellow)')}
        <span><b>Why not a church database?</b> Tools like Planning Center or Breeze store records. Connection runs the week after Sunday: shared call notes, drafts a person approves, and a one-tap return.</span>
      </div>
      <div style="display:flex;gap:30px;align-items:center;flex-wrap:wrap;margin-top:4px"><div style="display:flex;align-items:center;gap:10px;font-size:22px;font-weight:700;white-space:nowrap">{I('FileArrowUp', 30, 'var(--yellow)')}Brings in your list: Excel, CSV, Word, PDF</div><div style="display:flex;align-items:center;gap:10px;font-size:22px;font-weight:700;white-space:nowrap">{I('UserPlus', 30, 'var(--yellow)')}Lead adds team members</div><div style="display:flex;align-items:center;gap:10px;font-size:22px;font-weight:700;white-space:nowrap">{I('GameController', 30, 'var(--yellow)')}Ten church games and a Hub Cup</div></div>
    </div>
  </div>
  {foot('Real screen from the app. Every step updates the same record, so the team, the member app and the leaders see the same thing.')}
</section>''')

# 3. HOW AI POWERS IT: in the flow, named tools, a person decides, guardrails
loop = [('Sparkle', 'AI suggests', 'a real TWB group, with reasons, and a warm welcome'),
        ('PencilSimple', 'A person checks', 'edits, approves or rejects'),
        ('WhatsappLogo', 'A person sends', 'from their own WhatsApp')]
loop_html = []
for i, (ic, a, b) in enumerate(loop):
    loop_html.append(f'''<div style="flex:1;min-width:0"><div class="ring{' fill' if i else ''}" style="width:96px;height:96px;margin:0">{I(ic, 48, 'var(--navy)' if i else 'var(--yellow)')}</div>
      <div style="font-size:30px;font-weight:800;margin-top:16px">{a}</div><div style="font-size:22px;color:var(--soft);line-height:1.25;margin-top:4px">{b}</div></div>''')
    if i < 2: loop_html.append(f'<div style="padding-top:30px;flex:none">{I("ArrowRight", 34, "var(--soft)")}</div>')
guards = [('LockSimple', 'Prayer and care notes never reach the AI, the CRM, logs or a push.'),
          ('Question', 'Unsure or cut off? It says so and falls back to a checked template. Groups that do not exist are removed.'),
          ('Microphone', 'Voice notes turn into text on the device. Nothing is sent to a speech server.')]
guard_html = ''.join(f'''<div style="display:flex;gap:20px;align-items:center">{I(ic, 40, 'var(--yellow)')}<span style="font-size:25px;line-height:1.3">{t}</span></div>''' for ic, t in guards)
slides.append(f'''<section class="slide">
  <div class="kick">How AI powers it</div>
  <h1 style="font-size:72px">AI drafts. <span class="y">A person decides.</span></h1>
  <div style="display:flex;gap:64px;margin-top:44px;flex:1;min-height:0;margin-bottom:54px">
    <div style="width:600px;flex:none;align-self:center"><div class="shot" style="aspect-ratio:1280/1321;border:3px solid rgba(242,235,221,.18)"><img src="img/suggest_crop.png" style="object-fit:contain"></div></div>
    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:34px;justify-content:center">
      <div style="font-size:27px;line-height:1.35">AI reads the guest&#39;s own words on the card, matches them to TWB&#39;s real groups, drafts the welcome and the &ldquo;we missed you&rdquo; check-ins, and writes the leaders&#39; report from counts. In the member app, CareX answers each person with their own hubs, interests and next events.</div>
      <div style="display:flex;gap:12px;align-items:flex-start">{''.join(loop_html)}</div>
      <div style="display:flex;flex-direction:column;gap:16px">{guard_html}</div>
    </div>
  </div>
  {foot('Built with OpenAI GPT models (backup: AppDeploy&#39;s model, then plain rules), and on-device speech with clean-up from the open-source Handy app.')}
</section>''')

# 4. IMPACT AND FEASIBILITY
who = [('UserCircle', 'First-timers', 'hear from a person within 36 hours'),
       ('Users', 'Red Carpet volunteers', 'no retyping; every caller sees the last note'),
       ('HandHeart', 'Pastors', 'care requests reach them privately'),
       ('ChartLineUp', 'Leaders', 'live counts, never names')]
who_html = ''.join(f'''<div style="display:flex;gap:22px;align-items:center">
  <div class="ring" style="width:76px;height:76px;margin:0;flex:none;border-width:3px">{I(ic, 38, 'var(--yellow)')}</div>
  <div><div style="font-size:30px;font-weight:800">{a}</div><div style="font-size:24px;color:var(--soft)">{b}</div></div></div>''' for ic, a, b in who)
path = [('Users', 'Pilot', 'Red Carpet team, 4 Sundays'), ('CalendarCheck', 'Every service', 'Sunday and midweek'), ('Buildings', 'More churches', 'same app, their own groups')]
path_html = []
for i, (ic, a, b) in enumerate(path):
    path_html.append(f'''<div style="display:flex;gap:18px;align-items:center;flex:1;min-width:0">{I(ic, 44, 'var(--yellow)')}<div><div style="font-size:28px;font-weight:800">{a}</div><div style="font-size:22px;color:var(--soft)">{b}</div></div></div>''')
    if i < 2: path_html.append(I('ArrowRight', 32, 'var(--soft)'))
slides.append(f'''<section class="slide">
  <div class="kick">Impact and feasibility</div>
  <div style="display:flex;gap:90px;flex:1;align-items:center">
    <div style="flex:none;width:720px">
      <div style="font-size:28px;color:var(--soft)">Our goal, once fully running</div>
      <div style="font-size:170px;font-weight:800;color:var(--yellow);line-height:.95;letter-spacing:-.04em;margin-top:8px;white-space:nowrap">75–85%</div>
      <div style="font-size:48px;font-weight:800;line-height:1.1;margin-top:14px">more first-timers who stay.</div>
      <div style="font-size:24px;color:var(--soft);margin-top:22px;line-height:1.35">Test case: a TWB member who knows the follow-up walked us through it (lounge, paper card, Google Sheet, callers ticking a box). We rebuilt each step around that, then ran 500 fictional members through 12 weeks.</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:30px;min-width:0">
      <div style="font-size:24px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--yellow)">Who benefits</div>
      {who_html}
    </div>
  </div>
  {card(f'<div style="display:flex;align-items:center;gap:26px"><div style="font-size:22px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--yellow);flex:none">How it scales</div>{"".join(path_html)}</div>', 'margin-bottom:60px;padding:26px 34px')}
  {foot('A goal, not a result yet. We will measure it against TWB&#39;s own records during the pilot.')}
</section>''')

# 5. TEAM AND LIVE DEMO
team = [('emmanuel', 'E', 'Emmanuel', 'User testing', 'Business professional'),
        ('joshua', 'J', 'Joshua', 'Product lead', 'Embedded and IoT engineer, 5+ years'),
        ('josephine', 'J', 'Dr. Josephine', 'Research and venture lead', 'Medical doctor; founder of an eye-care startup'),
        ('elijah', 'E', 'Elijah Moses', 'Builder: AI and full stack', 'Agentic engineer and business developer, 10 years'),
        (None, 'C', 'Chukwudi', 'Developer', 'Full-stack developer and IoT engineer')]
def face(img, ini):
    disc = 'position:absolute;left:0;right:0;bottom:0;height:250px;border-radius:50%;background:var(--yellow)'
    if img:
        return f'''<div style="position:relative;width:250px;height:296px;margin:0 auto"><div style="{disc}"></div>
          <div style="position:absolute;left:0;right:0;bottom:0;height:296px;border-radius:0 0 125px 125px;overflow:hidden"><img src="img/team/{img}.png" alt="" style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);height:296px;width:auto"></div></div>'''
    return f'<div style="position:relative;width:250px;height:296px;margin:0 auto"><div style="{disc};display:grid;place-items:center;font-size:84px;font-weight:800;color:var(--navy)">{ini}</div></div>'
team_html = ''.join(f'''<div style="flex:1;min-width:0;text-align:center">
  {face(img, ini)}
  <div style="font-size:32px;font-weight:800;margin-top:20px;white-space:nowrap">{n}</div>
  <div style="font-size:21px;font-weight:800;color:var(--yellow);margin-top:4px">{r}</div>
  <div style="font-size:20px;color:var(--soft);margin-top:6px;line-height:1.3">{bg}</div></div>''' for img, ini, n, r, bg in team)
asks = [('MagnifyingGlass', 'Feedback'), ('Plug', 'Tools'), ('ChalkboardTeacher', 'Mentors'), ('Handshake', 'Introductions'), ('Church', 'Church pilots')]
ask_html = ''.join(f'''<div style="display:flex;align-items:center;gap:12px;font-size:26px;font-weight:700;white-space:nowrap">{I(ic, 38, 'var(--yellow)')}{a}</div>''' for ic, a in asks)
slides.append(f'''<section class="slide">
  <div class="kick">Team JETS</div>
  <div style="display:flex;gap:24px;margin-top:34px">{team_html}</div>
  <div style="display:flex;gap:70px;margin-top:auto;margin-bottom:52px;align-items:center">
    <div style="flex:1">
      <div style="font-size:40px;font-weight:800">What we need</div>
      <div style="display:flex;gap:34px;margin-top:22px;flex-wrap:wrap">{ask_html}</div>
      <div style="font-size:24px;color:var(--soft);margin-top:22px">We are not raising money yet.</div>
    </div>
    <div style="display:flex;gap:30px;align-items:center;flex:none">
      <div style="background:#fff;border-radius:24px;padding:14px"><img src="img/qr.png" style="width:220px;height:220px;display:block;image-rendering:pixelated"></div>
      <div><div style="font-size:36px;font-weight:800">Scan for the<br>live demo</div>
      <div style="font-size:24px;color:var(--yellow);margin-top:8px;font-weight:700">twbconnect.vercel.app</div></div>
    </div>
  </div>
  {foot()}
</section>''')

html = f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(slides)}</body></html>'
(HERE / 'deck.html').write_text(html)
print('ok', len(slides))
