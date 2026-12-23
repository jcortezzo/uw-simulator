/** What a skateboarder sees: the run of tricks and its points at the bottom, the balance needle over the rider, and the score with the special meter under the campus name. */
import { G } from '../core/ctx';
import { arrows } from '../core/input';
import { h } from '../ui/dom';
import { FLIPS, GRABS, GRINDS, SPECIAL, type Combo, type Dir } from './tricks';

const num = (n: number) => Math.round(n).toLocaleString('en-US'), /** Tricks shown at once; the ones before are cut short. */ SHOWN = 6;
/** What every direction does with each key, for the settings page. */
export function trickList(): HTMLElement {
  const I = G.input, K = I.pad.on ? { u: '↑', d: '↓', l: '←', r: '→' } : { u: arrows(I.label('fwd')), d: arrows(I.label('back')), l: arrows(I.label('left')), r: arrows(I.label('right')) }, way = (d: string, by: string) => [...d].map(c => K[c as 'u']).join(by), jump = I.label('jump'), [flip, grab, grind] = (['kick', 'grab', 'grind'] as const).map(a => I.label(a));
  const box = h('div', 'tks'), t = h('table'), head = h('tr'), side = h('div'), cell = (L?: { n: string }[]) => { const c = h('td'); if (L) { c.append(L[0].n); if (L[1]) c.append(h('small', '', L.slice(1).map(q => q.n.replace(L[0].n, '').trim()).join(', '))); } return c; };
  for (const x of ['Hold', `${flip} flip`, `${grab} grab`, `${grind} grind`]) head.append(h('th', '', x)); t.append(head); for (const d of ['n', 'l', 'r', 'u', 'd', 'ul', 'ur', 'dl', 'dr', 'uu', 'dd'] as Dir[]) { const r = h('tr'), two = d === 'uu' || d === 'dd'; r.append(h('td', '', d === 'n' ? 'Nothing' : way(d, two ? ', ' : ' + ')), cell(FLIPS[d]), cell(GRABS[d]), cell([GRINDS[d]])); t.append(r); }
  const say = (a: string, b: string) => { const p = h('p'); p.append(h('b', '', a), ' ' + b); side.append(p); }, S = (Object.entries(SPECIAL) as [keyof typeof SPECIAL, Record<string, { n: string }>][]).flatMap(([k, L]) => Object.entries(L).map(([d, q]) => `${q.n}: ${way(d, ', ')}, ${k === 'kick' ? flip : k === 'grab' ? grab : grind}`));
  say('Purple names:', 'tap the key again in the air.'); if (!I.pad.on) say('The first four flips:', `${I.label('use')} Kickflip, ${I.label('sprint')} + ${I.label('use')} 360 Flip, ${I.label('sab')} Heelflip, ${I.label('sense')} Pop Shove-It, whatever you hold.`); say('Speed:', `tap ${K.u} and the board keeps rolling, ${K.d} brakes. Hold ${jump} to crouch and go faster, or swing ${K.l}, ${K.r}, ${K.l}, ${K.r} in rhythm to pump.`); say('Ollie:', `hold ${jump}, let go. ${K.u} in the crouch plants a foot, twice jumps higher.`); say('Manual:', `${K.u}, ${K.d} quickly, or ${K.d}, ${K.u} for the nose. Balance with the same keys, on a rail with ${K.l} and ${K.r}.`); say('Walls:', `${grind} beside one rides it. ${jump} kicks off, or plants a foot on one ahead.`); say('Special meter full:', S.join('. ') + '.'); box.append(t, side); return box;
}
export class SkateHud {
  private run = h('div', 'skt sh'); private line = h('p'); private pts = h('b'); private box = h('div', 'skpts sh'); private sum = h('b'); private best = h('small'); private bar = h('i'); private bal = h('div', 'skbal'); private pin = h('i'); private made = false; private key = ''; private left = 0; private t = 0;
  private make() {
    this.made = true; const m = h('div', 'skm'); m.append(this.bar, h('span', '', 'Special')); this.box.append(h('small', '', 'Skate score'), this.sum, this.best, m); this.run.append(this.line, this.pts); this.bal.append(this.pin); for (const e of [this.box, this.bal, this.run]) { e.setAttribute('aria-hidden', 'true'); e.hidden = true; }
    const hud = G.ui.root.querySelector('.hud')!; hud.append(this.box, this.bal); G.ui.dock(this.run);
  }
  /** Once a frame while on the board. way: which balance needle shows, across for a rail and up for a manual. */
  update(C: Combo, dt: number, way: '' | 'x' | 'y', p: number) {
    if (!this.made) this.make(); this.left -= dt;
    if (C.on) { if ((this.t -= dt) <= 0 || this.key !== String(C.items.length)) { this.t = .06; this.key = String(C.items.length); this.show(C, `${num(C.base)} × ${C.mult}`); this.run.className = 'skt sh bs'; this.left = 0; } } else if (this.left <= 0) this.run.hidden = true;
    this.bal.hidden = !way; if (way) { this.bal.className = 'skbal ' + way + (Math.abs(p) > .6 ? ' bad' : ''); this.pin.style.setProperty('--p', p.toFixed(3)); }
    const on = (C.score > 0 || C.special > 0 || C.on) && !G.rag.racing; this.box.hidden = !on; if (on) { const s = num(C.score), b = `Best ${num(C.best)}`; if (this.sum.textContent !== s) this.sum.textContent = s; if (this.best.textContent !== b) this.best.textContent = b; this.bar.style.transform = `scaleX(${C.special.toFixed(3)})`; this.box.classList.toggle('hot', C.hot); }
  }
  private show(C: { items: { n: string; hot: boolean }[] }, pts: string) { const L = C.items, cut = L.length > SHOWN, n = L.slice(-SHOWN).map(i => h('span', i.hot ? 'hot' : '', i.n)); this.line.replaceChildren(...(cut ? ['… + '] : []), ...n.flatMap((e, i) => i ? [' + ', e] : [e])); this.pts.textContent = pts; this.run.hidden = false; }
  /** The run is safe: its worth stays up for a moment. */
  won(total: number, items: { n: string; hot: boolean }[], record: boolean) { if (!this.made) return; this.show({ items }, num(total) + (record && total >= 1000 ? ' · best yet' : '')); this.run.className = 'skt sh bs won'; this.left = 1.8; this.key = ''; }
  /** The run is lost. */
  lost() { if (!this.made || this.run.hidden) return; this.pts.textContent = 'Lost it'; this.run.className = 'skt sh bs lost'; this.left = 1.6; this.key = ''; }
  /** Off the board. Only a run lost in a fall stays on screen until its time is up. */
  hide() { if (!this.made) return; this.box.hidden = this.bal.hidden = true; const e = this.run; if (this.left > 0 && e.classList.contains('lost')) setTimeout(() => { if (!G.veh.cur) e.hidden = true; }, this.left * 1000); else e.hidden = true; }
}
