import json,subprocess,random,datetime as dt,uuid
random.seed(11)
raw=json.loads(subprocess.run(["curl","-s","localhost:4180/__raw"],capture_output=True,text=True).stdout)
vis=raw['visitors']
sundays=[dt.date(2026,12,20)-dt.timedelta(weeks=w) for w in range(1,11)]
def iso(d,h,m=0): return dt.datetime(d.year,d.month,d.day,h,m,tzinfo=dt.timezone.utc).isoformat().replace('+00:00','.000Z')
def wk(d): return (d-dt.timedelta(days=d.weekday())).isoformat()
vols=['bisi','kelechi','halima','tobi','ngozi']
summ={'connected_warm':'Spoke for a few minutes. Glad we called; asked about the midweek service.','connected_needs_prayer':'Spoke briefly. Asked us to pray for their new job. Passed to the pastoral team.','voicemail_no_answer':'No answer. Will try WhatsApp next.','whatsapp_sent':'Sent the welcome message on WhatsApp.','confirmed_attending':'Said they will come on Wednesday.','wrong_number':'Number did not connect.'}
tps=[];att=[]
hist=[v for v in vis if v[1]['source']!='sample'][:34]
for i,(key,v) in enumerate(hist):
  sun=sundays[i%10]
  v['createdAt']=v['lastSeenAt']=iso(sun,10,random.randint(5,55)); v['consents']['recordedAt']=v['createdAt']
  v['captureMode']='lounge_assisted' if random.random()<0.45 else 'self_qr'
  r=random.random()
  if r<0.12: v['stage']='welcomed'; continue   # never reached
  delay=random.choice([5,8,10,14,20,26,30,33]) if r<0.85 else random.choice([44,52,70])
  t0=dt.datetime(sun.year,sun.month,sun.day,10,30,tzinfo=dt.timezone.utc)+dt.timedelta(hours=delay)
  outs=[random.choice(['connected_warm','connected_warm','whatsapp_sent','voicemail_no_answer','connected_needs_prayer'])]
  outs+= [random.choice(['connected_warm','confirmed_attending','whatsapp_sent']), 'confirmed_attending' if random.random()<0.6 else 'voicemail_no_answer']
  came_mid = random.random()<0.55; came_sun = random.random()<0.62; integ = came_sun and random.random()<0.45
  for n,o in enumerate(outs):
    t=t0+dt.timedelta(hours=n*20)
    cw='mon_tue_pre_midweek'
    tps.append([f"tp{i}{n}",dict(id=f"tp{i}{n}",personId=v['id'],cycleWindow=cw,weekKey=wk(t.date()),touchpointNumber=n+1,channel=random.choice(['whatsapp','whatsapp','phone_call','sms']) if o!='whatsapp_sent' else 'whatsapp',outcome=o,volunteer=random.choice(vols),summary=summ[o],nextAngle=None,createdAt=t.isoformat().replace('+00:00','.000Z'))])
  if random.random()<0.6:
    t=t0+dt.timedelta(days=5)
    o=random.choice(['connected_warm','confirmed_attending'])
    tps.append([f"tq{i}",dict(id=f"tq{i}",personId=v['id'],cycleWindow='sat_sun_pre_sunday',weekKey=wk(t.date()),touchpointNumber=1,channel='whatsapp',outcome=o,volunteer=random.choice(vols),summary=summ[o],nextAngle=None,createdAt=t.isoformat().replace('+00:00','.000Z'))])
  stage='mon_tue_active'
  if came_mid:
    d=sun+dt.timedelta(days=3); att.append([f"a{i}m",dict(id=f"a{i}m",personId=v['id'],serviceDate=d.isoformat(),kind='midweek',method='desk_checkin',recordedBy='bisi',createdAt=iso(d,18))]); stage='midweek_attended'
  if came_sun and sun<dt.date(2026,12,20)-dt.timedelta(days=7):
    d=sun+dt.timedelta(days=7); att.append([f"a{i}s",dict(id=f"a{i}s",personId=v['id'],serviceDate=d.isoformat(),kind='sunday',method='desk_checkin',recordedBy='bisi',createdAt=iso(d,10))]); stage='second_visit_completed'
    if integ: stage='integrated'; v['groupId']=random.choice(['kidstone','brook-ladies','brook-brothers','prayer-community'])
  v['stage']=stage
raw['touchpoints']=tps; raw['attendance']=att
open('raw.json','w').write(json.dumps({k:raw[k] for k in ['visitors','touchpoints','attendance']}))
subprocess.run(["curl","-s","-XPOST","localhost:4180/__raw","-o","/dev/null","--data-binary","@raw.json"])
print(len(tps),len(att))
