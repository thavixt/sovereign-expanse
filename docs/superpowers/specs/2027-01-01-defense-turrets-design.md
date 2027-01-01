# Defense turrets: design

> Status: **approved.** Part 3 of the ground unit types (after the Fortress rename and large
> surfaces; anti-gravity tanks come after this, with their own design).

## Why

To make defending a colony a layout puzzle: where buildings, turrets and Fortresses stand should decide how an invasion
goes, and the bigger surfaces leave room for chokepoints. A turret is a cheap, small version of what a Fortress already
is (a building whose corner guns fight on the ground), put on ordinary buildings.

## Goals / non-goals

- Goals: researchable; placed by hand at a building's corner (up to 4 a building); fights like an immobile tank in 2D
  ground battles; counts in simulated invasions; the AI uses them.
- Non-goals: turrets firing at ships (no planetary defense from them); turrets on Fortresses (they have their own four).
- Anti-goal: a colony so full of turrets that no invasion can succeed. They are weaker than a Fortress and die for good.

## Approaches

1. **Corner add-ons on existing buildings (picked, as asked).** Each building's tile holds up to 4 turrets, one per
   corner; placement matters (which corners face the landing edge or a gap between buildings).
2. Turrets as a building of their own on a tile: simpler, but uses up a tile, and the ask was add-ons on buildings.
3. Turrets as an upgrade level per building (0–4, corners chosen automatically): less to click, but the player loses the
   choice of which corner, which is the point on a bigger surface.

## Design

- **Research:** "Defense Turrets", Military branch, 600 research (priced like any Military tech). Built: after
  Composite Armor, ending the branch's fork lane (after Targeting Computers would need a third lane in the tree and
  cross its lines). Without it, no turret can be built.
- **Data:** `Tile.turrets?` (optional, so older saves load): a 4-bit mask of the corners that have one (north-west,
  north-east, south-west, south-east). Numbers in `data/buildings.ts` (`TURRET`): 15 credits, 10 alloys, 4 days,
  0.1 credits a day upkeep, no worker, 1 troop.
- **Building them:** a new order, `buildTurret { empireId, planetId, tile, corner }`. Allowed on the player's own
  colony, on a finished building other than a Fortress, at a corner without one (built or queued), with the research,
  paid when queued. It goes into the construction queue like a building (`ConstructionOrder.turret?`, the corner);
  cancelling refunds it, and rushing works as for buildings.
- **Planet view:** a Turret tool in the build palette (after the research). Pointing at a building shows the nearest
  free corner; a click queues a turret there. Built turrets are drawn as small guns at the corners in the drawn
  colony view; queued ones faint. The tile line under the grid says how many turrets a building has.
- **Staying or going:** turrets go with their building (demolished, razed in a ground battle, hit by a meteor,
  sabotaged). They stay when the colony changes hands, like the buildings.
- **Upkeep:** part of building upkeep (`ColonyReport.upkeep`), so bankruptcy and Cryptocurrency treat it as usual.
- **Simulated invasions:** each turret counts as 1 defender (`TURRET.troops`), beside population and Fortresses
  (`defendingTroops`). A won invasion destroys every turret it fought; a failed one destroys the share of the defence
  the troops broke, as with Fortresses.
- **2D ground battles:** each turret is a unit of its own (`GroundKind` `'turret'`) standing at its corner: it never
  moves, has a tank's range and reload, and the hit points and damage of a tank of `TURRET.troops` troops. It fires at
  the nearest invader in range with a clear line (the building it sits on doesn't block it). Invaders shoot turrets as
  they do militia. A destroyed turret is gone from the colony (the result's `turretsLost`, validated like
  `buildingsLost`: the colony's own turrets, each once). Razing a building also ends its turrets.
- **AI:** at a threatened colony (the same test as for Fortresses), it queues turrets until each building has 2,
  one a turn, keeping its reserves. It researches Defense Turrets (added to `AI_RESEARCH_ORDER` after Targeting
  Computers).
- **Online:** `buildTurret` joins the command list; `PROTOCOL_VERSION` 5.
- **Docs:** How to play (colonies, combat, controls for placing), AGENTS.md, the README's building notes.

## Left to the builder

The turret's drawing (small, in the owner's colours), the pointer's corner highlight, exact texts, where the research
sits in the tree (the tree must stay five columns wide; a test checks it).

## To check once built

A ground battle on a large surface with turrets at a chokepoint, in the browser; `npm run simulate` (AI invasions still
succeed at about the same rate).
