/** Named actions over keyboard, mouse and gamepad, with rebinding. */
export const ACTIONS = { fwd: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', sprint: 'Sprint', walk: 'Walk slowly', jump: 'Jump / ollie', flip: 'Backflip (with jump)', use: 'Interact', ride: 'Get on or off wheels', phone: 'Phone', map: 'Map', hero: 'Call Siddarth', pals: 'Husk and Bob', chat: 'Text chat', mic: 'Talk / mute', emote: 'Emotes', people: 'Who is here', race: 'Join a race', mission: 'Join a mission', sab: 'Pick up, throw, use an item', sense: 'Husky Sense (UW Royale)', cam: 'Change camera', horn: 'Bell / wave', light: 'Flashlight', photo: 'Take photo', cancel: 'Back / pause', kick: 'Flip the board', grab: 'Grab the board', grind: 'Grind or wall ride', spinL: 'Spin left', spinR: 'Spin right', nollie: 'Nollie', revert: 'Revert' } as const;
export type Action = keyof typeof ACTIONS;
export const DEFAULT_KEYS: Record<Action, string> = { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', walk: 'AltLeft', jump: 'Space', flip: 'KeyX', use: 'KeyE', ride: 'KeyF', phone: 'ArrowUp', map: 'KeyN', hero: 'KeyM', pals: 'KeyO', chat: 'KeyT', mic: 'KeyB', emote: 'KeyG', people: 'Tab', race: 'KeyJ', mission: 'KeyY', sab: 'KeyQ', sense: 'KeyR', cam: 'KeyV', horn: 'KeyH', light: 'KeyL', photo: 'KeyP', cancel: 'Escape', kick: 'ArrowLeft', grab: 'ArrowRight', grind: 'ArrowUp', nollie: 'ArrowDown', spinL: 'Digit1', spinR: 'Digit3', revert: 'KeyC' };
const PAD: Partial<Record<Action, number>> = { jump: 0, flip: 5, cancel: 1, use: 2, ride: 3, phone: 12, map: 8, emote: 13, sprint: 10, cam: 11, horn: 14, light: 15, photo: 4, kick: 2, grab: 1, grind: 3, nollie: 6, spinL: 4, spinR: 5, revert: 7 };
/** Skateboard tricks share keys and buttons with other actions. On a controller the button does the trick while the board rolls (Input.deck). On the keyboard mine() decides. */
export const TRICKS: ReadonlySet<Action> = new Set<Action>(['kick', 'grab', 'grind', 'spinL', 'spinR', 'nollie', 'revert']);
/** Whether two actions may not have the same key. Tricks only make room among themselves, so that choosing a key for one never moves a key of the rest of the game. */
export const clash = (a: Action, b: Action) => TRICKS.has(a) === TRICKS.has(b);
/** What the skateboard is doing. 0: there is none, or it stands still. 1: it just rolls along. 2: it is in the air, on a rail, or anywhere else in the middle of a trick. */
export type Deck = 0 | 1 | 2;
/** Whether a key means this action right now. A key that a trick shares with something else does the trick in the middle of one and keeps its other job the rest of the time, so that riding along takes nothing away. */
export function mine(a: Action, keys: Readonly<Record<Action, string>>, deck: Deck) {
  const t = TRICKS.has(a); if (!deck) return !t; for (const q in keys) if (keys[q as Action] === keys[a] && TRICKS.has(q as Action) !== t) return t === (deck === 2); return true;
}
/** Arrow keys as arrows. */
export const arrows = (s: string) => s.replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→');
export class Input {
  down = new Set<string>(); private hit = new Set<Action>(); private padPrev: boolean[] = []; mx = 0; my = 0; wheel = 0; locked = false; keys: Record<Action, string>; pad = { x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0, on: false }; enabled = true; capture?: (code: string) => void; click = false; rmb = false; /** Left button held down while the mouse is captured. */ lmb = false; sens = 1; invert = false; touch = false; /** What the skateboard is doing, for the keys and buttons its tricks share. Set by skate.ts every frame. */ deck: Deck = 0;
  constructor(public el: HTMLElement, keys: Partial<Record<Action, string>>) {
    this.keys = { ...DEFAULT_KEYS, ...keys };
    addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = undefined; c(e.code); return; } const t = e.target as HTMLElement; if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') { if (e.code !== 'Escape') return; t.blur(); } if (!e.repeat) { this.down.add(e.code); for (const a in this.keys) if (this.keys[a as Action] === e.code && mine(a as Action, this.keys, this.enabled ? this.deck : 0)) this.hit.add(a as Action); } if (['Space', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) || (e.code === 'Tab' && this.enabled)) e.preventDefault(); });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.lmb = false; });
    addEventListener('mousemove', e => { if (this.locked || this.rmb) { this.mx += e.movementX; this.my += e.movementY; } });
    el.addEventListener('mousedown', e => { if (e.button === 2) this.rmb = true; if (e.button === 0) { if (this.locked) this.click = this.lmb = true; else if (this.enabled) this.lock(); } }); addEventListener('mouseup', e => { if (e.button === 2) this.rmb = false; if (e.button === 0) this.lmb = false; }); el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockerror', () => { this.asked = 0; });
    document.addEventListener('pointerlockchange', () => {
      const had = this.locked, own = this.own; this.locked = document.pointerLockElement === el; this.asked = 0; if (this.locked) { if (!this.wanted) this.release(); return; }
      this.own = false; if (had && !own) this.lost?.();
    });
    // The browser only hands over the mouse around a click or a key press. These run after the button under the mouse has done its work.
    for (const t of ['click', 'keydown'] as const) addEventListener(t, e => { if (!(e instanceof KeyboardEvent && e.code === 'Escape')) this.grab(); });
  }
  /** A window with its own buttons is open, so the mouse stays free until lock() is called. */
  free = false; /** Whether the game is in a state where it may hold the mouse. Set by the game. */ gate: () => boolean = () => true; /** The player took the mouse back with Escape. Not called when the game let go of it, nor when a request failed. */ lost?: () => void;
  /** When the request still waiting for an answer was made. */ private asked = 0; /** The game itself is letting go. */ private own = false; private tryT = 0;
  get wanted() { return !this.free && this.gate(); }
  private release() { this.own = true; document.exitPointerLock(); }
  /** Asks for the mouse, one request at a time. */
  private grab() {
    const now = performance.now(), ua = (navigator as { userActivation?: { isActive: boolean } }).userActivation; if (this.locked || !this.wanted || (this.asked && now - this.asked < 1000) || (ua && !ua.isActive)) return; this.asked = now;
    try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => { this.asked = 0; }); } catch { this.asked = 0; /* pointer lock unavailable: right-drag still looks around */ }
  }
  /** Run once a frame: lets go when a window needs the mouse, and asks again if the last request was refused. */
  sync(dt: number) { if (this.locked) { if (!this.wanted && !this.own) this.release(); this.tryT = .4; } else if ((this.tryT -= dt) <= 0) { this.tryT = .4; this.grab(); } }
  /** The request waits until the current click is dealt with, so closing one window to open the next never takes the mouse in between. */
  lock() { this.free = false; queueMicrotask(() => this.grab()); }
  unlock() { this.free = true; if (this.locked && !this.own) this.release(); }
  /** What a shared button of the controller means right now: the trick while the board rolls, otherwise the other action. The D-pad steers the board, so its own actions wait too. */
  private live(a: Action) { const t = TRICKS.has(a); if (!this.deck || !this.enabled) return !t; if (t) return true; const k = PAD[a]!; if (k > 11) return false; for (const q of TRICKS) if (PAD[q] === k) return false; return true; }
  poll() {
    const g = navigator.getGamepads?.().find(q => q && q.connected && q.mapping === 'standard'), dz = (v: number) => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84; this.pad.on = !!g; if (!g) { Object.assign(this.pad, { x: 0, y: 0, rx: 0, ry: 0, lt: 0, rt: 0 }); return; }
    Object.assign(this.pad, { x: dz(g.axes[0]), y: dz(g.axes[1]), rx: dz(g.axes[2]), ry: dz(g.axes[3]), lt: g.buttons[6].value, rt: g.buttons[7].value });
    for (const a in PAD) { const i = PAD[a as Action]!; if (g.buttons[i]?.pressed && !this.padPrev[i] && this.live(a as Action)) this.hit.add(a as Action); } this.padPrev = g.buttons.map(b => b.pressed);
  }
  held(a: Action) { return this.enabled && (this.down.has(this.keys[a]) && mine(a, this.keys, this.deck) || (this.pad.on && PAD[a] !== undefined && !!this.padPrev[PAD[a]!] && this.live(a))); }
  /** Like held, but also while the game has taken control away, for scripted scenes. */
  raw(a: Action) { return this.down.has(this.keys[a]) || (this.pad.on && PAD[a] !== undefined && !!this.padPrev[PAD[a]!]); }
  pressed(a: Action) { return this.hit.has(a); }
  consume(a: Action) { const r = this.hit.has(a); this.hit.delete(a); return r; }
  press(a: Action) { this.hit.add(a); }
  axis() { if (!this.enabled) return { x: 0, y: 0 }; const D = (i: number) => this.deck && this.pad.on && this.padPrev[i] ? 1 : 0, x = (this.down.has(this.keys.right) ? 1 : 0) - (this.down.has(this.keys.left) ? 1 : 0) + this.pad.x + D(15) - D(14), y = (this.down.has(this.keys.fwd) ? 1 : 0) - (this.down.has(this.keys.back) ? 1 : 0) - this.pad.y + D(12) - D(13), l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x, y }; }
  look() { const o = { x: this.mx * .0023 * this.sens, y: this.my * .0023 * this.sens * (this.invert ? -1 : 1) }; this.mx = this.my = 0; if (this.enabled) { o.x += this.pad.rx * .045 * this.sens; o.y += this.pad.ry * .03 * this.sens * (this.invert ? -1 : 1); } return o; }
  end() { this.hit.clear(); this.wheel = 0; this.click = false; }
  label(a: Action) { const c = this.keys[a]; return this.pad.on ? ({ 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 10: 'LS', 11: 'RS', 12: '↑', 13: '↓', 14: '←', 15: '→' } as Record<number, string>)[PAD[a] ?? -1] ?? '?' : (TRICKS.has(a) ? arrows(c) : c).replace(/^Key|^Digit/, '').replace('ArrowUp', '↑').replace('ShiftLeft', 'Shift').replace('Escape', 'Esc').replace('AltLeft', 'Alt'); }
}
