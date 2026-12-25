import json, soundfile as sf, numpy as np
from concurrent.futures import ThreadPoolExecutor
from kokoro_onnx import Kokoro
S=[('open',["Every Sunday, someone walks into church for the first time.","Connection makes sure no one stays a stranger."]),
('problem',["Sunday goes well. The week after is harder.","Paper cards are typed again, calls are missed, and people quietly slip away."]),
('card',["It starts with a QR code at the seat.","The guest fills in a one-minute card on their own phone, and agrees to be contacted.","Nobody has to type it in again."]),
('lounge',["In the lounge, a volunteer can add a guest in about thirty seconds."]),
('desk',["The card reaches the Red Carpet desk straight away.","The team can see who is new, and who still needs a call."]),
('welcome',["One tap suggests a ministry that fits, and drafts a warm welcome.","A person checks every word before it is sent."]),
('rotation',["Follow-up is shared.","A volunteer claims a guest, logs the call, and leaves a note,","so the next caller never starts from zero."]),
('group',["When someone joins a ministry, its leader sees them on the roster, and marks who came."]),
('member',["Guests get an app of their own:","a Daily Dose of encouragement, hubs for the things they love,","people from church who live nearby, and ten games to play together."]),
('carex',["Care X, the app's helper, answers questions,","and offers a real pastor when something is heavy."]),
('leaders',["Leaders see how quickly people are reached, who comes back, and who finds a group.","The weekly report is drafted for them, ready for PowerPoint, Word or PDF."]),
('privacy',["Trust is built in.","A plain privacy page says what is kept, and who sees it.","Prayer requests and pastoral notes are never shown to the AI."]),
('any',["The guest card, the member app and the team desk share the same records, so everything stays in step.","It installs on a phone or a computer, and keeps working when the signal drops."]),
('end',["Connection, for The WaterBrook Church.","Try it today, at T W B connect, dot vercel, dot app."])]
k=Kokoro('kokoro-v1.0.onnx','voices-v1.0.bin');out={}
for key,ls in S:
    out[key]=[]
    for i,t in enumerate(ls):
        s,sr=k.create(t,voice='af_heart',speed=0.97,lang='en-us');sf.write(f'{key}{i}.wav',s,sr);out[key].append([t,round(len(s)/sr,2)])
    print(key,sum(x[1] for x in out[key]).__round__(1))
json.dump(out,open('durs.json','w'),indent=1);print('total',sum(x[1] for v in out.values() for x in v))
