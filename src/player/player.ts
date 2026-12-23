/** Third-person player: kinematic capsule on Rapier, blended animation, collision-aware orbit camera. */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { G, angDiff, clamp, damp, lerp } from '../core/ctx';
import { CG, grp } from '../world/world';
import { Person } from '../npc/chars';
import { Flip, endPose, tuck, wallPose } from '../vehicles/ride';

const H = .56, R = .28, FOOT = H + R; // capsule half height, radius, centre-to-foot
export type Mode = 'foot' | 'vehicle' | 'sit' | 'busy';
export class Player {
  p = new THREE.Vector3(); v = new THREE.Vector3(); yaw = 0; mode: Mode = 'foot'; person!: Person; ground = true; speed = 0; cy = 0; cp = .18; dist = 4.2; want = 4.2; first = false; private body!: RAPIER.RigidBody; col!: RAPIER.Collider; private cc!: RAPIER.KinematicCharacterController; private cd = 4; private head = new THREE.Vector3(); private coyote = 0; private buf = 0; fall = 0; private step = 0; shake = 0; sitAt?: THREE.Vector3; private bob = 0; vis = new THREE.Vector3(); frozen = false; light?: THREE.SpotLight; noclip = false; private fov = 62;
  flip = new Flip(); private jumped = false;
  /** Wallrun: n points out of the wall, side is 1 when the wall is on the left, k eases the pose in and out, spent remembers walls already used since touching the ground. */
  wr = { on: false, t: 0, side: 1, k: 0, n: new THREE.Vector3(), d: 9, spent: [] as THREE.Vector3[], ph: 0, again: 0, /** Time left in which the steering stays with a wall kick, and in which a kick still counts after the wall has ended. */ lock: 0, grace: 0 };
  async init() {
    const q = G.phys, b = q.createRigidBody(G.R.RigidBodyDesc.kinematicPositionBased()); this.body = b; this.col = q.createCollider(G.R.ColliderDesc.capsule(H, R).setCollisionGroups(grp(CG.CHAR, 0xffff)), b);
    const c = q.createCharacterController(.02); c.enableAutostep(.46, .18, true); c.enableSnapToGround(.45); c.setMaxSlopeClimbAngle(52 * Math.PI / 180); c.setMinSlopeSlideAngle(58 * Math.PI / 180); c.setApplyImpulsesToDynamicBodies(true); c.setCharacterMass(70); this.cc = c;
    this.person = await Person.make(G.s.look); this.person.root.rotation.order = 'YXZ'; G.scene.add(this.person.root);
    this.light = new THREE.SpotLight(0xfff2dc, 0, 22, .5, .6, 1.4); this.light.visible = false; G.scene.add(this.light, this.light.target);
  }
  /** What stands around the player: the campus, or the rooms of the building they are in. */
  get walls() { return G.suz?.inside ? CG.ROOM : CG.BUILD; } get solid() { return G.suz?.inside ? CG.ROOM : CG.TERRAIN | CG.BUILD; } get filter() { return G.suz?.inside ? CG.ROOM : CG.TERRAIN | CG.BUILD | CG.PROP | CG.CAR | CG.CHAR; }
  teleport(x: number, y: number, z: number, yaw = this.yaw) { G.net?.tp(x, y, z); this.p.set(x, y + .03, z); this.v.set(0, 0, 0); this.yaw = yaw; this.body.setTranslation({ x, y: y + FOOT + .03, z }, true); this.body.setNextKinematicTranslation({ x, y: y + FOOT + .03, z }); this.vis.copy(this.p); this.head.set(x, y + 1.5, z); this.ground = true; this.fall = 0; }
  /** Ground height below a point from physics, falling back to the survey terrain. */
  floor(x: number, y: number, z: number, down = 6) { const h = G.phys.castRay(new G.R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), down, true, undefined, grp(CG.CHAR, this.solid), this.col); return h ? y - h.timeOfImpact : G.world.T.at(x, z); }
  /** Fastest upward speed for a flip that needs r of room above the feet, given any roof over the path ahead; 0 when there is no room at all. */
  rise(v: number, r: number, gr: number, speed: number) {
    const x = Math.sin(this.yaw), z = Math.cos(this.yaw); let up = 9; for (const s of [0, 1.1, -1.1, speed * .4, speed * .8]) { const h = G.phys.castRay(new G.R.Ray({ x: this.p.x + x * s, y: this.p.y + .9, z: this.p.z + z * s }, { x: 0, y: 1, z: 0 }), 8, true, undefined, grp(CG.CHAR, this.solid), this.col); if (h) up = Math.min(up, h.timeOfImpact + .9 - r); }
    return up <= 0 ? 0 : Math.min(v, Math.sqrt(2 * gr * up));
  }
  /** Limits a step s along a flat direction so that a body reaching r to the front and back stays out of walls; eases it out when it is already too close. */
  clear(x: number, z: number, s: number, r: number, dt: number) {
    const q = (k: number) => { let d = 9; for (const y of [.7, 1.3]) { const h = G.phys.castRay(new G.R.Ray({ x: this.p.x, y: this.p.y + y, z: this.p.z }, { x: x * k, y: 0, z: z * k }), r + Math.abs(s), true, undefined, grp(CG.CHAR, this.walls), this.col); if (h) d = Math.min(d, h.timeOfImpact); } return d - r; }, a = q(1), b = q(-1), m = 5 * dt;
    if (a < 0 && b < 0) return 0; return a < s ? Math.max(a, Math.min(s, -m)) : -b > s ? Math.min(-b, Math.max(s, m)) : s;
  }
  /** Nearest wall beside the body: distance from the body's centre line and its outward direction. Needs a surface at chest and shin, so railings and awnings do not count. */
  wall(side: number, r = .95) {
    const f = grp(CG.CHAR, this.walls); let best: { d: number; n: THREE.Vector3 } | undefined;
    for (const a of [Math.PI / 2, Math.PI / 3.6]) { const y = this.yaw + a * side, dx = Math.sin(y), dz = Math.cos(y), q = (h: number) => G.phys.castRayAndGetNormal(new G.R.Ray({ x: this.p.x, y: this.p.y + h, z: this.p.z }, { x: dx, y: 0, z: dz }), r, true, undefined, f, this.col), c = q(1.15), l = q(.3); if (!c || !l) continue; const n = new THREE.Vector3(c.normal.x, c.normal.y, c.normal.z); if (Math.abs(n.y) > .3) continue; n.y = 0; n.normalize(); if (n.x * dx + n.z * dz > 0) n.negate(); const d = -(n.x * dx + n.z * dz) * c.timeOfImpact; if (!best || d < best.d) best = { d, n }; }
    return best;
  }
  /** Room for the body to lean out from a wall, here and a step ahead. */
  room(n: THREE.Vector3, fx: number, fz: number) { for (const s of [0, .9]) if (G.phys.castRay(new G.R.Ray({ x: this.p.x + fx * s, y: this.p.y + 1.3, z: this.p.z + fz * s }, { x: n.x, y: 0, z: n.z }), 1, true, undefined, grp(CG.CHAR, this.walls | CG.PROP), this.col)) return false; return true; }
  /** Starts, carries and ends a wallrun. True while it drives the velocity. */
  private wallrun(dt: number, wx: number, wz: number, mag: number, run: boolean, free: boolean) {
    const w = this.wr, v = this.v; w.again -= dt; w.lock -= dt; w.grace -= dt; const kick = () => { w.on = false; w.again = .22; w.grace = 0; w.lock = .16; const tx = w.n.z * w.side, tz = -w.n.x * w.side; v.set(tx * 5.2 + w.n.x * 4.6, 6.1, tz * 5.2 + w.n.z * 4.6); this.buf = 0; this.fall = 0; this.yaw = Math.atan2(v.x, v.z); G.snd.foot('jump', 1); return false; }; if (this.ground) { w.on = false; w.spent.length = 0; return false; } if (!free || this.flip.on) { w.on = false; return false; }
    if (!w.on) {
      if (w.grace > 0 && this.buf > 0) return kick();
      if (!run || w.again > 0 || this.speed < 3.6 || v.y < -7 || this.p.y - this.floor(this.p.x, this.p.y + .4, this.p.z, 3) < .25) return false;
      for (const side of [1, -1]) { const h = this.wall(side); if (!h || w.spent.some(s => s.dot(h.n) > .7)) continue; const into = -(v.x * h.n.x + v.z * h.n.z) / this.speed, want = -(wx * h.n.x + wz * h.n.z) / (mag || 1); if (into < -.12 || into > .88 || want < -.2 || (into < .08 && want < .08 && h.d > .5) || !this.room(h.n, h.n.z * side, -h.n.x * side)) continue; Object.assign(w, { on: true, t: 0, side, d: h.d }); w.n.copy(h.n); w.spent.push(h.n.clone()); v.y = Math.max(v.y, 3.3); this.buf = 0; this.jumped = true; break; }
      if (!w.on) return false;
    }
    const h = this.wall(w.side, 1.1); w.t += dt; if (!h || h.n.dot(w.n) < .6 || w.t > 1.75 || mag < .3 || !this.room(h.n, h.n.z * w.side, -h.n.x * w.side) || (wx * w.n.x + wz * w.n.z) / (mag || 1) > .75) { w.on = false; w.again = .3; w.grace = .12; return false; }
    w.n.lerp(h.n, damp(14, dt)).normalize(); w.d = h.d; const tx = w.n.z * w.side, tz = -w.n.x * w.side, yaw = Math.atan2(tx, tz); // along the wall, with the wall on the side it started on
    if (this.buf > 0) return kick();
    this.yaw += angDiff(this.yaw, yaw) * damp(16, dt); const sp = 7.4, in_ = (h.d - R - .05) * 9; v.x = lerp(v.x, tx * sp - w.n.x * in_, damp(14, dt)); v.z = lerp(v.z, tz * sp - w.n.z * in_, damp(14, dt)); this.speed = Math.hypot(v.x, v.z); v.y -= (3.6 + w.t * 1.6) * dt; this.fall = 0;
    w.ph += dt * this.speed; if (w.ph > 1.5) { w.ph = 0; G.snd.foot('hard', .9); } return true;
  }
  /** Puts the player at a point in the air, for being carried. */
  carry(x: number, y: number, z: number) { if (Math.hypot(x - this.p.x, z - this.p.z) > 25) G.net?.tp(x, y, z); this.p.set(x, y, z); this.vis.copy(this.p); this.v.set(0, 0, 0); this.fall = 0; const t = { x, y: y + FOOT, z }; this.body.setTranslation(t, false); this.body.setNextKinematicTranslation(t); }
  /** True while a ragdoll has the body. Input is ignored until the get-up ends. */
  rag = false; /** Set for one frame when a full sprint ends against a wall. */ bump = false;
  private emo?: { clip: string; until: number };
  /** A gesture for a number of seconds, or until the player moves when that is 0. */
  emote(clip: string, sec: number) { this.emo = { clip, until: sec ? G.t + sec : 0 }; this.person.play(clip, .2); }
  face(x: number, z: number) { this.yaw = Math.atan2(x - this.p.x, z - this.p.z); }
  private up = 1; /** back: gets up behind the seat, as at a table. */
  sit(x: number, y: number, z: number, yaw: number, back = false) { this.mode = 'sit'; this.up = back ? -1 : 1; this.sitAt = new THREE.Vector3(x, y, z); this.yaw = yaw; this.person.play('Sitting_Idle_Loop', .3); this.col.setEnabled(false); }
  stand() { if (this.mode !== 'sit') return; this.mode = 'foot'; this.col.setEnabled(true); const s = this.sitAt!; const k = .55 * this.up; this.teleport(s.x + Math.sin(this.yaw) * k, s.y, s.z + Math.cos(this.yaw) * k); }
  /** Puts a ride that has sunk into the ground back on top of it. The solver can let the capsule slip into the terrain mesh, after which it no longer counts as grounded and keeps falling. */
  unsink() { const ty = G.world.T.at(this.p.x, this.p.z); if (ty <= G.world.meta.lake - .5 || this.p.y >= ty - .02 || this.p.y < ty - 4) return; const q = { x: this.p.x, y: ty + .02 + FOOT, z: this.p.z }; this.p.y = ty + .02; this.body.setTranslation(q, true); this.body.setNextKinematicTranslation(q); this.ground = true; }
  /** Slides the capsule by a desired motion; shared with boards, bikes and scooters. */
  move(d: THREE.Vector3) {
    this.cc.computeColliderMovement(this.col, d, undefined, grp(CG.CHAR, this.filter)); const m = this.cc.computedMovement(), t = this.body.translation(), n = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z }; if (this.cc.computedGrounded() && !G.suz?.inside) { const g = G.world.T.at(n.x, n.z) + FOOT; if (n.y < g && n.y > g - .4) n.y = g; } /* the solver lets a resting capsule creep into the terrain mesh */ this.body.setNextKinematicTranslation(n); this.body.setTranslation(n, false); this.p.set(n.x, n.y - FOOT, n.z); this.ground = this.cc.computedGrounded();
    return { x: m.x, y: m.y, z: m.z, hits: this.cc.numComputedCollisions() };
  }
  update(dt: number) {
    const I = G.input, pr = this.person, free = this.mode === 'foot' && !this.frozen && !this.rag;
    if (this.mode === 'foot') {
      const a = free ? I.axis() : { x: 0, y: 0 }, mag = Math.hypot(a.x, a.y), run = I.held('sprint') && mag > .3, slow = I.held('walk'); let sp = mag * (run ? 6.6 : slow || mag < .55 ? 1.5 : 3.5) * this.pace; if (this.noclip) sp *= 8;
      const sn = Math.sin(this.cy), cs = Math.cos(this.cy), wx = (-sn * a.y + cs * a.x) * 1, wz = (-cs * a.y - sn * a.x) * 1, l = mag || 1; const k = damp(this.ground ? sp > this.speed ? 9 : 13 : this.wr.lock > 0 ? 0 : 2.2, dt); this.v.x = lerp(this.v.x, wx / l * sp, k); this.v.z = lerp(this.v.z, wz / l * sp, k); this.speed = Math.hypot(this.v.x, this.v.z);
      if (mag > .1 && this.wr.lock <= 0) this.yaw += angDiff(this.yaw, Math.atan2(wx, wz)) * damp(11, dt); else if (this.first) this.yaw += angDiff(this.yaw, this.cy + Math.PI) * damp(9, dt);
      this.coyote = this.ground ? .12 : this.coyote - dt; this.buf = free && I.consume('jump') ? .13 : this.buf - dt; const wall = this.wallrun(dt, wx, wz, mag, run, free); if (this.buf > 0 && this.coyote > 0) { this.v.y = 5.6; this.buf = 0; this.coyote = 0; this.ground = false; this.jumped = true; pr.play('Jump_Loop', .08); G.snd.foot('jump', 1); }
      { const F = this.flip, go = F.ask(free && I.consume('flip'), dt) || (free && this.jumped && I.held('flip') && this.v.y > 5); if (go && !this.ground && !F.on) { let v = this.v.y; if (this.jumped && !F.n && v > -1.5) v = Math.max(v, v > 1.5 ? 7.2 : 5.5); if (v > 0) v = this.rise(v, 1.75, 16.5, this.speed); if (F.start(v, this.p.y - this.floor(this.p.x, this.p.y + .4, this.p.z, 60), 16.5)) { this.v.y = v; G.snd.foot('jump', 1); } } }
      if (this.ground && this.v.y <= 0) { this.jumped = false; if (this.flip.n && !this.flip.on) { G.game.flip(this.flip.n); this.flip.n = 0; } if (this.fall > 5) { pr.once('Jump_Land', undefined, 1.5); G.snd.foot('land', Math.min(2, this.fall / 6)); this.shake = Math.min(.5, this.fall * .02); } this.fall = 0; this.v.y = -2; } else if (!wall) { this.v.y -= 16.5 * dt; this.fall = Math.max(this.fall, -this.v.y); }
      const y0 = this.p.y, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), al = (this.v.x * fx + this.v.z * fz) * dt, out = this.flip.on ? this.clear(fx, fz, al, .95, dt) - al : 0, /* pressing hard into a slope would eat the step up it; snapping keeps the feet down */ fallV = this.ground && this.v.y <= 0 && this.v.y >= -2 ? -.2 : this.v.y, m = this.move(new THREE.Vector3(this.v.x * dt + fx * out, fallV * dt, this.v.z * dt + fz * out)), real = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4); if (wall && this.v.y > 0 && m.y < this.v.y * dt * .3) this.v.y = 0; if (wall && this.wr.t > .15 && real < this.speed * .4) { this.wr.on = false; this.wr.again = .3; } this.bump = !this.rag && this.ground && !this.flip.on && !wall && run && this.speed > 5.8 && real < this.speed * .18; if (real < this.speed * .5 && this.ground) { const f = Math.max(.25, real / (this.speed || 1)); this.v.x *= lerp(1, f, .3); this.v.z *= lerp(1, f, .3); }
      if (!G.suz?.inside) { const ty = G.world.T.at(this.p.x, this.p.z); if (this.p.y < ty - .35 && this.p.y > ty - 2.5 && ty > G.world.meta.lake - .5) { this.v.y = 0; this.fall = 0; this.ground = true; this.p.y = ty + .02; const q = { x: this.p.x, y: this.p.y + FOOT, z: this.p.z }; this.body.setTranslation(q, true); this.body.setNextKinematicTranslation(q); } if (this.p.y < ty - 2.5 || (this.p.y < G.world.meta.lake - 1.2)) { const s = G.s; if (this.p.y < G.world.meta.lake - 1.2) G.ui.toast('Out of the lake'); this.teleport(s.x, Math.max(G.world.T.at(s.x, s.z), G.world.meta.lake) + .4, s.z); } else if (this.ground && G.world.ready(this.p.x, this.p.z) && ty > G.world.meta.lake) { G.s.x = this.p.x; G.s.z = this.p.z; G.s.y = this.p.y; } }
      const s = this.speed; if (this.emo && (s > .25 || !this.ground || (this.emo.until && G.t > this.emo.until))) this.emo = undefined; if (this.emo) pr.play(this.emo.clip, .25); else if (this.ground && !this.frozen) { if (s < .25) pr.play('Idle_Loop', .25); else if (s < 2) pr.play('Walk_Loop', .2, s / 1.35); else if (s < 5) pr.play('Jog_Fwd_Loop', .18, s / 3.3); else pr.play('Sprint_Loop', .18, s / 6.4); } else if (wall) pr.play('Sprint_Loop', .12, s / 6.4); else if (this.fall > 2.5 || this.v.y > 1) pr.play('Jump_Loop', .15);
      if (this.ground && s > .4) { this.step += s * dt; const st = s < 2 ? .72 : s < 5 ? 1.15 : 1.6; if (this.step > st) { this.step = 0; G.snd.foot(this.surface(), s < 2 ? .45 : s < 5 ? .75 : 1); } } G.s.stats.walked = (G.s.stats.walked ?? 0) + real * dt;
      this.vis.x = this.p.x; this.vis.z = this.p.z; const dy = this.p.y - this.vis.y; this.vis.y += Math.abs(dy) > 1 || !this.ground ? dy : dy * damp(18, dt); void y0; pr.root.position.copy(this.vis); pr.root.rotation.set(0, this.yaw, 0);
    } else if (this.mode === 'sit') { const s = this.sitAt!; this.p.copy(s); this.vis.copy(s); pr.root.position.copy(s); pr.root.rotation.set(0, this.yaw, 0); this.speed = 0; const a = I.axis(); if (!this.frozen && (Math.hypot(a.x, a.y) > .5 || I.consume('jump'))) this.stand(); }
    else if (this.mode === 'busy') { this.vis.copy(this.p); pr.root.position.copy(this.p); pr.root.rotation.set(0, this.yaw, 0); }
    pr.update(dt); { const F = this.flip, was = F.on; if (this.mode !== 'foot') { if (was && this.mode !== 'vehicle') endPose(pr); F.reset(); } else if (was) { F.step(dt, this.ground); if (F.on) { F.apply(pr.root, 1); tuck(pr, F.a); } else endPose(pr); } const w = this.wr, k0 = w.k; if (this.mode !== 'foot' || F.on) { if (k0 && !F.on && this.mode !== 'vehicle') endPose(pr); w.k = 0; if (this.mode !== 'foot') w.on = false; } else { w.k = w.on ? Math.min(1, k0 + dt * 8) : Math.max(0, k0 - dt * 7); if (w.k > 0) wallPose(pr, w.side, w.k, w.n, w.on ? w.d : undefined); else if (k0) endPose(pr); } } pr.root.visible = !(this.first && this.cd < .7) && !(this.mode === 'vehicle' && this.hideBody);
    if (!G.chess?.on && I.consume('light') && this.mode !== 'vehicle') { this.light!.visible = !this.light!.visible; G.snd.ui('click'); } if (this.light!.visible) { const y = this.p.y + 1.45; this.light!.intensity = 26; this.light!.position.set(this.p.x + Math.sin(this.yaw) * .3, y, this.p.z + Math.cos(this.yaw) * .3); this.light!.target.position.set(this.p.x - Math.sin(this.cy) * 8, y - Math.tan(this.cp) * 6, this.p.z - Math.cos(this.cy) * 8); }
  }
  hideBody = false; /** Speed scale on foot: a goose on your heels makes it less than 1. */ pace = 1;
  surface(): string { const w = G.world, c = w.chunkOf(this.p.x, this.p.z); if (!c || this.p.y > w.T.at(this.p.x, this.p.z) + .6) return 'hard'; for (const a of c.data.a ?? []) if ('LWSD'.includes(a.k) && inP(this.p.x, this.p.z, a.p)) { for (const r of c.data.r ?? []) if (near(this.p.x, this.p.z, r.p, r.w / 2)) return 'hard'; return a.k === 'D' ? 'dirt' : 'grass'; } return 'hard'; }
  camera(dt: number) {
    const I = G.input, l = I.look(), c = G.cam; if (!this.frozen || G.ui.photoMode) { this.cy -= l.x; this.cp = clamp(this.cp + l.y, this.first ? -1.25 : -.6, 1.25); } if (this.cy > Math.PI) this.cy -= 6.2832; if (this.cy < -Math.PI) this.cy += 6.2832;
    if (I.wheel && !this.frozen) { this.want = clamp(this.want * (1 + I.wheel * .13), 1.4, 11); } if (I.consume('cam')) { this.first = !this.first; } const veh = this.mode === 'vehicle' ? G.veh.cur : undefined;
    const tgt = new THREE.Vector3(), hb = this.person.bones.Head; if (this.first) { if (veh?.seat) tgt.copy(veh.seat).add(new THREE.Vector3(0, .62, 0)); else tgt.set(this.vis.x + Math.sin(this.yaw) * .12, this.mode === 'sit' ? this.vis.y + 1.2 : this.vis.y + 1.62 * (G.s.look.h ?? 1), this.vis.z + Math.cos(this.yaw) * .12); } else if (veh) tgt.set(veh.pos.x, veh.pos.y + veh.camH, veh.pos.z); else tgt.set(this.vis.x, this.vis.y + (this.mode === 'sit' ? 1.15 : 1.52), this.vis.z); void hb;
    this.head.lerp(tgt, veh || this.first || G.ss.flying ? 1 : damp(22, dt)); if (this.head.distanceTo(tgt) > 3) this.head.copy(tgt);
    if (G.ss.flying && !G.ss.aloft && !I.rmb && Math.abs(l.x) < .0005) { this.idleLook += dt; if (this.idleLook > .9) { this.cy += angDiff(this.cy, G.ss.yaw + Math.PI + .62) * damp(2, dt); this.cp += (.2 - this.cp) * damp(1.2, dt); } } else if (veh && !this.first && !I.rmb && Math.abs(l.x) < .0005 && Math.abs(veh.speed) > 3) { this.idleLook += dt; if (this.idleLook > (veh.kind === 'board' ? .35 : 1.1) /* tricks need the hand that would hold the mouse */) this.cy += angDiff(this.cy, veh.yaw + (veh.speed < -1 ? 0 : Math.PI)) * damp(2.6, dt); } else this.idleLook = 0;
    const w = this.first ? 0 : veh ? veh.camD * (this.want / 4.2) : G.ss.flying ? Math.max(5.4, this.want) : this.want, cp = Math.cos(this.cp), dir = new THREE.Vector3(Math.sin(this.cy) * cp, Math.sin(this.cp), Math.cos(this.cy) * cp); let d = w;
    const from = this.head.clone(); if (!this.first && !veh) { const sh = .34; from.x += Math.cos(this.cy) * sh * (this.mode === 'sit' ? 0 : 1); from.z -= Math.sin(this.cy) * sh * (this.mode === 'sit' ? 0 : 1); }
    if (w > 0) { const mask = this.solid, h = G.phys.castShape({ x: from.x, y: from.y, z: from.z }, { x: 0, y: 0, z: 0, w: 1 }, dir, new G.R.Ball(.16), 0, w, true, undefined, grp(CG.CHAR, mask)); if (h) d = Math.max(.35, h.time_of_impact - .05); }
    this.cd = d < this.cd ? lerp(this.cd, d, damp(30, dt)) : lerp(this.cd, d, damp(5, dt)); if (this.cd > d + .02 && d < w) this.cd = d; c.position.copy(from).addScaledVector(dir, this.cd); if (!G.suz?.inside) c.position.y = Math.max(c.position.y, G.world.T.at(c.position.x, c.position.z) + .25);
    if (this.first && this.mode === 'foot' && this.speed > .5) { this.bob += this.speed * dt * 2.1; c.position.y += Math.sin(this.bob * 2) * .022; } if (this.shake > .002 && G.set.shake) { c.position.x += (Math.random() - .5) * this.shake * .3; c.position.y += (Math.random() - .5) * this.shake * .3; } this.shake *= 1 - damp(7, dt);
    c.lookAt(c.position.x - dir.x, c.position.y - dir.y, c.position.z - dir.z); this.roll = lerp(this.roll, this.wr.on && G.set.shake ? this.wr.side * -.09 * Math.cos(angDiff(this.cy + Math.PI, this.yaw)) : 0, damp(7, dt)); if (Math.abs(this.roll) > .001) c.rotateZ(this.roll); const f = G.set.fov + (veh ? Math.min(14, Math.abs(veh.speed) * .42) + (veh.fov ?? 0) : G.ss.flying ? Math.min(16, G.ss.speed * .16) : this.speed > 5.5 ? 4 : 0); this.fov = lerp(this.fov, G.ui.photoMode ? G.ui.zoom : f, damp(5, dt)); if (Math.abs(c.fov - this.fov) > .05) { c.fov = this.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  private idleLook = 0; private roll = 0;
}
function inP(x: number, z: number, p: number[]) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; }
function near(x: number, z: number, p: number[], w: number) { for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = clamp(((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); if ((x - p[i] - dx * t) ** 2 + (z - p[i + 1] - dz * t) ** 2 < w * w) return true; } return false; }
