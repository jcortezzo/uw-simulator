// The takes for the real songs: the same stunts, filmed a little longer so that a cut can fall on any song's beat.
import { S as A } from 'http://127.0.0.1:5221/shots2.js?10';
import { S as G3 } from 'http://127.0.0.1:5221/shots3.js?5';
export const S = {}, HERO = { shape: 'm1', outfit: 1, tint: '#7d55d6', pant: '#5b7ba8', hair: 1, hairTint: '#3a2e29', skin: 2, h: 1 };
const more = (o, sec, from = o.from ?? 0) => ({ ...o, from, to: from + sec });
for (const [n, sec, from] of [['f_open', 3.0], ['f_rail', 3.0, 3 / 60], ['f_line', 7.3], ['f_quad', 4.5], ['f_cars', 3.0], ['f_wall', 3.0], ['f_uv', 3.0], ['f_fount', 3.0], ['f_via', 3.0], ['f_ave', 3.0], ['f_lib_a', 2.35], ['f_land', 3.4], ['f_out', 6.4]]) S[n] = more(A[n], sec, from);
S.f_deck = { ...A.f_deck, to: 6.6 }; S.f_lib_b = { ...A.f_lib_b, to: 3.6 };
S.f_two = () => ({ ...G3.g_close(), from: 1 / 60, to: 6.75 });
// U Village roof to roof with a longer run-up: there is a ledge soon after the landing
{ const o = A.f_uv, late = .24, v = 13.3; S.f_uv = { ...o, pos: [o.pos[0] - Math.sin(o.yaw) * v * late, o.pos[1] - Math.cos(o.yaw) * v * late], speed: v + .12, moves: o.moves.map(([t, k, d]) => [t + late, k, d]), cam: c => o.cam({ ...c, g: Math.max(0, c.g - late * .8), aim: c.aim, fov: c.fov, ease: c.ease }), from: .05, to: 2.62 }; }
/** The library drop for a song: the first camera for a seconds, then the second one, slowed so that the wheels touch down b seconds after the cut. land: game time of the landing. */
export function lib(a, b, land = 3.317) { const lo = 2.0, hi = 2.9, soft = .1; let k0 = .15, k1 = 1; const sm = (x, e0, e1) => { const q = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return q * q * (3 - 2 * q); }, rate = k => g => 1 + (k - 1) * sm(g, lo - soft, lo) * (1 - sm(g, hi, hi + soft)), secs = k => { let g = a, n = 0; const r = rate(k); while (g < land) { g += r(g) / 60; n++; } return n / 60; }; for (let i = 0; i < 40; i++) { const m = (k0 + k1) / 2; secs(m) > b ? k0 = m : k1 = m; } const k = (k0 + k1) / 2; return { k, a: { ...A.f_lib_a, from: 0, to: a + .1 }, b: { ...A.f_lib_b, from: a, to: 3.7, rate: rate(k) } }; }
