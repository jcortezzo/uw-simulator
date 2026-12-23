/** Builds one 128 m chunk off the main thread: terrain, surface masks, architecture mesh, colliders, scatter. */
import { ShapeUtils, Vector2 } from 'three';
import { RAIL, Terrain, Relief, levels, pts, areaOf, inPoly, hash, Rng, type WorldMeta, type ChunkData, type BData, type RData } from './types';
import { Geo, Col, rgb, casters, type V3, type GeoOut } from './geo';
import { STYLES, SID, PLAIN, GLASS, SIGN, layer, bays } from './spec';
import { Dresser, dress, hasFront, looks } from './ave';
import { atFront } from '../game/front/keep';
import { home } from './homes';
import { campusLooks, extrasOf, sideOf } from './campus';
import { facOf, facLooks, edges, facade, specialRoof, upper } from './facades';

export interface GenReq { id: number; cx: number; cz: number; near: boolean; /** Ground only: no map data exists here. */ wild?: boolean; skip: number[]; signs: { b: number; x: number; z: number; nx: number; nz: number; c: string; i: number }[] }
export interface GenRes { id: number; cx: number; cz: number; near: boolean; data: ChunkData; terrain: { pos: Float32Array; nor: Float32Array; idx: Uint32Array }; tn: number; t1: Uint8Array; t2: Uint8Array; t3: Uint8Array; arch: GeoOut; /** Index of what casts a shadow, near chunks only. */ cast?: Uint32Array; col?: { v: Float32Array; i: Uint32Array }; scatter: number[]; ranges: number[]; /** Edges a skateboard can grind, near chunks only: see RAIL in types.ts. */ rails: Float32Array }

let W: WorldMeta, T: Terrain, base = '', aveSign = 0;
const CH = 128, CONC: V3 = [176, 172, 163], P = (l: Parameters<typeof layer>[0]) => PLAIN + layer(l);
const shade = (c: V3, k: number): V3 => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];

let ROADS: NonNullable<ChunkData['r']> = [], SIGNS: GenReq['signs'] = [];
/** True close to a public street, not a service lane or car park aisle. */
const onStreet = (x: number, z: number) => ROADS.some(r => { if (r.k !== 'A' || !['res', 'ter', 'sec', 'pri', 'unc', 'liv'].includes(r.c)) return false; for (let i = 0; i + 3 < r.p.length; i += 2) { const dx = r.p[i + 2] - r.p[i], dz = r.p[i + 3] - r.p[i + 1], t = Math.min(1, Math.max(0, ((x - r.p[i]) * dx + (z - r.p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - r.p[i] - dx * t, z - r.p[i + 1] - dz * t) < r.w / 2 + 6) return true; } return false; });
const CANVAS: V3[] = [[38, 66, 54], [118, 34, 36], [32, 42, 70], [44, 44, 46], [150, 112, 48], [96, 44, 66], [70, 96, 108]];
/** Canvas awnings over the display windows of a shop building, one colour per shop, clear of the named shopfronts. */
function canopies(b: BData, g: Geo, col: Col | null, ax: number, az: number, ux: number, uz: number, nx: number, nz: number, L: number) {
  const n = Math.max(1, Math.round(L / 6.5)), w = L / n, own = SIGNS.filter(s => Math.abs((s.x - ax) * nx + (s.z - az) * nz) < 2.5).map(s => (s.x - ax) * ux + (s.z - az) * uz);
  for (let k = 0; k < n; k++) {
    let a = k * w + .35, e = (k + 1) * w - .35; for (const o of own) { if (o > a - 2.5 && o < e + 2.5) { if (o - 2.5 - a > e - o - 2.5) e = Math.min(e, o - 2.5); else a = Math.max(a, o + 2.5); } } if (e - a < 1.8) continue;
    const h = hash(b.i * 7 + k, 11), c = CANVAS[(h * CANVAS.length) | 0], m = (a + e) / 2, W = e - a, x = ax + ux * m, z = az + uz * m, y = T.at(x + nx, z + nz) + .05, hi = y + 3.05, lo = y + 2.45, out = 1.3, p = (t: number, o: number, yy: number): V3 => [x + ux * t * W / 2 + nx * o, yy, z + uz * t * W / 2 + nz * o];
    g.set(P('panel'), shade(c, .55)); g.box(x + nx * .07, hi, z + nz * .07, W, .55, .14, ux, uz, true); if (hash(b.i + k, 5) < .25) continue;
    const uv: [number, number, number, number, number, number, number, number] = [0, 0, W, 0, W, 1.4, 0, 1.4]; g.set(P('carpet'), c); g.quad(p(-1, .1, hi), p(1, .1, hi), p(1, out, lo), p(-1, out, lo), [nx * .42, .9, nz * .42], uv); g.quad(p(-1, .1, hi - .02), p(1, .1, hi - .02), p(1, out, lo - .02), p(-1, out, lo - .02), [0, -1, 0], uv); g.quad(p(-1, out, lo - .24), p(1, out, lo - .24), p(1, out, lo), p(-1, out, lo), [nx, 0, nz], [0, 0, W, 0, W, .24, 0, .24]);
    col?.quad(p(-1, .1, hi), p(1, .1, hi), p(1, out, lo), p(-1, out, lo));
    for (const t of [-1, 1]) { const q = p(t, .1, hi), r = p(t, out, lo), v = p(t, out, lo - .24), u = p(t, .1, lo - .24); g.quad(u, v, r, q, [ux * t, 0, uz * t], [0, 0, 1.2, 0, 1.2, .24, 0, .8]); }
  }
}
function building(b: BData, g: Geo, col: Col | null, near: boolean) {
  const st = STYLES[b.s], sid = SID.indexOf(b.s), { y0, fh, nf } = levels(b, T), top = b.g + b.e, seed = hash(b.i, 7), c = rgb(b.c), trim = rgb(st.trim), rc = rgb(b.rc);
  const flat = b.r.t === 'f', parapet = (flat || b.r.t === 'k') && b.s !== 'house' && b.s !== 'shed' ? (b.s === 'garage' ? 1.05 : .75) : 0, foot = b.g - 1.6;
  const wallTop = top + parapet, ov = b.ov && !b.bg ? b.ov : undefined;
  // underside of the storeys that bridge a passage: high enough to walk below wherever the ground rises
  let under = 0; if (ov) { let hiG = -99; for (const o of ov.o) for (const [x, z] of pts(o.p)) hiG = Math.max(hiG, T.at(x, z)); under = Math.min(Math.max(y0 + ov.n * fh - .3, hiG + 2.9), top - 1); } const high = new Set(ov?.hi);
  const fac = facOf(b), plant = fac ? fac.up ?? upper(fac, b.c) : undefined;
  const ring = (p: number[], low: number, hi: number, y: number, hole: boolean, roofY: number, floors: number, det: boolean, lift?: Set<number>) => {
    if (fac && low === foot) facade(b, fac, g, col, T, near, p, hole, foot, roofY, hi, lift, under);
    const q = pts(p), s = (areaOf(p) > 0 ? 1 : -1) * (hole ? -1 : 1);
    for (let i = 0; i < q.length; i++) {
      const [ax, az] = q[i], [bx, bz] = q[(i + 1) % q.length], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz * s, nz = -ux * s, up = !!lift?.has(i), lo = up ? under : low, done = !!fac && low === foot;
      const alt = p === b.p ? sideOf(b.i, i) : undefined, bs = alt?.[1] ?? b.s, sw = STYLES[bs];
      if (!done && bs === 'finhall') { // Art Building, Stevens Way side: brick between concrete columns, two floors of concrete fins above
        const m = y + fh * Math.ceil(floors / 2); g.set(SID.indexOf('brickmod'), rgb(alt![2]), L, fh, seed, floors); g.wall(ax, az, bx, bz, lo, m, nx, nz, y); g.set(SID.indexOf(bs), [184, 178, 164], L, fh, seed, floors); g.wall(ax + nx * .7, az + nz * .7, bx + nx * .7, bz + nz * .7, m, hi, nx, nz, y);
        g.set(P('concrete'), [184, 178, 164]); g.box((ax + bx) / 2 + nx * .35, m - .3, (az + bz) / 2 + nz * .35, L, .3, .9, ux, uz, true); g.box((ax + bx) / 2 + nx * .5, hi - .5, (az + bz) / 2 + nz * .5, L, .6, 1.4, ux, uz, true);
        if (near) { const k = Math.round(L / 5.8); for (let j = 0; j <= k; j++) { const t = j / k, x = ax + (bx - ax) * t + nx * .45, z = az + (bz - az) * t + nz * .45; g.box(x, foot, z, .55, m - foot, .6, ux, uz); g.box(x, m - 1, z, 1.5, .7, .6, ux, uz, true); } const f = Math.round(L / 1.45); for (let j = 0; j <= f; j++) { const t = j / f; g.box(ax + (bx - ax) * t + nx * .95, m, az + (bz - az) * t + nz * .95, .14, hi - m - .4, .5, ux, uz); } } continue;
      }
      if (!done) { g.set(alt ? SID.indexOf(bs) : low !== foot && plant ? SID.indexOf(plant[0]) : sid, alt ? rgb(alt[2]) : low !== foot && plant ? rgb(plant[1]) : c, L, fh, seed, floors); g.wall(ax, az, bx, bz, lo, hi, nx, nz, y); }
      if (parapet || hi > roofY) {
        const t = .28; g.set(P('concrete'), shade(trim, .92));
        g.wall(bx - nx * t, bz - nz * t, ax - nx * t, az - nz * t, roofY, hi, -nx, -nz, roofY);
        g.quad([ax + nx * .06, hi, az + nz * .06], [bx + nx * .06, hi, bz + nz * .06], [bx - nx * t, hi, bz - nz * t], [ax - nx * t, hi, az - nz * t], [0, 1, 0], [0, 0, L, 0, L, t, 0, t]);
      }
      if (done || !det || L < 1.2) continue;
      // at an inner corner a column as wide as 2w would reach into the building, so it stands clear of the corner
      const pr = q[(i + q.length - 1) % q.length], af = q[(i + 2) % q.length], inA = (ax - pr[0]) * nx + (az - pr[1]) * nz < -.01, inB = (af[0] - bx) * nx + (af[1] - bz) * nz > .01, at = (t: number, w: number) => Math.min(inB ? 1 - w / L : 1, Math.max(inA ? w / L : 0, t));
      if (up) { // edge beam over the opening, and columns under long spans
        g.set(P('concrete'), shade(trim, .95)); g.box((ax + bx) / 2 + nx * .04, under - .05, (az + bz) / 2 + nz * .04, L, .42, .12, ux, uz, true); g.box((ax + bx) / 2, roofY + parapet - .34, (az + bz) / 2, L, .34, .2, ux, uz, true);
        const k = Math.floor(L / 7); for (let j = 1; j <= k; j++) { const t = j / (k + 1), x = ax + (bx - ax) * t - nx * .6, z = az + (bz - az) * t - nz * .6, yy = T.at(x, z) - .4; g.set(P('concrete'), [188, 184, 175]); g.box(x, yy, z, .5, under - yy, .5, ux, uz); col?.box(x, yy, z, .5, under - yy, .5, ux, uz); } continue;
      }
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, line = (yy: number, hh: number, out: number, cc: V3) => { g.set(P('concrete'), cc); g.box(mx + nx * out / 2, yy, mz + nz * out / 2, L + out * (inA || inB ? .4 : 1), hh, out, ux, uz, true); };
      if (bs === 'gothic' || bs === 'gothicstone' || bs === 'stone' || bs === 'brickold') {
        line(y - .2 + fh * 1 - .12, .26, .12, trim); line(roofY - .45, .5, .22, trim); line(lo, Math.max(.2, y + .55 - lo), .1, shade(trim, .86));
        const n = bays(sw, L);
        if (n && bs !== 'brickold' && L > 5) for (let k = 0; k <= n; k++) { // buttresses between bays
          const t = at(k / n, .38), hgt = (roofY - y) * (bs === 'gothic' ? .86 : .97), px = ax + (bx - ax) * t, pz = az + (bz - az) * t; if (k % 2 && L / n < 3) continue;
          g.set(P(bs === 'gothic' ? 'brick' : 'stone'), bs === 'gothic' ? c : trim); g.box(px + nx * .2, foot, pz + nz * .2, .62, hgt * .55 + y - foot, .52, ux, uz);
          g.box(px + nx * .12, y + hgt * .55, pz + nz * .12, .52, hgt * .45, .32, ux, uz); g.set(P('concrete'), trim); g.box(px + nx * .22, y + hgt * .55, pz + nz * .22, .74, .16, .6, ux, uz); g.box(px + nx * .14, y + hgt, pz + nz * .14, .62, .18, .42, ux, uz);
        }
      } else if (bs === 'tudor') { line(y + fh - .16, .22, .1, trim); line(roofY - .3, .34, .18, trim); line(lo, Math.max(.2, y + .5 - lo), .1, shade(trim, .86)); }
      else if (bs === 'roman') { line(roofY - .95, .6, .06, trim); line(roofY - .35, .4, .3, shade(trim, .55)); line(lo, Math.max(.2, y + .7 - lo), .14, trim); }
      else if (bs === 'oak') line(roofY + parapet - .2, .2, .06, [62, 54, 50]);
      else if (bs === 'slats') { line(roofY + parapet - .25, .25, .1, [40, 39, 38]); line(y + fh - .3, .42, .12, [44, 43, 42]); }
      else if (bs === 'pier') line(roofY + parapet - .5, .5, .12, trim);
      else if (bs === 'brick' || bs === 'brickmod' || bs === 'store') { line(roofY + parapet - .34, .34, .14, trim); if (nf > 1) line(y + fh - .18, .2, .07, trim); if (bs === 'store' && !hole && L > 5 && onStreet(mx + nx * 9, mz + nz * 9) && !hasFront(b.i, nx, nz)) canopies(b, g, col, ax, az, ux, uz, nx, nz, L); }
      else if (bs === 'concrete') { line(roofY - .2, parapet + .2, .24, shade(c, 1.04)); const n = bays(sw, L); if (n > 1 && L > 9) for (let k = 0; k <= n; k += 2) { g.set(P('concrete'), shade(c, .97)); const t = at(k / n, .24); g.box(ax + (bx - ax) * t + nx * .22, foot, az + (bz - az) * t + nz * .22, .42, roofY - foot, .44, ux, uz); } }
      else if (bs === 'blank') { // plain brick with a bay of tall concrete fins, as on Meany Hall
        line(roofY - .2, .3, .12, trim); if (L > 22) for (let k = 0; k < 7; k++) { const t = .5 + (k - 3) * 2.6 / L; g.set(P('concrete'), shade(trim, 1.1)); g.box(ax + (bx - ax) * t + nx * .55, foot, az + (bz - az) * t + nz * .55, .3, roofY - foot - 1.2, 1.1, ux, uz); }
      } else if (bs === 'ribbon' || bs === 'ribbonc' || bs === 'precast') for (let f = 1; f <= floors; f++) line(y + f * fh - .2, .34, .14, f === floors ? trim : shade(trim, .94));
      else if (bs === 'arcade') { line(roofY - 1, 1, .5, trim); const n = bays(sw, L); if (n > 1 && L > 7) for (let k = 0; k <= n; k++) { g.set(P('brick'), c); const t = at(k / n, .28); g.box(ax + (bx - ax) * t + nx * .28, foot, az + (bz - az) * t + nz * .28, .5, roofY - foot - 1, .56, ux, uz); } }
      else if (bs === 'timber') for (let f = 1; f <= floors; f++) line(y + f * fh - .1, .12, .06, shade(trim, .8));
      else if (bs === 'glass' || bs === 'darkglass') { for (let f = 1; f <= floors; f++) line(y + f * fh - .16, .22, .1, shade(trim, .9)); }
      else if (bs === 'fins') { // pale sunshades standing off a glass wall
        line(roofY - .3, .5, .3, trim); for (let f = 1; f < floors; f++) line(y + f * fh - .16, .2, .08, shade(trim, .8)); const k = Math.max(1, Math.round(L / 1.5)); g.set(P('metal'), [206, 211, 213]); if (L > 4) for (let m = 0; m <= k; m++) { const t = at(m / k, .4); g.box(ax + (bx - ax) * t + nx * .2, y + fh, az + (bz - az) * t + nz * .2, .07, roofY - y - fh, .4, ux, uz); }
      }
      else if (bs === 'panel' && L > 7 && !hole && seed > .35) { // balconies
        const n = bays(sw, L); for (let f = 1; f < floors; f++) for (let k = 1; k < n; k += 3) {
          const px = ax + (bx - ax) * (k + .5) / n, pz = az + (bz - az) * (k + .5) / n, yy = y + f * fh; if (f < 3 && atFront(px + nx, pz + nz, 1)) continue; g.set(P('concrete'), [150, 150, 148]); g.box(px + nx * .65, yy - .14, pz + nz * .65, 2.3, .16, 1.3, ux, uz, true);
          g.set(P('metal'), [52, 56, 60]); for (const [o, w2, d2] of [[1.27, 2.3, .04]] as const) { g.box(px + nx * o, yy + .95, pz + nz * o, w2, .06, d2, ux, uz, true); g.box(px + nx * o, yy + .1, pz + nz * o, w2, .04, d2, ux, uz, true); } for (let e = -4; e <= 4; e++) g.box(px + ux * e * .28 + nx * 1.27, yy, pz + uz * e * .28 + nz * 1.27, .03, 1, .03, ux, uz);
        }
      }
    }
  };
  if (ov) {
    ring(ov.p, foot, wallTop, y0, false, top, nf, near, high);
    for (const [ax, az, bx, bz, nx, nz] of ov.w) { const L = Math.hypot(bx - ax, bz - az); g.set(sid, c, L, fh, seed, nf); g.wall(ax, az, bx, bz, foot, under, nx, nz, y0); col?.wall(ax, az, bx, bz, foot, under); }
    for (const o of ov.o) { g.set(P('plaster'), [222, 217, 206]); g.flat(o.p, o.h, under, -1); col?.flat(o.p, o.h, under); if (near) { const q = pts(o.p), xs = q.map(p => p[0]), zs = q.map(p => p[1]); g.set(P('plaster'), [255, 246, 222], 1, 3, 0, 1, 1); for (let x = Math.min(...xs) + 1.5; x < Math.max(...xs); x += 4) for (let z = Math.min(...zs) + 1.5; z < Math.max(...zs); z += 4) if (inPoly(x, z, o.p) && !o.h?.some(h => inPoly(x, z, h))) g.box(x, under - .05, z, .5, .05, .5, 1, 0, true); } }
  } else ring(b.p, foot, wallTop, y0, false, top, nf, near);
  b.h?.forEach(h => ring(h, foot, wallTop, y0, true, top, nf, near));
  if (col) for (const r of [ov?.p ?? b.p, ...(b.h ?? [])]) { const q = pts(r); q.forEach(([x, z], i) => { const [x2, z2] = q[(i + 1) % q.length]; col.wall(x, z, x2, z2, r === ov?.p && high.has(i) ? under : foot, wallTop); }); }
  col?.flat(b.p, b.h, top); // roofs are solid: people land on them
  if (near && b.s === 'house' && fac && !b.uw) home(b, g, col, T, edges(b.p, areaOf(b.p) > 0 ? 1 : -1));
  extrasOf(b, g, col, T, near);
  if (fac?.barrel && specialRoof(b, fac, g, col)) { /* done */ } else if (b.r.t === 'f') {
    g.set(P('gravelroof'), shade(rc, 1.05)); g.flat(b.p, b.h, top);
    for (const u of b.r.u) {
      const lo = b.g + u.y0, hi = b.g + u.y1, fl = Math.max(1, Math.round((hi - y0) / fh)); g.set(sid, c, 1, fh, seed, fl);
      ring(u.p, lo, hi + .5, y0, false, hi, fl, false); u.h?.forEach(h => ring(h, lo, hi + .5, y0, true, hi, fl, false)); g.set(P('gravelroof'), shade(rc, 1.02)); g.flat(u.p, u.h, hi);
      if (col) { for (const r of [u.p, ...(u.h ?? [])]) { const q = pts(r); q.forEach(([x, z], i) => { const [x2, z2] = q[(i + 1) % q.length]; col.wall(x, z, x2, z2, top, hi); }); } col.flat(u.p, u.h, hi); }
    }
    if (near && b.s !== 'shed' && b.s !== 'garage' && Math.abs(areaOf(b.p)) > 160) { // roof plant
      const R = new Rng(b.i * 77 + 1), q = pts(b.p), xs = q.map(p => p[0]), zs = q.map(p => p[1]), n = Math.min(9, 1 + Math.abs(areaOf(b.p)) / 420 | 0); let k = 0;
      for (let t = 0; t < 60 && k < n; t++) { const x = R.r(Math.min(...xs), Math.max(...xs)), z = R.r(Math.min(...zs), Math.max(...zs)), w = R.r(1.4, 3.4), d = R.r(1.2, 2.4); if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, e]) => inPoly(x + a * w, z + e * d, b.p)) || b.h?.some(h => inPoly(x, z, h)) || b.r.t === 'f' && b.r.u.some(u => inPoly(x, z, u.p))) continue; g.set(P('metal'), [158, 162, 163]); g.box(x, top, z, w, R.r(.9, 1.9), d); k++; }
    }
  } else if (b.r.t === 'k') { // slate hips raised from the footprint, see tools/apply_roofs.py
    g.set(P('concrete'), shade(trim, .8)); g.flat(b.p, b.h, top + .02); type R = number[]; const sl = shade(rc, .95);
    const tri3 = (A: V3, B: V3, D: V3) => { let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1); if (Math.abs(l) < 1e-4) return; nx /= l; ny /= l; nz /= l; const h = Math.hypot(nx, nz) || 1, tx = -nz / h, tz = nx / h, q = (p: V3): [number, number] => [p[0] * tx + p[2] * tz, (p[1] - top) / Math.max(h, .2)]; g.tri(A, B, D, [nx, ny, nz], [...q(A), ...q(B), ...q(D)]); col?.tri(A, B, D); };
    const fill = (c: R, yc: number, hs: [R, number][]) => { const tv = (r: R) => pts(r).map(p => new Vector2(p[0], p[1])), C = tv(c), H = hs.map(h => tv(h[0])), all: V3[] = [...C.map((p): V3 => [p.x, yc, p.y]), ...H.flatMap((h, i) => h.map((p): V3 => [p.x, hs[i][1], p.y]))]; for (const [i, j, k] of ShapeUtils.triangulateShape(C, H)) tri3(all[i], all[j], all[k]); };
    g.set(P('shingle'), sl); for (const [a, e, out, ih, inn] of b.r.b) { const lo = b.g + a, hi = b.g + e, rings = inn.flatMap(q => q[1]), used = new Set<R>(); for (const h of rings) { const inside = ih.filter(o => inPoly(o[0], o[1], h)); inside.forEach(o => used.add(o)); fill(h, hi, inside.map(o => [o, lo])); } fill(out, lo, [...ih.filter(o => !used.has(o)).map((o): [R, number] => [o, lo]), ...inn.map((q): [R, number] => [q[0], hi])]); }
    g.set(P('metal'), shade(rc, .8)); for (const [y, o, h] of b.r.f) { g.flat(o, h, b.g + y); col?.flat(o, h, b.g + y); }
  } else {
    // a ceiling over the whole footprint: the pitched pieces are rectangles and never cover every corner of it
    g.set(P('gravelroof'), shade(rc, .9)); g.flat(b.p, b.h, top - .02);
    for (const [cx, cz, w, l, a, rh, hip] of b.r.r) {
    const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux, ov = b.s === 'house' ? .45 : .22, ry = b.g + rh, sl = (ry - top) / (l / 2), ey = top - ov * sl, hw = w / 2, hl = l / 2 + ov, e = hip ? ov : ov * .8, rw = hip ? Math.max(hw - l / 2, .05) : hw + e;
    const p = (s: number, t: number, y: number): V3 => [cx + ux * s + vx * t, y, cz + uz * s + vz * t], slen = Math.hypot(hl, ry - ey), ny = hl / slen, nh = (ry - ey) / slen;
    g.set(P('shingle'), shade(rc, b.s === 'gothic' ? .8 : .95));
    for (const s of [1, -1]) {
      col?.quad(p(-hw - e, s * hl, ey), p(hw + e, s * hl, ey), p(rw, 0, ry), p(-rw, 0, ry)); if (hip) col?.tri(p(s * (hw + e), -hl, ey), p(s * (hw + e), hl, ey), p(s * rw, 0, ry));
      g.quad(p(-hw - e, s * hl, ey), p(hw + e, s * hl, ey), p(rw, 0, ry), p(-rw, 0, ry), [vx * s * nh, ny, vz * s * nh], [-hw - e, 0, hw + e, 0, rw, slen, -rw, slen]);
      if (hip) { const run = hw + e - rw, sn = Math.hypot(run, ry - ey); g.tri(p(s * (hw + e), -hl, ey), p(s * (hw + e), hl, ey), p(s * rw, 0, ry), [ux * s * (ry - ey) / sn, run / sn, uz * s * (ry - ey) / sn], [-hl, 0, hl, 0, 0, sn]); }
      else {
        g.set(P(STYLES[b.s].layer === layer('siding') ? 'siding' : STYLES[b.s].layer === layer('stone') ? 'stone' : 'brick'), c); g.tri(p(s * hw, -l / 2, top - .05), p(s * hw, l / 2, top - .05), p(s * hw, 0, ry - .05), [ux * s, 0, uz * s], [0, 0, l, 0, l / 2, ry - top]);
        if (near && b.s === 'house' && ry - top > 1.7) { const w = Math.min(1, l * .14), hh = Math.min(1.15, (ry - top) * .42), y = top + .35, q = (t: number, o: number, yy: number) => { const v = p(s * hw, t, yy); return [v[0] + ux * s * o, yy, v[2] + uz * s * o] as V3; }, n: V3 = [ux * s, 0, uz * s]; g.set(P('plaster'), [232, 230, 221]); g.quad(q(-w / 2 - .13, .03, y - .13), q(w / 2 + .13, .03, y - .13), q(w / 2 + .13, .03, y + hh + .13), q(-w / 2 - .13, .03, y + hh + .13), n, [0, 0, w, 0, w, hh, 0, hh]); g.set(GLASS, [60, 64, 66], w, hh, 2); g.quad(q(-w / 2, .05, y), q(w / 2, .05, y), q(w / 2, .05, y + hh), q(-w / 2, .05, y + hh), n, [0, 0, w, 0, w, hh, 0, hh]); }
        if (near) { g.set(P('concrete'), b.s === 'house' ? [226, 222, 212] : trim); for (const t of [1, -1]) { const A = p(s * (hw + e + .02), t * hl, ey - .12), B = p(s * (hw + e + .02), 0, ry - .12); g.quad(A, B, [B[0], B[1] + .2, B[2]], [A[0], A[1] + .2, A[2]], [ux * s, 0, uz * s], [0, 0, slen, 0, slen, .2, 0, .2]); } }
        g.set(P('shingle'), shade(rc, b.s === 'gothic' ? .8 : .95));
      }
    }
    if (near) { // soffit and chimney
      g.set(P('siding'), [214, 210, 200]); g.quad(p(-hw - e, hl, ey - .02), p(hw + e, hl, ey - .02), p(hw + e, -hl, ey - .02), p(-hw - e, -hl, ey - .02), [0, -1, 0], [0, 0, w, 0, w, l, 0, l]);
      if (b.s === 'house' && w > 7 && hash(b.i, Math.round(cx)) > .45) { const q = p(hw * .5, l * .2, 0); g.set(P('brick'), [140, 84, 66]); g.box(q[0], ry - 1.8, q[2], .7, 2.7, .55, ux, uz); g.set(P('concrete'), CONC); g.box(q[0], ry + .9, q[2], .85, .12, .7, ux, uz); }
    }
    }
  }
}

// ---------- surface masks
type Ctx = OffscreenCanvasRenderingContext2D;
const K1: Record<string, string> = { A: '#f00', M: '#b04f00', C: '#0f0', B: '#00f', P: '#f00', Q: '#f00', U: '#0f0', J: '#0f0', N: '#f00', R: '#0f0' }, K2: Record<string, string> = { S: '#f00', W: '#f00', D: '#906', T: '#0f0', G: '#00f', H: '#00f' };
function masks(cx: number, cz: number, d: ChunkData, n: number) {
  const x0 = cx * CH, z0 = cz * CH, mk = () => { const c = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true })!; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); const s = (n - 2) / CH; c.setTransform(s, 0, 0, s, 1 - x0 * s, 1 - z0 * s); c.lineJoin = 'round'; return c; };
  const a = mk(), b = mk(), p = mk(), path = (c: Ctx, q: number[], close: boolean) => { c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); if (close) c.closePath(); };
  const both = (k: string, f: (c: Ctx) => void) => { a.fillStyle = a.strokeStyle = K1[k] ?? '#000'; b.fillStyle = b.strokeStyle = K2[k] ?? '#000'; f(a); f(b); };
  for (const q of d.b ?? []) if (!q.bg && q.s !== 'house' && q.s !== 'shed' && q.uw === undefined) both('C', c => { c.beginPath(); path(c, q.p, true); c.lineWidth = 7; c.stroke(); c.fill(); });
  for (const q of d.b ?? []) if (q.ov) both('C', c => { for (const o of q.ov!.o) { c.beginPath(); path(c, o.p, true); o.h?.forEach(h => path(c, h, true)); c.fill('evenodd'); } });
  for (const q of d.a ?? []) {
    both(q.k, c => { c.beginPath(); path(c, q.p, true); q.h?.forEach(h => path(c, h, true)); c.fill('evenodd'); });
    if (q.k === 'R' || q.k === 'N') { p.fillStyle = '#00f'; p.beginPath(); path(p, q.p, true); q.h?.forEach(h => path(p, h, true)); p.fill('evenodd'); }
    if (q.k === 'Q') { p.strokeStyle = '#f00'; p.lineWidth = .12; p.beginPath(); path(p, q.p, true); p.stroke(); }
    if (q.fr && (q.k === 'T' || q.k === 'L' || q.k === 'N')) { // sports lines inside the fitted rectangle
      const f = q.fr, e1 = [f[2] - f[0], f[3] - f[1]], e2 = [f[4] - f[2], f[5] - f[3]], l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]), lg = l1 > l2, U = lg ? e1 : e2, V = lg ? e2 : e1, O = [f[0] + (lg ? 0 : 0), f[1]], LL = Math.max(l1, l2), SS = Math.min(l1, l2);
      const at = (s: number, t: number) => [O[0] + U[0] * s + V[0] * t, O[1] + U[1] * s + V[1] * t], ln = (s: number, t: number, s2: number, t2: number) => { const A = at(s, t), B = at(s2, t2); p.beginPath(); p.moveTo(A[0], A[1]); p.lineTo(B[0], B[1]); p.stroke(); };
      p.save(); p.beginPath(); path(p, q.p, true); p.clip(); p.strokeStyle = '#f00'; p.lineWidth = .14; const m = .04; ln(m, m, 1 - m, m); ln(m, 1 - m, 1 - m, 1 - m); ln(m, m, m, 1 - m); ln(1 - m, m, 1 - m, 1 - m);
      if (q.sp === 'american_football') for (let i = 1; i < 20; i++) { const s = m + (1 - 2 * m) * (i + 1) / 22; ln(s, m, s, 1 - m); } else if (q.sp !== 'baseball' && q.sp !== 'softball') { ln(.5, m, .5, 1 - m); const c = at(.5, .5); if (LL > 40) { p.beginPath(); p.arc(c[0], c[1], Math.min(9.15, SS * .16), 0, 7); p.stroke(); } } p.restore();
    }
  }
  const road = (r: RData) => !['foo', 'pat', 'ste', 'ped', 'cyc'].includes(r.c), rs = (d.r ?? []).slice().sort((u, v) => (road(u) ? 1 : 0) - (road(v) ? 1 : 0) || u.w - v.w);
  // U District shopping streets are paved from the kerb to the shop fronts, with no planting strip
  for (const r of rs) if (['sec', 'ter', 'pri'].includes(r.c) && r.p[0] < -520 && r.p[1] < 330 && r.p[1] > -760) both('C', c => { c.lineWidth = r.w + 9; c.lineCap = 'butt'; c.lineJoin = 'round'; c.beginPath(); path(c, r.p, false); c.stroke(); });
  for (const r of rs) { if (r.x) continue; both(r.m ? 'M' : r.k, c => { c.lineWidth = r.w; c.lineCap = road(r) ? 'round' : 'butt'; c.beginPath(); path(c, r.p, false); c.stroke(); }); if (road(r)) { p.strokeStyle = '#000'; p.lineWidth = r.w - .3; p.beginPath(); path(p, r.p, false); p.stroke(); } }
  p.lineCap = 'butt';
  const tr = d.t ?? []; for (let i = 0; i < tr.length; i += 5) if (tr[i] < -500 && tr[i + 1] > -780 && tr[i + 1] < 350) both('S', c => { c.fillRect(tr[i] - .65, tr[i + 1] - .65, 1.3, 1.3); }); // a street tree stands in a square of soil
  const off = (q: number[], o: number) => { const u = pts(q); return u.flatMap(([x, z], i) => { const A = u[Math.max(0, i - 1)], B = u[Math.min(u.length - 1, i + 1)], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return [x - (B[1] - A[1]) / l * o, z + (B[0] - A[0]) / l * o]; }); };
  const ln = (q: number[], c: string, w: number, dash: number[] = []) => { p.strokeStyle = c; p.lineWidth = w; p.setLineDash(dash); p.beginPath(); path(p, q, false); p.stroke(); p.setLineDash([]); };
  for (const r of rs) if (road(r) && !r.sv && r.k === 'A' && r.w > 6) {
    const big = ['pri', 'sec', 'ter', 'mot'].includes(r.c), la = r.la ?? 2; if (!big) continue;
    if (!r.o) { p.globalCompositeOperation = 'lighter'; for (let i = 1; i <= 15; i++) ln(r.p, '#001100', i / 15 * 1.2); p.globalCompositeOperation = 'source-over'; } // a ramp of distance from the centre line; the ground shader cuts two crisp lines from it
    const n = r.o ? la : Math.max(1, Math.floor(la / 2)), half = r.o ? r.w : r.w / 2; for (let i = 1; i < n; i++) for (const s of r.o ? [1] : [1, -1]) ln(off(r.p, r.o ? -r.w / 2 + half * i / n : s * half * i / n), '#f00', .13, [3, 6]);
  }
  const cnt = new Map<string, [number, number]>(); for (const r of rs) if (road(r) && r.sv !== 'dri' && r.sv !== 'par') for (let i = 0; i < r.p.length; i += 2) { const k = r.p[i] + ',' + r.p[i + 1], o = cnt.get(k) ?? [0, 0]; cnt.set(k, [o[0] + (i === 0 || i === r.p.length - 2 ? 1 : 2), Math.max(o[1], r.w)]); }
  const jn: number[][] = []; p.fillStyle = '#000'; for (const [k, [c, w]] of cnt) if (c > 2) { const [x, z] = k.split(',').map(Number); jn.push([x, z]); p.beginPath(); p.arc(x, z, w / 2 + 3, 0, 7); p.fill(); }
  const zeb: number[][] = [], zr: RData[] = []; for (const r of rs) if (r.x === 1) { /* many crossings are mapped twice, once per direction */ const e = r.p.length, m = [(r.p[0] + r.p[e - 2]) / 2, (r.p[1] + r.p[e - 1]) / 2, r.p[e - 2] - r.p[0], r.p[e - 1] - r.p[1]]; if (zeb.some(q => Math.hypot(q[0] - m[0], q[1] - m[1]) < 4.5 && Math.abs(q[2] * m[2] + q[3] * m[3]) > .8 * Math.hypot(q[2], q[3]) * Math.hypot(m[2], m[3]))) continue; zeb.push(m); zr.push(r); }
  for (const m of zeb) for (const [x, z] of jn) if (Math.hypot(m[0] - x, m[1] - z) < 24) ln([x, z, m[0], m[1]], '#000', 5); // no scraps of centre line between a crosswalk and its junction
  for (const r of zr) { ln(r.p, '#000', 4.6); ln(r.p, '#f00', 2.8, [.55, .6]); }
  const N = (n >> 1), ao = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true })!; ao.fillStyle = '#fff'; ao.fillRect(0, 0, N, N); const s = (N - 2) / CH; ao.setTransform(s, 0, 0, s, 1 - x0 * s, 1 - z0 * s);
  for (const q of d.b ?? []) { const t = Math.min(q.e, 14); for (const [w, al] of [[t * .9, .13], [t * .45, .2], [1.2, .3]]) { ao.strokeStyle = `rgba(0,0,0,${al})`; ao.lineWidth = w; ao.lineJoin = 'round'; ao.beginPath(); path(ao, q.p, true); ao.stroke(); } ao.fillStyle = 'rgba(0,0,0,.5)'; ao.beginPath(); path(ao, q.p, true); ao.fill(); }
  const t = d.t ?? []; for (let i = 0; i < t.length; i += 5) { const r = t[i + 4] * 1.15, gr = ao.createRadialGradient(t[i], t[i + 1], 0, t[i], t[i + 1], r); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(.6, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); ao.fillStyle = gr; ao.beginPath(); ao.arc(t[i], t[i + 1], r, 0, 7); ao.fill(); }
  const lt = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true })!; lt.fillStyle = '#000'; lt.fillRect(0, 0, N, N); lt.setTransform(s, 0, 0, s, 1 - x0 * s, 1 - z0 * s); lt.globalCompositeOperation = 'lighter';
  for (const q of d.p ?? []) if (q[0] === 'streetlamp' || q[0] === 'lamp' || q[0] === 'avelamp' || q[0] === 'busstop') { const o = q[0] === 'streetlamp' ? 2.2 : 0, R = q[0] === 'streetlamp' ? 15 : q[0] === 'lamp' || q[0] === 'avelamp' ? 10 : 5, x = q[1] + Math.sin(q[3]) * o, z = q[2] + Math.cos(q[3]) * o, gr = lt.createRadialGradient(x, z, 0, x, z, R); gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(.35, '#8a8a8a'); gr.addColorStop(.7, '#343434'); gr.addColorStop(1, '#000'); lt.fillStyle = gr; lt.beginPath(); lt.arc(x, z, R, 0, 7); lt.fill(); }
  const dl = lt.getImageData(0, 0, N, N).data;
  const da = a.getImageData(0, 0, n, n).data, db = b.getImageData(0, 0, n, n).data, dp = p.getImageData(0, 0, n, n).data, dao = ao.getImageData(0, 0, N, N).data;
  const t1 = new Uint8Array(n * n * 4), t2 = new Uint8Array(N * N * 4), t3 = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const k = i * 4; t1[k] = da[k]; t1[k + 1] = da[k + 1]; t1[k + 2] = da[k + 2]; t1[k + 3] = db[k]; t3[k] = dp[k]; t3[k + 1] = dp[k + 1]; t3[k + 2] = dp[k + 2]; t3[k + 3] = dl[((i / n >> 1) * N + ((i % n) >> 1)) * 4]; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 4, u = (Math.min(n - 1, j * 2) * n + Math.min(n - 1, i * 2)) * 4; t2[k] = db[u + 1]; t2[k + 1] = db[u + 2]; t2[k + 2] = dao[k]; t2[k + 3] = 255; }
  return { t1, t2, t3 };
}

function terrainMesh(cx: number, cz: number, n: number) {
  const s = CH / n, m = n + 3, pos = new Float32Array(m * m * 3), nor = new Float32Array(m * m * 3), idx: number[] = [], o: number[] = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const ii = Math.min(Math.max(i - 1, 0), n), jj = Math.min(Math.max(j - 1, 0), n), x = cx * CH + ii * s, z = cz * CH + jj * s, k = (j * m + i) * 3, sk = i === 0 || j === 0 || i === m - 1 || j === m - 1;
    pos[k] = ii * s; pos[k + 1] = T.at(x, z) - (sk ? (n < 40 ? 3 : 1) : 0); pos[k + 2] = jj * s; T.normal(x, z, o); nor.set(o, k);
    if (i < m - 1 && j < m - 1) { const a = j * m + i; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  }
  return { pos, nor, idx: new Uint32Array(idx) };
}

function extras(d: ChunkData, g: Geo, col: Col | null, near: boolean, scatter: number[], rails: number[], cx: number, cz: number) {
  for (const b of d.d ?? []) { // bridge decks
    const n = b.p.length / 3, hw = b.w / 2, foot = b.w < 6, rd = !foot && ['pri', 'sec', 'ter', 'unc', 'res', 'mot'].includes(b.c), q = Array.from({ length: n }, (_, i): V3 => [b.p[i * 3], b.p[i * 3 + 1] + .05, b.p[i * 3 + 2]]);
    const nrm = q.map((_, i) => { const A = q[Math.max(0, i - 1)], B = q[Math.min(n - 1, i + 1)], l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1; return [-(B[2] - A[2]) / l, (B[0] - A[0]) / l]; });
    const e = (i: number, s: number, y = 0): V3 => [q[i][0] + nrm[i][0] * s, q[i][1] + y, q[i][2] + nrm[i][1] * s]; let acc = 0;
    for (let i = 0; i + 1 < n; i++) {
      const L = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][2] - q[i][2]), th = foot ? .5 : 1.3;
      g.set(P('concrete'), b.k === 'A' || rd ? [74, 76, 79] : [168, 165, 158]); if (b.c === 'ste') { const st = Math.max(1, Math.round(Math.abs(q[i + 1][1] - q[i][1]) / .17)), up = q[i + 1][1] > q[i][1]; for (let k = 0; k < st; k++) { const u = (k + .5) / st, y = q[i][1] + (q[i + 1][1] - q[i][1]) * (k + (up ? 1 : 0)) / st; g.box(q[i][0] + (q[i + 1][0] - q[i][0]) * u, y - .4, q[i][2] + (q[i + 1][2] - q[i][2]) * u, L / st + .02, .4, b.w, (q[i + 1][0] - q[i][0]) / L, (q[i + 1][2] - q[i][2]) / L); } } else g.quad(e(i, -hw), e(i + 1, -hw), e(i + 1, hw), e(i, hw), [0, 1, 0], [0, 0, L, 0, L, b.w, 0, b.w]); col?.quad(e(i, -hw), e(i + 1, -hw), e(i + 1, hw), e(i, hw));
      g.set(P('concrete'), CONC); g.quad(e(i, -hw, -th), e(i + 1, -hw, -th), e(i + 1, hw, -th), e(i, hw, -th), [0, -1, 0], [0, 0, L, 0, L, b.w, 0, b.w]);
      if (rd) { // lanes, kerbs and pavements on road bridges
        const mot = b.c === 'mot', pv = !mot && b.w >= 14 ? 2.2 : 0, half = hw - pv, mix = (s: number, u: number, y: number): V3 => { const A = e(i, s, y), B = e(i + 1, s, y); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; };
        const strip = (s: number, w: number, c: V3, on = 0, gap = 0) => { g.set(P('plaster'), c); if (!on) { g.quad(mix(s - w, 0, .03), mix(s - w, 1, .03), mix(s + w, 1, .03), mix(s + w, 0, .03), [0, 1, 0], [0, 0, L, 0, L, w, 0, w]); return; } for (let u = 0; u < L; u += on + gap) { const a = u / L, z = Math.min(1, (u + on) / L); g.quad(mix(s - w, a, .03), mix(s - w, z, .03), mix(s + w, z, .03), mix(s + w, a, .03), [0, 1, 0], [0, 0, on, 0, on, w, 0, w]); } };
        const Y: V3 = [196, 148, 40], W: V3 = [206, 206, 200], two = !mot && b.w > 9; if (two) { strip(-.19, .05, Y); strip(.19, .05, Y); } const ln = Math.max(1, Math.round((two ? half : half * 2) / 3.5)); for (let k = 1; k < ln; k++) for (const s of two ? [1, -1] : [1]) strip(two ? s * half * k / ln : -half + half * 2 * k / ln, .065, W, 3, 6);
        if (mot) { strip(-half + .5, .06, Y); strip(half - .5, .06, W); }
        if (pv) for (const s of [1, -1]) { g.set(P('concrete'), [176, 173, 166]); const a = s * half, c = s * (hw - .25); g.quad(e(i, Math.min(a, c), .16), e(i + 1, Math.min(a, c), .16), e(i + 1, Math.max(a, c), .16), e(i, Math.max(a, c), .16), [0, 1, 0], [0, 0, L, 0, L, pv, 0, pv]); g.quad(e(i, a, 0), e(i + 1, a, 0), e(i + 1, a, .16), e(i, a, .16), [-nrm[i][0] * s, 0, -nrm[i][1] * s], [0, 0, L, 0, L, .16, 0, .16]); }
        g.set(P('concrete'), CONC);
      }
      for (const s of [1, -1]) {
        const nx = nrm[i][0] * s, nz = nrm[i][1] * s; g.quad(e(i, s * hw, -th), e(i + 1, s * hw, -th), e(i + 1, s * hw, .02), e(i, s * hw, .02), [nx, 0, nz], [0, 0, L, 0, L, th, 0, th]);
        if (foot && near) { // two rails on posts every few feet
          g.set(P('metal'), [70, 74, 78]); const A = e(i, s * (hw - .05)), B = e(i + 1, s * (hw - .05)), m = Math.max(1, Math.round(L / 1.8)); for (const y of [.5, .78, 1.06]) g.beam([A[0], A[1] + y, A[2]], [B[0], B[1] + y, B[2]], y > 1 ? .07 : .04); rails.push(A[0], A[1] + 1.1, A[2], B[0], B[1] + 1.1, B[2], RAIL.metal); for (let k = i ? 1 : 0; k <= m; k++) { const t = k / m; g.box(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - .1, A[2] + (B[2] - A[2]) * t, .06, 1.17, .06); } }
        else if (!foot) { if (near) rails.push(...e(i, s * (hw - .2), .85), ...e(i + 1, s * (hw - .2), .85), RAIL.stone); g.set(P('concrete'), CONC); const a = e(i, s * hw), c = e(i + 1, s * hw), a2 = e(i, s * (hw - .25)), c2 = e(i + 1, s * (hw - .25)); for (const [A, B, sg] of [[a, c, 1], [a2, c2, -1]] as const) g.quad(A as V3, B as V3, [B[0], B[1] + .85, B[2]], [A[0], A[1] + .85, A[2]], [nx * sg, 0, nz * sg], [0, 0, L, 0, L, .85, 0, .85]); g.quad([a[0], a[1] + .85, a[2]], [c[0], c[1] + .85, c[2]], [c2[0], c2[1] + .85, c2[2]], [a2[0], a2[1] + .85, a2[2]], [0, 1, 0], [0, 0, L, 0, L, .25, 0, .25]); }
        col?.quad(e(i, s * hw, -.2), e(i + 1, s * hw, -.2), e(i + 1, s * hw, 1.2), e(i, s * hw, 1.2)); g.set(P('concrete'), CONC);
      }
      acc += L; const gy = T.at(q[i][0], q[i][2]); if (acc > 22 && q[i][1] - gy > 4 && !(foot && (d.r ?? []).some(r => !['foo', 'pat', 'ste', 'ped', 'cyc'].includes(r.c) && pts(r.p).some((B, j, l) => { if (!j) return false; const A = l[j - 1], dx = B[0] - A[0], dz = B[1] - A[1], t = Math.max(0, Math.min(1, ((q[i][0] - A[0]) * dx + (q[i][2] - A[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(q[i][0] - A[0] - dx * t, q[i][2] - A[1] - dz * t) < r.w / 2 + .8; })))) { /* no footbridge column stands in a roadway */ acc = 0; for (const s of foot ? [0] : [-.6, .6]) { const c = e(i, s * hw); g.box(c[0], gy - 2, c[2], foot ? .6 : 1.3, q[i][1] - gy + 2 - th, foot ? .6 : 1.3); col?.box(c[0], gy - 2, c[2], foot ? .6 : 1.3, q[i][1] - gy + 2 - th, foot ? .6 : 1.3); } }
    }
  }
  if (!near) return;
  for (const s of d.s ?? []) { // outdoor stairs
    const q = pts(s.p); let L = 0; const acc = [0]; for (let i = 1; i < q.length; i++) acc.push(L += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); if (L < .5) continue;
    const at = (t: number): [number, number, number, number] => { let i = 1; while (i < acc.length - 1 && acc[i] < t) i++; const u = (t - acc[i - 1]) / (acc[i] - acc[i - 1] || 1), A = q[i - 1], B = q[i], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, (B[0] - A[0]) / l, (B[1] - A[1]) / l]; };
    const a = at(0), b = at(L), ya = T.at(a[0], a[1]), yb = T.at(b[0], b[1]), rise = yb - ya, n = Math.max(2, Math.min(90, Math.round(Math.abs(rise) / .16)));
    g.set(P('concrete'), [186, 182, 172]);
    for (let i = 0; i < n; i++) { const c = at((i + .5) * L / n), yy = Math.max(ya + rise * (i + (rise > 0 ? 1 : 0)) / n, T.at(c[0], c[1])) + .03; g.box(c[0], yy - .7, c[1], L / n + .02, .7, s.w, c[2], c[3]); }
    if (Math.abs(rise) > .45) { // one handrail down each side, carried by posts that stand on the steps
      const m = Math.max(1, Math.round(L / 1.35)), top = (t: number) => { const c = at(Math.min(L - .01, t)), k = Math.min(n - 1, Math.floor(t / L * n)); return { c, y: Math.max(ya + rise * (k + (rise > 0 ? 1 : 0)) / n, T.at(c[0], c[1])) + .03 }; };
      g.set(P('metal'), [58, 60, 64]); for (const e of [1, -1]) { let was: V3 | null = null; for (let i = 0; i <= m; i++) { const q = top(Math.min(L - .08, Math.max(.08, L * i / m))), o = e * (s.w / 2 - .09), x = q.c[0] - q.c[3] * o, z = q.c[1] + q.c[2] * o, y = Math.max(q.y, T.at(x, z)), r: V3 = [x, y + .92, z]; g.box(x, y - .25, z, .05, 1.17, .05, q.c[2], q.c[3]); if (was) { rails.push(was[0], was[1] + .03, was[2], r[0], r[1] + .03, r[2], RAIL.metal); g.beam(was, r, .055); g.beam([was[0], was[1] - .42, was[2]], [r[0], r[1] - .42, r[2]], .035); } was = r; } }
    }
    for (let i = 0; i < n; i++) { const u = at(i * L / n), v = at((i + 1) * L / n), h = s.w / 2, y = (w: number, k: number, c: [number, number, number, number]) => Math.max(ya + rise * k / n, T.at(c[0] - c[3] * w, c[1] + c[2] * w)) + .04; col?.quad([u[0] - u[3] * h, y(h, i, u), u[1] + u[2] * h], [v[0] - v[3] * h, y(h, i + 1, v), v[1] + v[2] * h], [v[0] + v[3] * h, y(-h, i + 1, v), v[1] - v[2] * h], [u[0] + u[3] * h, y(-h, i, u), u[1] - u[2] * h]); }
  }
  for (const w of d.w ?? []) {
    const q = pts(w.p);
    for (let i = 0; i + 1 < q.length; i++) {
      const [ax, az] = q[i], [bx, bz] = q[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue; const ux = (bx - ax) / L, uz = (bz - az) / L, n = Math.ceil(L / 2.4), s = L / n;
      for (let k = 0; k < n; k++) {
        const x = ax + ux * s * (k + .5), z = az + uz * s * (k + .5), y = Math.min(T.at(x - ux * s / 2, z - uz * s / 2), T.at(x + ux * s / 2, z + uz * s / 2));
        if (w.k === 'wall') { g.set(P('concrete'), [172, 167, 156]); g.box(x, y - .5, z, s, w.h + .5, .3, ux, uz); g.set(P('concrete'), [190, 186, 176]); g.box(x, y + w.h, z, s, .08, .38, ux, uz); col?.box(x, y - .5, z, s, w.h + .6, .3, ux, uz); for (const o of [-.15, .15]) rails.push(x - ux * s / 2 - uz * o, y + w.h + .1, z - uz * s / 2 + ux * o, x + ux * s / 2 - uz * o, y + w.h + .1, z + uz * s / 2 + ux * o, RAIL.stone); }
        else if (w.k === 'fence') { g.set(P('metal'), [62, 66, 68]); g.box(x - ux * s / 2, y - .2, z - uz * s / 2, .07, w.h + .25, .07, ux, uz); for (const f of [.12, .95]) g.box(x, y + w.h * f, z, s, .05, .04, ux, uz, true); for (let e = 0; e < 8; e++) g.box(x + ux * s * ((e + .5) / 8 - .5), y + w.h * .12, z + uz * s * ((e + .5) / 8 - .5), .022, w.h * .85, .022, ux, uz); col?.wall(x - ux * s / 2, z - uz * s / 2, x + ux * s / 2, z + uz * s / 2, y - .5, y + w.h); if (w.h < 1.8) rails.push(x - ux * s / 2, y + w.h + .02, z - uz * s / 2, x + ux * s / 2, y + w.h + .02, z + uz * s / 2, RAIL.metal); }
        else { for (let e = 0; e < 3; e++) scatter.push(0, x + ux * s * (e / 3 - .33), z + uz * s * (e / 3 - .33), w.h * 1.05, hash(x | 0, e) * 6); col?.box(x, y, z, s, w.h, .6, ux, uz); }
      }
    }
  }
  // curbs
  const roads = (d.r ?? []).filter(r => !['foo', 'pat', 'ste', 'ped', 'cyc'].includes(r.c)), segs = roads.flatMap((r, ri) => { const q = pts(r.p); return q.slice(1).map((b, i) => [q[i][0], q[i][1], b[0], b[1], r.w / 2, ri] as const); });
  const x0 = cx * CH, z0 = cz * CH; g.set(P('concrete'), [188, 186, 179]);
  roads.forEach((r, ri) => {
    if (r.sv || r.c[0] === 'm' || r.k !== 'A') return; const q = pts(r.p);
    for (let i = 0; i + 1 < q.length; i++) {
      const [ax, az] = q[i], [bx, bz] = q[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .4) continue; const ux = (bx - ax) / L, uz = (bz - az) / L, n = Math.ceil(L / 2), s = L / n;
      for (const sd of [1, -1]) for (let k = 0; k < n; k++) {
        const o = (r.w / 2 + .08) * sd, x = ax + ux * s * (k + .5) - uz * o, z = az + uz * s * (k + .5) + ux * o; if (x < x0 || x >= x0 + CH || z < z0 || z >= z0 + CH) continue;
        let ok = true; for (const e of segs) { if (e[5] === ri && e[0] === ax && e[1] === az) continue; const dx = e[2] - e[0], dz = e[3] - e[1], t = Math.min(1, Math.max(0, ((x - e[0]) * dx + (z - e[1]) * dz) / (dx * dx + dz * dz || 1))), lim = e[4] + (e[5] === ri ? -.02 : 1.1); if ((x - e[0] - dx * t) ** 2 + (z - e[1] - dz * t) ** 2 < lim * lim) { ok = false; break; } }
        if (ok) { for (const c of d.r ?? []) if (c.x) { for (let m = 0; m < c.p.length; m += 2) if (Math.abs(c.p[m] - x) < 1.9 && Math.abs(c.p[m + 1] - z) < 1.9) ok = false; } }
        if (!ok) continue;
        const ya = T.at(x - ux * s / 2, z - uz * s / 2), yb = T.at(x + ux * s / 2, z + uz * s / 2), h = .14, e = (a: number, b: number, y: number): V3 => [x + ux * a * s / 2 - uz * b * sd, y, z + uz * a * s / 2 + ux * b * sd];
        rails.push(...e(-1, -.03, ya + h), ...e(1, -.03, yb + h), RAIL.kerb); g.quad(e(-1, -.08, ya + h), e(1, -.08, yb + h), e(1, .1, yb + h), e(-1, .1, ya + h), [0, 1, 0], [0, 0, s, 0, s, .2, 0, .2]); g.quad(e(-1, -.08, ya - .1), e(1, -.08, yb - .1), e(1, -.08, yb + h), e(-1, -.08, ya + h), [uz * sd, 0, -ux * sd], [0, 0, s, 0, s, .2, 0, .2]);
      }
    }
  });
  for (const a of d.a ?? []) if (a.k === 'S' || a.k === 'W') { // planting beds and woodland floor
    const q = pts(a.p), xs = q.map(p => p[0]), zs = q.map(p => p[1]), R = new Rng(Math.round(q[0][0] * 31 + q[0][1] * 17)), n = Math.min(90, Math.abs(areaOf(a.p)) / (a.k === 'S' ? 3.2 : 9));
    for (let i = 0; i < n; i++) { const x = R.r(Math.min(...xs), Math.max(...xs)), z = R.r(Math.min(...zs), Math.max(...zs)); if (x < x0 || x >= x0 + CH || z < z0 || z >= z0 + CH || !inPoly(x, z, a.p) || a.h?.some(h => inPoly(x, z, h))) continue; scatter.push(a.k === 'W' ? 4 : R.i(4), x, z, a.k === 'W' ? R.r(.5, .9) : R.r(.6, 1.25), R.r(0, 6.28)); }
  }
}

/** Open country: real main roads, and trees wherever the aerial photographs show forest. */
interface Photo { d: Uint8ClampedArray; n: number; x: number; z: number; s: number }
let land: Promise<{ ph: Photo[]; roads: Map<string, RData[]> }> | null = null;
const openLand = () => land ??= (async () => {
  const one = async (f: string, x: number, z: number, s: number): Promise<Photo> => { const b = await createImageBitmap(await (await fetch(import.meta.env.DEV ? `${base}data/photo_${f}.jpg` : `${base}data/photo_${f}.webp`)).blob(), { resizeWidth: 1024, resizeHeight: 1024 }), c = new OffscreenCanvas(1024, 1024).getContext('2d')!; c.drawImage(b, 0, 0); b.close(); return { d: c.getImageData(0, 0, 1024, 1024).data, n: 1024, x, z, s }; };
  const rn = T.far.j.rn, [ph, w] = await Promise.all([Promise.all([one('r', rn.x, rn.z, rn.s), one('c', 0, 0, 80000), one('d', 0, 0, 260000)]), fetch(`${base}data/roads_wide.json`).then(r => r.json()) as Promise<{ e: [number, number, number[], number, number, string, number, number][] }>]), roads = new Map<string, RData[]>();
  for (const e of w.e) { const p = e[2]; for (let i = 0; i + 3 < p.length; i += 2) { const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 40)), seen = new Set<string>(); for (let k = 0; k <= n; k++) for (const [ox, oz] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) seen.add(Math.floor((ax + (bx - ax) * k / n + ox) / CH) + '_' + Math.floor((az + (bz - az) * k / n + oz) / CH)); for (const k of seen) (roads.get(k) ?? roads.set(k, []).get(k)!).push({ k: 'A', c: e[5], w: e[4], la: e[7], ...(e[6] ? { o: 1 } : {}), p: [ax, az, bx, bz] } as RData); } }
  return { ph, roads };
})();
async function open(cx: number, cz: number): Promise<ChunkData> {
  const { ph, roads } = await openLand(), r = roads.get(cx + '_' + cz) ?? [], t: number[] = [];
  for (let i = 0; i < 170; i++) {
    const s = cx * 7919 + cz * 104729 + i * 31, x = (cx + hash(s, 1)) * CH, z = (cz + hash(s, 2)) * CH, y = T.at(x, z); if (y > 2250 || y < 1.6 || Math.abs(y - W.lake) < 1.7) continue;
    const p = ph.find(q => Math.abs(x - q.x) < q.s * .48 && Math.abs(z - q.z) < q.s * .48); if (!p) continue; const o = (Math.min(p.n - 1, ((z - p.z) / p.s + .5) * p.n | 0) * p.n + Math.min(p.n - 1, ((x - p.x) / p.s + .5) * p.n | 0)) * 4, [R, G, B] = [p.d[o], p.d[o + 1], p.d[o + 2]], l = R * .3 + G * .5 + B * .2, want = l < 62 ? 1 : l < 82 && G >= R - 4 ? .5 : l < 120 && G >= R ? .12 : .015; if (hash(s, 3) > want * (y > 1900 ? .35 : 1)) continue;
    if (r.some(q => { const [ax, az, bx, bz] = q.p, dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * u, z - az - dz * u) < q.w / 2 + 5; })) continue;
    const h = (12 + 20 * hash(s, 4)) * (y > 1500 ? .6 : 1); t.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10, h, hash(s, 5) < .88 || y > 500 ? 1 : 0, h * .16 + 1);
  }
  return { r, t };
}
async function gen(q: GenReq): Promise<GenRes> {
  const d: ChunkData = q.wild ? await open(q.cx, q.cz) : await fetch(`${base}data/c/${q.cx}_${q.cz}.json`).then(r => r.json()); looks(d); campusLooks(d); facLooks(d); dress(d, q.cx, q.cz);
  for (const r of d.r ?? []) if (r.k === 'C' && !['foo', 'pat', 'ste', 'ped', 'cyc'].includes(r.c)) r.k = 'A';
  const n = q.wild && !d.r!.length ? 8 : q.near ? 768 : 192;
  const m = masks(q.cx, q.cz, d, n), g = new Geo(q.cx * CH, q.cz * CH), col = q.near ? new Col() : null, scatter: number[] = [], ranges: number[] = [], rails: number[] = [];
  const soil = (x: number, z: number, r: number) => { const at = (u: number, v: number) => { const i = Math.floor((u - q.cx * CH) * (n - 2) / CH) + 1, j = Math.floor((v - q.cz * CH) * (n - 2) / CH) + 1; if (i < 0 || j < 0 || i >= n || j >= n) return false; const k = (j * n + i) * 4; return m.t1[k] < 70 && m.t1[k + 1] < 70 && m.t1[k + 2] < 70; }; for (let i = 0; i < 12; i++) if (!at(x + Math.cos(i * .524) * r, z + Math.sin(i * .524) * r)) return false; return at(x, z); };
  ROADS = d.r ?? []; SIGNS = q.signs;
  for (const b of d.b ?? []) if (!q.skip.includes(b.i)) { const k = g.idx.length, c = col?.i.length ?? 0; building(b, g, col, q.near && !b.bg); ranges.push(b.i, k, g.idx.length - k, c, (col?.i.length ?? 0) - c); }
  extras(d, g, col, q.near, scatter, rails, q.cx, q.cz);
  { const walls = (d.b ?? []).map(b => pts(b.p)), keep: number[] = []; for (let i = 0; i < scatter.length; i += 5) { const [k, x, z, s, a] = scatter.slice(i, i + 5), r = k === 4 ? .45 * s : .62 * s; if (soil(x, z, r) && !walls.some(w => w.some((p, j) => { const o = w[(j + 1) % w.length], dx = o[0] - p[0], dz = o[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < r + .1; }) || inPoly(x, z, w.flat()))) keep.push(k, x, z, s, a); } scatter.length = 0; scatter.push(...keep); }
  if (q.near) { const a = new Dresser(T, g, col, aveSign); for (const b of d.b ?? []) if (!q.skip.includes(b.i)) a.building(b); a.wires(q.cx, q.cz); }
  if (q.near) for (const s of q.signs) { // storefronts and fascia signs
    const b = d.b?.find(e => e.i === s.b); if (!b) continue; const y = T.at(s.x + s.nx, s.z + s.nz) + .05, ux = s.nz, uz = -s.nx, c = rgb(s.c);
    g.set(P('panel'), shade(c, .5)); g.box(s.x + s.nx * .12, y + 2.75, s.z + s.nz * .12, 4.4, .85, .24, ux, uz, true);
    g.set(SIGN, c, 4.2, .7, s.i); g.wall(s.x - ux * 2.1 + s.nx * .26, s.z - uz * 2.1 + s.nz * .26, s.x + ux * 2.1 + s.nx * .26, s.z + uz * 2.1 + s.nz * .26, y + 2.82, y + 3.52, s.nx, s.nz, y + 2.82);
    g.set(P('metal'), [36, 39, 42]); for (const e of [-1.7, -.62, .62, 1.7]) g.box(s.x + ux * e + s.nx * .07, y, s.z + uz * e + s.nz * .07, .09, 2.75, .14, ux, uz);
    for (const e of [-1, 0, 1]) { g.set(GLASS, [60, 62, 64], 1.05, 2.45, 2); const X = s.x + ux * e * 1.16, Z = s.z + uz * e * 1.16, h = e ? .5 : .56; g.wall(X - ux * h + s.nx * .055, Z - uz * h + s.nz * .055, X + ux * h + s.nx * .055, Z + uz * h + s.nz * .055, y + .1, y + 2.55, s.nx, s.nz, y); }
    if (hash(s.i, 3) > .4) { // awning
      g.set(P('carpet'), c); const p = (a: number, o: number, yy: number): V3 => [s.x + ux * a + s.nx * o, yy, s.z + uz * a + s.nz * o]; col?.quad(p(-2.2, .2, y + 2.8), p(2.2, .2, y + 2.8), p(2.2, 1.25, y + 2.35), p(-2.2, 1.25, y + 2.35)); g.quad(p(-2.2, .2, y + 2.8), p(2.2, .2, y + 2.8), p(2.2, 1.25, y + 2.35), p(-2.2, 1.25, y + 2.35), [s.nx * .39, .92, s.nz * .39], [0, 0, 4.4, 0, 4.4, 1.1, 0, 1.1]); g.quad(p(-2.2, .2, y + 2.78), p(2.2, .2, y + 2.78), p(2.2, 1.25, y + 2.33), p(-2.2, 1.25, y + 2.33), [0, -1, 0], [0, 0, 4.4, 0, 4.4, 1.1, 0, 1.1]); g.quad(p(-2.2, 1.25, y + 2.15), p(2.2, 1.25, y + 2.15), p(2.2, 1.25, y + 2.35), p(-2.2, 1.25, y + 2.35), [s.nx, 0, s.nz], [0, 0, 4.4, 0, 4.4, .2, 0, .2]);
    }
  }
  const arch = g.out();
  return { id: q.id, cx: q.cx, cz: q.cz, near: q.near, data: d, terrain: terrainMesh(q.cx, q.cz, q.near ? 64 : 16), tn: n, ...m, arch, cast: q.near ? casters(arch.pos, arch.idx) : undefined, col: col ? { v: new Float32Array(col.v), i: new Uint32Array(col.i) } : undefined, scatter, ranges, rails: new Float32Array(rails) };
}
const post = postMessage as (m: unknown, t?: Transferable[]) => void;
onmessage = async (e: MessageEvent) => {
  if (e.data.init) { W = e.data.meta; T = new Terrain(W, e.data.h, e.data.o, new Relief(e.data.ri, e.data.rd)); base = e.data.base; aveSign = e.data.aveSign; return; } if ('site' in e.data) { T.site = e.data.site ?? undefined; return; }
  const q = e.data as GenReq;
  try { const r = await gen(q); post(r, [r.rails.buffer, r.terrain.pos.buffer, r.terrain.nor.buffer, r.terrain.idx.buffer, r.t1.buffer, r.t2.buffer, r.t3.buffer, ...Object.values(r.arch).map(a => a.buffer), ...(r.cast ? [r.cast.buffer] : []), ...(r.col ? [r.col.v.buffer, r.col.i.buffer] : [])]); }
  catch (err) { post({ id: q.id, cx: q.cx, cz: q.cz, error: String(err) + (err as Error).stack }); }
};
