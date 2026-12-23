// The stunts. Positions and jumps were found with scout.js; every one is ridden with the normal keys.
import { slow } from 'http://127.0.0.1:5221/film.js?r4';
import { Bot } from 'http://127.0.0.1:5221/bot.js?r1';
const back = (x, z, yaw, d) => [x - Math.sin(yaw) * d, z - Math.cos(yaw) * d], A = Math.PI, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * cl(t), ss = t => { t = cl(t); return t * t * (3 - 2 * t); };
export const S = {};
const slows = (...L) => g => L.reduce((r, [a, b, k, soft = .12]) => Math.min(r, slow(a, b, k, soft)(g)), 1);
/** Follows the rider: angle around the way ahead (0 in front, PI behind), distance, height, look height, field of view. Each may be a function of game time. */
const f = v => typeof v === 'function' ? v : () => v, ride = (ang, dist, up, look = .7, fov = 60) => { const [a, d, u, l, v] = [ang, dist, up, look, fov].map(f); return c => { const w = c.yaw + a(c.g), r = d(c.g); c.cam.position.set(c.p.x + Math.sin(w) * r, c.p.y + u(c.g), c.p.z + Math.cos(w) * r); c.aim(c.p.x, c.p.y + l(c.g), c.p.z); c.fov(v(c.g)); }; };
/** Stays at the same offset in the world, so that what is behind the rider stays there. */
const beside = (dx, up, dz, look = .7, fov = 60) => { const [x, u, z, l, v] = [dx, up, dz, look, fov].map(f); return c => { c.cam.position.set(c.p.x + x(c.g), c.p.y + u(c.g), c.p.z + z(c.g)); c.aim(c.p.x, c.p.y + l(c.g), c.p.z); c.fov(v(c.g)); }; };
/** Stands still and turns after the rider. */
const stand = (x, y, z, look = .7, fov = 60, lag = 14) => { const [l, v] = [look, fov].map(f); return c => { c.cam.position.set(x, y, z); const e = c.ease(lag); if (!c.st.a) c.st.a = c.p.clone(); c.st.a.lerp(c.p, e); c.aim(c.st.a.x, c.st.a.y + l(c.g), c.st.a.z); c.fov(v(c.g)); }; };

// 1 ---- Red Square, low sun: a 360 flip over the camera
const RS = { pos: [-318, 226], yaw: A / 2, speed: 8, up: 2, hour: 18.9, cloud: .25, moves: [[.25, 'Space', .4], [.7, 'KeyS', .09], [.7, 'KeyA', .09], [.72, 'ArrowLeft', .05], [.84, 'ArrowLeft', .05]] };
S.open = { ...RS, from: .1, to: 1.75, rate: slows([.76, 1.2, .2, .06]), cam(c) { const x = -318 + 8 * .95; c.cam.position.set(x + 1.3, c.ground(x, 226) + .16, 226.5); c.aim(mix(-314, c.p.x, (c.g - .3) / .3), c.p.y + mix(.25, .5, c.g), c.p.z); c.fov(mix(70, 54, (c.g - .5) / .3)); } };

// 2 ---- library handrail: Darkslide, 540 Flip out
const HY = -1.74, HR = { pos: back(-236.3, 238.2, HY, 3.3), yaw: HY, speed: 7, up: 6, hot: true, hour: 17.6, cloud: .2, moves: [[0, 'KeyA', .05], [0, 'Space', .12], [.14, 'KeyD', .3], [.28, 'ArrowUp', .25], [.55, 'Space', .3], [.72, 'KeyS', .06], [.84, 'KeyW', .3], [.9, 'ArrowLeft', .06]] };
S.rail = { ...HR, from: .1, to: 1.95, rate: slows([.4, .75, .5], [.95, 1.45, .28]), cam: stand(-244.6, 48.25, 232.4, g => mix(.5, .7, g), g => mix(40, 52, (g - .3) / 1.2), 22) };

// 3 ---- three benches in the Quad
const QY = 2.35, Q1 = [-172.71, 88.05]; let q;
const QUAD = { pos: back(...Q1, QY, 5.4), yaw: QY, speed: 13.4, y: 51.95, vy: 4.4, hour: 15.6, cloud: .2, pilot({ g, sk, P, key }) {
  if (g < 1e-4) q = { n: 0, on: false, k: new Set() }; const hold = (k, v) => { if (k && v !== q.k.has(k)) { key(k, v); v ? q.k.add(k) : q.k.delete(k); } }, rail = !!sk.rail, a = sk.air; if (rail && !q.on) q.n++; q.on = rail;
  if (rail) { for (const k of ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyS', 'KeyA', 'KeyD']) hold(k, false); hold('Space', sk.rail.t < .075); return; } if (P.ground) { for (const k of [...q.k]) hold(k, false); return; }
  const flip = [null, ['KeyD'], ['KeyA', 'KeyS'], ['KeyA', 'KeyW']][q.n], twice = q.n === 2; if (flip) { for (const k of flip) hold(k, a > .05 && a < .16); hold('ArrowLeft', a > .09 && a < .13 || twice && a > .2 && a < .24); }
  if (q.n < 3) { hold('Space', q.n > 0 && a > .5); hold('ArrowUp', a > (q.n ? .5 : .1)); hold(['KeyW', 'KeyS', 'KeyW'][q.n], a > (q.n ? .45 : .1)); }
} };
S.quad = { ...QUAD, from: 0, to: 3.0, rate: slows([.95, 1.3, .5], [1.95, 2.3, .4]), cam(c) { const a = c.yaw + mix(.8, 1.7, c.g / 3.2), d = mix(3.9, 3.1, c.g / 3); c.cam.position.set(c.p.x + Math.sin(a) * d, 52.2, c.p.z + Math.cos(a) * d); const e = c.ease(12); c.st.y = c.st.y === undefined ? c.p.y : mix(c.st.y, c.p.y, e); c.aim(c.p.x, c.st.y + .75, c.p.z); c.fov(58); } };

// 4 ---- U Village, roof to roof
const UV = { pos: back(413.5, -470.5, 1.374, 13.3 * .44), yaw: 1.374, speed: 13.3, up: 14, hot: true, hour: 18.0, cloud: .25, moves: [[0, 'Space', .435], [.08, 'KeyW', .05], [.2, 'KeyW', .05], [.62, 'KeyW', .12], [.62, 'KeyD', .1], [.66, 'ArrowRight', .9]] };
S.uv_side = { ...UV, from: .15, to: 2.35, rate: slows([.85, 1.45, .3, .16]), cam: ride(g => -1.15 - g * .3, g => mix(4.6, 3.7, g), g => mix(.4, 1.7, g / 2), .75, 64) };
S.uv_under = { ...UV, from: .55, to: 1.9, rate: slows([.85, 1.35, .4]), cam: stand(424.4, 9.0, -472.6, .5, 40, 40) };

// 5 ---- around Drumheller Fountain
const FA = -2.35, FR = 30.9, FX = [-161 + Math.cos(FA) * FR, 464.3 + Math.sin(FA) * FR], FY = Math.atan2(-Math.sin(FA), Math.cos(FA)), FO = { pos: back(...FX, FY, 3.4), yaw: FY, speed: 10.5, up: 3, hot: true, hour: 18.4, cloud: .22, moves: [[0, 'KeyS', .05], [0, 'Space', .1], [.14, 'KeyW', .3], [.17, 'ArrowUp', .3], [1.6, 'Space', .4], [2.05, 'KeyS', .09], [2.05, 'KeyA', .09], [2.07, 'ArrowLeft', .05], [2.2, 'ArrowLeft', .05]] };
S.fount = { ...FO, lens: 5, from: .66, to: 3.0, rate: slows([.25, .7, .5], [2.08, 2.6, .3]), cam: beside(g => mix(-2.5, -1.7, g / 2.5), g => mix(.25, .6, g / 2), g => mix(-3.3, -2.8, g / 2.5), .78, 58) };

// 6 ---- the viaduct rail, sixteen metres up
const VI = { pos: [321, -359.47], up: 18, yaw: -A / 2, speed: 11.5, hot: true, go: true, hour: 15.2, cloud: .2, moves: [[.25, 'Space', .3], [.72, 'KeyS', .3], [.75, 'ArrowUp', .4], [2.3, 'Space', .4], [2.72, 'KeyA', .1], [2.72, 'KeyW', .1], [2.76, 'ArrowLeft', .05], [2.88, 'ArrowLeft', .05]] };
S.via = { ...VI, from: .45, to: 3.75, rate: slows([.8, 1.2, .5], [2.8, 3.2, .35]), cam: ride(g => -.75 - g * .33, g => mix(4.6, 3.7, g / 3), g => mix(3.4, 2.5, g / 3), .2, 70) };

// 7 ---- across the Ave
const AVE = { pos: back(-558.5, -437.5, 4.32, 13.3 * .44), yaw: 4.32, speed: 13.3, up: 36, hot: true, hour: 18.3, cloud: .35, moves: [[0, 'Space', .435], [.08, 'KeyW', .05], [.2, 'KeyW', .05], [.62, 'KeyA', .1], [.62, 'KeyS', .1], [.66, 'ArrowLeft', .05], [.78, 'ArrowLeft', .05], [1.3, 'KeyA', .1], [1.32, 'KeyS', .1], [1.36, 'ArrowRight', .06], [1.5, 'ArrowRight', .5]] };
S.ave_side = { ...AVE, from: .1, to: 2.95, rate: slows([.7, 1.2, .35, .16], [1.5, 1.85, .5]), cam: ride(g => -2.45 - g * .22, g => mix(5, 4.2, g / 2), g => mix(1.7, 2.8, g / 2), .2, 78) };
S.ave_street = { ...AVE, from: .5, to: 2.45, rate: slows([.95, 1.5, .5]), cam: stand(-572.6, 63.6, -417, 0, g => mix(25, 30, g / 2), 40) };

// 8 ---- a wall ride by night
const [WX, WZ, NX, NZ, TX, TZ] = [-266.9, 285.3, .167, -.986, -.986, -.167], WA = .24, WD = [TX * Math.cos(WA) - NX * Math.sin(WA), TZ * Math.cos(WA) - NZ * Math.sin(WA)], WALL = { pos: [WX + TX * 4 + NX * 1.8, WZ + TZ * 4 + NZ * 1.8], yaw: Math.atan2(...WD), speed: 8, up: 2, hot: true, hour: 19.7, cloud: .15, moves: [[0, 'Space', .25], [.4, 'ArrowUp', .3], [1.25, 'Space', .1], [1.38, 'KeyD', .1], [1.38, 'KeyS', .1], [1.42, 'ArrowLeft', .05], [1.54, 'ArrowLeft', .05]] };
S.wall = { ...WALL, from: .1, to: 2.7, rate: slows([.5, .8, .6], [1.45, 1.9, .3]), cam: ride(g => -.5 - g * .38, g => mix(3.9, 3.3, g), g => mix(-.1, -.5, g), g => mix(.6, .75, g), 72) };

// 9 ---- Husky Stadium: off the upper deck
const ST = { pos: [307, 849 + 70.2], y: 28.05 + 7.7 * .764 + .05, vy: -9, yaw: A, speed: 13.3, hot: true, hour: 18.4, cloud: .3, moves: [[0, 'Space', .45], [.08, 'KeyW', .05], [.2, 'KeyW', .05], [.95, 'KeyW', .06], [1.05, 'KeyS', .2], [1.1, 'ArrowRight', .7]] };
// the same jump from the sunny stand, looking west, so that no university logo is in the picture
const ST2 = { ...ST, pos: [307, 849 - 71.2], y: 27.54 + 7.7 * .764 + .05, yaw: 0, hour: 15.4, cloud: .22 };
S.stad_deck = { ...ST2, from: 0, to: 1.75, rate: slows([.62, 1.6, .5, .15]), cam: ride(g => 2.0 - g * .3, g => mix(4.3, 3.7, g), g => mix(2.9, 1.5, (g - .3) / .7), g => mix(.5, .3, g), 64) };
S.stad_west = { ...ST2, from: 1.05, to: 2.62, rate: slows([1.15, 2.0, .38, .1]), cam: ride(g => .95 + (g - 1.1) * .32, g => mix(3.9, 4.6, (g - 1.1) / 1.4), g => mix(-1.0, .5, (g - 1.1) / 1.2), .7, 62) };
S.stad_back = { ...ST, from: 0, to: 1.75, rate: slows([.75, 1.75, .45, .2]), cam(c) { c.cam.position.set(c.p.x + 1.4, c.p.y + mix(4.1, 2.0, (c.g - .35) / .55), c.p.z + mix(3.9, 4.3, c.g)); c.aim(c.p.x - .4, c.p.y - .5 - c.g * .9, c.p.z - 5); c.fov(76); } };
S.stad_side = { ...ST, from: 1.1, to: 2.52, rate: slows([1.15, 2.0, .38, .1]), cam: ride(g => 1.15 + (g - 1.1) * .45, g => mix(4.0, 4.8, (g - 1.1) / 1.4), g => mix(1.0, .6, (g - 1.1) / 1.2), .7, 66) };

// 10 --- off the library into Red Square: Christ Air, The 900
const LIB = { pos: [-219.4, 234], y: 79.2, vy: 6.5, yaw: 4.712, speed: 12, hot: true, hour: 18.2, cloud: .3, moves: [[.06, 'KeyS', .3], [.06, 'KeyD', .3], [.1, 'ArrowRight', .06], [.24, 'ArrowRight', .6], [1.1, 'KeyD', .06], [1.24, 'KeyS', .3], [1.3, 'ArrowRight', .3]] };
S.lib_top = { ...LIB, from: 0, to: 1.05, rate: slows([.3, .95, .35, .12]), cam: ride(g => 1.0 + g * .5, 4.6, g => mix(-.5, 1.6, g), .6, 72) };
S.lib_wide = { ...LIB, from: .5, to: 2.0, rate: slows([.55, 1.2, .6]), cam: stand(-268, 48.4, 229.5, -2.5, g => mix(27, 36, (g - .5) / 1.5), 40) };
S.lib_drone = { ...LIB, from: 1.2, to: 2.5, rate: slows([1.4, 2.2, .45, .15]), cam: ride(g => 2.6 - g * .4, 4.6, 2.6, .2, 80) };
const END = { ...LIB, hour: 18.75, cloud: .28, moves: [...LIB.moves, [3.55, 'Space', .3], [3.95, 'ArrowLeft', .05]] };
S.lib_land = { ...END, from: 2.22, to: 5.6, rate: slows([2.55, 2.85, .3, .1]), cam: stand(-255.2, 47.95, 235.6, g => mix(.7, 1.1, (g - 3) / 1.5), g => mix(78, 46, (g - 3.2) / 1.8), 40) };

// ======================== the full-speed cut
const key = (code, d) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })), full = (o, from, to, more = {}) => ({ ...o, rate: undefined, from, to, ...more });
/** A run of flips linked by manuals. list: [keys held, taps of the flip key, or a grab], one per jump. */
const line = (list, { first = .3, manual = .6, crouch = .42 } = {}) => { let b, n, st, man; return ({ g, sk, P, r }) => {
  if (g < 1e-4) { b = new Bot(key); n = 0; st = 'roll'; man = 0; } b.begin({ g, sk, P, r }); if (!r) return; const jump = () => { const [ks, taps, grab] = list[n]; for (const k of ks) b.tap(k, .09, .05); for (let i = 0; i < taps; i++) b.tap(grab ? 'ArrowRight' : 'ArrowLeft', grab && i === taps - 1 ? .5 : .05, .08 + i * .13); n++; if (n < list.length) { b.tap('KeyW', .06, .8); b.tap('KeyS', .06, .92); } st = 'air'; };
  if (st === 'roll' && g > first) { b.hold('Space', true); if (g > first + crouch) { b.hold('Space', false); jump(); } } else if (st === 'air' && sk.man) { st = 'man'; man = g; } else if (st === 'man') { if (g - man > manual - crouch) b.hold('Space', true); if (g - man > manual) { b.hold('Space', false); jump(); } }
}; };
/** Around the rider in one slow sweep. */
const sweep = (a0, a1, d0, d1, u0, u1, T, look = .75, fov = 62) => ride(g => a0 + (a1 - a0) * ss(g / T), g => mix(d0, d1, g / T), g => mix(u0, u1, g / T), look, fov);

S.f_open = full(RS, .02, 2.6, { cam(c) { const x = -318 + 8 * .95; c.cam.position.set(x + 1.3, c.ground(x, 226) + .16, 226.5); const e = c.ease(30); if (!c.st.a) c.st.a = c.p.clone(); c.st.a.lerp(c.p, e); c.aim(c.g < .5 ? mix(-314, c.p.x, (c.g - .3) / .2) : c.st.a.x, c.st.a.y + mix(.25, .5, c.g), c.st.a.z); c.fov(mix(72, 58, (c.g - .5) / .3)); } });
S.f_rail = full(S.rail, .02, 2.6);
S.f_line = { pos: [-320, 208], yaw: 1.2, speed: 8.6, up: 2, hour: 17.0, cloud: .2, pilot: line([[['KeyS', 'KeyA'], 2], [['KeyW', 'KeyA'], 1], [['KeyS', 'KeyD'], 2], [['KeyD'], 3]]), from: .15, to: 6.4, cam: sweep(2.95, 1.75, 4.3, 3.3, 1.45, .6, 5.6, .75, 60) };
S.f_quad = full(S.quad, 0, 3.75);
S.f_wall = full(S.wall, .1, 2.65);
S.f_uv = full(S.uv_side, .12, 2.55);
S.f_fount = full(FO, .8, 3.5, { lens: 5, cam: beside(-2.0, g => mix(.35, .6, g / 3), -3.1, .78, 58) });
S.f_via = full(S.via, 1.15, 3.75);
S.f_ave = full(S.ave_side, .15, 2.75);
/** Over the whole library staircase. */
const STY = -1.735; S.f_stairs = { pos: back(-235.9, 235.75, STY, 4.4), yaw: STY, speed: 9.2, up: 6, hour: 16.4, cloud: .2, moves: [[.02, 'Space', .43], [.52, 'KeyW', .09], [.52, 'KeyA', .09], [.54, 'ArrowLeft', .05], [.67, 'ArrowLeft', .05], [1.18, 'KeyA', .08], [1.2, 'ArrowRight', .32]], from: .05, to: 2.6, cam: stand(-243.8, 47.9, 237.6, .55, g => mix(44, 72, (g - .4) / .7), 30) };
/** Down the whole upper deck of the stadium from the top, then off it. */
const DK = 88; const STD = { pos: [307, 849 - DK], y: 27.54 + (DK - 63.5) * .764 + .05, vy: -6, yaw: 0, speed: 9.4, go: true, hot: true, hour: 15.4, cloud: .22 };
S.f_deck = { ...STD, moves: [[1.97, 'Space', .455], [2.02, 'KeyW', .05], [2.16, 'KeyW', .05], [2.94, 'KeyW', .06], [3.04, 'KeyS', .2], [3.09, 'ArrowRight', .7]], from: .02, to: 6.1, rate: slows([3.14, 3.92, .42, .12]), cam: ride(g => 1.8 - ss((g - 1.4) / 1.9) * .8, g => mix(3.6, 4.2, (g - 1) / 2), g => g < 1.2 ? 2.9 : mix(2.9, .5, (g - 1.2) / 2.1), g => mix(.5, .7, g / 2.4), 66) };
/** Over a row of parked cars at U Village. */
S.f_cars = { pos: back(525.4, -576, 4.712, 3.3 + 13.3 * .44), yaw: 4.712, speed: 13.3, up: 3, hot: true, hour: 15.2, cloud: .22, moves: [[0, 'Space', .435], [.08, 'KeyW', .05], [.2, 'KeyW', .05], [.56, 'KeyS', .1], [.56, 'KeyD', .1], [.58, 'ArrowRight', .62]], from: .05, to: 2.5, cam(c) { const a = c.yaw + 1.15 + c.g * .25, d = mix(5.0, 4.4, c.g / 1.5), x = c.p.x + Math.sin(a) * d, z = c.p.z + Math.cos(a) * d; c.cam.position.set(x, c.ground(x, z) + mix(.55, 1.0, c.g / 2), z); c.aim(c.p.x, c.p.y + .45, c.p.z); c.fov(68); } };

/** The finale: along the library roof, a boneless over the gable, Christ Air, The 900 down into Red Square, and off into the evening. */
const LB = { pos: [-204.3, 224], yaw: 4.712, speed: 13.4, up: 34, hot: true, hour: 18.35, cloud: .28, moves: [[0, 'Space', .435], [.08, 'KeyW', .05], [.2, 'KeyW', .05], [.54, 'KeyS', .1], [.54, 'KeyD', .1], [.58, 'ArrowRight', .06], [.72, 'ArrowRight', .75], [1.74, 'KeyD', .06], [1.86, 'KeyS', .3], [1.96, 'ArrowRight', .3], [3.87, 'Space', .43], [4.35, 'KeyS', .09], [4.35, 'KeyA', .09], [4.37, 'ArrowLeft', .05], [4.49, 'ArrowLeft', .05], [5.45, 'Space', .43], [5.93, 'KeyW', .09], [5.93, 'KeyA', .09], [5.95, 'ArrowLeft', .05]] };
S.f_lib_a = { ...LB, from: 0, to: 2.0, cam: ride(g => 2.45 - ss(g / 1.9) * .85, g => mix(5.4, 4.6, g / 1.8), g => mix(2.1, 1.5, g / 1.8), g => mix(.6, .3, g / 1.8), 70) };
S.f_lib_b = { ...LB, from: 1.8, to: 3.36, rate: slows([2.0, 2.9, .395, .1]), cam: ride(g => 2.3 - (g - 1.8) * .5, 4.4, g => mix(2.6, 1.5, g - 1.8), .25, 78) };
S.f_land = { ...LB, from: 3.05, to: 6.2, cam: stand(-252.6, 47.95, 221.5, g => mix(.6, .8, (g - 3.1) / 2), g => mix(58, 76, (g - 3.2) / 1.0), 40) };
S.f_out = { ...LB, from: 4.6, to: 10.6, cam: ride(g => A - .35 + (g - 4.6) * .1, g => mix(4.2, 6.4, (g - 4.6) / 5), g => mix(1.0, 1.7, (g - 4.6) / 4.5), .7, 56) };
