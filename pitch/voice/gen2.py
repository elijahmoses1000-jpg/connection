import json, soundfile as sf
from kokoro_onnx import Kokoro
from lines import LINES
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin'); out = {}
for key, t in LINES:
    s, sr = k.create(t, voice='af_heart', speed=1.08, lang='en-us')
    sf.write(f'v_{key}.wav', s, sr); out[key] = round(len(s)/sr, 2); print(key, out[key], flush=True)
json.dump(out, open('durs.json', 'w'))
