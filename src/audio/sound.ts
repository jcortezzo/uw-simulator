/** Every sound is a recording (sources in assets/credits.json). A sound without a recording stays silent; the one exception is the music made in code for the SAE DJ (edm.ts). */
import { G } from '../core/ctx';
import { EDM_GAIN, EDM_LEN, renderEdmLoop } from './edm';
type N = AudioNode; const BUS = ['music', 'sfx', 'amb', 'ui'] as const;
interface Track { n: string; a: string; f: string }
export const TRACKS: Track[] = [{ n: 'Frolic', a: 'Purrple Cat', f: 'music0.mp3' }, { n: 'Coffee Jelly', a: 'Purrple Cat', f: 'music2.mp3' }];
/** One bar of the mog battle music, in seconds. */
const BAR = 60 / 130 * 4;
interface Beat { s: AudioBufferSourceNode; g: GainNode }
export class Sound {
  ctx?: AudioContext; /** Other players' voices come in here. */ voiceOut?: GainNode; private bus: Record<string, GainNode> = {}; private bird = 4; playing = false; track = 0; private lastFoot = 0; private rollT = 0;
  /** Browsers only allow audio after a user gesture. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; } const c = this.ctx = new AudioContext(), comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; const mute = c.createGain(); mute.gain.value = new URLSearchParams(location.search).has('mute') ? 0 : 1; comp.connect(mute); mute.connect(c.destination); const m = this.bus.master = c.createGain(); m.connect(comp); for (const b of BUS) { const g = this.bus[b] = c.createGain(); g.connect(m); } this.voiceOut = c.createGain(); this.voiceOut.connect(m);
    this.volumes(); void this.samples();
  }
  private buf: Record<string, AudioBuffer[]> = {}; private gainOf: Record<string, number> = {}; private last: Record<string, number> = {}; private loops: Record<string, { s: AudioBufferSourceNode; g: GainNode }> = {};
  private async samples() {
    const c = this.ctx!; let m: Record<string, { f: string[]; v?: number; loop?: string; len?: number }>; try { m = (await (await fetch('assets/snd/sounds.json')).json()).s; } catch { return; }
    await Promise.all(Object.entries(m).map(async ([n, q]) => { const L = (await Promise.all(q.f.map(async f => { try { return await c.decodeAudioData(await (await fetch('assets/snd/' + f)).arrayBuffer()); } catch { return null; } }))).filter((b): b is AudioBuffer => !!b); if (!L.length) return; this.buf[n] = L; this.gainOf[n] = q.v ?? 1; if (q.loop) { const s = c.createBufferSource(), g = c.createGain(); const end = Math.min(q.len ?? L[0].duration, L[0].duration); s.buffer = L[0]; s.loop = true; s.loopEnd = end; g.gain.value = 0; s.connect(g); g.connect(this.bus[q.loop] ?? this.bus.amb); s.start(0, Math.random() * end * .95); this.loops[n] = { s, g }; } }));
  }
  /** Plays a recording with slight pitch change and no immediate repeats. False when there is none. */
  private smp(n: string, v = 1, out?: N, rate = 1, vary = .06, at = 0, dur = 0): boolean {
    const c = this.ctx, L = this.buf[n]; if (!c || !L) return false; let i = Math.floor(Math.random() * L.length); if (L.length > 1 && i === this.last[n]) i = (i + 1) % L.length; this.last[n] = i;
    const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + at; s.buffer = L[i]; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = v * this.gainOf[n]; s.connect(g); g.connect(out ?? this.bus.sfx); s.start(t); if (dur) { g.gain.setValueAtTime(v * this.gainOf[n], t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .25); s.stop(t + dur + .3); } return true;
  }
  private level(n: string, v: number, rate = 0, ease = .3) { const l = this.loops[n], t = this.ctx!.currentTime; if (!l) return; l.g.gain.setTargetAtTime(v * this.gainOf[n], t, ease); if (rate) l.s.playbackRate.setTargetAtTime(rate, t, .15); }
  volumes() { if (!this.ctx) return; const s = G.set, q = (x: number) => x <= 0 ? 0 : x * x; this.bus.master.gain.value = q(s.master); this.bus.music.gain.value = q(s.music) * .9; this.bus.sfx.gain.value = q(s.sfx); this.bus.amb.gain.value = q(s.amb); this.bus.ui.gain.value = q(s.sfx) * .8; }
  /** Barber tools. The clippers run in a loop: 0 is off, 1 is humming, more is biting into hair. */
  clippers(v: number) { if (this.ctx) this.level('clipper', Math.min(1, v * .7), v > 1 ? .88 : 1, .05); }
  barber(n: 'snip' | 'spray') { this.smp(n, 1, undefined, 1, .08); }
  /** Football. band is the drumline, and stadium (0 to 1) is how loud twenty thousand people are. */
  ball(n: 'whistle' | 'kick' | 'catch' | 'hit' | 'ooh' | 'cheer' | 'band' | 'stadium', v = 1) {
    if (!this.ctx) return; if (n === 'stadium') this.level('stadium', v, .94 + v * .08, .5); else if (n === 'hit') { this.smp('body_fall', v); this.smp('punch', v * .7); } else if (n === 'band') this.smp('drumline', v, undefined, 1, 0); else this.smp({ whistle: 'ref_whistle', kick: 'kick', catch: 'catch', ooh: 'crowd_ooh', cheer: 'crowd_cheer' }[n], v);
  }
  private siz?: GainNode;
  /** Kitchens: a knife on a board, something cold on a hot grill, and a steady sizzle (0 to 1) that is filtered noise with random pops. */
  kitchen(n: 'chop' | 'hiss' | 'sizzle', v = 1) {
    const c = this.ctx; if (!c) return; if (n === 'chop') { this.smp('chess_knock', .5, undefined, 1.5, .12); return; }
    if (!this.siz) { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let pop = 0; for (let i = 0; i < d.length; i++) { if (Math.random() < 9e-4) pop = .6 + Math.random() * .9; pop *= .985; d[i] = (Math.random() * 2 - 1) * (.16 + pop); } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.siz = c.createGain(); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 5200; f.Q.value = .6; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.bus.sfx); s.start(); }
    const g = this.siz.gain, t = c.currentTime; if (n === 'sizzle') g.setTargetAtTime(v * .16, t, .25); else { g.cancelScheduledValues(t); g.setTargetAtTime(.42, t, .02); g.setTargetAtTime(.1, t + .18, .25); }
  }
  /** The fall in Red Square. */
  slip(n: 'squeak' | 'up' | 'down' | 'boom' | 'thud' | 'boing' | 'violin') {
    if (n === 'squeak') this.smp('slip_squeak', .8, undefined, 1, .15); else if (n === 'up') this.smp('whistle_up', 1, undefined, 1, .02); else if (n === 'down') this.smp('whistle_down', 1, undefined, 1, .02); else if (n === 'boing') this.smp('boing');
    else if (n === 'thud') this.smp('body_fall'); else if (n === 'boom') { this.smp('rage_boom', .7, undefined, 1, .02); this.smp('crash', .8); this.smp('body_fall', 1.1); } else this.smp('sad_violin', 1, undefined, 1, 0, .3);
  }
  /** Someone is knocked off their feet. */
  fall(v = 1) { this.smp('body_fall', v); this.smp('land', v * .6); }
  foot(s: string, v: number) {
    if (!this.ctx || this.ctx.currentTime - this.lastFoot < .08) return; this.lastFoot = this.ctx.currentTime; const wet = G.world.sky.cur.wet > .4;
    if (s === 'land') this.smp('land', Math.min(1.2, v)); else if (s === 'jump') this.smp('cloth', .6 * v); else this.smp('step_' + (this.buf['step_' + s] ? s : 'concrete'), v * (.8 + Math.random() * .3)); if (wet) this.smp('step_wet', .6 * v);
  }
  ui(n: string) { this.smp('ui_' + n, 1, this.bus.ui, 1, .01); }
  crash(v: number) { this.smp('crash', v); }
  /** Siddarth: falling from the sky, landing, taking off, rushing past, eye beams, a car leaving the ground. */
  hero(n: 'fall' | 'boom' | 'launch' | 'whoosh' | 'laser' | 'creak') {
    if (n === 'boom') { this.smp('rage_boom', .75, undefined, 1.1); this.smp('impact_heavy', 1); this.smp('crash', .5, undefined, 1, .06, .15); } else if (n === 'fall') this.smp('hero_whoosh', 1.2, undefined, .6); else if (n === 'laser') this.smp('hero_laser', 1, undefined, 1, .02, 0, 2.1); else this.smp('hero_' + n);
  }
  /** Wind in the ears of someone who flies fast, 0 to about 1.3. */ rush = 0; private shotT = 0;
  /** The flying suit and the ships: a repulsor, a ship's gun (v: how near), a beam switching on, the suit powering up. */
  suit(n: 'shot' | 'foe' | 'beam' | 'charge', v = 1) {
    const c = this.ctx; if (!c) return; if (n === 'shot' || n === 'foe') { if (c.currentTime - this.shotT < .05) return; this.shotT = c.currentTime; }
    if (n === 'shot') { this.smp('hero_laser', .42, undefined, 2.3, .08, 0, .05); this.smp('punch', .3, undefined, 1.7, .1); } else if (n === 'foe') this.smp('hero_laser', .5 * v, undefined, .8, .1, 0, .12); else if (n === 'beam') { this.smp('drone', .9, undefined, 1.6, .02, 0, 2.6); this.smp('hero_laser', .3, undefined, .45, .02, 0, 1.8); } else { this.smp('hero_launch', .5, undefined, 1.7, .02); this.smp('roy_ping', .5, undefined, .7, 0, .5); }
  }
  private drum = 0; private step = 0;
  /** Battle drums under a mission, scheduled a little ahead of time so they never drift. k: 0 silent, 1 a slow pulse, 2 the whole line. */
  drums(k: number) {
    const c = this.ctx, m = this.bus.music, S = 60 / 138 / 2; if (!c || c.state !== 'running' || k <= 0) { this.step = 0; return; } if (this.drum < c.currentTime) { this.drum = c.currentTime + .05; }
    while (this.drum < c.currentTime + .25) { const i = this.step++ % 32, at = this.drum - c.currentTime, p = (n: string, v: number, r: number) => this.smp(n, v, m, r, .015, at); if (i === 0) { p('rage_boom', .8, .8); p('drone', .7, 1); } if (k >= 2) { if ([0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 26, 28, 30, 31].includes(i)) p('impact_heavy', i % 8 ? .28 : .6, i % 8 ? 1.5 : 1.05); if (i % 8 === 4) p('punch', .8, .7); if (i % 2) p('chess_knock', .3, .6); } else if (i % 8 === 0 || i % 8 === 3) p('heartbeat', i % 8 ? .5 : .9, .9); this.drum += S; }
  }
  /** Husk. Every sound he makes is a dog sound. */
  dog(n: 'bark' | 'howl' | 'whine' | 'pant' | 'sniff', v = 1) { this.smp('dog_' + n, v, undefined, 1, n === 'bark' ? .05 : .02); }
  /** UW Royale. The puzzle notes are one struck marimba bar, 284 Hz, played at the speed that gives the asked pitch. */
  roy(n: 'note' | 'honk' | 'firework' | 'fanfare' | 'chute' | 'wind' | 'buzz' | 'ping' | 'pop', f = 440) {
    const ui = n === 'note' || n === 'fanfare' || n === 'buzz' || n === 'ping' || n === 'pop'; this.smp('roy_' + n, 1, ui ? this.bus.ui : undefined, n === 'note' ? f / 284 : 1, n === 'note' ? 0 : .03);
  }
  /** Gubby: water into a cup, a swallow, a spill, the jet he flies on, his landing in the fountain, his stomach. */
  water(n: 'pour' | 'gulp' | 'spill' | 'geyser' | 'plunge' | 'rumble') { if (n === 'rumble') this.smp('drone', 1.1, undefined, 1.3, .02, 0, 1.4); else { this.smp(n, 1); if (n === 'geyser') this.smp('hero_launch', .7); } }
  /** The eruption, a rock going past, and a rock breaking. v: how loud. */
  rock(n: 'erupt' | 'break' | 'meteor', v = 1) { if (n === 'break') { this.smp('rock_break', v); this.smp('rage_boom', v * .6, undefined, 1.1); } else { this.smp(n, v); if (n === 'erupt') this.smp('rage_boom', v * .8, undefined, .7, .02); } }
  /** The Costco Club warehouse: its twelve jets (0 to 1, a loop) and what happens around it. */
  jets(v: number) { if (this.ctx) this.level('jet_roar', Math.min(1.2, v), .9 + Math.min(.3, v * .15), .4); }
  costco(n: 'start' | 'horn' | 'beep' | 'splat' | 'stomp', v = 1) { if (n === 'start') { this.smp('jet_start', v); this.smp('rage_boom', v * .6, undefined, .6, .02); } else if (n === 'horn') this.smp('air_horn', v, undefined, 1, .03); else if (n === 'beep') this.smp('scan_beep', v, this.bus.ui, 1, .02); else if (n === 'splat') this.smp('splat', v, undefined, 1, .15); else { this.smp('impact_heavy', v, undefined, .7, .05); this.smp('rage_boom', v * .35, undefined, .8, .05); } }
  /** The ground shaking, 0 to 1. */
  quake(v: number) { if (this.ctx) this.level('quake', v); }
  horn() { this.smp('horn', .8, undefined, 1, .02); }
  hornAt(x: number, _y: number, z: number) { const d = Math.hypot(x - G.player.p.x, z - G.player.p.z); this.smp('horn', .98 / (1 + d * .12), undefined, 1, .12); }
  /** A goose somewhere near. v: how loud, 0 to 1. */
  honkAt(v: number) { this.smp('roy_honk', v, undefined, 1, .1); }
  /** The rubber duck: two squeezed squeaks. */
  /** One plucked guitar string, quieter further off. */
  pluck(f: number, d = 0) { this.smp('roy_note', .34 / (1 + d * .12), undefined, f / 284, 0, 0, .5); }
  duck() { for (const [t, f] of [[0, 2.1], [130, 2.5]]) setTimeout(() => this.smp('roy_honk', .8, undefined, f, .03), t); }
  /** The fanfare car horn: six horn notes. */
  carTune() { [0, .16, .32, .48, .72, .86].forEach((t, i) => setTimeout(() => this.smp('horn', .7, undefined, [1, 1, 1, 1.335, 1.26, 1.5][i], 0), t * 1000)); }
  bell() { this.smp('bikebell', 1, undefined, 1, .02); }
  /** A short hum when someone speaks in a speech bubble. p: how high the voice is. */
  voice(p: number, _len: number) { this.smp(p > 1.15 ? 'voice_f' : 'voice_m', .4, undefined, p > 1.15 ? 1 : p < .7 ? .85 : 1, .04); }
  roll(kind: string, sp: number, ground: boolean) { const c = this.ctx; if (!c) return; this.rollT = c.currentTime; this.level('roll_' + kind, ground ? Math.min(1, sp * .14) : 0, .75 + Math.min(.7, sp * .06), .06); }
  /** A skateboard's trucks landing on a rail. Metal rings higher than stone. */
  clank(metal: boolean) { this.smp('chess_knock', 1, undefined, metal ? 1.35 : .7, .08); this.smp('land', .5, undefined, metal ? 1.5 : 1); }
  /** A skateboard scraping, 0 to 1: the skid recording at another speed. The board leaves it at speed 1 for everything else that skids. */
  scrape(v: number, rate = 1) { if (this.ctx) this.level('skid', v, rate, .05); }
  /** Tires sliding, 0 to 1. */
  skid(v: number) { if (this.ctx) this.level('skid', v, 0, .05); }
  play(i: number) { this.track = (i + TRACKS.length) % TRACKS.length; this.playing = true; G.s.howl = { track: this.track, on: true }; }
  stop() { this.playing = false; G.s.howl.on = false; }
  /** Plays the theme on the title screen without touching the save. */
  theme() { this.track = 0; this.playing = true; }
  private el?: HTMLAudioElement;
  private seq() {
    if (!this.playing) { this.el?.pause(); return; } const c = this.ctx!, T = TRACKS[this.track % TRACKS.length];
    if (!this.el) { this.el = new Audio(); this.el.onended = () => { this.track = (this.track + 1) % TRACKS.length; }; c.createMediaElementSource(this.el).connect(this.bus.music); } const u = 'assets/snd/' + T.f; if (!this.el.src.endsWith(u)) this.el.src = u; if (this.el.paused) void this.el.play().catch(() => { });
  }
  /** Starts a four bar loop on the music bus. */
  private beat(n: string, len: number, from = 0): Beat | undefined { const c = this.ctx, b = this.buf[n]?.[0]; if (!c || !b) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = Math.min(len, b.duration); g.gain.value = 0; s.connect(g); g.connect(this.bus.music); s.start(0, from); return { s, g }; }
  private end(b?: Beat) { if (!b) return; const t = this.ctx!.currentTime; b.g.gain.setTargetAtTime(0, t, .12); b.s.stop(t + .8); }
  private dance?: Beat; private danceT = 0;
  /** Undead's dance track, 120 beats a minute. Called every sixteenth; i counts them. It fades when the calls stop. */
  groove(i: number, v: number) {
    const c = this.ctx; if (!c || v < .02) return; this.danceT = c.currentTime; this.dance ??= this.beat('beat_dance', 8, (i % 64) * .125); this.dance?.g.gain.setTargetAtTime(v * (this.gainOf.beat_dance ?? 1), c.currentTime, .08);
  }
  private edmBuf?: AudioBuffer; private edmLoad?: Promise<void>; private edmNode?: { s: AudioBufferSourceNode; f: BiquadFilterNode; p: StereoPannerNode; g: GainNode }; private edmT = 0;
  /** SAE upper-deck DJ's 128 BPM EDM loop, filtered and panned by distance. Fades out when calls stop. */
  edm(v: number, cutoff: number, pan: number, phase = 0) {
    const c = this.ctx; if (!c || c.state !== 'running' || v < .004 || this.mg >= 0) return;
    this.edmT = c.currentTime;
    if (!this.edmBuf) {
      this.edmLoad ??= renderEdmLoop(c.sampleRate).then(b => { this.edmBuf = b; }).catch(e => console.warn('edm', e));
      return;
    }
    if (!this.edmNode) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), p = c.createStereoPanner(), g = c.createGain();
      s.buffer = this.edmBuf; s.loop = true; s.loopEnd = Math.min(EDM_LEN, this.edmBuf.duration);
      f.type = 'lowpass'; f.Q.value = .75; f.frequency.value = cutoff;
      p.pan.value = pan; g.gain.value = 0;
      s.connect(f); f.connect(p); p.connect(g); g.connect(this.bus.music);
      s.start(0, ((phase % EDM_LEN) + EDM_LEN) % EDM_LEN);
      this.edmNode = { s, f, p, g };
    }
    const t = c.currentTime, mb = this.bus.music.gain.value;
    // Cap pre-master gain so maxed music/master sliders and stereo-panner summing do not clip.
    const g = mb > 0 ? Math.min(EDM_GAIN, 1.15 / (mb * (1 + Math.sin(Math.abs(pan) * Math.PI / 2)))) : 0;
    this.edmNode.g.gain.setTargetAtTime(v * g, t, .1);
    this.edmNode.f.frequency.setTargetAtTime(cutoff, t, .12);
    this.edmNode.p.pan.setTargetAtTime(pan, t, .08);
  }
  private mg = -1; private mt = 0; private fight?: Beat; private hum?: Beat;
  /** Music of a mog battle: -1 off, 0 a low drone, 1 the beat, 2 the beat from the top at full volume. */
  mog(stage: number) {
    const c = this.ctx; if (!c) return; if (stage < 0) { this.end(this.fight); this.end(this.hum); this.fight = this.hum = undefined; }
    else {
      if (!this.fight || stage === 2 && this.mg !== 2) { this.end(this.fight); this.fight = this.beat('beat_mog', BAR * 4); this.mt = c.currentTime; } this.hum ??= this.beat('drone', 60);
      this.fight?.g.gain.setTargetAtTime([0, .55, 1][stage] * (this.gainOf.beat_mog ?? 1), c.currentTime, stage === 2 ? .005 : .2); this.hum?.g.gain.setTargetAtTime(stage ? 0 : .6, c.currentTime, .3);
    }
    this.mg = stage;
  }
  /** Seconds until the next bar line of the battle music. */
  toBeat() { const c = this.ctx; if (!c || c.state !== 'running' || this.mg < 0) return 0; return (BAR - (c.currentTime - this.mt) % BAR) % BAR; }
  /** Chess: wood on wood. t is the piece: heavier ones sound lower. */
  chess(n: 'place' | 'knock' | 'lift' | 'fall' | 'setup' | 'check' | 'won' | 'lost' | 'drawn', v = 1, at = 0, t = 1) {
    if (n === 'place') this.smp('chess_place', v * (.85 + t * .035), undefined, 1.08 - t * .028, .05, at); else if (n === 'lift') this.smp('chess_place', .16 * v, undefined, 1.45, .08, at); else if (n === 'knock' || n === 'fall' || n === 'setup') this.smp('chess_' + n, v, undefined, 1, .04, at);
    else this.smp({ check: 'roy_ping', won: 'ui_mission', lost: 'ui_fail', drawn: 'ui_good' }[n], .7, undefined, 1, .01, at);
  }
  /** Takes the sounds of the campus away, for space. */
  hush(on: boolean) { const c = this.ctx; if (c) this.bus.amb.gain.setTargetAtTime(on ? 0 : G.set.amb ** 2, c.currentTime, on ? .12 : .5); }
  /** The resignation scene. */
  rage(n: 'heart' | 'growl' | 'eyes' | 'rattle' | 'rip' | 'burst' | 'roar' | 'swing' | 'smash' | 'hang' | 'catch' | 'throw' | 'climb' | 'space' | 'drift' | 'near' | 'dive' | 'hit' | 'crack' | 'boom' | 'far' | 'gg', v = 1) {
    const p = (k: string, g = 1, rate = 1, at = 0, dur = 0) => this.smp(k, g * v, undefined, rate, .04, at, dur);
    if (n === 'heart') for (let i = 0; i < 5; i++) p('heartbeat', 1, 1, i * .56 - i * i * .012); else if (n === 'growl') p('rage_growl', .75, .78); else if (n === 'eyes') p('drone', .7, 1.2, 0, 1.2);
    else if (n === 'rattle') for (let i = 0; i < 16; i++) p('chess_knock', .25 + i * .03, 1.05, i * .08); else if (n === 'rip') p('cloth_rip', 1.2); else if (n === 'burst') { p('rage_hit', .9); p('cloth_rip', 1.3); }
    else if (n === 'roar') { p('rage_roar', 1.1, .72); p('rage_roar', .3, .5); } else if (n === 'swing') p('hero_whoosh', 1.2, .9); else if (n === 'smash') { p('rage_hit', 1.1, .85); p('chess_fall', .9); p('crash', .6, 1, .1); }
    else if (n === 'hang') p('roy_wind', .8); else if (n === 'catch') { p('chess_fall'); p('chess_setup', .5); } else if (n === 'throw') { p('rage_hit', 1.2, 1.1); p('hero_launch', 1); } else if (n === 'climb') p('hero_launch', 1.1, .8); else if (n === 'space') p('drone', .7, .7, 0, 7); else if (n === 'drift') p('chess_knock', .12, .8, 1.3);
    else if (n === 'near') p('drone', 1, .9, 0, 2.6); else if (n === 'dive') p('hero_whoosh', 1.4, .7); else if (n === 'hit') { p('rage_hit', 1.2, .7); p('impact_heavy', 1, .7); } else if (n === 'crack') for (let i = 0; i < 4; i++) p('crack', .9, .8, i * .18);
    else if (n === 'boom') { p('rage_boom', 1.15, .82); p('rage_hit', .9, .6, .05); } else if (n === 'far') p('rage_boom', .22, .6, .9); else p('rage_growl', .5, .9, 0, .7);
  }
  /** Battle hits and crowd noises. */
  mogFx(n: 'cut' | 'slam' | 'heart' | 'hit' | 'ok' | 'miss' | 'drop' | 'ooh' | 'roar', at = 0) {
    const p = (k: string, g = 1, rate = 1) => this.smp(k, g, undefined, rate, .04, at);
    if (n === 'cut') p('hero_whoosh', .5, 1.4); else if (n === 'slam') p('impact_heavy', .8); else if (n === 'heart') p('heartbeat', 1); else if (n === 'hit') p('punch', .9); else if (n === 'ok') p('ui_click', .8); else if (n === 'miss') p('ui_bad', .8); else if (n === 'drop') { p('rage_boom', .8); p('impact_heavy', 1, .8); } else p(n === 'roar' ? 'crowd_cheer' : 'crowd_ooh', .9);
  }
  menu() { if (this.ctx?.state === 'running') this.seq(); }
  update(dt: number) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, k = G.world.sky, y = G.player.p, n = G.crowd.list.reduce((a, q) => a + (q.on && q.dist < 22 ? 1 : 0), 0);
    if (t - this.rollT > .12) for (const q of ['roll_bike', 'roll_scooter', 'roll_board', 'skid']) this.level(q, 0, 0, .06); if (this.dance && t - this.danceT > .4) { this.end(this.dance); this.dance = undefined; } if (this.edmNode && (t - this.edmT > .35 || this.mg >= 0)) { this.end(this.edmNode); this.edmNode = undefined; }
    this.level('rain', k.cur.rain * .8); this.level('wind', .25 + k.cur.cloud * .3 + this.rush * 1.5, .9 + this.rush * .5); const afar = !!G.mission?.hour; this.level('crowd', Math.min(.8, n * .05)); const ave = Math.abs(y.x + 572) < 60 || Math.abs(y.x + 430) < 40 || y.z < -330; this.level('city', afar ? 0 : ave ? .75 : .22); this.level('birds', k.night > .5 || k.cur.rain > .4 ? 0 : ave ? .12 : .5); this.level('night', k.night > .5 && k.cur.rain < .3 ? .4 : 0);
    this.level('fountain', Math.max(0, 1 - Math.hypot(y.x + 161, y.z - 464) / 85) ** 1.6); this.level('lake', Math.max(0, 1 - Math.max(0, y.y - 5) / 8) * .6);
    this.bird -= dt; if (this.bird < 0) { this.bird = 9 + Math.random() * 22; if (k.night < .5 && !afar) this.smp(Math.random() < (y.z > 600 ? .6 : .15) ? 'gull' : 'crow', .25 + Math.random() * .4, this.bus.amb, 1, .08); } if (this.mg >= 0) this.el?.pause(); else this.seq();
  }
}
