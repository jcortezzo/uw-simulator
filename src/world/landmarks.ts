/** Hand-modelled campus landmarks, placed and sized from lidar and OSM. Each uses the shared architecture material. */
import * as THREE from 'three';
import { Geo, Col, rgb, casters, type V3 } from './geo';
import { SHADOW_ONLY } from '../core/lod';
import { PLAIN, SID, layer, type LAYERS } from './spec';
import { Kit, KM } from './kit';
import { gltf } from '../core/assets';
import { buildSae, SAE_CENTER, SAE_ID } from './sae';
import { RAIL, type Terrain } from './types';

const P = (l: typeof LAYERS[number]) => PLAIN + layer(l);
const GRANITE: V3 = [168, 164, 156], BRICK: V3 = [186, 138, 104];
/** OSM-derived building ids replaced entirely by a model here. */
export const REPLACED = [4377, SAE_ID];
export interface Landmark { name: string; x: number; z: number; r: number; obj: THREE.Object3D; col: Col; far: number; /** Edges a skateboard can grind: see RAIL in types.ts. */ rails?: number[] }

export function archMesh(g: Geo, mat: THREE.Material, shadow: boolean | 'exact' = true) {
  const o = g.out(), b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(o.nor, 3)); b.setAttribute('uv', new THREE.BufferAttribute(o.uv, 2)); b.setAttribute('aA', new THREE.BufferAttribute(o.a, 4)); b.setAttribute('aF', new THREE.BufferAttribute(o.f, 2)); b.setAttribute('aC', new THREE.BufferAttribute(o.col, 4, true)); b.setIndex(new THREE.BufferAttribute(o.idx, 1)); b.computeBoundingSphere();
  const m = new THREE.Mesh(b, mat); m.position.set(g.ox, 0, g.oz); m.receiveShadow = true; m.castShadow = shadow === 'exact'; m.matrixAutoUpdate = false; m.updateMatrix();
  if (shadow === true) { const s = new THREE.BufferGeometry(); s.setAttribute('position', b.attributes.position); s.setIndex(new THREE.BufferAttribute(casters(o.pos, o.idx), 1)); s.boundingSphere = b.boundingSphere; const c = new THREE.Mesh(s, mat); c.castShadow = true; c.layers.set(SHADOW_ONLY); c.matrixAutoUpdate = false; m.add(c); }
  return m;
}
type Pt = [number, number];
/** Pointed arch outline (t, y), bottom left, over the top, bottom right. */
function pointed(c: number, hw: number, y0: number, ys: number, rise: number, n = 7): Pt[] {
  const xc = (hw * hw - rise * rise) / (2 * hw), R = hw - xc, e = Math.asin(rise / R), up: Pt[] = []; for (let i = 0; i <= n; i++) { const a = e * i / n; up.push([xc + Math.cos(a) * R, ys + Math.sin(a) * R]); } up[n][0] = 0;
  return [[c - hw, y0], ...up.map(([x, y]): Pt => [c - x, y]), ...up.slice(0, -1).reverse().map(([x, y]): Pt => [c + x, y]), [c + hw, y0]];
}
/** Draws on an upright plane: t runs along it, y up, o outward. */
class Front {
  constructor(public g: Geo, public pt: (t: number, o: number) => [number, number], public n: [number, number], public gy: number) { }
  p(t: number, y: number, o: number): V3 { const q = this.pt(t, o); return [q[0], y, q[1]]; }
  face(out: Pt[], holes: Pt[][], o: number) { const v2 = (r: Pt[]) => r.map(q => new THREE.Vector2(q[0], q[1])), all = [...out, ...holes.flat()], g = this.g, n: V3 = [this.n[0], 0, this.n[1]]; for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v2(out), holes.map(v2))) { const [A, B, C] = [all[i], all[j], all[k]]; g.tri(this.p(...A, o), this.p(...B, o), this.p(...C, o), n, [A[0], A[1] - this.gy, B[0], B[1] - this.gy, C[0], C[1] - this.gy]); } }
  /** Skin between two depths along an outline; s = 1 faces the middle of the outline, -1 away from it. */
  band(r: Pt[], o0: number, o1: number, s: number, close = false) { let cx = 0, cy = 0; for (const q of r) { cx += q[0] / r.length; cy += q[1] / r.length; } let u = 0; const tx = -this.n[1], tz = this.n[0], e = this.pt(1, 0), f = this.pt(0, 0), sg = (e[0] - f[0]) * tx + (e[1] - f[1]) * tz > 0 ? 1 : -1; for (let i = 0; i + 1 < r.length + (close ? 1 : 0); i++) { const A = r[i], B = r[(i + 1) % r.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 1e-3) continue; let a = -(B[1] - A[1]) / l, b = (B[0] - A[0]) / l; if ((a * (cx - A[0]) + b * (cy - A[1])) * s < 0) { a = -a; b = -b; } this.g.quad(this.p(...A, o0), this.p(...B, o0), this.p(...B, o1), this.p(...A, o1), [a * tx * sg, b, a * tz * sg], [u, 0, u + l, 0, u + l, Math.abs(o1 - o0), u, Math.abs(o1 - o0)]); u += l; } }
  /** Moulding of width w around an outline, standing from o0 to o1. */
  trim(r: Pt[], w: number, o0: number, o1: number) { const n = r.length, big = r.map((q, i): Pt => { const a = r[Math.max(0, i - 1)], b = r[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return i === 0 ? [q[0] - w, q[1]] : i === n - 1 ? [q[0] + w, q[1]] : [q[0] - (b[1] - a[1]) / l * w, q[1] + (b[0] - a[0]) / l * w]; }); this.face([...big, ...r.slice().reverse()], [], o1); this.band(big, o0, o1, -1); this.band(r, o0, o1, 1); }
  bar(t: number, y: number, w: number, h: number, o: number, d: number) { const q = this.pt(t, o), e = this.pt(t + 1, o); this.g.box(q[0], y, q[1], w, h, d, e[0] - q[0], e[1] - q[1], true); }
  ringAt(t: number, y: number, r: number, w: number, o0: number, o1: number) { const c = (R: number): Pt[] => Array.from({ length: 14 }, (_, i) => [t + Math.cos(i / 14 * 6.2832) * R, y + Math.sin(i / 14 * 6.2832) * R]); this.face(c(r), [c(r - w)], o1); this.band(c(r), o0, o1, -1, true); this.band(c(r - w), o0, o1, 1, true); }
}
/** Tapered prism with n sides, for shafts, spires and carved figures. */
function taper(g: Geo, x: number, y: number, z: number, r0: number, r1: number, h: number, n = 8, a0 = 0) { for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832, b = a0 + (i + 1) / n * 6.2832, m = (a + b) / 2, s = (r0 - r1) / Math.hypot(h, r0 - r1), c = Math.sqrt(1 - s * s), w = 2 * r0 * Math.sin(Math.PI / n), A: V3 = [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], B: V3 = [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], N: V3 = [Math.cos(m) * c, s, Math.sin(m) * c]; if (r1 < .01) g.tri(A, B, [x, y + h, z], N, [0, 0, w, 0, w / 2, h]); else { g.quad(A, B, [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], N, [0, 0, w, 0, w, h, 0, h]); g.tri([x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], [x, y + h, z], [0, 1, 0], [0, 0, w, 0, w / 2, r1]); } } }

/** West front on Red Square, modelled from photographs: eleven bays, brick reading-room wall with traceried lancets over a cream stone base, three gabled portals, terrace and stair. */
function suzzallo(T: Terrain): Landmark {
  const A = [-224.36, 204.08], B = [-235.23, 269.44], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, s = uz > 0 ? 1 : -1, n: [number, number] = [-uz * s, ux * s], g = new Geo(-230, 237), /** The doors as seen until the inside of the library is there. */ shut = new Geo(-230, 237), col = new Col(), rails: number[] = [];
  const pt = (t: number, o: number): [number, number] => [A[0] + ux * t + n[0] * o, A[1] + uz * t + n[1] * o], gy = T.at(...pt(L / 2, 2)) + .06, y0 = gy - 2.6, D = 1.15, N = 11, bw = (L - 8) / N, t0 = 4, t1 = L - 4, top = gy + 21.7, F = new Front(g, pt, n, gy);
  const BR: V3 = [206, 150, 112], ST: V3 = [184, 168, 147], SD: V3 = [164, 147, 125], stone = (c = ST) => g.set(P('concrete'), c), glass = (a: number, b: number, lo: number, hi: number, o: number, base: number) => { const p = pt(a, o), q = pt(b, o); g.set(SID.indexOf('reading'), ST, L - 8, 22, .31, 1); const k = (t: number) => t - t0; g.quad([p[0], lo, p[1]], [q[0], lo, q[1]], [q[0], hi, q[1]], [p[0], hi, p[1]], [n[0], 0, n[1]], [k(a), lo - base, k(b), lo - base, k(b), hi - base, k(a), hi - base]); };
  { const a = pt(t0, D), b = pt(t1, D); col.wall(a[0], a[1], b[0], b[1], y0, top); }
  const mid = (k: number) => Math.abs(k - (N - 1) / 2) <= 1;
  for (let k = 0; k < N; k++) {
    const a = t0 + k * bw, b = a + bw, c = (a + b) / 2, hi = pointed(c, 1.55, gy + 10.3, gy + 17.5, 2.75, 9);
    g.set(P('brick'), BR); F.face([[a, gy + 9.6], [b, gy + 9.6], [b, top], [a, top]], [hi], D); stone(); F.trim(hi, .34, D, D + .14); stone(SD); F.band(hi, D - .55, D, 1); F.bar(c, gy + 10.12, 3.9, .22, D + .05, .5);
    glass(c - 1.6, c + 1.6, gy + 10.3, gy + 20.3, D - .5, gy + 1.9); stone(ST); F.bar(c, gy + 10.3, .16, 6.9, D - .3, .22); for (const e of [-1, 1]) F.trim(pointed(c + e * .78, .68, gy + 15.6, gy + 16.1, 1.15, 5), .11, D - .42, D - .22); F.bar(c, gy + 13.4, 3.1, .13, D - .34, .16); F.ringAt(c, gy + 18.15, .66, .12, D - .42, D - .22); F.ringAt(c, gy + 18.15, .3, .07, D - .42, D - .26);
    stone(SD); F.bar(c, gy + 9.45, bw, .3, D + .12, .34);
    if (!mid(k)) { // arched ground-floor window over a panelled apron
      const lo = pointed(c, 1.4, gy + 1.5, gy + 5.4, 2.3, 8); stone(); F.face([[a, y0], [b, y0], [b, gy + 9.6], [a, gy + 9.6]], [lo], D); F.trim(lo, .32, D, D + .14); stone(SD); F.band(lo, D - .55, D, 1); F.bar(c, gy + 1.3, 3.5, .22, D + .05, .5);
      glass(c - 1.45, c + 1.45, gy + 1.5, gy + 7.75, D - .5, gy - 6.9); stone(); F.bar(c, gy + 1.5, .15, 4.2, D - .3, .22); for (const e of [-1, 1]) F.trim(pointed(c + e * .7, .6, gy + 4.4, gy + 4.8, 1, 5), .1, D - .42, D - .22); F.ringAt(c, gy + 6.3, .55, .11, D - .42, D - .22); for (const e of [-.9, 0, .9]) { stone(SD); F.ringAt(c + e, gy + .55, .34, .07, D, D + .05); }
    } else { // gabled portal, four receding orders
      const o = D + 1, w = 2.28, arch = (r: number) => pointed(c, 1.86 - r * .17, gy, gy + 4.5 + r * .05, 2.75 - r * .22, 8); stone(); F.face([[a, gy + 8], [b, gy + 8], [b, gy + 9.6], [a, gy + 9.6]], [], D); F.face([[a, y0], [a + .6, y0], [a + .6, gy + 8], [a, gy + 8]], [], D); F.face([[b - .6, y0], [b, y0], [b, gy + 8], [b - .6, gy + 8]], [], D);
      const gable: Pt[] = [[c - w, gy - .3], [c + w, gy - .3], [c + w, gy + 7.4], [c, gy + 10.9], [c - w, gy + 7.4]]; F.face(gable, [arch(0)], o); F.band([[c + w, gy - .3], [c + w, gy + 7.4], [c, gy + 10.9], [c - w, gy + 7.4], [c - w, gy - .3]], D - .05, o, -1);
      for (let r = 0; r < 4; r++) { stone(r % 2 ? SD : ST); F.band(arch(r), o - .34 * (r + 1), o - .34 * r, 1); if (r < 3) F.trim(arch(r + 1), .17, o - .34 * (r + 1) - .02, o - .34 * (r + 1)); }
      { const l = Math.hypot(w, 3.5), e = (d: number): Pt[] => [[c - w - .12, gy + 7.3 + d], [c, gy + 10.9 + d * l / w * .62], [c + w + .12, gy + 7.3 + d]]; stone(SD); const lo2 = e(0), up2 = e(.3); F.face([...lo2, ...up2.slice().reverse()], [], o + .12); F.band(up2, o - .6, o + .12, -1); F.band(lo2, o, o + .12, 1); F.ringAt(c, gy + 8.75, .5, .1, o, o + .07); }
      { const q = pt(c, o - .1); stone(); taper(g, q[0], gy + 11.1, q[1], .22, .16, .5, 6); taper(g, q[0], gy + 11.6, q[1], .26, 0, .9, 6); }
      glass(c - 1.35, c + 1.35, gy + 3.1, gy + 7.2, o - 1.42, gy - 5.4); { const p = pt(c - 1.35, o - 1.4), q = pt(c + 1.35, o - 1.4); shut.set(90, [60, 62, 64], 2.7, 3, 2); shut.wall(p[0], p[1], q[0], q[1], gy, gy + 3, n[0], n[1], gy); } stone(SD); F.bar(c, gy + 3, 2.7, .16, o - 1.3, .2); F.bar(c, gy + 3.1, .13, 3, o - 1.3, .16);
    }
  }
  for (let i = 0; i <= N; i++) { // buttresses: stone base, carved figure, brick shaft, pinnacle above the parapet
    const t = t0 + i * bw, por = i >= 4 && i <= 7, x = (o: number) => pt(t, o), slope = (w: number, y: number, o0: number, o1: number, h: number) => { const l = t - w / 2, r = t + w / 2, d = o1 - o0, q = Math.hypot(h, d); g.quad(F.p(l, y, o1), F.p(r, y, o1), F.p(r, y + h, o0), F.p(l, y + h, o0), [n[0] * h / q, d / q, n[1] * h / q], [0, 0, w, 0, w, q, 0, q]); for (const e of [l, r]) g.tri(F.p(e, y, o1), F.p(e, y, o0), F.p(e, y + h, o0), [e === l ? -ux : ux, 0, e === l ? -uz : uz], [0, 0, d, 0, d, h]); };
    stone(); F.bar(t, y0, 1.35, gy + 8.4 - y0, D + .8, 1.6); stone(SD); F.bar(t, y0, 1.55, gy + .9 - y0, D + .85, 1.8); slope(1.35, gy + 8.4, D + .9, D + 1.6, .9); col.box(x(D + .8)[0], y0, x(D + .8)[1], 1.5, 9, 1.7, ux, uz);
    g.set(P('brick'), BR); F.bar(t, gy + 8.4, 1.15, 7.2, D + .45, .9); stone(); F.bar(t, gy + 9.5, 1.25, .35, D + .48, 1); F.bar(t, gy + 15.4, 1.25, .3, D + .48, 1.02); slope(1.15, gy + 15.7, D + .55, D + .95, .6); F.bar(t, gy + 15.6, 1.0, 6.6, D + .28, .56); F.face([[t - .5, gy + 20.4], [t + .5, gy + 20.4], [t, gy + 21.6]], [], D + .62); stone(SD); F.trim(pointed(t, .24, gy + 16.6, gy + 18.9, .45, 4), .09, D + .56, D + .64);
    { const q = x(D + .3), a = Math.atan2(uz, ux) + Math.PI / 4; stone(); taper(g, q[0], gy + 22.2, q[1], .56, .5, 1.5, 4, a); taper(g, q[0], gy + 23.7, q[1], .62, .06, 2.5, 4, a); taper(g, q[0], gy + 26.1, q[1], .16, 0, .35, 4, a); for (const e of [-1, 1]) { const c = pt(t + e * .36, D + .62); taper(g, c[0], gy + 22, c[1], .13, 0, 1.1, 4, a); } }
    if (!por || i === 4 || i === 7) { const q = x(D + 1.22); stone(SD); F.bar(t, gy + 9.28, .62, .2, D + 1.2, .6); stone([186, 170, 146]); taper(g, q[0], gy + 9.45, q[1], .27, .2, .95, 7); taper(g, q[0], gy + 10.4, q[1], .25, .13, .42, 7); taper(g, q[0], gy + 10.82, q[1], .12, .1, .26, 7); }
  }
  stone(SD); F.bar(L / 2, top - .1, L - 7.6, .34, D + .02, .5); stone(); F.bar(L / 2, top + 1.2, L - 8, .2, D - .02, .34); for (let t = t0 + .6; t < t1 - .5; t += .46) F.bar(t, top + .2, .15, 1.05, D - .02, .2); // pierced parapet
  for (const e of [t0 - .9, t1 + .9]) { const q = pt(e, D - .7); stone(); taper(g, q[0], y0, q[1], 1.75, 1.7, gy + 9.6 - y0, 8, .39); g.set(P('brick'), BR); taper(g, q[0], gy + 9.6, q[1], 1.55, 1.55, 12, 8, .39); stone(SD); taper(g, q[0], gy + 21.5, q[1], 1.75, 1.75, .4, 8, .39); stone(); taper(g, q[0], gy + 21.9, q[1], 1.45, 1.4, 2.6, 8, .39); stone(SD); taper(g, q[0], gy + 24.4, q[1], 1.62, 1.62, .3, 8, .39); stone(); taper(g, q[0], gy + 24.7, q[1], 1.5, .08, 4.6, 8, .39); for (let i = 0; i < 8; i++) { const a = .39 + i / 8 * 6.2832; taper(g, q[0] + Math.cos(a) * 1.45, gy + 24.5, q[1] + Math.sin(a) * 1.45, .16, 0, 1.3, 4); } col.box(q[0], y0, q[1], 2.8, 12, 2.8, ux, uz); }
  { // terrace, balustrade and the wide stair down to the square
    const O = 6.2, c = L / 2, H = 8.4, a0 = 11.5, a1 = L - 11.5, G0: V3 = [196, 190, 178], bal = (p: number, q: number, o: number) => { const l = q - p, m = (p + q) / 2; stone(SD); F.bar(m, gy, l, .16, o, .34); stone(); F.bar(m, gy + .78, l, .16, o, .36); for (let t = p + .25; t < q - .1; t += .34) { const z = pt(t, o); taper(g, z[0], gy + .16, z[1], .1, .065, .62, 5); } for (const t of [p, q]) F.bar(t, y0, .55, gy + 1.08 - y0, o, .55); const k = pt(m, o); col.box(k[0], gy, k[1], l, 1, .35, ux, uz); for (const e of [-.12, .12]) { const a = pt(p, o + e), b = pt(q, o + e); rails.push(a[0], gy + 1, a[1], b[0], gy + 1, b[1], RAIL.stone); } };
    const slab = (p: number, q: number, o0: number, o1: number, y: number) => { const m = pt((p + q) / 2, (o0 + o1) / 2); g.box(m[0], y0, m[1], q - p, y - y0, o1 - o0, ux, uz); col.box(m[0], y0, m[1], q - p, y - y0, o1 - o0, ux, uz); };
    g.set(P('concrete'), G0); slab(a0, a1, D - .3, O, gy); bal(a0, c - H, O - .25); bal(c + H, a1, O - .25);
    const yb = T.at(...pt(c, O + 5)), ns = Math.max(5, Math.round((gy - yb) / .155)), run = 5 / ns; for (let i = 0; i < ns; i++) { const y = gy - (i + 1) * (gy - yb) / (ns + 1), m = pt(c, O + run * (i + .5)); g.set(P('concrete'), [204, 199, 188]); g.box(m[0], y0, m[1], H * 2, y - y0, run + .02, ux, uz); g.set(P('concrete'), [172, 166, 154]); F.bar(c, y - .035, H * 2 + .02, .036, O + run * (i + 1) - .02, .06); }
    const r0 = pt(c - H, O), r1 = pt(c + H, O), r2 = pt(c + H, O + 5), r3 = pt(c - H, O + 5); col.quad([r0[0], gy, r0[1]], [r1[0], gy, r1[1]], [r2[0], yb, r2[1]], [r3[0], yb, r3[1]]);
    for (const e of [-1, 1]) { stone(SD); F.bar(c + e * (H + .3), y0, .6, gy + .2 - y0, O + 1.2, 2.6); F.bar(c + e * (H + .3), y0, .6, (gy + yb) / 2 + .2 - y0, O + 3.8, 2.6); for (const z of [1.2, 3.8]) { const q = pt(c + e * (H + .3), O + z); col.box(q[0], y0, q[1], .6, (z < 2 ? gy : (gy + yb) / 2) + .2 - y0, 2.6, ux, uz); } const k = pt(c + e * (H + .3), O + .3); stone(); taper(g, k[0], gy + .2, k[1], .34, .5, .7, 8);
      { // clipped box shrub: a dark core under some two hundred single leaves
        let s = 7 + e; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, cy = gy + 1.18; for (let i = 0; i < 50; i++) rnd(); g.set(P('stucco'), [34, 50, 27]); taper(g, k[0], gy + .86, k[1], .3, .42, .22, 9); taper(g, k[0], gy + 1.08, k[1], .42, .36, .24, 9); taper(g, k[0], gy + 1.32, k[1], .36, .1, .14, 9);
        for (let i = 0; i < 230; i++) { const u = -.62 + 1.62 * (i + .5) / 230, a = i * 2.39996, h = Math.sqrt(1 - Math.min(1, u * u)), d: V3 = [Math.cos(a) * h, u, Math.sin(a) * h], R = .4 + rnd() * .1, c0: V3 = [k[0] + d[0] * R * 1.12, cy + d[1] * R * .82, k[1] + d[2] * R * 1.12], w = rnd() * 6.28, r: V3 = [-Math.sin(a), 0, Math.cos(a)], v: V3 = [-Math.cos(a) * u, h, -Math.sin(a) * u], cs = Math.cos(w), sn = Math.sin(w), L2 = .085 + rnd() * .05, t: V3 = [r[0] * cs + v[0] * sn + d[0] * .55, r[1] * cs + v[1] * sn + d[1] * .55, r[2] * cs + v[2] * sn + d[2] * .55], b: V3 = [-r[0] * sn + v[0] * cs, -r[1] * sn + v[1] * cs, -r[2] * sn + v[2] * cs], q = (f: number, m: number): V3 => [c0[0] + t[0] * L2 * f + b[0] * m, c0[1] + t[1] * L2 * f + b[1] * m, c0[2] + t[2] * L2 * f + b[2] * m], sh = .75 + rnd() * .6;
          g.set(P('stucco'), [58 * sh, 88 * sh, 42 * sh]); const A = q(-.6, 0), Z = q(1, 0), M = q(.15, .034), O2 = q(.15, -.034); g.tri(A, M, Z, d, [0, 0, .05, .05, 0, .1]); g.tri(A, Z, O2, d, [0, 0, 0, .1, .05, .05]); } } }
    g.set(P('metal'), [48, 50, 54]); const dy = gy - yb, sl = Math.hypot(5, dy); for (const e of [-2.9, 2.9]) for (const w of [-.42, .42]) { const t = c + e + w; rails.push(...F.p(t, gy + .95, O), ...F.p(t, yb + .95, O + 5), RAIL.metal); for (const h of [.92, .5]) { const a = F.p(t - .025, gy + h, O), b = F.p(t + .025, gy + h, O), d = F.p(t + .025, yb + h, O + 5), f = F.p(t - .025, yb + h, O + 5); g.quad(a, b, d, f, [n[0] * dy / sl, 5 / sl, n[1] * dy / sl], [0, 0, .05, 0, .05, sl, 0, sl]); const k: V3 = [a[0], a[1] - .05, a[2]], k2: V3 = [f[0], f[1] - .05, f[2]], j: V3 = [b[0], b[1] - .05, b[2]], j2: V3 = [d[0], d[1] - .05, d[2]]; g.quad(a, f, k2, k, [-ux, 0, -uz], [0, 0, sl, 0, sl, .05, 0, .05]); g.quad(b, d, j2, j, [ux, 0, uz], [0, 0, sl, 0, sl, .05, 0, .05]); } for (let i = 0; i <= 3; i++) F.bar(t, gy - dy * i / 3 - .2, .05, 1.12, O + 5 * i / 3, .05); }
  }
  return { name: 'Suzzallo west front', x: -230, z: 237, r: 45, obj: new THREE.Group(), col, rails, far: 900, ...{ _g: g, _shut: shut } } as Landmark & { _g: Geo };
}

/** Denny Hall's front, from photographs: curved gables with a clock, two cone-roofed towers, belfry, chimneys, dormers and an arched porch. */
function denny(T: Terrain) {
  const A = [-229.46, -39.34], L = 15.65, ux = -.7007, uz = .7135, n: [number, number] = [.7135, .7007], g = new Geo(-235, -34), col = new Col(), M = L / 2, E = 73.75;
  const pt = (t: number, o: number): [number, number] => [A[0] + ux * (t + M) + n[0] * o, A[1] + uz * (t + M) + n[1] * o], gy = T.at(...pt(0, 3)), F = new Front(g, pt, n, gy), Bk = new Front(g, pt, [-n[0], -n[1]], gy);
  const ST: V3 = [211, 196, 164], SD: V3 = [192, 176, 144], SL: V3 = [84, 86, 90], stone = (c = ST) => g.set(P('stone'), c), slate = () => g.set(P('shingle'), SL), dark = () => g.set(P('metal'), [44, 54, 64]);
  const both = (a: number[][]): Pt[] => [...a.map(([t, y]): Pt => [-t, E + y]), ...a.slice().reverse().filter(q => q[0]).map(([t, y]): Pt => [t, E + y])], round = (c: number, hw: number, y0: number, ys: number): Pt[] => pointed(c, hw, y0, ys, hw * .995, 7);
  const rim = both([[8.1, -.5], [8.1, 2.7], [7.6, 3.1], [7.3, 4.2], [6.5, 4.9], [6.1, 6], [5.4, 7], [4.7, 6], [4.4, 5], [3.9, 4.8], [3.6, 6.6], [3.2, 8], [2.2, 8.8], [1.8, 10.3], [1.1, 11.4], [0, 12.4]]), W: Pt[][] = [[-5.4, .95], [-1.7, .7], [0, .7], [1.7, .7], [5.4, .95]].map(([c, w]): Pt[] => [[c - w, E + .7], [c - w, E + 3.3], [c + w, E + 3.3], [c + w, E + .7]]);
  stone(); F.face(rim, W, .4); Bk.face(rim, [], -.5); stone(SD); F.band(rim, -.5, .4, -1); F.trim(rim, .22, .3, .62); for (const q of W) { stone(SD); F.band(q, .05, .4, 1, true); dark(); F.face(q, [], .06); const c = (q[0][0] + q[2][0]) / 2, w = q[2][0] - q[0][0]; stone([232, 226, 212]); F.bar(c, E + .7, .09, 2.6, .12, .1); F.bar(c, E + 2.2, w, .09, .12, .1); }
  stone(SD); F.bar(0, E - .35, 16.6, .4, .45, .55); F.bar(0, E + 4.1, 8, .22, .45, .3); { stone([236, 232, 220]); const c: Pt[] = Array.from({ length: 24 }, (_, i): Pt => [Math.cos(i / 24 * 6.2832) * .95, E + 7 + Math.sin(i / 24 * 6.2832) * .95]); F.face(c, [], .46); stone(SD); F.ringAt(0, E + 7, 1.2, .26, .4, .58); dark(); F.bar(0, E + 7, .09, .72, .5, .04); F.bar(.26, E + 6.96, .52, .08, .5, .04); }
  for (const [t, y] of [[0, 12.4], [-5.4, 7], [5.4, 7], [-8, 2.9], [8, 2.9]]) { const q = pt(t, 0); stone(); taper(g, q[0], E + y, q[1], .2, .16, .5, 6); taper(g, q[0], E + y + .5, q[1], .3, .04, .95, 6); }
  for (const [x, z] of [[-227.35, -43.05], [-244.1, -26.8]]) { for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832 + .3, c = Math.cos(a), w = Math.sin(a); if (c * n[0] + w * n[1] < .1) continue; for (let f = 0; f < 3; f++) { const y = gy + 1.5 + f * 4.75, R = 4.1, h = f ? 2.5 : 1.5; stone(SD); g.box(x + c * (R - .02), y - .16, z + w * (R - .02), 1.5, h + .34, .3, -w, c, true); dark(); g.box(x + c * (R + .1), y, z + w * (R + .1), 1.14, h, .16, -w, c); stone([232, 226, 212]); g.box(x + c * (R + .17), y, z + w * (R + .17), .07, h, .06, -w, c); g.box(x + c * (R + .17), y + h * .58, z + w * (R + .17), 1.14, .07, .06, -w, c); } }
    stone(SD); taper(g, x, E - .35, z, 4.62, 4.75, .55, 20); slate(); taper(g, x, E + .2, z, 4.8, 0, 8.8, 20); g.set(P('metal'), [70, 74, 78]); taper(g, x, E + 8.7, z, .16, .03, 1.5, 6); }
  { const [x, z] = pt(0, -5), y = E + 8.9; g.set(P('metal'), [78, 92, 88]); taper(g, x, y, z, 2, 1.75, 2.4, 8); taper(g, x, y + 2.4, z, 2.05, 2.05, .25, 8); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; taper(g, x + Math.cos(a) * 1.5, y + 2.6, z + Math.sin(a) * 1.5, .2, .17, 2.2, 6); } dark(); taper(g, x, y + 2.6, z, .8, .8, 2.2, 8); g.set(P('metal'), [78, 92, 88]); taper(g, x, y + 4.8, z, 2.1, 1.75, .5, 8); taper(g, x, y + 5.3, z, 1.75, .7, 1.4, 8); taper(g, x, y + 6.7, z, .62, .55, 1, 8); taper(g, x, y + 7.7, z, .72, .1, 1.1, 8); taper(g, x, y + 8.8, z, .06, .02, 1.6, 5); }
  for (const e of [-1, 1]) { // dormers and chimneys on the wings
    for (const t of [14.6, 20.6]) { const q = pt(e * t, -4.7); stone(); g.box(q[0], E + 1, q[1], 2.3, 3.5, 3, ux, uz); slate(); taper(g, q[0], E + 4.5, q[1], 2.15, 0, 2.5, 4, Math.atan2(uz, ux) + Math.PI / 4); dark(); for (const w of [-.5, .5]) F.bar(e * t + w, E + 2.5, .8, 1.5, -3.2, .06); stone(SD); F.bar(e * t, E + 2.3, 2.1, .16, -3.1, .25); }
    for (const t of [10.6, 12.3]) { const q = pt(e * (t + 11), -15); stone(SD); g.box(q[0], E + 3, q[1], 1.1, 9.4, 1.1, ux, uz); stone(); g.box(q[0], E + 12.4, q[1], 1.4, .35, 1.4, ux, uz); taper(g, q[0], E + 12.7, q[1], .42, .34, .9, 8); } }
  { // porch: three round arches carrying a balcony
    const O = 3.1, Y = gy - .6, H = gy + 5.3, ar = [-3.7, 0, 3.7].map(c => round(c, 1.35, Y, gy + 2.9)); stone(); F.face([[-5.7, Y], [5.7, Y], [5.7, H], [-5.7, H]], ar, O); Bk.face([[-5.7, Y], [5.7, Y], [5.7, H], [-5.7, H]], ar, O - .6); stone(SD); for (const a of ar) { F.band(a, O - .6, O, 1); F.trim(a, .24, O, O + .1); }
    for (const e of [-1, 1]) { const q = pt(e * 5.4, O / 2 - .1); stone(); g.box(q[0], Y, q[1], .6, H - Y, O - .2, ux, uz); col.box(q[0], Y, q[1], .6, 5, O, ux, uz); } for (const t of [-5.4, -1.85, 1.85, 5.4]) { const q = pt(t, O - .3); col.box(q[0], Y, q[1], t * t > 9 ? .6 : 1, 6, .6, ux, uz); for (const w of [-.3, .3]) { const c = pt(t + w * 1.3, O + .18); stone(SD); taper(g, c[0], Y, c[1], .2, .16, gy + 2.75 - Y, 8); } }
    const m = pt(0, O / 2); stone(SD); g.box(m[0], H, m[1], 12, .34, O + .5, ux, uz, true); F.bar(0, H + 1.15, 11.6, .18, O - .05, .34); stone(); for (let t = -5.6; t <= 5.7; t += .42) { const q = pt(t, O - .05); taper(g, q[0], H + .34, q[1], .1, .07, .82, 5); } for (const t of [-5.7, -1.9, 1.9, 5.7]) F.bar(t, H + .3, .4, 1.15, O - .05, .42); }
  return { g, col };
}

/** Colonnade on the east front of Architecture Hall, from photographs: paired two-storey columns on a stone base, a deep entablature and a parapet. */
function archHall(T: Terrain) {
  const X = -375.82, Z = 380.05, g = new Geo(-372, 380), col = new Col(), pt = (t: number, o: number): [number, number] => [X + o, Z - t], gy = T.at(...pt(0, 4)), F = new Front(g, pt, [1, 0], gy), ST: V3 = [206, 184, 152], SD: V3 = [188, 164, 132], stone = (c = ST) => g.set(P('concrete'), c), O = 1.5, B = gy + 4.5, E = 33.92 + 14.67;
  for (const s of [-1, 1]) { stone(SD); F.bar(s * 5.2, gy - 2, 6.2, B - gy + 2, O / 2, O); const q = pt(s * 5.2, O / 2); col.box(q[0], gy - 2, q[1], O, 6.4, 6.2, 1, 0); stone(); F.bar(s * 5.2, B, 6.5, .3, O / 2 + .08, O + .16);
    for (const t of [2.75, 4.1, 6.3, 7.65]) { const c = pt(s * t, O * .55); stone(); g.box(c[0], B + .3, c[1], 1.1, .28, 1.1, 1, 0); taper(g, c[0], B + .58, c[1], .5, .44, .2, 16); taper(g, c[0], B + .78, c[1], .42, .35, E - B - 2.5, 16); taper(g, c[0], E - 1.72, c[1], .36, .55, .34, 16); g.box(c[0], E - 1.38, c[1], 1.16, .2, 1.16, 1, 0); } }
  stone(SD); F.bar(0, gy + 3.7, 4.4, .8, O / 2, O); stone(); F.bar(0, B, 4.4, .3, O / 2 + .08, O + .16); F.bar(0, E - 1.18, 16.9, 1.15, O / 2, O); F.bar(0, E - .05, 17.5, .34, O / 2 + .15, O + .4); F.bar(0, E + .3, 16.6, 1.15, O / 2 - .1, O - .2); stone(SD); F.bar(0, E - .72, 16.95, .12, O / 2 + .03, O + .06);
  for (let t = -8; t <= 8.1; t += .5) { stone(); F.bar(t, E - .22, .22, .17, O + .12, .2); }
  return { g, col };
}

/** Kane Hall on Red Square, from photographs: a concrete colonnade, a cantilevered gallery on sloping haunches, paired slit windows, and the steel carillon on the stair tower. */
function kane(T: Terrain) {
  const A = [-303.49, 175.27], B = [-260.91, 196.84], L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, n: [number, number] = [-uz, ux], g = new Geo(-282, 188), col = new Col();
  const pt = (t: number, o: number): [number, number] => [A[0] + ux * t + n[0] * o, A[1] + uz * t + n[1] * o], gy = T.at(...pt(L / 2, 3)), yb = gy - 1.5, top = 65.1, F = new Front(g, pt, n, gy), Bk = new Front(g, pt, [-n[0], -n[1]], gy), N = 10, bw = L / N, O = 3.4, W = .98, CO: V3 = [146, 137, 119], CD: V3 = [128, 119, 102], con = (c = CO) => g.set(P('concrete'), c), dark = () => g.set(P('metal'), [38, 36, 35]);
  const rect = (a: number, b: number, lo: number, hi: number): Pt[] => [[a, lo], [b, lo], [b, hi], [a, hi]], sl = gy + 6.1, H = top - 1.15;
  for (let k = 0; k < N; k++) {
    const a = k * bw, b = a + bw, c = (a + b) / 2, slit = [-.82, .82].map(e => rect(c + e - .48, c + e + .48, sl + 1.3, H - .9)), lo = k % 3 === 1 ? rect(c - 1.3, c + 1.3, gy + .02, gy + 2.9) : null;
    con(); F.face(rect(a, b, sl, H), slit, W); con(CD); F.face(rect(a, b, yb, sl), lo ? [lo] : [], W); for (const s of slit) { con(CD); F.band(s, W - .26, W, 1, true); dark(); F.face(s, [], W - .25); con([70, 66, 60]); F.bar(c + (s[0][0] + s[1][0]) / 2 - c, sl + 4.6, .96, .16, W - .2, .08); }
    if (lo) { con(CD); F.band(lo, W - .27, W, 1); { dark(); F.face(lo, [], W - .26); con([86, 82, 76]); F.bar(c, gy + .02, .1, 2.88, W - .2, .1); F.bar(c, gy + 2.2, 2.6, .1, W - .2, .1); } }
    con(CD); const p0 = F.p(a, gy + 3.9, W), p1 = F.p(b, gy + 3.9, W), p2 = F.p(b, gy + 5.5, O - .9), p3 = F.p(a, gy + 5.5, O - .9), q = Math.hypot(1.6, O - .9 - W); g.quad(p0, p1, p2, p3, [n[0] * 1.6 / q, -(O - .9 - W) / q, n[1] * 1.6 / q], [0, 0, bw, 0, bw, q, 0, q]); // sloping haunch under the gallery
  }
  con(); { const m = pt(L / 2, (W + O) / 2 - .3); g.box(m[0], gy + 5.5, m[1], L, .62, O - W - .6, ux, uz, true); F.bar(L / 2, sl + .95, L, .24, O - .95, .4); con(CD); for (let t = .5; t < L; t += .42) F.bar(t, sl, .14, .95, O - .95, .18); }
  con(); { const m = pt(L / 2, (O + .5) / 2); g.box(m[0], H, m[1], L + .5, top - H + .25, O + .5, ux, uz, true); con(CD); for (let k = 0; k <= N; k++) { const q = pt(k * bw, O / 2); g.box(q[0], H - .5, q[1], .5, .5, O, ux, uz, true); } }
  for (let k = 0; k <= N; k++) { const t = Math.min(L - .35, Math.max(.35, k * bw)), q = pt(t, O - .05), e = k === 0 || k === N ? 1.1 : .72; con(); g.box(q[0], yb, q[1], e, H - yb + .02, 1.15, ux, uz); col.box(q[0], yb, q[1], e, 14, 1.15, ux, uz); if (k < N) { con(CD); const d = pt(t, 1.6); g.box(d[0], gy + 4.4, d[1], .36, 1.15, 2.6, ux, uz, true); } }
  for (const [t, s] of [[0, -1], [L, 1]] as const) { const q = pt(t - s * .2, .9); con(); g.box(q[0], yb, q[1], .4, H - yb, 1.8, ux, uz); col.box(q[0], yb, q[1], .4, 14, 1.8, ux, uz); } void Bk;
  { // stair tower and carillon
    const x = -249.2, z = 188.4, a = .17, vx = Math.cos(a), vz = Math.sin(a), y = T.at(x, z) - 1; g.set(P('brick'), BRICK); g.box(x, y, z, 7, 66.6 - y, 9, vx, vz); con(); g.box(x, 66.6, z, 7.15, .3, 9.15, vx, vz, true); col.box(x, y, z, 7, 18, 9, vx, vz); g.set(P('metal'), [44, 45, 47]); const at = (u: number, w: number): [number, number] => [x + vx * u - vz * w, z + vz * u + vx * w];
    for (const u of [-2.4, 0, 2.4]) for (const w of [-2.4, 2.4]) { const q = at(u, w); g.box(q[0], 66.9, q[1], .2, 5.4, .2, vx, vz); } for (let i = 0; i < 4; i++) { const Y = 68.4 + i * 1.25; for (const w of [-2.4, 2.4]) { const q = at(0, w), r = at(w, 0); g.box(q[0], Y, q[1], 5, .18, .18, vx, vz, true); g.box(r[0], Y, r[1], .18, .18, 5, vx, vz, true); } g.set(P('metal'), [92, 84, 66]); for (let j = 0; j < 5; j++) { const q = at(-1.9 + j * .95, -1.2), r = at(-1.9 + j * .95, 1.2), s = .34 - i * .05; taper(g, q[0], Y - s * 2, q[1], s, s * .55, s * 1.7, 8); taper(g, r[0], Y - s * 2, r[1], s, s * .55, s * 1.7, 8); } g.set(P('metal'), [44, 45, 47]); }
  }
  return { g, col };
}

function towers(T: Terrain) {
  const g = new Geo(-314, 198), col = new Col();
  for (const [x, z, w, d, top, a] of [[-317, 196, 6, 4, 90.6, 0], [-310.6, 198, 6, 3.8, 87.4, .08], [-315.8, 201.2, 4.4, 5, 84.6, -.05]] as const) {
    const y = T.at(x, z) - .5, ux = Math.cos(a), uz = Math.sin(a), h = top - y - 1.2; g.set(P('brick'), BRICK); g.box(x, y, z, w, h, d, ux, uz); g.set(P('concrete'), [150, 120, 102]); g.box(x, y + h, z, w + .15, .5, d + .15, ux, uz, true); col.box(x, y, z, w, h, d, ux, uz);
    g.set(P('metal'), [52, 46, 43]); for (const e of [-1, 1]) { const vx = -uz, vz = ux; for (let i = 0; i < 5; i++) g.box(x + vx * e * (d / 2 + .02) + ux * (i - 2) * .75, top - 9, z + vz * e * (d / 2 + .02) + uz * (i - 2) * .75, .42, 6.4, .07, ux, uz); }
  }
  return { g, col };
}

/** The painted turf and the big screen, drawn once on canvases. */
function paint(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** A block W, drawn as an outline in a unit box from (0,0) to (1,1) with y pointing down. */
const BLOCK_W: Pt[] = [[0, 0], [.36, 0], [.36, .2], [.29, .2], [.345, .62], [.46, .2], [.54, .2], [.655, .62], [.71, .2], [.64, .2], [.64, 0], [1, 0], [1, .2], [.93, .2], [.79, 1], [.62, 1], [.5, .6], [.38, 1], [.21, 1], [.07, .2], [0, .2]];
const drawW = (x: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, fill: string, line: string, lw: number) => { x.beginPath(); BLOCK_W.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](cx + (a - .5) * w, cy + (b - .5) * h)); x.closePath(); x.lineJoin = 'round'; x.strokeStyle = line; x.lineWidth = lw; x.stroke(); x.fillStyle = fill; x.fill(); };

/** Husky Stadium. Seating profile, roof heights and field position measured from lidar and the OSM pitch; materials and steelwork from photos. */
function stadium(T: Terrain) {
  const C = [307.75, 848.78], u = [.95442, .29848], v = [-.29848, .95442], F = 9.5, g = new Geo(C[0], C[1]), col = new Col();
  const W = (a: number, b: number, y: number): V3 => [C[0] + u[0] * a + v[0] * b, y, C[1] + u[1] * a + v[1] * b], dir = (a: number, b: number): [number, number] => { const l = Math.hypot(a, b) || 1; return [(u[0] * a + v[0] * b) / l, (u[1] * a + v[1] * b) / l]; };
  // Path around the field: south side, west curve, north side. (a, b) in field axes plus outward direction.
  const path: { a: number; b: number; oa: number; ob: number }[] = [], ha = 70, hb = 33, R = 20;
  for (let i = 0; i <= 14; i++) path.push({ a: ha - i * (ha + 50) / 14, b: hb, oa: 0, ob: 1 });
  for (let i = 1; i < 8; i++) { const t = i / 8 * Math.PI / 2; path.push({ a: -50 - Math.sin(t) * R, b: hb - R + Math.cos(t) * R, oa: -Math.sin(t), ob: Math.cos(t) }); }
  for (let i = 0; i <= 3; i++) path.push({ a: -50 - R, b: (hb - R) * (1 - i / 1.5), oa: -1, ob: 0 });
  for (let i = 1; i < 8; i++) { const t = i / 8 * Math.PI / 2; path.push({ a: -50 - Math.cos(t) * R, b: -(hb - R) - Math.sin(t) * R, oa: -Math.cos(t), ob: -Math.sin(t) }); }
  for (let i = 0; i <= 14; i++) path.push({ a: -50 + i * (ha + 50) / 14, b: -hb, oa: 0, ob: -1 });
  const at = (i: number, o: number, y: number) => { const p = path[i]; return W(p.a + p.oa * o, p.b + p.ob * o, y); }, side = (i: number) => i < 15 || i > path.length - 16, last = path.length - 1;
  const SILVER: V3 = [176, 180, 184], PURPLE: V3 = [56, 38, 100], STEEL: V3 = [58, 62, 68], CONC: V3 = [150, 147, 140];
  const tier = (o0: number, y0: number, rows: number, run: number, rise: number, only: boolean, lip: number) => {
    for (let i = 0; i < last; i++) {
      if (only && (!side(i) || !side(i + 1))) continue; const mid = (path[i].oa + path[i + 1].oa) / 2, n = dir(-mid, -(path[i].ob + path[i + 1].ob) / 2), am = (path[i].a + path[i + 1].a) / 2, chair = !only && side(i) && side(i + 1) && am > -26 && am < 28;
      for (let r = 0; r < rows; r++) {
        const a = o0 + r * run, y = y0 + r * rise, L = 8, sh = 1 - (r % 2) * .05;
        g.set(P('concrete'), [CONC[0] * sh, CONC[1] * sh, CONC[2] * sh]); g.quad(at(i, a, y - rise), at(i + 1, a, y - rise), at(i + 1, a, y), at(i, a, y), [n[0], 0, n[1]], [0, 0, L, 0, L, rise, 0, rise]); g.quad(at(i, a, y), at(i + 1, a, y), at(i + 1, a + run, y), at(i, a + run, y), [0, 1, 0], [0, 0, L, 0, L, run, 0, run]);
        const lerp = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], s = (e: number, o: number, h: number) => lerp(at(i, o, h), at(i + 1, o, h), e), e0 = i % 2 ? .0 : .09, e1 = i % 2 ? .91 : 1; g.set(chair ? P('panel') : P('metal'), chair ? PURPLE : SILVER);
        g.quad(s(e0, a + run * .42, y + .42), s(e1, a + run * .42, y + .42), s(e1, a + run * .8, y + .42), s(e0, a + run * .8, y + .42), [0, 1, 0], [0, 0, L, 0, L, .4, 0, .4]); g.quad(s(e0, a + run * .42, y + (chair ? 0 : .34)), s(e1, a + run * .42, y + (chair ? 0 : .34)), s(e1, a + run * .42, y + .42), s(e0, a + run * .42, y + .42), [n[0], 0, n[1]], [0, 0, L, 0, L, .4, 0, .4]);
        if (chair) g.quad(s(e0, a + run * .82, y + .42), s(e1, a + run * .82, y + .42), s(e1, a + run * .95, y + .85), s(e0, a + run * .95, y + .85), [n[0] * .95, .3, n[1] * .95], [0, 0, L, 0, L, .4, 0, .4]);
      }
      const e = o0 + rows * run, yt = y0 + (rows - 1) * rise; col.quad(at(i, o0, y0 - .1), at(i + 1, o0, y0 - .1), at(i + 1, e, yt + .1), at(i, e, yt + .1)); col.quad(at(i, o0, y0 - lip), at(i + 1, o0, y0 - lip), at(i + 1, o0, y0 + .2), at(i, o0, y0 + .2));
      g.set(P('panel'), only ? STEEL : PURPLE); g.quad(at(i, o0, y0 - lip), at(i + 1, o0, y0 - lip), at(i + 1, o0, y0 + .9), at(i, o0, y0 + .9), [n[0], 0, n[1]], [0, 0, 8, 0, 8, lip, 0, lip]); g.quad(at(i, o0 + .06, y0 - .1), at(i + 1, o0 + .06, y0 - .1), at(i + 1, o0 + .06, y0 + .9), at(i, o0 + .06, y0 + .9), [-n[0], 0, -n[1]], [0, 0, 8, 0, 8, 1, 0, 1]);
      g.set(P('metal'), [84, 88, 94]); g.quad(at(i, o0, y0 - lip), at(i + 1, o0, y0 - lip), at(i + 1, e, yt - .5), at(i, e, yt - .5), [0, -1, 0], [0, 0, 8, 0, 8, rows * run, 0, rows * run]);
    }
  };
  tier(0, F + 1.6, 26, .92, .46, false, 1.9); tier(27, F + 18, 30, .88, .72, true, 1.6);
  for (let i = 0; i < last; i++) { // suites between the decks, the outside walls, open steel behind the upper deck
    const sd = side(i) && side(i + 1), o = sd ? 50 : 27, top = F + (sd ? 17 : 15.5), n = dir((path[i].oa + path[i + 1].oa) / 2, (path[i].ob + path[i + 1].ob) / 2), a = at(i, o, 0), b = at(i + 1, o, 0), L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    g.set(sd ? SID.indexOf('darkglass') : P('concrete'), sd ? [150, 152, 150] : [186, 178, 160], L, 5, i * .07, 3); g.wall(a[0], a[2], b[0], b[2], F - 1, top, n[0], n[1], F); const c = at(i, sd ? 56 : 27, 0), d = at(i + 1, sd ? 56 : 27, 0); col.wall(c[0], c[2], d[0], d[2], F - 1, F + (sd ? 41.5 : 17)); g.set(P('concrete'), [186, 178, 160]); g.quad(at(i, 23.9, F + 13.1), at(i + 1, 23.9, F + 13.1), at(i + 1, 27, F + 13.1), at(i, 27, F + 13.1), [0, 1, 0], [0, 0, 8, 0, 8, 3, 0, 3]);
    if (!sd) { g.set(P('panel'), PURPLE); g.wall(a[0] + n[0] * .06, a[2] + n[1] * .06, b[0] + n[0] * .06, b[2] + n[1] * .06, top, top + .6, n[0], n[1], top); g.wall(b[0] - n[0] * .06, b[2] - n[1] * .06, a[0] - n[0] * .06, a[2] - n[1] * .06, F + 13, top + .6, -n[0], -n[1], top); continue; }
    const w0 = at(i, 26.6, 0), w1 = at(i + 1, 26.6, 0); g.set(90, [60, 64, 70], L / 4, 3, 3); for (let k = 0; k < 4; k++) { const p = (t: number) => [w0[0] + (w1[0] - w0[0]) * t, w0[2] + (w1[2] - w0[2]) * t]; const [x0, z0] = p(k / 4 + .012), [x1, z1] = p((k + 1) / 4 - .012); g.wall(x0, z0, x1, z1, F + 13.2, F + 16.2, -n[0], -n[1], F + 13.2); }
    for (const h of [12, 17, 23, 29, 35]) { const oi = Math.max(26, 27 + (h - 15.6) * 1.222); g.set(P('concrete'), [164, 162, 156]); g.quad(at(i, 57, F + h - .45), at(i + 1, 57, F + h - .45), at(i + 1, 57, F + h), at(i, 57, F + h), [n[0], 0, n[1]], [0, 0, 8, 0, 8, .5, 0, .5]); g.quad(at(i, oi, F + h), at(i + 1, oi, F + h), at(i + 1, 57, F + h), at(i, 57, F + h), [0, 1, 0], [0, 0, 8, 0, 8, 10, 0, 10]); g.quad(at(i, oi, F + h - .45), at(i + 1, oi, F + h - .45), at(i + 1, 57, F + h - .45), at(i, 57, F + h - .45), [0, -1, 0], [0, 0, 8, 0, 8, 10, 0, 10]); g.set(P('metal'), STEEL); for (const r of [.55, 1.1]) g.beam(at(i, 56.9, F + h + r), at(i + 1, 56.9, F + h + r), .07); }
    g.set(P('metal'), STEEL); for (const q of [i, i + 1]) if (q === i || i + 1 === 14 || i + 1 === last) { const m = at(q, 56.6, 0); g.box(m[0], F - 1, m[2], .6, 41.5, .6, u[0], u[1]); g.beam(at(q, 28, F + 16.2), at(q, 56.6, F + 39.8), .7); g.beam(at(q, 42, F + 12), at(q, 42, F + 27.6), .5); } if (i % 2) { g.beam(at(i, 56.6, F + 17), at(i + 1, 56.6, F + 29), .28); g.beam(at(i + 1, 56.6, F + 17), at(i, 56.6, F + 29), .28); }
    g.beam(at(i, 53.6, F + 40.4), at(i + 1, 53.6, F + 40.4), .09); g.beam(at(i, 53.6, F + 39.8), at(i + 1, 53.6, F + 39.8), .09);
  }
  for (const sg of [1, -1]) { // cantilever roofs: thin at the front, deep steel trusses at the back, held up from behind the last row
    const y = F + 54, o0 = 22, o1 = 66, w = (a: number, o: number, h: number) => W(a, sg * (hb + o), h), n = dir(0, -sg), out = dir(0, sg), x0 = -62, x1 = 74, rise = 5, up = (o: number) => y + (o - o0) / (o1 - o0) * rise, low = (o: number) => up(o) - .9 - (o - o0) / (o1 - o0) * 5.2, NB = 10;
    g.set(P('metal'), [112, 117, 124]); g.quad(w(x0, o0, y), w(x1, o0, y), w(x1, o1, y + rise), w(x0, o1, y + rise), [0, 1, 0], [0, 0, 136, 0, 136, 44, 0, 44]); g.set(P('metal'), [74, 78, 84]); g.quad(w(x0, o0, y - .3), w(x1, o0, y - .3), w(x1, o1, y + rise - .3), w(x0, o1, y + rise - .3), [0, -1, 0], [0, 0, 136, 0, 136, 44, 0, 44]);
    g.set(P('metal'), [150, 154, 160]); g.quad(w(x0, o0, y - .9), w(x1, o0, y - .9), w(x1, o0, y + .15), w(x0, o0, y + .15), [n[0], 0, n[1]], [0, 0, 136, 0, 136, 1.1, 0, 1.1]);
    for (let i = 0; i <= NB; i++) {
      const a = x0 + .4 + (x1 - x0 - .8) * i / NB, OS = [22, 29, 36, 43, 50, 58, 66]; g.set(P('metal'), STEEL); g.beam(w(a, o0, y - .5), w(a, o1, y + rise - .5), .42); g.beam(w(a, o0, low(o0)), w(a, o1, low(o1)), .42);
      for (let k = 1; k < OS.length; k++) { g.beam(w(a, OS[k], up(OS[k]) - .4), w(a, OS[k], low(OS[k])), .24); g.beam(w(a, OS[k - 1], k % 2 ? up(OS[k - 1]) - .4 : low(OS[k - 1])), w(a, OS[k], k % 2 ? low(OS[k]) : up(OS[k]) - .4), .22); }
      g.beam(w(a, 55, F + 40), w(a, 44, low(44)), .55); g.beam(w(a, 56.5, F + 40), w(a, 65, low(65)), .55); g.beam(w(a, 56.5, F + 30), w(a, 65.5, low(65)), .4);
    }
    for (const o of [29, 43, 58]) { g.beam(w(x0, o, low(o)), w(x1, o, low(o)), .22); for (let i = 0; i < NB * 2; i++) { const p = (k: number) => x0 + (x1 - x0) * k / NB / 2; g.beam(w(p(i), o, i % 2 ? low(o) : up(o) - .4), w(p(i + 1), o, i % 2 ? up(o) - .4 : low(o)), .16); } }
    if (sg > 0) { const K: Pt[] = [[58, up(58) + .05], [65, up(65) + .6], [69, y + 1.5], [70.5, y - 4], [69, y - 10], [64, F + 40]]; for (let k = 1; k < K.length; k++) { const [p, q] = K[k - 1], [r, s] = K[k], l = Math.hypot(r - p, s - q), no = -(s - q) / l, ny = (r - p) / l; for (const e of [1, -1]) { g.set(P('metal'), e > 0 ? [146, 151, 158] : [80, 84, 90]); g.quad(w(x0, p, q), w(x1, p, q), w(x1, r, s), w(x0, r, s), [out[0] * no * e, ny * e, out[1] * no * e], [0, 0, 136, 0, 136, l, 0, l]); } } }
    else { g.set(P('metal'), [104, 109, 116]); for (const e of [1, -1]) g.quad(w(x0, o1, low(o1)), w(x1, o1, low(o1)), w(x1, o1, y + rise), w(x0, o1, y + rise), [out[0] * e, 0, out[1] * e], [0, 0, 136, 0, 136, 6, 0, 6]); }
    for (const a of [-50, ha]) { // stand ends
      const e = dir(a > 0 ? 1 : -1, 0); g.set(P('concrete'), [186, 178, 160]); if (a > 0) { g.quad(w(a, 0, F - 1), w(a, 24, F - 1), w(a, 24, F + 13.1), w(a, 0, F + 2), [e[0], 0, e[1]], [0, 0, 24, 0, 24, 14, 0, 3]); col.quad(w(a, 0, F - 1), w(a, 24, F - 1), w(a, 24, F + 13.1), w(a, 0, F + 1.6)); }
      const f = w(a, 24, 0), h = w(a, 50, 0), c = w(a, 57, 0); g.set(SID.indexOf('darkglass'), [150, 152, 150], 26, 5, .3, 3); g.wall(f[0], f[2], h[0], h[2], F - 1, F + 12, e[0], e[1], F); col.wall(f[0], f[2], c[0], c[2], F - 1, F + 38);
      g.set(P('panel'), [104, 108, 114]); for (const s of [1, -1]) g.quad(w(a, 27, F + 16), w(a, 54, F + 37.8), w(a, 54, F + 40), w(a, 27, F + 18.4), [e[0] * s, 0, e[1] * s], [0, 0, 28, 0, 28, 2, 0, 2]);
    }
  }
  const flatW = (cx: number, o: number, y: number, h: number, pt: (t: number) => [number, number], n: [number, number], c: V3) => { const V = BLOCK_W.map(q => new THREE.Vector2(q[0], -q[1])); g.set(P('panel'), c); for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V, [])) { const p = (m: number): V3 => { const [x, z] = pt(cx + (BLOCK_W[m][0] - .5) * h * 1.35); return [x + n[0] * o, y + (1 - BLOCK_W[m][1]) * h, z + n[1] * o]; }; g.tri(p(i), p(j), p(k), [n[0], 0, n[1]], [0, 0, 1, 0, 0, 1]); } };
  const SB = -3, SA = 84; { // scoreboard building at the open lake end
    const c = W(SA, SB, 0), n = dir(-1, 0), e = dir(1, 0), wall: V3 = [222, 219, 210]; g.set(P('concrete'), wall); g.box(c[0], F - 1.5, c[2], 46, 11.5, 5, v[0], v[1]); g.set(P('panel'), PURPLE); g.box(c[0], F + 10, c[2], 46.4, .7, 5.4, v[0], v[1], true); col.box(c[0], F - 1.5, c[2], 46, 11.5, 5, v[0], v[1]);
    for (let i = 0; i < 7; i++) { const b = SB + (i - 3) * 6.2, p = W(SA - 2.53, b - 2.3, 0), q = W(SA - 2.53, b + 2.3, 0); g.set(90, [40, 42, 48], 4.6, 3.2, 2); g.wall(p[0], p[2], q[0], q[2], F + .4, F + 3.4, n[0], n[1], F); }
    for (const b of [-10, 0, 10]) flatW(SB + b, .06, F + 5, 3.4, t => { const p = W(SA - 2.5, t, 0); return [p[0], p[2]]; }, n, PURPLE); flatW(SB, .06, F + 1, 8, t => { const p = W(SA + 2.5, 2 * SB - t, 0); return [p[0], p[2]]; }, e, PURPLE);
    g.set(P('metal'), [34, 36, 42]); g.box(c[0], F + 12, c[2], 31, 12.4, 1.8, v[0], v[1], true); g.set(P('metal'), STEEL); for (const b of [-13, -4.5, 4.5, 13]) { const q = W(SA, SB + b, 0); g.box(q[0], F + 10, q[2], .6, 3, .6, v[0], v[1]); } const s = W(SA, SB, 0); g.set(P('panel'), PURPLE); g.box(s[0], F + 24.4, s[2], 31.4, 1.1, 2, v[0], v[1], true);
  }
  { const n = dir(-1, 0), p0 = (t: number): [number, number] => { const p = W(-97, t, 0); return [p[0], p[2]]; }; flatW(0, .2, F + 10.9, 4.6, t => p0(-t), [n[0], n[1]], [75, 46, 131]); }
  const k = new Kit(), an = Math.atan2(-v[1], v[0]), O = (a: number, b: number, y: number, w: number, h: number, d: number, c: string, m = .2) => { const p = W(a, b, 0); k.box(w, h, d, { p: [p[0] - C[0], y, p[2] - C[1]], r: [0, an, 0], c, g: .45, m }); }, YL = '#f0c419';
  for (const e of [-1, 1]) { O(e * 56.9, 0, F + 1.6, .2, 3.2, .2, YL); O(e * 55.9, 0, F + 3.1, .16, .16, 2, YL); O(e * 54.95, 0, F + 3.15, 5.64, .14, .14, YL); for (const b of [-2.82, 2.82]) O(e * 54.95, b, F + 8.1, .11, 10, .11, YL); }
  for (const [a, b] of [[80, -48], [80, 44], [100, -40], [100, 36]]) { const p = W(a, b, 0), y = T.at(p[0], p[2]); k.cyl(.22, .42, 34, { p: [p[0] - C[0], y + 17, p[2] - C[1]], c: '#8b9096', m: .5, g: .4 }, 10); col.box(p[0], y - 1, p[2], .8, 6, .8); for (let r = 0; r < 4; r++) { O(a, b, y + 31.4 + r * 1.1, 5.2, .1, .2, '#5b6066', .6); for (let q = -3; q <= 3; q++) O(a - .25, b + q * .72, y + 31.8 + r * 1.1, .5, .5, .3, '#e9edf0'); } }
  for (const b of [-30, 30]) for (let q = -3; q <= 3; q++) { O(q * 6, b, F + .75, 4.6, .08, .4, '#a9adb2', .6); O(q * 6, b, F + .5, .1, .5, .3, '#5b6066', .6); } // sideline benches
  const gp = new THREE.Mesh(k.geo(), KM); gp.position.set(C[0], 0, C[1]); gp.castShadow = true;
  // the field: 100 yards plus end zones inside a white border, laid just over the ground
  const FW = 122, FH = 60, S = 2048 / FW, Y = .9144, pu = '#4b2e83', go = '#c9b06a', tex = paint(2048, Math.round(FH * S), x => {
    const h = FH * S, m = (a: number) => (a + FW / 2) * S, q = (b: number) => (b + FH / 2) * S, hw = 24.38; x.fillStyle = '#2f5a2c'; x.fillRect(0, 0, 2048, h); for (let i = -12; i < 12; i++) { x.fillStyle = i & 1 ? '#34652f' : '#2d582a'; x.fillRect(m(i * 5 * Y), q(-hw), 5 * Y * S + 1, hw * 2 * S); }
    x.strokeStyle = '#eef0ea'; x.lineWidth = 1.9 * S; x.strokeRect(m(-60 * Y) - x.lineWidth / 2, q(-hw) - x.lineWidth / 2, 120 * Y * S + x.lineWidth, hw * 2 * S + x.lineWidth); x.fillStyle = pu; for (const e of [-1, 1]) x.fillRect(m(e > 0 ? 50 * Y : -60 * Y), q(-hw), 10 * Y * S, hw * 2 * S);
    x.fillStyle = '#eef0ea'; for (let i = -10; i <= 10; i++) x.fillRect(m(i * 5 * Y) - 1.4, q(-hw), i % 10 ? 2.8 : 4, hw * 2 * S); for (let i = -49; i < 50; i++) if (i % 5) for (const b of [-hw + .3, -6.1, 5.5, hw - .9]) x.fillRect(m(i * Y) - 1, q(b), 2, .6 * S);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${2.3 * S}px Georgia, serif`; for (let i = -4; i <= 4; i++) for (const e of [-1, 1]) { x.save(); x.translate(m(i * 10 * Y), q(e * 15.5)); if (e < 0) x.rotate(Math.PI); const t = String(50 - Math.abs(i) * 10); x.fillText(t[0], -1.15 * S, 0); x.fillText(t[1], 1.15 * S, 0); x.restore(); }
    drawW(x, m(0), q(0), 11.5 * S, 8.4 * S, pu, go, .55 * S); for (const e of [-1, 1]) { x.save(); x.translate(m(e * 55 * Y), q(0)); x.rotate(e * -Math.PI / 2); x.font = `900 ${6.6 * S}px Georgia, serif`; x.lineWidth = .5 * S; x.strokeStyle = '#eef0ea'; x.scale(1.16, 1); x.strokeText('HUSKIES', 0, .35 * S, 36 * S); x.fillStyle = go; x.fillText('HUSKIES', 0, .35 * S, 36 * S); x.restore(); }
  });
  const fg = new THREE.PlaneGeometry(FW, FH, 40, 20), fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) { const p = W(fp.getX(i), -fp.getY(i), 0); fp.setXYZ(i, p[0] - C[0], T.at(p[0], p[2]) + .05, p[2] - C[1]); } fg.computeVertexNormals(); const field = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: tex, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); field.position.set(C[0], 0, C[1]); field.receiveShadow = true;
  const scr = paint(1024, 400, x => { const q = x.createLinearGradient(0, 0, 0, 400); q.addColorStop(0, '#5a3a9c'); q.addColorStop(1, '#23124a'); x.fillStyle = q; x.fillRect(0, 0, 1024, 400); drawW(x, 190, 200, 270, 200, '#ffffff', go, 12); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.font = '900 92px Georgia, serif'; x.fillText('HUSKY', 660, 150, 560); x.fillText('STADIUM', 660, 255, 560); }), sm = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 11.2), new THREE.MeshBasicMaterial({ map: scr, color: '#c9c9c9' })), sp = W(SA - .95, SB, F + 18.2), sn = dir(-1, 0); sm.position.set(sp[0], sp[1], sp[2]); sm.rotation.y = Math.atan2(sn[0], sn[1]);
  return { g, col, extra: [gp, field, sm] };
}

/** Bronze and stone statues, modelled in metres with the base at y = 0. */
function statue(name: string): Kit | null {
  const k = new Kit(), BZ = '#4b3f2c', br = { c: BZ, m: .75, g: .42 }, pl = (w: number, h: number, c = '#a39e94') => { k.box(w + .3, .25, w + .3, { p: [0, .125, 0], c, g: .7 }); k.box(w, h, w, { p: [0, .25 + h / 2, 0], c, g: .6 }); k.box(w + .16, .16, w + .16, { p: [0, .33 + h, 0], c, g: .65 }); return .41 + h; };
  const dog = (y: number, s: number) => { k.sph(.3 * s, { p: [0, y + .62 * s, 0], s: [.8, .85, 1.5], ...br }); k.sph(.24 * s, { p: [0, y + .7 * s, .34 * s], s: [.85, 1.1, 1], ...br }); for (const a of [-1, 1]) { for (const b of [-.34, .34]) { k.cyl(.07 * s, .05 * s, .52 * s, { p: [a * .15 * s, y + .26 * s, b * s], ...br }); k.sph(.07 * s, { p: [a * .15 * s, y + .04 * s, b * s + .03], s: [1, .6, 1.3], ...br }); } k.cyl(0, .06 * s, .15 * s, { p: [a * .1 * s, y + 1.2 * s, .5 * s], ...br }, 6); } k.sph(.17 * s, { p: [0, y + 1.02 * s, .53 * s], ...br }); k.cyl(.05 * s, .1 * s, .24 * s, { p: [0, y + .96 * s, .74 * s], r: [1.6, 0, 0], ...br }, 10); k.tor(.17 * s, .07 * s, { p: [0, y + .98 * s, -.5 * s], r: [0, 1.57, 0], ...br }, 4.4); };
  if (name === 'George Washington') { // stepped concrete plinth with buttressed corners, from photographs
    const c = { c: '#a99f8c', g: .88 }, d = { c: '#968c7b', g: .9 }; let y = 0; for (const [w, h] of [[5.1, .24], [4.5, .24], [3.9, .26]]) { k.box(w, h + (y ? 0 : .5), w, { p: [0, y + h / 2 - (y ? 0 : .25), 0], ...d }); y += h; }
    k.rbox(2.95, 2.35, 2.95, .05, { p: [0, y + 1.175, 0], ...c }); k.box(3.05, .16, 3.05, { p: [0, y + .08, 0], ...d }); y += 2.35; k.rbox(2.6, .2, 2.6, .06, { p: [0, y + .1, 0], ...c }); y += .2;
    k.box(1.72, 3.95, 1.72, { p: [0, y + 1.975, 0], ...c }); for (const e of [-1, 1]) { k.rbox(.2, 3.5, 1.15, .03, { p: [e * .93, y + 1.75, 0], ...c }); k.rbox(1.15, 3.5, .2, .03, { p: [0, y + 1.75, e * .93], ...c }); for (const f of [-1, 1]) k.rbox(.26, 3.62, .26, .03, { p: [e * .8, y + 1.81, f * .8], ...c }); } k.rbox(1.96, .26, 1.96, .04, { p: [0, y + 3.95 - .13, 0], ...d }); k.box(1.5, .08, 1.86, { p: [0, y + 3.98, .05], c: '#4a4234', m: .5, g: .6 }); return k;
  }
  if (name === 'Broken Obelisk') return null;
  if (name === 'W') { const S = { c: '#4b2e83', g: .35, m: .1 }, b = (x: number, a: number, h: number) => k.box(.75, h, .9, { p: [x, h / 2 * Math.cos(a) + .35, 0], r: [0, 0, a], ...S }); b(-1.5, .3, 3.5); b(-.55, -.3, 2.8); b(.55, .3, 2.8); b(1.5, -.3, 3.5); for (const e of [-2, 0, 2]) k.box(1.35, .5, .95, { p: [e * (e ? 1 : 1), e ? 3.5 : 2.8, 0], ...S }); k.box(5.4, .35, 1.6, { p: [0, .17, 0], c: '#a39e94' }); return k; }
  if (/Husky|Dubs/.test(name) && !/Spirit/.test(name)) { dog(pl(1.5, 1), 1.35); return k; }
  if (/Don James|Jim Owens|Townsend/.test(name)) { pl(1.2, .7); return k; }
  if (/Bust|Seated|Sadako|Dancer/.test(name)) { pl(.7, 1.1); return k; }
  if (/Memorial|Medal|Volunteers/.test(name)) { for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; k.rbox(1.1, 1.1 + (i % 3) * .35, .5, .08, { p: [Math.cos(a) * 1.8, .55 + (i % 3) * .17, Math.sin(a) * 1.8], r: [0, -a + 1.57, 0], c: '#8c8a86', g: .5 }); } k.cyl(1.1, 1.2, .5, { p: [0, .25, 0], c: '#6d6b68' }, 24); return k; }
  if (/Totem|skʷatač/.test(name)) { for (let i = 0; i < 6; i++) { k.cyl(.36, .38, .95, { p: [0, .5 + i, 0], c: ['#7a3b2a', '#2c4a46', '#c8b48a', '#24201d'][i % 4], g: .8 }, 12); k.sph(.14, { p: [.16, .75 + i, .32], c: '#e9e2d0' }, 8); k.sph(.14, { p: [-.16, .75 + i, .32], c: '#e9e2d0' }, 8); k.box(.3, .12, .3, { p: [0, .42 + i, .4], c: '#1d1a18' }); } k.box(2.6, .4, .16, { p: [0, 5.2, 0], c: '#7a3b2a', g: .8 }); return k; }
  if (/Mural|Garden|Vista|Grove|Wall of|Trees/.test(name)) return null;
  // other public art: an original abstract piece seeded by its name
  let h = 7; for (const c of name) h = (h * 33 + c.charCodeAt(0)) >>> 0; const r = () => (h = Math.imul(h ^ (h >>> 15), 2246822519) + 1 >>> 0) / 4294967296, c = ['#7b3f2b', '#39525f', '#8b8f92', '#b39a4c', '#a8322c'][h % 5], o = { c, m: .6, g: .45 }; k.cyl(1, 1.1, .3, { p: [0, .15, 0], c: '#9a968d' }, 24);
  let X = 0, Y = .3, Zz = 0, L = 0; for (let i = 0; i < 4; i++) { // welded plates, each one standing on the last
    const len = i ? .8 + r() * .7 : 1.5 + r() * .7, tx = (r() - .5) * .7, tz = (r() - .5) * .5, w = .42 - i * .06, d = new THREE.Vector3(tx, 1, tz).normalize(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)); k.rbox(w, len + .12, .15, .03, { p: [X + d.x * len / 2, Y + d.y * len / 2, Zz + d.z * len / 2], r: [q.x, q.y, q.z], ...o }); X += d.x * len; Y += d.y * len; Zz += d.z * len; L = len;
  } void L; k.tor(.42 + r() * .25, .07, { p: [X, Y + .3, Zz], r: [0, r() * 3, 0], ...o }); return k;
}

/** A bronze from tools/washington.py or tools/figures.py, with a light version for the distance. */
const bronzes = new Map<string, Promise<{ hi: THREE.Mesh; lo: THREE.Mesh }>>();
const BRONZE = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .45, roughness: .52, envMapIntensity: 1.5, color: new THREE.Color(2.1, 2.1, 2.1) });
function bronze(file: string, y: number, s: number): THREE.Object3D {
  const o = new THREE.LOD(); o.position.y = y; o.scale.setScalar(s); let p = bronzes.get(file); if (!p) bronzes.set(file, p = gltf.loadAsync(`assets/models/${file}.glb`).then(f => { const m: THREE.Mesh[] = []; f.scene.traverse(q => { if ((q as THREE.Mesh).isMesh) m.push(q as THREE.Mesh); }); m.sort((a, b) => b.geometry.index!.count - a.geometry.index!.count); for (const q of m) { q.material = BRONZE; q.castShadow = q.receiveShadow = true; } return { hi: m[0], lo: m[1] }; }));
  void p.then(({ hi, lo }) => { o.addLevel(hi.clone(), 0); o.addLevel(lo.clone(), file === 'gw' ? 60 : 32, .1); }).catch(e => console.warn(file, e)); return o;
}
/** Barnett Newman's Broken Obelisk: a steel pyramid, and an upended obelisk whose point stands on the pyramid's. Sizes from photographs; the two points meet in a small steel neck. */
function obelisk(): THREE.Object3D {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d')!, R = (a: number, b: number) => a + Math.random() * (b - a); x.fillStyle = '#8e4a29'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { x.fillStyle = `hsla(${R(12, 24)},${R(35, 62)}%,${R(18, 40)}%,${R(.04, .14)})`; x.beginPath(); x.ellipse(R(0, 512), R(0, 512), R(6, 60), R(6, 60), R(0, 3), 0, 7); x.fill(); }
  for (let i = 0; i < 260; i++) { const w = R(1, 9), X = R(0, 512), Y = R(-60, 400), h = R(60, 420), g = x.createLinearGradient(0, Y, 0, Y + h); const c = Math.random() < .35 ? '214,176,150' : '52,24,14'; g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.25, `rgba(${c},${R(.05, .2)})`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(X, Y, w, h); }
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < .5 ? '30,12,6' : '190,110,70'},${R(.05, .2)})`; x.fillRect(R(0, 512), R(0, 512), R(1, 3), R(1, 3)); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; const p: number[] = [], u: number[] = [];
  const quad = (a: V3, b: V3, c: V3, d: V3, o: number) => { const w = Math.hypot(b[0] - a[0], b[2] - a[2]), w2 = Math.hypot(c[0] - d[0], c[2] - d[2]), h = Math.hypot((d[0] + c[0] - a[0] - b[0]) / 2, d[1] - a[1], (d[2] + c[2] - a[2] - b[2]) / 2), U = [[-w / 2, 0], [w / 2, 0], [w2 / 2, h], [-w2 / 2, h]]; [a, b, c, a, c, d].forEach((v, i) => { p.push(...v); const q = U[[0, 1, 2, 0, 2, 3][i]]; u.push(o + q[0] / 3.2, a[1] / 3.2 + q[1] / 3.2); }); };
  const ring = (r: number, y: number): V3[] => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]], tube = (a: V3[], b: V3[], s: number) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(a[i], a[j], b[j], b[i], s + i * .37); } };
  const N = .05, y1 = .14, y2 = 2.84, y3 = 3.62, H = 7.75; tube(ring(1.68, 0), ring(1.68, y1), 0); const s0 = ring(1.68, y1); quad(s0[0], s0[1], s0[2], s0[3], .5); tube(ring(1.56, y1), ring(N, y2), .1); tube(ring(N, y2), ring(N, y2 + .06), .2); tube(ring(N, y2 + .06), ring(.53, y3), .6);
  // the shaft narrows a little on the way up and ends in the break
  const rr = .46, n = 10, top: V3[] = ring(rr, 0).flatMap((a, i, l) => { const b = l[(i + 1) % 4]; return Array.from({ length: n }, (_, j): V3 => { const f = j / n, X = a[0] + (b[0] - a[0]) * f, Z = a[2] + (b[2] - a[2]) * f; return [X, H - .32 - .38 * (X / rr) * .8 + .2 * Math.sin(X * 9 + Z * 5) * Math.sin(Z * 13 + 1) - (j % 3 === 1 ? .07 : 0), Z]; }); }), low = ring(.53, y3).flatMap((a, i, l) => { const b = l[(i + 1) % 4]; return Array.from({ length: n }, (_, j): V3 => [a[0] + (b[0] - a[0]) * j / n, y3, a[2] + (b[2] - a[2]) * j / n]); });
  const C: V3 = [0, H - .55, 0]; for (let i = 0; i < n * 4; i++) { const j = (i + 1) % (n * 4), o = (low[i][0] + low[i][2]) / 3.2; [low[i], low[j], top[j], low[i], top[j], top[i]].forEach((v, q) => { p.push(...v); u.push(o + [0, .033, .033, 0, .033, 0][q], v[1] / 3.2); }); [top[i], top[j], C].forEach(v => { p.push(...v); u.push(v[0] / 3.2, v[2] / 3.2); }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: .6, roughness: .82, metalness: .25 })); m.position.y = .56; m.castShadow = m.receiveShadow = true;
  const k = new Kit(), sh = new THREE.CylinderGeometry(3.5, 4.35, 1.1, 4); sh.rotateY(Math.PI / 4); k.add(sh, { p: [0, .01, 0], c: '#8f877a', g: .92 }); const b = new THREE.Mesh(k.geo(), KM); b.castShadow = b.receiveShadow = true; const o = new THREE.Group(); o.add(b, m); return o;
}
export function buildLandmarks(T: Terrain, arch: THREE.Material, arts: { n: string; x: number; z: number; r: number }[], fountain: { x: number; z: number }, classic = arch): Landmark[] {
  const out: Landmark[] = [], s = suzzallo(T) as Landmark & { _g: Geo; _shut: Geo }; s.obj = new THREE.Group().add(archMesh(s._g, arch)); { const d = archMesh(s._shut, arch); d.name = 'shut'; s.obj.add(d); } out.push(s);
  const kh = kane(T); out.push({ name: 'Kane Hall colonnade', x: -282, z: 188, r: 45, obj: archMesh(kh.g, arch), col: kh.col, far: 900 });
  const dh = denny(T); out.push({ name: 'Denny Hall front', x: -235, z: -34, r: 40, obj: archMesh(dh.g, arch), col: dh.col, far: 1100 });
  const ah = archHall(T); out.push({ name: 'Architecture Hall portico', x: -375, z: 380, r: 12, obj: archMesh(ah.g, arch), col: ah.col, far: 700 });
  const t = towers(T); out.push({ name: 'Red Square campaniles', x: -314, z: 198, r: 12, obj: archMesh(t.g, arch), col: t.col, far: 1400 });
  const st = stadium(T), so = new THREE.Group().add(archMesh(st.g, arch), ...st.extra); out.push({ name: 'Husky Stadium', x: 307.75, z: 848.8, r: 140, obj: so, col: st.col, far: 1600 });
  const sa = buildSae(T), sao = new THREE.Group().add(archMesh(sa.g, classic, 'exact'), ...sa.extra); out.push({ name: 'Sigma Alpha Epsilon', ...SAE_CENTER, obj: sao, col: sa.col, far: 900 });
  { // Sylvan Grove columns
    const k = new Kit(), col = new Col(), X = -39, Z = 576, y = Math.min(T.at(X - 6, Z), T.at(X + 6, Z)); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 4.2, w = { c: '#e6e0d0', g: .72 }; k.box(1.3, .9, 1.3, { p: [x, .2, 0], ...w }); k.lathe([[.58, .65], [.6, .8], [.5, .95], [.48, 3], [.41, 7.1], [.52, 7.25]], { p: [x, 0, 0], ...w }, 24); for (const e of [-1, 1]) k.tor(.16, .09, { p: [x + e * .42, 7.35, .42], ...w }); k.box(1.15, .3, 1.15, { p: [x, 7.55, 0], ...w }); col.box(X + x, y - .5, Z, 1.2, 8, 1.2); } const m = new THREE.Mesh(k.geo(), KM); m.position.set(X, y, Z); m.castShadow = m.receiveShadow = true; out.push({ name: 'Sylvan Grove columns', x: X, z: Z, r: 12, obj: m, col, far: 500 });
  }
  for (const a of arts) {
    const ob = a.n === 'Broken Obelisk', gw = a.n === 'George Washington', k = ob ? null : statue(a.n); if (!k && !ob) continue;
    const o = ob ? obelisk() : new THREE.Group(), c = new Col(); let bw = 2, bd = 2, r = ob ? 5 : 1; if (k) { const m = new THREE.Mesh(k.geo(), KM); m.castShadow = m.receiveShadow = true; m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox!; bw = Math.min(3, bb.max.x - bb.min.x) * .8; bd = Math.min(3, bb.max.z - bb.min.z) * .8; r = Math.min(3, Math.max(bb.max.x, bb.max.z)); o.add(m); }
    if (gw) o.add(bronze('gw', 7.31, 1)); else if (/Don James|Jim Owens|Townsend/.test(a.n)) o.add(bronze('fig_man', 1.1, 1.25)); else if (/Bust/.test(a.n)) o.add(bronze('fig_bust', 1.5, 1.15)); else if (/Seated|Sadako|Dancer/.test(a.n)) o.add(bronze('fig_girl', 1.5, .95));
    // stand on the lowest ground under the base, so no corner hangs in the air on a slope
    const ys = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => T.at(a.x + i * r * .7, a.z + j * r * .7)), y = gw || ob ? T.at(a.x, a.z) : Math.min(...ys); o.position.set(a.x, y - .03, a.z); o.rotation.y = gw ? -Math.PI / 2 : ob ? .55 : a.n === 'W' ? 0 : a.r;
    if (ob) { const q = Math.cos(.55), w = Math.sin(.55); c.box(a.x, y - .6, a.z, 5.4, 1.15, 5.4, q, -w); for (const [s, h, t] of [[3, .56, .9], [2, 1.46, .8], [1, 2.26, 1.2]]) c.box(a.x, y + h, a.z, s, t, s, q, -w); c.box(a.x, y + 4, a.z, 1, 4.2, 1, q, -w); } else if (gw) { c.box(a.x, y - .5, a.z, 5.1, .74, 5.1); c.box(a.x, y - .5, a.z, 4.5, .98, 4.5); c.box(a.x, y - .5, a.z, 3.9, 1.24, 3.9); c.box(a.x, y, a.z, 2.95, 3.2, 2.95); c.box(a.x, y + 3, a.z, 1.95, 8, 1.95); } else c.box(a.x, y - .5, a.z, bw, 3, bd);
    out.push({ name: a.n, x: a.x, z: a.z, r: 4, obj: o, col: c, far: gw || ob ? 520 : 320 });
  }
  { // Drumheller Fountain: stone rim, dark basin and animated jets
    const g = new Geo(fountain.x, fountain.z), col = new Col(), rails: number[] = [], y = T.at(fountain.x, fountain.z), n = 48, R = 30.5; g.set(P('stone'), GRANITE); for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.2832, L = 2 * Math.PI * R / n + .12; for (const e of [R - .28, R + .28]) rails.push(...[i, i + 1].flatMap(k => [fountain.x + Math.cos(k / n * 6.2832) * e, y + .5, fountain.z + Math.sin(k / n * 6.2832) * e]), RAIL.stone); g.box(fountain.x + Math.cos(a) * R, y - .6, fountain.z + Math.sin(a) * R, L, 1.05, .7, -Math.sin(a), Math.cos(a)); col.box(fountain.x + Math.cos(a) * R, y - .6, fountain.z + Math.sin(a) * R, L, 1.1, .7, -Math.sin(a), Math.cos(a)); } const o = new THREE.Group().add(archMesh(g, arch)); o.userData.fountain = y; out.push({ name: 'Drumheller Fountain', x: fountain.x, z: fountain.z, r: 34, obj: o, col, rails, far: 700 });
  }
  return out;
}
export { rgb };
