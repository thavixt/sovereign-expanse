# Ground battles: the battlefield (plan)

The 2D ground battle (`src/tactical/ground.ts`, drawn by `groundDraw.ts`, shown by `GroundBattleView`) is fought on the
planet's surface grid. Today that grid looks like the planet view's: flat coloured tiles, a hatch on rough ground, and
the buildings as faded emoji (`BUILDING_ICON`). It reads as a board, not a place.

The aim: make the battlefield look like a colony on a particular world, so each invasion feels different, while the
fighting stays as readable as it is now.

**Ground rules for the art:**

- **Drawn in code** on the battle's 2D canvas, as the ships and ground units are (`shipShapes.ts`, `groundUnits.ts`):
  no image files, every planet type and species covered, the same look on every device.
- **Cheap:** everything that doesn't move (the ground, terrain, roads, buildings) is drawn **once per battle** to an
  offscreen canvas and copied each frame. Only units, shots and the marks of the fight are drawn every frame.
- **Readable first:** units, their hit bars, selection and orders stay clearly on top. The ground is muted; buildings
  are recognisable but don't compete with the fighting.
- **Cosmetic unless stated:** stages 1–4 change no rules. Only stage 5 does.

**What the drawing needs that it doesn't have yet:** the planet's type and the defending colony's species (the battle
has the tiles and buildings; `GroundBattleView` can pass the rest, as it passes each empire's species to the units), and
a seed for the details (the planet's id), so a planet always looks the same.

## Stage 1: the ground (built)

In `src/tactical/surface/terrain.ts` (`battlefieldBackground`, cached per battle and view size); the battle carries
`planetType` and `seed` (the planet's id). Until stage 3, buildings stay emoji, each on a faint dark plot so they read on
the textured ground.

1. **Ground by planet type** (a palette and a texture for each of the nine types):

   | Type     | Ground                                      | Details                                                  |
   | -------- | ------------------------------------------- | -------------------------------------------------------- |
   | Terran   | Grass, mixed greens                         | Tufts, patches of flowers, the odd tree                  |
   | Ocean    | Shallow water around the colony's platforms | Ripples; buildings stand on platforms joined by walkways |
   | Desert   | Sand                                        | Dune ripples, scattered stones                           |
   | Ice      | Snow                                        | Cracks, wind-blown drifts, blue shadows                  |
   | Barren   | Grey dust                                   | Small craters, boulders                                  |
   | Volcanic | Dark basalt                                 | Glowing fissures, cooled lava flows                      |
   | Toxic    | Stained, sickly ground                      | Bubbling pools, dead stumps                              |
   | Verdant  | Dense growth                                | Thick foliage, vines, flowers                            |
   | Crystal  | Pale ground                                 | Crystal shards catching the light                        |

2. **Terrain that shows its rule:**
   - **Rough** tiles (they halve speed) as rocks, ridges or, on verdant worlds, thickets: obstacles at a glance, in
     place of the hatch.
   - **Ore** tiles as visible mineral veins and outcrops in the ground's own colours, in place of a brown square.
   - The grid lines faint, there only to show the tiles.
3. **Land beyond the grid:** the same ground continues past the colony's edge to the edges of the view, fading into a
   vignette, so the battle is on a planet and not on a board. Units still can't leave the grid.

## Stage 2: roads and a lived-in colony (built)

The road network in `src/tactical/surface/roads.ts` (`roadNetwork`, `colonyHeart`: pure and tested), drawn with the
lived-in details by `colony.ts` into the still background, from a random stream of their own (`${seed}:colony`), so
the ground beneath is unchanged.

4. **Roads (cosmetic only):** a network linking every building, worked out from where they stand: along the tile
   edges, a tree from the colony's heart (the Shipyard, else the most central building) to each building, so every
   building is reached and the network looks planned. Paved on most worlds; walkways over water on ocean worlds,
   cleared tracks on verdant ones. **Roads have no effect on movement or anything else.**
5. **Lived-in empty tiles:** buildable tiles near roads get small details by the world (fields, pipes, cargo, landing
   pads, solar panels), so the colony doesn't look half-finished. Rough and ore tiles stay as terrain.

## Stage 3: drawn buildings (built)

In `src/tactical/surface/buildings.ts` (`drawBuilding`): each species' architecture is a footprint shape and its
materials (`STYLES`), and each building's form is drawn on it, so every building comes in every style. The Shipyard holds
a half-built hull in its owner's own ship silhouette. The battle carries its `defender`, whose colour and species the
background uses. The Ground tab shows a sheet of every building by species.

6. **Every building drawn in code** in place of its emoji, top-down with a soft shadow and the owner's colour as
   accents:

   | Building        | Drawn as                                |
   | --------------- | --------------------------------------- |
   | Habitat Dome    | A glass dome with lit windows           |
   | Mine            | A pit with a headframe and a spoil heap |
   | Trade Hub       | A landing pad with cargo containers     |
   | Research Lab    | A building with a dish                  |
   | Shipyard        | A gantry with a half-built hull         |
   | Defense Battery | A turret on a bunker                    |

7. **Architecture by species,** as the ships already have: organic hives for the Thorn Brood, stone and crystal for
   the Lithari, domes over water for the Tidebound, machine blocks for the Ashen Choir, ports and towers for the Aurel
   Concord. The building's type stays recognisable in every style (a dome is still a dome).

## Stage 4: life during the fight (built)

In `src/tactical/surface/marks.ts` and `weather.ts`, drawn by `groundDraw.ts` over the still background. Marks are stamped
onto a layer of their own (one per battle) from the shots and losses the battle records, so its rules are untouched: a
crater for each tank shell, a burnt wreck for each loss (tanks keep smoking), tracks every few units a tank moves (none
on rough ground), and a building tile hit by a shell or a loss scorched once and smoking. Weather is worked out from
each particle's index and the battle's clock, so nothing is stored, it stands still while the battle is paused, and with
reduced motion it is a still frame. The star (`GroundBattle.star`) tints the background faintly (soft light). The Ground
tab's Fight switch fights every battle out live.

8. **Lasting marks:** craters and scorch marks where shells land, tank tracks behind moving tanks, smoke from wrecks,
   and buildings looking damaged (scorched, smoking) once fighting has come near them. Cosmetic: nothing is destroyed.
9. **Weather and light by world:** snow on ice worlds, ash and embers on volcanic ones, a drifting haze on toxic ones,
   sand gusts on desert worlds, rain on ocean and verdant ones; the light tinted by the system's star. Light enough
   never to hide a unit, and still frames with reduced motion.

## Stage 5: Defense Batteries that fire (a rule change; built)

Built with the player's choices: a battery is the building itself, a turret on its tile with a reach of 1.5 tiles (its
tile and the eight around it), and tanks can destroy it, for good: a battery destroyed in an invasion is gone from the
colony. The simulated rule counts each staffed battery as `BATTERY_TROOPS` (4) defenders (a win destroys them all, a
loss a share); the 2D numbers (`BATTERY_STATS`) were swept until 38 of 42 invasions agreed with it. The planet view
shades the batteries' reach while one is being placed. In 8 AI games of 1,500 days captures stayed about the same (1.30 per
100 days against 1.09 before batteries fought). The Cage now asks for 4 transports.

Then, at the player's request, buildings became solid: invaders steer round them (no path search yet), defenders
garrison them, and they block shots, except a battery's (tall: it fires over everything, and the reach went back to
1.5 tiles to make up for it). A destroyed battery is gone and stops blocking. Balance is left for playtesting.

Then each battery got four manned turrets sharing its hit points and firepower: the building can be shot from afar
(damage spread over every turret, all firing to the end), or a turret picked off alone from close range (half a tile
from the building), under fire from the rest. Units on their own shoot the building, and the nearest turret once close.

Then raids: the invader can raze any other building (right-click it; hit points below a battery's, never shot at
automatically), gone from the colony for good, Shipyards included, and retreating costs a rearguard of 10–35% of the
troops standing, rolled for each invasion and shown on the button. A landing can wreck a colony and get out.

10. **A staffed Defense Battery shoots at invaders in range,** from its tile, for as long as the battle lasts (it can't
    be destroyed, but stops when no defender is left). This makes batteries matter in an invasion, not only in orbit.
    - **The simulated rule must match:** a simulated invasion (`invade` in `combat.ts`) gets an equivalent (for
      example, each staffed battery adds defenders' strength), so the 2D and simulated results stay close, as
      `DEFENDER_FIREPOWER` keeps them today.
    - **Tuning:** range, damage and rate in `ground.ts`'s numbers; checked with invasions of colonies with 0–4 batteries
      in both modes, and with `npm run simulate` (captures per game shouldn't drop sharply).
    - **Docs:** How to play's invasion text and AGENTS.md.

## Later (not in this plan)

- **The same art in the planet view (built):** the drawn ground, roads and buildings in place of the surface grid's
  coloured squares. The painter takes the area to fill (the battle's arena, or a square), and `colonySurface` draws the
  planet view's, queued buildings faint, under transparent tiles.
- **A landing intro:** dropships touching down at the edge before control starts. Skipped for now.

## Checking it

- **A Ground tab in the dev gallery** (`scripts/dev-docs/ground.ts`, built: today a sample colony on each planet type,
  drawn by the battle's own code, with the defenders' species and colour to pick), like the Ships and Fleets tabs: a sample
  colony on each of the nine planet types, for each species, every building on its own, the roads, and (stage 4)
  a battle playing, so the art can be judged and tuned side by side.
- **In the game:** an invasion on a few planet types at desktop and tablet sizes (`npm run shots` or the playtester),
  checking that units stay readable and the frame rate holds on a tablet (a dev build's Options → Show FPS).
- **Tests:** what can be tested without drawing: the road network reaches every building and is the same every time
  for a planet; the details are the same for the same seed; stage 5's rule (batteries' damage, the simulated
  equivalent, and that both modes stay close).

## Files

- `src/tactical/groundDraw.ts`: draws the battle; it gets the offscreen background.
- New: `src/tactical/surface/` (or similar): `ground.ts` (ground and terrain by planet type), `roads.ts` (the road
  network, pure and tested), `buildings.ts` (buildings by type and species), `marks.ts` and `weather.ts` (stage 4).
- `src/components/battle/GroundBattleView.tsx`: passes the planet type, the defender's species and the seed.
- `src/tactical/ground.ts` and `src/game/combat/combat.ts`: stage 5 only.
- `scripts/dev-docs/ground.ts` and its tab in `main.ts` and `dev-pages.mjs`.
