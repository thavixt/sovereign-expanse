# Ideas

Notes on where the game could go, in the spirit of the classic real-time space 4X games (such as
_Imperium Galactica II_). Inspiration from the genre only: every name, rule, layout and visual stays
original (see AGENTS.md). Nothing here is decided or built; when an idea is taken up, it gets a plan in
`docs/` and leaves this file.

## Suggested order

1. Sensor ranges drawn on the map, fog beyond them (medium; drawing first, no rule changes).
2. Visible traffic and planet spheres (medium; visuals only).
3. A prototype of free flight with lanes as fast routes, as a new-game option.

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

### Sensor ranges you can see, fog beyond

- A soft circle of sight around each colony and fleet. Outside their union the map is dimmed, and charted
  space keeps a faint remembered look.
- Fills the empty black of the map and shows what Scouts are for.
- Research widens the circle around colonies (and ships), so the drawn range grows visibly. Today Long-Range
  Sensors already adds a lane to every range (`modifiersOf`); later, several upgrades in a row, each
  widening it further (a chain in the Expansion branch, or a sensor tier of its own).
- Can be drawn first with today's lane ranges turned into radii. Making sight a real radius is a rule
  change, tied to the movement model.

### Map feel

- Planets drawn as small shaded spheres by type.
- Nebulae (slower movement, sensors blind) and asteroid fields: terrain that matters with free flight.
- Visible traffic: freighters between your colonies and trade partners, ships leaving shipyards. No rule
  changes.
- Zoom levels: close in, planets and fleet icons; far out, territory shaded in empire colours.

## Colonies

- A drawn colony view: the surface grid as a skyline or angled tiles with building art, in place of
  coloured squares.
- A tax rate per colony, trading morale for income: a lever for the player, and a use for big treasuries.
- Several planets per system (the data model already allows it: `StarSystem.planetIds`).

## Military

- Ship fitting: hulls plus weapons, shields and engines unlocked by research. A big change from "no ship
  designer", but central to the genre.
- Ground units by type (tanks, artillery, fighters): roadmap item 3.
- Officers who command fleets and govern colonies: a commented-out roadmap idea.
- 2D battles: asteroid cover, retreat routes.

## Interface

- A bottom strip of orders for the selected fleet or planet, in place of panels floating over the map.
- An advisor's daily report: idle shipyards, unstaffed buildings, threats.
