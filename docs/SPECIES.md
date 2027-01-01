# Species: plan

Every empire belongs to a species, chosen in the new game dialog (Start new game) or, online, in Play online and the lobby. A species changes how an empire
plays and looks, without becoming a different game:
- **A trait:** one bonus and one drawback, read through `modifiersOf` like a tech.
- **Home worlds:** the planet types it thrives on (its own habitability table), and a homeworld of
  its favourite type.
- **Special research:** two techs only it can research.
- **Looks:** its own ship silhouettes in 2D battles, its own ground units, and names in its own
  style.

It's the first idea on the Roadmap. Built in four stages, one commit each. All numbers are
starting points for balancing and go in `src/game/data/species.ts`.

All species, names, traits and looks are **original to this project** (see AGENTS.md).

**Words used here:**
- **Species:** one of the five below. Every empire has one; several empires may share one.
- **Trait:** a species' bonus and drawback.

## The species

| Species | In short | Thrives on | Trait | Bonus | Drawback |
| --- | --- | --- | --- | --- | --- |
| **Aurel Concord** | Humanoid traders and talkers | Terran, ocean, verdant | **Silver Tongues** | Trade Hubs +1 credit, trade agreements +50%, +10 attitude from every rival | Its people hate war: −10 morale at every colony while at war (was: warships cost 10% more) |
| **Thorn Brood** | An insect hive that breeds and swarms | Desert, barren, verdant | **Hive** | Population grows ×1.5, no unrest from crowding, Troop Transports land 8 troops | No trade agreements; spies at half strength |
| **Lithari** | Slow, long-lived crystal minds | Crystal (1.0), ice, volcanic | **Stone Patience** | Mines +50%, ship hull +20%, colonies' defense +25% | Population grows ×0.6; ships 10% slower |
| **Tidebound** | Amphibious scholars of the deep | Ocean (1.2), terran, verdant | **Deep Minds** | Research +25%, +1 lane of sensor range | Desert 0.3 and barren 0.1 habitability; Troop Transports land 4 troops |
| **Ashen Choir** | Machine remnants of a dead empire | Anything (0.65; verdant 0.75), toxic worlds nobody else wants | **No Flesh** | Every planet but gas giants is livable (0.65, verdant 0.75); morale never below 40; no epidemics | No natural growth: a flat 0.15 people a day, plus 3 per Habitat Dome finished |

The player picks one; each rival gets one at random, preferring species not taken yet. Empires
without a species (older saves, and games started without the option, such as rule tests) play by
the plain rules: no trait, and the Aurel Concord's habitability, which is the old table.

### Thriving

Each species has its own habitability table instead of the shared one (`HABITABILITY` in
`data/planets.ts` becomes the Aurel Concord's). The AI's colonising, the planet view and the How to
play tables use the viewing empire's. Xenoterraforming still adds +0.2 to barren and ice. The tables cover the newer
world types too (volcanic, toxic, verdant, crystal; in new custom and online games only, see AGENTS.md).

**Homeworlds:** medium and of the species' own type (`SPECIES[…].homeworld`): terran, desert, barren, ocean and
barren (the Ashen Choir). Mostly its favourite; the Lithari's barren homeworld (0.7) is no longer their best type
(crystal, 1.0). The galaxy is
generated as now; only the homeworld planets' types are set afterwards, so a seed still gives the
same map.

## Traits: more ideas

The five above use some of these. The rest could become a **custom species** option later (pick
one bonus and one drawback, or two of each), or new species.

**Economy**
- **Industrious:** buildings finish 25% faster.
- **Frugal:** building upkeep −50%.
- **Lithovores:** need no Habitat Domes on barren worlds (rock is food).
- **Photosynthetic:** grow faster around bright (white, blue) stars, slower around red ones.
- **Scavengers:** after a battle, each ship destroyed (anyone's) gives the victor 10% of its
  alloys.
- **Tithe:** tax +50%, but morale −5 everywhere.

**Expansion**
- **Fertile:** population growth ×1.5.
- **Hardy:** +0.2 habitability on ice and barren worlds from the start.
- **Nomadic:** fleets +20% faster on the map; colonies start with 2 population.
- **Short-lived:** growth ×1.3, but each colony's population cap −10%.

**War**
- **Militarist:** warships 15% cheaper; −10 attitude from every rival.
- **Swarming:** Frigates and Destroyers build in half the time.
- **Iron Hulls:** ship hull +25%, speed −15%.
- **Raiders:** a fleet besieging a colony plunders credits, like pirates.
- **Stubborn:** each colony fights invaders with population × 1.5.
- **Duelists:** +25% attack in 2D battles' first 20 seconds.

**Minds**
- **Scholarly:** research +25%.
- **Psionic:** sees fleets in systems next to its colonies.
- **Sly:** spy networks grow ×1.5; missions 10% likelier to succeed.
- **Charismatic:** +15 attitude from every rival.
- **Xenophobic:** +25% attack against other species; −20 attitude from them.
- **Hive Mind:** no unrest or secession; no espionage at all.
- **Zealous:** morale +10, but −10 at colonies taken from another species.

## Special research

A sixth column in the research panel, with two techs for the empire's own species: one cheap and
early (tier 2, 150 points), one late (tier 5, 800 points, after Plasma Weapons or Arcology
Design). The AI researches its own pair in its usual order (`AI_RESEARCH_ORDER`). (As built, three
of them are simpler: see Stage 3.)

| Species | Early tech | Late tech |
| --- | --- | --- |
| Aurel Concord | **Free Ports:** merchants call twice as often and sell ships 25% cheaper | **Grand Embassy:** a rival at peace with it 300+ days won't declare war on it unless provoked |
| Thorn Brood | **Spawning Pools:** Troop Transports cost half | **Bio-Ships:** its ships heal 5% a day everywhere, in battle too |
| Lithari | **Resonant Lattice:** Defense Batteries +50% | **Crystal Hulls:** a ship survives its first fatal hit in each battle at 1 hull |
| Tidebound | **Tidal Archives:** a finished tech gives 20% of its cost towards the next | **Ocean Seeding:** turns a desert planet it holds into an ocean planet (once per 200 days) |
| Ashen Choir | **Reclamation:** demolishing gives back half the price | **Remnant Protocols:** captured colonies keep their whole population, and their morale doesn't drop |

Spying with Steal research never takes another species' special techs.

## Looks

- **Ships:** each species gets its own set of ten silhouettes in `shipShapes.ts`
  (`SHAPES[species][type]`), keeping each type's size, so a battle still reads at a glance (a
  battleship is the biggest whatever its species).
  - Aurel Concord: today's shapes (clean wedges and turrets).
  - Thorn Brood: curved carapaces, mandible prows, no straight lines.
  - Lithari: faceted shards and crystal spikes.
  - Tidebound: smooth teardrops with fins and domes.
  - Ashen Choir: blocky frames with circuit-line panels and spines.
- **Ground units:** the invader's units and the militia drawn per species (`groundDraw.ts`): tanks,
  a swarm of small bugs, slow crystal walkers, hover skimmers, mech walkers. Same rules underneath.
- **The map** stays the same for everyone (fleet markers, colours), so it keeps reading easily.
- **Names:** empire names (and the generated titles) from per-species syllables. Star names stay as
  they are.
- **The dev gallery's Ships tab** gets a species switch.

## How it's kept

- `Empire.species?: SpeciesId` (absent: the Aurel Concord), so `SAVE_VERSION` stays and older saves
  load. Rivals' species come from an RNG stream of their own (`${seed}:species`), like temperaments,
  so the galaxy doesn't change.
- `GameOptions.species?: SpeciesId`: the player's choice; the new game dialog remembers it with the
  other start options.
- `SPECIES` in `data/species.ts`: each species' habitability table, trait numbers, special techs,
  favourite planet type and name syllables. Traits go into `modifiersOf(empire)` (it already takes
  the empire), so no rule reads the species directly except setup, sight, the trait's own checks
  and the drawing code.

## Stage 1: Species and traits (built)

As planned, with these differences:
- **No species, no trait:** an empire without a species has no trait at all (not the Concord's),
  so older saves and rule tests play exactly as before.
- **Numbers after a first balance check** (75 AI games of 1,200 days in four rounds): the Ashen
  Choir was eliminated three times as often as the others (its homeworld held 60% of theirs), so
  it now lives at 0.75 everywhere (was 0.6), assembles 0.15 people a day (the plain minimum is
  0.05), gets 3 per dome (was 2), and lost its attitude penalty. In the last round of 20 games every
  species survived 82–92% of the time. The Tidebound land 4 troops a transport, and
  their sensor bonus is +1 lane on top of Long-Range Sensors.
- **The Aurel Concord's drawback, since:** warships costing 10% more barely mattered, so its people
  now hate war: −10 morale at every colony while it is at war (with diplomacy on, a declared war,
  not the pirates; without diplomacy, where everyone is always at war, while it fights a battle).
  With both drawbacks it fell to the fewest colonies in two rounds of 20 AI games, so the warship
  price went; with the morale alone it was back among the others (6.4 colonies against 6.9–7.9).
- **Even planet types, since:** a lone planet's type used to be 25% terran, 20% ocean and desert,
  15% barren and 10% ice, so the Lithari found about 2.7 of their best worlds per empire and the
  Aurel Concord and Tidebound 5.1. All five livable types are now 18% each (gas giants 10%): about
  4 best worlds per empire for each species. On the same 20 AI games the Lithari went from 7.2 to
  7.7 colonies and the Concord from 6.4 to 6.0; every species survived 85–100% of the time.
- **The AI** doesn't lean on its trait in its building choices yet: the trait works for it
  without that. It does colonise by its own habitability, draws its temperament by species, and
  never offers trade it can't sign.
- **`npm run simulate`** gives the first empire each species in turn (`--no-species` for none)
  and prints how each species fared.

The plan was:

- Data, `Empire.species`, the rivals' draw, homeworld types, per-species habitability.
- The five traits through `modifiersOf` (and the few hooks a trait needs: troops per transport,
  trade agreements refused, morale floor, growth from domes, attitude).
- **Start screen:** a species picker (a card each: name, a line about it, what it thrives on, its
  trait), remembered.
- **UI:** the species in the Diplomacy panel's cards and the end screen; the trait in How to play
  (a new **Species** tab listing all five, from the data).
- **AI:** colonises by its own habitability; leans on its trait (the Lithari build more Mines, the
  Brood more transports, the Tidebound more labs); temperament weighted by species (the Brood
  aggressive more often, the Concord peaceful).
- **Tests:** each trait's effect, the default species for older saves, the same galaxy with and
  without species, a save round trip.

## Stage 2: Looks (built)

The ship silhouettes and ground units per species, the dev gallery's species switch, the species'
name syllables. No rules change.

As built:
- **Ships:** `src/tactical/shapes/`, one file per species (`concord.ts` holds the original shapes)
  and `kit.ts` (outlines, rings, arcs, mirrored pairs). `drawShip(…, species)` picks the set, and
  the engine glow is the species' own colour (blue, green, violet, teal, orange).
- **Ground units:** `src/tactical/groundUnits.ts` (`drawGroundUnit`): tanks and militia, as
  planned.
- **Names:** `SPECIES_NAMES` in `data/names.ts`; a rival's generated empire name (and the
  player's, when left empty) uses its species' syllables, the Aurel Concord the old ones.
- **Also:** the new game dialog's species card and How to play → Species show four of the species'
  warships (`SpeciesPreview`).
- **The dev gallery's Ships tab** has a species picker, fights its skirmish against the next
  species, and shows every species' ground units.

## Stage 3: Special research (built)

The sixth research column, the ten techs, the AI's order, and Steal research leaving them out.

As built, with three techs made simpler than planned (each would have needed a rule of its own
in both battle engines, or a new command):

| Species | Early tech (150) | Late tech (800, needs the early one) |
| --- | --- | --- |
| Aurel Concord | **Free Ports:** merchants call twice as often and sell ships 25% cheaper | **Grand Embassy:** +20 attitude from every rival at peace with it (was: no war after 300 days of peace) |
| Thorn Brood | **Spawning Pools:** Troop Transports cost half | **Bio-Ships:** its ships heal 5% a day anywhere, in battle too |
| Lithari | **Resonant Lattice:** Defense Batteries +50% | **Crystal Hulls:** ship hull +15% (ships already built too) and repairs twice as fast (was: survive the first fatal hit) |
| Tidebound | **Tidal Archives:** a finished tech puts 20% of its cost towards the next project | **Ocean Seeding:** +0.3 habitability on desert and ice (was: turning a desert planet into an ocean one) |
| Ashen Choir | **Reclamation:** demolishing gives back half the price | **Remnant Protocols:** colonies it invades keep their whole population |

- **Data:** `SPECIES_TECHS` and `SPECIES_TECH_COSTS` in `data/techs.ts`; `TechDef.species` marks
  them, and `researchBlocker` answers `otherSpecies` for any other empire. The effects are in
  `TECH_EFFECTS` and read through `modifiersOf` like any tech.
- **The late tech needs only the early one** (not Plasma Weapons or Arcology Design): its price
  (800) already places it mid-game.
- **UI:** the research panel's sixth column (only with a species), and How to play → Species lists
  every species' pair.

## Stage 4: Balance check (done)

`npm run simulate` reports wins, colonies and captures per species. Aim: over 40+ games with mixed
species, none wins more than about 1.5× its share, and none loses most of its games. Tune the trait
numbers until it holds.

**Checked on 2027-01-01:** it holds without changes. 40 games of 1,500 days (`npm run simulate -- --games 40`);
"share" counts each decided game as 1 ÷ its empires, and population share is an empire's share of its game's
people times the number of empires (1.0 is fair):

| Species   | wins / share | eliminated | population share | colonies |
| --------- | -----------: | ---------: | ---------------: | -------: |
| Concord   |    2 / 1.8   |         9% |             0.99 |      7.1 |
| Brood     |    2 / 1.6   |         5% |             0.94 |      7.3 |
| Lithari   |    2 / 2.1   |        12% |             1.07 |      7.7 |
| Tidebound |    0 / 1.3   |        16% |             0.86 |      6.3 |
| Choir     |    4 / 3.3   |         8% |             1.12 |      7.9 |

Only 10 of the 40 games were decided, so wins are noisy; population share is the steadier measure. The Tidebound
are the weakest and the Choir the strongest, both well inside the aim. A trial of Tidebound desert 0.3 → 0.4 came
out worse for them (0.78, 20% eliminated) on the same seeds: a change that small is lost in the noise of 40
games, where every game goes differently. Tuning further needs a bigger lever or many more games. To watch: the
Tidebound's 4 troops a transport and barren 0.1.

## Files

- `src/game/data/species.ts` (new): `SPECIES`, `SpeciesId`, `SPECIES_TECHS`.
- `src/game/economy/modifiers.ts`: the traits.
- `src/game/galaxy/setup.ts`: species, homeworld types; `names.ts`: per-species syllables.
- `src/game/data/planets.ts`: habitability by species.
- `src/game/data/techs.ts`, `economy/research.ts`: the species column.
- `src/game/ai/`: colonising, building and research by species.
- `src/tactical/shipShapes.ts`, `groundDraw.ts`: the looks.
- `src/components/StartScreen.tsx` (picker), `rules/SpeciesRules.tsx` (new tab), `DiplomacyPanel`.
- `scripts/simulate.mjs`: per-species statistics.

## Later: a campaign for each species

> Since planned in full in `docs/CAMPAIGN.md`: one story across all five species, played in order,
> introducing the game's features as it goes. The sketch below is kept as it was.

Species give a campaign something to stand on: each could have a short story of its own, told over
a few missions. What it would take, beyond species:

- **Scenarios as data** (`src/game/campaign/`): a fixed seed (or a hand-made map), the starting
  state (who is where, with what, at war with whom), and the mission's goal.
- **Goals other than conquest:** survive N days, take a named colony, finish a megaproject first,
  escort a Colony Ship, keep a rival alive. Victory and defeat (`victory.ts`) become a list of
  goals, of which conquest is the default.
- **Story triggers:** pure checks run daily ("day 120", "colony X taken", "fleet reaches system Y")
  that show a story dialog, and can change relations, give or spawn a fleet, or reveal systems.
  Ordinary commands and log messages, so the simulation stays deterministic.
- **Story text** in `en-us.json` (`campaign.<species>.<mission>.*`), and a story dialog like the
  random event dialog.
- **Progress** kept apart from the save (missions finished per species), with a campaign screen to
  pick the next mission.
- **The first mission doubles as the tutorial:** settle a planet, build, research, win a first
  battle, with the story explaining each step.

The writing is the big part: five species × 5–7 missions. A good test would be a three-mission
prologue for one species, before committing to all five.

## Later ideas (not in this plan)

- **Custom species:** pick traits from the list above, with a points budget.
- **Mixed empires:** captured colonies of another species keep it, with its habitability and
  morale effects (and Xenophobic / Zealous starting to matter).
- **Species diplomacy:** attitude between species (kin +10), a species-wide alliance.
- **Ground combat with unit types** (Roadmap 3) per species.
