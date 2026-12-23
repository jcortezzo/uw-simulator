import { STYLES } from './spec';

export interface WorldMeta { origin: [number, number]; x0: number; z0: number; w: number; h: number; cell: number; hmin: number; hs: number; lake: number; chunk: number; chunks: [number, number][]; play: number[]; /** Coarser ground of the city around the campus. */ outer: Grid; campus: number[][]; places: { n: string; x: number; z: number }[] }
export type Roof = { t: 'g'; r: number[][] } | { t: 'f'; u: { p: number[]; h?: number[][]; y0: number; y1: number }[] } | { t: 'k'; b: [number, number, number[], number[][], [number[], number[][]][]][]; f: [number, number[], number[][]][] };
export interface BData { i: number; p: number[]; h?: number[][]; g: number; gm: number; e: number; tp: number; r: Roof; s: string; c: string; rc: string; f: number; en?: [number, number, number, number, number][]; bg?: number; uw?: number; n?: string; /** Where people can pass underneath: o = open areas, n = storeys clear, p = outline split at the openings, hi = outline edges with no wall at the ground, w = walls along the passage [ax, az, bx, bz, nx, nz]. */ ov?: { n: number; o: { p: number[]; h?: number[][] }[]; p: number[]; hi: number[]; w: number[][] } }
export interface RData { k: string; c: string; w: number; p: number[]; x?: number; o?: number; la?: number; sv?: string; /** Worn concrete roadway. */ m?: number }
export interface AData { k: string; p: number[]; h?: number[][]; sp?: string; fr?: number[] }
export type Prop = [string, number, number, number, string?];
export interface ChunkData { b?: BData[]; r?: RData[]; a?: AData[]; t?: number[]; p?: Prop[]; v?: [number, number, number][]; w?: { k: string; h: number; p: number[] }[]; s?: { p: number[]; w: number }[]; d?: { p: number[]; w: number; c: string; k: string }[] }
/** What the edges a skateboard can grind are made of. Lists of them hold RAIL.size numbers per straight piece: start x, y, z, end x, y, z, and the kind. See vehicles/rails.ts. */
export const RAIL = { metal: 0, stone: 1, kerb: 2, wood: 3, size: 7 } as const;
export interface Poi { n: string; k: string; b: number; x: number; z: number; nx: number; nz: number; uw: number }
export interface RegEntry { i: number; name: string; named: boolean; ref?: string; aliases: string[]; x: number; z: number; area: number; height: number; floors: number; kind?: string; use?: string; built?: string; entrances: { x: number; z: number; main: number; source: string }[] }

export interface Grid { x0: number; z0: number; w: number; h: number; cell: number; hmin: number; hs: number }
export interface ReliefInfo { A: number; rad: number[]; rn: { x: number; z: number; n: number; s: number } }
/** Surveyed heights from the edge of the city to the Olympics and past Rainier: rings around the campus, and a finer square over the mountain. */
export class Relief {
  constructor(public j: ReliefInfo, public d: Int32Array) { }
  /** The upper mountain stands a quarter taller than survey height, because a game camera makes it look smaller than the eye does. */
  static lift(y: number) { return y + Math.max(0, y - 1200) * .25; }
  at(x: number, z: number): number {
    const { A, rad, rn } = this.j, d = this.d, N = rad.length, q = rn.s / 2, e = Math.min(q - Math.abs(x - rn.x), q - Math.abs(z - rn.z)); let y = 0, k = 0;
    if (e > 0) { const n = rn.n, u = (x - rn.x + q) / rn.s * (n - 1), v = (z - rn.z + q) / rn.s * (n - 1), i = Math.min(n - 2, u | 0), j = Math.min(n - 2, v | 0), a = u - i, b = v - j, o = N * A + j * n + i; y = Relief.lift(((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + n] * (1 - a) + d[o + n + 1] * a) * b) / 8); k = Math.min(1, Math.max(0, (e - 400) / 400)); if (k === 1) return y; }
    const r = Math.hypot(x, z); let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rad[m] <= r) lo = m; else hi = m; } const f = Math.min(1, (r - rad[lo]) / (rad[hi] - rad[lo])), t = ((Math.atan2(x, z) / 6.283185307 + 1) % 1) * A, t0 = (t | 0) % A, t1 = (t0 + 1) % A, g = t - (t | 0), w = (i: number) => (d[i * A + t0] * (1 - g) + d[i * A + t1] * g) / 8;
    return (w(lo) * (1 - f) + w(hi) * f) * (1 - k) + y * k;
  }
}
/** Pullman's ground: the campus at 4 m and the hills around it at 64 m. */
export interface SiteGrids { fine: Grid; f: Uint16Array; hills: Grid; g: Uint16Array }
/** Bilinear terrain sampler used by both threads. Three surveys meet here: the campus at 2 m, the city around it at 8 m, and the relief beyond. */
export class Terrain {
  constructor(public m: WorldMeta, public d: Uint16Array, public o: Uint16Array, public far: Relief) { }
  /** Set while Pullman is there. It replaces the mountains that really stand at that spot. */
  site?: SiteGrids;
  private away(s: SiteGrids, x: number, z: number) { const g = s.hills, f = s.fine, y = this.grid(g, s.g, x, z), e = Math.min(x - f.x0, f.x0 + f.w * f.cell - x, z - f.z0, f.z0 + f.h * f.cell - z); if (e <= 0) return y; const k = Math.min(1, e / 60); return y * (1 - k) + this.grid(f, s.f, x, z) * k; }
  at(x: number, z: number): number {
    const s = this.site; if (s && x > s.hills.x0 && z > s.hills.z0 && x < s.hills.x0 + s.hills.w * s.hills.cell && z < s.hills.z0 + s.hills.h * s.hills.cell) return this.away(s, x, z);
    const m = this.m, e = Math.min(x - m.x0, m.x0 + m.w * m.cell - x, z - m.z0, m.z0 + m.h * m.cell - z); if (e > 18) return this.grid(m, this.d, x, z);
    const o = m.outer, q = Math.min(x - o.x0, o.x0 + o.w * o.cell - x, z - o.z0, o.z0 + o.h * o.cell - z); if (q <= 0) return this.wild(x, z);
    let y = this.grid(o, this.o, x, z); if (e > 2) { const k = (e - 2) / 16; y = y * (1 - k) + this.grid(m, this.d, x, z) * k; } if (q < 260) { const k = q / 260; y = y * k + this.wild(x, z) * (1 - k); } return y;
  }
  /** Survey points are far apart out here, so slopes get small bumps between them. Flat land and water stay as measured. */
  private wild(x: number, z: number) { const y = this.far.at(x, z); if (y < 60) return y; const s = Math.min(1, (y - 60) / 500); return y + s * (Math.sin(x * .021 + Math.sin(z * .017) * 2.1) * Math.sin(z * .024 + Math.sin(x * .013) * 1.7) * 3.4 + Math.sin(x * .083 + z * .031) * Math.sin(z * .071 - x * .027) * .9); }
  private grid(g: Grid, d: Uint16Array, x: number, z: number): number {
    const { x0, z0, w, h, cell, hmin, hs } = g;
    const c = Math.min(Math.max((x - x0) / cell - .5, 0), w - 1.001), r = Math.min(Math.max((z - z0) / cell - .5, 0), h - 1.001);
    const i = c | 0, j = r | 0, a = c - i, b = r - j, k = j * w + i;
    return hmin + hs * ((d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + w] * (1 - a) + d[k + w + 1] * a) * b);
  }
  normal(x: number, z: number, o: number[] = []): number[] {
    const e = 1.5, nx = this.at(x - e, z) - this.at(x + e, z), nz = this.at(x, z - e) - this.at(x, z + e), l = Math.hypot(nx, 2 * e, nz);
    o[0] = nx / l; o[1] = 2 * e / l; o[2] = nz / l; return o;
  }
}

/** Floor levels shared by exterior shader, doors and interiors. */
export function levels(b: BData, T: Terrain): { y0: number; fh: number; nf: number; nb: number } {
  const main = b.en?.find(e => e[4]) ?? b.en?.[0];
  const top = b.g + b.e;
  let y0 = main ? T.at(main[0] + main[2], main[1] + main[3]) + .06 : b.g + .1;
  y0 = Math.min(Math.max(y0, b.g), Math.max(b.g, Math.min(b.gm + .3, top - 2.6)));
  const av = top - y0 - .25, st = STYLES[b.s];
  let nf = Math.max(1, b.f);
  const mn = b.s === 'house' || b.s === 'panel' || b.s === 'brick' ? 2.55 : 3;
  while (nf > 1 && av / nf < mn) nf--;
  // tall single rooms: sheds, sports halls and shops with high ceilings keep fewer, taller storeys
  const pref = b.s === 'sport' ? 30 : b.s === 'industrial' || b.s === 'shed' ? 9 : b.s === 'store' ? 7.5 : 5.4;
  while (av / nf > pref) nf++;
  const fh = Math.max(st.bay > 20 ? 2.3 : 2.5, av / nf);
  return { y0, fh, nf, nb: Math.max(0, Math.round((y0 - b.g) / fh - .15)) };
}
export const pts = (p: number[]) => { const o: [number, number][] = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
export function inPoly(x: number, z: number, p: number[]): boolean {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}
export const areaOf = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; };
export const hash = (a: number, b = 0) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export class Rng { constructor(public s: number) { } n() { this.s = (this.s + 0x6D2B79F5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } r(a: number, b: number) { return a + (b - a) * this.n(); } i(n: number) { return (this.n() * n) | 0; } pick<T>(a: readonly T[]): T { return a[(this.n() * a.length) | 0]; } }
