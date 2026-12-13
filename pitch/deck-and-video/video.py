import json, pathlib
HERE = pathlib.Path(__file__).parent
ICONS = json.loads((HERE / 'icons.json').read_text())

def I(name, size=64, color='currentColor'):
    svg = ICONS[name].replace('width="64"', f'width="{size}"').replace('height="64"', f'height="{size}"')
    return f'<span class="icon" style="display:inline-block;width:{size}px;height:{size}px;color:{color};flex:none">{svg}</span>'

CSS = (HERE / 'theme.css').read_text() + r'''
.scene { width: 1080px; height: 1080px; position: relative; overflow: hidden; background: var(--indigo); padding: 80px 76px; display: flex; flex-direction: column; }
.kick { font-family: 'Azeret', monospace; font-size: 26px; letter-spacing: .14em; color: var(--volt); text-transform: uppercase; }
.h { font-size: 72px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.04; margin-top: 22px; }
.p { font-size: 40px; line-height: 1.28; margin-top: 26px; color: rgba(242,235,221,.92); }
.ref { font-family: 'Azeret', monospace; font-size: 22px; line-height: 1.35; color: rgba(242,235,221,.7); letter-spacing: .01em; }
.mark { position: absolute; right: 60px; bottom: 44px; display: flex; align-items: center; gap: 12px; font-weight: 800; font-size: 26px; }
.logo { width: 40px; height: 40px; border-radius: 12px; background: var(--volt); display: grid; place-items: center; color: var(--indigo); font-weight: 800; font-size: 26px; transform: rotate(-6deg); }
.ov { background: transparent !important; } html, body { background: transparent !important; }
'''
MARK = '<div class="mark"><span class="logo">≈</span>Connection</div>'
scenes = {}

scenes['open'] = f'''<div class="scene" style="justify-content:center">
  <div style="display:flex;align-items:center;gap:22px"><span class="logo" style="width:92px;height:92px;font-size:60px;border-radius:26px">≈</span><span style="font-size:84px;font-weight:800">Connection</span></div>
  <div class="h" style="font-size:96px;margin-top:60px">No one stays<br>a stranger<br><span class="volt">at TWB.</span></div>
  <div class="kick" style="margin-top:70px;color:var(--bio)">Team JETS · TWB AI Hackathon 2026</div></div>'''

scenes['discovery'] = f'''<div class="scene">
  <div class="kick">How it started</div>
  <div class="h">It started with a conversation.</div>
  <div style="display:flex;gap:28px;margin-top:60px;align-items:flex-start">
    <div style="width:130px;height:130px;border-radius:38px;background:var(--bio);display:grid;place-items:center;flex:none;transform:rotate(-4deg)">{I('ChatsCircle', 76, 'var(--indigo)')}</div>
    <div class="p" style="margin-top:0">A TWB church member who knows the first-timer follow-up system walked us through how it runs today.</div>
  </div>
  <div class="card lip" style="margin-top:auto;margin-bottom:70px;padding:26px 32px;font-size:34px;font-weight:600;line-height:1.3">They are a member who understands follow-up, <b>not the lead of the Red Carpet team.</b></div>
  {MARK}</div>'''

journey = [('UserFocus', 'Recognised', 'at the service'), ('Armchair', 'Lounge', 'the first-timers’ lounge'), ('HandsPraying', 'Pastor', 'talks and prays with them'),
           ('Gift', 'Red Carpet', 'welcome pack and first-timer card'), ('Table', 'Google Sheet', 'card details typed in'), ('PhoneCall', 'Follow-up calls', 'Mon–Tue, then Sat–Sun, tick a box')]
for n in range(1, 7):
    rows = ''
    for i, (ic, a, b) in enumerate(journey):
        vis = 1 if i < n else 0
        c = 'var(--verm)' if i >= 3 else 'var(--bio)'
        rows += f'''<div style="display:flex;align-items:center;gap:26px;opacity:{vis}">
          <div style="width:108px;height:108px;border-radius:30px;border:4px solid {c};background:#26255a;display:grid;place-items:center;flex:none">{I(ic, 58, c)}</div>
          <div><div style="font-size:48px;font-weight:800">{i+1}. {a}</div><div style="font-size:35px;color:rgba(242,235,221,.85)">{b}</div></div></div>'''
    scenes[f'journey{n}'] = f'''<div class="scene"><div class="kick">How TWB welcomes first-timers today</div>
      <div style="display:flex;flex-direction:column;gap:30px;margin-top:44px">{rows}</div>{MARK}</div>'''

scenes['leaks'] = f'''<div class="scene"><div class="kick">What we heard</div>
  <div class="h" style="font-size:64px">It works on Sunday.<br><span class="volt">The week after is where people slip away.</span></div>
  <div style="display:flex;flex-direction:column;gap:18px;margin-top:44px">
    {''.join(f'<div style="display:flex;gap:20px;align-items:center;background:var(--verm);color:#fff;border-radius:22px;padding:18px 24px;font-size:36px;font-weight:700">{I(ic,44,"#fff")}{t}</div>' for ic, t in [('IdentificationCard','The paper card is typed again later'),('CheckSquare','A tick shows who called, not what they said'),('ArrowsClockwise','Each caller starts from zero')])}
  </div>
  <div style="display:flex;gap:20px;margin-top:30px">
    <div class="card lip" style="flex:1;padding:22px 26px"><div style="font-size:52px;font-weight:800;color:#4b3bd6">Ikeja</div><div style="font-size:28px;font-weight:600">where most first-timers live</div></div>
    <div class="card lip" style="flex:1;padding:22px 26px"><div style="display:flex;gap:12px;align-items:center">{I('TrendDown',56,'var(--verm)')}<span style="font-size:44px;font-weight:800;color:var(--verm)">Dropping</span></div><div style="font-size:28px;font-weight:600">first-timer retention</div></div>
  </div>{MARK}</div>'''

bars = ''.join(f'''<div style="display:flex;align-items:center;gap:18px;margin-top:14px"><div style="width:150px;font-size:30px;font-weight:700">{a}</div>
  <div style="height:44px;width:{w*6.2}px;background:{c};border-radius:12px"></div><div style="font-size:34px;font-weight:800">~{w}%</div></div>''' for a, w, c in [('36 hours', 85, 'var(--bio)'), ('72 hours', 60, 'var(--volt)'), ('1 week', 15, 'var(--verm)')])
scenes['statsA'] = f'''<div class="scene" style="justify-content:center"><div class="kick">What research says</div>
  <div style="display:flex;gap:28px;align-items:flex-end;margin-top:30px"><div style="font-size:170px;font-weight:800;line-height:.9;color:var(--volt)">24%</div>
  <div style="font-size:36px;line-height:1.25;font-weight:600;padding-bottom:10px">of guests who left their details heard anything within 30 days: 119 of 504.</div></div>
  <div class="ref" style="margin-top:14px">Faith Perceptions survey of 1,321 first-time guests, reported by Outreach Magazine.</div>
  <div style="font-size:40px;font-weight:800;margin-top:56px">Guests who return, by time to first contact</div>{bars}
  <div class="ref" style="margin-top:20px">Herb Miller, via ChurchLeadership.com. A practitioner estimate, not a controlled study.</div>{MARK}</div>'''

scenes['statsB'] = f'''<div class="scene" style="justify-content:center"><div class="kick">What keeps people</div>
  <div style="display:flex;gap:28px;align-items:center;margin-top:34px"><div style="font-size:150px;font-weight:800;line-height:.9;color:var(--bio)">25%+</div>
  <div style="font-size:38px;line-height:1.25;font-weight:600">of visitors join churches that run a structured follow-up plan.</div></div>
  <div class="ref" style="margin-top:14px">Church follow-up practitioners (REACHRIGHT). A benchmark, not a study.</div>
  <div style="display:flex;gap:28px;align-items:center;margin-top:56px"><div style="font-size:120px;font-weight:800;line-height:.9;color:var(--lilac);white-space:nowrap">r = 0.70</div>
  <div style="font-size:36px;line-height:1.25;font-weight:600">Bible study and discipleship best predict who stays.</div></div>
  <div class="ref" style="margin-top:14px">Uganda study of 234 congregants and leaders (IJRISS, 2025). The model explains 65.9% of retention.</div>
  <div class="ref" style="margin-top:40px">Outside church: leads answered within an hour do far better than after a day (Oldroyd, MIT and InsideSales; HBR 2011).</div>{MARK}</div>'''

scenes['solution'] = f'''<div class="scene" style="justify-content:center"><div class="kick">Our answer</div>
  <div class="h" style="font-size:62px;line-height:1.12">For TWB’s Red Carpet team, <span class="volt">Connection</span> joins the card, the sheet and the call rotation in <span class="bio">one shared desk</span>.</div>
  <div class="p" style="font-size:42px">So every first-timer hears from a person within 36 hours, and finds a group.</div>{MARK}</div>'''

scenes['intro'] = f'''<div class="scene" style="justify-content:center"><div class="kick">The walkthrough</div>
  <div class="h" style="font-size:80px">Follow one first-timer, start to finish.</div>
  <div class="p">Chidi, new to Lagos: the case in TWB’s brief. <span style="color:rgba(242,235,221,.6)">(Sample data.)</span></div>{MARK}</div>'''

# clip frames: header + empty box. Desk: video at (40,250) 1000x625. Phone: video at (90,230) 380x760
def clip_frame(step, title, phone=False):
    if phone:
        box = '<div style="position:absolute;left:84px;top:224px;width:392px;height:772px;border-radius:40px;background:#0e0d26;box-shadow:0 18px 0 rgba(0,0,0,.35)"></div>'
    else:
        box = '<div style="position:absolute;left:34px;top:244px;width:1012px;height:637px;border-radius:24px;background:#0e0d26;box-shadow:0 16px 0 rgba(0,0,0,.35)"></div>'
    return f'''<div class="scene" style="padding:56px 60px"><div style="display:flex;align-items:center;gap:18px"><span class="mono" style="background:var(--volt);color:var(--indigo);padding:6px 14px;border-radius:10px;font-size:26px">{step}</span></div>
      <div style="font-size:58px;font-weight:800;margin-top:16px;letter-spacing:-.02em;line-height:1.05">{title}</div>{box}</div>'''
scenes['f_card'] = clip_frame('STEP 1 · THE CARD', 'Sunday: a one-minute card', True)
scenes['f_welcome'] = clip_frame('STEP 2 · THE WELCOME', 'Monday: group and message')
scenes['f_rotation'] = clip_frame('STEP 3 · THE ROTATION', 'Calls that hand over')
scenes['f_crm'] = clip_frame('STEP 4 · THE COMMAND CENTRE', 'Leaders see what works')

# v1.11: what the app gained after the walkthrough was recorded: team members, games, import and export, install.
more = [('more/tile-team.png', 'UserPlus', 'The lead adds team members'), ('more/tile-play.png', 'GameController', 'Ten church games and the Hub Cup'),
        ('more/tile-data.png', 'FileArrowUp', 'Bring in your list: Excel, CSV, Word, PDF'), ('more/tile-install.png', 'DownloadSimple', 'Install on any phone or computer')]
scenes['more'] = f'''<div class="scene" style="padding:64px 60px"><div class="kick">Also in the app</div>
  <div class="h" style="font-size:58px;margin-top:14px">Built to grow with the church.</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:26px 28px;margin-top:34px">
  {''.join(f'<div><div class="shot" style="border-radius:18px"><img src="img/{src}" style="height:270px;object-fit:cover;object-position:top"></div><div style="display:flex;align-items:center;gap:12px;margin-top:14px;font-size:27px;font-weight:700;line-height:1.15">{I(ic,34,"var(--volt)")}<span>{t}</span></div></div>' for src, ic, t in more)}
  </div>{MARK}</div>'''

fixes = [('IdentificationCard', 'Paper card', '1-minute card: QR or lounge'), ('Table', 'Typing into the sheet', 'Saved the moment it is sent'), ('CheckSquare', 'A tick box', 'A note for the next caller'),
         ('MagnifyingGlass', 'Guesswork', 'Counts in a command centre'), ('Users', 'First-timers only', 'Attendance, quiet members, groups')]
scenes['fixes'] = f'''<div class="scene"><div class="kick">Same TWB process. Fewer gaps.</div>
  <div style="display:flex;flex-direction:column;gap:30px;margin-top:50px">
  {''.join(f'<div style="display:flex;align-items:center;gap:20px">{I(ic,52,"var(--verm)")}<div style="width:300px;font-size:32px;font-weight:700;color:rgba(242,235,221,.75);text-decoration:line-through">{a}</div>{I("ArrowRight",40,"var(--volt)")}<div class="card" style="flex:1;padding:16px 22px;font-size:32px;font-weight:800;border-radius:18px">{b}</div></div>' for ic, a, b in fixes)}
  </div>
  <div style="margin-top:auto;margin-bottom:70px;display:flex;gap:16px;align-items:center;font-size:32px;font-weight:600">{I('ShieldCheck',52,'var(--bio)')}<span>Works offline. AI drafts, a person approves. Prayer notes never reach AI.</span></div>{MARK}</div>'''

scenes['target'] = f'''<div class="scene" style="justify-content:center"><div class="kick">Our target, once fully deployed</div>
  <div style="font-size:220px;font-weight:800;line-height:.95;color:var(--volt);margin-top:30px;letter-spacing:-.03em">75–85%</div>
  <div class="h" style="font-size:64px;margin-top:10px">more first-timers retained.</div>
  <div class="p" style="font-size:36px">A goal, not a result yet. We will measure it against TWB’s own sheet: second Sunday, joined a group, still here at 90 days.</div>{MARK}</div>'''

road = [('v1.8', 'Pilot with the Red Carpet team, 4 Sundays'), ('v1.9', 'Check-in at every service; volunteer reminders'), ('v2.0', 'Current members who go quiet'), ('v2.1', 'Plantable members; Ikeja-first circles; local languages'), ('v2.2', 'More churches; a shared case study')]
cols = ['var(--volt)', 'var(--bio)', 'var(--lilac)', 'var(--volt)', 'var(--bio)']
scenes['roadmap'] = f'''<div class="scene"><div class="kick">The next five versions</div>
  <div style="display:flex;flex-direction:column;gap:44px;margin-top:60px;position:relative">
  <div style="position:absolute;left:21px;top:20px;bottom:20px;width:4px;background:rgba(242,235,221,.25)"></div>
  {''.join(f'<div style="display:flex;gap:30px;align-items:center;position:relative"><div style="width:46px;height:46px;border-radius:50%;background:{cols[i]};border:7px solid var(--indigo);box-shadow:0 0 0 4px {cols[i]};flex:none"></div><div><div class="mono" style="font-size:28px;color:{cols[i]}">{v}</div><div style="font-size:42px;font-weight:700;line-height:1.2">{t}</div></div></div>' for i, (v, t) in enumerate(road))}
  </div>{MARK}</div>'''

team = [('E', 'Emmanuel', 'User testing; business professional', 'var(--volt)'), ('J', 'Joshua', 'Product lead; embedded and IoT, 5+ years', 'var(--bio)'), ('J', 'Dr. Josephine', 'Research and venture; eye-care founder', 'var(--lilac)'), ('E', 'Elijah Moses', 'AI and full stack, 10 years', 'var(--volt)'), ('C', 'Chukwudi', 'Full stack and IoT developer', 'var(--bio)')]
asks = ['Ongoing evaluation as a case study', 'A few production APIs', 'Mentorship', 'Market access', 'Permission to test with other churches']
scenes['team'] = f'''<div class="scene"><div class="kick">Team JETS · who built what</div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px 26px;margin-top:40px">
  {''.join(f'<div style="display:flex;gap:18px;align-items:center"><div style="width:76px;height:76px;border-radius:22px;background:{c};color:var(--indigo);display:grid;place-items:center;font-size:42px;font-weight:800;flex:none">{i}</div><div><div style="font-size:36px;font-weight:800">{n}</div><div style="font-size:27px;color:rgba(242,235,221,.85)">{r}</div></div></div>' for i, n, r, c in team)}
  </div>
  <div class="kick" style="margin-top:44px">What we need to take it further</div>
  <div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:18px">{''.join(f'<span class="chip" style="background:var(--paper);color:var(--indigo);font-size:28px">{a}</span>' for a in asks)}</div>
  <div style="font-size:30px;line-height:1.3;margin-top:30px;margin-bottom:60px"><b class="volt">In R&amp;D, not raising money yet.</b> We need the tools money buys. With the right go-to-market, we expect to break even.</div>{MARK}</div>'''

scenes['end'] = f'''<div class="scene"><div style="display:flex;align-items:center;gap:20px"><span class="logo" style="width:80px;height:80px;font-size:52px;border-radius:22px">≈</span><span style="font-size:70px;font-weight:800">Connection</span></div>
  <div style="display:flex;gap:36px;align-items:center;margin-top:34px">
    <div style="background:#fff;border-radius:24px;padding:12px;flex:none"><img src="img/qr.png" style="width:250px;height:250px;display:block;image-rendering:pixelated"></div>
    <div><div style="font-size:54px;font-weight:800;line-height:1.05">Scan to try it</div><div class="volt" style="font-size:34px;font-weight:700;margin-top:12px">https://twbconnect.vercel.app</div></div>
  </div>
  <div class="kick" style="margin-top:40px">Sources</div>
  <div class="ref" style="font-size:22px;margin-top:12px;line-height:1.5">
  Faith Perceptions survey of 1,321 first-time guests, via Outreach Magazine.<br>
  Herb Miller, 36-hour rule, via ChurchLeadership.com. A practitioner estimate.<br>
  REACHRIGHT, structured follow-up benchmark. Practitioner figure.<br>
  Kasibayo, Nuwatuhaire, Ainomugisha, IJRISS 9(14), 2025, West Ankole, Uganda.<br>
  J. Oldroyd, Lead Response Management Study, MIT and InsideSales.com, 2007; HBR, 2011.<br>
  TWB Challenge 02 brief (Chidi). TWB member interview, December 2026. App screens use fictional sample data.</div>
  <div class="kick" style="margin-top:auto;margin-bottom:0;color:var(--bio)">Team JETS · TWB AI Hackathon 2026</div></div>'''

# captions (transparent overlays)
def cap_desk(text):
    return f'<div class="scene ov" style="padding:0"><div style="position:absolute;left:34px;right:34px;top:904px;height:140px;display:flex;align-items:center;background:var(--bone);color:var(--indigo);border-radius:24px;padding:0 30px;font-size:38px;font-weight:700;line-height:1.18"><div>{text}</div></div></div>'
def cap_phone(text):
    return f'<div class="scene ov" style="padding:0"><div style="position:absolute;left:520px;right:44px;top:300px;bottom:84px;color:var(--bone);font-size:46px;font-weight:700;line-height:1.22"><div>{text}</div></div></div>'
caps = {
 'card': [cap_phone(t) for t in [
   'Chidi scans the QR at his seat. <span class="volt">No paper card.</span>',
   'Phone and area. <span class="volt">Ikeja</span>, like many first-timers.',
   'What he hopes to find. A volunteer reads this to suggest a group.',
   'He agrees to be kept and contacted. <span class="volt">Saved instantly</span>, no retyping.']],
 'welcome': [cap_desk(t) for t in [
   'Monday: the desk lists every first-timer who still needs a welcome.',
   'Suggest a group: a real TWB group, with the reasons.',
   'AI is off in this run, so rules suggested, <span style="color:#4b3bd6">and the screen says so</span>.',
   'A person approves, then sends from their own WhatsApp.']],
 'rotation': [cap_desk(t) for t in [
   'The Mon–Tue wave, with the last caller’s note on each person.',
   'Bisi claims a first-timer, so no one calls twice.',
   'She logs the call and leaves a note for the next volunteer.',
   'The note travels with the person. <span style="color:#4b3bd6">No more starting from zero.</span>']],
 'crm': [cap_desk(t) for t in [
   'Time to first contact, first touch within 36 hours, who is still waiting.',
   'From card to community: contacted, came back, joined a group.',
   'Calls, channels and the team’s load. Counts only, never names.',
   'Where first-timers live. <span style="color:#4b3bd6">Ikeja leads</span> (sample data).']],
}
for k, lst in caps.items():
    for i, h in enumerate(lst):
        scenes[f'cap_{k}{i}'] = h

html = '<!doctype html><html><head><meta charset="utf-8"><style>' + CSS + '</style></head><body style="background:transparent">' + ''.join(f'<div id="s-{k}" style="width:1080px;height:1080px">{v}</div>' for k, v in scenes.items()) + '</body></html>'
(HERE / 'video.html').write_text(html)
(HERE / 'scenes.json').write_text(json.dumps(list(scenes.keys())))
print(len(scenes))
