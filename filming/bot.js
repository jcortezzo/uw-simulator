// A player made of key presses. It sees what a player sees (where it is, how fast, which way, the balance needle) and only ever presses keys.
const TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Bot {
  constructor(key) { this.key = key; this.down = new Set(); this.timed = []; this.g = 0; this.swing = 0; this.side = 1; }
  hold(k, on = true) { if (on !== this.down.has(k)) { this.key(k, on); on ? this.down.add(k) : this.down.delete(k); } }
  /** Presses a key from now + at for d seconds. */
  tap(k, d = .06, at = 0) { this.timed.push([this.g + at, k, true], [this.g + at + d, k, false]); this.timed.sort((a, b) => a[0] - b[0]); }
  free() { for (const k of [...this.down]) this.hold(k, false); this.timed.length = 0; }
  begin(c) { Object.assign(this, c); while (this.timed.length && this.timed[0][0] <= this.g + 1e-6) { const [, k, on] = this.timed.shift(); this.hold(k, on); } }
  get v() { return this.r?.speed ?? 0; } get yaw() { return this.r?.yaw ?? 0; } get air() { return !this.P.ground && !this.sk.rail && !this.sk.wr; }
  steerKeys(e, dead) { this.hold('KeyA', e > dead); this.hold('KeyD', e < -dead); }
  /** Turns toward a heading, or along a line through a point. */
  steer(yaw, dead = .035) { this.steerKeys(wrap(yaw - this.yaw), dead); }
  along(x, z, yaw, look = 9) { const P = this.P.p, off = (P.x - x) * Math.cos(yaw) - (P.z - z) * Math.sin(yaw); this.steer(yaw - Math.max(-.6, Math.min(.6, Math.atan2(off, look)))); return off; }
  toward(x, z) { this.steer(Math.atan2(x - this.P.p.x, z - this.P.p.z)); return Math.hypot(x - this.P.p.x, z - this.P.p.z); }
  /** Metres still to go to a point, along a heading. */
  left(x, z, yaw) { return (x - this.P.p.x) * Math.sin(yaw) + (z - this.P.p.z) * Math.cos(yaw); }
  go() { if (!this.sk.go && !this.down.has('KeyW') && this.P.ground) this.tap('KeyW', .1); }
  /** Swings left and right in rhythm around a line. */
  pump(x, z, yaw, beat = .48) { if (this.g >= this.swing) { const P = this.P.p, off = (P.x - x) * Math.cos(yaw) - (P.z - z) * Math.sin(yaw), e = wrap(yaw - Math.max(-.35, Math.min(.35, off / 14)) - this.yaw); this.side = -this.side; const want = Math.max(.12, Math.min(beat - .03, beat * .72 + this.side * e * .45)); this.hold('KeyA', this.side > 0); this.hold('KeyD', this.side < 0); this.cut = this.g + want; this.swing = this.g + beat; } else if (this.g >= this.cut) { this.hold('KeyA', false); this.hold('KeyD', false); } }
  straight() { this.swing = 0; }
  /** Keeps the needle in the middle, on a rail with A and D, in a manual with W and S. Reacts late, like a person. */
  balance() { const s = this.sk, b = s.bal; (this.seen ??= []).push(b.p); if (this.seen.length > 9) this.seen.shift(); const p = this.seen[0], q = p + (this.seen.at(-1) - p) * 1.6; if (s.rail) { this.hold('KeyA', q > .13); this.hold('KeyD', q < -.13); } else if (s.man) { const m = s.man; this.hold('KeyW', q * m > .13); this.hold('KeyS', q * m < -.13); } }
}
/** Lands tricks at this spot until the special meter is full. Returns true when it is, and he rolls. */
export function warm(b, st) {
  const s = b.sk, C = s.combo; if (st.done) return true; if (C.hot && !C.on && b.P.ground) { b.free(); return st.done = true; } st.n ??= 0; const T = st.tricks ??= [['ArrowLeft', 3], ['ArrowLeft', 3, 'KeyD'], ['ArrowLeft', 3, 'KeyS'], ['ArrowLeft', 2, 'KeyW']];
  if (b.air) { if (st.fly !== st.n) { st.fly = st.n; const [k, times, d] = T[(st.n - 1) % T.length]; if (d) b.tap(d, .09, .05); for (let i = 0; i < times; i++) b.tap(k, .05, .08 + i * .13); if (st.n < T.length) { b.tap('KeyW', .06, .82); b.tap('KeyS', .06, .94); } } return false; }
  if (s.man) { b.balance(); st.t = (st.t ?? 0) + 1 / 60; if (st.t > .35) b.hold('Space', true); if (st.t > .8) { b.hold('Space', false); st.n++; st.t = 0; b.seen = []; b.hold('KeyW', false); b.hold('KeyS', false); } return false; }
  st.t = 0; if (C.on) return false; if (!st.n || !C.hot) { if (b.v < 3.6) b.go(); else if (!b.down.has('Space')) { st.c = b.g; b.hold('Space', true); } else if (b.g - st.c > .44) { b.hold('Space', false); st.n = 1; st.fly = 0; } } return false;
}
