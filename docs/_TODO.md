# To do

A living list of what's next for the game, in the spirit of the classic real-time space 4X games (such as
_Imperium Galactica II_). Inspiration from the genre only: every name, rule, layout and visual stays original
(see AGENTS.md).

Keep it current: update it whenever something is decided, built or dropped.

- **New ideas** go in under their topic. Until marked otherwise, an entry is an idea, not a decision.
- **Decided** entries say so in their heading.
- **Built** work leaves this file: its rules go into AGENTS.md (and a plan in `docs/` if it was big). Anything left
  over stays here as a smaller entry.
- **Suggested order** below is the next few steps, reordered as priorities change.

## Suggested order

1. Play games with Free flight on (the prototype: a new-game option) and decide the movement model: keep it as an
   option, make it the default, or go further (real distances everywhere).

Decide the movement model before building more on distances counted in lanes.

## Map and movement

### Precise movement instead of hyperlanes

Fleets fly anywhere, in straight lines, at real distances.

- **Cost:** very large. Lanes are under most rules, not just the map: speeds (lanes per day), A\*
  routes, interception at systems, lane battles, sensor ranges, guard range, pirate raid range, AI threat
  range, mutiny distance, the "shared border" attitude factor, secession targets, the AI's scouting,
  targets and retreats, and every campaign mission ("two lanes out"). All of that needs rewriting and
  rebalancing.
- **Online play:** still possible, as long as positions are whole numbers (fixed-point), so every device
  computes the same thing.
- **Middle ground: free flight with lanes as fast routes.** Fleets can fly anywhere at base speed and
  about 3× faster on a lane. Ranges become distances, while lanes stay worth holding as trade and
  invasion routes. Most of the feel for perhaps a third of the work.
- Either way, a new-game option first, so the campaign keeps working on lanes.
- **Built: the prototype** of the middle ground (Free flight, see AGENTS.md: jumps up to about 2 lanes, 3× slower than
  lanes). Still lane-based: sensor, guard, raid and AI threat ranges, mutiny distance, the "shared border" attitude
  factor, secession targets, the AI's own planning (it gets jumps only through its routes), and the campaign. To
  check: `npm run simulate -- --free-flight` against without.

### Sensor ranges as real distances

The drawing is built: a glow around each colony and fleet, as wide as its sensor range in lanes turned into
distance, and uncharted space dimmed (see AGENTS.md, Fog of war). What remains is a rule change, tied to the
movement model:

- Sight as a real radius around each colony and fleet, in place of lanes counted, so the circle drawn is
  exactly what it sees.
- Research widening it in several steps (today Long-Range Sensors adds one lane; later a chain in the
  Expansion branch, or a sensor tier of its own), so the circle grows visibly.

### Map feel

- Nebulae (slower movement, sensors blind) and asteroid fields: terrain that matters with free flight.
- Zoom levels: close in, planets and fleet icons; far out, territory shaded in empire colours.

## Colonies

- A drawn colony view: the surface grid as a skyline or angled tiles with building art, in place of
  coloured squares.
- A tax rate per colony, trading morale for income: a lever for the player, and a use for big treasuries.
- Several planets per system (the data model already allows it: `StarSystem.planetIds`).

## Campaign

### Every planet type in the missions (decided: wanted eventually)

Volcanic, toxic, verdant and crystal worlds appear only in new custom and online games (`GameOptions.newWorlds`),
so the 25 missions keep the galaxies they were built and tuned on. Eventually all planet types should be in the
campaign too. That needs, mission by mission:

- **Setups:** they pick planets by type ("ice and ocean next door, desert and barren two and three lanes out"), so
  with new worlds mixed in, check that what each setup expects is still there, or place it on purpose.
- **Texts:** briefings, hints and story beats that describe worlds must still match the galaxy.
- **Re-tuning:** difficulty was checked against the current galaxies (several missions note how they are won or
  lost on each difficulty), and the Brood's missions are about desert and barren worlds, of which there would be
  fewer. Each mission needs re-checking, and tuning where it moved.
- **Tests:** a test per mission that its setup still finds what it needs with new worlds on, and AI runs that it
  stays winnable.

Natural first steps: toxic worlds in the Choir's missions (only the Choir live there) and volcanic and crystal ones in
the Lithari's, perhaps a crystal world placed as a mission's prize.

## Military

- Ship fitting: hulls plus weapons, shields and engines unlocked by research. A big change from "no ship
  designer", but central to the genre.
- Ground units by type (tanks, artillery, fighters): roadmap item 3.
- Officers who command fleets and govern colonies: a commented-out roadmap idea.
- 2D battles: asteroid cover, retreat routes.

## Interface

- A bottom strip of orders for the selected fleet or planet, in place of panels floating over the map.
- An advisor's daily report: idle shipyards, unstaffed buildings, threats.
