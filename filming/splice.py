# Joins stretches of a song given in seconds. usage: splice.py setupdir plan.json out.wav     plan: song, cuts [[from, to], ...], gain
import json, sys, wave, numpy as np
sys.path.insert(0, sys.argv[1]); from song import read
P = json.load(open(sys.argv[2], encoding='utf8')); x, sr = read(P['song']); PRE, X = int(.006 * sr), int(.012 * sr); out = None; at = []
for a, z in P['cuts']:
    a, z = int(round(a * sr)), int(round(z * sr))
    if out is None:
        s = max(0, a - PRE); out = x[s:z].copy(); f = np.linspace(0, 1, PRE)[:, None]; out[:PRE] *= f; out = out[a - s:]
    else: lead = PRE + X; seg = x[a - lead:z].copy(); f = np.linspace(0, 1, X)[:, None]; j = len(out) - lead; out = np.concatenate([out[:j], out[j:j + X] * np.cos(f * np.pi / 2) + seg[:X] * np.sin(f * np.pi / 2), seg[X:]])
    at.append(round(len(out) / sr, 3))
w = wave.open(sys.argv[3], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(out * P.get('gain', 1), -1, 1) * 32767).astype('<i2').tobytes()); w.close(); json.dump(dict(seconds=len(out) / sr), open(sys.argv[3].replace('.wav', '.json'), 'w')); rep = []
for t in at[:-1]: i = int(t * sr); d = np.abs(np.diff(out.mean(1)[i - 2400:i + 2400])); rep.append(round(float(d[2400 - PRE - X - 5:2405].max() / (d.max() + 1e-9)), 2))
print(sys.argv[3].split('/')[-1], f'{len(out) / sr:.2f} s, parts end at {at}, clicks (below 1 is fine): {rep}')
