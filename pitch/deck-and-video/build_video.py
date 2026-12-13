import subprocess, pathlib
H = pathlib.Path(__file__).parent; V = H / 'vid'; C = H.parent / 'recording' / 'clips'; S = H / 'seg'; S.mkdir(exist_ok=True)
ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30']
segs = []
import json
DUR = json.load(open(H.parent / 'voice' / 'durs.json'))
PAD = 1.2
def fit(name, d):
    return max(d, round(DUR.get(name, 0) + PAD, 2))
starts = {}
T = [0.0]
def track(name, out):
    d = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(out)],capture_output=True,text=True).stdout)
    starts.setdefault(name, T[0]); T[0] += d
def run(a): subprocess.run(['ffmpeg', '-v', 'error', '-y'] + a, check=True)
def still(name, d, fin=True, fout=True):
    out = S / f'{len(segs):02d}_{name}.mp4'
    f = ['scale=1080:1080:flags=lanczos', 'format=yuv420p']
    if fin: f.append('fade=in:st=0:d=0.35:color=0x1b1a3f')
    if fout: f.append(f'fade=out:st={d-0.35}:d=0.35:color=0x1b1a3f')
    run(['-loop', '1', '-i', str(V / f'{name}.png'), '-t', str(d), '-vf', ','.join(f)] + ENC + [str(out)]); segs.append(out); track(name, out)
def clip(name, frame, src_start, src_end, speed, wins, phone=False):
    out = S / f'{len(segs):02d}_{name}.mp4'
    d = (src_end - src_start) / speed
    inputs = ['-loop', '1', '-t', str(d), '-i', str(V / f'{frame}.png'), '-ss', str(src_start), '-t', str(src_end - src_start), '-i', str(C / f'{name}.webm')]
    for i in range(len(wins)): inputs += ['-loop', '1', '-t', str(d), '-i', str(V / f'cap_{name}{i}.png')]
    if phone: vs, pos = 'scale=380:760', '90:230'
    else: vs, pos = 'scale=1000:625', '40:250'
    fc = f'[0:v]scale=1080:1080,format=rgba[bg];[1:v]setpts=(PTS-STARTPTS)/{speed},fps=30,{vs}[cl];[bg][cl]overlay={pos}:eof_action=repeat[b0]'
    last = 'b0'
    for i, (a, b) in enumerate(wins):
        a2, b2 = a / speed, min(b, src_end - src_start) / speed
        fc += f';[{i+2}:v]scale=1080:1080[c{i}];[{last}][c{i}]overlay=0:0:enable=\'between(t,{a2:.2f},{b2:.2f})\'[b{i+1}]'; last = f'b{i+1}'
    fc += f';[{last}]format=yuv420p,fade=in:st=0:d=0.35:color=0x1b1a3f,fade=out:st={d-0.35:.2f}:d=0.35:color=0x1b1a3f[v]'
    run(inputs + ['-filter_complex', fc, '-map', '[v]', '-t', f'{d:.2f}'] + ENC + [str(out)]); segs.append(out); track(name, out)

def full(name, a, b, speed=1.0):
    out = S / f'{len(segs):02d}_{name}.mp4'; d = (b - a) / speed
    run(['-ss', str(a), '-t', str(b - a), '-i', str(C / f'{name}.webm'), '-vf', f'setpts=(PTS-STARTPTS)/{speed},fps=30,scale=1080:1080,format=yuv420p,fade=in:st=0:d=0.35:color=0x1b1a3f,fade=out:st={d-0.35:.2f}:d=0.35:color=0x1b1a3f', '-t', f'{d:.2f}', '-an'] + ENC + [str(out)]); segs.append(out); track(name, out)

still('open', 5); still('discovery', fit('discovery', 7))
for n in range(1, 6): still(f'journey{n}', 1.5, fin=(n == 1), fout=False)
still('journey6', max(4.5, round(DUR['journey1'] + PAD - 7.5, 2)), fin=False)
for nm in ['leaks', 'statsA', 'statsB']: still(nm, fit(nm, 9 if nm != 'leaks' else 8))
still('solution', fit('solution', 7)); full('circle', 0.4, 12.4); still('intro', fit('intro', 3))
clip('card', 'f_card', 0, 28, 1.6, [(0, 9), (9, 14), (14, 22), (22, 28)], phone=True)
clip('welcome', 'f_welcome', 0, 23.6, 1.45, [(0, 6.5), (6.5, 10), (10, 16), (16, 23.6)])
clip('rotation', 'f_rotation', 0.5, 28.5, 1.7, [(0, 6), (6, 10), (10, 20.5), (20.5, 28)])
clip('crm', 'f_crm', 0, 26, 1.65, [(0, 8), (8, 14), (14, 20), (20, 26)])
still('more', fit('more', 12))
still('fixes', fit('fixes', 9)); still('target', fit('target', 7)); still('roadmap', fit('roadmap', 7)); still('team', fit('team', 10)); still('end', fit('end', 8))
json.dump({'starts': starts, 'total': T[0]}, open(H / 'timeline.json', 'w'), indent=1)
lst = S / 'list.txt'; lst.write_text(''.join(f"file '{p}'\n" for p in segs))
out = H / 'out' / 'connection-demo-1080x1080.mp4'
VO = H.parent / 'voice'; keys = [k for k in DUR]
ins = []; fc = ''
for i, k in enumerate(keys):
    ins += ['-i', str(VO / f'v_{k}.wav')]; ms = int((starts[k] + 0.45) * 1000)
    fc += f'[{i}:a]aresample=48000,adelay={ms}|{ms},apad[a{i}];'
fc += ''.join(f'[a{i}]' for i in range(len(keys))) + f'amix=inputs={len(keys)}:normalize=0:duration=longest,atrim=0:{T[0]:.2f},pan=stereo|c0=c0|c1=c0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]'
voice = S / 'voice.m4a'
run(ins + ['-filter_complex', fc, '-map', '[a]', '-c:a', 'aac', '-b:a', '160k', str(voice)])
run(['-f', 'concat', '-safe', '0', '-i', str(lst), '-i', str(voice), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'copy', '-shortest', '-movflags', '+faststart', str(out)])
print(out, T[0])
