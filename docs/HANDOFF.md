# Handoff (2026-12-22)

## Suzzallo Library, inside

The code is in `src/world/suzzallo/`: `plan.ts` holds the measurements, `hall.ts`, `reading.ts`, `west.ts` and `wing.ts` the rooms, `props.ts` and `books.ts` the furniture, `paint.ts` the textures, `shade.ts` the material and `suz.ts` everything that happens while playing. All geometry and textures are made by this code when the player comes within 190 m.

**After any change to the rooms, the lamps or a surface colour, run `node tools/bake_suzzallo.mjs 192`** (about 45 seconds). It writes `public/assets/suzzallo/light.bin`. If the plan and that file do not match, the library stays shut and the console says why.

Taken from public sources: the layout of the floors (the university's floor plans), the size of the Reading Room (65 by 52 by 250 feet), and the materials and furniture (photographs). Photographs were looked at for comparison only and none is in the game.

Worked out or guessed, because no public source gives it:
- Storey heights of the wing, and the direction of some stairs.
- The finish of the first floor lobby in part.
- The ground floor plan is off by 2 to 4 m in places.
- The windows of the wing. The books, their spines and the prices at the espresso bar are made up.
- The Smith Room and staff rooms are closed doors.

Checked in the dev server with `tools/dev/lib.js`:
- Five scripted walks with the ordinary keys cover the porch, lobby, rooms 101 and 102, both curved stairs, the Reading Room from end to end, the enclosed stair and all five floors, and going back out to Red Square.
- Elevators, sitting and getting up, coffee, the great book, both desks.
- Day, night and rain, and low, medium and high quality.

Checked with the production build on the real game server: two players in the Reading Room see each other, and the Grand Staircase can be climbed online without being sent back.

Not checked:
- Controllers, and browsers other than Chromium.
- The sound inside. It is the ordinary mix, turned down.

Frame times at 1920x1080, medium quality, in the test pane, processor and graphics card one after the other: Reading Room 32 to 34 ms, stair hall 38 to 40, lower hall 40, stacks 34 to 41, in front of the library 48 to 65, Red Square 36 to 41. Having the library loaded costs about 4 ms at the front steps.

## Skateboard tricks, grinds and scoring

The keys follow the classic console skating games: one key each for flips, grabs and grinds, and the direction held picks the trick. On the keyboard the four flips from before are still on E, Shift and E, Q and R as well (`ORIGINAL`, `old()`): they ignore the direction, never turn into bigger ones, and a jump with nothing else in it may still land sideways. On a controller X flips as before, but now the stick picks which flip. The list for players is in the guidebook and in Settings, under Skateboard.

- `src/vehicles/tricks.ts`: the trick tables, scoring (`Combo`), the balance needle, pumping (`Pump`) and double taps. No drawing and no world, so `tests/skate.test.ts` runs it alone. A new trick is a line in a table; a new way for the board to turn also needs a line in `TURNS`.
- `src/vehicles/skate.ts`: riding. `r.yaw` is the way the board travels and `r.slip` how far the rider is turned from it, so spinning in the air does not steer. Landing half a turn round sets `sw` (switch). `go` is set by a tap of W and keeps the rider pushing up to `CRUISE`; braking to a stop, a wall or leaning on something clears it. Holding jump crouches and rolls faster, as in the old games.
- `src/vehicles/skatepose.ts`: how the board and the rider look, for the player and for others. Each grab is one line of numbers in `GRIPS`.
- `src/vehicles/rails.ts`: what can be ground. The map worker (`gen.worker.ts`) writes a line for every handrail, wall, fence under 1.8 m, bridge side and kerb while it draws them, `landmarks.ts` for the library terrace and the fountain. Benches, picnic tables and blocks are worked out from where they stand. Anything new becomes grindable by pushing `RAIL.size` numbers to one of those lists.
- `src/vehicles/skatehud.ts`: the score, the needle and the trick list in Settings.
- Keys: `Input.deck` is 0 without a moving board, 1 while it just rolls (over 1.1 m/s) and 2 in the middle of a trick or a run. On the keyboard only ↑ is shared: the phone at 0 and 1, a grind at 2 (`mine()`). A controller has no buttons to spare, so there the tricks have theirs at 1 and 2 (`live()`). `clash()` tells the key settings which actions may share a key.
- Others: the trick number grew from 3 to 5 bits of byte 25 (bits 2 to 4 and 6 to 7). 1 to 15 turn the board, 16 to 31 are grabs. With the ground flag set it means 1 nose up, 2 nose down, 3 on a rail. Older clients show the wrong trick or none. The server does not read these bits.
- `skateBest` and `skateTip` in `stats` are new; old saves load as before.
- Nothing else in the game should notice. XP is what it was with four tricks: those four pay for the first time, everything else counts like a repeat, at most 5 XP a run. Reset controls and changing a key on the Skateboard page only touch the board's keys.

To try it: `tools/dev/skate.js` on a `?mute&debug` page plays keys at a fixed frame rate and takes picture sheets (`play`, `poses`, `rails`).

Checked in the dev server, in Chromium:
- Every flip, grab, grind and special trick with the real keys, their names and points, and all 16 grabs and 12 grinds by eye.
- Speed, on level ground in Red Square, with the keys and with a simulated controller: one tap of W reaches 20 mph in four seconds and stays there, S stops the board and it waits. A held crouch gets to 25. Pumping gets to 27 in five seconds and to about 30 in the end; mashing and slow turns add nothing.
- Riding into a wall: bounced back at cruising speed, thrown off when faster.
- Links by manual, revert, grind, wall ride, wallie and wall plant; falling by an unfinished flip, a held grab, a sideways landing and a lost balance; the board coming back after a fall.
- Riding at every handrail, wall, bench and table around Red Square, the fountain and one bridge with a script: nobody got stuck or fell through the ground. One gap between two bridges did hold a rider in the air, `out()` now frees them.
- 5 minutes of random keys in three places without an error.
- The original keyboard controls, with the same key presses in the version before the tricks and in this one: the four flips, turning in the air, braking, 150 random rides in the old style, phone, talking, items (also in a race), map, photo, pause and getting off while rolling. Nothing is lost and nobody falls who did not fall before.
- Two tabs on a local server: grind, kickflip, grab, manual, backflip and wall ride as the other player sees them.
- A simulated Xbox controller: tricks, spins, D-pad, menu and getting off.
- Time per frame for the board, average and worst: 0.3 and 0.8 ms.
- Against the version before, with the same scripted keys: walking, sprinting, jumping, wall running, scooter, bike and car move identically; every other key and controller button does the same; the Controls page, the packets on foot and on a scooter, the map and its colliders are the same.

Not checked:
- A real controller, the sounds by ear (the grind is the skid recording at another speed), browsers other than Chromium, and how hard it feels to a person: balance, spin speed and jump height are first guesses, at the top of `skate.ts` and in `Balance`.
- Bike racks cannot be ground, because bikes stand in them. There are no ramps, so no lip tricks.

## Exteriors

`src/world/facades.ts` describes each building, `src/world/parts.ts` builds the masonry, `src/world/homes.ts` the houses. `tools/dev/survey.js` takes pictures of a building for comparing with photographs.

# Earlier handoff (2026-12-14)

A log of what was checked and what was not while each feature was built. For the current picture read [ARCHITECTURE.md](ARCHITECTURE.md).

## Scooter racing and drifting

Checked in the dev server, alone:
- Joining, the countdown, a full lap steered by a script through the ordinary keys (all checkpoints, about 2:00, never stuck), the finish and the results.
- Drifting and skid marks, the course on the minimap and the full map.
- Two players in one race, on the real server with real sockets (`tests/server.mjs`): slots, start, walking and short cuts not counting, finishing, ending.

Not checked:
- Two game windows racing each other: another player's drift pose and skid marks have not been seen on screen.
- A person driving the loop, drifting with a controller, and the screech sound (never listened to).


## Multiplayer version

Checked, production build unless noted:
- Two browser tabs on one campus: joining by Play and by invite link, names, tags, bubbles, chat, walking, skateboard, scooter, bike, sitting, all 8 gestures, flying, kickflip, backflip and wall run as seen by the other player.
- A full campus: 24 of 24 with 22 walking bots (`tests/bots.mjs`). With everybody close by, a frame took 21 ms against 16 ms alone, measured with the graphics card forced to finish each frame.
- The waiting line on a two seat server: shown on screen, then seated automatically when a seat came free.
- Losing the server: "Reconnecting" is shown and play goes on; after a restart both players were put back on the same campus. With no server at all the title says so and Play alone works.
- A player whose tab is in the background stays in the world and is marked as away.
- Voice with generated tones between two tabs on one computer: full close by, quieter with distance, silent past 100 feet, reconnecting on return, and the detour through the server.
- The phone: all apps fit without scrolling at 1920x1080 and 1280x720.
- Overlaps: scripted scans of stairs, trees, props, parked cars and footpaths against buildings came back clean after `tools/clear_overlaps.py`.
- A clean copy installed, built and started with the commands in `render.yaml`.

Not checked:
- Voice with real microphones, between different networks, and with a TURN server. Connections that cannot go direct use the detour through the server, which was only tried on one computer.
- A real host. `render.yaml` has not been run on Render.
- Firefox, Safari, phones and controllers.

Measured at 1920x1080 in the test pane on integrated AMD graphics, alone on campus (frame ms, draw calls):

| Place | Before | After |
|---|---|---|
| Quad | 20.3, 498 | 13.2, 321 |
| Red Square | 15.2, 518 | 13.1, 349 |
| Fountain | 17.9, 390 | 11.5, 310 |
| North campus | 23.2, 481 | 10.8, 336 |
| The W | 18.4, 517 | 10.4, 367 |

The before numbers come from the normal loop and the after numbers from frames run back to back with the graphics card forced to finish, so read the frame times as approximate. A first visit downloads about 23 MB.

# Earlier notes, from the story version

Everything below about missions, interiors, doors and the Ave describes the version in `archive/`.

## Checked by playing or measuring
- Title, character creation, new game, continue, credits, settings.
- All 22 missions finished by a test script that teleports between goals.
- Riding a scooter to the west and east map edges: warning, countdown, return to spawn. On foot at six more places.
- Backflips (jump + X) on foot, scooter and bike: in the open, against a wall, under an awning, indoors, and a double from a 22 m drop. `Flip` is in `src/vehicles/ride.ts`; door and shop awnings now have colliders so flips stay under them.
- Siddarth (M calls him, the map moved to N). Viewed frame by frame: the landing, getting up, carrying the player, a short flight, two long flights (day and night), the view from 490 feet, car lift, heat vision, speed laps, double backflip, dance, food delivery, following on foot and on a bike, and leaving. Also checked: calling him from a scooter, indoors (he refuses) and at night; picking water or the map edge (he refuses); homework, money, energy, fines, weather and time favors; skipping the landing; leaving on his own past 150 m. Code is in `src/hero`; the model comes from `tools/hero.py`. `tests/hero.test.ts` covers the typed requests.
- Fixed along the way: grass on brick along 128 m chunk borders; `blockedAt` missed buildings that cross a chunk border; Campus Safety could still catch you after your heat was cleared; getting off a bike or scooter left you standing in it.
- Minigames won by script: row, dance, lab, focus, hoop, tape.
- Wallrun (sprint and jump beside a wall, jump again to kick off): run with the wall on the left and on the right, outdoors. The torso leans away from the wall on both sides (head 0.71 to 0.80 m from it, feet 0.10 to 0.46 m). Code: `wallrun` in `src/player/player.ts`, pose: `wallPose` in `src/vehicles/ride.ts`, test helper: `trailer/wall.js`.
- Fixed along the way: the player slowly sank into lawns while standing (feet vanished); long hair was tied to the head alone and passed through the chest.
- Doors walked through at Denny, Kane, Odegaard, Suzzallo, ECE, Physics, Gates Center, HUB and Gerberding.
- `npm test`: every one of 395 UW buildings has a reachable interior; no furniture overlaps furniture, walls, doors or windows.
- Mog battles, at 1920x1080 with a scripted player pressing keys: full wins against Kyle and Thorne, a full loss, the locked rival, rematch, Esc and walking out, and the return to normal play. Every kind of shot was viewed. About 40 frames per second in a battle, 51 in the square outside one.
- Chess, at 1920x1080: selecting, moving, capturing, castling, en passant, promotion, check, winning by checkmate, both colors, keyboard, taking back, resigning, playing again, resuming, all four tables by day and by night.
- Chess resignation film: watched in still frames from start to end by day and night, partly in rain, with the female and the male giant and in an 860x955 window; skipped with Space in the middle; play again and stand up afterward. Typical frame 16.7 ms, worst 100 ms.
- Husk and Bob, at 1920x1080: calling, following on foot, on a bike up to 26 mph, through Odegaard and up one flight of stairs; fetch, petting, shaking, lying down, staying, calling back, going home; leading the player 420 feet to a rubber duck; Bob's menu, the club question, the daily money; Siddarth arriving, the laps, the faint, a flight and the reunion; the food, directions, trouble and hype favors; a skateboard; a night walk; a chess game beside them and its resignation film (they are hidden during it and come back). They cost about 2.5 ms of script time a frame in the test pane.
- Fixed along the way: walking up indoor stairs almost stood still, because the player was pressed into the slope while on the ground (`src/player/player.ts`).

## Not checked
- Siddarth on a controller (he has no button there), his sounds, and his fit with every player body type.
- Sound was confirmed by signal only. Nobody has listened to the mix.
- Wallrun indoors, with a controller, and a backflip out of a wall kick.
- Frame rate in a normal browser window (only the test pane was measured).
- Skateboard and night bike races were not finished by steering, only by the teleporting script.
- Safari, Firefox, phones and game controllers.
- Chess and the resignation film: the sounds were never listened to, only measured. A controller, the low quality setting, and the texts for losing by checkmate and for a draw were not tried.
- Mog battles: the music and effects were never listened to, the difficulty was not tried by a person, and sudden death (a near tie after three rounds), a controller and the low quality setting were not run.
- Husk and Bob: the barks were never listened to. Cars, heavy rain, a mog battle with them present, a controller, the homework favor with homework due, and paying off fines were not tried.

## Known gaps
- Facade colours and materials for 86 buildings were set by hand from photos or descriptions. The other buildings use outline, height and a style guessed from their type.
- Brotman Baty and George F. Russell Jr. Hall are still unchecked against a photo.
- Trolley wires on 15th, 45th and Campus Parkway are missing.
- 111 buildings newer than the lidar use OSM levels or defaults. Six UW structures have no mapped entrance and use a fallback door.
- Mog battle close-ups show a small dark gap between neck and collar on some outfits (Thorne's suit, the default player shirt).

## Teaser trailer
`trailer/uw-simulator-teaser.mp4` (49 s, 1920x1080, 60 fps). Every shot is game footage stepped at exactly 60 fps.
1. `npm run build`, `npm run preview`, then `node trailer/receive.mjs <clips dir> <ffmpeg path>`.
2. Open the preview with `?mute&debug` at 1920x1080, import `rec.js` and `shots.js` from the receiver and call `R.rec(S, ['bike'])` for a shot.
3. `python trailer/build.py <song> <clips dir> <work dir> <out.mp4>` cuts it to the beat.

A clip can open with leftover frames from an earlier take. The start times in `EDL` skip them; check these again after filming a shot.

The song is a commercial recording supplied by the project owner. It is not in this repository and no licence for it is recorded, so a public upload may be claimed or muted.

## Testing tools
In a build opened with `?mute&debug`, or in the dev server: `await D.pump(ms)` runs frames, `await D.step(seconds)` steps at a fixed rate, `G` is the game state.

Test helpers used for screenshots and scripted play are in `tools/dev`. Copy them into `public/` to use them with the dev server, and remove them before a build.

## Last measurements
Frame time, AMD Ryzen 7 7730U with integrated graphics, 1920x1080, medium, full render resolution, every frame waited out (average / p95 in ms). Other programs were running.

| Place | Before | After |
|---|---|---|
| Red Square | 36.9 / 38.4 | 24.9 / 26.3 |
| Quad | 46.1 / 48.1 | 29.8 / 31.3 |
| The Ave, day | 45.0 / 49.8 | 30.0 / 31.0 |
| The Ave, night | 38.2 / 40.0 | 29.5 / 30.9 |
| Fountain | 42.6 / 46.5 | 28.2 / 33.7 |

In the normal game loop with automatic resolution on, after the last round of changes: 56.9, 58.9, 53.7, 50.8 and 59.0 fps in the same order. Render resolution fell to 65% at the first four and 85% at the fountain.

What changed: simpler far crowd and tree meshes, shadow-only stand-ins (`src/core/lod.ts`), culling outside the view, the distant land and houses cut into sectors and drawn after the local world (`SPLIT` in `src/core/post.ts`), a packed color buffer, fewer ambient occlusion samples and sun shadows every second frame below high quality, and automatic resolution that aims for 60 (`adapt` in `src/main.ts`). Measure again with `tools/dev/perf.js`.

Traffic lights near 45th and 15th: 119 crossings, 2 on red (both about half a metre over the line as the light changed), 3 on amber.

## Visual pass, 2026-12-14
- UW Royale uses downloaded bus, balloon and ram-air parachute models in purple and gold. Credits are in `public/assets/credits.json`.
- The salute emote and the one-arm flying pose are gone.
- UI text was cut across the game and colors limited to purple, gold and neutrals.
- Roofs: pitched roofs have a ceiling over the footprint, roofs are solid, parapets have an inner face.
- Trees were pulled out of walls (`tools/clear_clipping.py`).

Checked: `tsc`, `npm test`, `npm run build`; screenshots of the title, settings, bus, several roofs; standing on four roofs.
Not checked: online match after this pass, victory cutscene after this pass, most individual buildings.

## The Tumbling, 2026-12-14
New folder `src/titan/`. `Tumbling` is created in main.ts (`G.titan`), updated after royale, owns the camera during cutscenes and flight. `Gear` is the ODM controller (works with a `Field`: sea field in the mission, campus field after). Sky has `red` (0 to 1) uniform. Swords: `public/assets/models/blade.glb`, CC0, held via the hand bone matrix with blade axis hand-local (0,-1,.2). Edge teleport, autosave and fast-travel are blocked while `G.titan.air` or `.on`.

## Jimmy (undead865), 2026-12-15
Players see `NAME` in the world and `USER` on Instadawg, both at the top of `undead.ts`. The code still calls him Undead.
New folder `src/undead/`. `Undead` is created in main.ts (`G.undead`), updated right after the player on the same time step so both dancers stay in step, and owns the camera while `on`.
- `puffer.ts` grows the jacket from the sweater mesh of outfit 8 at load (welded, split once, pushed out into rows) and builds the hood, glasses and tripod in code. No outside assets. The hood is sized by `HOOD`, `RX`, `RY`, `RZ`; `a0` sets how much of the face shows.
- `dances.ts` holds seven original eight-beat loops, each a function from beat to pose, baked into shared clips. A new dance needs an entry in `DANCES`, in `EMOTES`, and at the end of `CLIPS` in `net/proto.ts` (the order is the wire format).
- The clip is 32 square frames on one JPEG sheet (`Post.clip`, about 600 KB), taken from the canvas with `G.ui.grab` and played with CSS steps. Only the newest Undead post is kept.

## Ragdoll, 2026-12-15
`src/ragdoll/ragdoll.ts`. `Rags` is created in main.ts as `G.rag` and updated at the end of the `!hold` block. A `Doll` is eleven capsule bodies on spherical joints, built from the current bone poses, so it starts from any animation. Collision group 64 touches terrain, buildings, props and cars only, so dolls ignore each other and the player capsule. Each frame the bodies drive the bones. When the doll settles (or after 4.5 s for NPCs and 7 s for the player) the bodies are removed and the pose blends to the idle animation over 0.7 s.
Pedestrians: `G.rag.hit(npc, velocity)`; the Npc is set to idle while down and its position follows the doll. The player: `G.rag.tumble(velocity)` or `G.rag.crash(forward, speed)`; `Player.rag` blocks input and the capsule is disabled. Triggers are in `vehicles.ts` (`small`) and `player.ts` (`bump`, fall check in `Rags.update`). Knee and elbow limits are soft corrective torques, not hard joint limits.

## Challenges, 2026-12-15
Server: `server/duel.js` (`Duels`, one per campus, created in `Campus`). One socket event `duel` with `op`: `ask`, `yes`, `no`, `msg` (`t: 'mv'` with a move number, or `t: 'sy'` with a short key and a number), `again`, `end`. Server to client: `ask`, `no`, `start` (with slot, white, a shared seed), `msg`, `end`. It validates shapes and sizes only, never chess rules. Disconnect and leave call `Duels.leave`.
Client: `src/net/duel.ts`. `Duels` is `G.duel`; `Match` is the line between two browsers, with `move`, `note`, `sync(key, number)` (a two-way barrier that returns the other side's number, or null if they left or took more than 90 seconds), `again`, `end`. `Others` has a `taken` flag so the game, and not the network, places the other player's avatar.
Chess: `Chess.online(match, other)` runs `play` at the open table `OPEN` (index 4 of `SPOTS`). Slot 1 turns the table half way. `pump()` plays queued moves once the board is `live`. Mog: `Mog.online(match, other)` builds a pseudo `Rival` and runs `battle`. Round scores use T = 0 on screen and the real value after the swap.
Test trick: a second socket from inside the page (`new G.net.sock.io.constructor(uri, { forceNew: true }).socket('/')`) acts as the other player. The dev server needs `npm run server` running for the proxy.

# Security pass, 2026-12-17

- Movement referee: `server/move.js` (`Referee`, one per `Member`, speeds per mode in `CAPS`, limits in `RULES`). Ground heights: `server/ground.js`, from `terrain.bin` and `outer.bin` (the built copy first, then `public/data`). Byte 25 of the movement packet now carries two bits: 1 is `body`, 2 is ODM gear (`gear` in `State`), which raises the speed limit.
- Every `Player.teleport`, and every `Player.carry` that moves more than 25 m, sends `tp` first (`Net.tp`). During The Tumbling (`G.titan.air`) the packet carries the gear bit. A used teleport takes the player out of a running race. The server answers a refused move with `fix` and the client teleports back (leaving any ride).
- Private campus codes are six letters (`PRIVATE_LEN`), open ones stay four. Wrong codes: 8 per address, then one per 20 seconds; 40 for the whole server, then two a second.
- One connection: 150 messages a second in all (`s.use`). New connections: 20 at once per address, then two a second. HTTP: `HTTP_RATE` and `HTTP_BURST` per address.
- Headers in `server/index.js`: CSP (`'wasm-unsafe-eval'` is needed by Rapier), `X-Frame-Options`, `frame-ancestors 'none'`, COOP, CORP, HSTS on https.
- `moveCheck: false` turns the referee off; only the race, Royale, Gubby and Rainier tests use it, because they place players by jumping.

Checked: `npm test` (32 server tests, ten of them new: speed, gear, announced teleport, race exit, roof height, hovering, removal, codes, floods, oversize, connection rate, headers, 429), `npm run build`, and the production build in the browser pane: title and play under the new CSP with no console errors, seated online, fast travel of 630 m, sprinting and skateboarding with no refused moves, and a forced 300 m jump put back by the server.
Not checked: Siddarth flights, The Tumbling arena trip (its cutscene does not advance while the browser pane is hidden, so it could not be run), ODM swinging on campus, UW Royale bus and glider, and a mog battle or chess seat with the referee on. Their caps are generous, but none was played online after this change. A slow or lossy real connection was not tried.
Before open sourcing: no keys, passwords or personal paths were found in tracked files or history. The commit author email is in the history and becomes public with it.

# Performance pass, 2026-12-17

Measured in the production build, browser pane hidden, frames stepped by hand (so frame times include CPU noise of a busy machine).
- Texture memory (`src/core/texcap.ts`): character and model textures are capped at 512 px below high quality, crowd atlases use 192 px cells (`src/npc/mass.ts`), and the campus aerial loads a 2048 copy (`photo_a2.webp`). Scene textures at the Quad: 376 MB uncapped, 222 MB on medium, before the atlas and aerial changes; the aerial alone was 89 MB at 4096.
- Download: height grids are stored predicted and byte-split by the build (`server/grid.js`, read by both game and server), every large file also gets Brotli, photos become WebP. terrain.bin 2.75 to 1.30 MB, outer.bin 1.79 to 0.79 MB, main script 2.18 to 1.63 MB, photos 8.0 to 5.4 MB on the wire. About 6.5 MB less in all.
- Spawn: Husk, Bob and Siddarth load during the loading screen, then three real frames run behind it with every waiting student shown 40 m underground, so shaders and uploads happen there. Before: first two frames 229 and 267 ms, then 292 and 144 ms four seconds in (83 shaders for Siddarth, Husk and Bob). After: the four-second hitch is gone; the first frame still varies from 64 to 301 ms (about 7 shaders and texture uploads).
- Tried and dropped: `renderer.compileAsync` over the whole scene. It built shader variants for the wrong output and for things never drawn, and one later frame waited 1.9 s for them.
Not checked: frame rate in a visible window, low quality, a real first visit with an empty cache.

# Multiplayer load, 2026-12-17

`/health` now reports `load`: snapshot time per tick (average and worst) and processor use since the last call.
Local server, bots from `tests/bots.mjs` on one computer: 22 players, tick 1.5 ms average and 2.7 ms worst, 7% of one core, 5.7 KB/s to each player. 58 players on three campuses: tick 1.5 ms, 7%. More bots from one address are refused by the new connection limit, which is intended; a real load test past that needs bots from several addresses or `MAX_PER_IP` and the connection rate raised for the test.
Other players are drawn 170 ms behind (two updates at 12 a second) and carried forward up to 200 ms when an update is late, so nothing was changed there.
Not checked: lag over a real network, two browsers watching each other's movement for smoothness, a hosted server.

# Bottom text, 2026-12-17

Every text at the bottom middle now lives in one stack, `.bstack` in `src/ui/ui.ts`: the action prompt, mission captions (`ttncap`), tips (`ttntip`), low banners and the UW Royale words. A `MutationObserver` on `#ui` moves any such element into the stack when it is added (`DOCK` sets the order, lowest first), so mission code did not change. The stack sits between the minimap and the speed readout, rises above the minimap below 1180 px wide, and moves to the right side on windows under 560 px tall. The prompt hides with the HUD.
Checked with a prompt, a two line caption, a tip and a low banner all at once at 1280x720, 860x955 and 900x500 (and 1920 by measurement): no overlaps. Not checked: the chess caption and the mog battle texts, which have their own layouts and were left alone; the dialog box (`.dlg`), which covers the bottom while open.

# Skateboarding rebuilt, 2026-12-17

The old board code is gone from `src/vehicles/vehicles.ts` (its speed, jump, spin trick and push lines) and from `ridePose` in `src/vehicles/ride.ts`. Everything for the board now lives in `src/vehicles/skate.ts`:
- `Skate` (controls): pushes are steps off the board and only the foot-on-ground part adds speed; S drags the tail; A and D carve, tighter when slow, and turn the board in the air; Space held crouches and released pops (4.3 to 6.3 m/s up); E, Q, R and Shift+E start a kickflip, heelflip, pop shove-it or 360 flip in the air; landing one under 82% through bails into the ragdoll, landing it counts a trick and shows its name.
- `skatePose` (pose): side-on hips, feet over the bolts 20 cm either side of the middle with toes across the board, knee bend from speed, carving, crouch, braking and landing, chest slightly open and head turned to the nose, arms out for balance. The push steps the back foot off on the toe side while the body turns toward travel.
- `boardTrick`: the board's own roll and spin for each trick.
- Stance is a setting (`stance`, regular or goofy). Other players get the trick number and stance in byte 25 of the movement packet (bits 2 to 4 and 5); `others.ts` uses the same pose and board code.
Checked in the production build: standing from both sides, nose and tail; pushing at the foot-on-ground moment from all four; carving, crouching, a kickflip in the air and its landing from two sides; body shapes m0, m1 and f1; goofy (right foot forward, measured). The kickflip counted as a trick and the rider stayed on.
Not checked: another player's board on a second screen; a bail in the browser; heelflip, shove-it and 360 flip on screen (same code path as the kickflip); a gamepad. The pose is built from how skating looks, not traced from footage.

# Map pass 1, 2026-12-17

East side and University Village, see `docs/MAP_CHECKLIST.md` for the list by area and `docs/map/` for before and after pictures. New facade style `sport` (`src/world/spec.ts`); `levels()` in `src/world/types.ts` keeps sports halls to one storey and lets shops have storeys up to 7.5 m before adding another. Building looks are set in `tools/looks.json` (by name, or `#id` for unnamed buildings) and written into the chunk files with `python tools/apply_looks.py`.
Not done: the rest of campus building by building (the checklist lists 121 named buildings still on automatic style), curved roofs, U Village landscaping.

# Money and levels, 2026-12-17

All numbers are in `src/game/econ.data.ts`: start money, XP per level, XP and pay per activity as [first time, repeat] pairs, shop items with price and level, and extra unlocks. `src/game/econ.ts` (`G.econ`) pays and gives XP: `reward(kind, id)` pays the first-time amount once per kind and id (kept in `G.s.firsts`) and the repeat amount after; `spend` refuses when short. Money and XP are saved with the profile (`money`, `xp`, `firsts`, `wallet` in `SaveState`) and are local to each player, not shared.
Paid now: Gubby and Rainier (money instead of followers), mog battles (win pays, a loss gives a little XP), the Lemon Loop (more for first place), chess (win, draw, loss), skateboard tricks (XP only), ducks and every named place found for the first time (XP only). The HUD shows money and the level bar under the clock, with a hover line for what the next level allows; the phone has OtterPay with balance, level, next unlocks and the last 40 payments.
Checked in the browser: a new place paid 25 XP once, rewards and a level-up banner, the HUD and OtterPay. Not checked: a real race, chess game, mog battle or mission paying out (the calls sit where the old follower and banner code was). Shop items have prices and levels but nothing sells them yet; that comes with the first shop.

# Driving, 2026-12-17

Parked cars can be driven again: walk up to one and press F ("Drive the coupe"). `src/vehicles/drive.ts` has the car: W throttle, S brake then reverse, A and D steer (less lock at speed, turning by wheelbase), Space handbrake, H horn, Shift a little more top speed. Walls stop it with a probe as wide as the car; people in the way are knocked over by the existing ragdoll ram and get up; other players are never hit. Leaving parks the car where it stopped, with a collider. Car models face -z, so the ride mesh is turned half a circle.
Shared: mode `car` (index 8 in MODES; server cap 40 m/s), with the car model and paint in bytes 14 and 15. Other players see the car at your position with your pitch and roll and no body.
Checked in the browser: entering a parked coupe, 16 m/s after 3 s, steering, braking into reverse, the chase camera and HUD. Not checked: another player watching the car, crashing into walls on screen, the joke vehicles, buying and calling owned cars (they need Jerimiah Motors and the phone).

# Campus security, 2026-12-17

`src/game/security.ts` (`G.sec`), local to each player. Four officers (Bramble, Okafor, Lindqvist, Pham) walk around within about 30 to 80 m of you; two are out when you are calm, all four once you have two stars. A `crime` event (`emit('crime', { k, x, z })`) adds a star only if an officer within 38 m has line of sight (a ray against buildings). Sent now by: knocking people over with a car, scooter, bike or board (`ram`) and taking a parked car (`steal`); throwing will send `throw`.
One star: they jog to you. Two: they sprint and more come. Three: a patrol cart drives at you and officers dive from 4.5 m. Caught (an officer within reach while you are slow, or a dive): you leave any vehicle and pay `FINE` from `econ.data.ts` (25, 75, 200), never more than you have. Lose them by staying out of sight for 7, 11 or 15 s (twice as fast in a crowd of three or more), or by changing clothes while nobody watches. Bramble is the nemesis: each catch raises their rank (`NEMESIS_RANKS`) and their lines get louder; the count is `stats.nemesis` in the save.
HUD: stars under the level bar, flashing while an officer can see you.
Checked in the browser: a seen crime gives a star and the HUD shows it, an officer jogs in and catches you, the fine and the nemesis promotion, losing them after a teleport. Not checked: the cart and the dive on screen, the crowd rule, the clothes rule, officers walking into buildings (they walk straight lines), hiding in bushes (not built). Mission break-ins as stealth are not built.

# Pick up and throw, first part, 2026-12-17

`src/game/carry.ts` (`G.carry`), local. Q next to a walking student lifts them across your shoulders (you walk at 72% speed); hold Q to charge and let go to throw along the camera (5 to 16 m/s plus lift); X sets them down. The thrown student goes into the existing ragdoll, knocks over students they pass close to while still fast, and gets up again. Each throw sends a `throw` crime, so an officer who sees it gives a star. Named characters, students sitting or at their spots, and anyone with a role cannot be lifted; other players are never in the crowd list, so they cannot be lifted either. The prompt area shows Q and X lines while it applies.
Checked in the browser: the Q prompt, lifting, the carried pose from behind, a charged throw that sent the student 17 m into the ragdoll. Not done: officers, scooters, bikes, benches and props; aiming marker; the player's arms holding the body up; anything shared with other players.

# Jobs 1 to 3 and the first shop, 2026-12-17

`src/game/jobs.ts` (`G.jobs`), local. Three "Now hiring" signs on The Ave: Rick's Drive-Thru (burger wrapper, level 1), Pagliacheese Pizza (pizza, level 2), Bungle Games QA Lab (playtester, level 3). Each needs its level and one shift of the job before it. E at the sign opens a 45 second shift (`SHIFT`); pay is base + points × rate + a tip at a good score, all in `JOBS` in `econ.data.ts`, plus job XP (80 the first time, 25 after).
- Burger: tap the layers on the ticket bottom to top (keys 1 to 8), then wrap (Space or Enter). A wrong layer bins the burger, -1.
- Pizza: the toppings on the ticket, then into the oven and out while the bar is in the green. Raw, dark or burnt is -1.
- Playtester: a tiny bouncing-ball game with one of eight bugs (through the wall, score going down, flicker, gravity up, wrong colours, spelling, too fast, stuck in the air); pick the right report from four.
Phone: new Gigs app (jobs, what each pays, what is locked and why, Map button for a waypoint) and Dawgmart (the shop, every `SHOP` item except cars; bought ids are saved in `owned`). Bought items do nothing yet; their effects come with the scooter upgrades, pets and outfits.
Checked in the browser: the sign and its prompt, a burger shift with a right and a wrong order, the shift timer keeps running, pay and XP at the end and the next job opening, a pizza pulled in the green, the playtester screen, Gigs, buying in Dawgmart. Not checked: phones and small screens for the shift screen, mouse-only play of the pizza oven.

# Errands: Husk's ball, The Mongooses, Jerimiah Motors, 2026-12-17

`src/mission/errands.ts` (`G.errands`), local. Each errand starts at a fixed spot with a floating diamond over it, and the Gigs app lists all three with a Map button. Husk and Bob themselves still roam campus as before (shared); the errands are given at the fixed spots, not by the roaming pair.
- Husk's ball (Rainier Vista, south of the fountain): a tower of crates, a blue wall to run along over a 6 m gap, planks, and two 1.35 m steps; the ball is on top. Yellow crates are checkpoints; landing back on the ground sends you to the last one. Pays once (`husk` in XP and PAY).
- The Mongooses (Red Square): pitch students (E next to one) with one of four lines; each student is bookish, sporty, arty or sleepy (from their name) and the prompt says which. Right line: they switch to Mongoose blue and gold. Five recruits: ten members in Mongoose gear jog in and hold the first meeting around the table for 45 s.
- Jerimiah Motors (Jerimiah waits on The Ave at 45th; the lot is on Brooklyn): a fenced lot with a gate, a loose board at the back (south-east corner) and a guard who walks a loop and throws you out if he sees you inside. Unlock at the booth to open the gate, drive the gold car to Jerimiah; he and his girlfriend get in and drive off. The booth then sells the `SHOP` cars; a bought car is parked in the lot, marked as yours (no crime to drive it), and the new Garage app calls it next to you.
- `G.veh.park()` / `unpark()` were added for this; a car's owner (`own`) stays with it when you park it again.
Checked in the browser: each hop of the course with scripted input (the wall run lands on the next crate, the ball pays), the checkpoint return, a full recruiting run with five pitches and the meeting on screen, the Jerimiah talk, the guard throwing you out, unlocking, the gold car (no star for taking it), the hand-over and drive-off, buying a car and calling it with Garage. Not checked: the course played by hand with a keyboard, the guard's view through the fence (he sees through it; it is a chain-link fence), how the lot fence sits on parked cars that were already on that block.

# Buses, 2026-12-17

`src/vehicles/transit.ts` (`G.transit`). Dawg Metro route 45: two buses loop the U District (Brooklyn north, NE 45th east, 15th Ave south, NE 42nd west) on the right-hand lane, with four stops and shelters: Brooklyn & 43rd, The Ave & 45th, 15th & Campus Parkway, The Ave & 42nd. 12 s at each stop, 9 m/s between, easing in and out; a lap takes about 3 minutes.
Shared without server state: each bus's place is a function of the clock (the server's clock online), so every player sees the same bus in the same place. A rider sends mode `transit` (new, last in `MODES`; the server's `CAPS` got a matching entry) with the bus number and seat in the bytes cars use; others put them back on their own copy of the bus, so riders sit still on the bus instead of sliding behind it.
On board: E at the front door while the bus waits. Walk the aisle (and the space by the doors), E by a seat to sit, E by either door at a stop to get off. The camera pulls in to 2.2 m. The interior has seats, poles, lights, a cab with a wheel and glass all round; each bus is about 20 draw calls (merged per material).
Checked in the browser: buses on the route and on the right side of the street, a shelter on the curb, boarding, sitting, the view from inside, riding to the next stop and getting off on the curb, and the remote-rider math (a local point goes out and comes back to the same seat within 1 cm). Not checked: two real players on one bus, light rail (not built), buses meeting traffic (they drive through it).

# Time trials, 2026-12-17

`src/game/trials.ts` (`G.trials`), local. Four point-to-point courses on real streets, each with a start banner and a finish banner: The Ave Sprint (NE 50th to NE 41st), Stevens Way to Rainier Vista, U Village Dash (NE 45th then 25th Ave north), Husky Stadium Run (Montlake Blvd). Ride up to the start on anything with wheels and press E. Each vehicle kind keeps its own best time.
- Gates every 30 m (the next two show as rings), boost pads every 140 m, off course for 5 s ends the run.
- Your best run is saved as a ghost (x, z, yaw every 0.1 s, in `trials` in the save) and rides next to you as a see-through copy of your vehicle.
- On a scooter two rivals ride with you: Brenda "Full Send" Okoye (a bit faster than the gold time, fights back when passed) and Gary the Careful (slower). They talk at the start, when passed and at the finish. Gold time is the course length at 12.5 m/s.
- Pays race XP and money (win if you beat both rivals, or the gold time on other vehicles). Gigs lists each course with your best times and a Map button; the top five times per course are kept.
The shared Lemon Loop race (race.ts, server/race.js) is unchanged and is still the multiplayer race. (Item boxes, jumps, shortcuts, the shared leaderboard and shared street races were built later, see the end of this file.)
Checked in the browser: start prompt on a scooter, countdown, a full Ave run with scripted steering (51.7 s, won, best time and ghost saved), the rivals riding with poses, the ring, a boost pad and the HUD on screen.

# Mog battles: eight rounds, two new rivals, 2026-12-17

`src/mog/mog.ts`, `src/mog/cast.ts`, `src/mog/stage.ts`. Each battle now picks three different rounds out of eight (`ROUNDS` in cast.ts), so battles differ. Between two real players the pick comes from the match seed, so both play the same rounds; scores are still exchanged with `sync` after each round as before. A rival's `fav` rounds come up three times as often against them.
New rounds: Pose-off (arrows slide in; hit left, right or jump as each reaches the middle, and the character strikes a dance pose), Rhythm flex (left and right flexes on the beat, ring shows which), Staring contest (hold jump to keep your eyes open; itches ask for a tap of an arrow without letting go), Outfit showdown (three quick picks; the crowd shouts what it wants), Walk-up entrance (five strides, press as the needle crosses the gold). Computer rivals score their usual average on new rounds.
New rivals between Brock and Professor Thorne: DJ Lumen (dances in place, likes the flex and pose rounds) and Marisol Vega (fashion major, likes the outfit and entrance rounds).
Checked in the browser: all five new rounds played start to finish with random key presses and appear on the results card; both new rivals stand in Red Square. Not checked: a match between two real players with the new rounds, the new rivals' dialogue in full.

# U District neighbors, 2026-12-17

`src/game/neighbors.ts` (`G.hood`), local. Four unhoused neighbors live on The Ave between NE 42nd and 45th, each with a name, a personality, a backpack and bedroll, idle lines and a two-step story: Earl Whitaker (veteran, crossword in pen: teriyaki plate, then a wool blanket), Dolores Pham (retired teacher: find her cat Pickles near the bus stop at the Ave and 45th, then a plate for both of them), Ray Castillo (street musician: a guitar string, then a coffee), Kim Osei (line cook between kitchens: a coffee, then a hiring flyer from Pagliacheese; afterwards she works there). Helping is optional, pays the small `help` reward once per step, and the jokes are never at their expense.
Four window counters on The Ave sell what they need (Teri-Yaki Shack, Bean There Coffee, Strum & Drang Music, Goodwill Hunting Thrift). Items go in `bag` in the save; story steps are `stats['n:<id>']`.
They are not crowd members, so they cannot be knocked over, picked up, thrown or run over.
Checked in the browser: buying a plate ($6) and giving it to Earl (step advances, dialogue shows the next ask), picking up Pickles, Pickles following, giving her back to Dolores. Not checked: Ray's and Kim's stories end to end, Kim moving to the pizza place.

# Thief geese, seagulls and the goose debt, 2026-12-17

`src/game/thieves.ts` (`G.thieves`), local. `src/npc/geese.ts` gained `Goose.ctl` (a `Steer`): when set, the goose goes where another module says instead of its own mood logic.
- Odds (2026-12-18): a visit to a flock ends in a charge 5% of the time and a robbery 3% of the time, decided at most once a minute per player and flock, the same on every screen. While you owe The Goosefather, robberies still follow his own timer, and a goose uprising still makes every flock charge. Wet Red Square trips you 5% of the time per crossing, and once a minute if you stay.
- On foot with at least $20, a goose within 7 m may rob you (10% of your money, at most $25) and runs; sprinting (6.6 m/s) beats it (5.4 m/s). It stops at the end of its run, or after 20 s wherever it got to, and waits with a map marker. Touch it to get all of it back plus a little XP.
- Seagulls swoop in when no goose is near (8%, at most $15) and sit on a roof or ledge 4 to 25 m up within 35 m. Reach them (wall runs, climbing) or throw them a teriyaki plate from the U District stall within 45 m: either way the money comes back.
- The Goosefather (bigger goose in a hat on the lawn west of the HUB flock) charges $50 the first time you talk to him, for walking on his lawn, and lends $100 for $120 later. Interest is 20% for each game day. While you owe him, robberies come every 90 to 150 s and each chase moves through street, water, hideout (a crate pile under a tarp) and finally the boss himself (twice the take, faster). Pay him off by talking to him.
- Water getaways only happen where there is lake within 140 m (the Union Bay flock); elsewhere that chase runs as a street chase. A goose on the water paddles back to shore after 25 s.
Checked in the browser: street robbery, the goose stopping, catching it (money back), talking to The Goosefather (debt 50), the boss chase with the hat, a seagull swoop, perch, food bribe and money back, the water chase at Union Bay falling back to waiting when blocked. Not checked: a goose actually swimming (the test goose got stuck on the shore path), interest over a game day.

# Jobs 4 to 9, 2026-12-17

`src/game/jobs2.ts` (minigames) and `JOBS` in `econ.data.ts`, local. Signs on The Ave north of NE 45th, alternating sides, each 60 m apart, level 4 to 9 in order:
- Professional line stander (Queue Pros Inc.): block cutters with A or D, press Space before you doze off.
- Goose negotiator (Honk & Partners Mediation): repeat the goose's short and long honks (1 and 2); demands grow longer.
- Mascot stunt double (Dubs Stunt Department): side-scrolling run across the field, Space to jump band gear.
- Parking enforcement (Campus Parking Fines Division): ticket the red meters as cars pass the line, leave the green ones; everyone hates you.
- Dentist for a Colossal Giant (Titan Smiles Dental): click cavities before teeth fall out; hands off while the jaw closes.
- Pizza delivery to space (Pagliacheese Orbital): steer the rocket around asteroids; every 6 s survived is a delivery. This is a 2D minigame in the shift screen; it does not use the space scene from the chess film (not done).
Checked in the browser: all six open, draw and take input without errors; a shift ends and pays. Not checked: each game's balance over a whole shift with a human player.

# Pet store, 2026-12-17

`src/game/pets.ts` (`G.pets`), local. Pets ’R’ Ours is a window counter on the west sidewalk of The Ave just north of NE 45th, with a pen beside it holding a husky puppy and an orange cat. E at the counter: adopt Biscuit (husky puppy, $300), Mittens (orange cat, $150) or Regret (a goose, $90, regrets nothing). One pet at a time; saved as `pet` in the save.
The pet walks at your side, catches up when left behind and teleports to you after 40 m or while you ride something. E near it practices a trick (about half the tries teach a new one) or does a known one: the puppy sits, shakes, rolls over and plays dead; the cat sits, ignores you or knocks something off a ledge; the goose honks, chases a nearby student (they ragdoll) or stares. The pet goose is a borrowed flock goose steered through `Goose.ctl`.
Also renamed two national chains on The Ave signs that had slipped through: Raising Kale's and uBrokeItFixIt (`src/world/avedata.ts`).
Checked in the browser: the counter, sign and pen with animals; adopting (dialogue), the goose and the puppy following on a walk, tricks being learned and played. Not checked: the cat pet on a walk, a saved pet coming back after reload.

# Extras: brag posts, statue, chaos events, 2026-12-17

`src/game/extras.ts` (`G.extras`).
- Instadawg brag posts (local): a new personal best posts to your feed and adds followers. Kinds: longest throw of a carried student (measured from where you threw them to the farthest point they flew, from 6 m) and fastest bump in a car or on a bike or scooter (from 8 mph). Cars in this game do not flip, so "longest car flip" from the spec is not possible; the bump replaces it.
- Statue (local): a plinth on the Quad by the Goosefather's lawn. $20,000 buys a bronze statue of your character in its current look; saved as `stats.statue` and rebuilt on load.
- Chaos events (shared through the server clock, no server code): every 15 minutes of server time a slot may hold an event (3 in 5 do) that runs for the first 150 s. Everyone online sees the same event at the same time with pickups in the same places; each player collects their own. Goose uprising (`G.geese.riot`: flocks take offence from three times as far and chase further), free food on Red Square (12 plates, each a teriyaki plate in your bag, handy for seagulls), cherry blossom rush on the Quad (24 glowing blossoms, $2 each). `G.extras.force = 'goose' | 'food' | 'blossom'` runs one now for testing; set it back to null.
(Co-op pizza and shared car races were built later, see the end of this file.)
Checked in the browser: a brag post with followers, all three events starting and ending, collecting a blossom and a plate, the riot flag on and off, buying the statue, the statue coming back after a reload.

# Frame time after the money, jobs and mayhem update, 2026-12-17

Same machine and method as "Last measurements" (production build, 1920x1080, medium, automatic resolution off, every frame waited out with `gl.finish`, average / 95th percentile in ms over 60 frames, camera yaw 0). Before = the "After" column there, measured before this update.

| Place | Before | Now |
|---|---|---|
| Red Square | 24.9 / 26.3 | 26.2 / 33.4 |
| Quad | 29.8 / 31.3 | 24.5 / 29.5 |
| The Ave, day | 30.0 / 31.0 | 22.7 / 31.9 |
| The Ave, night | 29.5 / 30.9 | 24.1 / 28.8 |
| Fountain | 28.2 / 33.7 | 27.2 / 37.6 |

No place got clearly slower on average. Red Square (two more mog rivals) is about 1 ms slower; the 95th percentiles are higher everywhere, which looks like noise from a busy machine and the browser pane being scaled, not a steady cost. The camera direction was not matched to the earlier run, so small differences mean little. Not checked: a visible full-screen window, low quality.

# Two players, 2026-12-17

Two tabs of the production build, both on Play (online, two player ids). One boarded bus 0 and stood by the front door; the other saw them in mode `transit` on car 0, drawn 2.4 m from the bus centre, inside it. Both tabs computed the same bus position from the shared clock (-483.9, -200.0) at the same moment. A hidden tab stops drawing, so its bus freezes until it is shown again; the position catches up from the clock.
Not checked with two players: a mog battle using the new rounds, chaos events seen in both at once (they come from the same clock and slot number, so they should match), a remote player sitting on the bus.

## Audit and rework (2026-12-18)

Nothing here is committed.

**Build.** `npm run build` now runs `tools/build.mjs`: it builds into `dist-next` and then copies that over `dist`, `index.html` last, and keeps old hashed files for 7 days. A running server never serves half a build and open tabs do not break. `--stage` and `--publish` do the two halves. The server has to be restarted when files in `server/` changed.

**Found and fixed in the last pass:**

- Hydraulics lifted a car 13 cm. A hop is now a real jump (about 45 cm).
- Thief geese ran into walls and stopped halfway. They now choose an open run, go round what is in the way, and do not rob you where there is no way out. `tools/dev/thief.js`: 9 of 10 flocks reached their spot; the tenth was tried before its piece of map had loaded.
- Street races: a red light could block the whole Ave, security could pull you out of the car, and one crash ended the run. The course is closed to traffic, security waits, and a crash only costs speed (`G.rag.racing`). All four street races were driven to the finish by `tools/dev/kart.js`.
- A piece of map whose download failed was never asked for again and left a hole. It is retried after 2 seconds. Tested with a proxy that dropped 70 files: none missing afterwards.
- A page whose code never arrives now says so after 12 seconds instead of staying black.
- Students no longer sit down inside plinths, stalls or benches.
- Pay slips show $1.50 a point instead of $2.

**Looked at:** Dawgmart and Garage (buying, level locks, respray, calling a car), the statue bought and raised, the goose hideout, crow raid, dog tricks, seagull on a roof, food tables, blossoms, the mascot shift with real clicks and keys to the pay slip, and as seen by a second player: hoodie, hat, foam finger, pet and the couch being driven. Two tabs raced the Ave Sprint online to a result, pay and the campus leaderboard.

**Second pass, same day.** All seven single-player shifts played with key events from Start to the pay slip, plus Another shift and Escape. Gamepads did nothing in those shifts; they work now (A is Space, stick or d-pad is WASD, d-pad picks the answer at the QA lab), tested with a simulated pad there and in the kitchen. Two players lifting the same thing at once both got one; the server now gives it to the first. A race cannot be joined once it has started, by design.

**Not checked:** a real gamepad, phones (the campus has no touch controls, so the game needs a keyboard or a gamepad), and sounds by ear; drift and boost upgrades; scooter respray for other players; Bob's table; officers' cart; Mongoose members on campus.

Shared with other players through the look (`Look.wear`): clothes, scooter paint, trails, pet kind. Local: pet names and tricks, tuning, horns, the statue.

### Frame time (2026-12-18)

Same day, same machine, same browser tab at 1920x1080, medium, development server, `tools/dev/perf.js`. Before = the last commit (67d6960). Average ms per frame, one run each, so differences of 2 or 3 ms are within the noise. The machine was slower that day than on 2026-12-17; only compare the columns with each other.

| Place | Before the update | Update, as first measured | Update, small things skipped |
|---|---|---|---|
| Red Square | 35.1 | 44.9 | 38.7 |
| Quad | 43.9 | 47.9 | 45.1 |
| The Ave, day | 51.8 | 54.7 | 56.9 |
| The Ave, night | 48.6 | 57.1 | 52.3 |
| Fountain | 37.3 | 55.6 | 37.1 |

The cost was draw calls, not game code: neighbors, shop pets and dealers were drawn from anywhere on campus. `src/core/small.ts` now skips people and animals that are under about 12 pixels tall. The Ave is still about 4 to 5 ms slower than before the update, mostly from the shopfronts and the people who stand there. `tools/dev/calls.js` lists draw calls by owner, `split()` in `perf.js` the time per system. Not measured: low quality, a full-screen window.

### Football (2026-12-18)

Shared. `server/football.js` runs the match (30 ticks, snapshots to players and spectators); alone, the browser runs the same class. `src/game/foot.ts` directs, `football/stands.ts` is the crowd, `kit.ts` the uniforms, `field.ts` the lines and routes, `hud.ts` the screens. Pay is `FOOT_PAY`. `tests/football.mjs` plays whole matches with bots for 1, 4 and 11 people.

Checked: lobby and votes with two players, opening film by day and night, play calls, runs, passes, sacks, kicks, touchdown film and replay, defence, ending and pay, spectators, arriving late, leaving. Two real tabs: no position jumps, ping 94 to 153 ms, same score on both. A live play costs 23 ms a frame on the development machine. UW wins 63 % of matches with one person and 80 % with 4 or 11; a match takes about 8 minutes.

Also seen: punts by both teams, the second half, overtime and the ending after it. Not checked on screen: a bench with more than 11 people, a dropped connection (both covered by tests).

### Kitchens (2026-12-18)

Shared, 1 to 4 cooks. `server/kitchen.js` has the two layouts, the recipes and the orders; `src/game/kitchen/` draws it. Enter at Rick's on The Ave (burgers) or the pizza place. `tests/kitchen.mjs` proves every station can be reached and shifts can be won.

Checked: a whole shift alone (57 points, goal 24) and with two tabs (64, goal 40), both paid; joining late. Four cooks and a dropped connection are covered by tests, not by real browsers. Not checked: touch.

### Storefronts (2026-12-18)

`src/game/front/` builds nine real shopfronts for the job places: doors, glass with a photographed room behind it, signs, awnings, lights at night. Checked: all nine by day and at night, every door's prompt, walking into each front at seven places (nobody gets through), frame time (about 1 ms more). Not checked: low quality.

### Street races, pizza run, carrying (2026-12-18)

Shared. `server/race.js` with `courses.js` runs the loop and the four street races, `server/pizza.js` the deliveries, `server/toss.js` carried and thrown things. Not checked: a friend on the pizza car's roof in two tabs (the server side is tested).

### Bus stops and buses (2026-12-18)

- The 114 shelters from the map data were aimed at the nearest footpath, so 92 faced the wrong way and 42 stood in the road. `tools/face_stops.py` turns each one to its street and stands it behind the kerb; `tools/process.py` now aims them at streets too. Run it after `clear_overlaps.py`; `--check` only reports. Two have no clear spot (-473, -959 and -944, -371): they face the street but stay where they were.
- Route 45 (shared, from the clock) used to wait 2.3 m from the middle of the street. It now drives in the kerb lane and waits with its front door at the pole. Two of its stops moved to where the map has stops (The Ave & 45th, 15th & 43rd), and Brooklyn & 43rd moved off the crosswalk. Its shelters are solid now.
- City buses in ordinary traffic (local) never stopped. They now pull over at every shelter on their side for 8 seconds. Near ones use the Dawg Metro model with a driver and working doors (`src/vehicles/citybus.ts`); they say “Drop off only” because only the 45 takes riders.

Checked in the browser: the 45 at all four stops, city buses stopping and leaving on The Ave. Not checked: every one of the other 112 shelters by eye, frame time with three city buses near.

### Barbershop on the Quad (2026-12-18)

Shared. `server/barber.js` keeps six chairs and the hair on each head; it runs on the server online and in the browser alone. `src/game/barber.ts` is the game, `barbershop.ts` the scenery, `src/npc/cut.ts` the hair, `cuts.ts` the orders and scoring.

Checked: cutting a student alone (match, pay, tip), the house barber with a menu order and a typed order (cut, payment, saved look), two tabs on one campus (one player cuts another, both see it, the result is saved, no money moves; a student taking the chair first), server and unit tests.

Not checked: the hair tonic, dropping the connection mid-cut on screen, small phones, gamepad, the lamps at night, frame time at the shop.
