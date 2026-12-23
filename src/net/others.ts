/** Everyone else on campus: smooth movement between updates, name tags, speech bubbles and what they ride. */
import { helm } from '../vehicles/racer';
import { CARS, SECRET, WIRE, PAINT } from '../vehicles/models';
import { SEAT } from '../vehicles/jokes';
import { sitOn } from '../vehicles/drive';
import { trails } from '../vehicles/trail';
import { Companion, type Owner } from '../npc/companion';
import { LEMON_PAINT, PURPLE_PAINT, WEAR, petOf, type PetId } from '../game/gear';
import * as THREE from 'three';
import { G, angDiff, clamp, damp, lerp } from '../core/ctx';
import { Person, type Look } from '../npc/chars';
import { Flip, WRAP, endPose, pop, ridePose, tuck, wallPose, wallSeat, type RideState } from '../vehicles/ride';
import { boardTrick, readBoard, skatePose } from '../vehicles/skatepose';
import { CG, grp } from '../world/world';
import { EMOTES } from '../npc/emotes';
import type { Info } from './net';
import type { State } from './proto';
import { skids } from '../vehicles/skid';
import { Puppet, puppet } from './puppet';

const N = new THREE.Vector3(), DELAY = 170, TURN = Math.PI * 2;
export class Other {
  x = 0; y = 0; z = 0; yaw = 0; dist = 999; /** A building or hill stands between them and the camera. */ hid = false; seen = false; /** A chess game or mog battle has this person and places them itself. */ taken = false; person?: Person; buf: State[] = []; s?: State; talk = 0; dead = false; private tag: HTMLElement; private say: HTMLElement; private sayT = 0;
  /** Their whole body, while they ragdoll or are in a scene. */ puppet = new Puppet(); private flip = new Flip(); private pose = ''; private veh?: { kind: string; g: THREE.Group; free: () => void }; private st: RideState = { roll: 0, lean: 0, speed: 0, pushing: 0, air: 0, trick: 0, t: 0, vy: 0, land: 0, pop: 0 }; private vy = 0; private sp = 0; private rayT = Math.random() * .3; private tick = 0; private hold = 0; private sitting = false;
  constructor(public info: Info, root: HTMLElement) { const mk = (c: string) => { const e = document.createElement('div'); e.className = c; return e; }; this.tag = mk('tag'); this.say = mk('say'); const n = mk('nm'); n.textContent = info.name; this.tag.append(this.say, n); root.append(this.tag); }
  get name() { return this.info.name; }
  /** Metres per second over the ground. */
  get pace() { return this.sp; }
  async dress(l: Look) { const p = this.person; if (p) { this.puppet.stop(); this.unpose(); await p.dress(l); return; } const q = await Person.make(l); if (this.dead) { q.dispose(); return; } q.root.rotation.order = 'YXZ'; q.root.visible = false; this.person = q; G.scene.add(q.root); }
  /** Someone who jumps far in one update was moved, not walking, so the old path is dropped. */
  feed(s: State) { const l = this.buf.at(-1); if (l && s.t <= l.t) return; if (l && Math.hypot(s.x - l.x, s.z - l.z) > 14) this.buf.length = 0; this.buf.push(s); if (this.buf.length > 24) this.buf.shift(); }
  bubble(t: string) { this.say.textContent = t; this.sayT = 4 + t.length * .06; }
  /** Where they were DELAY ms ago, between the two updates around that moment. */
  private sample(now: number): State | undefined {
    const B = this.buf, t = now - DELAY; if (!B.length) return; let i = B.length - 1; while (i > 0 && B[i].t > t) i--; if (i > 1) { B.splice(0, i - 1); i = 1; } const a = B[i], b = B[i + 1];
    if (!b) { const p = B[i - 1], k = clamp((t - a.t) / 1000, 0, .2); if (!p || a.t - p.t > 400 || k <= 0 || a.mode === 'sit') return a; const d = (a.t - p.t) / 1000; return { ...a, x: a.x + (a.x - p.x) / d * k, z: a.z + (a.z - p.z) / d * k }; }
    // a still player only checks in once a second, so a long gap means they started moving just before b
    const g = Math.min(b.t - a.t, 150), k = clamp((t - b.t + g) / Math.max(1, g), 0, 1), w = (p: number, q: number) => q < p - .01 ? q : lerp(p, q, k);
    return { ...(k < .5 ? a : b), x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), yaw: a.yaw + angDiff(a.yaw, b.yaw) * k, lean: lerp(a.lean, b.lean, k), pitch: lerp(a.pitch, b.pitch, k), flip: b.flip || a.flip ? w(a.flip, b.flip || TURN) : 0, trick: w(a.trick, b.trick), push: w(a.push, b.push), talk: a.talk || b.talk };
  }
  /** Their trail and their pet, both from what their look says. */
  private pet?: Companion; private petK = ''; private own: Owner = { x: 0, y: 0, z: 0, yaw: 0, pace: 0, foot: true }; private spark = 0;
  private extras(dt: number, s: State) {
    const w = this.info.look.wear ?? 0, k = this.dist < 45 ? petOf(w) : ''; if (k !== this.petK) { this.petK = k; this.pet?.dispose(); this.pet = undefined; if (k) void Companion.make(k as PetId, { x: s.x + 1, y: s.y, z: s.z + 1 }).then(c => { if (this.dead || this.petK !== k) c.dispose(); else this.pet = c; }); }
    if (this.pet) { const o = this.own; o.x = s.x; o.y = s.y; o.z = s.z; o.yaw = s.yaw; o.pace = this.sp; o.foot = s.mode === 'foot' || s.mode === 'sit'; o.who = this.person; this.pet.update(dt, o); }
    const bx = s.x - Math.sin(s.yaw) * .48, bz = s.z - Math.cos(s.yaw) * .48, go = s.mode === 'scooter' && s.ground && this.dist < 90; if (go && w & WEAR.sparks && this.sp > 5) { this.spark += dt * (s.drift ? 150 : 70); while (this.spark > 1) { this.spark--; trails.sparks(bx, s.y + .04, bz, s.yaw, 1, s.drift ? 4 : 2.6); } } if (go && w & WEAR.rainbow && this.sp > 2.5) trails.ribbon(this.info.pid, bx, s.y + .1, bz, s.yaw); else trails.stop(this.info.pid);
  }
  private unpose() { const p = this.person; if (p && this.pose) { endPose(p); p.inner.rotation.set(0, 0, 0); p.inner.position.set(0, 0, 0); } this.pose = ''; }
  /** The car this player drives, as drawn. */
  get car() { return this.veh?.kind.startsWith('car:') ? { g: this.veh.g as THREE.Object3D, type: this.veh.kind.split(':')[1] } : null; }
  private wheels(kind: string) { if ((this.veh?.kind ?? '') === kind) return; this.veh?.free(); this.veh = undefined; this.unpose(); if (this.person) helm(this.person, false); if (kind) { const [k, type, pc] = kind.split(':'); this.veh = { kind, ...(k === 'car' ? G.veh.spare(type, CARS[type]?.paint ? PAINT[+pc] ?? PAINT[0] : '#ffffff') : G.veh.spare(kind.split('!')[0], kind === 'bike' ? '#3f6f8f' : kind === 'scooter!' ? PURPLE_PAINT : kind === 'scooter' ? LEMON_PAINT : '#7a3b2e')) }; G.scene.add(this.veh.g); } }
  update(dt: number, now: number) {
    const s = this.s = this.sample(now), p = this.person; if (!s) { if (p) p.root.visible = false; return; } const px = this.x, py = this.y, pz = this.z, far = Math.hypot(s.x - px, s.z - pz) > 14, c = G.cam.position; this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.dist = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z);
    this.sp = far ? 0 : lerp(this.sp, Math.hypot(s.x - px, s.z - pz) / dt, damp(10, dt)); this.vy = far ? 0 : lerp(this.vy, (s.y - py) / dt, damp(14, dt)); this.talk = s.talk ? .35 : this.talk - dt;
    if (this.taken) return; this.rayT -= dt; if (this.rayT < 0) { this.rayT = .3; const d = this.dist, ty = s.y + 1.5 - c.y, l = Math.hypot(s.x - c.x, ty, s.z - c.z); this.hid = d > 1.5 && d < 90 && !!G.phys.castRay(new G.R.Ray(c, { x: (s.x - c.x) / l, y: ty / l, z: (s.z - c.z) / l }), l - .6, true, undefined, grp(CG.CHAR, CG.TERRAIN | CG.BUILD)); }
    if (!p) return; if (G.mission?.wsu.owns(this.info.pid)) { this.seen = this.hid = false; this.wheels(''); if (this.pose) this.unpose(); if (this.puppet.on) this.puppet.stop(); return; } p.stands(s.mode === 'foot' && s.ground && !s.wall && !s.flip); const R = p.root, ride = s.mode === 'board' || s.mode === 'scooter' || s.mode === 'bike', f = G.cam.getWorldDirection(N), back = (s.x - c.x) * f.x + (s.z - c.z) * f.z < -3; this.seen = R.visible = s.mode !== 'bus' && this.dist < 260 && !(back && this.dist > 12); p.setLod(this.dist < 14 ? 0 : this.dist < 45 ? 1 : 2);
    if (ride && s.drift && this.dist < 90) skids.wheels(this.info.pid, s.x, s.y, s.z, s.yaw); else skids.lift(this.info.pid);
    this.extras(dt, s);
    if ((s.mode === 'sit') !== this.sitting) { this.sitting = !this.sitting; if (this.sitting) G.crowd.vacate(s.x, s.z); } this.wheels(ride ? s.mode + (s.mode === 'scooter' && (this.info.look.wear ?? 0) & WEAR.paint ? '!' : '') : s.mode === 'car' ? `car:${WIRE[s.car ?? 0] ?? 'hatch'}:${s.paint ?? 0}` : ''); if (this.veh) this.veh.g.visible = this.seen;
    // in a car only the car shows, at the shared position
    if (s.mode === 'transit' && s.car === 255) { const w = G.pizza.seat(this.info.pid); R.visible = this.seen; if (w) { R.position.copy(w.p); this.x = w.p.x; this.y = w.p.y; this.z = w.p.z; } else R.position.set(s.x, s.y, s.z); R.rotation.set(0, s.yaw, 0); p.play('Idle_Loop', .2); p.update(dt); p.stands(false); return; }
    if (s.mode === 'transit') { R.visible = this.seen; const w = G.transit.remote(s.car ?? 0, s.x, s.y, s.z, s.yaw, now / 1000); R.position.copy(w.p); R.rotation.set(0, w.yaw, 0); p.play(s.paint !== undefined && s.paint < 255 ? 'Sitting_Idle_Loop' : 'Idle_Loop', .2); p.update(dt); return; }
    if (s.mode === 'car' && this.veh) { const seat = SEAT[WIRE[s.car ?? 0]]; R.visible = this.seen && !!seat; this.veh.g.position.set(s.x, s.y, s.z); this.veh.g.rotation.set(s.pitch, s.yaw, -s.lean, 'YXZ'); if (s.flip) { this.flip.a = s.flip; this.flip.apply(this.veh.g, .75); } if (seat) { if (this.pose) this.unpose(); sitOn(p, this.veh.g, seat, G.t, this.sp, WIRE[s.car ?? 0] === SECRET); p.update(dt); } return; }
    if (this.puppet.has(now - DELAY, s.body)) { if (!this.puppet.on) this.unpose(); this.puppet.show(p, now - DELAY); p.stands(false); this.hold = 0; return; } this.puppet.stop();
    this.hold += dt; if (!this.seen) return; const slow = this.dist > 60 ? 3 : this.dist > 20 && !ride && s.mode !== 'fly' && !s.wall && !s.flip ? 2 : 1; if (++this.tick % slow) { if (!ride && s.mode !== 'fly') { R.position.set(s.x, s.y, s.z); R.rotation.set(0, s.yaw, 0); } return; } const step = Math.min(.2, this.hold); this.hold = 0;
    if (ride) {
      const t = this.st, v = this.veh!, b = G.veh.baked(s.mode), air = !s.ground; if (t.air > .35 && !air) t.land = 1; t.land = Math.max(0, (t.land ?? 0) - step / .42); t.air = air ? t.air + step : 0; t.speed = this.sp; t.lean = s.lean; t.trick = s.trick; t.pushing = s.push; t.vy = this.vy; t.t = G.t; t.pop = pop(air && this.vy > -3 ? t.air : 0); t.roll += this.sp * step / (b.ax?.[2] ?? .06);
      v.g.position.set(s.x, s.y, s.z); v.g.rotation.set(s.pitch, s.yaw, -s.lean, 'YXZ'); if (s.wall) wallSeat(v.g, s.wall, s.push, N.set(Math.sin(s.wn), 0, Math.cos(s.wn)), s.wd); if (s.flip) { this.flip.a = s.flip; this.flip.apply(v.g, .85); } const m = v.g.children[0] as THREE.InstancedMesh; if (s.mode === 'board') { readBoard(t, s); boardTrick(m, t); }
      const a = m.geometry.attributes.aRoll as THREE.InstancedBufferAttribute; a.array[0] = t.roll % WRAP; a.needsUpdate = true; p.play('Idle_Loop', .2); p.update(step); if (s.mode === 'board') skatePose(p, b, v.g, t); else ridePose(p, s.mode, b, v.g, t); this.pose = 'ride';
    } else {
      R.position.set(s.x, s.y, s.z); R.rotation.set(0, s.yaw, 0); p.play(s.mode === 'glide' ? 'Emote_Glide' : s.mode === 'fly' ? (G.royale?.on ? 'Emote_Skydive' : this.sp < 5 && G.mission?.s.rainier?.team.some(q => q.id === this.info.pid) ? 'Idle_Loop' : 'Fly_Loop') : s.clip, .2, s.rate || 1); p.update(step); G.royale?.remote(R, s.mode === 'glide', p);
      if (s.mode === 'fly') { if (this.pose) this.unpose(); const q = clamp(this.sp / 14, 0, 1) * 1.25; R.rotation.set(q, s.yaw, 0); R.position.set(s.x - Math.sin(q) * Math.sin(s.yaw), s.y + 1 - Math.cos(q), s.z - Math.sin(q) * Math.cos(s.yaw)); }
      else if (s.flip) { if (this.pose === 'wall') this.unpose(); this.flip.a = s.flip; this.flip.apply(R, 1); tuck(p, s.flip); this.pose = 'flip'; }
      else if (s.wall) { if (this.pose === 'flip') this.unpose(); wallPose(p, s.wall, s.push, N.set(Math.sin(s.wn), 0, Math.cos(s.wn)), s.wd); this.pose = 'wall'; } else if (this.pose) this.unpose();
    }
  }
  /** Places the name and speech bubble over the head. */
  label(v: THREE.Vector3, w: number, h: number, dt: number) {
    this.sayT -= dt; const say = this.sayT > 0; let c = 'tag';
    if (this.s && this.seen && !this.hid && (G.set.tags || say) && this.dist < (say ? 45 : 32) && !G.ui.photoMode && !G.mog.on && !G.chess.on) {
      v.set(this.x, this.y + (this.s.mode === 'sit' ? 1.5 : this.veh ? 2.12 : 2.02) * (this.info.look.h ?? 1), this.z).project(G.cam);
      if (v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2) { this.tag.style.transform = `translate(${((v.x * .5 + .5) * w).toFixed(1)}px,${((-v.y * .5 + .5) * h).toFixed(1)}px) scale(${clamp(1.12 - this.dist / 60, .68, 1.05).toFixed(2)})`; c = `tag on${say ? ' sp' : ''}${this.talk > 0 ? ' tk' : ''}${this.s.away ? ' aw' : ''}${G.others.muted.has(this.info.pid) ? ' mu' : ''}`; }
    }
    if (this.tag.className !== c) this.tag.className = c;
  }
  free() { this.dead = true; this.tag.remove(); this.veh?.free(); this.person?.dispose(); }
}

export class Others {
  map = new Map<string, Other>(); /** Voices the player has turned off, and people hidden altogether. Both last until the page closes. */ muted = new Set<string>(); blocked = new Set<string>(); private root = document.createElement('div'); private line: Promise<unknown> = Promise.resolve(); private v = new THREE.Vector3();
  constructor() { this.root.className = 'tags'; document.querySelector('#ui')!.prepend(this.root); }
  list() { return [...this.map.values()].filter(o => o.s && o.person); }
  private build(o: Other, l: Look) { this.line = this.line.then(() => o.dead ? undefined : o.dress(l)).catch(e => console.error(e)); }
  /** Matches the people in the world to the member list. One character is built at a time, so a busy campus does not stall the frame. */
  sync() { const M = G.net.members; for (const [p, o] of this.map) { const m = M.get(p); if (!m || !m.on || this.blocked.has(p)) { o.free(); this.map.delete(p); } } for (const m of M.values()) if (m.on && m.pid !== G.net.pid && !this.blocked.has(m.pid) && !this.map.has(m.pid)) { const o = new Other(m, this.root); this.map.set(m.pid, o); this.build(o, m.look); } }
  relook(m: Info) { const o = this.map.get(m.pid); if (o) { o.info = m; this.build(o, m.look); } }
  clear() { for (const o of this.map.values()) o.free(); this.map.clear(); }
  feed(pid: string, s: State) { this.map.get(pid)?.feed(s); }
  bubble(pid: string, t: string) { this.map.get(pid)?.bubble(t); }
  mute(pid: string) { if (!this.muted.delete(pid)) this.muted.add(pid); }
  block(pid: string) { if (!this.blocked.delete(pid)) this.blocked.add(pid); G.voice.gone(pid); this.sync(); }
  /** True when no other player is sitting there. */
  free(x: number, z: number) { for (const o of this.map.values()) if (o.s?.mode === 'sit' && Math.hypot(o.x - x, o.z - z) < .5) return false; return true; }
  /** Starts a gesture on the player's own character. Everyone else sees it through the movement updates. */
  emote(i: number) { const e = EMOTES[i], P = G.player; if (e && P.mode === 'foot' && P.ground && !G.game.scene) P.emote(e.clip, e.t); }
  update(dt: number) { const t = G.net.now(); for (const o of this.map.values()) o.update(dt, t); }
  labels(dt: number) { for (const o of this.map.values()) o.label(this.v, innerWidth, innerHeight, dt); }
}
/** The player's own state, as others should see it. */
export function readState(): State {
  const P = G.player, v = G.veh.cur, w = P.wr, q = G.veh.rideState(), r = P.person.root.position, s: State = { t: G.net.now(), x: P.p.x, y: P.p.y, z: P.p.z, yaw: P.yaw, clip: P.person.cur, rate: P.person.rate, mode: 'foot', ground: P.ground, talk: !!G.voice?.talking, busy: G.ui.blocking, away: document.hidden, drift: !!v?.marking, flip: 0, lean: 0, push: 0, trick: 0, pitch: 0, wall: 0, wn: 0, wd: 0, body: puppet(), gear: !!(G.titan?.gear?.flying || G.titan?.air) };
  const rw = G.royale?.on ? G.royale.wire() : ''; const tw = G.transit?.wire() ?? G.pizza?.wire(); if (rw) s.mode = rw; else if (tw) Object.assign(s, tw, { mode: 'transit' }); else if (G.duel?.hidden || G.kitchen?.on || G.foot?.on) s.mode = 'bus'; else if (G.mission?.flying) s.mode = 'fly'; else if (G.ss.flying) { s.mode = 'fly'; s.x = r.x; s.y = r.y; s.z = r.z; s.yaw = G.ss.yaw; } else if (v && q) Object.assign(s, q, { mode: v.kind, yaw: v.yaw + v.slip }); else if (P.mode === 'sit') s.mode = 'sit'; else if (P.flip.on) s.flip = P.flip.a; else if (w.k > .02) { s.wall = w.side as 1; s.push = w.k; s.wn = Math.atan2(w.n.x, w.n.z); s.wd = w.d; } return s;
}
