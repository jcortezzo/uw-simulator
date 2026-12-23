// The double grind: down one handrail of the long stairs, a flip across, down the other one a different way. All of it with the normal keys.
export const S = {};
const N = [[92.1, 45.8, 162.9], [169, 33, 177.7]], Z = [[91.8, 45.8, 165.1], [168.4, 33, 179.8]], LEN = Math.hypot(76.9, 14.8), fx = 76.9 / LEN, fz = 14.8 / LEN, YAW = Math.atan2(fx, fz);
/** The two real rails, as the game has them: [metres along, sideways, height]. Filled by setup(). */
export const RAILS = { N: [], Z: [] };
export function setup(list) { const big = list.filter(r => r.k === 0 && r.len > 70).map(r => r.pts.map(p => [along({ x: p[0], z: p[2] }), across({ x: p[0], z: p[2] }), p[1]]).sort((a, b) => a[0] - b[0])); big.sort((a, b) => a[20][1] - b[20][1]); RAILS.N = big[0]; RAILS.Z = big[1]; return big.length; }
export const at = (R, d) => { let i = 1; while (i < R.length - 1 && R[i][0] < d) i++; const a = R[i - 1], b = R[i], k = (d - a[0]) / (b[0] - a[0]), w = a[1] + (b[1] - a[1]) * k; return { x: N[0][0] + fx * d - fz * w, y: a[2] + (b[2] - a[2]) * k, z: N[0][2] + fz * d + fx * w, w }; };
export const along = p => (p.x - N[0][0]) * fx + (p.z - N[0][2]) * fz, across = p => -(p.x - N[0][0]) * fz + (p.z - N[0][2]) * fx;
let u;
/** Rides a list of steps. Each step: how long to grind, how long to bend the knees before the pop, which way to hop (A, D or none), the flip, the quarter turn (Q or E and for how long) and the direction held for the next grind. */
export const line = steps => ({ g, sk, P, key }) => {
  if (g < 1e-4) u = { n: 0, on: false, k: new Set(), t0: 0 }; const hold = (k, v) => { if (k && v !== u.k.has(k)) { key(k, v); v ? u.k.add(k) : u.k.delete(k); } }, rail = !!sk.rail, a = sk.air; if (rail && !u.on) { u.n++; u.t0 = g; for (const k of [...u.k]) hold(k, false); } u.on = rail;
  const s = steps[u.n - 1], t = g - u.t0; if (rail) { if (!s) return; hold('Space', t > s.ride - s.bend && t < s.ride); hold(s.hop, !!s.hop && t > s.ride - .05); return; }
  if (P.ground) { for (const k of [...u.k]) hold(k, false); return; } if (!u.n) { hold('ArrowUp', a > .1); return; } if (!s) return;
  hold('Space', false); hold(s.hop, false); for (const k of s.dir ?? []) hold(k, a > .03 && a < .12 || a > .5 && !!s.next?.includes(k)); for (const k of s.next ?? []) if (!s.dir?.includes(k)) hold(k, a > .42); hold('ArrowLeft', !!s.dir && a > .05 && a < .1 || !!s.twice && a > .17 && a < .22); hold(s.turn, !!s.turn && a > .08 && a < .08 + s.spin); hold('ArrowUp', !s.out && a > .38);
};
export const start = (d, v, o = {}) => { const R = RAILS[o.rail ?? 'N'], p = at(R, d - v * .26), q = at(R, d), m = at(R, d + 1), yaw = Math.atan2(m.x - p.x, m.z - p.z); return { pos: [p.x, p.z], yaw, speed: v, y: Math.max(q.y + .5, at(R, d - v * .26).y + .12), vy: .9, hour: 16.2, cloud: .25, ...o }; };
export async function scan(F, list, sec = 3.6) { window.SCAN = []; for (const q of list) { const r = await F.dry({ ...start(q.d ?? 44, q.v), pilot: line(q.steps) }, sec, .5); window.SCAN.push([q.tag, r.log.join(' ; ')]); } return window.SCAN; }
const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t)), ss = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const RUN = () => ({ ...start(34, 5.9), pilot: line([{ ride: 1.0, bend: .12, hop: 'KeyD', dir: ['KeyA'], turn: 'KeyQ', spin: .21 }, { ride: 1.05, bend: .04, hop: 'KeyA', dir: ['KeyD'], next: ['KeyS'] }, { ride: .8, bend: .3, dir: ['KeyS', 'KeyA'], twice: true, out: true }]) });
/** Backs down the stairs in front of him, a little to one side, just above the rails. */
export const front = (ahead, side, up, look = .55, fov = 58) => c => { const f = v => typeof v === 'function' ? v(c.g) : v, d = along(c.p), e = c.ease(5), want = d + f(ahead); c.st.d = c.st.d === undefined ? want : c.st.d + (want - c.st.d) * c.ease(20); const q = at(RAILS.N, c.st.d), w = f(side), base = at(RAILS.N, c.st.d); const x = N[0][0] + fx * c.st.d - fz * w, z = N[0][2] + fz * c.st.d + fx * w, y = base.y + f(up); c.st.y = c.st.y === undefined ? y : c.st.y + (y - c.st.y) * c.ease(9); c.cam.position.set(x, c.st.y, z); if (!c.st.a) c.st.a = c.p.clone(); c.st.a.lerp(c.p, c.ease(16)); c.aim(c.st.a.x, c.st.a.y + f(look), c.st.a.z); c.fov(f(fov)); };
S.g_front = () => ({ ...RUN(), from: .15, to: 6.2, cam: front(4.3, .55, .25) });
S.g_low = () => ({ ...RUN(), from: .15, to: 6.2, cam: front(g => mix(3.6, 4.4, g / 4), g => mix(2.6, -.6, ss((g - 2.2) / 2)), -.15, .5, 62) });
S.g_close = () => ({ ...RUN(), from: .15, to: 6.2, cam: front(g => mix(3.35, 3.7, g / 5), g => .5 + .55 * Math.sin(g * .9), g => mix(.05, .3, g / 5), .42, 60) });
