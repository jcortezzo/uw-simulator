/** Everything with wheels: parked cars, traffic, the player's ride, Lemon scooters, bikes and boards. */
import { Signals } from '../world/signals';
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { G, angDiff, clamp, damp, emit, lerp } from '../core/ctx';
import { CG, grp } from '../world/world';
import { Pool } from '../world/kit';
import { loadBaked, type Baked } from '../core/assets';
import { hash } from '../world/types';
import { blockedAt } from '../npc/mass';
import { Flip, WRAP, endPose, ridePose, wallSeat, type RideState } from './ride';
import { Skate } from './skate';
import { Drive } from './drive';
import { skids } from './skid';
import { push, type Box } from './hit';
import { helm } from './racer';
import { CARS, DRIVING, PAINT, PARKED, SECRET, WIRE, loadVehicles, rideMesh } from './models';
import { JOKES, SEAT } from './jokes';
import { trails } from './trail';

export interface NavEdge { a: number; b: number; p: number[]; l: number; w: number; c: string; o?: number; la?: number; n?: string; y?: number[]; s?: number }
export interface NavGraph { n: number[]; e: NavEdge[]; adj: number[][] }
export interface Ride { kind: 'bike' | 'scooter' | 'board' | 'car'; type: string; pos: THREE.Vector3; yaw: number; speed: number; camH: number; camD: number; /** Extra field of view, in degrees. */ fov?: number; seat?: THREE.Vector3; group: THREE.Group; color: string; /** How far the nose is turned from the way it is going. */ slip: number; /** +1 or -1 while drifting. */ drift: number; charge: number; marking: boolean }
import { CityBuses } from './citybus';
interface Car { type: string; color: number; e: number; d: 1 | -1; s: number; v: number; next: [number, 1 | -1] | null; p: THREE.Vector3; yaw: number; pitch: number; max: number; wait: number; col?: RAPIER.Collider; lock?: number; honk: number; roll: number; /** How long it has been letting others by. */ held?: number; /** City buses: the last stop served, and how long this one has been waiting. */ served?: string; rest?: number }


export function graph(g: { n: number[]; e: NavEdge[] }): NavGraph { const adj: number[][] = Array.from({ length: g.n.length / 2 }, () => []); g.e.forEach((e, i) => { adj[e.a].push(i); if (e.b !== e.a) adj[e.b].push(i); }); return { ...g, adj }; }
/** Point and direction at distance s along an edge polyline. */
export function along(e: NavEdge, s: number, o: { x: number; z: number; dx: number; dz: number; y?: number }) {
  const p = e.p; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz) || 1e-6; if (s <= l || i + 5 >= p.length) { const t = clamp(s / l, 0, 1); o.x = p[i] + dx * t; o.z = p[i + 1] + dz * t; o.dx = dx / l; o.dz = dz / l; o.y = e.y ? lerp(e.y[i / 2] ?? e.y[0], e.y[i / 2 + 1] ?? e.y[0], t) : undefined; return o; } s -= l; } return o;
}

const LEMON = new THREE.Color('#f5d90a');
export class Vehicles {
  cur?: Ride; /** Held on the start line. */ hold = false; private land = 0; car!: NavGraph; sig?: Signals; traffic: Car[] = []; private pools: Record<string, Pool> = {}; private tm: Record<string, THREE.InstancedMesh[]> = {}; private parked = new Map<string, { x: number; z: number; y: number; rot: number; type: string; color: number; gone?: boolean; col?: RAPIER.Collider }[]>(); scooters = new Map<string, { x: number; y: number; z: number; rot: number; gone?: boolean; c?: string }[]>(); bikes = new Map<string, { x: number; y: number; z: number; rot: number; c: number; gone?: boolean }[]>(); private sPool!: Pool; private sFar!: Pool; private bFar!: Pool; private bPool!: Pool; private RB: Record<string, Baked> = {}; private ride?: THREE.InstancedMesh; private lean = 0; private roll = 0; private st?: RideState; private air = 0; private vy = 0; private lockN = new Map<number, number>(); private M = new THREE.Matrix4(); private lastHit = 0; private spawnT = 0; hazard: { x: number; z: number }[] = []; blocked = 0;
  async init() {
    const n = await (await fetch('data/nav.json')).json(); this.car = graph(n.car); this.mapLanes(); this.sig = new Signals(n.sig); this.city(n, await (await fetch('data/nav_outer.json')).json()); this.city(n, await (await fetch('data/roads_wide.json')).json(), false); this.car = graph(n.car); G.crowd.graph = graph(n.ped);
    await loadVehicles(); for (const [k, f] of [['bike', 'bikeA'], ['scooter', 'scooter'], ['board', 'board']]) this.RB[k] = await loadBaked(f);
    for (const t of new Set([...PARKED, ...JOKES, SECRET])) { const b = CARS[t].b; this.pools[t] = new Pool(G.scene, [{ g: b.g, m: b.m }], 26, 30, true, true); this.pools[t + '+'] = new Pool(G.scene, [{ g: b.lod!, m: b.m }], 110, 260, true, true, 30); }
    for (const t in CARS) { if (t in SEAT) continue; /* nobody else drives these */ const b = CARS[t].b; this.tm[t] = [b.g, b.lod ?? b.g].map((g, i) => { const q = g.clone(), n = i ? 16 : 10; q.setAttribute('aRoll', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); const m = new THREE.InstancedMesh(q, b.roll, n); m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); G.scene.add(m); return m; }); }
    const S = this.RB.scooter, B = this.RB.bike; this.sPool = new Pool(G.scene, [{ g: S.g, m: S.m }], 60, 28, true, true); this.sFar = new Pool(G.scene, [{ g: S.lod!, m: S.m }], 120, 120, true, true, 28); this.bPool = new Pool(G.scene, [{ g: B.g, m: B.m }], 40, 18, true, true); this.bFar = new Pool(G.scene, [{ g: B.lod!, m: B.m }], 160, 90, false, true, 18);
  }
  /** Joins the streets of the surrounding city to the campus network where they meet, and gives each of them a sidewalk to walk on. */
  private city(n: { car: { n: number[]; e: NavEdge[] }; ped: { n: number[]; e: NavEdge[] } }, o: { n: number[]; e: [number, number, number[], number, number, string, number, number, number[]?][] }, walks = true) {
    const k = (x: number, z: number) => Math.round(x * 2) + '_' + Math.round(z * 2), at = new Map<string, number>(), N = n.car.n; for (let i = 0; i < N.length; i += 2) for (const [a, b] of [[0, 0], [.2, 0], [-.2, 0], [0, .2], [0, -.2]]) at.set(k(N[i] + a, N[i + 1] + b), i / 2);
    const id: number[] = []; for (let i = 0; i < o.n.length; i += 2) { let m = at.get(k(o.n[i], o.n[i + 1])); if (m === undefined) { m = N.length / 2; N.push(o.n[i], o.n[i + 1]); } id.push(m); }
    const have = new Set(n.car.e.map(e => Math.min(e.a, e.b) + '_' + Math.max(e.a, e.b))), P = n.ped, pid = new Map<number, number>(), foot = (i: number) => { let p = pid.get(i); if (p === undefined) { p = P.n.length / 2; P.n.push(N[i * 2], N[i * 2 + 1]); pid.set(i, p); } return p; };
    const own = P.n.length / 2, used = new Uint8Array(own); for (const e of P.e) used[e.a] = used[e.b] = 1;
    for (const [a, b, p, l, w, c, one, la, y] of o.e) {
      const A = id[a], B = id[b]; if (have.has(Math.min(A, B) + '_' + Math.max(A, B))) continue; const e: NavEdge = { a: A, b: B, p, l, w, c }; if (one) e.o = 1; if (la !== 2) e.la = la; if (y) e.y = y; n.car.e.push(e); if (!walks || c === 'mot' || l < 4) continue;
      for (const s of c === 'res' || c === 'unc' ? [hash(a, b) > .5 ? 1 : -1] : [1, -1]) { const q: number[] = [], f = w / 2 + 1.6; for (let i = 0; i < p.length; i += 2) { const u = Math.max(0, i - 2), v = Math.min(p.length - 2, i + 2), dx = p[v] - p[u], dz = p[v + 1] - p[u + 1], d = Math.hypot(dx, dz) || 1; q.push(p[i] - dz / d * f * s, p[i + 1] + dx / d * f * s); } const t: NavEdge = { a: foot(A), b: foot(B), p: q, l, w: 2, c: 'foo', s: 1 }; if (y) t.y = y; P.e.push(t); }
    }
    // Join the outer pavements to the mapped campus paths where they meet, so that people can walk across.
    if (walks) { const C = 25, cell = new Map<string, number[]>(), at2 = (x: number, z: number) => Math.floor(x / C) + '_' + Math.floor(z / C); for (let i = 0; i < own; i++) if (used[i]) { const q = at2(P.n[i * 2], P.n[i * 2 + 1]); (cell.get(q) ?? cell.set(q, []).get(q)!).push(i); }
      for (const t of pid.values()) { const x = P.n[t * 2], z = P.n[t * 2 + 1]; let b = -1, bd = 22; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const m of cell.get(at2(x + i * C, z + j * C)) ?? []) { const d = Math.hypot(P.n[m * 2] - x, P.n[m * 2 + 1] - z); if (d < bd) { bd = d; b = m; } } if (b >= 0) P.e.push({ a: t, b, p: [x, z, P.n[b * 2], P.n[b * 2 + 1]], l: Math.max(.1, bd), w: 2, c: 'foo' }); } }
  }
  /** Where traffic drives, sampled every 2 m: 0 = a lane centre, otherwise half the road width at a centreline. */
  private lanes = new Map<string, [number, number, number][]>();
  private mapLanes() {
    const o = { x: 0, z: 0, dx: 0, dz: 0 }, put = (x: number, z: number, w: number) => { const k = (x >> 4) + '_' + (z >> 4); (this.lanes.get(k) ?? this.lanes.set(k, []).get(k)!).push([x, z, w]); };
    for (const e of this.car.e) { if (e.c === 'ser') continue; const of = this.off(e); for (let s = 0; s <= e.l; s += 2) { along(e, s, o); put(o.x, o.z, e.w / 2); for (const d of e.o ? [0] : [1, -1]) put(o.x - o.dz * d * of, o.z + o.dx * d * of, 0); } }
  }
  /** A parked car may stay if no lane runs through it; only some street spaces are taken. */
  private mayPark(x: number, z: number, rot: number, len: number, w: number) {
    const c = Math.cos(rot), s = Math.sin(rot), a = x >> 4, b = z >> 4; let street = false;
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const [px, pz, hw] of this.lanes.get(i + '_' + j) ?? []) { const dx = px - x, dz = pz - z; if (hw) { if (dx * dx + dz * dz < (hw + 3) ** 2) street = true; } else if (Math.abs(dx * s + dz * c) < len / 2 + 1.4 && Math.abs(dx * c - dz * s) < w / 2 + 1.45) return false; }
    return hash(x * 7 | 0, z * 13 | 0) < (street ? .22 : .4);
  }
  /** Called when a near or far chunk is installed. */
  addChunk(key: string, data: import('../world/types').ChunkData, near: boolean) { if (data.p) this.sig?.place(data.p as never); this.shelters.set(key, (data.p ?? []).filter(p => p[0] === 'busstop').map(p => [p[1], p[2], p[3]] as [number, number, number])); this.stopAt.clear();
    if (!this.bFar) return; // models still loading: start() adds every chunk afterwards
    const T = G.world.T; let l = this.parked.get(key); if (!l) { l = (data.v ?? []).map(([x, z, rot], i) => { const h = hash(x * 10 | 0, z * 10 | 0); return { x, z, y: T.at(x, z), rot: rot + (hash(i, z | 0) > .8 ? Math.PI : 0), type: PARKED[(h * PARKED.length) | 0], color: (hash(z * 10 | 0, i) ** 2 * PAINT.length) | 0 /* mostly silver, white, black and grey */ }; }).filter(c => this.mayPark(c.x, c.z, c.rot, CARS[c.type].len, CARS[c.type].w)); this.parked.set(key, l); }
    for (const c of l) { if (c.col) { G.phys.removeCollider(c.col, false); c.col = undefined; } if (near && !c.gone) c.col = this.box(c.type, c.x, c.y, c.z, c.rot); } this.syncParked(key);
    if (!this.scooters.has(key)) { const s: { x: number; y: number; z: number; rot: number }[] = [], b: { x: number; y: number; z: number; rot: number; c: number }[] = []; for (const p of data.p ?? []) if (p[0] === 'bikerack') { const h = hash(p[1] | 0, p[2] | 0), at = (o: number, f: number): [number, number] => [p[1] + Math.cos(p[3]) * o + Math.sin(p[3]) * f, p[2] - Math.sin(p[3]) * o + Math.cos(p[3]) * f]; for (let i = 0; i < 4; i++) if (hash(i + (p[1] | 0), 3) > .42) { const [x, z] = at((i - 1.5) * .8 + .16, 0); b.push({ x, z, y: T.at(x, z), rot: p[3] + (i % 2 ? Math.PI : 0), c: (hash(i, p[2] | 0) * 6) | 0 }); } const n = 1 + (h * 13 | 0) % 3, side = [1, -1].find(k => !blockedAt(...at(k * 2.5, .1)) && !blockedAt(...at(k * (2.5 + (n - 1) * .55), .1))); /* whichever end of the rack is clear of walls */ if (h > .45 && side) for (let i = 0; i < n; i++) { const [x, z] = at(side * (2.5 + i * .55), .1); s.push({ x, z, y: T.at(x, z), rot: p[3] + .25 }); } } const ok = (q: { x: number; z: number }) => !G.world.outside(q.x, q.z); this.scooters.set(key, s.filter(ok)); this.bikes.set(key, b.filter(ok)); }
    this.syncSmall(key);
  }
  dropChunk(key: string) { if (!this.bFar) return; for (const c of this.parked.get(key) ?? []) if (c.col) G.phys.removeCollider(c.col, false); this.parked.delete(key); for (const t in this.pools) this.pools[t].items.delete(key); for (const p of [this.sPool, this.sFar, this.bPool, this.bFar]) p.items.delete(key); this.scooters.delete(key); this.bikes.delete(key); }
  private box(t: string, x: number, y: number, z: number, rot: number) { const c = CARS[t]; return G.phys.createCollider(G.R.ColliderDesc.cuboid(c.w / 2, c.roof / 2 - .1, c.len / 2).setTranslation(x, y + c.roof / 2, z).setRotation({ x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) }).setCollisionGroups(grp(CG.CAR, 0xffff)).setFriction(.4)); }
  private syncParked(key: string) { const by: Record<string, number[]> = {}, c = new THREE.Color(); for (const p of this.parked.get(key) ?? []) if (!p.gone) { c.set(CARS[p.type].paint ? PAINT[p.color] : '#ffffff'); (by[p.type] ??= []).push(p.x, p.y, p.z, p.rot, 1, c.r, c.g, c.b); } for (const t in this.pools) { const l = by[t.replace('+', '')]; if (l) this.pools[t].items.set(key, new Float32Array(l)); else this.pools[t].items.delete(key); } }
  /** Closest parked car to a point. */
  parkedNear(x: number, z: number, r: number) { let b: { x: number; z: number; y: number; rot: number; type: string; color: number; gone?: boolean } | null = null, d = r; for (const l of this.parked.values()) for (const c of l) if (!c.gone) { const q = Math.hypot(c.x - x, c.z - z); if (q < d) { d = q; b = c; } } return b; }
  /** Every car and bus near a point that a car can run into. Skips one car (itself). */
  solids(x: number, z: number, r: number, skip?: object): (Box & { car?: Car })[] {
    const o: (Box & { car?: Car })[] = [], near = (a: number, b: number) => Math.abs(a - x) < r && Math.abs(b - z) < r;
    for (let i = Math.floor((x - r) / 128); i <= Math.floor((x + r) / 128); i++) for (let j = Math.floor((z - r) / 128); j <= Math.floor((z + r) / 128); j++) for (const c of this.parked.get(i + '_' + j) ?? []) if (!c.gone && c !== skip && near(c.x, c.z)) o.push({ x: c.x, y: c.y, z: c.z, yaw: c.rot, l: CARS[c.type].len / 2, w: CARS[c.type].w / 2 });
    for (const c of this.traffic) if (c !== skip && near(c.p.x, c.p.z)) o.push({ x: c.p.x, y: c.p.y, z: c.p.z, yaw: c.yaw, l: CARS[c.type].len / 2, w: CARS[c.type].w / 2, car: c });
    for (const b of G.transit?.buses ?? []) if (b !== skip && near(b.p.x, b.p.z)) o.push({ x: b.p.x, y: b.p.y, z: b.p.z, yaw: b.yaw, l: 6.1, w: 1.3 }); return o;
  }
  /** The nearest parked scooter or bike, for picking up: take() removes it, put() parks it somewhere else. */
  pickable(x: number, y: number, z: number, r: number, only?: string) {
    const C = ['#2c5a78', '#a8322a', '#2f7a56', '#d9a93a', '#5a3f96', '#26292c']; let b: { kind: 'scooter' | 'bike'; x: number; z: number; color: string; take: () => void; put: (x: number, y: number, z: number, rot: number) => void } | null = null, bd = r;
    for (const kind of ['scooter', 'bike'] as const) if (!only || only === kind) for (const [k, l] of kind === 'scooter' ? this.scooters : this.bikes) for (const s of l as { x: number; y: number; z: number; gone?: boolean; c?: string | number }[]) { const d = Math.hypot(s.x - x, s.z - z); if (s.gone || d >= bd || Math.abs(s.y - y) > 1.5) continue; bd = d; const color = kind === 'scooter' ? s.c as string ?? '#f2d31b' : C[s.c as number] ?? C[0]; b = { kind, x: s.x, z: s.z, color, take: () => { s.gone = true; this.syncSmall(k); }, put: this.putSmall(kind, color, s.c as number) }; }
    return b;
  }
  /** Parks a scooter or bike wherever it is told to. */
  putSmall(kind: 'scooter' | 'bike', color: string, c = 0) { return (x: number, y: number, z: number, rot: number) => { const k = Math.floor(x / 128) + '_' + Math.floor(z / 128); if (kind === 'scooter') this.scooters.get(k)?.push({ x, y, z, rot, c: color }); else this.bikes.get(k)?.push({ x, y, z, rot, c: typeof c === 'number' ? c : 0 }); this.syncSmall(k); }; }
  /** Takes every car the box touches off the road, for the secret car to send flying. put() gives a parked one back. */
  knock(me: Box) {
    const o: { type: string; color: string; x: number; y: number; z: number; yaw: number; put?: () => void }[] = [], hit = (x: number, y: number, z: number, yaw: number, type: string) => Math.abs(x - me.x) < 9 && Math.abs(z - me.z) < 9 && Math.abs(y - me.y) < 2.4 && !!push(me, { x, y, z, yaw, l: CARS[type].len / 2, w: CARS[type].w / 2 }), col = (type: string, c: number) => CARS[type].paint ? PAINT[c] ?? PAINT[0] : '#ffffff';
    for (const l of this.parked.values()) for (const c of l) if (!c.gone && hit(c.x, c.y, c.z, c.rot, c.type)) o.push({ type: c.type, color: col(c.type, c.color), x: c.x, y: c.y, z: c.z, yaw: c.rot, put: this.takeParked(c) });
    for (let i = this.traffic.length - 1; i >= 0; i--) { const c = this.traffic[i]; if (hit(c.p.x, c.p.y, c.p.z, c.yaw, c.type)) { o.push({ type: c.type, color: col(c.type, c.color), x: c.p.x, y: c.p.y, z: c.p.z, yaw: c.yaw }); this.rmCar(c); this.traffic.splice(i, 1); } }
    return o;
  }
  /** Takes a parked car out of the street; the returned function puts it back. */
  takeParked(c: object) { const show = (gone: boolean) => { for (const [k, l] of this.parked) for (const q of l) if (q === c) { q.gone = gone; if (gone) { if (q.col) G.phys.removeCollider(q.col, false); q.col = undefined; } else if (!q.col) q.col = this.box(q.type, q.x, q.y, q.z, q.rot); this.syncParked(k); } }; show(true); return () => show(false); }
  private syncSmall(key: string) { const a: number[] = [], b: number[] = [], C = ['#2c5a78', '#a8322a', '#2f7a56', '#d9a93a', '#5a3f96', '#26292c'], c = new THREE.Color(); for (const s of this.scooters.get(key) ?? []) if (!s.gone) { const q = s.c ? c.set(s.c) : LEMON; a.push(s.x, s.y, s.z, s.rot, 1, q.r, q.g, q.b); } for (const s of this.bikes.get(key) ?? []) if (!s.gone) { c.set(C[s.c]); b.push(s.x, s.y, s.z, s.rot, 1, c.r, c.g, c.b); } const A = new Float32Array(a), B = new Float32Array(b); this.sPool.items.set(key, A); this.sFar.items.set(key, A); this.bPool.items.set(key, B); this.bFar.items.set(key, B); }

  /** Owned vehicles parked in the world. */
  private model(type: string, color: string) { const g = new THREE.Group(), m = rideMesh(this.RB[type] ?? CARS[type].b, color); /* every model faces +z, the way yaw points */ g.add(m); this.ride = m; return g; }
  /** Nearest thing the player could ride. */
  baked(kind: string) { return this.RB[kind]; }
  /** A ride for another player. */
  spare(kind: string, color: string) { const g = new THREE.Group(), m = rideMesh(this.RB[kind] ?? CARS[kind].b, color); g.add(m); return { g, free: () => { g.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }; }
  /** How the player is riding, for other players' screens. */
  rideState() { if (this.cur?.kind === 'board') return { y: this.cur.group.position.y, ...this.sk.wire() }; if (this.cur?.kind === 'car') return { y: this.cur.group.position.y, ...this.dr.wire(this.cur), car: Math.max(0, WIRE.indexOf(this.cur.type)), paint: Math.max(0, PAINT.indexOf(this.cur.color)) }; return this.st && this.cur ? { y: this.up.y, lean: this.lean, pitch: this.pitch, flip: this.flip.on ? this.flip.a : 0, ...(this.wr.k > .02 ? { wall: this.wr.side as 1, push: this.wr.k, wn: Math.atan2(this.wr.n.x, this.wr.n.z), wd: this.wr.d } : {}) } : null; }
  nearest(): { label: string; go: () => void } | null {
    const p = G.player.p; let best = 2.6, r: { label: string; go: () => void } | null = null; const D = (x: number, z: number, y: number, w = 0) => Math.abs(y - p.y) < 2.2 ? Math.hypot(x - p.x, z - p.z) - w : 99;
    for (const [k, l] of this.scooters) for (const s of l) if (!s.gone) { const d = D(s.x, s.z, s.y); if (d < best && d < 1.7) { best = d; r = { label: 'Ride the Lemon scooter', go: () => { s.gone = true; this.syncSmall(k); this.enter('scooter', '#f2d31b', s.x, s.z, s.rot); } }; } }
    for (const [k, l] of this.bikes) for (const s of l) if (!s.gone) { const d = D(s.x, s.z, s.y); if (d < best - .3 && d < 1.3) { best = d; r = { label: 'Ride the bike', go: () => { s.gone = true; this.syncSmall(k); this.enter('bike', '#3f6f8f', s.x, s.z, s.rot); } }; } }
    { const c = this.parkedNear(p.x, p.z, 3.6); if (c && !r && Math.abs(c.y - p.y) < 2.2) { const spec = CARS[c.type], own = (c as { own?: string }).own; r = { label: own === 'jerimiah' ? `Drive Jerimiah's ${spec.name}` : own ? `Drive your ${spec.name}` : `Drive the ${spec.name}`, go: () => { this.takeParked(c); if (!own) emit('crime', { k: 'steal', x: c.x, z: c.z }); this.owned = own; this.enter(c.type, spec.paint ? PAINT[c.color] : '#ffffff', c.x, c.z, c.rot); } }; } }
    return r;
  }
  /** The skateboard has its own controls and pose: see skate.ts. */ sk = new Skate(); /** Cars: see drive.ts. */ dr = new Drive(); private flip = new Flip(); private up = new THREE.Vector3(); private pitch = 0; private jumped = false;
  /** The scooter being ridden changes colour with the paint that was just put on or taken off. */
  repaint(color = G.gear.paint) { const r = this.cur; if (!r || r.type !== 'scooter' && r.kind !== 'car') return; r.color = color; this.ride?.setColorAt(0, new THREE.Color(r.color)); if (this.ride?.instanceColor) this.ride.instanceColor.needsUpdate = true; }
  enter(type: string, color: string, x: number, z: number, rot: number) {
    if (type === 'scooter') color = G.gear.paint;
    if (this.cur) this.leave(true); const g = this.model(type, color), P = G.player, y = Math.max(G.world.T.at(x, z), P.p.y - 1.5 < G.world.T.at(x, z) ? -99 : P.p.y); G.scene.add(g);
    const car = !!CARS[type] && !this.RB[type], r: Ride = { kind: car ? 'car' : type as 'bike', type, pos: new THREE.Vector3(x, y, z), yaw: rot, speed: 0, camH: 1.45, camD: 4.2, group: g, color, slip: 0, drift: 0, charge: 0, marking: false }; this.cur = r; P.mode = 'vehicle'; P.person.root.visible = true; this.lean = this.air = this.vy = this.pitch = 0; this.flip.reset(); this.jumped = this.wr.on = false; this.wr.k = 0; this.up.copy(r.pos); g.position.copy(r.pos);
    P.hideBody = false; P.teleport(x, y, z, rot); this.roll = this.land = 0; if (type === 'board') this.sk.start(r); if (car) { this.dr.start(r); r.camH = 2.3; r.camD = 6.5 + CARS[type].len * .4; P.hideBody = !SEAT[type]; } if (type === 'scooter') G.snd.ui('scooter'); emit('ride', { kind: type });
  }
  /** Sends things flying for the secret car, whoever drives it. */
  get smash() { return this.dr.wild.smash; }
  /** Whose car the player is driving: a shop item id for one they own, or a mission's name. Kept when it is parked again. */
  owned?: string;
  /** Parks a car at x, y, z facing rot. own marks it as the player's (no crime to drive it). Returns the parked entry. */
  park(type: string, color: number, x: number, y: number, z: number, rot: number, own?: string) { const k = Math.floor(x / 128) + '_' + Math.floor(z / 128), l = this.parked.get(k) ?? []; this.parked.set(k, l); const c = { x, y, z, rot, type, color, own, col: this.box(type, x, y, z, rot) }; l.push(c); this.syncParked(k); return c; }
  /** Takes away a parked car the player owns (to bring it somewhere else). */
  unpark(own: string) { for (const [k, l] of this.parked) { const i = l.findIndex(c => (c as { own?: string }).own === own && !c.gone); if (i >= 0) { const c = l[i]; if (c.col) G.phys.removeCollider(c.col, false); l.splice(i, 1); this.syncParked(k); return true; } } return false; }
  leave(force = false) {
    const r = this.cur; if (!r) return; void force; if (r.kind === 'board') this.sk.stop(); skids.lift('me'); trails.stop('me'); G.snd.skid(0); const P = G.player, x = r.pos.x, z = r.pos.z, y = r.pos.y;
    (this.ride?.material as THREE.Material | undefined)?.dispose(); this.ride?.geometry.dispose(); this.ride = undefined; endPose(P.person); helm(P.person, false); this.dr.wild.stop(); r.group.removeFromParent(); this.cur = undefined; P.mode = 'foot'; P.hideBody = false; P.col.setEnabled(true); P.person.inner.rotation.set(0, 0, 0); P.person.inner.position.set(0, 0, 0); P.person.play('Idle_Loop', .15);
    const fy = P.floor(x, y + 1.6, z, 8); P.speed = 0;
    // step off to whichever side is free, so nobody is left standing in the thing they rode
    const w = r.kind === 'board' ? 0 : CARS[r.type] ? CARS[r.type].w / 2 + .5 : .62, up = new THREE.Vector3(x, fy + 1, z), at = [1, -1].map(k => [x - Math.cos(r.yaw) * w * k, z + Math.sin(r.yaw) * w * k]).find(([a, b]) => Math.abs(P.floor(a, fy + 1.6, b, 4) - fy) < .45 && !G.phys.castRay(new G.R.Ray(up, { x: (a - x) / (w || 1), y: 0, z: (b - z) / (w || 1) }), w + .25, true, undefined, grp(CG.CHAR, CG.BUILD | CG.PROP | CG.CAR))) ?? [x, z];
    P.teleport(at[0], Math.max(P.floor(at[0], fy + 1.6, at[1], 4), w ? -99 : y), at[1], r.yaw);
    { const k = Math.floor(r.pos.x / 128) + '_' + Math.floor(r.pos.z / 128); if (r.kind === 'car') { const l = this.parked.get(k) ?? []; this.parked.set(k, l); this.park(r.type, Math.max(0, PAINT.indexOf(r.color)), x, fy, z, r.yaw, this.owned); this.owned = undefined; } else if (r.type === 'scooter') { (this.scooters.get(k) ?? []).push({ x, y: fy, z, rot: r.yaw, c: r.color }); this.syncSmall(k); } else if (r.type === 'bike') { (this.bikes.get(k) ?? []).push({ x, y: fy, z, rot: r.yaw, c: 0 }); this.syncSmall(k); } }
  }
  /** Runs before the physics step. */
  pre(_dt: number) { /* rides are kinematic */ }
  update(dt: number) {
    const r = this.cur, I = G.input, P = G.player;
    if (r) this.small(r, dt); else if (this.sk.again()) this.enter('board', '#7a3b2e', P.p.x, P.p.z, P.yaw);
    if (I.consume('ride') && !P.frozen) { if (r) this.leave(); else if (P.mode === 'foot') { const n = this.nearest(); if (n) n.go(); else this.enter('board', '#7a3b2e', P.p.x, P.p.z, P.yaw); } }
    this.dr.wild.smash.update(dt); this.sig?.update(dt); this.trafficUpdate(dt); this.drawPools();
  }
  /** Riding along a wall after a jump: n points out of the wall, side is 1 when it is on the left, spent remembers walls used since touching the ground. */
  private wr = { on: false, side: 1, t: 0, k: 0, n: new THREE.Vector3(), d: 1, spent: [] as THREE.Vector3[], again: 0 };
  private wallride(r: Ride, dt: number) {
    const w = this.wr, P = G.player, air = !P.ground || this.vy > 0; w.again -= dt; if (!air) { w.on = false; w.spent.length = 0; return false; } if (this.flip.on || P.frozen) { w.on = false; return false; } P.yaw = r.yaw;
    const along = (s: number, n: THREE.Vector3) => Math.atan2(n.z * s, -n.x * s);
    if (!w.on) {
      if (w.again > 0 || !this.jumped || r.speed < 3.5 || this.vy < -8) return false;
      for (const s of [1, -1]) { const h = P.wall(s, 1.7); if (!h || w.spent.some(q => q.dot(h.n) > .7)) continue; const into = -(Math.sin(r.yaw) * h.n.x + Math.cos(r.yaw) * h.n.z); if (into < -.1 || into > .92 || !P.room(h.n, h.n.z * s, -h.n.x * s)) continue; w.on = true; w.side = s; w.t = 0; w.d = h.d; w.n.copy(h.n); w.spent.push(h.n.clone()); this.vy = Math.max(this.vy, 3); r.speed = Math.max(r.speed, 6.5); r.drift = 0; G.snd.foot('land', .6); break; }
      if (!w.on) return false;
    }
    const h = P.wall(w.side, 2); w.t += dt; const out = (a: number, vy: number) => { w.on = false; w.again = .35; r.yaw = along(w.side, w.n) - w.side * a; this.vy = vy; };
    if (!h || h.n.dot(w.n) < .6 || w.t > 2.6 || r.speed < 2.5) { out(.15, Math.min(this.vy, 0)); return false; }
    w.n.lerp(h.n, damp(14, dt)).normalize(); w.d = h.d; r.yaw += angDiff(r.yaw, along(w.side, w.n)) * damp(14, dt);
    if (G.input.consume('jump')) { out(.65, 4.8); this.jumped = true; G.snd.foot('jump', 1); return false; } return true;
  }
  private small(r: Ride, dt: number) {
    if (r.kind === 'board') { this.sk.step(r, dt, this.RB.board, this.ride, this.hold); return; }
    if (r.kind === 'car') { this.dr.step(r, dt, this.ride, this.hold); return; }
    const wall = this.wallride(r, dt), W = this.wr; W.k = wall ? Math.min(1, W.k + dt * 6) : Math.max(0, W.k - dt * 6);
    const tune = G.gear.tune, I = G.input, P = G.player, a = P.frozen ? { x: 0, y: 0 } : this.hold ? { x: 0, y: 0 } : I.axis(), K = r.kind, max = K === 'bike' ? (I.held('sprint') ? 11.5 : 8) : 13.5 * tune.top, acc = K === 'bike' ? 3.4 : 7 * tune.top, T = G.world.T, f = new THREE.Vector3(Math.sin(r.yaw), 0, Math.cos(r.yaw)), slope = T.at(r.pos.x + f.x, r.pos.z + f.z) - T.at(r.pos.x - f.x, r.pos.z - f.z); const th = this.hold ? 0 : clamp(a.y + I.pad.rt - I.pad.lt, -1, 1); if (this.hold) r.speed = 0;
    this.driftStep(r, a.x, dt);
    if (th > .05) { if (r.speed < max * th + .1) r.speed = Math.min(max * th, r.speed + acc * (1 - r.speed / (max * 1.15)) * dt * 1.6); else r.speed -= .9 * dt; } else if (th < -.05) r.speed = r.speed > .3 ? Math.max(0, r.speed - 9 * dt) : Math.max(-1.4, r.speed - 2 * dt); else r.speed *= 1 - damp(.3, dt); if (P.ground) r.speed -= slope * (K === 'scooter' ? .9 : 2.4) * dt * (r.speed || slope > .12 ? 1 : 0); r.speed = clamp(r.speed, -2, K === 'scooter' ? tune.cap : 17); if (this.grassy(r) && K !== 'bike' && !G.race.mine /* the loop cuts across lawns */) r.speed *= 1 - damp(r.speed > 2.5 ? 1.1 : 0, dt);
    const turn = r.drift ? r.drift * (1.45 * tune.grip - a.x * r.drift) /* steering into the slide tightens it, away opens it up */ : -a.x * lerp(2.6, 1.05, clamp(Math.abs(r.speed) / 11, 0, 1)) * clamp(Math.abs(r.speed) / 1.6, .25, 1) * (r.speed < -.1 ? -1 : 1); if (P.ground) r.yaw += turn * dt; this.lean = lerp(this.lean, clamp(turn * r.speed * .045, -.42, .42), damp(7, dt));
    if (P.ground) { if (this.air > .35) { G.snd.foot('land', .8); this.land = 1; } this.air = 0; this.land = Math.max(0, this.land - dt / .42); this.vy = -2; if (I.consume('jump') && !P.frozen) { this.vy = 3.4; this.jumped = true; G.snd.foot('jump', 1); } } else { this.air += dt; this.vy -= 13.5 * dt; }
    { const up = P.ground && G.kart.lip(r.pos.x, r.pos.z, r.yaw, r.speed); if (up) { this.vy = up; this.jumped = true; G.snd.foot('jump', 1); } }
    if (wall) this.vy += (13.5 - 2.4 - W.t * 1.4) * dt;
    { const F = this.flip, go = F.ask(!P.frozen && I.consume('flip'), dt) || (!P.frozen && this.jumped && I.held('flip') && this.vy > 3); if (P.ground && this.vy <= 0) { this.jumped = false; if (F.n && !F.on) { G.game.flip(F.n); F.n = 0; P.shake = .2; } } else if (go && !F.on) { let v = this.vy; if (this.jumped && !F.n && v > -2.5) v = Math.max(v, 6.6); if (v > 0) v = P.rise(v, 2, 13.5, r.speed); if (F.start(v, P.p.y - P.floor(P.p.x, P.p.y + .4, P.p.z, 60), 13.5)) { this.vy = v; G.snd.foot('jump', 1); } } F.step(dt, P.ground && this.vy <= 0); }
    const go1 = P.clear(f.x, f.z, r.speed * dt, this.flip.on ? 1.15 : K === 'bike' ? .95 : .7, dt), pull = wall ? (W.d - .42) * Math.min(1, 9 * dt) : 0, m = P.move(new THREE.Vector3(f.x * go1 - W.n.x * pull, this.vy * dt, f.z * go1 - W.n.z * pull)), real = (m.x * f.x + m.z * f.z) / Math.max(dt, 1e-4); if (wall) { if (W.t > .25 && real < r.speed * .4) { W.on = false; W.again = .35; } } else if (Math.abs(real) < Math.abs(r.speed) * .45 && Math.abs(r.speed) > 3.5) { G.snd.crash(.3); P.shake = .3; if (r.speed > 7.5 && G.rag.crash(f, r.speed)) return; r.speed *= -.15; } else if (Math.abs(real) < Math.abs(r.speed) * .7) r.speed = lerp(r.speed, real, damp(6, dt));
    P.unsink();
    if (G.rag.ram(P.p, f, Math.abs(r.speed))) { G.extras?.brag('ram', Math.round(Math.abs(r.speed) * 2.237), `Bumped someone at ${Math.round(Math.abs(r.speed) * 2.237)} mph. They are fine. They are SO fine.`, 'mph'); emit('crime', { k: 'ram', x: P.p.x, z: P.p.z }); r.speed *= .8; P.shake = Math.max(P.shake, .25); }
    r.pos.copy(P.p); P.yaw = r.yaw; P.speed = Math.abs(r.speed); this.up.set(P.p.x, Math.abs(P.p.y - this.up.y) > .8 ? P.p.y : lerp(this.up.y, P.p.y, damp(16, dt)), P.p.z); r.group.position.copy(this.up); const pit = wall ? -Math.atan2(this.vy, Math.max(3, r.speed)) * .6 : P.ground ? -Math.atan2(slope, 2) : lerp(this.pitch, -.12, damp(5, dt)); this.pitch = lerp(this.pitch, pit, damp(9, dt)); r.group.rotation.set(this.pitch, r.yaw + r.slip, -this.lean, 'YXZ'); if (W.k > 0) wallSeat(r.group, W.side, W.k, W.n, W.d); if (this.flip.on) this.flip.apply(r.group, .85); this.roll += r.speed * dt / (this.RB[K].ax?.[2] ?? .06); if (this.ride) { const a = this.ride.geometry.attributes.aRoll as THREE.InstancedBufferAttribute; a.array[0] = this.roll % WRAP; a.needsUpdate = true; }
    this.st = { roll: this.roll, lean: this.lean, speed: Math.abs(r.speed), pushing: 0, air: P.ground ? 0 : this.air, trick: 0, t: G.t, vy: this.vy, land: this.land }; P.person.play('Idle_Loop', .2); ridePose(P.person, K, this.RB[K], r.group, this.st);
    r.marking = K === 'scooter' && P.ground && Math.abs(r.speed) > 4 && (Math.abs(r.slip) > .18 || (th < -.3 && r.speed > 6)); if (r.marking) skids.wheels('me', this.up.x, this.up.y, this.up.z, r.yaw + r.slip); else skids.lift('me'); G.snd.skid(r.marking ? clamp(Math.abs(r.speed) / 11, .3, 1) : 0);
    { const w = G.s.look.wear ?? 0, fast = K === 'scooter' && P.ground && Math.abs(r.speed) > 5, bx = this.up.x - Math.sin(r.yaw + r.slip) * .48, bz = this.up.z - Math.cos(r.yaw + r.slip) * .48; if (w & 32 && fast) { this.sparkT += dt * (r.drift ? 150 : 70); while (this.sparkT > 1) { this.sparkT--; trails.sparks(bx, this.up.y + .04, bz, r.yaw, 1, r.drift ? 4 : 2.6); } } if (w & 64 && K === 'scooter' && Math.abs(r.speed) > 2.5) trails.ribbon('me', bx, this.up.y + .1, bz, r.yaw + r.slip); else trails.stop('me'); }
    if (I.consume('horn')) { if (K === 'scooter' && G.gear.on('horn-duck')) G.snd.duck(); else G.snd.bell(); } G.snd.roll(K, Math.abs(r.speed), P.ground); G.s.stats.rolled = (G.s.stats.rolled ?? 0) + Math.abs(r.speed) * dt;
  }
  /** Scooter drifting: hold sprint and steer. The longer the slide, the bigger the kick on letting go. */
  private sparkT = 0;
  private driftStep(r: Ride, x: number, dt: number) {
    const I = G.input, P = G.player, want = r.kind === 'scooter' && !P.frozen && !this.hold && (I.held('sprint') || (I.pad.on && I.held('flip'))) && r.speed > (r.drift ? 3.5 : 5);
    if (want && !r.drift && P.ground && Math.abs(x) > .25) r.drift = -Math.sign(x);
    if (r.drift && want) { if (P.ground) { r.charge += dt; r.speed *= 1 - damp(.07, dt); } }
    else if (r.drift) { const kick = r.charge > 1.7 ? 4 : r.charge > .7 ? 2.4 : 0; if (kick && r.speed > 3.5) { const t = G.gear.tune; r.speed = Math.min(t.cap, r.speed + kick * t.boost); P.shake = Math.max(P.shake, .14); G.snd.foot('jump', .7); } r.drift = r.charge = 0; }
    r.slip = lerp(r.slip, r.drift * .55, damp(r.drift ? 7 : 10, dt));
  }
  private grassy(r: Ride) { return G.player.surface() === 'grass' && !!r; }
  /** Pedestrians leap clear of fast cars. */
  scare(r: Ride) { G.crowd.scare(r.pos.x + Math.sin(r.yaw) * 5, r.pos.z + Math.cos(r.yaw) * 5, 4.5, r.yaw); }

  // ---------------- traffic
  private pick(e: number, d: 1 | -1): [number, 1 | -1] | null { const E = this.car.e[e], n = d > 0 ? E.b : E.a, o = this.car.adj[n].filter(i => i !== e && (!this.car.e[i].o || this.car.e[i].a === n) && !['ser'].includes(this.car.e[i].c)), open = o.filter(i => !this.busOnly(i, this.car.e[i].a === n ? 1 : -1)); if (open.length) o.splice(0, o.length, ...open); if (!o.length) return this.car.e[e].o ? null : [e, -d as 1 | -1]; const A = { x: 0, z: 0, dx: 0, dz: 0 }; along(E, d > 0 ? E.l : 0, A); const w = o.map(i => { const q = this.car.e[i], B = { x: 0, z: 0, dx: 0, dz: 0 }, f = q.a === n; along(q, f ? 0 : q.l, B); const dt = (A.dx * B.dx + A.dz * B.dz) * d * (f ? 1 : -1); return Math.max(.02, dt + .9) ** 2 * (q.w > 8 ? 2 : 1); }); let s = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < o.length; i++) if ((s -= w[i]) <= 0) return [o[i], this.car.e[o[i]].a === n ? 1 : -1]; return [o[0], this.car.e[o[0]].a === n ? 1 : -1]; }
  /** Streets are closed along the course of a race the player is in: nothing drives there and crossing cars wait. */
  private closed: ((x: number, z: number) => boolean) | null = null;
  private close() { const R = G.trials.run, c = R ? R.c.c : G.race.mine && G.race.s.phase !== 'over' ? G.race.c : null; this.closed = c ? (x, z) => c.near(x, z).d < 11 : null; }
  private shelters = new Map<string, [number, number, number][]>(); private stopAt = new Map<number, { s: number; lat: number }[]>();
  /** Bus shelters on the right of a lane: metres along it, and how far they stand from the middle of the street. One round the corner faces another street and does not count. */
  stopsOn(e: number, d: 1 | -1) {
    const key = e * 2 + (d > 0 ? 1 : 0), had = this.stopAt.get(key); if (had) return had; const E = this.car.e[e], L: { s: number; lat: number }[] = [], o = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const l of this.shelters.values()) for (const [x, z, yaw] of l) { if (Math.hypot(E.p[0] - x, E.p[1] - z) > E.l + 20) continue; let b = { s: 0, lat: 0, m: 1e9, face: 0 }; for (let s = 0; s <= E.l; s++) { along(E, s, o); const m = Math.hypot(x - o.x, z - o.z); if (m < b.m) b = { s: d > 0 ? s : E.l - s, lat: ((z - o.z) * o.dx - (x - o.x) * o.dz) * d, m, face: (Math.sin(yaw) * o.dz - Math.cos(yaw) * o.dx) * d }; } if (b.lat > b.m * .95 && b.face > .8 && b.m < E.w / 2 + 5) L.push({ s: b.s, lat: b.lat }); }
    this.stopAt.set(key, L); return L;
  }
  private busLane = new Map<number, boolean>();
  /** True for a lane the Dawg Metro drives in. Buses follow the shared clock and cannot brake for cars that exist on one screen only, so other traffic stays out of their lane. */
  private busOnly(e: number, d: 1 | -1) {
    const T = G.transit; if (!T) return false; const key = e * 2 + (d > 0 ? 1 : 0), had = this.busLane.get(key); if (had !== undefined) return had; const E = this.car.e[e], o = { x: 0, z: 0, dx: 0, dz: 0 }, of = this.off(E); let n = 0, hit = 0;
    for (let s = 2; s < E.l; s += 6) { along(E, s, o); n++; if (T.inLane(o.x - o.dz * d * of, o.z + o.dx * d * of, o.dx * d, o.dz * d)) hit++; } const r = n > 0 && hit / n > .4; this.busLane.set(key, r); return r;
  }
  private off(E: NavEdge) { return E.o ? 0 : Math.min(E.w / 4, 3); }
  /** Streets around the player; the ones running right past count several times so they are never empty. */
  private near: number[] = []; private nearAt = { x: 1e9, z: 1e9 };
  private streets(P: { x: number; z: number }) {
    if (Math.hypot(P.x - this.nearAt.x, P.z - this.nearAt.z) < 25 && this.near.length) return this.near; this.nearAt = { x: P.x, z: P.z }; this.near = []; const D = new Map<string, number>(), L: [number, string][] = [];
    this.car.e.forEach((e, i) => { if (e.w < 6.5 || ['ser', 'mot'].includes(e.c) || e.l < 14 || Math.hypot(e.p[0] - P.x, e.p[1] - P.z) > 330 + e.l) return; let d = 1e9; for (let k = 0; k < e.p.length; k += 2) d = Math.min(d, Math.hypot(e.p[k] - P.x, e.p[k + 1] - P.z)); if (d > 300 + e.l / 2) return; const o = { x: 0, z: 0, dx: 0, dz: 0 }; for (let s = 0; s < e.l; s += 12) { along(e, s, o); d = Math.min(d, Math.hypot(o.x - P.x, o.z - P.z)); } if (d > 225) return; const n = e.n ?? '#' + i; D.set(n, Math.min(D.get(n) ?? 1e9, d)); L.push([i, n]); });
    for (const [i, n] of L) for (let k = D.get(n)! < 45 ? 5 : 1; k--;) this.near.push(i); return this.near;
  }
  private spawn(init: boolean) {
    this.close(); const P = G.player.p, E = this.car.e, h = G.s.hour, dens = (h > 7 && h < 19 ? 1 : h > 5 && h < 23 ? .6 : .22) * G.set.traffic, want = Math.round(36 * dens); if (this.traffic.length >= want) return;
    const N = this.streets(P); if (N.length) for (let t = 0; t < 26; t++) { const i = N[(Math.random() * N.length) | 0], e = E[i]; const o = { x: 0, z: 0, dx: 0, dz: 0 }, s = Math.random() * e.l; along(e, s, o); const d = Math.hypot(o.x - P.x, o.z - P.z); if (d > 230 || d < (init ? 25 : 95) || this.closed?.(o.x, o.z)) continue; const inv = G.cam.getWorldDirection(new THREE.Vector3()); if (!init && d < 150 && (o.x - P.x) * inv.x + (o.z - P.z) * inv.z > 0) continue; const dr = (e.o || Math.random() < .5 ? 1 : -1) as 1 | -1; if (this.busOnly(i, dr) || this.traffic.some(c => Math.hypot(c.p.x - o.x, c.p.z - o.z) < 14)) continue; const big = e.w > 10 && Math.random() < .13, pol = Math.random() < .03; const c: Car = { type: big ? 'bus' : pol ? 'police' : Math.random() < .02 ? (Math.random() < .5 ? 'foodtruck' : 'pizzatruck') : Math.random() < .015 ? 'ambulance' : DRIVING[(Math.random() * DRIVING.length) | 0], color: big ? 0 : pol ? 1 : (Math.random() * PAINT.length) | 0, e: i, d: dr, s: dr > 0 ? s : e.l - s, v: 5, next: null, p: new THREE.Vector3(o.x, G.world.T.at(o.x, o.z), o.z), yaw: Math.atan2(o.dx * dr, o.dz * dr), pitch: 0, max: (e.w > 11 ? 14 : e.w > 9 ? 11.5 : 8.5) * (.85 + Math.random() * .25), wait: 0, honk: 0, roll: 0 }; c.next = this.pick(i, dr); const of = this.off(e); c.p.x -= o.dz * dr * of; c.p.z += o.dx * dr * of; this.traffic.push(c); return; }
  }
  /** Where each bus will be every half second for the next four. */
  private busAt: Box[][] = [];
  /** A car's box m metres further along its lane, through the next turn. */
  private ahead(c: Car, m: number): Box {
    const o = { x: 0, z: 0, dx: 0, dz: 0 }; let E = this.car.e[c.e], d = c.d, s = c.s + m; if (s > E.l && c.next) { s -= E.l; E = this.car.e[c.next[0]]; d = c.next[1]; } s = Math.min(s, E.l); along(E, d > 0 ? s : E.l - s, o); const of = this.off(E), x = o.x - o.dz * d * of, z = o.z + o.dx * d * of, spec = CARS[c.type];
    // a car eases onto its lane, so near its own spot the real place counts more than the lane's
    const k = clamp(m / 6, 0, 1); return { x: lerp(c.p.x, x, k), y: c.p.y, z: lerp(c.p.z, z, k), yaw: c.yaw + angDiff(c.yaw, Math.atan2(o.dx * d, o.dz * d)) * k, l: spec.len / 2 + .25, w: spec.w / 2 + .15 };
  }
  /** Metres to the junction, or 0 while leaving one: lower goes first. */
  private rank(c: Car) { return c.s < 9 ? 0 : Math.round((this.car.e[c.e].l - c.s) * 2) / 2 + 1; }
  private trafficUpdate(dt: number) {
    this.busAt = (G.transit?.buses ?? []).map((_, i) => Array.from({ length: 9 }, (_, j) => { const b = G.transit.pose(i, G.transit.clock + j * .5, { p: new THREE.Vector3(), yaw: 0, pitch: 0, stop: -1, s: 0 }); return { x: b.p.x, y: b.p.y, z: b.p.z, yaw: b.yaw, l: 6.3, w: 1.4 }; }));
    this.spawnT -= dt; if (this.spawnT < 0) { this.spawnT = .25; this.spawn(false); } const P = this.cur?.pos ?? G.player.p, o = { x: 0, z: 0, dx: 0, dz: 0 } as { x: number; z: number; dx: number; dz: number; y?: number }, q = { ...o }; const peds = G.crowd.positions;
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const c = this.traffic[i], E = this.car.e[c.e], far = Math.hypot(c.p.x - P.x, c.p.z - P.z); if (far > 270 || !c.next && c.s > E.l - 2 || this.closed?.(c.p.x, c.p.z)) { this.rmCar(c); this.traffic.splice(i, 1); continue; }
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), len = CARS[c.type].len / 2; let gap = 60; const look = (x: number, z: number, w: number, pad: number) => { const dx = x - c.p.x, dz = z - c.p.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); if (a > 0 && a < 34 && b < w) gap = Math.min(gap, a - len - pad); };
      for (const k of this.traffic) if (k !== c) { if (Math.cos(k.yaw - c.yaw) > -.4) look(k.p.x, k.p.z, k.type === 'bus' ? 2.25 : 1.7, k.type === 'bus' ? 6.5 : 2.6); } if (far < 260) { // other paths: compare where both will be over the next seconds. The one nearer the junction goes first, so two cars never wait for each other
        const mine = (t: number) => this.ahead(c, Math.max(c.v, 2.5) * t), now = mine(0), rank = this.rank(c); let stop = false;
        for (const k of this.traffic) { if (k === c || Math.abs(k.p.x - c.p.x) > 26 || Math.abs(k.p.z - c.p.z) > 26) continue; const rk = this.rank(k); if (rk > rank || (rk === rank && this.traffic.indexOf(k) > i)) continue; const at = this.ahead(k, 0); if (Math.cos(at.yaw - c.yaw) > .94 && Math.cos(this.ahead(k, 8).yaw - mine(1.2).yaw) > .94) continue; if (push(now, at)) continue; for (const t of [.35, .7, 1.1, 1.6]) if (push(mine(t), this.ahead(k, k.v * t)) || push(mine(t), at)) { stop = true; break; } if (stop) break; }
        if (!stop) for (const b of this.busAt) { if (Math.abs(b[0].x - c.p.x) > 45 || Math.abs(b[0].z - c.p.z) > 45 || b.some(q => push(now, q))) continue; if (b.some((q, j) => push(mine(j * .5), q) || push(mine(1.2), q))) { stop = true; break; } }
        if (stop) { c.held = (c.held ?? 0) + dt; if (c.held < 15) gap = 0; } else c.held = 0; }
      look(P.x, P.z, 1.9, this.cur?.kind === 'car' ? CARS[this.cur.type].len / 2 + .4 : .9); for (const b of G.transit?.buses ?? []) look(b.p.x, b.p.z, 2.1, 6.6); if (far < 120) for (let j = 0; j < peds.length; j += 2) look(peds[j], peds[j + 1], 1.5, .8); for (const z of this.hazard) look(z.x, z.z, 2.4, 1.5);
      if (this.closed) for (const m of [5, 10, 15]) { const q = this.ahead(c, m); if (this.closed(q.x, q.z)) { gap = Math.min(gap, m - 5); break; } }
      const node = c.d > 0 ? E.b : E.a, rem = E.l - c.s; if (rem < 60) { const hold = this.sig!.hold(c.e, c.d, rem); if (hold > 0) gap = Math.min(gap, rem - hold - len - .6); } if (this.car.adj[node].length > 2 && rem < 19 && !(this.sig!.has(c.e, c.d) && c.next && !this.sharp(c))) { const hd = this.lockN.get(node), id = c.lock; void id; const me = i + 1; if (hd === undefined || !this.traffic.some(k => k.lock === node && k !== c)) { c.lock = node; this.lockN.set(node, me); } else if (c.lock !== node) { c.wait += dt; if (c.wait < 5) gap = Math.min(gap, Math.max(rem - 9 - len, rem < 9 ? 3 : 0) + 1.1); else c.lock = node; } }
      // city buses pull over at every shelter on their side: front door at the shelter, a few seconds, then off again
      let pull = 0, kerb = 0; if (c.type === 'bus') for (const b of this.stopsOn(c.e, c.d)) { const at = Math.max(6, b.s - 2), m = at - c.s, id = c.e + ':' + c.d + ':' + b.s; if (m < -9 || m > 45) continue; const k = m > 0 ? 1 - clamp((m - 2) / 11, 0, 1) : 1 - clamp(-m / 9, 0, 1); if (k > pull) { pull = k; kerb = b.lat - 2.75; } if (c.served === id || m < -2) continue; gap = Math.min(gap, m + 1.2); if (m < .6 && c.v < .6) { gap = 0; if ((c.rest = (c.rest ?? 0) + dt) > 8) { c.served = id; c.rest = 0; } } }
      const tv = gap < 1.2 ? 0 : Math.min(c.max * (rem < 12 && c.next && this.sharp(c) ? .45 : 1), Math.sqrt(Math.max(0, gap - 1.2) * 5.2)); c.v = tv > c.v ? Math.min(tv, c.v + 2.4 * dt) : Math.max(tv, c.v - 9 * dt); if (c.v < .3 && gap < 5 && Math.hypot(P.x - c.p.x - fx * 5, P.z - c.p.z - fz * 5) < 4) { c.honk += dt; if (c.honk > 3.2) { c.honk = -4 - Math.random() * 4; G.snd.hornAt(c.p.x, c.p.y, c.p.z); this.blocked++; } } c.s += c.v * dt; c.roll += c.v * dt / (CARS[c.type].b.ax?.[2] ?? .32);
      if (c.s >= E.l && c.next) { if (c.lock !== undefined) { const L = c.lock; setTimeout(() => { this.lockN.delete(L); }, 700); c.lock = undefined; c.wait = 0; } c.s -= E.l; [c.e, c.d] = c.next; c.next = this.pick(c.e, c.d); }
      const e2 = this.car.e[c.e]; along(e2, c.d > 0 ? c.s : e2.l - c.s, o); const lane = this.off(e2), of = lane + Math.max(0, kerb - lane) * pull * pull * (3 - 2 * pull), tx = o.x - o.dz * c.d * of, tz = o.z + o.dx * c.d * of; { const sA = c.s + 4.5; if (sA < e2.l || !c.next) along(e2, c.d > 0 ? Math.min(sA, e2.l) : Math.max(0, e2.l - sA), q); else { const n = this.car.e[c.next[0]], s2 = Math.min(n.l, sA - e2.l); along(n, c.next[1] > 0 ? s2 : n.l - s2, q); const of2 = this.off(n); q.x -= q.dz * c.next[1] * of2 - 0; q.z += q.dx * c.next[1] * of2; q.x += o.dz * c.d * 0; } if (sA < e2.l || !c.next) { q.x -= q.dz * c.d * of; q.z += q.dx * c.d * of; } }
      const k = damp(5, dt); c.p.x = lerp(c.p.x, tx, k); c.p.z = lerp(c.p.z, tz, k); if (c.v > .4) c.yaw += angDiff(c.yaw, Math.atan2(q.x - c.p.x, q.z - c.p.z)) * damp(5, dt); const y = o.y ?? G.world.T.at(c.p.x, c.p.z), ya = o.y !== undefined ? y : G.world.T.at(c.p.x + fx * 1.6, c.p.z + fz * 1.6), yb = o.y !== undefined ? y : G.world.T.at(c.p.x - fx * 1.6, c.p.z - fz * 1.6); c.p.y = lerp(c.p.y, Math.max(y, (ya + yb) / 2) + .03, damp(12, dt)); c.pitch = lerp(c.pitch, Math.atan2(yb - ya, 3.2), damp(8, dt));
      if (far < 45) { const g = CARS[c.type]; if (!c.col) c.col = G.phys.createCollider(G.R.ColliderDesc.cuboid(g.w / 2, g.roof / 2 - .1, g.len / 2).setCollisionGroups(grp(CG.CAR, CG.CHAR | CG.CAR))); c.col.setTranslation({ x: c.p.x, y: c.p.y + g.roof / 2, z: c.p.z }); c.col.setRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) }); if (c.v > 3 && G.player.mode === 'foot') { const dx = G.player.p.x - c.p.x, dz = G.player.p.z - c.p.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx); if (Math.abs(a) < g.len / 2 + .35 && b < g.w / 2 + .25 && Math.abs(G.player.p.y - c.p.y) < 1.6 && G.t - this.lastHit > 1.5) { this.lastHit = G.t; G.player.v.set(fx * c.v * .9, 3.4, fz * c.v * .9); G.player.ground = false; G.player.person.once('Hit_Knockback'); G.player.shake = .6; G.snd.crash(.5); c.v = 0; } } } else if (c.col) { G.phys.removeCollider(c.col, false); c.col = undefined; }
    } this.drawTraffic();
  }
  private sharp(c: Car) { const E = this.car.e[c.e], n = this.car.e[c.next![0]], A = { x: 0, z: 0, dx: 0, dz: 0 }, B = { ...A }; along(E, c.d > 0 ? E.l : 0, A); along(n, c.next![1] > 0 ? 0 : n.l, B); return (A.dx * B.dx + A.dz * B.dz) * c.d * c.next![1] < .75; }
  private rmCar(c: Car) { if (c.col) G.phys.removeCollider(c.col, false); c.col = undefined; if (c.lock !== undefined) this.lockN.delete(c.lock); }
  private metro = new CityBuses();
  private drawTraffic() {
    const n: Record<string, number> = {}, q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), cam = G.cam.position;
    const drawn = this.metro.draw(this.traffic.filter(c => c.type === 'bus')); for (const c of this.traffic) { if (drawn.has(c)) continue; const far = Math.hypot(c.p.x - cam.x, c.p.z - cam.z) > 45, k = c.type + (far ? '+' : ''), t = this.tm[c.type]?.[far ? 1 : 0], i = n[k] ?? 0; if (!t || i >= t.instanceMatrix.count) continue; n[k] = i + 1; q.setFromEuler(e.set(c.pitch, c.yaw, 0, 'YXZ')); this.M.compose(c.p, q, s); t.setMatrixAt(i, this.M); t.setColorAt(i, C.set(CARS[c.type].paint ? PAINT[c.color] : '#ffffff')); (t.geometry.attributes.aRoll.array as Float32Array)[i] = c.roll % 6.28318; }
    for (const t in this.tm) this.tm[t].forEach((m, j) => { const c = n[t + (j ? '+' : '')] ?? 0; m.count = c; m.visible = c > 0; if (!c) return; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = m.geometry.attributes.aRoll.needsUpdate = true; });
  }
  private drawPools() {
    const c = G.cam.position, f = G.cam.getWorldDirection(new THREE.Vector3()), k = G.set.quality === 'low' ? .7 : 1; for (const t in this.pools) this.pools[t].update(c.x, c.z, f.x, f.z, t.endsWith('+') ? k : 1); for (const p of [this.sPool, this.sFar, this.bPool, this.bFar]) p.update(c.x, c.z, f.x, f.z);
  }
  async initTraffic() { for (let i = 0; i < 40; i++) this.spawn(true); }
}
