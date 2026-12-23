/** What the skateboard can do: the tricks behind each key and direction, how a run of them is scored, and how balance works.
 * Nothing here draws or touches the world, so tests/skate.test.ts can run it alone. The riding itself is in skate.ts.
 * The keys follow the classic console skating games: one key each for flips, grabs and grinds, and the direction held picks the trick. */

export type Dir = 'n' | 'u' | 'd' | 'l' | 'r' | 'ul' | 'ur' | 'dl' | 'dr' | 'uu' | 'dd';
/** The direction held when a trick key goes down, n for none. */
export const dirOf = (x: number, y: number) => (((y > .35 ? 'u' : y < -.35 ? 'd' : '') + (x < -.35 ? 'l' : x > .35 ? 'r' : '')) || 'n') as Dir;

/** How the board turns by itself, by trick number: turns around its length (kickflips positive, heelflips negative), flat turns (backside positive), turns end over end. */
export const TURNS: readonly (readonly [number, number, number])[] = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, .5, 0], [1, 1, 0], [0, 0, 1], [1, -.5, 0], [-1, .5, 0], [1, .5, 0], [-1, -.5, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0], [0, 0, -1], [0, 0, 0], [1, 1.5, 0]];
/** Trick numbers from here up are grabs. */
export const GRAB = 16;
/** k: the number other players get, 1 to 31. p: points. t: seconds it takes (flips). x: how many times over the board makes its move. */
export interface Trick { n: string; k: number; p: number; t: number; x: number; /** Needs the special meter full. */ hot?: boolean; /** Turns the rider makes by themselves. */ spin?: number; /** The rider goes over backward. */ over?: boolean }
const F = (n: string, k: number, p: number, t: number, x = 1): Trick => ({ n, k, p, t, x }), H = (n: string, k: number, p: number): Trick => ({ n, k, p, t: 0, x: 1 });

const KICK = [F('Kickflip', 1, 100, .4), F('Double Kickflip', 1, 500, .66, 2), F('Triple Kickflip', 1, 1000, .9, 3)];
/** Flip tricks by direction. Another tap while the board is still turning goes one further along the list. */
export const FLIPS: Partial<Record<Dir, Trick[]>> = {
  n: KICK, l: KICK,
  r: [F('Heelflip', 2, 100, .4), F('Double Heelflip', 2, 500, .66, 2), F('Triple Heelflip', 2, 1000, .9, 3)],
  u: [F('Impossible', 5, 150, .48), F('Double Impossible', 5, 600, .76, 2), F('Triple Impossible', 5, 1100, .98, 3)],
  d: [F('Pop Shove-It', 3, 100, .36), F('360 Shove-It', 3, 500, .56, 2), F('540 Shove-It', 3, 900, .78, 3)],
  ul: [F('Hardflip', 6, 300, .46), F('360 Hardflip', 11, 700, .62)],
  ur: [F('Inward Heelflip', 7, 350, .46), F('360 Inward Heelflip', 12, 700, .62)],
  dl: [F('Varial Kickflip', 8, 300, .44), F('360 Flip', 4, 600, .56)],
  dr: [F('Varial Heelflip', 9, 300, .44), F('Laserflip', 10, 700, .6)],
  uu: [F('Sal Flip', 13, 700, .6), F('360 Sal Flip', 13, 1200, .92, 2)],
  dd: [F('Ollie North', 14, 400, .5), F('Back Foot Flip', 1, 650, .72)],
};
/** The four flips the board had before all the others: kickflip, 360 flip, heelflip and shove-it. They keep their old keys, and never turn into bigger ones. */
export const ORIGINAL: readonly Trick[][] = [KICK[0], FLIPS.dl![1], FLIPS.r![0], FLIPS.d![0]].map(t => [t]);
const INDY = [H('Indy', 18, 300), H('Stiffy', 19, 500)];
/** Grabs by direction. They last as long as the key is held. A second quick tap changes the grab. */
export const GRABS: Partial<Record<Dir, Trick[]>> = {
  n: INDY, r: INDY,
  l: [H('Melon', 16, 300), H('Method', 17, 400)],
  u: [H('Nosegrab', 20, 300), H('Rocket Air', 21, 400)],
  d: [H('Tailgrab', 22, 300), H('One Foot Tailgrab', 23, 500)],
  ul: [H('Japan', 24, 350), H('One Foot Japan', 25, 800)],
  ur: [H('Madonna', 26, 600), H('Judo', 27, 650)],
  dl: [H('Benihana', 28, 500), H('Sacktap', 29, 1000)],
  dr: [H('Airwalk', 30, 450), H('Christ Air', 31, 600)],
};

/** A way to sit on a rail. yaw: how far the nose points to the far side of it. tilt: nose up (+) or down (-). at: the part of the board on the rail, in metres from its middle toward the nose. */
export interface Grind { n: string; p: number; yaw: number; tilt: number; at: number; hot?: boolean; /** The board lies on its back. */ over?: boolean; /** Both feet on the nose. */ ten?: boolean }
const S = Math.PI / 2, R = (n: string, p: number, yaw = 0, tilt = 0, at = 0): Grind => ({ n, p, yaw, tilt, at });
export const GRINDS: Record<Dir, Grind> = {
  n: R('50-50', 100), l: R('Noseslide', 150, S, 0, .3), r: R('Tailslide', 150, -S, 0, -.3), u: R('Nosegrind', 150, 0, -.3, .2), d: R('5-0', 150, 0, .3, -.2),
  ul: R('Overcrook', 200, -.42, -.24, .2), ur: R('Crooked', 200, .42, -.24, .2), dl: R('Feeble', 200, .36, -.06, -.2), dr: R('Smith', 200, -.36, -.2, -.2), uu: R('Nosebluntslide', 300, S, -.75, .26), dd: R('Bluntslide', 300, -S, .75, -.26),
};
/** Landing across a rail with no direction held: nose over it first, or tail first. */
export const ACROSS = [R('Boardslide', 200, S), R('Lipslide', 250, -S)];

/** With the special meter full: two different directions, one after the other, then the key. */
export const SPECIAL: { kick: Record<string, Trick>; grab: Record<string, Trick>; grind: Record<string, Grind> } = {
  kick: { du: { ...F('540 Flip', 15, 3000, .74), hot: true }, lr: { ...F('Quad Heelflip', 2, 3500, .9, 4), hot: true } },
  grab: { rd: { ...H('The 900', 18, 5000), hot: true, spin: 2.5 }, ud: { ...H('Indy Backflip', 18, 3000), hot: true, over: true } },
  grind: { lr: { ...R('Darkslide', 1500, S), hot: true, over: true }, du: { ...R('Hang Ten', 1500, 0, -.3, .2), hot: true, ten: true } },
};
/** The tricks a flip or grab key stands for right now. two: the last two directions tapped. */
export function pick(key: 'kick' | 'grab', d: Dir, two: string, hot: boolean): Trick[] {
  const L = key === 'kick' ? FLIPS : GRABS, one = d.length === 1 && d !== 'n' && two[1] === d, s = one && hot ? SPECIAL[key][two] : undefined; return s ? [s] : (one && two[0] === d ? L[two as Dir] : undefined) ?? L[d] ?? L.n!;
}
export function pickGrind(d: Dir, two: string, hot: boolean): Grind { const one = d.length === 1 && d !== 'n' && two[1] === d; return (one && hot ? SPECIAL.grind[two] : undefined) ?? (one && two[0] === d ? GRINDS[two as Dir] : undefined) ?? GRINDS[d]; }

/** Remembers the directions tapped lately, for double taps, manuals and special tricks. */
export class Taps {
  private l: { d: string; t: number }[] = []; private x = 0; private y = 0;
  /** Reads the keys or stick once a frame. Returns the direction tapped just now, if any. */
  read(x: number, y: number, t: number) {
    const h = Math.abs(x) > .5 ? Math.sign(x) : 0, v = Math.abs(y) > .5 ? Math.sign(y) : 0; let d = ''; if (h && h !== this.x) this.l.push({ d: d = h < 0 ? 'l' : 'r', t }); if (v && v !== this.y) this.l.push({ d: d = v > 0 ? 'u' : 'd', t });
    this.x = h; this.y = v; while (this.l.length > 6) this.l.shift(); return d;
  }
  /** The last two taps as one word, such as 'ud', when both are recent. */
  two(t: number, within = .55) { const n = this.l.length, a = this.l[n - 2], b = this.l[n - 1]; return a && b && t - b.t < within && b.t - a.t < within ? a.d + b.d : ''; }
  /** How often a direction was tapped since t. */
  since(d: string, t: number) { let n = 0; for (const q of this.l) if (q.d === d && q.t > t) n++; return n; }
  clear() { this.l.length = 0; }
}

/** What a trick is worth the second, third, fourth and later time. Doing other things for a while wins it back. */
const WORN = [1, .75, .5, .25, .1];
/** Points landed that fill the special meter from empty. */
export const FULL = 9000;
export interface Item { id: string; n: string; p: number; hot: boolean }
/** One run of tricks: points add up, every trick adds one to the multiplier, and nothing counts until the rider rolls away. */
export class Combo {
  items: Item[] = []; base = 0; /** Half turns spun. */ half = 0; /** Points landed since the game started, and the best single run. */ score = 0; best = 0; /** 0 to 1. */ special = 0; /** The meter was filled, so special tricks work until it runs out. */ hot = false; private used = new Map<string, number>(); private worth = 1;
  get on() { return this.items.length > 0; }
  get mult() { return this.items.length + this.half / 2; }
  get total() { return Math.round(this.base * this.mult); }
  add(id: string, p: number, n = id, hot = false) { const c = this.used.get(id) ?? 0, q = Math.round(p * (this.worth = WORN[Math.min(c, WORN.length - 1)])); this.used.set(id, c + 1); this.base += q; this.items.push({ id, n, p: q, hot }); }
  /** The last trick became a bigger one, such as a second tap on a kickflip. */
  swap(id: string, p: number, n = id) { const l = this.items.pop(); if (l) { this.base -= l.p; this.fade(l.id); } this.add(id, p, n); }
  /** Points that grow while a grab, a grind or a manual is held. */
  hold(p: number) { if (this.on) this.base += p * this.worth; }
  /** Credits half turns to the first trick of the jump, which started at number from, or counts them as a trick of their own. */
  turn(half: number, label: string, from: number) { if (half < 1) return; const l = this.items[from]; if (l) { l.n = `${label} ${l.n}`; this.base += 50 * half; } else this.add(label, 100 * half); this.half += half; }
  private fade(id: string) { const c = this.used.get(id) ?? 0; if (c > 1) this.used.set(id, c - 1); else this.used.delete(id); }
  /** Rolled away: the points are safe. */
  bank() {
    const total = this.total, list = this.items, ids = new Set(list.map(i => i.id)); for (const id of [...this.used.keys()]) if (!ids.has(id)) this.fade(id); const record = total > this.best; this.score += total; if (record) this.best = total;
    this.special = Math.min(1, this.special + total / FULL); if (this.special === 1) this.hot = true; this.items = []; this.base = this.half = 0; return { total, list, record };
  }
  /** Fell off, and with it goes the run and the special meter. */
  drop() { this.items = []; this.base = this.half = this.special = 0; this.hot = false; }
  /** The meter runs down slowly between runs. */
  tick(dt: number) { if (this.on || !this.special) return; this.special = Math.max(0, this.special - dt / (this.hot ? 35 : 120)); if (!this.special) this.hot = false; }
}

/** Half turns in a spin and what to call them. A spin that turns the chest to the way ahead is frontside. Landing up to 52 degrees short still counts. */
export function spun(a: number, goofy: boolean) { const half = Math.floor((Math.abs(a) + .91) / Math.PI); return { half, label: half ? `${a > 0 !== goofy ? 'FS' : 'BS'} ${half * 180}` : '' }; }

/** Pumping: swinging from one carve into the other in rhythm drives the board on without a push, and faster than pushing or crouching can. */
export class Pump {
  /** How well the rhythm is kept, 0 to 1. The first swing counts little, the third in full, so that steering around something is not a pump. */ flow = 0; /** The side leaned to last: 1 right, -1 left. */ side = 0; /** Seconds since the last swing. */ t = 9;
  /** x: the key held, -1 to 1. Returns how much faster the board gets this frame, in metres a second. A swing every 0.35 to 0.75 seconds is best; mashing and slow turns do nothing. */
  step(dt: number, x: number, speed: number) {
    this.t += dt; if (this.t > 1.1) this.flow = 0; const s = Math.abs(x) > .5 ? Math.sign(x) : 0; if (!s || s === this.side) return 0;
    const k = (v: number) => Math.min(1, Math.max(0, v)), beat = this.side ? k((this.t - .2) / .15) * k((1.1 - this.t) / .35) : 0; this.side = s; this.t = 0; this.flow = beat ? Math.min(1, this.flow + .4) : 0; return k((16.5 - speed) * .17) * beat * this.flow;
  }
  stop() { this.flow = this.side = 0; this.t = 9; }
}
/** The needle on a rail or in a manual. It always wants to fall over, faster the longer it goes on. */
export class Balance {
  /** -1 to 1: past either end the rider is off. */ p = 0; private v = 0; private t = 0; private seed = 0;
  start(p: number, seed = Math.random() * 6) { this.p = p; this.v = this.t = 0; this.seed = seed; }
  /** x: the key held, -1 to 1. False once it has tipped over. */
  step(dt: number, x: number) { this.t += dt; this.v += (this.p * (2.2 + Math.min(4.5, this.t * .5)) + Math.sin(this.t * 1.9 + this.seed) * .5 + x * 5.5) * dt; this.v *= Math.exp(-1.2 * dt); this.p += this.v * dt; return Math.abs(this.p) < 1; }
}
