/** How a skateboard and the person on it look: the board's own turns, where feet and hands go, and every grab. Used for the player (skate.ts) and for everyone else on a board (net/others.ts).
 * Stance: the rider stands side-on, feet over the two truck bolts, toes pointing across the board. Regular rides left foot forward, goofy right foot forward.
 * Pushing: the back foot steps off on the toe side, pushes back along the ground and returns to the tail while the front foot turns to point forward. */
import * as THREE from 'three';
import type { Person } from '../npc/chars';
import type { Baked } from '../core/assets';
import type { State } from '../net/proto';
import { angDiff, clamp } from '../core/ctx';
import { aim, grip, lean, limb } from '../npc/pose';
import { fit, keepPose, unpose, type RideState } from './ride';
import { GRAB, TURNS } from './tricks';

const V3 = THREE.Vector3, TAU = Math.PI * 2, mix = (a: number, b: number, t: number) => a + (b - a) * t, ss = (t: number) => t * t * (3 - 2 * t);
const T = new V3(), P = new V3(), S = new V3(), C0 = new V3(), C1 = new V3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), qb = new THREE.Quaternion(), E = new THREE.Euler();
/** Where the feet stand along the board, in metres from its middle. */
const NOSE = .2, TAIL = -.21;

/** How a grab looks. hands: [1 front or -1 back, toward the toes, toward the nose], a place on the board. up, out (toward the toes), along (toward the nose), roll (heel edge up), pitch (nose up): how the board is pulled.
 * bend: how low the hips are, fold: chest to the knees, side: shoulders toward the nose. feet: where they stand along the board. front, back: where a foot goes that leaves the board, as [toes, up, nose]. */
interface Grip { hands: [number, number, number][]; up: number; out?: number; along?: number; roll?: number; pitch?: number; bend: number; fold: number; side: number; feet?: [number, number]; front?: [number, number, number]; back?: [number, number, number] }
/** By trick number, in the order of GRABS in tricks.ts: Melon, Method, Indy, Stiffy, Nosegrab, Rocket Air, Tailgrab, One Foot Tailgrab, Japan, One Foot Japan, Madonna, Judo, Benihana, Sacktap, Airwalk, Christ Air. */
const GRIPS: Record<number, Grip> = {
  16: { hands: [[1, -.1, .02]], up: .24, roll: .25, bend: .34, fold: .62, side: .1 },
  17: { hands: [[1, -.1, .1]], up: .42, out: -.3, roll: 1.15, bend: .04, fold: -.2, side: .1 },
  18: { hands: [[-1, .1, -.03]], up: .24, roll: -.2, bend: .34, fold: .62, side: -.1 },
  19: { hands: [[-1, .1, -.02]], up: .34, out: .38, roll: -.75, bend: .3, fold: .95, side: -.05 },
  20: { hands: [[1, .02, .38]], up: .24, pitch: .12, bend: .34, fold: .5, side: .55 },
  21: { hands: [[1, -.05, .4], [-1, .06, .37]], up: .2, pitch: .7, bend: .34, fold: .85, side: .4, feet: [-.08, -.3] },
  22: { hands: [[-1, .02, -.38]], up: .24, pitch: .2, bend: .34, fold: .5, side: -.55 },
  23: { hands: [[-1, .02, -.38]], up: .28, pitch: .35, bend: .3, fold: .45, side: -.5, front: [.16, -.06, .34] },
  24: { hands: [[1, .1, .06]], up: .42, out: -.24, roll: .8, bend: .16, fold: .35, side: .1 },
  25: { hands: [[1, .1, .06]], up: .42, out: -.2, roll: .7, bend: .16, fold: .35, side: .1, back: [-.05, -.42, -.3] },
  26: { hands: [[1, -.08, .28]], up: .3, pitch: .3, bend: .3, fold: .5, side: .35, front: [-.24, -.42, -.02] },
  27: { hands: [[1, -.1, .06]], up: .28, roll: .2, bend: .3, fold: .5, side: .1, front: [.46, -.06, .16] },
  28: { hands: [[-1, .02, -.36]], up: .34, pitch: .45, bend: .26, fold: .4, side: -.45, back: [-.08, -.5, -.34] },
  29: { hands: [[1, 0, .34], [-1, 0, -.34]], up: .5, bend: .12, fold: .45, side: 0, front: [.02, -.34, .3], back: [.02, -.34, -.3] },
  30: { hands: [[1, 0, .38]], up: .3, pitch: .1, bend: .16, fold: .3, side: .45, front: [.42, -.12, -.06], back: [-.38, -.2, .04] },
  31: { hands: [[-1, 0, .02]], up: 1.05, along: -.66, pitch: 1.45, bend: 0, fold: 0, side: 0, feet: [.07, -.07], front: [0, -1.05, .66], back: [0, -1.05, .66] },
};

/** The board's own turn under the rider. turn holds how far around it has come; without it, as for other players, that follows from the trick's number and how far through it they are. */
export function boardTrick(m: THREE.Object3D, s: RideState) {
  const k = s.tk ?? 0, p = s.tp ?? 0, F = s.goofy ? 1 : -1, g = GRIPS[k], e = g ? ss(Math.min(1, p)) : 0, U = TURNS[k] ?? TURNS[0], t = s.turn, tilt = s.tilt ?? 0, roll = F * TAU * (t ? t[0] : U[0] * p), wrap = TAU * (t ? t[2] : U[2] * p);
  m.rotation.set(-(s.pop ?? 0) - tilt - wrap - (g?.pitch ?? 0) * e, F * TAU * (t ? t[1] : U[1] * p), roll - F * (g?.roll ?? 0) * e, 'YXZ');
  // it turns about the deck; in an impossible it goes around the back foot, and tilted it stands on the wheels that stay down
  C0.set(0, tilt && !roll ? 0 : .09, wrap ? -.13 : tilt ? -.2 * Math.sign(tilt) : 0); m.position.copy(C0).sub(C1.copy(C0).applyEuler(m.rotation));
  if (g) { m.position.x += F * (g.out ?? 0) * e; m.position.y += g.up * e; m.position.z += (g.along ?? 0) * e; } else if (k) m.position.y += Math.sin(Math.min(1, p) * Math.PI) * .14;
}

/** Poses a rider on a skateboard. g is the board's group, whose first child boardTrick has turned; call after the mixer has run. */
export function skatePose(pr: Person, b: Baked, g: THREE.Object3D, s: RideState) {
  unpose(pr); const f = fit('board', b), B = pr.bones, it = pr.inner, root = pr.root, sc = it.scale.y, F = s.goofy ? 1 : -1, fr = s.goofy ? 'r' : 'l', bk = s.goofy ? 'l' : 'r', m = g.children[0], H = GRIPS[s.tk ?? 0], e = H ? ss(Math.min(1, s.tp ?? 0)) : 0, [fz, bz] = s.feet ?? (e ? H?.feet : undefined) ?? [NOSE, TAIL];
  g.updateWorldMatrix(true, false); root.position.copy(g.position); root.quaternion.copy(g.quaternion); it.rotation.set(0, 0, 0); it.position.set(0, 0, 0); root.updateWorldMatrix(true, true);
  const gq = g.getWorldQuaternion(new THREE.Quaternion()), W = (x: number, y: number, z: number) => g.localToWorld(T.set(x, y, z)), D = (x: number, y: number, z: number) => P.set(x, y, z).normalize().applyQuaternion(gq);
  /** A point on the board, wherever it has turned to. */ const on = (x: number, y: number, z: number) => C1.set(x, y, z).applyQuaternion(m.quaternion).add(m.position);
  const flat = { l: B.foot_l.getWorldQuaternion(new THREE.Quaternion()), r: B.foot_r.getWorldQuaternion(new THREE.Quaternion()) }, rootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert(), /** How firmly the feet follow the board: fully in a grab or on two wheels, not while it flips. */ stick = s.tilt ? 1 : e;
  // the foot keeps its resting shape, turned by yaw in the board's frame (0: toes to the nose) and tipped by pitch. along: where it stands on the board, off: where it goes instead
  const foot = (k: 'l' | 'r', x: number, y: number, z: number, yaw: number, pitch: number, pole: THREE.Vector3, along: number, off?: [number, number, number]) => {
    let hold = stick; if (stick) { on(x, f.deck, along); x = mix(x, C1.x, stick); y = mix(y, C1.y, stick); z = mix(z, C1.z, stick); if (off) { x += F * off[0] * e; y += off[1] * e; z += off[2] * e; hold = 0; } }
    limb(B['thigh_' + k], B['calf_' + k], B['foot_' + k], W(x, y + .075, z), pole.clone(), S.set(1, 0, 0).applyQuaternion(it.getWorldQuaternion(q1))); q0.copy(rootInv).multiply(flat[k]); q1.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')); const w = gq.clone().multiply(qb.identity().slerp(m.quaternion, hold)).multiply(q1).multiply(q0); B['calf_' + k].getWorldQuaternion(q0); B['foot_' + k].quaternion.copy(q0.invert().multiply(w)); B['foot_' + k].updateWorldMatrix(false, true);
  };

  const flip = s.tk && !H ? Math.sin(Math.min(1, s.tp ?? 0) * Math.PI) : 0, up = s.air > 0 ? ss(Math.min(1, s.air / .12)) : 0, vy = s.vy ?? -5, hit = Math.sin(Math.min(1, s.land ?? 0) ** 1.5 * Math.PI) * .13, kick = s.pop ?? 0, carve = Math.abs(s.lean), quick = Math.min(1, s.speed / 9);
  const ph = s.pushing > 0 && !up ? s.pushing % 1 : 0, pu = ph > 0 ? ss(Math.min(1, Math.min(ph, 1 - ph) / .15)) : 0;
  // knees: a little bent always, more when fast, carving, braking, crouching for a pop, landing, balancing, and pulled up at the top of a jump
  const tuck = up * Math.max(.1 + .16 * (1 - Math.min(1, Math.abs(vy) / 4.5)), flip * .3), bend = mix(.1 + quick * .04 + carve * .16 + (s.crouch ?? 0) * .2 + (s.brake ?? 0) * .06 + (s.bal ? .07 : 0) + (s.pump ?? 0) * .14 + hit + tuck, H?.bend ?? 0, e), fold = (H?.fold ?? 0) * e, side = F * (H?.side ?? 0) * e, cr = bend * sc * (1 - pu * .45), stand = 1 - e;
  const face = mix(F * Math.PI / 2, F * .3, pu); it.rotation.y = face;
  // the model's hips sit behind its origin, so the origin moves toward the toes to keep the hips over the board
  it.position.set(F * (.07 - .05 * bend - .16 * fold) - s.lean * .09, f.deck - cr + up * .02, mix((fz + bz) / 2 * stand - .005, NOSE - .03, pu)); root.updateWorldMatrix(false, true);
  // hips and shoulders side-on, the chest opens a little toward the nose, the head turns to look where the board goes
  const twist = s.look === undefined ? -face * (1 - Math.max(0, fold) * .5) : clamp(angDiff(face, s.look), -1.9, 1.9), sway = s.sway ?? 0;
  lean(pr, 'pelvis', bend * .3 * stand + pu * .1 + fold * .5); lean(pr, 'spine_01', .02 + bend * .15 * stand + pu * .15 + fold * .3, twist * .08 + sway * .22, -s.lean * .22 + side * .3); lean(pr, 'spine_02', .01 + bend * .1 * stand + pu * .08 + fold * .25, twist * .1 + sway * .25, side * .3); lean(pr, 'spine_03', .02 + fold * .2, twist * .08 + sway * .2, side * .25); lean(pr, 'neck_01', -bend * .3 * stand - pu * .12 - fold * .35, twist * .3); lean(pr, 'Head', -.04 - bend * .25 * stand - pu * .15 - fold * .35, twist * .32 - sway * .5);
  const lift = up * (tuck * .55 + flip * .16) * stand, toe = F * Math.PI / 2, out = s.tk === 14 ? flip : 0;
  // front foot: over the front bolts, angled a little toward the nose; it slides up the nose as the tail pops, and shoots out over it in an ollie north
  foot(fr, F * (.06 * out - .01), f.deck + lift + Math.sin(kick) * .2 + out * .06, fz + Math.sin(kick) * .06 + out * .4, mix(toe - F * .4, F * .12, pu), -kick * .45 - out * .5, D(mix(F, F * .25, pu), .15, mix(.35, 1, pu)), fz, H?.front);
  // back foot: on the tail, square across the board, or out pushing
  let x = 0, y = f.deck + lift - Math.sin(kick) * .1, z = bz, yaw = toe - F * .12, pt = 0;
  if (ph > 0) { const out = F * .2; if (ph < .22) { const k = ss(ph / .22); x = out * k; y = mix(f.deck, 0, k) + Math.sin(k * Math.PI) * .08; z = mix(TAIL, .2, k); yaw = mix(toe, F * .1, k); } else if (ph < .62) { const k = (ph - .22) / .4; x = out; y = 0; z = mix(.2, -.55, k); yaw = F * .1; pt = Math.max(0, k - .5) * 1.2; } else { const k = ss((ph - .62) / .38); x = out * (1 - k); y = mix(.02, f.deck, k) + Math.sin(k * Math.PI) * .14; z = mix(-.55, TAIL, k); yaw = mix(F * .1, toe - F * .12, k); pt = .6 * (1 - k); } }
  foot(bk, x, y, z, yaw, pt, D(mix(F, F * .2, pu), .15, mix(-.35, .5, pu)), bz, H?.back);
  // arms loose at the sides, out for balance when fast, carving, on a rail or in the air, swinging against the pushing leg, and one or both on the board in a grab
  const open = Math.max(s.bal ? 1.25 : 0, Math.min(1, quick * .25 + carve * 1.5 + up * .8 + hit * 3)), sw = Math.sin((ph - .1) * TAU) * pu, br = Math.sin(s.t * 1.7) * .01;
  for (const [k, n] of [[fr, 1], [bk, -1]] as const) {
    const sh = g.worldToLocal(B['upperarm_' + k].getWorldPosition(T)).clone(), reach = .5 * sc, h = H?.hands.find(q => q[0] === n), free = h ? 0 : e;
    let tx = sh.x + F * mix(.08, .16, open) * (n > 0 ? 1 : .6), ty = sh.y - reach * mix(.92, .55, open) + br + .34 * free, tz = sh.z + n * mix(.06, .3, open) + n * sw * .22 + n * .12 * free; if (h) { on(F * h[1], f.deck, h[2]); tx = mix(tx, C1.x, e); ty = mix(ty, C1.y, e); tz = mix(tz, C1.z, e); }
    limb(B['upperarm_' + k], B['lowerarm_' + k], B['hand_' + k], W(tx, ty, tz), D(-F * .5, -.3, n * .6)); const far = h ? 0 : Math.min(1, Math.max(open - .25, e) * 1.2); aim(B['hand_' + k], B['middle_01_' + k], D(F * mix(.15, .3, far), mix(-1, -.25, far), n * mix(h ? .2 * stand : .2, 1, far))); grip(pr, k, h ? mix(.25, .9, e) : .25);
  }
  keepPose(pr);
}

/** Reads another player's board from their movement packet, the other end of Skate.wire(). On the ground the trick number says how the board stands: 1 nose up, 2 nose down, 3 level on a rail. */
export function readBoard(t: RideState, s: State) {
  const k = s.tk ?? 0, held = s.ground && k > 0; t.tk = held ? 0 : k; t.tp = t.tk ? Math.min(1, s.trick / (TAU * (k < GRAB ? 1 : .98))) : 0; t.tilt = held && k < 3 ? s.trick * (k === 1 ? 1 : -1) : 0; t.bal = held; t.goofy = !!s.goofy; t.crouch = t.brake = 0;
}
