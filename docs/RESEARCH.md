# Research upgrades: plan

Late-game research: higher tiers of some techs, and one tech per branch that can be researched again
and again.

It should fix two things about long games:
- **The tree runs out.** Most AI empires have finished it by day 1,500, and from then on their labs
  make nothing worth having.
- **Wealth piles up.** Research is paid for in credits and alloys (`RESEARCH_PRICE`), so more of it
  gives the treasuries of big empires something to buy.

**Status:** built (all four stages).

It's built in four stages. All numbers are starting points for balancing and go in
`src/game/data/techs.ts`.

**Words used here:**
- **Base tech:** one of the techs of the tree as it was: the four to six of each branch.
- **Upgrade:** a higher tier of a base tech (Efficient Mining II, III), a tech of its own.
- **Level:** how many of a tech and its upgrades an empire has (Efficient Mining II researched: level 2).
- **Repeatable:** the last tech of a branch, researched as often as the empire likes, a level each time.

## Upgrades

Only where buying the effect again makes sense. Automated Labs, the ship designs and the superweapons
are switches, not amounts, and have none; neither have the species' own techs.

| Base tech | II | III | Level 1 / 2 / 3 in all |
| --- | --- | --- | --- |
| Efficient Mining | 1,000 | 1,800 | Mines +0.5 / +1 / +1.5 alloys |
| Orbital Trade | 1,000 | 1,800 | Trade Hubs +1 / +2 / +3 credits |
| Arcology Design | 1,400 | | Habitat Domes +2 / +4 housing |
| Targeting Computers | 2,400 | 3,600 | Attack ×1.2 / ×1.3 / ×1.4 |
| Planetary Shields | 2,400 | 3,600 | Defense ×1.5 / ×1.75 / ×2 |
| Field Repairs | 3,000 | | 5% / 8% of hull repaired a day |
| Fleet Logistics | 2,400 | 3,600 | Upkeep ×0.75 / ×0.65 / ×0.55 |
| Orbital Platforms | 1,600 | 2,400 | Space bases' hull and attack ×1 / ×1.25 / ×1.5 (bases already built too) |
| Improved Drives | 1,000 | 1,800 | Speed ×1.25 / ×1.35 / ×1.45 |
| Long-Range Sensors | 1,600 | | +1 / +2 lanes of sight |
| Xenoterraforming | 1,400 | 2,200 | Barren and ice +0.2 / also desert and toxic / also volcanic and crystal |

**What an upgrade needs:** the tier before it (II needs the base tech, III needs II) and the branch's
last base tech (Automated Labs, Field Repairs, Orbital Platforms, Xenoterraforming). So upgrades are
late-game research, and they open together once the branch is done, in whatever order the player likes.
The exception is Orbital Platforms (`EARLY_UPGRADES`): its II and III open as soon as it is researched.

They are techs like any other: queued, paid for once when started, stolen by spies (the target has
it, the thief could research it), given by the dev switch "All research done", counted by mission
goals that count techs. Plasma Weapons and Composite Armor still multiply on top, as now.

## Repeatables

| Branch | Repeatable | Each level | First level |
| --- | --- | --- | --- |
| Economy | Industrial Optimisation | +3% output of every building (Mines, Trade Hubs, Research Labs) | 1,500 |
| Military | Weapon Calibration | +3% attack | 3,000 |
| Shipbuilding | Hull Refinement | +3% hull, ships already built too | 3,000 |
| Expansion | Genetic Adaptation | +3% population cap | 1,500 |

- **Needs** the branch's last base tech, like the upgrades.
- **Cost:** each level costs `REPEAT_COST_GROWTH` (1.25) times the one before, rounded to tens; its
  price in credits and alloys follows. No cap: the cost does that.
- **Levels** are kept in `Empire.techLevels` (optional, absent for older saves: none), not in
  `Empire.techs`, so a repeatable is never "researched": it stays available.
- **Each level adds** to the multiplier (1 + 3% × level), as morale and difficulty do.
- **Research doesn't stop:** when a repeatable's level is done and nothing in the queue can start, its
  next level becomes the project (paid for as usual, or waiting for the money like a queued tech). So
  late-game labs are never idle, the AI's included. Choosing another project or stopping (`null`)
  ends it.
- Never stolen; Tidal Archives' carry-over and research breakthroughs work on the level being
  researched.

## Stages

1. **Rules.** Upgrades and repeatables in `data/techs.ts` (`TechDef.alsoRequires`, `.repeatable`,
   `TECH_UPGRADES`, `REPEATABLE_TECHS`), levels in `modifiersOf`, the research flow (`techCost`, which
   every reader of a tech's cost uses; `researchPath` over both requirements; finishing a repeatable),
   building output and population cap, Hull Refinement strengthening ships, saves (`techLevels`
   validated). Tests for each rule.
2. **AI.** Upgrades in `AI_RESEARCH_ORDER`, after the base techs of their branch; with the order done,
   the cheapest repeatable. `npm run simulate` before and after: wars, captures and treasuries should
   stay similar, and the empires that finish the tree go on spending.
3. **Interface.** The research panel's tree keeps one node per base tech, showing the level reached as
   pips and the next level as its name and cost; selecting it shows that level in the tech card. Each
   branch ends with its repeatable's node, showing its level. The top bar's and the panel's progress
   use the level's cost. How to play's Research tab lists the upgrades and repeatables. Texts in
   `en-us.json`.
4. **Docs.** AGENTS.md (Research), the README, the dev gallery's Research tab.
