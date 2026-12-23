// Skateboard tricks: which trick a key does, the points, the balance, finding rails, and the packet other players read.
import { ACROSS, Balance, Combo, FLIPS, FULL, GRAB, GRABS, GRINDS, ORIGINAL, Pump, SPECIAL, TURNS, Taps, dirOf, pick, pickGrind, spun, type Dir } from '../src/vehicles/tricks';
import { follow, nearest, onward } from '../src/vehicles/rails';
import { RAIL } from '../src/world/types';
import { SIZE, pack, unpack, type State } from '../src/net/proto';
import { ACTIONS, DEFAULT_KEYS, TRICKS, clash, mine, type Action } from '../src/core/input';
// @ts-ignore plain JavaScript
import { cleanState } from '../server/validate.js';
// @ts-ignore plain JavaScript
import { Referee } from '../server/move.js';
const ok = (c: unknown, m: string) => { if (!c) throw new Error(m); }, near = (a: number, b: number, m: string, e = .02) => ok(Math.abs(a - b) <= e, `${m}: ${a}, expected ${b}`);
const ALL: Dir[] = ['n', 'u', 'd', 'l', 'r', 'ul', 'ur', 'dl', 'dr'];

export function everyDirectionHasItsTricks() {
  const seen = new Map<string, number>(), name = (n: string, k: number) => { ok(!seen.has(n) || seen.get(n) === k, `two tricks are called ${n}`); seen.set(n, k); };
  for (const d of ALL) { for (const t of pick('kick', d, '', false)) { ok(t.k > 0 && t.k < GRAB && TURNS[t.k] && t.t > 0, `${t.n} has no move`); name(t.n, t.k); } for (const t of pick('grab', d, '', false)) { ok(t.k >= GRAB && t.k < 32, `${t.n} does not fit in the packet`); name(t.n, t.k); } ok(GRINDS[d], `nothing to grind with ${d}`); }
  for (const n of ['Kickflip', 'Heelflip', 'Impossible', 'Pop Shove-It', 'Indy', 'Melon', 'Benihana']) ok(seen.has(n), `${n} is missing`); return seen.size + Object.keys(GRINDS).length + ACROSS.length;
}
export function directionsPickTheTrick() {
  ok(dirOf(0, 0) === 'n' && dirOf(-1, 0) === 'l' && dirOf(.7, .7) === 'ur' && dirOf(.2, -1) === 'd', 'direction read wrong');
  ok(pick('kick', 'u', '', false)[0].n === 'Impossible', 'W and flip'); ok(pick('grab', 'l', '', false)[0].n === 'Melon', 'A and grab'); ok(pickGrind('dr', '', false).n === 'Smith', 'S D and grind');
  ok(pick('kick', 'u', 'uu', false)[0].n === 'Sal Flip', 'W twice'); ok(pick('grab', 'u', 'uu', false)[0].n === 'Nosegrab', 'W twice has no grab of its own'); ok(pick('kick', 'd', 'uu', false)[0].n === 'Pop Shove-It', 'an old double tap still counts');
}
export function specialsNeedAFullMeter() {
  for (const key of ['kick', 'grab'] as const) for (const [w, t] of Object.entries(SPECIAL[key])) { const d = w[1] as Dir; ok(pick(key, d, w, true)[0] === t, `${t.n} does not start`); ok(pick(key, d, w, false)[0] !== t, `${t.n} came for free`); ok(pick(key, 'ul', w, true)[0] !== t, `${t.n} started on a diagonal`); }
  for (const [w, g] of Object.entries(SPECIAL.grind)) ok(pickGrind(w[1] as Dir, w, true) === g && pickGrind(w[1] as Dir, w, false) !== g, `${g.n} is wrong`);
}
export function tapsAreRememberedBriefly() {
  const t = new Taps(); ok(t.read(0, 1, 1) === 'u' && t.read(0, 1, 1.02) === '' && t.read(0, 0, 1.1) === '' && t.read(0, -1, 1.2) === 'd', 'taps read wrong'); ok(t.two(1.25) === 'ud', 'W S not seen'); ok(t.two(3) === '', 'W S never forgotten'); ok(t.since('u', .5) === 1 && t.since('u', 1.1) === 0, 'count of taps');
}
export function runsMultiplyAndBailsLoseThem() {
  const c = new Combo(); c.add('Kickflip', 100); c.add('50-50', 100); c.hold(200); ok(c.mult === 2 && c.total === 800, `two tricks came to ${c.total}`); c.turn(2, 'BS 360', 0); ok(c.items[0].n === 'BS 360 Kickflip' && c.mult === 3 && c.total === 1500, `with a 360 it came to ${c.total}`);
  const b = c.bank(); ok(b.total === 1500 && b.record && c.score === 1500 && !c.on, 'banked wrong'); near(c.special, 1500 / FULL, 'special meter'); c.add('Heelflip', 100); c.drop(); ok(c.score === 1500 && !c.on && c.special === 0, 'a fall kept the run or took the score');
}
export function biggerVersionsReplaceTheTrick() { const c = new Combo(); c.add('Kickflip', 100); c.swap('Double Kickflip', 500); ok(c.items.length === 1 && c.total === 500, 'the kickflip still counts'); c.bank(); c.add('Kickflip', 100); ok(c.total === 100, 'the kickflip that became a double wore out'); }
export function repeatsWearOut() {
  const c = new Combo(), worth = () => { const b = c.base; c.add('Kickflip', 100); return c.base - b; }; ok([worth(), worth(), worth(), worth(), worth(), worth()].join() === '100,75,50,25,10,10', 'repeats are worth the wrong amount'); c.bank(); for (let i = 0; i < 6; i++) { c.add('Trick ' + i, 1); c.bank(); } ok(worth() === 100, 'other tricks do not win it back');
}
export function specialMeterFillsAndRunsOut() { const c = new Combo(); c.add('Big', FULL); c.bank(); ok(c.hot && c.special === 1, 'did not fill'); c.add('Hold', 1); c.tick(20); ok(c.special === 1, 'ran down during a run'); c.bank(); for (let i = 0; i < 40; i++) c.tick(1); ok(!c.hot && c.special === 0, 'never ran out'); }
export function spinsAreCountedInHalves() { ok(spun(0, false).half === 0 && spun(2.1, false).half === 0, 'a little turn counted'); ok(spun(Math.PI, false).label === 'FS 180' && spun(-Math.PI, false).label === 'BS 180' && spun(Math.PI, true).label === 'BS 180', 'frontside and backside'); ok(spun(6, false).label === 'FS 360' && spun(-5 * Math.PI, false).half === 5, 'bigger spins'); }
export function balanceTipsAloneAndCanBeHeld() {
  let soon = 99, late = 0; for (let s = 0; s < 40; s++) { const b = new Balance(); b.start((s / 39 - .5) * .24, s * .16); let t = 0; while (b.step(1 / 60, 0) && t < 30) t += 1 / 60; soon = Math.min(soon, t); late = Math.max(late, t); const h = new Balance(); h.start((s / 39 - .5) * .24, s * .16); for (t = 0; t < 12; t += 1 / 60) ok(h.step(1 / 60, Math.abs(h.p) > .1 ? -Math.sign(h.p) : 0), `fell after ${t.toFixed(1)} s although balancing`); }
  ok(soon > 1 && late < 12, `falls after ${soon.toFixed(1)} to ${late.toFixed(1)} s with no hands`); return `${soon.toFixed(1)} to ${late.toFixed(1)} s`;
}
/** Rolls for sec seconds, losing speed as the board does, with the key at x(t). */
const roll = (sec: number, speed: number, x: (t: number) => number) => { const p = new Pump(); for (let t = 0; t < sec; t += 1 / 60) speed = (speed + p.step(1 / 60, x(t), speed)) * Math.exp(-.08 / 60); return speed; }, swing = (beat: number) => (t: number) => Math.floor(t / beat) % 2 ? 1 : -1;
export function pumpingNeedsARhythm() {
  const good = roll(8, 6.8, swing(.5)), top = roll(40, 6.8, swing(.5)), slow = roll(5, 2, swing(.5)), none = roll(8, 6.8, () => 0); ok(good > 11.5 && good < 13.5, `8 s of pumping gave ${good.toFixed(1)} m/s`); ok(top < 14, `pumping never stops gaining: ${top.toFixed(1)}`); ok(slow > 6, 'cannot get going from a slow roll');
  near(roll(8, 6.8, swing(.1)), none, 'mashing', .01); near(roll(8, 6.8, swing(1.3)), none, 'slow turns', .01); near(roll(8, 6.8, () => 1), none, 'one long turn', .01); ok(roll(1.5, 6.8, t => t < .4 ? -1 : t < .9 ? 1 : 0) - roll(1.5, 6.8, () => 0) < .5, 'steering around someone is a pump'); return `${good.toFixed(1)} m/s after 8 s, ${top.toFixed(1)} at most`;
}

const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, k: number = RAIL.metal) => [ax, ay, az, bx, by, bz, k];
export function railsAreCaughtFromTheAir() {
  const L = [line(0, 1, 0, 0, 1, 10)], at = (x: number, y: number, z: number, fx = 0, fz = 1) => nearest(L, x, y, z, fx, fz, true); const q = at(.4, 1.2, 3)!; ok(q && q.dir === 1, 'missed'); near(q.s, 3, 'place on the rail'); ok(at(.4, 1.2, 3, 0, -1)!.dir === -1, 'wrong way along');
  ok(!at(1.2, 1.2, 3), 'caught from too far'); ok(!at(.3, .3, 3), 'caught from far below'); ok(!at(.3, 2.2, 3), 'caught from high above'); ok(!at(.3, 1.1, 3, 1, 0), 'caught while crossing it');
  const both = [...L, line(.5, .14, 0, .5, .14, 10, RAIL.kerb)]; ok(nearest(both, .45, .2, 3, 0, 1, true)!.L === both[1], 'missed the kerb'); ok(!nearest(both, .45, .2, 3, 0, 1, false), 'a kerb caught a board on its way up'); ok(nearest(both, .3, .8, 3, 0, 1, true)!.L === L[0], 'took the kerb over the rail');
}
export function railsCarryOnRoundCorners() {
  const n = 48, R = 30, ring: number[] = []; for (let i = 0; i < n; i++) ring.push(...[i, i + 1].flatMap(k => [Math.cos(k / n * Math.PI * 2) * R, .5, Math.sin(k / n * Math.PI * 2) * R]), RAIL.stone);
  for (const dir of [1, -1] as const) { let q = { L: ring as ArrayLike<number>, i: 0, s: 1, len: Math.hypot(ring[3] - ring[0], ring[5] - ring[2]), dir }; const pieces = new Set<number>(); for (let d = 0; d < 2 * Math.PI * R; d += .15) { const o = follow(() => [ring], q, .15); ok(o, `fell off a ring after ${d.toFixed(0)} m`); q = o as typeof q; pieces.add(q.i); } ok(pieces.size === n, `only ${pieces.size} of ${n} pieces`); }
  const corner = [...line(0, 1, 0, 0, 1, 4), ...line(0, 1, 4, 4, 1, 4), ...line(0, 1.3, 4.1, .4, 1.2, 9)], end = { L: corner, i: 0, s: 4, len: 4, dir: 1 as const }; ok(onward([corner], end)?.i === 14, 'turned a square corner'); const alone = line(0, 1, 0, 0, 1, 4); ok(!follow(() => [alone], { L: alone, i: 0, s: 3.9, len: 4, dir: 1 }, .5), 'went on past the end');
}

const base: State = { t: 1000, x: 1, y: 2, z: 3, yaw: .5, clip: 'Idle_Loop', rate: 1, mode: 'board', ground: false, talk: false, busy: false, away: false, drift: false, flip: 0, lean: .1, push: 0, trick: 1.5, pitch: -.2, wall: 0, wn: 0, wd: 0, body: false };
export function othersSeeEveryTrick() {
  const ref = new Referee(null); ref.check(Buffer.from(pack({ ...base, tk: 0 })), 1000);
  for (let tk = 0; tk < 32; tk++) for (const goofy of [false, true]) for (const gear of [false, true]) { const b = pack({ ...base, tk, goofy, gear }), s = unpack(new DataView(b), 0, 1000); ok(b.byteLength === SIZE && s.tk === tk && s.goofy === goofy && !s.body, `trick ${tk} arrived as ${s.tk}`); near(s.trick, 1.5, 'how far through'); ok(cleanState(Buffer.from(b)), 'the server refused it'); ok((new Uint8Array(b)[25] & 2) === (gear ? 2 : 0), `trick ${tk} looks like flying gear to the server`); if (!gear) ok(ref.check(Buffer.from(b), 1100), 'the server sent the rider back'); }
}
/** The four flips from before all the others are still on their old keys, and riding along takes no key away from the rest of the game. */
export function theOldKeysStillWork() {
  const K = DEFAULT_KEYS, names = ORIGINAL.map(L => L.map(t => t.n).join(', ')).join(' | '), old: Action[] = ['use', 'sab', 'sense', 'sprint', 'jump', 'fwd', 'back', 'left', 'right', 'ride', 'phone', 'map', 'photo', 'cancel']; ok(names === 'Kickflip | 360 Flip | Heelflip | Pop Shove-It', `the old keys do ${names}`);
  for (const a of old) { ok(mine(a, K, 0) && mine(a, K, 1), `${a} does nothing while the board rolls`); ok(mine(a, K, 2) === (a !== 'phone'), `${a} in the middle of a trick`); }
  for (const t of TRICKS) ok(!mine(t, K, 0) && mine(t, K, 2), `${t} at the wrong moment`); ok(!mine('grind', K, 1), 'the phone and a grind at once');
  const own = { ...K, kick: K.use }; ok(mine('use', own, 1) && !mine('kick', own, 1) && !mine('use', own, 2) && mine('kick', own, 2), 'a trick that the player put on the interact key'); return old.length;
}
/** Tricks share keys with other actions on purpose, but never with one that a rider needs at the same moment. */
export function keysThatClashDiffer() {
  const K = Object.keys(ACTIONS) as Action[], riding: Action[] = ['fwd', 'back', 'left', 'right', 'sprint', 'jump', 'ride', 'cam', 'cancel']; for (const a of K) for (const b of K) ok(a >= b || DEFAULT_KEYS[a] !== DEFAULT_KEYS[b] || !clash(a, b), `${a} and ${b} are both on ${DEFAULT_KEYS[a]}`);
  for (const t of TRICKS) for (const r of riding) ok(DEFAULT_KEYS[t] !== DEFAULT_KEYS[r], `${t} is on the key for ${r}`); ok(clash('kick', 'grab') && clash('fwd', 'phone') && !clash('kick', 'fwd') && !clash('grind', 'phone'), 'choosing a key for a trick would move another key of the game'); return K.length;
}
