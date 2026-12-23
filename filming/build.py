# Cuts the takes to the music. usage: python -I build.py <cap dir> <sounds dir> <work dir> <out.mp4>
import json, os, re, subprocess, sys
cap, snd, work, out = sys.argv[1:5]; FPS = 60; BEAT = 60 / 130; BAR = 4 * BEAT; M = json.load(open(f'{cap}/meta/log.json', encoding='utf8')); CUTS = json.load(open(f'{cap}/meta/cuts.json', encoding='utf8'))
seq = f'{work}/seq'; os.makedirs(seq, exist_ok=True); [os.unlink(f'{seq}/{f}') for f in os.listdir(seq)]; pos = 0.0; n = 0; S = []  # S: sounds as (time, file, speed, volume, longest)
def add(t, f, rate=1, vol=1, cut=None): S.append((max(0, t), f, rate, vol, cut))
for name, start, bars in CUTS:
    a, b = round(pos * BAR * FPS), round((pos + bars) * BAR * FPS); i0 = round(start * FPS); have = len(os.listdir(f'{cap}/{name}')); assert i0 + b - a <= have, f'{name}: needs {i0 + b - a} frames, has {have}'
    for k in range(b - a): os.link(f'{cap}/{name}/{i0 + k:05d}.jpg', f'{seq}/{n:05d}.jpg'); n += 1
    t0 = pos * BAR; end = t0 + bars * BAR; ev = []
    for l in M[name]['log']:
        m = re.match(r'([\d.]+) @([\d.]+|-) (.*)', l); ev.append((None if m[2] == '-' else t0 + float(m[2]) - start, m[3]))
    was = ''; rail = None
    for t, L in ev:
        on = t is not None and t0 - .02 <= t < end - .05; air, r, w = L.endswith('|air'), L.endswith('|rail'), L.endswith('|wall'); trick = L.split(' |')[0].split(' + ')[-1]; new = trick != was.split(' |')[0].split(' + ')[-1]
        if rail is not None and not r: add(rail, 'skid0', 1.7, .28, max(.08, min(end, t if t is not None else rail) - rail)); rail = None
        if on:
            if air and not was.endswith('|air'): add(t, 'chess_knock1', .72, 1.5); add(t, 'land0', 1.25, .5)
            if air and new and was.endswith('|air'): add(t, 'hero_whoosh1', 1.15, .5)
            if r: add(t, 'chess_knock2', 1.3, 1.2); add(t, 'land0', 1.5, .5)
            if w: add(t, 'land0', .9, .9)
            if not (air or r or w) and was.endswith('|air'): add(t, 'land0', .95, 1.3); add(t, 'chess_knock0', .6, 1.3)
        if r: rail = max(t if t is not None else t0, t0)
        was = L
    if rail is not None: add(rail, 'skid0', 1.7, .28, end - rail)
    print(f'{name:11} bars {pos:5.2f} to {pos + bars:5.2f}, {t0:6.2f} s, frames {i0}-{i0 + b - a} of {have}'); pos += bars
total = pos * BAR
for t, f, r, v in json.load(open(f'{cap}/meta/extra.json', encoding='utf8')): add(t * BAR, f, r, v)
inp = ['-stream_loop', '20', '-i', f'{snd}/beat_mog0.mp3']; files = sorted({s[1] for s in S}); fc = []; uses = {f: [s for s in S if s[1] == f] for f in files}
for i, f in enumerate(files, 1): inp += (['-stream_loop', '12'] if f == 'skid0' else []) + ['-i', f'{snd}/{f}.mp3']; k = len(uses[f]); fc.append(f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,asplit={k}' + ''.join(f'[{f}_{j}]' for j in range(k)))
mix = []
for f in files:
    for j, (t, _, r, v, cut) in enumerate(uses[f]): lab = f'o{len(mix)}'; fc.append(f'[{f}_{j}]' + (f'atrim=0:{cut * r:.3f},' if cut else 'atrim=0:6,') + f'asetrate={48000 * r:.0f},aresample=48000,' + (f'afade=t=out:st={max(0, cut - .06):.3f}:d=0.06,' if cut else '') + f'volume={v},adelay={round(t * 1000)}:all=1[{lab}]'); mix.append(f'[{lab}]')
fc.append(f'[0:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{total:.4f},asplit[ma][mb];[ma]lowpass=f=420,volume=1.5,atrim=0:{BAR:.4f}[m0];[mb]atrim={BAR:.4f}:{total:.4f},asetpts=PTS-STARTPTS[m1];[m0][m1]concat=n=2:v=0:a=1,volume=0.8[music]')
fc.append('[music]' + ''.join(mix) + f'amix=inputs={len(mix) + 1}:normalize=0:duration=first,afade=t=out:st={total - 1.6:.3f}:d=1.6,loudnorm=I=-14:TP=-1.5:LRA=9,aresample=48000[aud]')
fc.append(f'[{len(files) + 1}:v]fade=t=in:st=0:d=0.35,fade=t=out:st={total - 1.1:.3f}:d=1.1,scale=in_range=full:out_range=tv,format=yuv420p[vid]')
cmd = ['ffmpeg', '-hide_banner', '-v', 'error', '-y', *inp, '-framerate', str(FPS), '-i', f'{seq}/%05d.jpg', '-filter_complex', ';'.join(fc), '-map', '[vid]', '-map', '[aud]', '-t', f'{total:.4f}', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-movflags', '+faststart', out]
print(f'{n} frames, {total:.2f} s, {len(S)} sounds'); r = subprocess.run(cmd, capture_output=True, text=True); print(r.stderr[:700] or 'encoded', os.path.getsize(out) // 1000 if os.path.exists(out) else 0, 'KB')
