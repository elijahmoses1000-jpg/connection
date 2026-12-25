import json, sys, re
sys.path.insert(0, '../voice'); from lines import LINES
t = json.load(open('timeline.json')); st = t['starts']; total = t['total']
labels = {'open':'Connection: No one stays a stranger at TWB','discovery':'How it started','journey1':'How TWB welcomes first-timers today','leaks':'What we heard','statsA':'24% · 36 hours','statsB':'21× · 72%','solution':'Our answer','circle':'Everyone in the loop: one circle around every first-timer','intro':'The walkthrough','card':'Step 1, the card','welcome':'Step 2, the welcome','rotation':'Step 3, the rotation','crm':'Step 4, the command centre','more':'Also in the app: built to grow with the church','fixes':'Same TWB process. Fewer gaps.','target':'75–85%','roadmap':'The next five versions','team':'Team JETS','end':'Scan to try it · https://twbconnect.vercel.app · Sources'}
keys = [k for k, _ in LINES]
f = lambda x: f"{int(x)//60}:{int(round(x))%60:02d}" if True else ''
def mmss(x):
    x = int(round(x)); return f"{x//60}:{x%60:02d}"
rows = []
for i, (k, line) in enumerate(LINES):
    a = st[k]; b = st[keys[i+1]] if i + 1 < len(keys) else total
    spoken = line.replace('Ee-kay-jah', 'Ikeja').replace('Adah-ora', 'Adaora').replace('R and D', 'R&D').replace('twbconnect dot vercel dot app', 'twbconnect.vercel.app')
    rows.append(f'| {mmss(a)}–{mmss(b)} | {labels[k]} | "{spoken}" |')
src = open('out/narration-script.md').read()
head = f"# Connection demo video: narration script (Team JETS)\n\nThe video is 1080 × 1080 and {mmss(total)} long. It has a voice-over: these lines, read by an open-source text-to-speech voice (Kokoro, voice af_heart) generated on our machine, with no paid service. Every point is also on screen as text. To record your own voice instead, read the lines at the time codes below and replace the audio track.\n\n| Time | On screen | Voice-over |\n|---|---|---|\n"
srcs = src[src.index('## Sources'):]
open('out/narration-script.md', 'w').write(head + '\n'.join(rows) + '\n\n' + srcs)
