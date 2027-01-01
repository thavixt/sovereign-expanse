# Anti-gravity tanks: design

> Status: **approved** (speed corrected to 1.3×). Part 4 of the ground unit types (after the Fortress, large surfaces and
> defense turrets). The way in was decided: a ship of its own, the Grav Transport (option a).

## Why

On the bigger surfaces, buildings, rough ground and turrets make chokepoints. A unit that ignores them is the answer
to a fortified layout: fast, flying over rough ground and buildings, but fragile. The invader picks the mix when
building the fleet: ordinary tanks to push through, grav tanks to go round and hit from behind.

## Goals / non-goals

- Goals: researchable; a transport ship that lands one anti-grav tank; in 2D ground battles the tank is faster and
  passes over rough ground and buildings; it counts in simulated invasions; both kinds can land side by side.
- Non-goals: grav tanks for the defender (they land from ships); changing today's tanks or Troop Transports; the AI
  building Grav Transports (left for later, see AI below).
- Anti-goal: grav tanks replacing tanks outright. They are weaker per transport, so a fortified colony still needs
  tanks to break it.

## Approaches

1. **A Grav Transport ship (picked).** Each lands one grav tank; the fleet's mix of Troop and Grav Transports is the
   landing's mix. Keeps "a ship per unit", and the mix is a choice.
2. Research upgrading every tank to anti-grav: simpler, but the two kinds never fight side by side.
3. A landing-time choice (each Troop Transport lands either kind): no new ship, but a choice per invasion with no
   cost difference, and no counterplay for the defender who sees the fleet.

## Design

- **Research:** "Grav Tanks", Shipbuilding branch, 1,000 research (priced like a Shipbuilding tech). It unlocks the
  Grav Transport (`SHIPS.gravTransport.requires`).
- **The ship** (`SHIPS.gravTransport`): 70 credits, 60 alloys, 12 days, hull 30, no attack, speed 0.25 (as the Troop
  Transport), upkeep 0.6, light. Built at a Shipyard like any ship; used up when it lands, like a Troop Transport.
- **Troops:** a Grav Transport lands `GRAV.troopsShare` (0.8) of what a Troop Transport lands for the empire's species
  (so 4 for most, 6.4 for the Brood's 8, 3.2 for the Tidebound's 4). `invasionTroops` sums both kinds. Spawning Pools'
  cheaper transports apply to it too.
- **Invading:** the `invade` order accepts a fleet with Troop or Grav Transports (or both); everything that reads
  "the fleet's transports" counts both (auto-invade, the fleet panel's troop count, the campaign's transport goals stay
  Troop Transports only).
- **Simulated invasions:** only the troop total matters (speed is no use there), so a grav transport is simply 0.8 of
  a troop transport.
- **2D ground battles:** one grav tank lands per Grav Transport, beside the tanks (`GroundKind` `'gravTank'`):
  - moves at `GRAV.speed` (1.3) × a tank's speed, and never slows on rough ground; (later lowered to 1: its edge is the
    terrain, and at 1.3 with the tank upgrades it was too strong)
  - passes over buildings: no steering round them (`avoid`), never pushed out of them (`keepOut`), and a move order
    into one ends on it, not at its edge;
  - shots are still blocked by buildings as for tanks (it flies low, it doesn't fire over walls);
  - hit points `GRAV.toughness` (0.7) × a tank's of the same troops; damage per troop as a tank's;
  - drawn per species as a hover tank (no tracks, a glow under it), in the owner's colours.
- **Survivors reboarding:** survivors crew transports again, Grav Transports first (at their troops each, the
  healthiest first), then Troop Transports; the rest are used up. (A call: simple, and survivors of a mixed landing are
  not tracked by kind in the simulated rule.)
- **AI:** doesn't build Grav Transports yet (it knows no layouts to go round); it still defends against them as any
  invasion. A later step can add them to its transport mix.
- **Online:** a new ship type, not a new command: `PROTOCOL_VERSION` 6 (the game data changed).
- **Docs:** How to play (ships table from data, combat text), AGENTS.md (ships table, invasion rules), README ships table.

## Left to the builder

Where Grav Tanks sits in the tree (the tree must stay five columns and two lanes a branch; a test checks it, as with
Defense Turrets), the hover tank's drawing per species, exact texts.

## To check once built

A 2D ground battle with both kinds on a large surface with turrets, in the browser: grav tanks cross rough ground and
buildings, tanks go round; `npm run simulate` unchanged (the AI doesn't build them).
