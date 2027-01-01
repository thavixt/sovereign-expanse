# Tax rates per colony: design

## Why

A lever for the player (morale against income), and a real use for the late game's big treasuries (the known gap:
the biggest empires end long games with tens of thousands of credits). Tax is small (0.2 credits a person a day,
~36 a day for a mid-game empire of 180 people, against ~240 net), so raising it is a modest early squeeze, and only
a paid low end ("festivals") can spend a treasury.

## Goals / non-goals

- Goals: five levels per colony; festivals cost credits beyond the lost tax; the AI uses it; older saves load.
- Non-goals: an empire-wide rate (the colonies table's ticking sets many at once); tax affecting growth.
- Anti-goal: a money printer. Harsh taxes must hurt enough (morale → output and unrest) not to be the default.

## Approaches

1. **Per-colony level with a paid festival end (picked).** Levels change tax and morale; festivals also cost
   credits per person. Both a lever and a sink.
2. Per-colony level without a paid end: a lever only; at ~36 credits a day of tax it spends nothing worth noting.
3. Empire-wide rate: less to manage, but no trading one colony's morale for another's income.

## Design

- `TaxRate = 'festivals' | 'low' | 'normal' | 'high' | 'harsh'`, `Colony.taxRate` (optional; absent = normal, so
  older saves load; no `SAVE_VERSION` bump, as with `development`).
- Numbers in `data/economy.ts`, `TAX_RATES`:

  | Level     | Tax  | Cost (credits a person a day) | Morale |
  | --------- | ---- | ----------------------------- | ------ |
  | Festivals | ×0   | 0.3                           | +15    |
  | Low       | ×0.5 | 0                             | +5     |
  | Normal    | ×1   | 0                             | 0      |
  | High      | ×1.5 | 0                             | −10    |
  | Harsh     | ×2   | 0                             | −20    |

- Colony report: `tax` is the tax levied at the rate; a new `festivals` cost. Empire report sums `festivals` and
  takes it off the day's net (so with Cryptocurrency it is paid in alloys, like all costs).
- Morale: one factor per non-normal level (`festivals`, `lowTaxes`, `highTaxes`, `harshTaxes`), so the planet view
  lists it with the other reasons; morale feeds output and unrest as now.
- Command `setTaxRate { empireId, planetId, rate }`: own colony only. Works in missions and online.
- Bankruptcy: an empire out of credits at the daily update ends its festivals (back to normal) before idling
  buildings, like it stops paying spies (`log.festivalsEnded`).
- A colony changing hands (captured, seceded, annexed, surrendered) goes back to normal.
- AI (`planTaxes`, on its turns): festivals everywhere while its funds are at least `AI_TAXES.festivalsOn` (5,000,
  above the development reserve so development comes first), kept until below `festivalsOff` (2,500); a colony in
  unrest gets festivals while it can pay (funds ≥ `AI_RUSH_RESERVE`), else low; high taxes while its funds are below
  `AI_TAXES.highBelow` (100) and its day's credits are negative; otherwise normal. Never harsh.
- UI: a Taxes switch in the planet view (beside the build mode), a Taxes column (select) in the colonies table and
  bulk buttons for ticked colonies (ticking no longer needs build modes), a Festivals line in the credits breakdown,
  How to play text (colonies), AGENTS.md.
- Check: `npm run simulate` (40 games) before and after: treasuries at the end should fall, secessions not rise much.

## Left to the builder

Exact texts, the switch's look (SegmentedControl like build modes), tests' shapes.
