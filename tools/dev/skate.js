// Console helpers for the skateboard on a ?mute&debug page: const S = await import('/tools/dev/skate.js'); await S.boot().
// Everything goes through the real keys and the real frame loop, at a fixed rate, so a run gives the same result every time (balance aside).
const T = () => D.THREE, wait = ms => new Promise(r => setTimeout(r, ms));
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true }));
const still = () => { const P = G.player, c = G.cam, v = G.veh.cur; if (!v) return false; const [a, d, h, y = .8, fov = 40] = still.at, w = v.yaw + a; c.position.set(P.p.x + Math.sin(w) * d, P.p.y + h, P.p.z + Math.cos(w) * d); c.lookAt(P.p.x, P.p.y + y, P.p.z); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(true); return true; };
/** From the title screen into a game alone, under the name Tester if there is no character yet. */
export async function boot() {
  for (let i = 0; i < 400 && !window.G?.playing; i++) { const B = [...document.querySelectorAll('button')].filter(b => b.offsetParent), f = document.querySelector('input.fld'); if (f && !f.disabled && !f.value) { f.value = 'Tester'; f.dispatchEvent(new Event('input')); } (B.find(b => b.textContent === 'Done') ?? B.find(b => /Play alone/.test(b.textContent)))?.click(); await wait(400); }
  while (!window.G?.rag) await wait(100); await wait(600); G.ui.closeAll(); return G.playing;
}
/** Moves to a place and gets on the board there, facing yaw. */
export async function at(x, z, yaw = 0, speed = 0) {
  G.r.setAnimationLoop(null); G.rag.slip.next = 1e9; G.thieves.next = 1e9; G.s.hour = 13; G.s.stats.skateTip = 1; for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'KeyQ', 'KeyE', 'ShiftLeft']) key(c, false); if (G.veh.cur) G.veh.leave(true); G.ui.closeAll(); G.input.enabled = true;
  const P = G.player, T = G.world.T; P.teleport(x, T.at(x, z) + .3, z, yaw); for (let i = 0; i < 60 && !G.world.ready(x, z); i++) { await D.step(.1, 30); await wait(60); } P.teleport(x, T.at(x, z) + .3, z, yaw); await D.step(.3, 30); G.veh.enter('board', '#7a3b2e', x, z, yaw); const r = G.veh.cur; r.yaw = yaw; r.speed = speed; P.cy = yaw + Math.PI; await D.step(.1, 60); r.speed = speed; r.yaw = yaw; return [P.p.x, P.p.y, P.p.z].map(v => +v.toFixed(2));
}
/** Like at(), but on whatever floor lies under a point up to `from` metres above the terrain, rolling at speed, with the score cleared. */
export async function on(x, z, yaw, speed, from = 6) { await at(x, z, yaw, 0); const P = G.player, sk = G.veh.sk, r = G.veh.cur; P.teleport(x, P.floor(x, G.world.T.at(x, z) + from, z, from + 4) + .02, z, yaw); r.pos.copy(P.p); sk.up.copy(P.p); G.rag.cool = 0; await D.step(.1, 60); r.speed = speed; r.yaw = yaw; sk.combo.drop(); sk.combo.score = 0; return [P.p.x, P.p.y, P.p.z].map(v => +v.toFixed(2)); }
/** The point `back` metres before x, z on the way along yaw. */
export const before = (x, z, yaw, back) => [x - Math.sin(yaw) * back, z - Math.cos(yaw) * back];
/** Plays keys for sec seconds. moves: [[from, code, for how long], ...]. each(t) runs before every frame. shots: seconds at which to take a picture, from view [angle around the rider, distance, height, look height, field of view]. Returns what happened. */
export async function play(sec, moves = [], { hz = 60, shots = [], view, cols = 4, each, w = 480, h = 360 } = {}) {
  const log = [], sk = G.veh.sk, C = sk.combo, ev = moves.flatMap(([t, k, d = .08]) => [[t, k, true], [t + d, k, false]]).sort((a, b) => a[0] - b[0]), dt = 1 / hz, render = D.post.render, cam = G.ss.camera, after = G.ui.afterRender, P = G.player; let was = '', top = -1e9, i = 0, cv, g; const y0 = P.p.y, want = [...shots];
  if (shots.length) { document.getElementById('sheet')?.remove(); cv = document.createElement('canvas'); cv.id = 'sheet'; cv.width = cols * w; cv.height = Math.ceil(shots.length / cols) * h; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:100%;background:#000'; g = cv.getContext('2d'); } if (view) { still.at = view; G.ss.camera = d => { if (!still()) cam.call(G.ss, d); }; }
  const items = () => C.items.map(q => q.n).join(' + ') + (sk.rail ? ' |rail' : sk.wr ? ' |wall' : sk.man ? ' |manual' : P.ground ? '' : ' |air');
  try {
    for (let n = 0; n < sec * hz; n++) {
      const t = n * dt; while (i < ev.length && ev[i][0] <= t + 1e-6) { key(ev[i][1], ev[i][2]); i++; } each?.(t); const snap = want.length && t >= want[0]; if (!snap) D.post.render = () => { }; else D.post.render = render; const s0 = C.score, on = C.on; G.ui.afterRender = function () { after.call(this); if (!snap) return; const s = G.r.domElement, W = Math.min(s.width, s.height * w / h), k = shots.length - want.length, X = k % cols * w, Y = Math.floor(k / cols) * h; g.drawImage(s, (s.width - W) / 2, 0, W, s.height, X, Y, w, h); g.fillStyle = '#000a'; g.fillRect(X, Y, w, 24); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(`${t.toFixed(2)}s ${items()}`.slice(-58), X + 6, Y + 17); }; await D.step(dt * 1.0001, hz); if (snap) want.shift();
      top = Math.max(top, P.p.y - y0); if (!G.veh.cur) { log.push(`${t.toFixed(2)} OFF THE BOARD`); break; } const q = items(); if (q !== was) { log.push(`${t.toFixed(2)} ${q || (on ? 'rolling' : '-')}`); was = q; } if (C.score > s0) log.push(`${t.toFixed(2)} BANKED ${C.score - s0}`);
    }
  } finally { D.post.render = render; G.ss.camera = cam; G.ui.afterRender = after; if (!cv) await D.step(dt * 1.0001, hz); /* leaves the game's own view of the last moment on screen */ for (; i < ev.length; i++) key(ev[i][1], false); if (cv) document.body.append(cv); }
  const r = G.veh.cur; return { log, top: +top.toFixed(2), speed: r && +r.speed.toFixed(1), slip: r && +r.slip.toFixed(2), sw: sk.goofy, score: C.score, special: +C.special.toFixed(2), at: [P.p.x, P.p.y, P.p.z].map(v => +v.toFixed(1)) };
}
/** The nearest things to grind around the player: [kind, distance, height over the ground, length, start x, z, direction]. */
export async function rails(r = 40, most = 12) {
  const R = await import('/src/vehicles/rails.ts'), P = G.player.p, K = ['metal', 'stone', 'kerb', 'wood'], o = []; for (const L of new Set([[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]].flatMap(([a, b]) => R.around(P.x + a * r * .7, P.z + b * r * .7)))) for (let i = 0; i + 7 <= L.length; i += 7) { const x = (L[i] + L[i + 3]) / 2, z = (L[i + 2] + L[i + 5]) / 2, d = Math.hypot(x - P.x, z - P.z); if (d < r) o.push([K[L[i + 6]], +d.toFixed(1), +(L[i + 1] - G.world.T.at(L[i], L[i + 2])).toFixed(2), +Math.hypot(L[i + 3] - L[i], L[i + 5] - L[i + 2]).toFixed(1), +L[i].toFixed(1), +L[i + 2].toFixed(1), +Math.atan2(L[i + 3] - L[i], L[i + 5] - L[i + 2]).toFixed(2)]); }
  return o.sort((a, b) => a[1] - b[1]).slice(0, most);
}
/** A sheet of poses, each held still: [state for skatepose.ts, angle around the rider, label, metres off the ground]. */
export async function poses(rows, { cols = 4, w = 320, dist = 3.4, high = .9, look = .75, fov = 38 } = {}) {
  G.r.setAnimationLoop(null); const S = await import('/src/vehicles/skatepose.ts'), g = G.veh.cur.group, P = G.player.person, cam = G.cam, b = G.veh.baked('board'), y0 = g.position.y; document.getElementById('sheet')?.remove(); const c = document.createElement('canvas'); c.id = 'sheet'; c.width = w * cols; c.height = w * Math.ceil(rows.length / cols); c.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;width:100%;max-width:none'; const x = c.getContext('2d'); P.root.visible = true;
  rows.forEach(([st, ang, label, up = 0], i) => { const s = { roll: 0, lean: 0, speed: 5, pushing: 0, air: 0, trick: 0, t: 1, ...st }; g.position.y = y0 + up; g.rotation.set(0, 0, -s.lean, 'YXZ'); S.boardTrick(g.children[0], s); P.play('Idle_Loop', 0); P.update(1 / 30); S.skatePose(P, b, g, s); P.root.updateMatrixWorld(true); const p = g.position; cam.fov = fov; cam.position.set(p.x + Math.sin(ang) * dist, p.y + high, p.z + Math.cos(ang) * dist); cam.lookAt(p.x, p.y + look, p.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); D.post.render(G.r, G.scene, cam, G.t, G.world.far); const q = G.r.domElement, k = Math.min(q.width, q.height), X = i % cols * w, Y = Math.floor(i / cols) * w; x.drawImage(q, (q.width - k) / 2, (q.height - k) / 2, k, k, X, Y, w, w); x.fillStyle = '#000a'; x.fillRect(X, Y, w, 22); x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(label, X + 6, Y + 16); });
  g.position.y = y0; document.body.append(c); return rows.length;
}
export const clear = () => document.getElementById('sheet')?.remove();
