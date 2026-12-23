# Changelog

Notable changes to UW Simulator. Versions follow [Semantic Versioning](https://semver.org).

## [Unreleased]

### Buildings

- Rebuilt exteriors: 105 entries in `src/world/facades.ts`, each set by eye from photos of the real building, with modelled buttresses, gables, cornices, portals, oriels and balustrades.
- Houses and small apartment buildings have pitched roofs, porches and dormers of their own.
- Suzzallo Library can be entered: the porch and lobby, the study rooms with the espresso bar, the Grand Staircase, the Reading Room, and all five floors of the 1963 wing.

### Graphics

- New sky, clouds, sun shafts, wall and ground materials, and trees.
- Baked light inside the library, for daylight and lamps separately.
- Walls no longer go through a hidden geometry shader on Windows, which cost about 15 ms a frame on integrated graphics.

### Skateboard

- Flips, grabs, grinds, manuals, spins, wall rides, reverts, pumping and six special tricks, with a score for tricks linked into one run. The [guidebook](docs/GUIDEBOOK.md#skateboard) has them all, and so does Settings.
- Keyboard: every key does what it did, `E`, `Shift` `E`, `Q` and `R` in the air included. The new tricks are on the arrow keys, `1`, `3` and `C`.
- Controller: X, B, Y, LB, RB, LT, RT and the D-pad belong to the board while it rolls. Stop to get off, pause, take a photo, talk or open the phone. X still flips, now with a direction for a different flip, so the 360 flip moved from the left stick button to a direction.
- One tap of `W` keeps the board rolling at the speed that used to need `Shift`. Holding `Space` rolls faster, and the jump comes when you let go, no longer by itself. In the air `A` and `D` spin the rider instead of steering.
- After a fall the board comes back by itself.

## [1.0.0] - 2026-12-18

The first open source release.

### The campus

- Central and north campus, the U District, University Village and Husky Stadium, built from open map data and lidar.
- Day and night, weather, crowds, traffic, two city buses and geese.

### Multiplayer

- Public and private campuses for up to 24 people, invite links, a waiting line and movement checks on the server.
- Solo play with the same rules, no server needed.

### Things to do

- Skateboards, scooters, bikes, cars, wall runs and ragdolls.
- Nine jobs, two co-op kitchens, a barbershop and pizza runs.
- The Lemon Loop, four street races and time trials.
- Football at Husky Stadium for up to 11 people.
- Chess and mog battles, against the locals or other players.
- The Tumbling, Rainier Erupts, Gubby's 20 Cups, three errands and four neighbors.
- Money, 20 levels, a shop, pets, campus security and surprise events.

### Not open yet

- UW Royale is greyed out on the title screen.
- Proximity voice is off by default.

[1.0.0]: https://github.com/TheAgencyMGE/uw-simulator/releases/tag/v1.0.0
