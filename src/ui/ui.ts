/** Everything drawn over the world: HUD, dialogue, windows and the photo frame. */
import { usd } from '../game/econ';
import * as THREE from 'three';
import './style.css';
import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/figtree/index.css';
import { G, clamp, emit } from '../core/ctx';
import { CAST, DAYS } from '../game/data';
import type { Info } from '../net/net';
import { Phone } from './phone';
import { character, pauseMenu, settings } from './menu';
import { minimap, openMap, type Pick } from './map';
import { Social } from './social';
import { h } from './dom';
export { h, esc } from './dom';

interface Modal { kind: string; el: HTMLElement; onClose?: () => void; esc?: () => void; step?: () => void }
/** Windows that hide the HUD. Alone they also stop the world; on a shared campus nothing stops. */
const PAUSES = new Set(['pause', 'map', 'settings', 'wardrobe', 'title', 'people', 'wait']);

/** Bottom middle texts, lowest first: the action prompt, skateboard tricks, then captions, tips, banners and big words. */
const DOCK: Record<string, number> = { prm: 1, skt: 2, ttncap: 3, ttntip: 4, low: 5, roybig: 6, roywin: 7 };
export class UI {
  root = document.querySelector<HTMLElement>('#ui')!; private bot = h('div', 'bstack');
  /** Moves an element into the bottom stack. */
  dock(el: HTMLElement) { const k = [...el.classList].find(c => c in DOCK); el.style.order = String(DOCK[k ?? 'low'] ?? 4); el.classList.add('bs'); this.bot.append(el); } private hud = h('div', 'hud'); private stack: Modal[] = []; private ph = new Phone(this); soc = new Social(this); photoMode = false; zoom = 50; private fadeEl = h('div', 'fade'); private feed = h('div', 'feed'); private barks: { o: THREE.Object3D; el: HTMLElement; t: number }[] = []; private ht = 0; private mt = 0; private mc = h('canvas'); private e: Record<string, HTMLElement> = {}; private banT = 0; private ban?: HTMLElement; private banQ: [string, string, boolean][] = []; private snap: (() => void) | null = null; private shotEl?: HTMLElement; hidden = false;
  constructor() {
    const k = (n: string) => this.e[n] = h('div', n), st = k('stat'); st.classList.add('sh'); st.append(k('clk'), k('day'), k('cash'), k('lvl'), k('stars')); this.e.cash.append(h('b')); this.e.lvl.append(h('b'), h('i')); const mini = h('div', 'mini'); this.mc.width = 424; this.mc.height = 300; const pl = k('place'); pl.classList.add('sh'); mini.append(pl, this.mc);
    this.hud.append(this.soc.id, st, mini, this.soc.log, this.soc.mic, k('prm'), k('spd'), k('way'), k('dot'), this.feed); this.e.spd.classList.add('sh'); this.e.way.classList.add('sh'); this.root.append(this.hud, this.bot, this.fadeEl); this.hud.classList.add('off'); this.dock(this.e.prm);
    // Everything that shows text at the bottom middle goes into one stack, so two of them never sit on top of each other.
    new MutationObserver(L => { for (const r of L) for (const n of r.addedNodes) if (n instanceof HTMLElement && n.parentElement !== this.bot && [...n.classList].some(c => c in DOCK || (c === 'low' && n.classList.contains('ban')))) this.dock(n); }).observe(this.root, { childList: true }); this.feed.setAttribute('aria-live', 'polite');
    G.input.lost = () => { if (G.playing && !G.input.free && !this.blocking && !this.hidden && G.titan?.ph !== 'dead' && !G.mission?.over && document.visibilityState === 'visible' && document.hasFocus()) { if (G.mog?.on) G.mog.leave = true; else if (!G.chess?.on) this.pause(); } };
    addEventListener('keydown', e => {
      const m = this.stack.at(-1); if (!m) return; const tag = (e.target as HTMLElement).tagName, K = G.input.keys; if (e.code === 'Escape') { e.preventDefault(); this.escape(); return; } if (tag === 'INPUT') return; if (!e.repeat && ((m.kind === 'people' && e.code === K.people && e.code !== 'Tab') || (m.kind === 'emotes' && e.code === K.emote) || (m.kind === 'phone' && e.code === 'ArrowUp' && e.code === K.phone && !this.ph.app))) { e.preventDefault(); this.close(); return; }
      if (m.step && ['Space', 'Enter', K.use].includes(e.code) && !e.repeat) { e.preventDefault(); m.step(); return; } if (e.code.startsWith('Digit')) m.el.querySelectorAll<HTMLButtonElement>('.opt button,.wheel button')[+e.code.slice(5) - 1]?.click(); const d = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.code]; if (d) { e.preventDefault(); this.move(d); } if (e.code === K.use && m.el.querySelector('.opt') && document.activeElement instanceof HTMLButtonElement) document.activeElement.click();
    }); addEventListener('resize', () => { for (const p of this.root.querySelectorAll<HTMLElement>('.paper')) p.style.zoom = ''; });
  }
  /** A mode with its own screen is running, so the normal HUD stays away. */
  private get film() { return !!(G.mog?.on || G.chess?.on || G.barber?.filming || G.foot?.on); }
  /** Hides or shows the HUD after a film starts or ends. */
  refilm() { if (!this.stack.length) this.hud.classList.toggle('off', this.film); }
  private move(d: number) { const m = this.stack.at(-1); if (!m) return; const L = [...m.el.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')].filter(q => q.offsetParent), i = L.indexOf(document.activeElement as HTMLElement); L[(i + d + L.length) % L.length]?.focus(); }
  escape() { const m = this.stack.at(-1); if (!m) return; if (m.esc) m.esc(); else if (m.kind === 'phone') this.ph.back(); else this.close(); }
  onEsc(f: () => void) { const m = this.stack.at(-1); if (m) m.esc = f; }
  get blocking() { return this.stack.length > 0 || this.photoMode; } get paused() { return this.stack.some(m => PAUSES.has(m.kind)); } get top() { return this.stack.at(-1)?.kind ?? ''; }
  modal(kind: string, onClose?: () => void, o: { esc?: () => void; step?: () => void } = {}) { const el = h('div', 'veil'); this.root.insertBefore(el, this.fadeEl); this.stack.push({ kind, el, onClose, ...o }); G.input.enabled = false; G.input.unlock(); this.hud.classList.toggle('off', PAUSES.has(kind) || this.film || !G.playing); return el; }
  private drop(m: Modal) { const i = this.stack.indexOf(m); if (i < 0) return; this.stack.splice(i, 1); m.el.remove(); m.onClose?.(); if (!this.stack.length) { G.input.enabled = true; G.input.down.clear(); G.input.end(); if (G.playing) { this.hud.classList.toggle('off', this.film); if (!G.chess?.on) G.input.lock(); } } }
  close() { const m = this.stack.at(-1); if (m) { G.snd.ui('close'); this.drop(m); } }
  /** Removes the top window without the closing sound. */
  dropTop() { const m = this.stack.at(-1); if (m) this.drop(m); }
  closeAll() { while (this.stack.length) this.drop(this.stack.at(-1)!); }
  show(on: boolean) { this.hud.classList.toggle('off', !on); if (on) { this.soc.head(); this.ht = 0; } }
  paper(kind: string, title: string, small = false, onClose?: () => void) { const m = this.modal(kind, onClose), p = h('div', 'paper' + (small ? ' s' : '')), hd = h('header'), b = h('div', 'bd'), x = h('button', 'x', 'Close'); p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', title); x.onclick = () => this.escape(); hd.append(h('h2', '', title), x); p.append(hd, b); m.append(p); G.snd.ui('open'); return { m, p, hd, b }; }
  /** Shrinks the open window when a small screen cannot hold it, because nothing here scrolls. */
  private fit() { const p = this.stack.at(-1)?.el.querySelector<HTMLElement>('.paper'), b = p?.querySelector<HTMLElement>('.bd'); if (!p || !b) return; const z = +(p.style.zoom || 1), over = b.scrollHeight - b.clientHeight; if (over > 2 && z > .45) p.style.zoom = String(Math.max(.45, z * Math.min(.97, p.clientHeight / (p.clientHeight + over)))); }

  // ---------------- feedback
  toast(t: string, k: '' | 'warn' | 'note' = '', head?: string) { if (!t) return; const e = h('div', 'toast ' + k); if (head) e.append(h('b', '', head)); e.append(t); this.feed.prepend(e); while (this.feed.children.length > 4) this.feed.lastChild!.remove(); setTimeout(() => e.remove(), 3200 + t.length * 42); }
  /** Security stars under the level bar; they flash while an officer can see you. */
  stars(n: number, seen: boolean) { const t = n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '', e = this.e.stars; if (e.textContent !== t) e.textContent = t; e.classList.toggle('seen', seen && n > 0); }
  /** A short +$ or -$ next to the money on the HUD. */
  cashPop(d: number) { this.pop(this.e.cash, (d > 0 ? '+' : '') + usd(d), d > 0); }
  /** A short +XP next to the level bar. */
  xpPop(n: number) { this.pop(this.e.lvl, `+${n} XP`, true); }
  private pop(at: HTMLElement, t: string, up: boolean) { const e = h('span', 'pop ' + (up ? 'up' : 'dn'), t); at.append(e); setTimeout(() => e.parentNode?.removeChild(e), 1600); }
  banner(t: string, s: string, low = false) { this.banQ.push([t, s, low]); }
  bark(o: THREE.Object3D, t: string) { const old = this.barks.find(b => b.o === o); if (old) { old.el.remove(); this.barks.splice(this.barks.indexOf(old), 1); } if (this.barks.length > 4) this.barks.shift()!.el.remove(); const el = h('div', 'sayBox', t); this.hud.append(el); this.barks.push({ o, el, t: 2 + t.length * .045 }); }
  async fade(on: boolean) { this.fadeEl.classList.toggle('on', on); await new Promise(r => setTimeout(r, 300)); }
  /** Waits for a condition while frames keep running. */
  wait(f: () => boolean, ms: number) { const t = performance.now(); return new Promise<void>(ok => { const c = () => f() || performance.now() - t > ms ? ok() : void setTimeout(c, 60); c(); }); }
  clock(x = G.royale?.on ? 13 : G.s.hour) { const m = Math.floor(x * 60) % 1440, H = Math.floor(m / 60); return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; }
  netChanged() { this.soc.changed(); }
  say(m: Info | null, t: string) { this.soc.say(m, t); }
  /** Redraws an open phone app whose contents changed. */
  redial(app: string) { if (this.ph.app === app || (app === 'people' && this.ph.app === '')) this.ph.refresh(); }

  // ---------------- dialogue
  /** Lines are "speaker|text". Resolves to the chosen option, or -1 when there is none. */
  dialogue(lines: string[], name: string, opts?: string[], sub = ''): Promise<number> {
    return new Promise(ok => {
      let i = 0, shown = 0, full = '', tm = 0; const o = opts?.length ? opts : undefined, fin = (n: number) => { clearInterval(tm); this.drop(M); ok(n); }; const step = () => { if (shown < full.length) { shown = full.length; ln.textContent = full; after(); return; } if (i < lines.length - 1) { i++; line(); } else if (!o) fin(-1); }; const el = this.modal('dialogue', undefined, { step, esc: () => { if (o && i >= lines.length - 1) fin(o.length - 1); else step(); } }), M = this.stack.at(-1)!; el.classList.add('clear'); const d = h('div', 'dlg'), hd = h('h3'), ln = h('p', 'ln'), ft = h('div'); d.append(hd, ln, ft); d.onclick = e => { if (!(e.target as HTMLElement).closest('.opt')) step(); }; el.append(d);
      const after = () => { clearInterval(tm); ft.replaceChildren(); if (i === lines.length - 1 && o) { M.step = undefined; const g = this.options(o, fin); ft.append(g); (g.firstChild as HTMLElement).focus(); } else ft.append(h('p', 'more', `${G.input.label('use')} to continue`)); };
      const line = () => { const k = lines[i].indexOf('|'), w = lines[i].slice(0, k), nar = w === '*', me = w === 'me'; full = lines[i].slice(k + 1); shown = 0; hd.className = me ? 'me' : ''; hd.textContent = me ? G.s.name : nar ? '' : CAST[w]?.n ?? (w.length > 3 && w !== 'them' ? w : name); if (sub && !me && !nar) hd.append(h('small', '', sub)); ln.classList.toggle('nar', nar); ln.textContent = ''; ft.replaceChildren(); const c = CAST[w]?.look.shape[0]; if (!nar) G.snd.voice(me ? (G.s.look.shape[0] === 'f' ? 1.2 : .9) : c === 'f' ? 1.3 : .8, full.length); clearInterval(tm); tm = window.setInterval(() => { shown = Math.min(full.length, shown + 2); ln.textContent = full.slice(0, shown); if (shown >= full.length) after(); }, 22); }; line();
    });
  }
  /** Numbered buttons. Empty options are left out but keep their place in the count. */
  private options(opts: string[], pick: (i: number) => void) { const L = opts.map((t, i) => ({ t, i })).filter(o => o.t), c = L.length > 12 ? 3 : L.length > 5 ? 2 : 1, g = h('div', 'opt'); if (c > 1) g.style.cssText = `grid-auto-flow:column;grid-template-columns:repeat(${c},1fr);grid-template-rows:repeat(${Math.ceil(L.length / c)},auto)`; L.forEach(({ t, i }, k) => { const b = h('button'); b.append(h('em', '', k < 9 ? String(k + 1) : ''), t); b.onclick = () => { G.snd.ui('click'); pick(i); }; g.append(b); }); return g; }
  choose(title: string, opts: string[]): Promise<number> { return new Promise(ok => { const el = this.modal('choose', undefined, { esc: () => fin(-1) }), M = this.stack.at(-1)!, fin = (n: number) => { this.drop(M); ok(n); }; el.classList.add('clear'); const d = h('div', 'dlg'), g = this.options(opts, fin); d.append(h('h3', '', title), g); el.append(d); (g.firstChild as HTMLElement).focus(); }); }
  /** One line of free text. Empty when the player backs out. */
  ask(title: string, hint: string): Promise<string> { return new Promise(ok => { const el = this.modal('choose', undefined, { esc: () => fin('') }), M = this.stack.at(-1)!, fin = (t: string) => { this.drop(M); ok(t); }; el.classList.add('clear'); const d = h('div', 'dlg'), f = h('form', 'asks'), q = h('input', 'fld'), b = h('button', 'btn', 'Ask'); q.placeholder = hint; q.ariaLabel = title; q.maxLength = 120; q.autocomplete = 'off'; f.append(q, b); f.onsubmit = e => { e.preventDefault(); fin(q.value.trim()); }; d.append(h('h3', '', title), f); el.append(d); q.focus(); }); }
  /** The map, used to choose a destination. Null when the player backs out. */
  pickPlace(title: string, verb: string) { return new Promise<{ x: number; z: number; n: string } | null>(ok => this.map({ title, verb, ok })); }
  map(pick?: Pick) { openMap(this, pick); }
  wardrobe() { character(this); }
  phone(app = '') { this.ph.open(app); }
  pause() { pauseMenu(this); }
  settings(tab?: string) { settings(this, tab); }

  // ---------------- photo mode
  photo(on: boolean) { this.photoMode = on; this.shotEl?.remove(); this.hud.classList.toggle('off', on); if (on) { this.zoom = 50; this.shotEl = h('div', 'shot'); this.shotEl.append(h('p', 'sh', `Click or ${G.input.label('use')} to shoot. Scroll to zoom. ${G.input.label('photo')} to put it away.`)); this.root.insertBefore(this.shotEl, this.fadeEl); G.input.lock(); } }
  private shoot() { if (this.snap) return; this.snap = () => { const c = h('canvas'); c.width = 480; c.height = 360; const s = G.r.domElement, k = Math.min(s.width / 4, s.height / 3), w = k * 4, y = k * 3; c.getContext('2d')!.drawImage(s, (s.width - w) / 2, (s.height - y) / 2, w, y, 0, 0, 480, 360); const tags = G.game.inFrame(), img = c.toDataURL('image/jpeg', .74); G.s.photos.unshift({ img, t: G.s.day * 24 + G.s.hour, tags }); G.s.photos.length = Math.min(24, G.s.photos.length); G.snd.ui('shutter'); const f = h('div', 'flash'); this.root.append(f); setTimeout(() => f.remove(), 400); this.shotEl?.querySelector('p')?.replaceChildren(tags.length ? `In frame: ${tags.slice(0, 4).join(', ')}` : 'Saved'); emit('photo', { targets: tags }); }; }
  /** Runs straight after the world is drawn, while its pixels can still be read. */
  /** Hands over the finished picture once, right after the next frame is drawn. */
  grab(f: (c: HTMLCanvasElement) => void) { if (!this.snap) this.snap = () => f(G.r.domElement); }
  afterRender() { if (this.snap) { const f = this.snap; this.snap = null; f(); } }

  // ---------------- per frame
  private V = new THREE.Vector3(); private fitT = 0;
  private proj(x: number, y: number, z: number) { const v = this.V.set(x, y, z).project(G.cam); return v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 ? [(v.x * .5 + .5) * innerWidth, (-v.y * .5 + .5) * innerHeight] : null; }
  update(dt: number) {
    if (this.stack.length && (this.fitT -= dt) < 0) { this.fitT = .1; this.fit(); for (const c of this.root.querySelectorAll('.ph .now')) { const t = this.clock(); if (c.textContent !== t) c.textContent = t; } }
    const I = G.input, s = G.s, P = G.player; if (G.playing) {
      const m = this.stack.at(-1); if (m) { if (I.pad.on) { if (I.consume('phone')) this.move(-1); if (I.consume('emote')) this.move(1); if (I.consume('jump')) { if (m.step) m.step(); else (document.activeElement as HTMLElement | null)?.click(); } if (I.consume('cancel')) this.escape(); } }
      else if (this.photoMode) { this.zoom = clamp(this.zoom + I.wheel * 5, 14, 75); if (I.click || I.consume('use')) this.shoot(); if (I.consume('photo') || I.consume('cancel')) this.photo(false); }
      else if (!G.game.scene) { if (I.consume('phone')) this.phone(); else if (I.consume('map')) this.map(); else if (I.consume('photo')) this.photo(true); else if (I.consume('cancel')) this.pause(); else if (I.consume('people')) this.soc.people(); else if (I.consume('chat')) this.soc.write(); else if (I.consume('emote')) this.soc.wheel(); }
      if (I.consume('mic') && !(document.activeElement instanceof HTMLInputElement)) { if (G.net.on) void G.voice.key(); else this.toast('Voice chat works once you share a campus with someone.'); } this.soc.tick(dt);
    }
    // banners one at a time
    this.banT -= dt; if (this.banT < 0) { this.ban?.remove(); this.ban = undefined; if (this.banQ.length && !this.stack.length) { const [t, u, low] = this.banQ.shift()!; this.ban = h('div', low ? 'ban sh low' : 'ban sh'); this.ban.append(h('h2', '', t), h('p', '', u)); this.root.insertBefore(this.ban, this.fadeEl); this.banT = Math.max(2.9, 1.6 + u.length * .045); } }
    for (const b of [...this.barks]) { b.t -= dt; if (b.t < 0 || !b.o.visible || !b.o.parent) { b.el.remove(); this.barks.splice(this.barks.indexOf(b), 1); continue; } const p = this.proj(b.o.position.x, b.o.position.y + 1.98, b.o.position.z), d = b.o.position.distanceTo(G.cam.position); b.el.style.display = p && d < 24 && G.set.subtitles ? '' : 'none'; if (p) b.el.style.transform = `translate(${p[0].toFixed(0)}px,${p[1].toFixed(0)}px) translate(-50%,-100%)`; }
    if (!G.playing || this.photoMode || this.paused || this.film) return; const E = this.e, t = G.game.target, wy = t ? this.proj(t.x, Math.max(G.world.T.at(t.x, t.z), P.p.y - 8) + 3.4, t.z) : null; E.way.style.display = wy ? '' : 'none'; if (wy && t) { const d = Math.hypot(t.x - P.p.x, t.z - P.p.z); E.way.style.transform = `translate(${wy[0].toFixed(0)}px,${wy[1].toFixed(0)}px) translate(-50%,-50%)`; const q = d > 300 ? `${(d / 1609).toFixed(1)} mi` : `${Math.round(d * 3.281 / 10) * 10} ft`; if (E.way.textContent !== q) E.way.textContent = q; }
    this.mt -= dt; if (this.mt < 0) { this.mt = .05; minimap(this.mc); } this.ht -= dt; if (this.ht > 0) return; this.ht = .12; const put = (e: HTMLElement, x: string) => { if (e.textContent !== x) e.textContent = x; };
    put(E.clk, this.clock()); put(E.day, DAYS[s.day % 7]); put(E.cash.children[0] as HTMLElement, usd(s.money)); { const q = G.econ.progress(), t = `Level ${q.lvl}`; if (E.lvl.dataset.k !== t + q.into) { E.lvl.dataset.k = t + q.into; (E.lvl.children[0] as HTMLElement).textContent = t; (E.lvl.children[1] as HTMLElement).style.width = `${q.need ? Math.min(100, q.into / q.need * 100) : 100}%`; E.lvl.title = q.next.length ? `${q.need - q.into} XP to level ${q.lvl + 1}: ${q.next.join(', ')}` : ''; } } put(E.place, this.area()); const v = G.veh.cur, sp = v ? `<b>${Math.round(Math.abs(v.speed) * (G.set.units === 'mph' ? 2.237 : 3.6))}</b> ${G.set.units === 'mph' ? 'mph' : 'km/h'}` : ''; if (E.spd.dataset.k !== sp) { E.spd.dataset.k = sp; E.spd.innerHTML = sp; } E.dot.style.display = P.first ? '' : 'none';
    const pr = G.game.prompts, a = pr.find(e => e.key !== 'ride'), r = pr.find(e => e.key === 'ride'), c = G.carry.prompt(), sig = (a?.label ?? '') + '|' + (r?.label ?? '') + '|' + c; if (E.prm.dataset.k !== sig) { E.prm.dataset.k = sig; E.prm.replaceChildren(...[G.carry.held ? null : a ? ['use', a.label] : null, r ? ['ride', r.label] : null, c ? ['sab', c] : null, G.carry.held ? ['flip', 'Set down'] : null].filter(Boolean).map(e => { const d = h('div'); d.append(h('kbd', '', I.label(e![0] as 'use')), e![1]); return d; })); }
  }
  private areaT = 0; private areaN = '';
  private area() { if (G.t - this.areaT < 1 && this.areaN) return this.areaN; this.areaT = G.t; const { x, z } = G.player.p; let n = '', bd = 46; for (const p of G.world.meta.places) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; n = p.n; } }
    // finding a named place for the first time gives XP (places only, not streets)
    if (n && bd < 30 && G.playing && !G.player.frozen && !G.s.found.includes('p:' + n)) { G.s.found.push('p:' + n); const r = G.econ.reward('place', n); if (r.xp) this.toast(`New place: ${n}`, 'note', 'Found'); } if (!n) { let b = 13; for (const e of G.veh.car.e) { if (!e.n) continue; for (let j = 0; j + 3 < e.p.length; j += 2) { const dx = e.p[j + 2] - e.p[j], dz = e.p[j + 3] - e.p[j + 1], l = dx * dx + dz * dz || 1, t = clamp(((x - e.p[j]) * dx + (z - e.p[j + 1]) * dz) / l, 0, 1), d = Math.hypot(x - e.p[j] - dx * t, z - e.p[j + 1] - dz * t); if (d < b) { b = d; n = e.n; } } } } return this.areaN = n || (z < -120 ? 'North campus' : 'Central campus'); }
}
