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

# 1. PROBLEM
slides.append(f'''<section class="slide">
  <div class="kick">The problem</div>
  <h1 style="font-size:68px">TWB welcomes new people well.<br><span class="y">Keeping them requires MORE</span>, and the MORE<br>is the secret to retention and church growth.</h1>
  <div style="margin-top:56px">{steps([
      ('Armchair', 'Welcome', 'in the lounge'),
      ('IdentificationCard', 'Paper card', 'typed in later'),
      ('PhoneCall', 'Phone calls', 'no shared notes'),
      ('TrendDown', 'People drift', 'fewer come back')], fill_last=True)}</div>
  <div style="margin-top:auto;margin-bottom:40px;display:flex;align-items:baseline;gap:30px">
    <div style="font-size:110px;font-weight:800;color:var(--yellow);line-height:1">1 in 4</div>
    <div style="font-size:38px;line-height:1.2">church guests hear back<br>within a month.</div>
  </div>
  {foot('Source: Faith Perceptions study of 504 church guests (Outreach Magazine)')}
</section>''')

# 2. SOLUTION
slides.append(f'''<section class="slide" style="position:relative">
  <div class="kick">Our solution</div>
  <h1><span class="y">Connection</span>: one place for the<br>whole welcome team.</h1>
  <div style="position:absolute;right:120px;top:120px;display:flex;flex-direction:column;gap:14px;align-items:flex-start">
    <div style="display:flex;align-items:center;gap:16px;border:3px solid var(--yellow);border-radius:999px;padding:12px 28px 12px 20px;font-size:30px;font-weight:800">{I('WifiHigh',40,'var(--yellow)')} Works online</div>
    <div style="display:flex;align-items:center;gap:16px;background:var(--yellow);color:var(--navy);border-radius:999px;padding:12px 28px 12px 20px;font-size:30px;font-weight:800">{I('WifiSlash',40,'var(--navy)')} and offline</div>
  </div>
  <div style="display:flex;gap:60px;margin-top:50px;flex:1;min-height:0;margin-bottom:36px">
    <div style="width:300px;flex:none;display:flex;flex-direction:column">
      <div class="shot" style="flex:1;border-radius:36px"><img src="img/m-card.png"></div>
      <div style="font-size:30px;font-weight:800;margin-top:20px;text-align:center">Guests fill a card<br>on their phone</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;min-width:0">
      <div class="shot" style="aspect-ratio:2560/950;border:3px solid rgba(242,235,221,.18)"><img src="img/desk-overview.png"></div>
      <div style="font-size:30px;font-weight:800;margin-top:20px;text-align:center">The team's overview: who needs a welcome, a call or a pastor</div>
    </div>
  </div>
  {foot('Real screens, sample names. No signal? The card waits on the phone and sends itself later.')}
</section>''')

# 3. HOW IT WORKS: nine steps, first visit to growth, all on one record
phases = [
  ('First timer', [
    ('QrCode', 'Show the QR', 'Red Carpet shows it; the guest scans'),
    ('IdentificationCard', 'Guest fills a card', 'or the team fills it, or scans their contact'),
    ('Microphone', 'Pastor&#39;s welcome', 'a private note, typed or spoken on the device')]),
  ('Follow-up and engagement', [
    ('Users', 'Team sees them', 'on This week, straight away'),
    ('PhoneCall', 'Welcome and calls', 'a person approves the message; three calls before midweek')]),
  ('Retention', [
    ('CalendarCheck', 'Comes back', 'scans again, one tap: the visit counts'),
    ('BellRinging', 'Gone quiet?', 'flagged from attendance, so someone checks in')]),
  ('Growth', [
    ('UsersThree', 'Joins a group', 'a suggested group or ministry, with reasons'),
    ('ChartLineUp', 'Leaders see growth', 'live counts and a report for TWB leaders')]),
]
cols, n = [], 0
for pi, (name, items) in enumerate(phases):
    rows = []
    for ic, a, b in items:
        n += 1
        fill = n == 9
        rows.append(f'''<div style="display:flex;gap:18px;align-items:flex-start">
        <div class="ring{' fill' if fill else ''}" style="width:78px;height:78px;margin:0;flex:none;position:relative">{I(ic, 40, 'var(--navy)' if fill else 'var(--yellow)')}
          <span style="position:absolute;top:-8px;left:-8px;width:32px;height:32px;border-radius:50%;background:var(--yellow);color:var(--navy);font-size:19px;font-weight:800;display:grid;place-items:center">{n}</span></div>
        <div style="min-width:0"><div style="font-size:27px;font-weight:800;line-height:1.15">{a}</div><div style="font-size:21px;color:var(--soft);line-height:1.25;margin-top:4px">{b}</div></div></div>''')
    cols.append(f'''<div style="flex:1;min-width:0;background:var(--navy2);border-radius:26px;padding:30px 22px;display:flex;flex-direction:column;gap:34px">
      <div style="font-size:19px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--yellow);white-space:nowrap">{name}</div>{''.join(rows)}</div>''')
    if pi < len(phases) - 1:
        cols.append(f'<div style="align-self:center;flex:none">{I("ArrowRight", 34, "var(--soft)")}</div>')
slides.append(f'''<section class="slide">
  <div class="kick">How it works</div>
  <h1 style="font-size:64px">From first visit to <span class="y">growth</span>, in nine steps.</h1>
  <div style="display:flex;gap:12px;align-items:stretch;margin-top:56px;min-height:500px">{''.join(cols)}</div>
  <div style="margin-top:auto;margin-bottom:30px;display:flex;gap:24px;align-items:center;font-size:27px;line-height:1.3">
    {I('CloudCheck', 52, 'var(--yellow)')}<span><b>Everything syncs to one record per person.</b> Same phone number, same person: no duplicates. The team, the member app and the leaders&#39; sheet all see the same thing.</span>
  </div>
  {foot('A person always decides. Prayer requests stay private. No signal? It saves on the phone and syncs later.')}
</section>''')

# 4. IMPACT
nexts = [('Users', 'Test with Red Carpet', '4 Sundays'), ('CalendarCheck', 'Every service', 'members too'), ('Buildings', 'More churches', 'share what we learn')]
next_html = ''.join(f'''<div style="display:flex;gap:28px;align-items:center">
  <div class="ring" style="width:110px;height:110px;margin:0">{I(ic, 56, 'var(--yellow)')}</div>
  <div><div style="font-size:38px;font-weight:800">{a}</div><div style="font-size:28px;color:var(--soft)">{b}</div></div></div>''' for ic, a, b in nexts)
slides.append(f'''<section class="slide">
  <div class="kick">The impact</div>
  <div style="display:flex;gap:90px;flex:1;align-items:center;margin-bottom:40px">
    <div style="flex:none">
      <div style="font-size:30px;color:var(--soft)">Our goal, once fully running</div>
      <div style="font-size:200px;font-weight:800;color:var(--yellow);line-height:.95;letter-spacing:-.04em;margin-top:10px;white-space:nowrap">75–85%</div>
      <div style="font-size:56px;font-weight:800;line-height:1.1;margin-top:18px">more first-timers<br>who stay.</div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:46px">
      <div style="font-size:30px;color:var(--soft)">What comes next</div>
      {next_html}
    </div>
  </div>
  {foot('A goal, not a result yet. We will measure it against TWB’s own records.')}
</section>''')

# 5. TEAM AND ASK
team = [('emmanuel', 'E', 'Emmanuel', 'User testing'), ('joshua', 'J', 'Joshua', 'Product and project lead'), ('josephine', 'J', 'Dr. Josephine', 'Product and project lead'), ('elijah', 'E', 'Elijah', 'Builds and launches'), (None, 'C', 'Chukwudi', 'Design and build')]
def face(img, ini):
    box = 'width:200px;height:200px;border-radius:50%;border:6px solid var(--yellow);margin:0 auto;overflow:hidden;box-sizing:border-box'
    if img:
        return f'<div style="{box}"><img src="img/team/{img}.jpg" alt="" style="width:100%;height:100%;object-fit:cover;display:block"></div>'
    return f'<div style="{box};display:flex;align-items:center;justify-content:center;font-size:84px;font-weight:800;color:var(--yellow)">{ini}</div>'
team_html = ''.join(f'''<div style="flex:1;min-width:0;text-align:center">
  {face(img, ini)}
  <div style="font-size:32px;font-weight:800;margin-top:16px;white-space:nowrap">{n}</div><div style="font-size:24px;color:var(--soft);margin-top:4px">{r}</div></div>''' for img, ini, n, r in team)
asks = [('MagnifyingGlass', 'Feedback'), ('Plug', 'Tools'), ('ChalkboardTeacher', 'Mentors'), ('Handshake', 'Introductions'), ('Church', 'Church pilots')]
ask_html = ''.join(f'''<div style="text-align:center;width:210px;white-space:nowrap"><div class="ring" style="width:110px;height:110px">{I(ic, 58, 'var(--yellow)')}</div><div style="font-size:30px;font-weight:700;margin-top:14px">{a}</div></div>''' for ic, a in asks)
slides.append(f'''<section class="slide">
  <div class="kick">Team JETS</div>
  <div style="display:flex;gap:20px;margin-top:36px">{team_html}</div>
  <div style="display:flex;gap:80px;margin-top:auto;margin-bottom:46px;align-items:center">
    <div style="flex:1">
      <div style="font-size:46px;font-weight:800">What we need</div>
      <div style="display:flex;gap:20px;margin-top:30px">{ask_html}</div>
      <div style="font-size:30px;color:var(--soft);margin-top:34px">We are not raising money yet.</div>
    </div>
    <div style="text-align:center;flex:none">
      <div style="background:#fff;border-radius:26px;padding:16px;display:inline-block"><img src="img/qr.png" style="width:250px;height:250px;display:block;image-rendering:pixelated"></div>
      <div style="font-size:34px;font-weight:800;margin-top:16px">Scan to try it</div>
      <div style="font-size:28px;color:var(--yellow);margin-top:4px;font-weight:700">https://twbconnect.vercel.app</div>
    </div>
  </div>
  {foot()}
</section>''')

html = f'<!doctype html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{"".join(slides)}</body></html>'
(HERE / 'deck.html').write_text(html)
print('ok', len(slides))
