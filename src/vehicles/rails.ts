/** Everything a skateboard can grind: straight pieces along the tops of handrails, walls, kerbs, bridge rails, benches and ledges.
 * The map worker and landmarks.ts write theirs down while they build the thing itself. Benches and tables are worked out here from where they stand. */
import { G, clamp } from '../core/ctx';
import { RAIL, type ChunkData } from '../world/types';

type Lines = ArrayLike<number>;
/** A place on a piece: metres from its start, how long it is on the map, and which way along it the rider goes. */
export interface Spot { L: Lines; i: number; s: number; len: number; dir: 1 | -1 }
const N = RAIL.size, /** How far to the side a rail can be caught from. */ REACH = .85;

/** The best piece to land on near a point, or null. fx, fz: the way the rider moves. down: past the top of the jump. */
export function nearest(lists: Lines[], x: number, y: number, z: number, fx: number, fz: number, down: boolean): Spot | null {
  let best = 1e9, r: Spot | null = null;
  for (const L of lists) for (let i = 0; i + N <= L.length; i += N) {
    const ax = L[i], az = L[i + 2], dx = L[i + 3] - ax, dz = L[i + 5] - az, l2 = dx * dx + dz * dz; if (l2 < .01) continue;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d > REACH) continue;
    // the feet may be a little under the top or some way over it, more on the way down; a kerb only catches a board that comes down on it
    const h = y - L[i + 1] - (L[i + 4] - L[i + 1]) * t, kerb = L[i + 6] === RAIL.kerb; if (h < -.42 || h > (kerb ? .3 : down ? .85 : .55) || kerb && !down) continue;
    const len = Math.sqrt(l2), c = (dx * fx + dz * fz) / len; if (Math.abs(c) < .15) continue;
    const cost = d + Math.abs(h) * .5 + (1 - Math.abs(c)) * .4 + (kerb ? .5 : 0); if (cost < best) { best = cost; r = { L, i, s: t * len, len, dir: c < 0 ? -1 : 1 }; }
  }
  return r;
}
/** The piece that carries on where this one ends, or null at the end of the rail. */
export function onward(lists: Lines[], q: Spot): Spot | null {
  const { L, i, dir } = q, e = i + (dir > 0 ? 3 : 0), x = L[e], y = L[e + 1], z = L[e + 2], ux = (L[i + 3] - L[i]) / q.len * dir, uz = (L[i + 5] - L[i + 2]) / q.len * dir; let best = 1e9, r: Spot | null = null;
  for (const M of lists) for (let j = 0; j + N <= M.length; j += N) for (const o of [0, 3]) {
    const gx = M[j + o] - x, gy = Math.abs(M[j + o + 1] - y), gz = M[j + o + 2] - z, g = Math.hypot(gx, gz); if (g > .45 || gy > .5 || M === L && j === i) continue;
    const k = o ? -1 : 1, dx = (M[j + 3] - M[j]) * k, dz = (M[j + 5] - M[j + 2]) * k, len = Math.hypot(dx, dz); if (len < .1) continue; const c = (dx * ux + dz * uz) / len; if (c < .35) continue;
    const cost = g + gy * .5 + 1 - c; if (cost < best) { best = cost; r = { L: M, i: j, s: o ? len : 0, len, dir: k }; }
  }
  return r;
}
/** Moves along a rail by d metres, onto the next pieces where it goes on. Returns null past the end. */
export function follow(lists: () => Lines[], q: Spot, d: number): Spot | null {
  let s = q.s + d * q.dir; for (let n = 0; n < 6; n++) { if (s >= 0 && s <= q.len) { q.s = s; return q; } const over = s < 0 ? -s : s - q.len, o = onward(lists(), q); if (!o) return null; q = o; s = o.dir > 0 ? over : o.len - over; } return q;
}

/** Edges of the furniture in a chunk, by kind: [half length, height, distance from the middle, made of]. The back of a bench stands on its -z side. */
const EDGES: Record<string, [number, number, number, number][]> = { bench: [[.9, .93, -.3, RAIL.wood], [.9, .46, .32, RAIL.wood]], picnic: [[.92, .8, .34, RAIL.wood], [.92, .8, -.34, RAIL.wood], [.92, .49, .84, RAIL.wood], [.92, .49, -.84, RAIL.wood]], block: [[.75, .52, .27, RAIL.stone], [.75, .52, -.27, RAIL.stone]] };
const made = new WeakMap<ChunkData, number[]>();
function furniture(d: ChunkData) {
  let o = made.get(d); if (o) return o; made.set(d, o = []);
  for (const [n, x, z, a] of d.p ?? []) for (const [w, h, f, k] of EDGES[n] ?? []) { const y = G.world.T.at(x, z) + h, c = Math.cos(a), s = Math.sin(a); o.push(x - c * w + s * f, y, z + s * w + c * f, x + c * w + s * f, y, z - s * w + c * f, k); }
  return o;
}
/** Every list with pieces near a point. */
export function around(x: number, z: number): Lines[] {
  const o: Lines[] = [], seen = new Set<unknown>(); for (const dx of [-24, 0, 24]) for (const dz of [-24, 0, 24]) { const c = G.world.chunkOf(x + dx, z + dz); if (c?.near && !seen.has(c)) { seen.add(c); o.push(c.res.rails, furniture(c.data)); } }
  for (const l of G.world.landmarks) if (l.rails && Math.hypot(l.x - x, l.z - z) < l.r + 12) o.push(l.rails); return o;
}
/** False for a bench or table that somebody has carried off. */
export function standing(q: Spot) { const { L, i } = q; return !(L instanceof Array) || L[i + 6] !== RAIL.wood || !!G.world.loose((L[i] + L[i + 3]) / 2, G.world.T.at(L[i], L[i + 2]), (L[i + 2] + L[i + 5]) / 2, .6, EDGES); }
