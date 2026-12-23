# Like cut.py, but every cut is given in seconds of the joined song. usage: python -I cut2.py <cap dir> <sounds dir> <plan.json> <music.wav> <work dir> <out.mp4>
# plan: shots [[take, in-point, start], ...], end, extra [[seconds, sound, speed, volume], ...], black: seconds, optional
import json, os, re, subprocess, sys
cap, snd, plan, music, work, out = sys.argv[1:7]; FPS = 60; P = json.load(open(plan, encoding='utf8')); J = json.load(open(music.replace('.wav', '.json'))); M = json.load(open(f'{cap}/meta/log.json', encoding='utf8'))
at = lambda t: t; END = min(J['seconds'], P.get('end', 1e9)); new = f'{cap}/meta/log_new.json'; M.update(json.load(open(new, encoding='utf8')) if os.path.exists(new) else {}); Z = P['shots']; SH = [(n, i, t, (Z[k + 1][2] if k + 1 < len(Z) else END) - t) for k, (n, i, t) in enumerate(Z)]
seq = f"{work}/seq_{P['name']}"; os.makedirs(seq, exist_ok=True); [os.unlink(f'{seq}/{f}') for f in os.listdir(seq)]; pos = 0.0; n = 0; S = []
def add(t, f, rate=1, vol=1, cut=None): S.append((max(0, t), f, rate, vol, cut))
for name, start, pos, bars in SH:
    a, b = round(at(pos) * FPS), round(at(pos + bars) * FPS); i0 = round(start * FPS); have = len(os.listdir(f'{cap}/{name}')); short = i0 + b - a - have; assert short <= 0, f'{name}: needs {i0 + b - a} frames, has {have}'
    for k in range(b - a): os.link(f'{cap}/{name}/{i0 + k:05d}.jpg', f'{seq}/{n:05d}.jpg'); n += 1
    t0 = at(pos); end = at(pos + bars); was = ''; rail = None; ev = []
    for l in M[name]['log']:
        m = re.match(r'([\d.]+) @([\d.]+|-) (.*)', l); t = None if m[2] == '-' else t0 + float(m[2]) - start; L = m[3]; on = t is not None and t0 - .02 <= t < end - .05; air, r, w = L.endswith('|air'), L.endswith('|rail'), L.endswith('|wall'); trick = L.split(' |')[0].split(' + ')[-1]; new = trick != was.split(' |')[0].split(' + ')[-1]
        if rail is not None and not r: add(rail, 'skid0', 1.7, .24, max(.08, min(end, t if t is not None else rail) - rail)); rail = None
        if on:
            if air and not was.endswith('|air'): add(t, 'chess_knock1', .72, 1.5); add(t, 'land0', 1.25, .5)
            if air and new and was.endswith('|air'): add(t, 'hero_whoosh1', 1.15, .4)
            if r: add(t, 'chess_knock2', 1.3, 1.2); add(t, 'land0', 1.5, .5)
            if w: add(t, 'land0', .9, .9)
            if not (air or r or w) and was.endswith('|air'): add(t, 'land0', .95, 1.3); add(t, 'chess_knock0', .6, 1.3); ev.append(f'lands {t :.2f}s')
            if r: ev.append(f'rail {t:.2f}s')
        if r: rail = max(t if t is not None else t0, t0)
        was = L
    if rail is not None: add(rail, 'skid0', 1.7, .24, end - rail)
    print(f'{name:8} {t0:6.2f}s-{end:6.2f}s  frames {i0}-{i0 + b - a} of {have}  {", ".join(ev)}')
for t, f, r, v in P.get('extra', []): add(at(t), f, r, v)
inp = ['-i', music]; files = sorted({s[1] for s in S}); fc = []; uses = {f: [s for s in S if s[1] == f] for f in files}; mix = []; V = P.get('fx', .55)
for i, f in enumerate(files, 1): inp += (['-stream_loop', '12'] if f == 'skid0' else []) + ['-i', f'{snd}/{f}.mp3']; k = len(uses[f]); fc.append(f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,asplit={k}' + ''.join(f'[{f}_{j}]' for j in range(k)))
for f in files:
    for j, (t, _, r, v, cut) in enumerate(uses[f]): lab = f'o{len(mix)}'; fc.append(f'[{f}_{j}]' + (f'atrim=0:{cut * r:.3f},' if cut else 'atrim=0:6,') + f'asetrate={48000 * r:.0f},aresample=48000,' + (f'afade=t=out:st={max(0, cut - .06):.3f}:d=0.06,' if cut else '') + f'volume={v * V:.3f},adelay={round(t * 1000)}:all=1[{lab}]'); mix.append(f'[{lab}]')
F = P.get('fade', 1.8); fc.append(f"[0:a]aresample=48000,volume={P.get('music', .62)}[music]"); fc.append('[music]' + ''.join(mix) + f'amix=inputs={len(mix) + 1}:normalize=0:duration=first,alimiter=limit=0.8:attack=3:release=60:level=disabled,afade=t=out:st={END - F:.3f}:d={F}:curve=qsin[aud]')
dark = f"fade=t=out:st={at(P['black']):.3f}:d=0.05" if 'black' in P else f'fade=t=out:st={END - 1.5:.3f}:d=1.4'
fc.append(f'[{len(files) + 1}:v]{dark},scale=in_range=full:out_range=tv,format=yuv420p[vid]')
cmd = ['ffmpeg', '-hide_banner', '-v', 'error', '-y', *inp, '-framerate', str(FPS), '-i', f'{seq}/%05d.jpg', '-filter_complex', ';'.join(fc), '-map', '[vid]', '-map', '[aud]', '-t', f'{END:.4f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-maxrate', '24M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '256k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-movflags', '+faststart', out]
print(f'{n} frames, {END:.2f} s, {len(S)} sounds', flush=True); r = subprocess.run(cmd, capture_output=True, text=True); print(r.stderr[:700] or 'encoded', os.path.getsize(out) // 1000 if os.path.exists(out) else 0, 'KB')
