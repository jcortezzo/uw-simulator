# Skateboard: grinds, grabs, manuals and a score

*Text for the pull request. Not posted. Fill in the two places marked TODO, then delete this line and the title above.*

## What changed and why

`F` already gives everyone a board, and campus is full of stairs, rails and benches, but there is nothing to do on them yet. This gives the skateboard tricks, grinding and a score, with controls like the classic console skating games: one key flips the board, one grabs it, one grinds, and the direction you hold picks the trick.

TODO: main trailer here, then the alternate, then the slow-mo cut, each with its credit (see `pr-trailers.md`).

- 24 flips, 16 grabs, 13 grinds and slides, manuals, spins, wall rides, reverts, pumping and 6 special tricks.
- Handrails, low walls, benches, picnic tables, kerbs and bridge sides can be ground, and so can the library terrace and the rim of the fountain.
- Tricks link into a run. Rolling away banks the points, falling loses them.
- Other players see all of it. The movement packet stays 28 bytes and the server does not change.
- No new models, sounds or packages.

### What is different for people who already skate

**Keyboard: every old key still works.** The new controls are extra, so many tricks can be done in two ways.

| Keys | Before | Now |
|---|---|---|
| `E`, `Shift` `E`, `Q`, `R` in the air | Kickflip, 360 flip, heelflip, pop shove-it | The same, whatever direction you hold |
| `←` in the air | Nothing | Flip. The direction you hold picks which one, and tapping again makes it bigger |
| `→` in the air | Nothing | Grab, with a direction for a different one |
| `↑` | Phone | Phone on the ground, grind or wall ride in the air and in the middle of a run |
| `E`, `Q` on the ground | Talk, pick up or use an item | The same |
| `W` | Hold to push, with `Shift` to go faster | One tap keeps the board rolling at the old `Shift` speed. Holding it works too |
| `S` | Brake | The same. Once stopped, the board waits for `W` |
| `A` `D` on the ground | Carve | The same. In rhythm they pump for speed |
| `A` `D` in the air | Turn the board and its path | Spin the rider. The path stays straight until you land. A jump with only the old flips can still land any way round |
| `Space` | Hold to crouch. Jumps when let go, or by itself after 0.3 seconds | Hold to crouch and go faster. Jumps when let go |
| `W` `S` or `S` `W` quickly | Nothing | Manual, nose manual |
| `1` `3` | Nothing | Spin while holding another direction |
| `C`, `↓` | Nothing | Revert, nollie |

**Controller: the buttons do tricks for as long as the board rolls.** There are no spare buttons, so this is a real change. Stop, and everything is where it was.

| Button | Before | Now, while the board rolls |
|---|---|---|
| Left stick | Hold forward to push | One push keeps the board rolling. In the air it picks the trick. Up and down quickly is a manual |
| A | Crouch. Jumps when let go, or by itself after 0.3 seconds | Crouch and go faster. Jumps when let go |
| X | Kickflip in the air, talk on the ground | Flips. A kickflip with the stick in the middle, others with a direction |
| X with the left stick pressed in | 360 flip | Moved: stick down and left, X twice |
| B | Pause | Grab |
| Y | Get off | Grind or wall ride |
| LB, RB | Photo, nothing | Spin. In a race LB still uses an item |
| LT, RT | Nothing | Nollie, revert |
| D-pad | Phone, emotes | Steers, like the stick |
| View, right stick | Map, camera | The same |

**Both.** A full ollie goes about a foot higher. A plain jump can land any way round, as before. After any of the new tricks, landing sideways is a fall, and so are a grab held too long and a flip that was not finished. After a fall the board comes back by itself. The first time on a board a tip explains the keys, and Settings has a new Skateboard page with the trick list and the keys, which can all be changed.

Nothing outside skateboarding changes, apart from that Settings page.

## How I tested it

- `npm run check` and `npm test`. On Windows with Node 24, `tests/server.mjs` passes all its checks and then Node crashes while closing (`UV_HANDLE_CLOSING`). The version before does the same, so it is not from this change.
- Side by side with the version before, with the same key presses in both: the four old flips, 150 random rides in the old style, phone, talking, items, map, photo, pause and getting off while rolling, items in a race. Same flips, no extra falls.
- Walking, sprinting, jumping, wall running, scooter, bike and car move exactly as before.
- In two tabs: grinds, flips, grabs, manuals, backflips and wall rides as the other player sees them.
- Every trick with the real keys, and random keys for 5 minutes in three places.
- TODO: say which controller you played it with. The scripts only used a simulated Xbox one.

## Checklist

- [x] `npm run check` and `npm test` pass
- [x] I tried it in the game, in two tabs if other players can see it
- [x] It follows the content rules in CONTRIBUTING.md
- [x] New models, sounds or images have their source, author and license recorded (there are none)
- [x] No secrets or personal details

🤖 Generated with [Claude Code](https://claude.com/claude-code)
