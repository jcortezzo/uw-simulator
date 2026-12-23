/** Riding a skateboard: speed, steering, ollies, tricks, grinds and what they are worth. Which trick a key does, the points and the balance are in tricks.ts, what can be ground is in rails.ts, how it looks is in skatepose.ts, and what shows on screen in skatehud.ts.
 * Ollie: hold jump to crouch, let go to pop. In the air the flip key turns the board, the grab key holds on to it, and the grind key lands on the nearest rail or wall. The direction held picks the trick.
 * The four flips from before all that are still on the keys they had: interact, the same with sprint, pick up, and sense.
 * A run of tricks goes on until the rider just rolls: a grind, a manual, a wall ride or a revert links one jump to the next. Rolling away banks the points, falling loses them.
 * r.yaw is the way the board travels and r.slip how far the rider is turned from it, so a spin in the air does not steer. Landing half a turn round is riding switch. */
import * as THREE from 'three';
import type { Baked } from '../core/assets';
import { G, angDiff, clamp, damp, emit, lerp } from '../core/ctx';
import { CG, grp } from '../world/world';
import { RAIL } from '../world/types';
import { Flip, wallSeat, type RideState } from './ride';
import { boardTrick, skatePose } from './skatepose';
import { around, follow, nearest, standing, type Spot } from './rails';
import { ACROSS, Balance, Combo, ORIGINAL, Pump, TURNS, Taps, dirOf, pick, pickGrind, spun, type Dir, type Grind, type Trick } from './tricks';
import { SkateHud } from './skatehud';
import { trails } from './trail';
import type { Ride } from './vehicles';

type Stick = { x: number; y: number };
interface Rail { q: Spot; g: Grind; /** Which side the rider came from: 1 left, -1 right. */ side: number; t: number; metal: boolean; /** How steeply it climbs. */ rise: number; spark: number; /** What is left of the jump over to the rail, eased away. */ off: THREE.Vector3 }
interface Wall { side: number; n: THREE.Vector3; d: number; t: number }
const TAU = Math.PI * 2, STILL: Stick = { x: 0, y: 0 }, GRAVITY = 13.5, /** As fast as pushing gets, metres a second. */ CRUISE = 9.5, /** Fastest the rider can spin, radians a second. */ SPIN = 8.6, /** The board on its back. */ DARK = [.5, 0, 0], D = new THREE.Vector3(), ss = (t: number) => t * t * (3 - 2 * t);
/** The player's board. Writes what other players see into the host's ride state. */
export class Skate {
  speed = 0; combo = new Combo(); private hud = new SkateHud(); private taps = new Taps(); private bal = new Balance(); private pump = new Pump(); /** Shoulders turned into the carve while pumping. */ private sway = 0; /** Under way: the rider keeps pushing without being told. */ private go = false; private stuckT = 0; private push = 0; private crouch = 0; private air = 0; private vy = -2; private land = 0; private popT = -1; /** Leaning to the left of the way ahead. */ private lean = 0; private pitch = 0; private roll = 0; private brake = 0; private slope = 0; private up = new THREE.Vector3(); private f = new THREE.Vector3(); st: RideState = { roll: 0, lean: 0, speed: 0, pushing: 0, air: 0, trick: 0, t: 0 };
  /** The flip or grab in the air: its versions, which one, seconds into it, and whether the hand is letting go. tp is how far through it is, turn how far the board itself has turned. */ private act?: { L: Trick[]; v: number; t: number; grab: boolean; off: boolean }; private tp = 0; private turn = [0, 0, 0]; private next?: { L: Trick[]; grab: boolean; t: number };
  /** Riding the other way round. */ private sw = false; /** Weight on the nose: the next pop is a nollie. */ private nose = false; private nol = false;
  /** The rider's spin and how far it has come since leaving the ground, a special that spins by itself, and a backflip. */ private spin = 0; private spun = 0; private held = 0; /** A and D were down when the rail ended, to keep the balance. They spin again once let go. */ private stale = false; /** The grind key is still down from the last rail. It has to be let go before it finds another. */ private stuck = false; private auto?: { left: number; rate: number }; private over = new Flip(); /** Where in the run this jump began. */ private from = 0; /** How many tricks of the run came from the original keys. */ private first = 0; /** Time in which a slide straightens out after a rail. */ private square = 0;
  /** On two wheels: 1 on the back ones, -1 on the front ones. */ private man = 0; private tilt = 0; private ask = { k: 0, t: -9, key: false }; /** Seconds since touching down, and seconds of just rolling with a run open. */ private since = 9; private still = 0; private rev = 0; private dip = 0; private want = -9;
  private rail?: Rail; private wr?: Wall; private wk = 0; private wn = new THREE.Vector3(); private wd = 0; private ws = 1; /** Walls used since the ground. */ private spent: THREE.Vector3[] = []; /** After a fall: until when the board comes back by itself. */ private back = 0; /** Seconds of falling without getting any lower. */ private jam = 0; /** Seconds since the wheels last touched. */ private gap = 0;
  /** Right foot forward right now. */
  get goofy() { return (G.set.stance === 'goofy') !== this.sw; }
  start(r: Ride) {
    this.clear(); this.go = false; this.push = this.air = this.land = this.lean = this.pitch = this.brake = this.tilt = this.wk = this.back = 0; this.popT = -1; this.vy = -2; this.sw = false; this.since = 9; this.up.copy(r.pos); this.combo.best = Math.max(this.combo.best, G.s.stats.skateBest ?? 0);
    if (!G.s.stats.skateTip) { G.s.stats.skateTip = 1; const L = (a: 'kick' | 'grab' | 'grind' | 'jump' | 'fwd') => G.input.label(a); G.ui.toast(`Tap ${G.input.pad.on ? 'up' : L('fwd')} to get rolling. Hold ${L('jump')} to go faster and let go to ollie. In the air ${L('kick')} flips, ${L('grab')} grabs and ${L('grind')} grinds, with a direction for a different trick.${G.input.pad.on ? '' : ` ${G.input.label('use')}, ${G.input.label('sab')} and ${G.input.label('sense')} still flip it too.`}`, 'note', 'Skateboard'); }
  }
  /** Off the board, by choice or not. */
  stop() { if (this.combo.on) { if (G.player.ground && !this.man && !this.rail) this.bank(); else this.combo.drop(); } this.clear(); this.rail = this.wr = undefined; G.input.deck = 0; this.hud.hide(); G.snd.scrape(0); }
  /** Asked every frame off the board. True once after a fall, when the rider is up again and the board should come back. Until then the trick keys stay trick keys, so that ↑ does not open the phone. */
  again() { if (!this.back) return false; const up = !G.rag.down && G.player.mode === 'foot', wait = !up && G.t < this.back, ok = up && G.t < this.back && !G.player.frozen; G.input.deck = wait ? 2 : 0; if (!wait) this.back = 0; return ok; }
  private clear() { this.pump.stop(); this.act = this.next = this.auto = undefined; this.tp = this.spin = this.spun = this.held = this.man = this.rev = this.crouch = this.still = this.square = 0; this.turn.fill(0); this.over.reset(); this.nose = this.nol = false; this.want = this.ask.t = -9; this.taps.clear(); this.spent.length = 0; }
  /** What goes out to other players. */
  wire() {
    const q = this.act, k = q?.L[q.v], on = this.man || this.rail, s = this.st, w = this.wk > .02 ? { wall: this.ws as 1, push: this.wk, wn: Math.atan2(this.wn.x, this.wn.z), wd: this.wd } : {}, at = this.rail ? { x: this.up.x, z: this.up.z } : {};
    return { lean: s.lean, pitch: s.pitch ?? 0, push: this.push % 1, trick: on ? Math.abs(this.tilt) : k ? q!.grab ? this.tp * TAU * .98 : this.tp * k.x % 1 * TAU : 0, tk: on ? this.tilt > .03 ? 1 : this.tilt < -.03 ? 2 : 3 : k?.k ?? 0, goofy: this.goofy, flip: this.over.on ? this.over.a : 0, ...at, ...w };
  }
  step(r: Ride, dt: number, b: Baked, mesh: THREE.InstancedMesh | undefined, hold: boolean) {
    const I = G.input, Pl = G.player, live = !Pl.frozen && !hold, a = live ? I.axis() : STILL, C = this.combo; if (hold) r.speed = 0;
    if (this.taps.read(a.x, a.y, G.t)) { const w = this.taps.two(G.t, .45); if (w === 'ud' || w === 'du') { this.ask.k = w === 'ud' ? 1 : -1; this.ask.t = G.t; this.ask.key = I.down.has(I.keys.fwd) || I.down.has(I.keys.back); } }
    this.f.set(Math.sin(r.yaw), 0, Math.cos(r.yaw)); if (this.rail ? this.grind(r, dt, a, live) : this.wr ? this.wallride(r, dt, live) : this.ride(r, dt, a, live)) return;
    if (G.rag.racing && I.pad.on && I.pressed('spinL')) I.press('sab'); // the only button for an item in a race. After the tricks, or it would flip the board
    // the board goes where the rider is, or sits on the rail with the right part of it
    const R = this.rail, g = r.group, sp = Math.abs(r.speed), h = r.yaw + r.slip, cs = Math.cos(r.slip), sn = Math.sin(r.slip); r.pos.copy(Pl.p); Pl.yaw = r.yaw; Pl.speed = sp; this.speed = r.speed;
    if (R) { const at = R.g.at * Math.min(1, R.t / .15); R.off.multiplyScalar(1 - damp(16, dt)); this.up.set(Pl.p.x - Math.sin(h) * at, Pl.p.y - (R.g.over ? .1 : .075), Pl.p.z - Math.cos(h) * at).add(R.off); } else this.up.set(Pl.p.x, Math.abs(Pl.p.y - this.up.y) > .8 ? Pl.p.y : lerp(this.up.y, Pl.p.y, damp(16, dt)), Pl.p.z);
    this.pitch = lerp(this.pitch, R ? -Math.atan(R.rise) : Pl.ground ? -Math.atan2(this.slope, 2) : lerp(this.pitch, -.08, damp(5, dt)), damp(9, dt)); this.tilt = lerp(this.tilt, R ? R.g.tilt : this.man * (.3 + this.bal.p * .08), damp(12, dt)); if (!R && !this.man && Math.abs(this.tilt) < .02) this.tilt = 0;
    // slope and lean belong to the way ahead; the board may be turned across it
    const px = this.pitch * cs + this.lean * sn, lz = this.lean * cs - this.pitch * sn; g.position.copy(this.up); g.rotation.set(px, h, -lz, 'YXZ'); this.wk = this.wr ? Math.min(1, this.wk + dt * 6) : Math.max(0, this.wk - dt * 6); if (this.wk > 0) wallSeat(g, this.ws, this.wk, this.wn, this.wd); if (this.over.on) { this.over.step(dt, Pl.ground && this.vy <= 0); this.over.apply(g, .85); }
    const q = this.act, s = this.st, pop = this.popT >= 0 && this.popT < .34 ? .55 * Math.sin((this.popT / .34) ** .7 * Math.PI) : 0; if (!R) this.roll += r.speed * dt / (b.ax?.[2] ?? .06);
    s.roll = this.roll; s.lean = lz; s.pitch = px; s.speed = sp; s.pushing = this.push; s.air = Pl.ground ? 0 : this.air; s.t = G.t; s.vy = this.vy; s.land = this.land; s.pop = this.nol ? -pop : pop; s.crouch = this.crouch; s.brake = this.brake; s.tk = q ? q.L[q.v].k : 0; s.tp = this.tp; s.goofy = this.goofy; s.tilt = this.tilt; s.bal = !!R || !!this.man; s.look = R ? -r.slip : undefined; s.feet = R?.g.ten ? TEN : this.nose ? NOLLIE : undefined; s.pump = this.pump.flow * Math.sin(Math.min(1, this.pump.t / .5) * Math.PI); s.sway = this.sway = lerp(this.sway, -this.pump.side * this.pump.flow * .9, damp(9, dt)); r.fov = clamp((sp - 8.5) * 2, 0, 8); s.turn = R?.g.over ? DARK : this.turn;
    boardTrick(g.children[0], s); if (mesh) { const at = mesh.geometry.attributes.aRoll as THREE.InstancedBufferAttribute; at.array[0] = this.roll % (Math.PI * 10); at.needsUpdate = true; }
    Pl.person.play('Idle_Loop', .2); skatePose(Pl.person, b, g, s);
    if (R) G.snd.scrape(clamp(sp / 9, .35, 1) * .8, R.metal ? 1.7 : .8); else G.snd.scrape(this.rev ? .6 : this.brake > .5 && sp > 2 ? clamp(sp / 9, .3, .8) : 0); G.snd.roll('board', sp, Pl.ground && !R); G.s.stats.rolled = (G.s.stats.rolled ?? 0) + sp * dt;
    const busy = !Pl.ground || !!R || this.crouch > 0 || this.air > 0; I.deck = !live || !busy && sp <= 1.1 ? 0 : busy || this.man || this.rev || C.on || this.since < .5 ? 2 : 1; C.tick(dt); this.hud.update(C, dt, R ? 'x' : this.man ? 'y' : '', R ? this.bal.p : this.bal.p * this.man);
  }

  // ---------------- on the ground and in the air
  /** Rolls or flies on by one step. True when the rider has come off. */
  private ride(r: Ride, dt: number, a: Stick, live: boolean): boolean {
    const Pl = G.player, f = this.f, Tr = G.world.T, slope = this.slope = Tr.at(r.pos.x + f.x, r.pos.z + f.z) - Tr.at(r.pos.x - f.x, r.pos.z - f.z), gnd = Pl.ground && this.vy <= 0;
    if (gnd && this.air > 0 && this.touchdown(r)) return true;
    // one tap of W gets the board going. After that the rider pushes by themselves, until S has brought it to a stop
    const drag = gnd && !this.man && a.y < -.1; if (gnd && a.y > .3) this.go = true; else if (drag && r.speed < 1) this.go = false;
    // each push is one step off the board; only the part with the foot on the ground adds speed. Nobody pushes while crouching or pumping
    const step = gnd && live && this.go && !drag && !this.man && !this.crouch && this.pump.flow < .5 && r.speed < CRUISE * .92; if (step && !this.push) this.push = .001;
    if (this.push) { const was = this.push; this.push += dt / .82; if (!gnd || this.man) this.push = 0; else if (this.push > .22 && was < .62 && !drag) r.speed = Math.max(r.speed, Math.min(CRUISE, r.speed + (CRUISE * 1.15 - r.speed) * 1.5 * dt)); if (this.push >= 1) this.push = step ? .001 : 0; }
    // S drags the tail to slow down, a crouch gets faster than pushing does, rolling down a slope speeds up, grass is slow going
    this.brake = lerp(this.brake, drag ? 1 : 0, damp(8, dt)); if (drag) r.speed = r.speed > .2 ? Math.max(0, r.speed - 6.5 * dt) : Math.max(-1.2, r.speed - 1.5 * dt); else if (this.crouch && gnd && !this.man && r.speed > 1.5) r.speed += clamp((12.6 - r.speed) * .8, 0, 2.2) * dt;
    r.speed *= 1 - damp(.08, dt); if (gnd) r.speed -= slope * 2.4 * dt; if (gnd && Pl.surface() === 'grass' && !G.race.mine) r.speed *= 1 - damp(r.speed > 2 ? 1.2 : 0, dt); r.speed = clamp(r.speed, -2, 15);
    // carving: leaning on the heels or toes turns the board, tighter when slow
    const sp = Math.abs(r.speed), turn = gnd ? -a.x * lerp(2.4, 1.1, clamp(sp / 10, 0, 1)) * clamp(sp / 1.5, .3, 1) * (r.speed < -.1 ? -1 : 1) * (this.man ? .5 : 1) : 0; r.yaw += turn * dt; this.lean = lerp(this.lean, clamp(turn * sp * .05, -.4, .4), damp(7, dt));
    // pumping: the rhythm may start while the last push ends, but only counts with both feet on the board
    if (gnd && !this.man && !drag && r.speed > 1.5) { const add = this.pump.step(dt, a.x, r.speed); if (!this.push) { r.speed += add; if (add > .15) G.snd.foot('jump', .3 + this.pump.flow * .4); } } else this.pump.stop();
    if (gnd) { if (this.rolling(r, dt, a, live, sp)) return true; } else { this.flying(r, dt, a, live); if (this.rail || this.wr) return false; }
    f.set(Math.sin(r.yaw), 0, Math.cos(r.yaw)); const go = Pl.clear(f.x, f.z, r.speed * dt, .5, dt), m = Pl.move(D.set(f.x * go, this.vy * dt, f.z * go)), real = (m.x * f.x + m.z * f.z) / Math.max(dt, 1e-4);
    // a wall: bounced back at the speed of pushing, thrown off when faster. Then, or after leaning on something for a while, the rider waits for W again
    this.stuckT = this.go && gnd && real < .4 && r.speed > .1 ? this.stuckT + dt : 0; if (this.stuckT > .8) this.go = false;
    if (Math.abs(real) < Math.abs(r.speed) * .45 && Math.abs(r.speed) > 3.5) { if (r.speed > CRUISE + .5) { if (this.fall(r, f, r.speed)) return true; } else G.snd.crash(.3); Pl.shake = .3; r.speed *= -.15; this.go = false; } else if (Math.abs(real) < Math.abs(r.speed) * .7) r.speed = lerp(r.speed, real, damp(6, dt));
    this.jam = !Pl.ground && this.vy < -5 && m.y > this.vy * dt * .2 ? this.jam + dt : 0; if (this.jam > .3) this.out(); Pl.unsink();
    // touch can be lost for a frame, as where the ground is still loading. Only a longer gap is a drop; anything less would end every push and manual
    this.gap = Pl.ground ? 0 : this.gap + dt; if (this.gap < .07 && !this.air && this.vy <= 0) Pl.ground = true; if (G.rag.ram(Pl.p, f, Math.abs(r.speed))) { emit('crime', { k: 'ram', x: Pl.p.x, z: Pl.p.z }); r.speed *= .8; Pl.shake = Math.max(Pl.shake, .25); } return false;
  }
  /** Wedged in mid-air, as between two bridges side by side: moves to the nearest place with room to stand. */
  private out() {
    const Pl = G.player, p = Pl.p, mask = grp(CG.CHAR, Pl.filter & ~CG.CHAR), room = (x: number, y: number, z: number) => [0, 1, 2, 3].every(i => !G.phys.castRay(new G.R.Ray({ x, y: y + .6, z }, { x: Math.cos(i * TAU / 4), y: 0, z: Math.sin(i * TAU / 4) }), .4, true, undefined, mask, Pl.col)); this.jam = 0;
    for (let d = .5; d < 6; d += .5) for (let i = 0; i < 12; i++) { const x = p.x + Math.cos(i * TAU / 12) * d, z = p.z + Math.sin(i * TAU / 12) * d, y = Pl.floor(x, p.y + 1.2, z, 6); if (p.y - y < 5 && y > G.world.meta.lake && room(x, y, z)) { Pl.carry(x, y + .05, z); this.vy = -2; return; } }
  }
  /** Wheels on the ground: crouch and pop, manuals, reverts, and the end of a run. True when the rider has come off. */
  private rolling(r: Ride, dt: number, a: Stick, live: boolean, sp: number): boolean {
    const I = G.input, C = this.combo, fresh = this.since < .1; this.since += dt; this.land = Math.max(0, this.land - dt / .4); this.vy = -2; this.popT = -1; if (!this.rev) r.slip *= 1 - damp(12, dt);
    // two quick taps, W S or S W, lift one end. In a run they count at once, and a little before landing too. On the keyboard, while just rolling, the second key has to come up again first: held down it is the brake, or a push
    const run = C.on || this.since < .5 || !this.ask.key; if (live && !this.man && sp > 1.6 && G.t - this.ask.t < (this.since < .25 ? .5 : run ? .1 : .3) && (run || Math.abs(a.y) < .3)) { const n = this.ask.k > 0 ? 'Manual' : 'Nose Manual'; this.man = this.ask.k; this.ask.t = -9; this.push = this.crouch = 0; this.bal.start((Math.random() - .5) * .3); C.add(n, this.worth(100), this.call(n)); }
    if (this.man) {
      this.still = 0; C.hold(170 * dt); if (live && !this.bal.step(dt, -a.y * this.man)) { this.man = 0; if (this.bal.p > 0) { if (this.fall(r, this.f, sp)) return true; } else this.still = 1; /* tipped onto all four wheels: no harm done */ } if (sp < 1) { this.man = 0; this.still = 1; }
    } else if (C.on && (this.still += dt) > .28) this.bank();
    // a revert turns the rider around on the ground and keeps a run open
    if (live && I.consume('revert') && !this.rev && sp > 1) { this.rev = .001; this.push = 0; if (C.on) { C.add('Revert', 100); this.still = -.4; } }
    if (this.rev) { this.rev = Math.min(1, this.rev + dt / .3); r.slip = (this.goofy ? -1 : 1) * Math.PI * ss(this.rev); if (this.rev === 1) this.swap(r); }
    if (live && I.consume('nollie')) this.nose = !this.nose;
    if (live && !this.crouch && (I.consume('jump') || fresh && I.held('jump'))) { this.crouch = .001; this.push = 0; this.dip = G.t; }
    if (this.crouch) { this.crouch = Math.min(1, this.crouch + dt / .42); if (!live) this.crouch = 0; else if (!I.held('jump')) this.pop(r); }
    return false;
  }
  /** A revert is done: the other foot is in front now. */
  private swap(r: Ride) { this.rev = r.slip = 0; this.sw = !this.sw; }
  /** Up from the ground. A tap of W during the crouch plants a foot first, two of them jump higher. */
  private pop(r: Ride) {
    const C = this.combo, n = this.taps.since('u', this.dip), nose = this.nose; if (this.rev) this.swap(r); const v = 4.4 + this.crouch * 2.6 + (n > 1 ? .8 : 0) + (C.hot ? .4 : 0); this.lift(); this.vy = v; this.popT = 0; this.nol = nose; this.nose = false; G.snd.foot('jump', 1); if (n > 1) C.add('Boneless', 250); else if (n) C.add('No Comply', 150); else if (nose) C.add('Nollie', 100);
  }
  /** The start of any time in the air. */
  private lift() { this.air = .001; if (!this.combo.on) this.first = 0; this.stale = this.stuck = false; this.crouch = this.man = this.push = this.spun = this.spin = this.held = 0; this.from = this.combo.items.length; this.popT = -1; this.nol = false; }
  /** In the air: spins, flips, grabs, and looking for a rail or a wall to land on. */
  private flying(r: Ride, dt: number, a: Stick, live: boolean) {
    const I = G.input, Pl = G.player, C = this.combo; if (!this.air) { const c = this.crouch; this.lift(); this.crouch = c; } this.air += dt; this.square -= dt;
    if (this.crouch) { if (this.air > .13 || !live) this.crouch = 0; else if (!I.held('jump')) this.pop(r); /* just over an edge with the knees still bent */ } this.vy -= GRAVITY * dt; if (this.popT >= 0) this.popT += dt;
    // Q and E spin at once; A and D too, but only when held, so that a tap can pick a trick
    const q = live ? (I.held('spinL') ? 1 : 0) - (I.held('spinR') ? 1 : 0) : 0; if (Math.abs(a.x) < .3) this.stale = false; this.held = Math.abs(a.x) > .3 && !this.stale ? this.held + dt : 0; const go = this.auto ? 0 : q || -a.x * clamp((this.held - .14) / .12, 0, 1); this.spin = lerp(this.spin, go * SPIN, damp(go ? 13 : 9, dt)); let by = this.spin * dt;
    if (this.auto) { by = Math.min(this.auto.left, this.auto.rate * dt); this.auto.left -= by; if (this.goofy) by = -by; if (this.auto.left <= 0) this.auto = undefined; }
    else if (!go) { const sq = this.square > 0, off = (sq ? 0 : Math.round(r.slip / Math.PI) * Math.PI) - r.slip; if (sq || Math.abs(off) < .8) by = off * damp(sq ? 9 : 5, dt); }
    r.slip += by; if (!this.act?.L[0].spin) this.spun += by;
    if (live && this.air > .03) {
      const d = dirOf(a.x, a.y), two = this.taps.two(G.t), k = I.consume('use') ? I.held('sprint') ? 1 : 0 : I.consume('sab') ? 2 : I.consume('sense') ? 3 : -1;
      if (I.consume('kick')) this.trick(false, d, pick('kick', d, two, C.hot)); if (I.consume('grab')) this.trick(true, d, pick('grab', d, two, C.hot)); if (k >= 0 && !this.old(k) && k === 2 && G.rag.racing) I.press('sab'); // no flip, so in a race it uses an item
    }
    this.doing(dt, live); if (live && I.consume('grind')) this.want = G.t; if (live && I.consume('jump') && this.plant(r)) return; const seek = I.held('grind'); if (!seek) this.stuck = false;
    if (live && this.air > .1 && (seek && !this.stuck || G.t - this.want < .3) && (!this.act || this.act.grab || this.tp > .75) && !this.auto && (this.mount(r, a) || this.against(r))) { this.want = -9; Pl.shake = Math.max(Pl.shake, .08); }
  }
  /** A flip or grab key went down: starts the trick, goes one version further, or remembers it for when this one is done. */
  private trick(grab: boolean, d: Dir, L: Trick[]) {
    const q = this.act; this.ask.t = -9; if (!q) { this.begin(grab, L); return; } const n = q.L[q.v + 1];
    if (n && q.grab === grab && (q.L === L || d === 'n') && (grab ? q.t < .55 : this.tp < .85)) { q.v++; q.off = false; this.combo.swap(n.n, this.worth(n.p), this.call(n.n)); if (!grab) this.tp = q.t / n.t; } else this.next = { L, grab, t: G.t };
  }
  /** One of the four original flips, if there is room for it. As ever, a key hit again while the board turns does nothing; a second flip in the same jump needs time to land. */
  private old(i: number) { const L = ORIGINAL[i], go = !this.act && (this.combo.items.length === this.from || this.left() > L[0].t); if (go) { this.begin(false, L); this.first++; } return go; }
  /** How high the board is, and how long until it lands. */
  private high() { const p = G.player.p; return p.y - G.player.floor(p.x, p.y + .4, p.z, 60); } private left(up = this.high()) { return (this.vy + Math.sqrt(Math.max(0, this.vy ** 2 + 2 * GRAVITY * Math.max(0, up)))) / GRAVITY; }
  private begin(grab: boolean, L: Trick[]) {
    const k = L[0]; this.act = { L, v: 0, t: 0, grab, off: false }; this.next = undefined; this.tp = 0; this.turn.fill(0); this.combo.add(k.n, this.worth(k.p), this.call(k.n), k.hot); G.snd.foot('jump', .7); if (!k.spin && !k.over) return;
    const up = this.high(), left = this.left(up); if (k.spin) this.auto = { left: k.spin * TAU, rate: k.spin * TAU / Math.max(.6, left * .88) }; if (k.over) this.over.start(this.vy, up, GRAVITY);
  }
  /** Tricks done the other way round are harder, so they count for more. */
  private worth(p: number) { return this.sw ? p * 1.2 : p; } private call(n: string) { return this.sw ? 'Switch ' + n : n; }
  /** Carries the flip or grab on. */
  private doing(dt: number, live: boolean) {
    const q = this.act; if (q) {
      const k = q.L[q.v]; q.t += dt; if (q.grab) { if (q.t > .22 && !this.auto && !(live && G.input.held('grab'))) q.off = true; this.tp = clamp(this.tp + (q.off ? -dt : dt) / .14, 0, 1); if (!q.off && q.t > .2) this.combo.hold(Math.min(k.p, 700) * .9 * dt); if (q.off && !this.tp) this.act = undefined; }
      else { this.tp = Math.min(1, q.t / k.t); const left = Math.max(0, k.t - q.t); for (let i = 0; i < 3; i++) this.turn[i] += (TURNS[k.k][i] * k.x - this.turn[i]) * Math.min(1, dt / (left + dt)); if (this.tp === 1) { this.act = undefined; this.tp = 0; this.turn.fill(0); } }
    }
    const n = this.next; if (n && !this.act) { this.next = undefined; if (G.t - n.t < .4 || n.grab && G.input.held('grab')) this.begin(n.grab, n.L); }
  }
  /** Wheels back on the ground: ends the jump well or badly. True when the rider has come off. */
  private touchdown(r: Ride): boolean {
    const q = this.act, sp = Math.abs(r.speed), n = Math.round(r.slip / Math.PI), off = Math.abs(r.slip - n * Math.PI), Pl = G.player, across = off > .92 && sp > 2, /** Turned in the air with nothing but the original flips done: rolls off the way the board points, as it always did. */ turned = across && !q?.grab && !this.auto && this.combo.items.length === this.first, bad = !!this.auto || !!q && (q.grab ? !q.off && this.tp > .5 : this.tp < .8) || across && !turned; if (this.air > .3) { G.snd.foot('land', .8); this.land = 1; Pl.shake = Math.max(Pl.shake, .12); }
    this.air = this.since = 0; if (bad) return this.fall(r, this.f, sp);
    if (turned) { r.yaw += r.slip; r.slip = 0; r.speed *= .75; }
    else { const t = spun(this.spun, this.goofy); this.combo.turn(t.half, t.label, this.from); if (sp > 2) { r.slip -= n * Math.PI; if (n % 2) this.sw = !this.sw; if (off > .6) r.speed *= .8; } else { r.yaw += r.slip; r.slip = 0; } }
    this.act = this.next = undefined; this.tp = this.spin = this.spun = this.still = this.square = 0; this.turn.fill(0); this.spent.length = 0; return false;
  }
  /** The points are safe. XP is what it was when there were four tricks: those pay for the first time, everything else counts like a repeat. */
  private bank() {
    const { total, list, record } = this.combo.bank(), s = G.s.stats; this.still = 0; if (!list.length) return; this.hud.won(total, list, record); G.game.trick(list.length); s.skateBest = Math.max(s.skateBest ?? 0, total);
    let more = 0; for (const id of new Set(list.map(i => i.id))) { const old = FIRST[id]; if (old && !G.s.firsts.includes('trick:' + old)) G.econ.reward('trick', old); else more++; } if (more) G.econ.xp(Math.min(more, 5)); if (total >= 3000) G.snd.ui('good');
  }
  /** Loses the run. Off the board and tumbling: true. Where nobody may fall (a race, or right after the last fall) it only costs speed: false. */
  private fall(r: Ride, f: THREE.Vector3, speed: number) {
    if (this.combo.on) this.hud.lost(); this.combo.drop(); this.clear(); r.slip = 0; if (this.rail) { this.rail = undefined; this.lift(); this.vy = 1; G.player.ground = false; } G.snd.crash(.3); G.player.shake = .3; if (G.rag.crash(f, Math.max(5, speed))) { this.back = G.t + 12; return true; } r.speed *= .35; return false;
  }

  // ---------------- rails and walls
  /** Lands on a rail if one is close enough. */
  private mount(r: Ride, a: Stick): boolean {
    const Pl = G.player, p = Pl.p, C = this.combo, f = D.copy(this.f).multiplyScalar(r.speed < 0 ? -1 : 1), q = nearest(around(p.x, p.z), p.x, p.y, p.z, f.x, f.z, this.vy < 0); if (!q || !standing(q)) return false;
    const { L, i, len, dir } = q, k = q.s / len, ux = (L[i + 3] - L[i]) / len * dir, uz = (L[i + 5] - L[i + 2]) / len * dir, x = L[i] + (L[i + 3] - L[i]) * k, y = L[i + 1] + (L[i + 4] - L[i + 1]) * k, z = L[i + 2] + (L[i + 5] - L[i + 2]) * k, side = (p.x - f.x * .6 - x) * uz - (p.z - f.z * .6 - z) * ux < 0 ? -1 : 1, d = dirOf(a.x, a.y), yaw = Math.atan2(ux, uz), metal = L[i + 6] === RAIL.metal;
    let h = angDiff(yaw, r.yaw + r.slip); const t = spun(this.spun, this.goofy); C.turn(t.half, t.label, this.from); if (Math.cos(h) < -.3) { h -= Math.sign(h) * Math.PI; this.sw = !this.sw; } const g = d === 'n' && Math.abs(Math.sin(h)) > .7 ? ACROSS[Math.sin(h) * side < 0 ? 0 : 1] : pickGrind(d, this.taps.two(G.t), C.hot);
    this.clear(); this.air = this.vy = 0; this.popT = -1; r.speed = clamp(Math.abs(r.speed) * (.6 + .4 * Math.abs(ux * f.x + uz * f.z)), 3.6, 14); r.yaw = yaw; r.slip = h; this.rail = { q, g, side, t: 0, metal, rise: 0, spark: 0, off: this.up.clone().sub(D.set(x, y - .055, z)) }; Pl.carry(x, y + .02, z); Pl.ground = true;
    this.bal.start((Math.random() - .5) * .24); this.name(g); G.snd.clank(metal); if (G.input.held('jump')) { this.crouch = .001; this.dip = G.t; } return true;
  }
  /** Frontside when the rail was ahead of the chest, backside when it was behind the back. */
  private name(g: Grind) { this.combo.add(g.n, this.worth(g.p), `${this.rail!.side > 0 !== this.goofy ? 'FS' : 'BS'} ${g.n}`, g.hot); }
  /** Along a rail: balance with A and D, let go of jump to hop off. True when the rider has come off. */
  private grind(r: Ride, dt: number, a: Stick, live: boolean): boolean {
    const R = this.rail!, I = G.input, Pl = G.player, C = this.combo, f = this.f, mask = grp(CG.CHAR, Pl.filter & ~CG.CHAR); R.t += dt; this.since = 9; this.brake = this.push = 0; r.speed = clamp(r.speed - (R.rise * 9 + (R.metal ? .3 : .8)) * dt, 0, 16);
    const q = follow(() => around(Pl.p.x, Pl.p.z), R.q, r.speed * dt); if (!q) { this.hop(r, Math.max(0, R.rise * r.speed * .7)); return false; }
    const { L, i, len, dir } = q, k = q.s / len, ux = (L[i + 3] - L[i]) / len * dir, uz = (L[i + 5] - L[i + 2]) / len * dir, x = L[i] + (L[i + 3] - L[i]) * k, y = L[i + 1] + (L[i + 4] - L[i + 1]) * k, z = L[i + 2] + (L[i + 5] - L[i + 2]) * k; R.q = q; R.rise = lerp(R.rise, (L[i + 4] - L[i + 1]) / len * dir, damp(20, dt)); R.metal = L[i + 6] === RAIL.metal;
    if (G.phys.castRay(new G.R.Ray({ x, y: y + .8, z }, { x: ux, y: 0, z: uz }), .4 + r.speed * dt, true, undefined, mask, Pl.col)) return this.fall(r, f.set(ux, 0, uz), r.speed); // something stands in the way
    Pl.carry(x, y + .02, z); Pl.ground = true; r.yaw += angDiff(r.yaw, Math.atan2(ux, uz)) * damp(20, dt); r.slip += angDiff(r.slip, -R.g.yaw * R.side) * damp(15, dt); this.lean = lerp(this.lean, -this.bal.p * .3, damp(10, dt)); C.hold((60 + R.g.p * .7) * dt);
    if (R.metal && r.speed > 2) { R.spark += dt * 55; while (R.spark > 1) { R.spark--; trails.sparks(x, y + .02, z, r.yaw, 1, 3); } }
    if (live && !this.bal.step(dt, a.x)) { const s = Math.sign(this.bal.p); return this.fall(r, f.set(ux * .5 - uz * s, 0, uz * .5 + ux * s), r.speed); }
    if (live && I.consume('grind')) { const d = dirOf(a.x, a.y), g = pickGrind(d, this.taps.two(G.t), C.hot); if (d !== 'n' && g !== R.g) { R.g = g; this.name(g); G.snd.clank(R.metal); } }
    if (live && !this.crouch && I.consume('jump')) { this.crouch = .001; this.dip = G.t; }
    if (this.crouch) { this.crouch = Math.min(1, this.crouch + dt / .42); if (!live) this.crouch = 0; else if (!I.held('jump')) { r.yaw -= a.x * .45; this.hop(r, 4.6 + this.crouch * 2.1); this.popT = 0; G.snd.foot('jump', 1); return false; } }
    if (r.speed < .8) { r.yaw += R.side * .7; r.speed = 1.5; this.hop(r, 1.5); } return false;
  }
  /** Off the rail and into the air. */
  private hop(r: Ride, v: number) {
    const slide = Math.abs(this.rail!.g.yaw) > 1, Pl = G.player, p = Pl.p; this.rail = undefined; this.lift(); this.stale = this.stuck = true; this.vy = v; Pl.ground = false; if (slide) this.square = .45;
    // the side of a bridge or a wall can stand right next to the rail: come down clear of it
    for (const k of [1, -1]) { const x = Math.cos(r.yaw) * k, z = -Math.sin(r.yaw) * k, h = G.phys.castRay(new G.R.Ray({ x: p.x, y: p.y + .1, z: p.z }, { x, y: 0, z }), .34, true, undefined, grp(CG.CHAR, Pl.filter & ~CG.CHAR), Pl.col); if (h && h.timeOfImpact > 0) { const d = .36 - h.timeOfImpact; Pl.carry(p.x - x * d, p.y, p.z - z * d); Pl.ground = false; break; } }
  }
  /** Onto a wall beside the rider. */
  private against(r: Ride): boolean {
    const Pl = G.player, f = this.f, C = this.combo; if (r.speed < 3 || this.vy < -8) return false;
    for (const s of [1, -1]) {
      const h = Pl.wall(s, 1.35); if (!h || this.spent.some(q => q.dot(h.n) > .7)) continue; const into = -(f.x * h.n.x + f.z * h.n.z); if (into < -.15 || into > .93 || !Pl.room(h.n, h.n.z * s, -h.n.x * s)) continue;
      const t = spun(this.spun, this.goofy), used = [h.n.clone(), ...this.spent]; C.turn(t.half, t.label, this.from); if (Math.round(r.slip / Math.PI) % 2) this.sw = !this.sw; this.clear(); this.spent.push(...used); r.slip = 0;
      this.wr = { side: s, n: h.n.clone(), d: h.d, t: 0 }; this.ws = s; this.wn.copy(h.n); this.wd = h.d; this.vy = clamp(this.vy, 1, 2.2); r.speed = Math.max(r.speed, 5.5); C.add('Wallride', this.worth(200), this.call('Wallride')); G.snd.foot('land', .7); return true;
    }
    return false;
  }
  /** Along a wall until gravity wins. Jump kicks off it. */
  private wallride(r: Ride, dt: number, live: boolean): boolean {
    const w = this.wr!, Pl = G.player, C = this.combo, f = this.f, along = Math.atan2(w.n.z * w.side, -w.n.x * w.side), end = (out: number, vy: number) => { this.wr = undefined; r.yaw = along - w.side * out; this.lift(); this.vy = vy; }; w.t += dt; this.air += dt; this.lean = lerp(this.lean, 0, damp(7, dt));
    if (live && G.input.consume('jump')) { end(.6, 5); this.popT = 0; C.add('Wallie', this.worth(200), this.call('Wallie')); this.from = C.items.length; G.snd.foot('jump', 1); return false; }
    const h = Pl.wall(w.side, 2); if (!h || h.n.dot(w.n) < .6 || w.t > 2 || r.speed < 2.5 || Pl.ground && w.t > .1) { end(.15, Math.min(this.vy, 0)); return false; }
    w.n.lerp(h.n, damp(14, dt)).normalize(); w.d = h.d; this.wn.copy(w.n); this.wd = w.d; r.yaw += angDiff(r.yaw, along) * damp(14, dt); this.vy -= (3.2 + w.t * 2.5) * dt; C.hold(160 * dt); f.set(Math.sin(r.yaw), 0, Math.cos(r.yaw));
    const go = Pl.clear(f.x, f.z, r.speed * dt, .7, dt), pull = (w.d - .42) * Math.min(1, 9 * dt), m = Pl.move(D.set(f.x * go - w.n.x * pull, this.vy * dt, f.z * go - w.n.z * pull)); if (w.t > .25 && (m.x * f.x + m.z * f.z) / Math.max(dt, 1e-4) < r.speed * .4) end(.15, Math.min(this.vy, 0)); return false;
  }
  /** Heading straight at a wall in the air, jump plants a foot on it and comes back the other way. */
  private plant(r: Ride): boolean {
    const Pl = G.player, p = Pl.p, f = this.f; if (r.speed < 2.5) return false; const h = G.phys.castRayAndGetNormal(new G.R.Ray({ x: p.x, y: p.y + .6, z: p.z }, { x: f.x, y: 0, z: f.z }), .9 + r.speed * .09, true, undefined, grp(CG.CHAR, Pl.walls), Pl.col); if (!h || Math.abs(h.normal.x * f.x + h.normal.z * f.z) < .55) return false;
    const s = h.normal.x * f.x + h.normal.z * f.z > 0 ? -1 : 1; r.yaw = Math.atan2(h.normal.x * s, h.normal.z * s); r.slip += Math.PI; r.speed = Math.max(4.5, r.speed * .85); this.vy = 5.2; this.popT = 0; this.spent.length = 0; this.combo.add('Wallplant', this.worth(300), this.call('Wallplant')); G.snd.foot('land', .9); return true;
  }
}
/** The four tricks that pay XP the first time, with the names saved games know them by. */
const FIRST: Record<string, string> = { Kickflip: 'Kickflip', Heelflip: 'Heelflip', 'Pop Shove-It': 'Pop shove-it', '360 Flip': '360 flip' };
/** Where the feet go with the weight on the nose, and with both feet hanging over it. */
const NOLLIE: [number, number] = [.33, -.02], TEN: [number, number] = [.36, .2];
