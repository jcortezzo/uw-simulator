// The stunts. Positions and jumps were found with scout.js; every one is ridden with the normal keys.
import { slow } from 'http://127.0.0.1:5221/film.js?5';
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
