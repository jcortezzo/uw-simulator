# Skateboard: grinds, grabs, manuals and a score

*Draft for the "Idea" form on TheAgencyMGE/uw-simulator. Not posted.*

## What is the idea?

Make the skateboard something you can spend an afternoon on, with controls like the classic console skating games. One key flips the board, one grabs it, one grinds, and the direction you hold picks the trick.

- 24 flips, 16 grabs, 13 grinds and slides, manuals, spins, wall rides, reverts and 6 special tricks.
- You can grind the handrails, low walls, benches, picnic tables, kerbs and bridge sides that are already on campus, plus the library terrace and the rim of the fountain.
- Tricks link into a run. Rolling away banks the points, falling loses them. A special meter unlocks the biggest tricks.
- Other players see all of it.

What would change for people who skate today:

- On the keyboard every old key still works: `E`, `Shift` `E`, `Q` and `R` do the same four flips, `↑` still opens the phone and `E` still talks to people. The new tricks are on the arrow keys, so there are two ways to do some of them.
- On a controller there are no spare buttons. While the board rolls, X flips, B grabs, Y grinds and LB and RB spin. Stop to get off, pause, take a photo, talk or open the phone.
- One tap of `W` keeps the board rolling at about 20 mph until you brake. Holding `Space` goes faster, and so does swinging `A` and `D` in rhythm. `Shift` is not needed any more.
- `Space` jumps when you let go, no longer by itself after a third of a second.
- In the air `A` and `D` spin you instead of steering, and a full ollie goes about a foot higher.
- Every key can be changed in Settings.
- After a fall the board comes back by itself.

Under the hood: the trick number in the movement packet uses two spare bits, so the packet stays 28 bytes and the server does not change. No new models, sounds or packages. Nothing outside skateboarding changes, apart from a new Skateboard page in Settings.

## Why would it be fun?

`F` already gives everyone a board, and campus is full of stairs, rails and benches, but there is nothing to do on them yet. This gives people something to do together between missions, and a score to beat.

## Would you like to build it?

Yes. I have a working version on a branch. The type check and the tests pass, and I tried it in two tabs.

Two questions before I open a pull request:

1. Is it fine that most controller buttons do tricks while the board rolls, so that you have to stop to get off or pause?
2. One pull request, or tricks first and grinding second?

## Content rules

- [x] It does not target real people, use real logos, or include gore. See CONTRIBUTING.md.
