# AGENTS.md — Sovereign Expanse

Guidance for AI agents (and humans) working on this repo.

## What this is

**Sovereign Expanse** is a real-time-with-pause space 4X game for the browser (PWA). It is
inspired by the genre of classic real-time space strategy games such as _Imperium
Galactica II_: a galaxy map, colonies with buildable surfaces, research, and fleets.

All names, factions, story, rules, numbers, visuals and audio are **original to this
project**. Do not copy races, characters, ship or building names, artwork, UI layouts or
text from any published game.

> **Status:** the first version (v1) is complete and playable from start to finish, and
> some roadmap items are built too (2D fleet and ground battles, superweapons, touch
> controls, the campaign, online play). [Game design](#game-design) describes the game as it is;
> [Rules and decisions in detail](#rules-and-decisions-in-detail) has the exact rules and
> where they live in the code. Keep this file in step with the code.

## Implementation status

**Built:**

- **Simulation:** galaxy generation (stars, hyperlanes, planets, surfaces, homeworlds), fog
  of war, the game loop with speed controls, fleets and movement (A\*, move / stop / split /
  merge / colonise / patrol), the daily economy (staffing, production, tax, upkeep, population
  growth, bankruptcy, administration, morale, adjacency bonuses), construction and shipyard
  queues (batches, continuous production, rally points, rush buying), random events,
  combat (in systems and on hyperlanes, interception at systems, sieges, repairs, battle
  reports), invasion, research (tech tree, effects, queue), superweapons, victory and
  defeat, and computer rivals (AI).
- **Playing it:** saving and continuing, options (auto-merge, autosave, auto-pause,
  sharp graphics, simulated or 2D battles, volumes), auto-pause, 2D fleet battles and 2D ground
  battles you command yourself, touch controls, the screen kept on on tablets, and sound
  effects and music made in code.
- **The map:** sensor ranges as a glow around colonies and ships, uncharted systems hidden (and the lanes into
  them, but for stubs beside the player's stopped fleets), planets circling their stars, traffic on the trade routes, and a minimap (G). Free flight (a new-game
  option): fleets may fly straight across short gaps, slower than along lanes.
- **Worlds:** nine planet types (volcanic, toxic, verdant and crystal in new custom and online games), and colonies
  their owners can name.
- **Espionage** (part of diplomacy): spy networks that reveal other empires' finances, colonies and
  fleets, missions (stealing research, sabotage, inciting unrest) and counter-intelligence.
- **Megaprojects:** game-changing projects, each worked on at a planet every empire sees and can
  capture: the Aegis, the Deep-Space Array, Lightspeed Travel, Orbital Lances and Cryptocurrency.
- **The endgame** (`docs/ENDGAME.md`): beaten rivals surrender, a dominance victory (a new-game option), fleets that
  attack an area on their own, and an option to fight only the bigger ship battles in 2D.
- **Species** (`docs/SPECIES.md`, stages 1–3): five species, each with a trait, its own habitability
  and homeworld type, its own ships and ground units, and two techs of its own, chosen on the start
  screen.
- **Online play** (`docs/MULTIPLAYER.md`): friends play one galaxy from their own devices, by link or code,
  peer to peer (Trystero), every device running the same game in lockstep: a lobby, pausing with a ready
  vote, saves to continue or rejoin, and AI empires alongside. See Online play below.
- **Campaign** (`docs/CAMPAIGN.md`): the campaign screen, the engine (missions, goals, story beats,
  hints, locks, the sentinels, scripted doings, a story choice) and all five species' campaigns, the
  finale last (25 missions, the tutorial first).
- **Screens:** start screen (with Continue, Start new game and its dialog, Campaign, Play online and the lobby, How to play, version), galaxy map, top bar,
  system panel, fleet panel, fleet list, planet view, research panel, diplomacy panel, event log, battle report, atomic
  bomb targeting, random event dialog, notices for rejected orders, options and the end
  screen.

**Next:** see the [Roadmap](#roadmap). A known gap: rush buying, administration, colony
development, festivals and the AI's larger fleets put a long game's credits to use, but the biggest empires
still end a long game with tens of thousands in hand.

## Rules and decisions in detail

### Economy and colonies

- **Start:** each empire also gets 200 credits, 100 alloys (`START_CREDITS`,
  `START_ALLOYS`) and one Scout (`START_SHIPS`), all in `src/game/data/empires.ts`. Scouts can't be built (`SHIPS.scout.notBuildable`,
  `isBuildable`; `error.notBuildable`): that one is for early scouting and exploration, and the shipyard doesn't list it.
  In 8 AI games of 1,000 days the AI ended with 7.2 colonies an empire rather than 7.6.
- **Paying:** buildings and ships are paid in full when queued. Cancelling refunds in
  full. Demolishing refunds nothing.
- **Population** is fractional (shown with one decimal). Each whole unit staffs one
  building. Over the cap (e.g. after demolishing a dome), population shrinks by the
  growth amount until it fits again.
- **Fortress** (the building `defenseBattery`, shown as Fortress; it was the Defense Battery): at most 5 a colony
  (`maxPerColony`), built or queued, like the one Shipyard; a colony over it in an older save keeps them but builds no
  more. The AI never wants more than 4.
- **Anti-gravity tanks** (`GRAV` in `data/combat.ts`; design in `docs/superpowers/specs/2027-01-01-grav-tanks-design.md`):
  the Grav Tanks research (Expansion, forking off Improved Drives, 1,000; `expansion` costs its own list in
  `BRANCH_COSTS`, 120, 1,000, 600, 1,000, 1,600, 300, 600, 1,000) unlocks the Grav Transport (`SHIPS.gravTransport`: 70 credits, 60 alloys,
  12 days, hull 30, speed 0.25, upkeep 0.6; Spawning Pools halves its price too). It lands `GRAV.troopsShare` (0.8) of a
  Troop Transport's troops for the species (`invasionTroops` sums both kinds; `isTransport`), invades alone or beside
  Troop Transports, and survivors crew Grav Transports first, then Troop Transports, the healthiest first. In 2D one grav
  tank (`GroundKind` `'gravTank'`) lands per Grav Transport after the tanks: `GRAV.speed` (1, was 1.3: too strong with the tank upgrades) × a tank's speed, not
  slowed by rough ground, flying over buildings (`flies`: no steering round them, no `keepOut`, a move order ends on
  one), shots still blocked by buildings, `GRAV.toughness` (0.7) × a tank's hit points (its troops count in full while it
  stands, `groundResult`); drawn as its species' tank over a cyan lift field, leaving no tracks. The AI doesn't build
  them. A silhouette per species in `tactical/shapes/`. Online: `PROTOCOL_VERSION` 6.
- **Tank upgrades** (`TECH_EFFECTS.ground*`, `Modifiers.ground*Multiplier`): three Expansion techs after Grav Tanks, on its
  lane: Tank Plating (600: +25% hit points), Heavy Cannons (1,000: +25% damage), Fire Control (1,600: +25% weapon range).
  They apply to the researcher's tanks, grav tanks and defense turrets in 2D ground battles (`createGroundBattle`'s
  `unit`; each unit keeps its `range` and `hpPerTroop`, so `groundResult` turns hit points back into full troops).
  In a simulated invasion Tank Plating and Heavy Cannons each count the invader's troops ×1.15 (`groundTroopsMultiplier`,
  in `invade`; survivors are still capped at the troops landed); range does nothing there, and turrets stay 1 troop. The
  AI researches Grav Tanks and the three after Defense Turrets (`AI_RESEARCH_ORDER`).
- **Defense turrets** (`turrets.ts`, `TURRET` in `data/buildings.ts`; `buildTurret`; design in
  `docs/superpowers/specs/2027-01-01-defense-turrets-design.md`): after the Defense Turrets research (Military, after
  Composite Armor, 600), up to 4 at the corners of any building but a Fortress (`Tile.turrets`, a mask of corners 0
  north-west to 3 south-east; optional, so older saves load). A turret is queued like a building (`ConstructionOrder`
  with `building: 'turret'` and `corner`; `orderDef` prices it for refunds and rushing): 15 credits, 10 alloys, 4 days,
  no worker, 0.1 credits a day upkeep (in `ColonyReport.upkeep`). It goes with its building (`clearTile` wherever a
  building is removed: demolished, razed, struck, sabotaged, bombed; a turret queued on a demolished building is
  refunded, one finishing on a building gone is refunded too) and stays when the colony changes hands. **Invasions:**
  each counts as `TURRET.troops` (1) defender (`groundTurrets`, `defendingTroops`); a simulated invasion destroys the
  share of them the troops broke (all on a win); in 2D each is a unit of kind `'turret'` at its corner (`turretPoint`
  with offset 1), an immobile tank (`isStationary`, a tank's range and reload, a 1-troop defender's hit points and
  damage), drawn as a small gun that aims; destroyed ones (and those on a razed building) come back in the result's
  `turretsLost` (tile × 4 + corner, validated like `buildingsLost`). **Planet view:** the Turret tool in the build
  palette; a click puts one at the corner clicked if free (`SurfaceTile` reports the quarter), else the first free;
  drawn at the corners in the colony view, queued ones faint (`Battlefield.turrets`); the tile line counts them. **AI**
  (`planTurrets`, after construction on its turns): at a threatened colony with its Fortresses up and nothing queued, one
  turret a turn, at most `AI_TURRETS_PER_BUILDING_SHARE` (1) × the colony's buildings in all (`aiTurretCap`: 12 buildings, 12
  turrets) and `AI_TURRETS_PER_BUILDING` (2) on a building, on the
  buildings nearest the surface's left and right edges (where invaders land), one building's pair before the next. Online:
  `PROTOCOL_VERSION` 5. In 16 AI games of 1,200 days (large surfaces) against the commit before: captures 0.98 → 0.86 per
  100 days, battles alike.
- **Staffing order:** the oldest buildings get workers first (`Tile.builtAt`, then tile
  index), so the newest go unstaffed. A new colony's Shipyard often has no worker at
  first: ships can be queued, but they don't progress (the shipyard panel says so).
- **Bankruptcy:** while credits are negative at the daily update, buildings other than
  Trade Hubs are switched off in a seeded random order until the day's credit balance is
  no longer negative. Switched-off buildings neither produce nor cost upkeep, and
  construction and shipbuilding pause. A log entry marks going broke and recovering.
- **Batches:** the ×5 button next to a ship in the shipyard panel (or Ctrl/Cmd-click on the
  ship) queues 5 of it, as many
  as the empire can pay for (ordinary `buildShip` orders; it stops at the first refusal).
- **Continuous production** (the ♾ button next to a ship in the shipyard panel, or
  Shift-click on the ship; `setRepeatShip`):
  `Colony.repeatShip` makes the daily update queue another of that ship whenever the
  colony's ship queue is empty, paid as usual. When the empire can't pay, it waits and
  tries the next day. ♾ or Shift-click again (or "Stop" in the ship queue) turns it off.
- **Rally point** ("Send new ships to" under the shipyard, `RallyPointPicker`;
  `setRallyPoint`): `Colony.rallyPoint` is a planet in any charted system other than the
  colony's own (the picker offers the empire's other colonies). Each ship finished there
  forms its own fleet as usual and sets off for that planet's system at once
  (`advanceQueues` in `economy.ts`), so it isn't merged at the Shipyard; "Merge fleets that
  meet" merges it on arrival. A rally point to a colony lost since stays until changed. A
  captured colony starts without one (unless retaken: see below). The AI doesn't use it.
  **Rally ships here…** (in the planet view of any colony of the player's, and the system panel;
  `RallyHereDialog`) sets it for several shipyards at once: it lists the player's other colonies
  with a Shipyard, nearest first, with their current rally point; those within 6 lanes start
  ticked (all, if none is), and it gives each ticked one an ordinary `setRallyPoint` (to this
  colony, or none with "Keep them home"). Rallying here also clears this colony's own rally point, so
  its new ships stay (a note says so, and the button works with none ticked).
- **Retaken colonies** (`colonyOrders.ts`): when an empire loses a colony (captured or
  seceded), its ship queue (the ship types), continuous production and rally point are kept
  for it in `GameState.rememberedOrders` (by planet, then former owner; `rememberOrders` in
  `state.ts`). At the next daily update after that empire takes the colony back,
  `restoreOrders` gives them again as ordinary commands: the rally point, then each queued
  ship, paid as usual and stopping at the first one refused (credits, tech, limits), then
  continuous production. The memory is used up either way, and `log.ordersRestored` says
  how many ships were queued again. Every empire, the AI included, is treated alike.
- **Rush buying** (the ⚡ button next to the head of the construction or ship queue;
  `rush`): pays `rushCost` (`economy.ts`): `RUSH_COST_FACTOR` (2) × the item's credits +
  alloys × (days left − 1) ÷ its days, in credits. The head is set to 1 day left, so it
  is finished at the next daily update (if it would progress at all: a staffed Shipyard,
  not besieged, not bankrupt). Nothing to rush with 1 day left (`error.nothingToRush`).
  Cancelling a rushed item refunds its price, not the rush. On touch the button needs two
  taps, like cancelling.
- **Build modes** (`autoBuild.ts`, `AUTO_BUILD` in `data/economy.ts`; `setBuildMode`): `Colony.buildMode`
  (optional; absent means manual, so older saves load) is `manual`, `economy` or `defense`. Daily
  after the economy (`dailyAutoBuild`), each colony with `economy` or `defense` and an empty
  construction queue starts one building chosen by the AI's own rules (`chooseBuilding`, which the
  AI uses too), placed by `freeTile`, if its empire keeps `AUTO_BUILD`'s reserve (150 credits, 50
  alloys) after paying. Unlike the AI it never builds Shipyards, and it judges threats by what its
  empire sees now (`threatenedNow`: armed enemies within `AI_THREAT_RANGE` lanes in sight), not by
  a memory. `defense` first puts up 4 Fortresses (while there are workers for them). The
  player can still place buildings by hand; demolished ones may be built again. Captured colonies
  start manual, and seceding ones go back to manual. The store gives new colonies the option "New
  colonies" (`settings.newColonyBuildMode`: ask, or a mode; `newColonyModes`): a mode is set at
  once on colonies founded or taken, and on the homeworld a new game starts with (`startingColonyModes`;
  solo and online, not in missions); with ask, a founded colony pauses the game and waits in
  `buildModeQueue` for `BuildModeDialog` (a choice resumes; its tick makes the choice the new
  default; ✕ or Space leaves it manual). The planet view has a Strategy drop-down (`BuildModeControl`; the build
  mode is shown as the colony's strategy), beside Taxes above the colony's details, and the system panel tags such colonies.
- **Development** (`development.ts`, `DEVELOPMENT` in `data/economy.ts`; `develop`): a colony's
  `Colony.development` (optional; absent means 0, so older saves load) rises a level at a time, up to
  5, for `developmentCost`: 500 × 2^level credits (500, 1,000, 2,000, 4,000, 8,000: 15,500 in all;
  through `creditPrice`, so alloys with Cryptocurrency), not while besieged (`error.colonyBesieged`)
  or at the top (`error.fullyDeveloped`); `log.colonyDeveloped`. Each level gives +2 morale (the
  `developed` factor) and +5 maximum defense (`maxDefense`). It stays with the planet when the colony
  changes hands. Stability rather than income on purpose: a first version adding 10% building output a
  level raised AI treasuries (it paid for itself), the opposite of a credit sink. The planet view shows
  the level with a Develop button (`DevelopmentRow`), the colonies table a column. The AI
  (`planDevelopment`, on its turns and daily between them) buys one level a day, the least developed
  colony making the most first, while `AI_DEVELOP_RESERVE` (3,000, as much as `AI_BOLD_CREDITS`) stays
  in hand. In 8 AI games of 1,500 days against the rules before it: the richest empire's treasury at
  the end fell from 146k to 69k (the mean from 23k to 19k), secessions from 81 to 9, captures from 145
  to 114 and battles by about a quarter, since the AI builds an extra warship per 750 credits in hand
  (`AI_CREDITS_PER_EXTRA_WARSHIP`) and now holds fewer.
- **Tax rates** (`taxes.ts`, `TAX_RATES` in `data/economy.ts`; `setTaxRate`): `Colony.taxRate` (optional; absent means
  normal, so older saves load) is `festivals`, `low`, `normal`, `high` or `harsh`: the tax levied is ×0 / ×0.5 / ×1 /
  ×1.5 / ×2 of `TAX_PER_POP`, and morale +15 / +5 / 0 / −10 / −20 (the `festivals`, `lowTaxes`, `highTaxes`,
  `harshTaxes` factors). Festivals also cost 0.3 credits a person a day (`ColonyReport.festivals`, summed in
  `EmpireReport.festivals` and taken off the day's net, so paid in alloys with Cryptocurrency; a line in the credits
  breakdown). An empire out of credits at the daily update ends its festivals first (`endFestivals`, beside
  `stopFunding`; `log.festivalsEnded`). A colony changing hands goes back to normal. The planet view has a Taxes
  drop-down (`TaxRateControl`, its line from `taxRateHint` in `taxText.ts`), the colonies table a column and a setting
  for ticked colonies. The AI (`planTaxes`, on its turns; `AI_TAXES`): festivals everywhere from 5,000 credits, kept
  until below 2,500; a colony in unrest festivals while `AI_RUSH_RESERVE` is in hand, else low; high taxes below 100
  credits while the day's credits are negative, kept until 400; never harsh. In 40 AI games of 1,500 days: the mean
  treasury of surviving empires at the end fell from 12.9k to 8.7k (the median 5.5k to 5.2k, the richest still ~78k),
  secessions from 0.06 to 0 per 100 days, captures alike. Online: `PROTOCOL_VERSION` 4.
- **Renaming the empire** (`rename.ts`; `renameEmpire`): a new name (trimmed, 1–`EMPIRE_NAME_MAX`
  characters, not the current one) costs `RENAME_COST` (50 credits per unit of population in all
  its colonies, at least 500; `renameCost`, paid through `creditPrice`, so in alloys with
  Cryptocurrency). The name replaces any generated title (`title: null`), and `log.empireRenamed`
  records it. The player opens it by clicking their name in the top bar; the AI doesn't rename. Not in a
  campaign mission (its empire has the story's name): `validateRename` answers `error.locked`, the store won't
  open the dialog, the menu hides Rename empire…, and the top bar's name and N do nothing.
- **Naming colonies** (`rename.ts`; `renamePlanet`): one place, one name. A planet is named after its system
  (`planetName` in `i18n/message.ts`), with its orbit as a numeral only where a system has more than one planet. Its
  owner can give it a name of its own, free (`Planet.name`, optional, so older saves load; 1–`PLANET_NAME_MAX` (24)
  characters, trimmed; an empty name drops it), in missions too; it stays with the planet when it changes hands. A
  system whose only planet has a name goes by it everywhere (`systemName`: map labels, panels, messages). The planet
  view's ✎ (`PlanetNameEditor`) edits it. The AI doesn't name colonies.
- **Administration** (`administrationCost`, `ADMINISTRATION` in `data/economy.ts`): every
  colony beyond the first 5 costs credits a day, 0.3 × (colonies − 5)², so big empires pay
  for their size. It is part of `EmpireReport.credits` (`administration`), and the top bar's
  credits open a breakdown of the day's credits (`CreditsBreakdown`).
- **Adjacency bonuses** (`ADJACENCY` in `data/buildings.ts`, `hasAdjacencyBonus` /
  `neighbourTiles` in `economy.ts`): a working building with at least one finished building
  of the right type sharing a side gets its bonus once: Mine +0.5 alloys next to a Mine, Trade
  Hub +1 credit next to a Habitat Dome, Research Lab +1 next to a Research Lab, Defense
  Battery +10 defense next to a Fortress. The surface marks such tiles ✦, the tile
  line names the neighbour, and the build palette lists the rule. The AI places buildings
  where they get the bonus when it can.
- **Morale** (`moraleOf` in `economy.ts`, numbers in `data/morale.ts`): each colony has a
  morale of 0–100 worked out from its conditions every time (no state): base 50, capital
  +10, room to grow (population ≤ 80% of the cap) +5 or crowded (at the cap) −15, 2+ idle
  workers −10, a staffed Fortress +5, foreign agitators −15 (see Espionage), an armed enemy fleet in orbit −10 or besieged
  −25, −2 per colony beyond the 5 free ones (down to −20), and +2 per development level. Building output (not
  defense, not tax) is multiplied by `moraleOutput`: 1 + (morale − 50) × 0.005, so ×0.75
  to ×1.25. `ColonyReport.morale` / `moraleFactors`; the planet view lists the reasons.
- **Random events** (`events.ts`, numbers in `data/events.ts`): after the economy each
  day, from day `EVENT_GRACE_DAYS` (100) on, each empire still in the game has a 2% chance of one event, but never within
  `EVENT_GAP_DAYS` (60) of its last (`Empire.lastEventAt`, optional; about one every 110 days, `EVENT_AVERAGE_DAYS`), picked
  by weight among those that can happen to it right now. Amounts follow the empire's size,
  so events still matter late in a game: days of its daily income (tax, building credits,
  trade) or alloy output (`dailyIncome` in `economy.ts`), or a share of a colony's cap, each
  with a minimum. Trade windfall (`WINDFALL`: 3 days of income, at least 40), alloy cache
  (5 days of alloy output, at least 30), research breakthrough (25% of the current project),
  settlers (10% of the colony's cap, at least 1, where there is room), ore discovery (a plain
  tile becomes ore), derelict ship (the best of Frigate, Destroyer, Cruiser and Battleship the
  empire can build, at a colony), ancient ruins (a rough tile becomes plain, plus 2 days of
  income, at least 60), refugees (15% of the cap, at least 2, at any colony, even past its
  cap, which then shrinks back), a merchant (see below), and the bad ones (`BAD_EVENTS`,
  shown as warnings): epidemic (−20% population of a colony of 3+), meteor strike (destroys
  a building, never a Shipyard), embezzlement (−15% of 500+ credits, but at most 10 days of
  income, at least 75: `EMBEZZLEMENT_CAP`), solar flare (in a system where the empire has a
  fleet stopped, every ship, whoever owns it, loses `SOLAR_FLARE_DAMAGE` (30%) of its full
  hull, keeping at least 1), mutiny (a ship deserts from a fleet of 2+ ships that is
  `MUTINY_MIN_LANES` (3) or more lanes from all the empire's colonies and not in a battle;
  it counts as lost), pirate raid (see below). Each logs `log.event.<name>` (the derelict ship's
  entry also names its new `fleet`). Every effect is
  immediate, so events keep no state (except the merchant's offer and pirate orders). The AI gets them too. They can be switched off for a
  new game (`GameOptions.randomEvents`, a toggle in the new game dialog; absent means on).
  Rule tests run without them (`OPTIONS` in `__tests__/helpers.ts`).
- **Event dialog** (`RandomEventDialog`): with the auto-pause option for random events on
  (default), one that strikes the player pauses the game and opens a small dialog
  (`randomEventId` in the store, set by `newRandomEvent` in `advance`): its title, the log
  text, and a button to what it touched: the planet (opens the planet view), the found ship
  (selects its fleet), the fleet a ship deserted (mutiny), the system (solar flare) or the research panel (breakthrough). Credit and alloy events have
  none. Continue (or Space) closes it and resumes; ✕ or a click outside closes it
  and stays paused.
- **Popup keys** (`useDialogKeys`, letter keys heard before the game's own while a popup is open): Y accepts and N
  declines in `ProposalDialog` and a merchant's card in the event dialog (`MerchantOfferCard`'s `shortcuts`, not in the planet
  view), G is the event dialog's button to what it touched, T `WarWarningDialog`'s Open Diplomacy, M / E / D
  `BuildModeDialog`'s modes; Space stays Later or Continue (`closeTopPanel`).
- **Merchants** (`merchants.ts`, numbers in `data/events.ts`): the `merchant` event docks
  a trader at one of the empire's colonies with one `TradeOffer` in `GameState.offers` (at
  most one per empire, so no second merchant while one waits): a warship for
  `MERCHANT_SHIP_MARKUP` (1.5) × its credits + alloys in credits, preferably one the empire
  can't build yet; alloys at 1.5 credits each; or (with twice the amount in stock) credits
  for its alloys at 1.2 each. The alloys are 10 days of its alloy output, at least 100,
  rounded to tens (`MERCHANT_ALLOYS`, `MERCHANT_ALLOY_PRICE`). `acceptOffer` pays and delivers (a ship forms its own fleet at the colony;
  `log.merchantDeal.<kind>`), `declineOffer` sends it away (both `error.offerGone` once it
  left). It leaves after `OFFER_DAYS` (20; `expireOffers`, daily before the events,
  `log.merchantLeft`), or silently once the colony changes hands. The event dialog shows
  the deal with Accept / Decline / Later (`MerchantOfferCard`), and so does the planet
  view ("Merchant in orbit") while it waits. The AI (`planOffers`, every day) takes a ship
  while keeping `AI_RUSH_RESERVE`, buys alloys below `AI_MERCHANT_ALLOYS.low` and sells
  them above `.high`.
- **Pirates** (`pirates.ts`, numbers in `data/pirates.ts`): the `pirateRaid` event (weight 6,
  from `PIRATE_START_DAY` (120)) puts a pirate fleet in a system with no colony and no fleet
  2–3 lanes from the nearest of the victim's colonies (`raidSystems`), worth
  `PIRATE_POINTS` (`raidPoints`: 3 + day ÷ 100, or 30% of the victim's own fleets in
  Frigates of equal strength if that is more, up to 80) of Frigates (1), Destroyers (1.5,
  from day 300), Cruisers (3, from day 500) and Battleships (9, from day 900), picked at
  random weighted by points so big raids bring heavier ships (`raidShips`). The victim gets `log.event.pirateRaid` even
  without sight of it (the dialog shows the system).
  - **The faction:** one pseudo-empire, `PIRATE_ID`, created with the first raid
    (`Empire.pirate`; `empireName` gives it its own name). It is in `state.empires` (fleets
    need an owner) but never in `empireOrder`, so it has no economy, AI, sight or events,
    is never eliminated, doesn't count as a rival and never owns colonies. `logEvent`
    ignores it. Combat sorts it after the empires (`turnRank`); the battle views take
    colours from every empire.
  - **Orders** (`GameState.pirates`, by fleet: victim, target, `leavesAt`, plundered;
    `dailyPirates`, daily after the AI): a docked raid sails at the victim's colony with the
    lowest defense within `PIRATE_RANGE` (4) lanes (chosen again if that colony changes
    hands), fighting by the usual rules on the way. While it besieges its target, the
    victim loses `PLUNDER_PER_POP` (2) × population credits a day (`log.piratesPlunder`
    once, a warning). After `PIRATE_STAY_DAYS` (40), or with no target left, it vanishes
    once out of battle (`log.piratesLeft` if the victim sees it).
  - **Bounty:** when a battle ends (`endBattle` → `payBounty`), every pirate ship it cost
    them pays `PIRATE_BOUNTY` (40) credits to each other side (`log.pirateBounty`).
  - **Tuning:** in 1,500-day AI games, 3–17 raids (with events at least 60 days apart from day 100; 10–27 before),
    about half plundering a colony before being destroyed or leaving. Scaled to the victim's navy, late raids are 14–16 heavier
    ships (before day 500, while only Frigates and Destroyers exist, up to ~35 small ones). The AI treats pirate
    fleets like any threat it has seen.
- **Unrest and secession** (`unrest.ts`, numbers in `data/unrest.ts`; part of random
  events, so off with them, unless `GameOptions.unrest` (a campaign mission's) says otherwise): `Colony.unrest` counts days of unrest. Each day after the
  events, it rises by 1 while the colony's morale is below `UNREST_MORALE` (15) and falls
  by `UNREST_RECOVERY` (2) otherwise. Reaching `UNREST_WARNING_DAYS` (30) logs
  `log.colonyUnrest` (a warning). From `SECESSION_DAYS` (60) on, it breaks away with a
  `SECESSION_CHANCE` (5%) a day, unless it is its owner's homeworld or an armed fleet of
  its owner is stopped there (`canSecede`). It joins the empire with an armed fleet in its
  system, or else the nearest one by lanes (`secessionTarget`), keeping its population and
  buildings; queues, orders, defense and unrest are reset (`secede`; `log.colonySeceded`,
  a warning that counts as "A colony is lost" for auto-pause, and `log.colonyDefected`).
  The planet view shows the player's unrest under morale. In AI games it is rare (0–4
  secessions in 1,500 days; at 20, built-out colonies of mid-sized empires were all in
  unrest, with up to 23 secessions), since the AI answers unrest with a Fortress, then a
  Habitat Dome. The plan for more events is in `docs/EVENTS.md`.

### Fleets and sight

- **Sensors:** colonies see 1 lane, Scouts 2, other ships 1 (`SHIPS[…].sensorRange`). A
  fleet in the middle of a lane sees from both of its ends. Sight is recomputed only when
  something it depends on changes (`visibilityInputsChanged` in `visibility.ts`): who holds each colony,
  techs, or a fleet's owner, ships, system or lane; `step` and `applyCommand` both check it (the daily update
  recomputes it regardless).
- **Movement:** speed is in lanes per day, so routes minimise lane count. A redirected
  fleet first finishes its current lane, unless the order sends it back where it came
  from, in which case it turns around. "Stop" halts at the next system.
- **Free flight** (`GameOptions.freeFlight`, a switch in the new game dialog and the lobby, on by default; never in
  missions; `FREE_FLIGHT` in `data/galaxy.ts`; `movement.ts`): a fleet may also fly straight to a charted system with no
  lane to it, up to `range` (2) median lane lengths away (`canJump`, both ends charted by its empire). Such a hop is
  one step of the route like a lane, but takes `slowdown` (2) × its length in median lanes as long (`hopLength`; a lane
  is 1). `findRoute` (Dijkstra over lanes and such hops, by time) gives every route through `routeTo`, so the player,
  the AI, patrols, guards and rally points all use it; `routeDays` gives ETAs. Everything else treats the hop as a lane:
  battles where fleets meet on it, sight from both ends, interception at systems. Sensor and other ranges are still
  counted in lanes. Without the option, movement and routes are exactly as before (the same loop, `findPath`).
  On the map: a route's legs of free flight are drawn in longer, brighter dashes, and the player's one selected fleet
  shows faint dotted lines to every system it could fly straight to from where it stands, or its next stop, faster
  than along the lanes (`freeFlightShortcuts`: hopLength below the lane hops; `drawJumps`).
- **New ships** join the last of their empire's fleets stopped above the planet (the
  last in the system panel's list), or form a new fleet if there is none (ships sent to a
  rally point don't). For the
  player this is done by the store with `mergeFleets` orders (`newShipMerges` in
  `game/fleets/autoMerge.ts`); the AI keeps its new ships separate, since it sorts its fleets by
  role.
- **Fleet panel:** ships are grouped by type ("Frigate ×2", with the total hull of the
  group). Splitting uses a − n + counter per type (holding − or + repeats, faster and
  faster: `HoldButton`) and takes the most damaged ships of each
  type first, so damaged ships can be sent home for repairs. Fleets of one type are named
  the same way ("Troop Transport ×3").
- **Disbanding** (`disbandShips`): ships are gone with no refund, and not counted as losses; not
  during a battle. The fleet panel's Disband button (two clicks) takes the ships chosen with the
  split counters, or the whole fleet. A bankrupt AI disbands the ships with the least attack for
  their upkeep until it can pay off its debt in `AI_DEBT_DAYS` (60; `planDisband`).
- **Several fleets at once** (`store/selection.ts`): `fleetGroup` in the store holds two or more of the
  player's fleets (else it is empty and `selectedFleetId` is the only one). Shift-click on the map,
  the fleet list or the system panel adds or removes one (`toggleFleet`), Shift-drag on the map
  boxes them (`addFleets`), and the fleet list has checkboxes, for touch. Sending fleets (right-click,
  long press, F, "Send … here") sends all selected (`sendFleets`, `issueAll`: valid orders are
  applied, and a notice shows only if none was). `FleetGroupPanel` replaces the fleet panel.
  `refreshSelection` follows merges and drops lost fleets.
- **Patrols** (`patrol.ts`; `setPatrol`): `Fleet.patrol` (optional; absent or null means none,
  so saves from before it still load) holds two systems and the one it heads for. Every tick
  before movement, a stopped patrolling fleet sets off for that end, or turns back to the
  other once there (`patrolFleets`), unless a battle is fought in its system or an armed
  enemy fleet is there: it stays to fight, and can't slip away from an interception. A
  move or stop order ends it, and so does `setPatrol` with `null` (the fleet goes on to
  where it was heading). Patrolling fleets take no part in automatic merges (new ships and
  arrivals). The fleet panel's "Patrol…" starts picking on the map (`patrolPick` in the
  store, `PatrolPickBanner`; Esc cancels): a click picks the first system, a second the
  other; the map rings the ends in amber (`drawPatrol`). The AI doesn't patrol.
- **Defending an area** (`guard.ts`, numbers in `data/guard.ts`; `setGuard`): `Fleet.guard` (optional,
  like `patrol`) holds its post and whether it retakes lost colonies. Daily after the AI
  (`dailyGuards`), the fleet goes where the first of these says (`goalOf`): an armed enemy where it
  is stopped: stay and fight, or fall back to its nearest safe colony from one over 2× as strong;
  hull below 50%: the nearest safe Shipyard, until 95%; an enemy fleet in sight within
  `GUARD_RANGE` (3) lanes of its post that it is at least as strong as (those at its own colonies
  first, never at enemy colonies); with `retake`, a lost colony there that it can take (troops
  enough, or the Orbital Lances), which it then invades or bombards (`takeColony`); its post (or
  a safe colony while an enemy too strong holds it). It knows only what its empire sees and is
  moved directly (a move order would end it). Move, stop, patrol and bombard orders end it. Such
  fleets take no part in automatic merges. The AI doesn't use it. `GameState.lostColonies`
  (optional; `noteLostColony`, on capture and secession) keeps, by planet and loser, who took it,
  until the loser has it back. The fleet and group panels' Defend area button sets it, with
  retaking on; the map rings the selected fleet's post in amber.
- **Attacking an area** (`docs/ENDGAME.md`; `Guard.attack`, optional): the same standing order, which after lost
  colonies also goes for enemy colonies in its area (`enemyColonies`: charted systems, empires at war) that it can
  besiege (`canBesiege`: the colony's defense and the enemy fleets seen there at most `GUARD_ATTACK_RATIO` × its
  strength), nearest first; there `takeColony` invades with its own troops once the colony is besieged, or bombards with
  the lances, or else it holds the siege. The fleet and group panels' Attack area button sets it (post: its destination,
  or where it is; retaking on); the map rings the post in red, and the panels say "Attacking around …".
- **Space bases** (`fleets/bases.ts`; `SHIPS.spaceBase`, `stationary`, `isStationary`, `BASES_PER_PLANET` in
  `data/ships.ts`; needs Orbital Platforms): a ship type with speed 0, built at a Shipyard, at most
  `BASES_PER_PLANET` (3) at a planet, in orbit and queued alike (`basesAt`, `baseLimitReached` → `error.baseLimit`;
  cancelling frees a place). Never built continuously (`error.noRepeatBase`). A finished base joins its empire's
  base fleet at the planet (`baseFleetAt`, in `advanceQueues`), else forms one, and ignores the rally point. A base
  fleet (`isBase`) takes no move, patrol or Defend area order (`error.stationary`), merges only with other base
  fleets, and is left out of automatic merges, Withdraw, the fleet list and Page Up / Down. Otherwise it is a fleet
  stopped there like any other: it fights every battle in its system, intercepts fleets passing through, and blocks
  secession. **No invasion** while the colony's owner has armed bases in orbit (`basesDefend` → `error.basesDefend`).
  **Scuttled** (`scuttleOrphanBases`, after every command and daily, `log.basesScuttled`) once its owner holds no
  colony in its system (captured, seceded, bombed, shattered). **Combat:** heavy; every attacker uses its
  `damageVs.planet` against it (`damageAgainst`), so Siege Monitors deal ×3. In 2D (`RANGE.spaceBase`, 680, against
  300 for a Battleship, on a battlefield 1,200 wide) it is the biggest ship (`SHIP_SIZE` 46, a Battleship 28), starts in a
  column of its own behind its side's other ships, never moves (others make way for it) and turns to its target. **Map:** each base circles its planet in its species' silhouette (`drawBases` in
  `galaxyRenderer.ts`; while time runs, like the planets), not in the row of fleet icons; the base fleet's marker is
  its planet (clicked to select it, its lasers start there). **AI:** `contextFor` leaves base fleets out of its fleet
  plans; `observe` doesn't count enemy bases as threats but notes their strength with the colony
  (`SeenColony.bases`, optional), which `targetStrength` adds; `planShipyards` queues one base at a time where
  `basesWanted` (`AI_BASES`: 2 at a threatened colony, 1 at the capital once it has `AI_RUSH_CREDITS`) is more than it
  has, if its income covers the upkeep. Bases don't count as warships for its escorts. **Upgrades:** Orbital Platforms II and III (1,600 and 2,400, open
  right after it) multiply bases' hull and attack by 1.25 and 1.5 (`TECH_LEVEL_EFFECTS.baseMultiplier`,
  `Modifiers.baseMultiplier` in `maxHull` / `shipAttack`), bases already built too (`addResearch`); the AI has them in
  `AI_RESEARCH_ORDER`.
- **Enemy arrivals:** when a fleet stops in a system, every other empire with a colony there
  gets `log.enemyFleetArrived` (`moveFleets`; fleets passing through don't count).
- **Interception** (`moveFleets`): a fleet that reaches a system it would pass through is
  stopped there when an armed enemy fleet is in it, stopped before this tick or reaching
  it in the same tick. Its route is dropped (the player orders it on again), and it fights
  at the next daily update like any docked fleet. Both sides get a log entry
  (`log.fleetIntercepted`, a warning, and `log.fleetBlockaded`). Two armed fleets crossing
  a system together both stop; an unarmed fleet stops nobody, so a Scout can't blockade.

### Commands

- `validateCommand(state, cmd)` returns a `GameMessage` or null, and
  `applyCommand(state, cmd)` returns the state unchanged for invalid commands. The store's
  `issue(cmd)` applies commands immediately rather than queueing them. That is still at a
  tick boundary, because the loop only steps between frames. Rejections show as a notice.

### Combat

- **Timing:** battles are fought once per game day, at the daily update, before the
  economy (`dailyCombat` in `combat.ts`). Only docked fleets fight in systems; fleets
  passing through a system with an armed enemy fleet are stopped there first (see
  Interception).
- **Battles on hyperlanes** (`engageOnLanes` after every tick's movement, fought in
  `dailyCombat`): two fleets of different empires on the same lane meet when their order
  along it flips during a tick (head-on or overtaking) or they come within 0.02 of a lane,
  provided one of them is armed. Both stop at the meeting point and a `LaneBattle` starts
  (`GameState.laneBattles`, with the lane, the point and the fleets); later fleets
  reaching it join in. Engaged fleets don't move. It is fought a round a day like an
  in-system battle (same `battleRound`), but with ships only. When over, the report is
  filed under the nearer system and the survivors carry on along their routes. Always
  simulated (even with 2D battles on). The map shows a pulsing ring at the spot.
- **Who shoots whom:** ships fire at enemy ships and at enemy colonies that still have
  defense (enemy: at war, see Diplomacy). Colonies fire at enemy ships only, with `PLANET_ATTACK_PER_DEFENSE` (0.2) ×
  their current defense, so two colonies in one system never fight each other. Unarmed
  fleets alone never start a battle. Each volley is split over its targets in proportion
  to their hull or defense, and all volleys of a day land at the same time.
- **Defenseless fleets** (`routDefenseless` in `combat.ts`): an empire whose ships there are all unarmed, with no colony
  with defense there and no Suicide Bomber, is defenseless. Facing an enemy's armed ships (not a colony's guns alone, which
  only wear them down as before), all its ships are destroyed in the battle's first round, in systems and on lanes alike,
  counted as lost in the report and the empire's losses; the battle ends if no one else fights. So a fleet of troop
  transports, colony ships or scouts caught by warships is won at once. In 8 AI games of 1,500 days: battles per 100 days
  rose from 10.8 to 16.3 (each such catch is a battle), captures fell from 1.63 to 1.33 (the AI sends troop transports
  alone to sieges), and none of the 8 ended with one empire left (2 before).
- **Counters** (`SHIPS[…].size` and `damageVs` in `data/ships.ts`, `damageAgainst`): every
  ship is `light` or `heavy`, and its attack is multiplied by `damageVs` against light
  ships, heavy ships or planetary defense: Frigate ×1.5 vs heavy, Destroyer ×2 vs light,
  Siege Monitor ×3 vs defense but ×0.5 vs ships. In `battleRound` a side's volley has one
  random roll and one gun per ship type (`fleetGuns`); the hull-weighted share of each
  target is the sum of every gun's attack × its multiplier for that target. Colonies' guns
  are plain. The 2D engine multiplies each shot the same way. The shipyard and the How to play
  ship table show each ship's class and bonuses (`damageBonuses`).
- **Defense:** a colony starts at `BASE_DEFENSE` (10). Its maximum is 10 + 20 per staffed
  Fortress + 5 per development level. It regains 5 per day while no enemy fleet (armed or not) is docked in
  its system.
- **Sieges:** a colony is besieged while its defense is 0 and an enemy fleet is in the
  system (`isBesieged` in `state.ts`). A besieged colony produces nothing (tax and upkeep
  still apply), and it doesn't grow or build. The battle itself ends once nobody can
  hurt anybody, but the siege lasts as long as the enemy fleet stays.
- **Battle reports:** `GameState.battles` holds battles in progress, one per system.
  When one ends it becomes a `BattleReport` in `battleReports` (the last 30 are kept),
  with the ships each side brought (including late arrivals), its losses, the defense it
  lost and its outcome. The victor is the one side still armed in the system; with none
  or several, it's a draw for those still armed. Every side gets a log entry with
  `params.report`, and clicking it in the event log opens the report.
- **Invasion** (`invade` command): every Troop Transport in the fleet lands 5 troops.
  Troops win only with _more_ than the defenders (`defendingTroops`): population × 1, plus
  `BATTERY_TROOPS` (4, ×1.5 with Resonant Lattice) for each staffed Fortress (`groundBatteries`). A
  captured colony keeps its buildings and half its population, loses its queues (kept for its old owner in case
  they retake it), and starts at 0 defense.
  - **Batteries destroyed** are gone from the colony, whoever holds it after (`settleInvasion`): a won simulated
    invasion destroys every battery it fought, a failed one the share of the defence the troops broke (the first
    by tile); a 2D battle sends the ones its tanks destroyed (`batteriesLost`, validated: the colony's own staffed
    batteries, each once, and those still standing counted in the defenders left).
  - **Survivors:** a won invasion costs one troop per defender, so 1 − defenders ÷ troops of
    the troops survive (rounded down). Every 5 survivors crew a transport again (the
    healthiest first), which stays in the fleet; the rest of the transports are used up.
  - **Failure:** all transports are lost, and the defenders lose one population per troop
    (to a minimum of 1); batteries still standing don't count as population that fell.
  - **The AI** remembers each colony's defenders, batteries included (`SeenColony.defenders`, optional), and
    brings troops for them.
  - **Space bases:** a colony can't be invaded while its owner's armed bases are in orbit (see Fleets and sight).

### 2D battles

The player fights some battles themselves in 2D, depending on two options (both off by
default, so 2D is the default):

- **Simulated fleet battles** off: the player commands ship battles in 2D.
  - **Which battles:** ones where the player's armed ships meet an enemy's armed ships in a system
    (`isShipBattle`); defenseless ships on either side are lost at once in the simulated round instead. Rival-vs-rival battles, fleets against planets alone,
    battles on hyperlanes and battles with a Suicide Bomber stay simulated.
  - **In the simulation:** `step(state, aiControls, tacticalEmpire)`; the store passes
    the player as `tacticalEmpire`. `dailyCombat` doesn't fight such a system that day.
    It logs `battleStarted` and adds the system to `GameState.pendingBattles`. While any
    battle waits, `step` returns the state unchanged, so time stands still. Fleets
    stopped there can't be given orders (`error.fleetInBattle`), for the AI and the
    player alike, so the battle keeps both sides.
  - **The fight:** a real-time engine outside the deterministic simulation
    (`src/tactical/engine.ts`, drawn by `draw.ts`, shown by `TacticalBattleView`).
    Ships start in lines, armed ones in front. Each fires every second for 0.6 × its
    daily attack (times its bonus against the target, see Counters); big ships in a volley from several guns (`GUNS`:
    Cruisers 2, Battleships 3, space bases 4), each gun at its own target in range (the ordered or nearest first, then the
    next-nearest, else the first again) with its share of the shot, the beams `GUN_STAGGER` (0.08 s) apart from the
    turrets drawn on the hull (`gunMounts`; later beams sound softer); with a range (`RANGE`)
    of 230 (frigate) to 300 (battleship) battlefield units,
    and moves at speed × 400 units/s. Unarmed ships keep away from armed enemies, and
    ships without orders engage the nearest enemy. As in the simulated rule, an empire left with only unarmed ships
    while an enemy still has armed ones loses them all at once (`routDefenseless` in `engine.ts`), so transports can't
    stall a battle by keeping out of reach of ships that can't chase them (space bases).
  - **Ship looks** (`shipShapes.ts`, shapes by species in `shapes/`): each type has its own silhouette (`drawShip`) and size
    (`SHIP_SIZE`, from 8 for a Scout to 28 for a Battleship), solid if armed, outlined if not.
    The dev gallery's Ships tab (`npm run dev:pages`, see Tech stack → Commands; page code in
    `scripts/dev-docs/ships.ts`) draws every ship with the same code, live.
  - **Controls:** click or drag selects, right-click moves or attacks (touch: see Touch
    screens); Space pauses (once the battle is over, it continues, as the result's Continue button does); 1× / 2× (buttons, or the keys 1 and 2, which the map ignores during a battle; the speed chosen is
    remembered for the next battle, fleet or ground alike: `settings.battleSpeed`); Auto-resolve (or A) fights it out with every ship on its own; Withdraw (or W).
  - **Result:** sent back as `resolveBattle` with each ship's final hull.
    `resolveShipBattle` applies the losses and records the battle like any other
    (report, log). Hulls can only go down. Withdraw resolves the battle as it stands,
    then the store orders the player's survivors to their nearest other colony.
- **Simulated ground battles** off: the player fights invasions on the planet's surface in
  2D, as the invader or the defender.
  - **In the simulation:** the `invade` command has `tactical: true` (the fleet panel sets
    it for the player; the AI sets it when invading the empire `step` was given as
    `groundEmpire`, passed through `runAi` in the AI context). The invasion waits in
    `GameState.pendingInvasions` (fleet and planet) and logs `troopsLanding` /
    `invadersLanding`. While one waits, time stands still (`isWaiting` in `step.ts`), and
    the landing fleet takes no orders (`error.fleetInBattle`).
  - **The fight** (`src/tactical/ground.ts`, drawn by `groundDraw.ts`, shown by
    `GroundBattleView`): the battlefield is the planet's surface grid, with its buildings, drawn as the world
    (`surface/terrain.ts`, `docs/GROUND.md` stage 1): its ground by planet type with details from a seed (the planet's
    id; `GroundBattle.planetType` / `seed`), rough tiles as rocks or thickets, ore as mineral veins, ocean colonies on
    platforms, faint grid lines, the land beyond the grid dimmed, and (stage 2) the colony's roads (`surface/roads.ts`:
    from its Shipyard, else its most central building, the cheapest path to every building over the grid, rough tiles
    only when there is no way round; cosmetic) in the world's style, with small details on empty plain tiles beside them
    (fields, solar panels, crates, landing pads, pipes, tanks, vents; `surface/colony.ts`), all drawn once per view size into an offscreen
    canvas (`battlefieldBackground`) that each frame copies. Buildings (stage 3; `surface/buildings.ts`, `drawBuilding`)
    are drawn in their owner's architecture (`GroundBattle.defender`: a footprint and materials per species, `STYLES`)
    with the owner's colour as accents: a glass dome, a pit with a headframe, a landing pad with containers, a dish, a
    gantry round a half-built hull in the owner's ship shape, a turret. During the fight (stage 4, only for show): craters
    where shells land, burnt wrecks that smoke, tank tracks and hit buildings scorched and smoking, stamped onto a layer
    per battle (`surface/marks.ts`), weather by world over everything (`surface/weather.ts`: snow, ash and embers, haze,
    sand, rain; from the battle's clock, still with reduced motion), then clouds high in the air and their shadows
    (`surface/clouds.ts`: a seamless cloud pattern per planet from its seed and type, drawn twice, shadows offset from
    the light, drifting with a wind of the planet's own; subtle, none over gas giants, coloured by the world's air) and the star's light as a faint tint (`GroundBattle.star`).
    One tank lands per transport (5 troops) on the edge away from the buildings; militia
    (up to 40 units, sharing the population's troops) garrison the buildings. A unit's hit
    points and damage scale with its troops. Defenders deal `DEFENDER_FIREPOWER` (8) ×
    damage, tuned so results stay close to the simulated rule. They hold their posts until
    an invader comes near any of them, then the whole garrison turns out. Rough ground
    halves speed. Each staffed Fortress (stage 5 of `docs/GROUND.md`) is a turret on its own tile
    (drawn every frame, its barrel on its target; `liveTiles` keeps it out of the still background): it never
    moves, fires at the nearest invader within `BATTERY_REACH` (1.5) tiles of its tile's centre (its tile and the
    eight around it, `batteryCover`), and fights until destroyed, so placing batteries decides what ground they
    hold. Its hit points and damage are those of militia of its troops × `BATTERY_STATS` (×3 and ×0.05, tuned so
    2D results stay close to the simulated rule: 38 of 42 cases in a sweep agree, before buildings were solid).
    **Buildings are solid** (`GroundBattle.obstacles`: a circle at each building's tile centre, `OBSTACLE_SHARE`
    (0.56) of the tile's shorter side across): invaders steer round them (along the edge of the nearest one in their
    way, keeping the side they chose, `avoid`) and are pushed out of them (`keepOut`); a move order into one ends at
    its edge. Defenders garrison them and pass freely. They block shots too (`lineClear`: a building holding either
    end doesn't count), except shots from or at a Fortress (tall), and a unit without a clear line moves on
    until it has one; each shot goes to its target or else the nearest enemy in sight (`nearestInSight`). A destroyed
    battery is gone and stops blocking. Not yet balanced against the simulated rule (left for playtesting).
    **Turrets:** each battery has `TURRETS` (4) manned turrets at its corners (`GroundUnit.turrets`, `turretPoint`),
    each holding a share of its hit points (its crew) and firing a share of its damage, every one on its own reload
    and aim. A hit on the building spreads over the turrets still manned (`dealDamage`; what one can't take passes
    on); a hit on one turret drains it alone, but only from close range (`TURRET_RANGE`, half a tile from the
    building's edge), and an emptied one falls silent (drawn dark). The building falls with the last. Right-click (or
    tap) a turret to order it picked off (`groundTargetAt`, the order's `turret`): the units drive up close first,
    shooting the building on the way. On their own, units shoot the building, and once close the nearest manned turret.
    **Razing:** every other building (an unmanned battery too) is a `GroundStructure` with `BUILDING_HP` (60–100, all below
    a battery's), never fired at by units on their own: only the invading player's raze order (right-click or tap it,
    `groundStructureAt`, `orderGroundRaze`): the units close in until in range with a clear line, and fire at nothing
    else until it falls. A razed building becomes rubble (`ruins`; the still background is drawn again), smokes, stops
    blocking, and is gone from the colony: the result's `buildingsLost` (batteries destroyed and buildings razed),
    validated as the colony's own buildings, each once; `log.buildingsDestroyed` tells both sides. **Retreat** (or W)
    costs the rearguard: `retreatLoss` of the troops standing, rolled per invasion in `RETREAT_LOSS` (10–35%) and shown
    on the button (`retreatResult`). Same controls as ship battles (A auto-resolves too); the invader can also Retreat (or W).
  - **Result:** sent back as `resolveInvasion` with the troops and defenders left (which
    can only go down; a battery still standing counts in full) and the buildings destroyed, settled by `settleInvasion` like a simulated invasion: a win
    captures the colony, survivors reboard, and on a loss or retreat the colony loses the
    population that fell. A retreat logs `invasionRetreated`.

### Diplomacy

The four stages of `docs/DIPLOMACY.md`: war and peace, attitudes and AI diplomacy, trade
and gifts, and alliances. A new-game option, `GameOptions.diplomacy` (on by default on the start
screen; absent means off, as in older saves and in rule tests, `OPTIONS` in
`__tests__/helpers.ts`). Numbers in `data/diplomacy.ts`.

- **Who fights** (`atWar` in `relations.ts`, a pure lookup every module uses): with
  diplomacy off, every empire against every other, as before. With it on, two empires fight
  only while at war (empires that haven't met are at peace); the pirates are always at war
  with everyone. Everything hostile goes through it: `hostileArmedFleetAt` /
  `enemyFleetAt` (sieges, morale, colonising, defense regeneration), who takes part in a
  battle (`involved` in `combat.ts`: an empire at peace with everyone present stays out of
  it, its report and its log), volleys, the Suicide Bomber, lane battles, interception and
  `log.enemyFleetArrived`, `invade` / `firePlanetLaser` / `dropAtomicBomb`
  (`error.notAtWar`), the empire a seceding colony joins, the AI's view of its memory
  (`contextFor` filters colonies and threats to empires at war), and the 2D engine
  (`TacticalBattle.wars`: only those pairs fight; bystanders are left out). Battle outcomes
  look at everyone still there (`everyoneIn`).
- **Relations** (`GameState.relations`, by `pairKey`): `status` war or peace, `since`,
  `truceUntil`, `lastBattle` (`noteBattle`, every battle round between empires at war),
  `captured` (colonies each took from the other this war, `noteCapture`), `treaty` (the
  peace was signed), `declaredBy`, `warEndedAt`, `broken` (treaties broken, by whom and
  when), `lastProposal`, `trade` (an agreement in force), `tradeCancelled` (by whom, when)
  and `gifts`. No entry means not met. First contact (`updateContacts`, at
  every visibility update): the first time one of two empires sees the other's colony or
  fleet, they get a relation at peace (no treaty) and `log.firstContact`.
- **Commands** (`diplomacy.ts`):
  - `declareWar` (met, at peace, no truce; `log.warDeclared` to both). On a signed peace
    it breaks the treaty (`broken`), which every rival remembers.
  - `proposePeace` (met, at war, no offer already waiting, no 2D battle between them
    waiting). To a computer rival: answered at once (`acceptsPeace`); to the player: a
    `Proposal` in `GameState.proposals` (`log.peaceProposed`), lapsing after
    `PROPOSAL_DAYS` (15; `expireProposals`, daily) or once no longer at war.
    `answerProposal` accepts or refuses it (refused: `log.peaceRefused` for the proposer).
  - `proposeTrade` (met, at peace, no agreement yet): a rival answers at once
    (`acceptsTrade`: at peace, attitude ≥ `TRADE_ATTITUDE.accept` (10)); the player gets a
    `trade` proposal. Signed (`log.tradeSigned`), each side earns `TRADE_CREDITS` (2) +
    `TRADE_PER_COLONY` (0.5) × the partner's colonies a day (`tradeIncome`, the `trade`
    line of `EmpireReport` and the credits breakdown). War ends it (`declareWar`);
    `cancelTrade` ends it too (`log.tradeEnded`), souring the other side.
  - `giveCredits` (met; 100 or 500 in the panel, `GIFT_AMOUNTS`): the credits change hands
    (`log.giftSent` / `log.giftReceived`) and the receiver remembers it. The giver pays through `creditPrice`, so the
    holder of Cryptocurrency pays in alloys (half as many) and the receiver still gets the credits.
  - Peace (`makePeace`; `log.peaceSigned`): a treaty with a truce of `TRUCE_DAYS` (100);
    battles between them end at the next round (nobody fires) and sieges lift at once.
- **Alliances** (`alliances.ts`, `ALLIANCE` in `data/diplomacy.ts`; `Relation.alliance` and
  `allianceEnded`, optional so older saves load; the lookups `allied` / `alliesOf` in `relations.ts`):
  - `proposeAlliance`: at peace with a trade agreement in force (`error.needsTrade`). A rival answers at
    once (`acceptsAlliance`: attitude ≥ `ALLIANCE.accept` (40), not if the proposer is at war with one of
    its allies); a human gets an `alliance` proposal. `log.allianceFormed` / `log.allianceRefused`.
  - **Shared sight:** `visibleSystems` adds each ally's own sight (its colonies' and fleets', not its
    allies' or spies'); `visibilityInputsChanged` compares the alliances in force.
  - **Call to arms** (`callToArms`, from `declareWar`): each ally of the attacked side that can join (not
    allied with the attacker too, not at war with it already, no truce with it) is called. A rival joins at
    once (`log.allyJoinedWar` to the three); a human always gets a `joinWar` proposal (`Proposal.against`,
    `log.callToArms`): accepting joins, refusing or letting it lapse ends the alliance (`refuseCallToArms`,
    `log.callRefused`). Joining calls nobody else's allies (no cascade) and breaks no treaty.
  - No war on an ally (`error.allied`). `endAlliance` (or a refused call): a truce of
    `ALLIANCE.truceDays` (60) and the `allianceEnded` attitude factor (−15, fading over 300 days) for the
    other side; `log.allianceEnded`. Allies' warships don't count as trespassing; `allied` (+20) attitude.
  - **AI** (`planDiplomacy`): offers one to trade partners at attitude ≥ `ALLIANCE.offer` (50), ends one
    below `ALLIANCE.leave` (0), never declares war on an ally. In 8 AI games of 1,500 days none formed (only
    3 trade agreements were signed); the player can win a rival over with gifts.
  - **Locked in every mission** (`alliancesLocked`, and `isLocked(state, 'alliances')` for the interface,
    without the missions listing it): no buttons, `error.locked`, and the AI never forms one.
  - **UI:** the Diplomacy card's Allied status, Offer an alliance (disabled without trade), End alliance
    (two clicks, in place of Declare war), offers and calls to arms; `ProposalDialog` for both;
    `RelationBadge` shows Ally.
  - **No allied victory** (`endgame.ts`, `ENDGAME` in `data/diplomacy.ts`; `dailyEndgame`, daily before the war warnings):
    when every rival still in the game is the player's ally (not in missions, not with several humans), each is given a
    day of notice of its own (`Relation.endgameNoticeAt`, optional): `delayDays` (30–60) ahead, at least `spacingDays`
    (5) from another's, drawn from the seed and the ally (`${seed}:endgame:${id}`), so the notices come one by one. On
    it, still an ally, it gives notice (`Relation.endgameSince`, optional; `log.allianceEnding` to both: "…has begun to ask who rules the galaxy once
    the rest are gone. Our alliance ends in 50 days.") and ends the alliance `noticeDays` (50) later (`endAlliance` by
    it, with its truce). From the notice on, the `endgame` attitude factor (`grudge`, −40, for good: "Only one can rule")
    turns its own war logic on the player, and no alliance between them can form again (`error.onlyOneCanRule`); one the
    player broke with before its day gives no notice but gets the grudge. The
    notice pauses the game with the war warning's option and dialog (`WarWarningDialog`, its own words).
- **War-weariness** (`warWeariness`, after `MIN_WAR_DAYS` (90) at war): exhausted after
  `EXHAUSTED_WAR_DAYS` (400), losing (lost more colonies to them than it took), content
  (took colonies, after `CONTENT_WAR_DAYS` (240)), quiet (nothing fought for
  `QUIET_WAR_DAYS` (120)), or outmatched (its fleets below `PEACE_STRENGTH_RATIO` (0.8) ×
  their forces it remembers). A rival accepts peace when war-weary and its attitude is above
  `PEACE_ATTITUDE_MIN` (−60).
- **Attitude** (`attitudeOf` in `attitude.ts`, worked out each time like morale, with
  reasons; −100 to 100; `ATTITUDE`): temperament (aggressive −15, balanced 0, peaceful +15;
  `Empire.temperament`, drawn at setup from its own RNG stream so galaxies are unchanged), a
  shared border (colonies within 2 lanes, −15), land hunger (no free planet it knows of left
  to settle, −15), at war (−30), a recent war (−20 fading over 300 days), betrayal (−40 per
  treaty they broke with it, fading over 600 days), reputation (−10 per treaty broken with
  others, down to −30, fading likewise), trespassing warships at peace (−10), a common enemy
  (+15), their seen forces against its own (+10 far stronger, −10 far weaker), a trade
  agreement (+15, `TRADE_ATTITUDE_BONUS`), an agreement they cancelled (−10 fading over 200
  days, `TRADE_CANCELLED`) and their gifts (a point per 20 credits, up to +30, fading over
  200 days, `GIFTS`). Words:
  hostile, wary, neutral, friendly, warm (`attitudeWord`).
- **AI** (`planDiplomacy` in `ai/diplomacy.ts`, on its turns before the military): answers
  offers made to it (only an AI-controlled player gets any, in simulations), offers peace in
  wars it is weary of and trade to empires at peace at attitude ≥ `TRADE_ATTITUDE.offer`
  (25) (neither within `PROPOSAL_COOLDOWN_DAYS` (60) of its last offer to them),
  and from its `firstAttackDay` declares war on the empire it dislikes most among those at
  or below `WAR_ATTITUDE` (aggressive −10, balanced −30, peaceful −50; up to +30 higher as
  its credits approach `AI_BOLD_CREDITS`), if its military strength is at least its
  `attackRatio` × the weakest colony of theirs it knows (× `SECOND_WAR_STRENGTH` (1.5) if
  it already has a war of its own; the line is `warThreshold` in `attitude.ts`). Tuning: in 1,500-day AI games, 4–24 declarations of war,
  3–15 peace treaties and 8–18 colonies captured (similar to games without diplomacy), but
  only 1–3 trade agreements: neighbours rarely like each other that much. The player can win
  a rival over with gifts.
- **Warnings of war** (`warnings.ts`, daily before the events): a rival at peace with the player
  (no truce, past its `firstAttackDay`) whose attitude toward them is at or below its war line is
  `consideringWar`. When one crosses the line the player gets `log.consideringWar` (a warning),
  and `log.warEased` when it steps back while still at peace; `Relation.hostile` (optional, so
  older saves load) remembers who is over it, and the Diplomacy panel marks its card "Considering
  war". Only rivals toward the player are watched. With the auto-pause option for it on (default),
  the warning pauses the game and opens `WarWarningDialog` (`warWarningId` in the store): the
  rival's attitude with its reasons, Open Diplomacy, Continue (or Space, which resumes) and ✕
  (stays paused).
- **UI:** the Diplomacy panel (`DiplomacyPanel`, a top-bar button and the T key, since D
  pans the map; from the `lg` width a card on the left in the fleet list's place, else a dialog: `useMediaQuery`,
  `WIDE_PANELS`; it and the fleet list are never open together): each empire met, its status (War / Peace / Truce N days), for how long, its
  colonies known, temperament, its attitude toward the player with the reasons, any offer it
  made (Accept / Refuse), its trade agreement and what it earns, and Offer peace or Declare
  war (two clicks), Offer trade or End trade, and gifts. A rival's offer (peace or
  trade) pauses the game and opens `ProposalDialog` (Make peace / Refuse / Later; `proposalId` in the
  store). `RelationBadge` marks other empires' fleets and colonies War or Peace in the
  system and fleet panels. Auto-pause: "A rival declares war on you" (`warDeclared`) and "A
  rival offers peace or trade" (`proposal`). How to play has a Diplomacy tab (`DiplomacyRules`).

### Espionage

Both stages of `docs/ESPIONAGE.md`. Part of diplomacy: none with it off. Rules in
`espionage/`, numbers in `data/espionage.ts`.

- **Networks** (`Empire.networks`, by the empire spied on: `funding`, `strength` 0–100, `reached`, `warnedAt`):
  `fundNetwork` sets the funding (none, low or high) of a network on any living empire met. Low
  costs `NETWORK_COST` (2 + 0.5 × the target's colonies) credits a day and grows 0.25 a day up to
  50; high costs three times that and grows 0.5 a day up to 100. Over its maximum (or unpaid), a
  network loses 0.5 a day; unpaid at 0 it is gone (`dailyEspionage`, after unrest and before the
  day's sight; it also drops networks of, or on, eliminated empires). The cost is the
  `espionage` line of `EmpireReport` and the credits breakdown.
- **Bankruptcy:** an empire with negative credits at the daily update stops all its funding
  first (`stopFunding`, `log.spiesUnpaid`), so no building is switched off to pay spies.
- **Intel** (`intelLevel`, `INTEL_LEVELS`; each level logs `log.intelGained.<level>` once): from 15
  strength the target's credits, alloys, techs and research (in the Diplomacy panel); from 40,
  sight of the systems of its colonies; from 70, of its fleets too (both ends of the lane in
  flight). Sight is added in `visibleSystems`, so the map, first contact and the AI's memory need
  nothing more; `visibilityInputsChanged` compares intel levels.
- **AI** (`planEspionage` in `ai/espionage.ts`, before its diplomacy): one network, on an empire it
  is at war with, else the one it likes least; never a trade partner. It keeps its target while
  that still fits. Low from 400 credits, high from 1,600 (`AI_SPY_CREDITS`), and on until a
  quarter of that, as long as its income stays above `AI_MIN_INCOME`.
- **Missions** (`missions.ts`, `MISSIONS`; the `spyMission` command, carried out at once): each needs
  some network strength, and uses up strength and credits (days of the empire's own
  `dailyIncome`, with a minimum) whether or not it works:
  - Steal research (needs 40, uses 30; 3 days, at least 100): 40% of the cost of a tech the target
    has and the empire could research now (its project if it can, never a superweapon), stopping
    a point short.
  - Sabotage (50, 30; 2 days, at least 80): at a colony in sight, destroys a building (never a
    Shipyard) or starts the ship being built over.
  - Incite unrest (60, 40; 4 days, at least 120): `Colony.agitatedUntil`, the `agitators` morale
    factor (−15) for 40 days; cleared when the colony changes hands.
  - **Chances** (`missionOdds`): success 60% + 0.5% per point of strength above the need − the
    target's defense (10%–90%); caught 20% + defense, 20% more if it failed.
  - Both sides get a log entry (`log.mission.*`, `log.agentsStruck.*`); the victim isn't told who.
- **Caught** (`caughtSpying`): the network loses 20 strength, the victim learns who
  (`log.spiesCaught`), and `Relation.incidents` gives the `espionage` attitude factor (−15 each,
  down to −45, fading over 200 days). It is no act of war and breaks no treaty.
- **Counter-intelligence** (`Empire.counterIntel`, `fundCounterIntel`; `COUNTER_INTEL`): low costs
  1 + 0.5 × own colonies, high three times that. Against every foreign network: growth ×0.75 /
  ×0.5, defense 10% / 20%, and 0.25% / 0.5% a day to uncover it (it counts as caught).
- **Fairness:** a network reaching 40 strength warns its target (`log.agentsSuspected`, or
  `log.agentsSuspectedFrom` naming the empire with high counter-intelligence; once per 100 days
  per network). After any mission its victim is on alert for 30 days (`Empire.alertUntil`,
  `error.onAlert`): nobody can strike it. Auto-pause: "Foreign agents strike, or are caught"
  (`agentsStruck`).
- **AI missions:** from its `firstAttackDay`, against empires at war with it or at or below its
  `WAR_ATTITUDE`, keeping `AI_RUSH_RESERVE`: inciting unrest in a war, else stealing research,
  else sabotage (not with a high-funded network in a war, which saves up for unrest).
  Counter-intelligence low from 400 credits, high for 100 days after being struck.
- **Tuning:** in 1,500-day AI games, about 13 missions a game, half of them failing, 1–2 spies
  caught per 100 days, and 9% of all earnings spent on espionage. Wars, captures and
  secessions are as without missions.
- **UI:** `IntelSection` (with `SpyMissions`) in each empire's card of the Diplomacy panel, and
  counter-intelligence at its top. The odds shown take the target's counter-intelligence into
  account, so they give it away.

### Species

Stages 1–3 of `docs/SPECIES.md`. Numbers in `data/species.ts` (`SPECIES`).

- **Who:** `Empire.species` (optional). A new game with `GameOptions.species` (the new game dialog
  always sets it) gives the player that one and each rival another, drawn from a stream of its
  own (`${seed}:species`, `speciesFor` in `setup.ts`) so the map is the same: species not taken
  yet first, then repeats. Without the option (older saves, rule tests) nobody has one.
- **No species, no trait:** `traitOf` is empty for an empire without one, and `speciesOf` falls
  back to `DEFAULT_SPECIES` (the Aurel Concord) only for habitability, whose table is the old one.
  So older saves and rule tests play exactly as before.
- **Habitability** (`habitabilityFor` in `economy.ts`): each species' own table (`SPECIES[…].habitability`),
  plus Xenoterraforming. Homeworlds are medium and of the species' type (`homeworld`), generated
  after the galaxy. Rivals' temperaments are drawn with the species' weights.
- **Traits** (`Trait`, read only through `modifiersOf`): Aurel Concord (Silver Tongues: Trade Hubs
  +1, trade agreements ×1.5, +10 attitude from rivals (the `species` factor), but −10 morale at
  every colony while in a war: the `wartime` reason, `inAWar` in `relations.ts`, a declared war
  with diplomacy on (not the pirates), a battle it is fighting without it); Thorn Brood (Hive: growth ×1.5, no crowded morale, 8 troops a transport, no trade
  agreements (`error.noTradeSpecies`, either side), spy networks grow ×0.5); Lithari (Stone
  Patience: Mines ×1.5, hull ×1.2, defense ×1.25, growth ×0.6, speed ×0.9); Tidebound (Deep Minds:
  research ×1.25, +1 sensor lane, 4 troops a transport, ocean 1.2 but barren 0.1); Ashen Choir (No
  Flesh: livable on every world but gas giants, 0.65 (verdant 0.75), morale at least 40, no epidemics, but `assembled`: a flat 0.15 people a
  day (`minGrowth`) and 3 more for each Habitat Dome finished, in `advanceQueues`). Troops go
  through `invasionTroops(fleet, empire)` and `Modifiers.troopsPerTransport`.
- **AI:** colonises by its own habitability (`context.ts`), never offers trade it can't sign; its
  building choices don't lean on the trait yet.
- **UI:** a species picker with a card (`SpeciesCard`, words in `speciesText.ts`) in the new game
  dialog and Play online (`EmpireFields`), remembered with the start options; the species in the Diplomacy panel's cards and on
  the end screen; How to play → Species (`SpeciesRules`: each card and the habitability table).
  Wherever a species' name is shown, its symbol comes first (`SPECIES_ICON` in `icons.ts`, through
  `speciesLabel` in `speciesText.ts`): ⚖️ 🪲 💎 🌊 📡. The dev gallery has a Species tab (every
  species' numbers side by side, then its trait, habitability, techs, sample names, ships and
  ground units; `scripts/dev-docs/species.ts`).
- **Looks** (stage 2): ship silhouettes per species in `tactical/shapes/` (`drawShip(…, species)`,
  with a glow colour each), ground units per species in `tactical/groundUnits.ts`, empire names
  from `SPECIES_NAMES` (`generateName(rng, species)`), and `SpeciesPreview` (four warships) on
  the new game dialog's species card and in How to play. The battle views pass each empire's species to
  `drawBattle` / `drawGroundBattle`.
- **Special research** (stage 3; `SPECIES_TECHS`, `SPECIES_TECH_COSTS` 300 / 1,600 in `data/techs.ts`):
  two techs per species, the late one needing the early one (`TechDef.species`; `researchBlocker`
  answers `otherSpecies` for other empires; Steal research never takes them). Free Ports (merchants
  ×2 as often, their ships ×0.75 price) and Grand Embassy (+20 attitude from rivals at peace, the
  `embassy` factor); Spawning Pools (Troop Transports ×0.5 in `priceFor`) and Bio-Ships (5% hull a
  day anywhere, in battle too, in `repairShips`); Resonant Lattice (batteries ×1.5) and Crystal Hulls
  (hull ×1.15, ships built too, repairs ×2); Tidal Archives (20% of a finished tech's cost to the
  next project, in `addResearch`) and Ocean Seeding (+0.3 desert and ice); Reclamation (demolishing
  refunds half) and Remnant Protocols (invaded colonies keep everyone). The research panel shows
  the pair as a sixth row; the AI has them in `AI_RESEARCH_ORDER`.
- **Balance:** `npm run simulate` gives the first empire each species in turn and prints a table
  per species. After tuning, 20 games of 1,200 days had every species surviving at similar rates. Stage 4's check (40
  games of 1,500 days, in `docs/SPECIES.md`) holds unchanged: none above 1.3× its share of wins, none losing more than
  16% of its empires; the Tidebound weakest (0.86 of a fair share of people), the Choir strongest (1.12).

### Research

- **Where:** `research.ts`, `modifiers.ts`, the tree and numbers in `data/techs.ts`.
- **Paid for** (`RESEARCH_PRICE` in `data/techs.ts`, `researchPrice`): starting a tech costs credits and
  alloys, shares of its research cost by branch (economy 100% / 25%, expansion 75 / 50, military 50 / 75,
  shipbuilding 50 / 100, superweapons 100 / 100, species 75 / 75; through `priceFor`, so alloys only with
  Cryptocurrency). It is paid once, when the tech first becomes the project; a tech with an entry in
  `researchProgress` counts as paid (`researchPaid`: started before, or stolen), so switching back is
  free and nothing is refunded. `setResearch` the empire can't pay for is refused. A queued tech it can't
  pay for becomes the project unpaid (`waitingResearch`): it takes no points, and the daily economy pays
  for it once it can (`payWaitingResearch`, before the day's points); the research panel says it waits.
  Stopping (`null`) still leaves the queue paused. Missions with research goals start with that
  research's price on top (`data/campaign.ts`). In 8 AI games of 1,500 days against free research
  (with costs doubled too): no bankruptcies, wars and captures alike, the first megaproject ~80 days
  later, the median treasury at the end 6k rather than 8.6k, and most empires still done with the tree.
- **One project at a time** (`Empire.researching`, set with the `setResearch` command;
  `null` stops). Its labs' daily points are added at the daily update, after production.
  Points made with no project are lost, and so is any surplus beyond a finished tech's cost.
- **Points already put into a tech** are kept in `Empire.researchProgress` when switching
  to another, so nothing is wasted by changing your mind.
- **Queue** (`Empire.researchQueue`, `queueResearch` / `unqueueResearch`): techs to research
  after the current one. When a tech is done, the first queued tech that can be researched
  becomes the project. Queueing a tech adds its prerequisites that are neither researched nor
  planned first (`researchPath`), and starts the first at once if there is no project.
  Removing a tech also removes the queued techs that need it. Choosing a tech with
  `setResearch` takes it out of the queue; stopping (`null`) keeps the queue. The AI doesn't
  use the queue.
- **Effects:** every tech bonus is read through `modifiersOf(empire)` (or the helpers next
  to it), so a new bonus needs one entry in `TECH_EFFECTS`, one in `Modifiers` and its text
  in `techEffect.*`. Unlocks are the exception: a ship names the tech it needs
  (`SHIPS[…].requires`), and the build command checks it. `modifiersOf` is cached per techs array (with the
  machines, levels and species it came from), since every ship's speed, sight and upkeep asks for it: never
  mutate a techs array or the result.
- **Special cases:** Long-Range Sensors adds one lane to every sensor range (colonies and
  ships see 2, Scouts 3). Planetary Shields multiplies the whole defense (base and
  batteries). Hardened Hulls and Composite Armor also strengthen ships already built, by
  scaling their current hull; their multipliers stack, as do Targeting Computers' and Plasma
  Weapons'. Field Repairs repairs 5% a day for fleets stopped outside a Shipyard's system,
  but not in a system with a battle in progress (`repairShips`). Fleet Logistics lowers
  ship upkeep (`shipUpkeep`).
- **Shipbuilding branch** (`SHIPBUILDING_COSTS`, opens after Hardened Hulls,
  `BRANCH_REQUIRES`), by tier: Destroyer Design (300), Cruiser Design (600), Battleship Design (1,000; also needs
  Composite Armor), Siege Monitors (1,000), Fleet Logistics (1,600; a fork off Destroyer Design), Orbital Platforms (3,000,
  the Space Base; its last base tech, which its upgrades and Hull Refinement need). Military has seven techs, costed by their own list in `BRANCH_COSTS`
  (120, 300, 600, 1,000, 600 for Defense Turrets, 1,600, 2,400); economy and expansion use the first four of `TIER_COSTS`.
- **Displays** that show game numbers use the viewing empire's modifiers: the build
  palette's effects, habitability in the planet view, the fleet panel's hull. The How to
  play rules show the base numbers, plus a Research tab listing the tree.
- **Upgrades** (`docs/RESEARCH.md`; `TECH_UPGRADES`, effects by level in `TECH_LEVEL_EFFECTS`): higher tiers
  of eleven base techs (Efficient Mining, Orbital Trade, Targeting Computers, Planetary Shields, Fleet Logistics,
  Orbital Platforms, Improved Drives and Xenoterraforming to III; Arcology Design, Field Repairs and Long-Range Sensors
  to II), 1,000–3,600 research each. Each is a tech of its own (`efficientMining2`, with `TechDef.base` and `.level`)
  needing the tier before it and its branch's last base tech (`TechDef.alsoRequires`: Automated Labs, Field
  Repairs, Orbital Platforms, Xenoterraforming; not for Orbital Platforms, in `EARLY_UPGRADES`, whose II and III open
  right after it), so queueing, prices, stealing and the dev switch treat it as
  any tech; `researchPath` follows both requirements. `techLevel(empire, base)` (0–3) is what `modifiersOf`
  reads: a level's effect replaces the one before (Targeting Computers ×1.2 / ×1.3 / ×1.4, Plasma Weapons still on
  top), and Xenoterraforming's levels add planet types (desert and toxic, then volcanic and crystal).
- **Repeatables** (`REPEATABLE_TECHS`, `REPEATABLE_EFFECTS`): one per branch but the superweapons, needing its
  last base tech: Industrial Optimisation (+3% building output a level, `Modifiers.outputMultiplier` in
  `colonyReport`), Weapon Calibration (+3% attack), Hull Refinement (+3% hull, ships already built too) and Genetic
  Adaptation (+3% population cap, `housingMultiplier` in `housingOf`), each level adding to 1 + 3% × level. Levels
  live in `Empire.techLevels` (optional), never in `techs`, so one is never "researched". Each level costs
  `REPEAT_COST_GROWTH` (1.25) × the one before (`techCost`, which every reader of a tech's cost uses: prices, days
  left, breakthroughs, Tidal Archives, the panels). When a level is done and nothing queued can start, the next
  level becomes the project (`addResearch`), so labs are never idle; `log.techLevelResearched` doesn't pause the
  game. Never stolen. The AI researches upgrades from `AI_RESEARCH_ORDER`, then the cheapest repeatable, leaving one
  for a tech of its order that has opened (`planResearch`). In 8 AI games of 1,500 days, wars, captures and
  treasuries were as before; the best empires reached a few upgrades (26 techs rather than 21), none a repeatable.
- **In the panel:** a base tech's node stands for its next level (`shownLevel` in `research/techLevels.ts`), with
  a pip per level researched; each branch's row ends with its repeatable, showing its level. The tech card shows
  "Level 2 of 3", or a repeatable's level and how it works.
- **Dev gallery:** its Research tab (`scripts/dev-docs/research.ts`) draws the whole tree with the
  research panel's layout, every species' pair included, each node with its icon, cost and effect (and its
  upgrades), each branch's repeatable at its end, then every tech in a table, upgrades included.

### Megaprojects

All of `docs/MEGAPROJECTS.md`. A new-game option, `GameOptions.megaprojects` (on by default in
the new game dialog; absent means off, as in rule tests). Rules in `megaprojects/`, numbers in
`data/megaprojects.ts`.

- **Projects** (`MEGAPROJECTS`: tech needed, research, credits / alloys): Aegis (Planetary Shields;
  1,500; 5,000 / 5,000: all its colonies ×3 defense), Deep-Space Array (Long-Range Sensors; 2,000;
  10,000 / 10,000: sees every system), Lightspeed Travel (Improved Drives II; 3,000;
  20,000 / 20,000: fleets ×2 speed on the map, not in 2D battles: `battleSpeed`), Orbital Lances
  (Plasma Weapons; 3,000; 20,000 / 20,000: bombardment, below), Cryptocurrency (Automated Labs;
  3,000; 20,000 / 20,000: below).
- **Cryptocurrency** (`economy/money.ts`, which everything that charges, pays or checks credits
  goes through): its holder (`paysInAlloys`) pays only the alloys of what it builds, and alloys
  (`ALLOYS_PER_CREDIT`, 0.5 per credit) for all else: upkeep, administration, spies, rushing,
  missions, gifts to other empires. Tax, Trade Hubs, trade and windfalls earn alloys at that rate. Its credits are frozen
  (kept, usable again if the machine is lost; `error.treasuryFrozen`); it goes bankrupt below 0
  alloys; merchants only sell it ships. Orders placed then note their price (`paid` on a queued
  order), so cancelling gives back what was paid. Code must use `priceFor` / `creditPrice` /
  `cantPay` / `charge` / `earn` / `funds`, never `empire.credits` directly.
- **Bombardment** (`combat/bombard.ts`, `LANCES`; the `bombard` command, with a null planet to stop):
  a docked armed fleet of the lances' holder at a besieged colony it is at war with
  (`bombardBlocker`). `Fleet.bombarding` (optional, as `patrol`) keeps the order. Daily, after the
  battles (`dailyBombardment`), the colony loses 0.01 population per point of the fleets' attack,
  at most 2; below 1 it surrenders to whoever hits hardest (`captureColony`: 1 population,
  buildings kept; `log.colonySurrendered`, and `log.colonyLost` for the loser). It waits while an
  armed enemy of the bombarder is in the system (`firingOn`), and ends with another order or
  when no longer possible. Colonies of the Aegis's holder can't be bombarded. The AI attacks
  and bombards without troops (`canBombardTarget`).
- **Starting** (`startMegaproject`): paid at once, at a colony with a Research Lab, not besieged and
  without another project. One unfinished site per empire; several empires may race for the same
  project. Not one already finished, or whose machine was destroyed (`lostMegaprojects`).
- **Public:** every empire sees the planet's system (`visibleSystems`) and is told when it is
  started, at 50% and 90%, finished, taken or destroyed (`log.megaproject.*`).
- **Work** (`researchMegaproject`, in the daily economy): the empire's research goes into its site, at
  most 1% of the cost a day (so 100 days or more), the rest into its tech. `focusMegaproject`
  turns the labs to techs and back. Paused while besieged or without a Research Lab.
- **Finishing:** the site becomes a machine (`finishedAt`). Other sites of the project are
  abandoned, with half their price back.
- **Ownership:** a `Megaproject` has no owner: it belongs to whoever owns the colony on its planet
  (`siteOwner`). `syncMegaprojects` (after every command, and daily) announces ones that changed
  hands, drops those on ruined planets (a machine for good) and refreshes each empire's
  `Empire.machines`, which `modifiersOf` reads for their effects. An empire holding several
  unfinished sites works on the one nearest to done.
- **Sabotage** missions can hit an unfinished site (−10% of its cost).
- **AI:** `planMegaproject` starts one at its capital (later ones at its nearest colonies) from day 300, when it can pay, makes 10+
  research a day and isn't besieged, in the order of its temperament. Rivals resent whoever has one
  (the `megaproject` attitude factor: −20 for a site, up to −40 near the end, −15 per machine),
  count such colonies as half as costly when picking a target (`AI_PRIZE_COST`), and put Defense
  Batteries on their own.
- **UI:** a section in the research panel (`MegaprojectSection`; Start opens
  `MegaprojectSiteDialog`: a small map of the known galaxy, `SystemPickMap`, shared with the atomic
  bomb dialog, where the colonies that can host it are picked, with the sites already on the map
  marked), a beacon on the map (pulsing while
  unfinished, its ring filling up), the list under the top bar (`MegaprojectList`), and a line in
  the system panel and planet view. Auto-pause: started, nearly done or finished
  (`megaproject`).
- **Tuning:** in 1,500-day AI games, about 4 projects are finished, the first around day 500, with
  about one colony a game surrendering to the lances. An empire that loses
  Cryptocurrency with a huge fleet may have to disband ships to pay its upkeep in credits.

### Superweapons

A fifth research branch; rules in `superweapons.ts`, limits in `data/ships.ts`.

- **The branch** opens after Targeting Computers: Suicide Bombers (600), Planetary Laser
  (1,000, unlocks the Planet Cracker), Atomic Bomb (1,600) (`SUPERWEAPON_COSTS`,
  `BRANCH_REQUIRES`). The AI doesn't research or use it.
- **Limits:** at most 3 Suicide Bombers and 3 Planet Crackers per game
  (`SHIP_LIMITS`). They count when queued (`Empire.superweaponsBuilt`, also by
  continuous production), and cancelling gives one back. The shipyard shows how many are
  left.
- **Suicide Bomber:** when its empire's ships fight enemy ships (in a system or on a
  lane), it detonates at the start of the round (`detonateBomber` in `combat.ts`): every
  enemy ship there is destroyed, and so is the bomber. One goes off per round. It needs a
  battle, so it never goes off against unarmed fleets alone. Battles with a bomber are
  always simulated, never 2D.
- **Planet Cracker** (`firePlanetLaser` command, a "Destroy" button in the fleet panel,
  clicked twice): docked in the planet's system, it shatters any planet but your own
  colonies. The planet becomes `ruin: 'shattered'` (no surface, no colony) and the ship
  is used up.
- **Atomic bombs:** finishing the tech gives `ATOMIC_BOMBS` (3) in `Empire.atomicBombs`.
  `dropAtomicBomb` hits any enemy colony in a system the empire has charted: the colony
  and its buildings are gone, and the planet is `ruin: 'irradiated'`. The targeting
  dialog (`AtomicBombDialog`, a map of the charted systems plus a list) opens when the
  research finishes, and later from the research panel. Dropping a bomb closes it (and the
  research panel) and centres the map on the target, to show the blast.
- **Effects** (`render/superweaponFx.ts`, drawn over the map by `render/effectLayer.ts`, a Canvas
  2D layer above the Pixi canvas that follows the camera): each new log entry of the player's for
  a superweapon going off (`FX_OF_LOG`) starts its effect at the entry's system, in real time
  (paused or not): an atomic blast (flash, fireball, shockwave, a green glow of fallout), a planet
  cracked into tumbling shards, a bomber's plasma burst with arcs. Each has its sound from the same
  entry (`nuke`, `shatter`, `bomberBlast`). If one ends the game, the end screen waits until it has
  played (`endGame` in the store). The dev gallery's Effects tab plays, slows and scrubs them.
  The same layer draws lasers for as long as a fight lasts (`render/combatFx.ts`): fleets trading
  fire in simulated battles (each armed fleet at one enemy, in a system's battle or a lane battle;
  fighting fleets face off on the map (`faceOff` in `drawFleets`): each side back from a meeting
  point and a little to one side, facing it, so they face each other at a slight angle
  (`LANE_BATTLE_SIDE` in `combatFx.ts`), more of a side's fleets further out; on a lane around
  where they met, in a system above the star instead of the row of docked fleets, while two or
  more empires' fleets are there) and a fleet bombarding
  a colony with the Orbital Lances (three golden beams and fires on the planet), at the fleets'
  markers (`GalaxyRenderer.fleetPoint`), only for fleets the player sees.
- **Ruins** can never be colonised (`error.planetRuined`; the AI skips them). Losing a
  last colony to either weapon eliminates the empire as usual.

### Campaign

`docs/CAMPAIGN.md`: one story across the five species, played in order; its texts follow
`docs/STORY_STYLE_GUIDE.md` (each speaker's voice, the narrator, what every story beat does). Built so far: the
engine's first pieces, the campaign screen, the Thorn Brood's five missions (Hatching, the
tutorial, The Hunger, First Blood, The Cage and Over the Wall), and the Tidebound's five (Low Tide, Pages
in the Deep, Strangers, Stolen Pages and What the Water Kept), and the Lithari's five (Deep Roots,
Slow Fire, The Long Siege, Ruins and The Last to Fall), and the Choir's five (Waking, Voices in
the Dark, The Loyal, The Ledger of the Dead and Refusal), and the Concord's five (Silver Tongues,
No Shots Fired, The Envoys, The Gathering Storm and the finale, The Quieting). Rules in `campaign/`, their numbers in `data/campaign.ts`.

- **Missions** (`campaign/missions.ts`): `CAMPAIGNS` lists every campaign's missions in playing
  order (`MISSION_ORDER`, 25), built or not; `MISSIONS` holds those built. A `Mission` is a seed and
  a size, a species and colour, the features it locks, a speaker, its goals, and a `setup` run on the
  new game. `createMission(id, difficulty, names)` (`campaign.ts`) makes it with the ordinary
  `createGame` (no random events, diplomacy or megaprojects, unless its `options` bring diplomacy,
  random events, unrest or megaprojects in),
  then the setup, and starts it with
  its briefing. A campaign's first mission (`opensCampaign`) starts with the campaign's prologue
  before it (`intro`: the story so far and the background, `campaign.prologue.<campaign>`, one for
  each of the five, built or not). Its last mission (`closesCampaign`) ends with the campaign's
  epilogue after the debriefing (`outro`, `campaign.epilogue.<campaign>`), and reading that wins it.
  Names come from the interface (`missionNames`: `campaign.<mission>.empire` / `.rival`, and
  `.other` / `.third` / `.fourth` / `.fifth` for more rivals). A rival made for the story (`asRival`) gets its species, name and
  temperament, its homeworld retyped to match.
- **State:** `GameState.campaign` (optional, so skirmish saves are unchanged): the mission, the goal
  being worked on, the story beat waiting to be read (`intro`, `briefing`, `debriefing`, `outro`), the
  locks, and `refs`: things it tracks by id (an escorted ship), from the mission's `refs` after setup.
- **Goals,** one after another: each is met by a signal from the interface (`campaignSignal`:
  `planetOpened`, `timeRunning`, `diplomacyOpened`; the store sends them when a planet is opened,
  time started or the Diplomacy panel opened) or
  when its `done(state)` holds. `checkCampaign` (after every tick and command, after
  `checkVictory`) moves past every goal met; after the last comes the debriefing, and reading it
  (`campaignContinue`) wins the mission. While a story beat waits, time stands still (`step`), and
  the store pauses for it. A goal can have a `deadline` (a day): still open after it, the mission is
  lost (a later goal's deadline counts too, while an earlier goal is still open); one with `until` holds out
  to a day (the tracker counts the days). A mission's `fail` loses it at once whenever it holds (the
  tracker shows what not to do, `campaign.<mission>.fail`). A mission's `update` runs first in
  `checkCampaign` (while no story beat waits): its scripted doings, noted in `refs` (`withRef`) so each
  happens once; setting `story` to one of its `beats` shows an interlude. A mission with a `choice`
  asks it after its last goal (the `choice` beat: one button per answer, no Continue; `campaignChoose`
  keeps the answer in `refs.choice`), and the answer picks its debriefing (`story.debriefing_<answer>`). `checkVictory` gives no victory for taking every rival's last colony in a
  mission (defeat still counts).
- **Locks** (`CAMPAIGN_LOCKS`, `isLocked`): `research` (the research panel, R, Research Labs and
  research commands: `error.locked`), `buildModes` (the planet view's switch, `setBuildMode`) and
  `espionage` (the Diplomacy panel's spy sections and the spy commands, for every empire) and
  `superweapons` (researching that branch), and `alliances`, locked in every mission without being
  listed (see Diplomacy → Alliances).
  New colonies in a mission start manual, without asking.
- **Dormant rivals** (`Empire.dormant`, optional): `runAi` skips them, and they take no offer of peace
  (`error.noPeaceWithThem`; the Diplomacy panel says so in place of Offer peace), so a story's foe,
  such as the finale's Choirhall, can't be talked out of its war.
- **Sentinels** (`campaign/sentinels.ts`, `data/sentinels.ts`): the Dominion's guard faction, one
  pseudo-empire (`SENTINEL_ID`, `Empire.sentinel`, optional) like the pirates: in `state.empires`,
  never in `empireOrder`, always at war, no log, never eliminated, no colonies, drawn with the Ashen
  Choir's ships. `isOutsider` (in `relations.ts`) is the check for either; bounties are the
  pirates' only. Unlike the pirates they have no orders: `addSentinels` puts a fleet in a system,
  and it holds it and fights whoever comes.
- **Interface** (`components/campaign/`): a Campaign button next to Start new game opens
  `CampaignScreen` (the campaigns in order, each mission done, next, locked or "coming soon", a
  difficulty, Play or Play again); `StoryDialog` (the speaker and their words, or for the prologue and the epilogue the
  campaign's name and a narrator's text; Continue or Space); a prologue or epilogue with a cinematic
  (`render/cinematics/`: scenes drawn in code on a 2D canvas, `SCENES`; every species' pair, a file per species)
  shows it beside the text (`NarratedStory`, `CinematicCanvas`): one shot per paragraph, each as long
  as it takes to read (`shotDurations`), cross-fading, the last one holding; the paragraph on screen is
  lit, a click on another plays its shot; still frames with reduced motion; with narration on (see
  Sound) the voice reads the text and leads the shots instead. A shot can time its events to words:
  it names phrases of its paragraph (`Shot.cues`, e.g. the Quieting's "every machine fell silent"),
  and draws with the moment each is spoken (`sceneCues`: by the recording's timing marks when read
  aloud, else at reading speed; a test checks every phrase is still in its text). The dev gallery's
  Cinematics tab plays, slows, scrubs and steps them, with contact sheets (`?sheet` opens them all);
  `GoalTracker` (the goal card, opened under the top bar by its 🎯 chip, `MissionChip`, over panels and dialogs: open by itself once a story beat has been read, so at the start after the briefing, until the chip, its ✕ or a click outside it closes it; the chip pulses for a goal not opened yet; the hint's toggle is `goalHintOpen` in the store: the goal and a hint, which can be hidden, the days left or held, what
  not to do, and the mission's `targets` as chips that centre the map on them); the chip sets `data-hint` on the
  page, open card or not, and `index.css` rings the element marked with the same `data-hint` (the planet in the system
  panel, the Mine, the Habitat Dome, the speed buttons, the Colony Ship, the Frigate, the Troop Transport,
  Colonise, Invade, the Fleets button, the rally point, the build mode switch, the
  Research Lab, the research counter, the research panel's Queue buttons, the Diplomacy button,
  Patrol…, Defend area, the Fortress, the Aegis's and the Deep-Space Array's Start, Bombard, the Planet Cracker). The end screen becomes Mission
  complete / failed, with Try again, Campaign, and after a win Next (the next mission, if built).
- **Progress** (`loadCampaignProgress`, `markMissionDone` in `persistence.ts`;
  `sovereign-expanse.campaign`): missions won and the difficulty, kept apart from the saved game. A
  mission is open once the one before it is done (in dev builds every built mission is open, for testing). A mission saves in a slot of its own (see Persistence), so it
  never replaces a custom game's save, nor a custom game a mission's.
- **Dev gallery:** its Campaign tab (`scripts/dev-docs/campaign.ts`) lists every mission in order
  with its plan, read from `docs/CAMPAIGN.md` (each mission's numbered item, matched by its English
  name, and the finale's section), and for those built their goals, hints, story texts and setup,
  with a badge: ready (built, every text there), WIP (built, a text missing) or missing (not built).
  Each campaign shows its prologue and epilogue, and each mission folds open on a click, closed at first; the open ones are kept in localStorage
  (`sovereign-expanse.devGallery.openMissions`).
- **Hatching:** the Thorn Brood on a desert world in a tiny galaxy, a dormant rival (the Warden),
  two desert and barren worlds next door; goals: open the planet, build a Mine, start time, build a
  Colony Ship, send it, settle. Research and build modes locked.
- **The Hunger:** a small galaxy, the Warden dormant; 320 credits and 220 alloys; the worlds next
  door ice and ocean (poor for the Brood), six desert and barren ones two and three lanes out; goals:
  chart 8 systems, build a Habitat Dome, found a second colony, have four colonies by day 150.
- **First Blood:** a small galaxy, the Warden dormant; 200 credits and 150 alloys; a second colony
  next door with a Mine and two Frigates, and sentinels one lane past it (`firstBloodSystems`; 2 / 3 / 4
  Frigates by difficulty, `FIRST_BLOOD_SENTINELS`); goals: have five Frigates (built or queued), gather
  five in one fleet, destroy the sentinels (in 2D unless Simulated fleet battles is on).
- **The Cage:** a small galaxy; 300 credits, 250 alloys and 6 Frigates (`CAGE_START`); the control
  world is the dormant Warden's homeworld (`controlWorld`), charted for the player, full of people (at
  its cap, 21, so it doesn't grow), with Fortresses placed apart (no adjacency) and Frigates in
  orbit, which its Shipyard repairs (`CAGE_WARDEN`: 2 / 3 / 4 Frigates, 1 / 2 / 2 batteries); goals:
  have `CAGE_TRANSPORTS` (4) Troop Transports (32 Brood troops against 21 people and up to 2 batteries, 29 defenders), besiege the control world, take it
  (the landing in 2D unless Simulated ground battles is on). On hard the six Frigates need help.
- **Over the Wall:** the Brood's last mission; a small galaxy, the Tidebound (the Saltwater Compact)
  dormant; 450 credits, 400 alloys; on a path out (`overTheWallSystems`, which avoids only homeworld
  systems so it stays the same answer): a forward colony with a Shipyard next door (3 Frigates there,
  3 at home), a Tidebound guard at the gate two lanes out and another at their outpost three out, a
  full ocean world with batteries (`OVER_THE_WALL_GUARD`: 2 / 3 / 4 Frigates each, 1 / 2 / 2
  batteries), charted. Colonies are made with `placeColony`. Goals: set a rally point, set a build
  mode (unlocked here; research stays locked), destroy every armed Tidebound ship, take the outpost
  (its ~27 people need 4 transports). Then the debriefing and the Brood's epilogue.
- **Low Tide** (the Tidebound's first, after their prologue; speaker: Archivist Nauleth): a small
  galaxy, the Brood dormant; the homeworld lost its Mine and Trade Hub, and a second ocean colony
  next door is bare, both at 2 people (`LOW_TIDE`); nothing locked. Goals: build a Research Lab,
  choose a technology, queue another, have two colonies with 4 buildings, research two technologies.
- **Pages in the Deep:** a small galaxy, the Brood dormant; one Research Lab at home, a Colony Ship,
  an ocean world and a desert one next door (`PAGES_IN_THE_DEEP`). Goals: settle the ocean world,
  research Tidal Archives, have three technologies by day 140 (the Brood return).
- **Strangers:** diplomacy on, espionage locked; a small galaxy with two awake rivals, the Lithari
  (the Stone Assembly, peaceful, their homeworld charted) and the Brood (aggressive); a second colony,
  4 Frigates, 2 Destroyers and their techs (`STRANGERS`). Goals: meet the Lithari, open Diplomacy,
  keep the peace with them until day 150; at war with them, the mission is lost. (In AI runs the
  Brood go to war with the Lithari, not the player.)
- **Stolen Pages:** diplomacy and spies on; the Brood awake, met at peace under a 250-day truce,
  knowing five techs the player doesn't (`STOLEN_PAGES`); three colonies. Goals: fund
  counter-intelligence, fund a network on the Brood, grow it to 40, steal research (a
  `log.mission.stealResearch` entry); caught twice (recent incidents) loses it.
- **What the Water Kept** (the Tidebound's last, then their epilogue): diplomacy on; the Lithari
  peaceful at peace (a treaty and truce) with the player and at war with the Brood, the Brood at war
  with the player; a second colony with a Shipyard, 4 Frigates, 3 Destroyers and their techs
  (`WATER_KEPT`); Nauleth's Colony Ship, tracked as `refs.escort`. On the way to the Lithari
  homeworld (`escortRoute`), raiders hold two systems: pirate fleets with no orders (`addRaiders` in
  `pirates.ts`; 2 / 3 / 4 Frigates each). Goals: set a patrol, set Defend area, bring the ship to the
  Lithari homeworld; losing it (or founding a colony with it) loses the mission.
- **Deep Roots** (the Lithari's first, after their prologue; speaker: the Witness): a small galaxy,
  the Brood dormant; three colonies and 4 Frigates (`DEEP_ROOTS`). Its `update` sends two raider waves
  (`sendRaid` in `pirates.ts`: a pirate raid of given ships at the first raid system, with the usual
  raid orders) on days 60 and 120 (3 and 5 Frigates on normal). Goals: two Fortresses side
  by side, a colony in the Defense build mode, both waves gone; a colony besieged for
  `SIEGE_GRACE_DAYS` (10; `noteSieges` keeps since when in refs) loses it.
- **Slow Fire:** diplomacy on; at war since the start with the Aurel Concord (balanced) and the Brood
  (aggressive, with extra Frigates: `SLOW_FIRE`), who are at peace with each other; three colonies,
  Frigates, Destroyers. Goals: peace with the Concord (in AI runs they accept after day 90), take a
  colony from the Brood (`Relation.captured`); losing the homeworld loses it.
- **The Long Siege:** unrest on without random events (`GameOptions.unrest`, a mission option; absent,
  unrest follows random events as before); the second world (`refs.besieged`) starts full, idle and
  besieged by a dormant Brood fleet (`LONG_SIEGE`: 4 / 6 / 8 Frigates), its morale below 15. Goals:
  open it (`planetOpened`), break the siege by day 60 (`LONG_SIEGE.deadline`: from then on it may
  break away, so the tracker shows it as a deadline), bring its unrest to 0; losing it loses the
  mission. The player's Frigates and Destroyers start as one fleet, which breaks the siege at once
  on every difficulty (sent in halves, it fails on normal and hard).
- **Ruins:** random events on (with diplomacy); the Concord at peace under a truce. Its `update`
  makes the first events happen on set days (`scriptedEvent`: ancient ruins on day 3, a derelict
  ship on day 10, a merchant on day 18; `RUINS`), and marks each of four ruin systems (`ruinSystems`:
  two to four lanes out, a lane or two nearer the player than the Concord) found by whoever first
  stops a fleet there. Its `targets` list them in the goal tracker (clickable, ✓ / ✗). Goals: deal
  with the merchant, find three ruins; the Concord finding two loses it. (A player sending every
  ship at once wins by day ~40; a passive one loses.)
- **The Last to Fall** (the Lithari's last, then their epilogue): the Choir dormant; four colonies
  (two lanes out if there is no room next door), a fleet with Cruisers, Resonant Lattice
  (`LAST_TO_FALL`). Its `update` tells the Witness's four memories as story beats on days 25, 75,
  125 and 175 (`beats`: an interlude each, the game waiting for it), and sends four Choir assaults on
  days 30, 80, 130 and 180: raids under the Choir's own flag (`sendRaid` with an owner: the raid
  orders move them, the Choir's AI sleeps; `log.raidSighted` / `raidPlunder` / `raidLeft` name it).
  Goals: a Fortress on every colony, every assault gone; a colony besieged for 10 days loses
  it. (A defender sending its fleet to each assault's target holds on hard.)
- **Waking** (the Choir's first, after their prologue; speaker: Cantor-Seven): superweapons locked; a
  dead homeworld with 2 people and a Research Lab (`WAKING`), a dormant Loyal Choir far away. Goals:
  build a Habitat Dome, research Reclamation, have 30 population.
- **Voices in the Dark:** megaprojects on; the Silent Halls (dormant Choir) hold three colonies of 3
  minds each (their homeworld and two next to it; `refs.halls*`, charted, listed as targets), each
  with a vault its `update` opens the first time it is the player's (`VOICES`: 2,000 credits and
  alloys; `log.vaultOpened`); the player has Planetary Shields. Goals: take the three halls, start
  the Aegis.
- **The Loyal:** megaprojects on, superweapons open; the Orbital Lances already finished at the
  player's homeworld (a machine put in `megaprojects`, `Empire.machines` set), superweapon techs up
  to the Atomic Bomb's, a fleet with Cruisers (`THE_LOYAL`); the Loyal Choir awake (aggressive),
  three worlds charted and a fleet (4 / 6 / 9 Frigates). Goals: a Loyal world surrendering to the
  Lances (`log.colonySurrendered`), research the Atomic Bomb, eliminate the Loyal; losing the
  homeworld loses it.
- **The Ledger of the Dead:** megaprojects on; the Last Loyal (dormant, but their research still
  works their site) have a Cryptocurrency site at their homeworld, half done, with 5 labs, batteries
  and a guard (`LEDGER`); left alone they finish it in ~100 days. The player has the Lances again,
  labs, a fleet and transports. Goals: take the site (a megaproject is its planet owner's, work and
  all), finish it; the Loyal finishing it loses the mission.
- **Refusal** (the Choir's last, then their epilogue): the Choirhall's relay is a planet four lanes
  out (`relaySystem`, uncolonised), charted; sentinels guard it and a system half-way there (a
  Planet Cracker fires on arrival, so the guard on the way is what makes it fight); the relay's
  machines raid the player on days 60, 120 and 180 (`sendRaid` with the sentinels as owner;
  `REFUSAL`). Goals: build a Planet Cracker, shatter the relay by day 240; a colony besieged for 10
  days loses it.
- **Silver Tongues** (the Concord's first, after their prologue; speaker: Envoy Ilen Sarou):
  diplomacy on; the Tidebound (peaceful) and the Lithari (balanced) awake, everyone met and at peace
  (`SILVER_TONGUES`). Goals: give a gift, trade agreements with two empires, research Free Ports;
  declaring a war (`declaredWar`) loses it.
- **No Shots Fired:** diplomacy on; the Brood awake (aggressive), met at peace, their swarm two lanes
  from the player's home (`NO_SHOTS`: 6 / 9 / 12 Frigates); the player has Free Ports. Goals: fund a
  network on the Brood, research the Grand Embassy, make the Brood warm (40: the embassy alone only
  makes them friendly, so it takes gifts); war with the Brood loses it. (Generous gifts win it on
  hard; without gifts it isn't won, or ends in war.)
- **The Envoys:** diplomacy on; the Lithari and the Tidebound awake, at war with each other, at peace
  with the player. Its `update` mediates: while the player trades with both (`log.talksBegin`; the
  talks start again from nothing if either agreement ends), they make peace after 30 days
  (`makePeace`); and it sends the Choirhall's first machines at the player on days 50 and 110 (raids
  under the sentinels' flag, `withSentinels`; `ENVOYS`). Goals: trade with the Lithari, with the
  Tidebound, peace between them; war with either loses it.
- **The Gathering Storm:** a medium galaxy; diplomacy and megaprojects on; three allies awake (the
  Brood, the Tidebound, the Lithari), a treaty and a 400-day truce between every pair (allies are
  rivals bound by treaty: there are no directives yet); the allies' money in the player's treasury
  for the Array, Long-Range Sensors, labs, a fleet (`STORM`). Its `update` sends the machines on days
  40, 80, 120 and 160, each wave at the player and one ally in turn. Goals: start the Deep-Space
  Array, finish it; a colony besieged for 10 days loses it.
- **The Quieting** (the finale; the Concord's last, then their epilogue): a large galaxy; the four
  allies (the Brood, the Tidebound, the Lithari, the Choir) in treaty with a long truce; the Choirhall
  a dormant empire at war with the Concord only, its homeworld full, with 6 batteries, the Aegis (a
  finished machine) and the Throne (a sentinel fleet of Battleships and Cruisers); the Concord gets
  the treasury for the Lance, the techs up to Plasma Weapons and Battleships, labs and a fleet
  (`QUIETING`). Its `update` sends the tide (the machines at the player and an ally every 30 days,
  growing), shows the act interludes (`act2`, `act3`), and when the Lance is done removes the
  Choirhall's Aegis (`log.shieldBroken`). Goals: hold the tide to day 150, finish the Orbital Lances
  (the Concord Lance), take the Choirhall; then the choice, silence or wake (`choice`), and its
  debriefing. A colony besieged for 10 days loses it.

### Several humans

Step 1 of `docs/MULTIPLAYER.md`: one game, several human empires, no network yet. Rules in `players.ts`.

- **Setup:** `GameOptions.players` (optional; absent means one human, as before) lists each human's
  name, colour and species in seat order; `createGame` gives the first that many empires `isPlayer`,
  then `rivals` AI empires. The first seat is `playerId` and gives `empireName`, `empireColor` and
  `species` (`normalizeOptions`). Seats are cut to the galaxy's empires (`MAX_RIVALS_BY_SIZE` + 1),
  a taken colour gives way to the first free one, and with two or more humans `rivals` may be 0. AI
  empires draw species nobody chose first. A one-seat `players` makes exactly the game it would without.
- **Difficulty per AI:** `Empire.difficulty` (optional), from `GameOptions.aiDifficulties` (by AI, in
  order) or `handToAi`. Every rule that reads the AI's difficulty goes through `difficultyOf(state,
empire)` (its own, else `options.difficulty`): production (`AI_PRODUCTION`), the AI's planning
  (`AI_AGGRESSION`) and the war warnings. Humans produce ×1 whatever it says.
- **`playerId` is only the host's.** Rules read `isPlayer` (`humansOf`, `severalHumans`); the interface
  reads the store's `me` (see State store), never `game.playerId`.
- **The end:** with several humans (`severalHumans`: `players` has two or more, even after one was
  handed to the AI), a human who falls is out and the game goes on. It ends when one empire is left
  (`outcome.winner`), or when no human is (`winner: null`, a defeat for all). `outcome.result` is
  the host's; each device's comes from `resultFor(state, me)` (the end screen, its music, a mission's
  progress). No allied victory with several humans yet.
- **War warnings** go to every human, about AI rivals only (another human just declares war).
- **`handToAi`** (`empireId`: the empire handed over, `difficulty`): a human's empire other than the
  host's becomes the AI's for good, with a fresh AI memory; `log.handedToAi` to everyone. Only with
  several humans, not in missions (`error.alreadyAi` for an AI empire). Online, only the host gives it.

### Online play

All of `docs/MULTIPLAYER.md` (steps 2 to 7; step 1 is Several humans above): the lockstep core in
`src/multiplayer/`, plain TypeScript, tested over an in-memory network (`memoryTransport.ts`), played over the
real network (Trystero), the lobby and joining, the game itself, and resilience. How to play has a Playing
online tab (`OnlineRules`). Still to do: testing on separate devices and networks (the doc's open criteria).

- **Lockstep** (`lockstep.ts`): every device runs the same simulation and only commands travel. The host
  steps the game and sends a `frame` each tick ("these commands, then step to tick N"); guests apply
  frames in order (`applyFrame`) and never step on their own. Online ticks are `stepOnline`: the AI
  plays the empires no human commands, battles are always simulated.
- **Order delay:** every order, the host's too, is stamped for its device's tick + `orderDelay` (0.3 s:
  3 / 6 / 12 ticks at 1× / 2× / 4×) and applied by the host at that tick (a late one at the next; one
  stamped more than 2 s ahead is refused). At its tick it is validated against the state then; a
  refused one gets `rejected` with its `id` (the host's own: `onRejected`) and is left out of the frame.
- **Host session** (`host.ts`): seats by empire (`host`, `guest` with its device's `userId`, `ai`,
  `open`), hello and rejoin by `userId` (a device joining under way gets `start`), kicking, and checks on
  every order (`HOST_ONLY_COMMANDS`, the seat's own empire only, the host's own orders too, since the
  rules trust `empireId`; invasions always simulated). It keeps its daily hashes (`stateHash`, FNV-1a of
  `serializeGame`) for `HASH_DAYS_KEPT` days and answers a guest's different hash with a `snapshot`.
- **Pausing:** a human in play pauses (`pause`); a dropped guest in play pauses the game too
  (`disconnected`). Resuming is a vote of every connected human in play (watchers, the AI's and the fallen
  don't vote or pause): all `ready`, with nobody in play missing, starts a `RESUME_COUNTDOWN_MS` (3 s)
  countdown (`resuming`), then frames flow again. Pausing again takes a vote back. After
  `RESUME_WITHOUT_THEM_MS` (2 minutes) the host may resume without them. `handToAi` turns a seat to the AI
  at once (the command at the next tick), so the vote goes on without it.
- **Guest session** (`guest.ts`): queues frames and applies them with `pump(max)` (capped per animation
  frame later), sends orders instead of applying them, sends its hash at the start of every game day,
  and asks for a snapshot (`resync`) when a frame is missing.
- **Tests:** `__tests__/` (protocol, lockstep, sessions) and `fullGame.test.ts`: a host and two guests
  play 500 days at 2×, each human empire driven by the AI's own planning on its own device (its commands
  recorded by wrapping `act` and sent as orders), and every device, plus an observer replaying the
  frames, ends with the same game.
- **The network** (`transport.ts`, from Birdhouse, the only file importing Trystero): `connect(roomCode)`
  joins a room (Nostr relays for the handshake, the room code as its password, then WebRTC; public STUN, no
  TURN). Loaded with `import()` only; `vite.config.ts` keeps Trystero and its dependencies out of the
  vendor file (`LAZY_ONLY`) and out of the service worker's precache (`globIgnores`). Room codes and
  `#join=` links: `roomCode.ts`; every message for the inspector: `netLog.ts`.
- **Dev harness** (`devOnline.ts`, dev builds or `VITE_MULTIPLAYER_DEBUG`): `window.__online` hosts
  (`host({ speed, galaxySize, guests, rivals })` returns the code; `start()` once the seats are taken) or
  joins (`join(code, name)`), shows the game on the normal screen (the store's speed stays 0; the session
  drives it), and has `order`, `pause`, `ready`, `resync` and `report()` (ticks, lag, message counts and
  sizes by tag). Orders given through the interface still apply locally there (step 5 connects the store).
  `npm run online:proof` (`scripts/online-proof.mjs`) plays two headless browsers against the running dev
  server with it and reports connecting time, lag at the chosen speed, message sizes and whether both ended
  on the same game (`--seconds`, `--speed`, `--galaxy`, `--url`). Measurements: `docs/MULTIPLAYER.md`, plan
  step 3.
- **The lobby** (host session): seats grow as guests arrive (up to `maxSeats`: the galaxy's empires), each
  given a colour and species nobody has; a guest's `lobbyChoice` (name, colour, species) is taken unless
  another seat has the colour. The host sets the galaxy and speed (`setLobbyOptions`: a smaller galaxy drops
  the last AI seats, and is refused if the humans wouldn't fit), adds AI seats (`addAi`, each with its own
  difficulty), removes them and kicks guests (in the lobby a guest leaving or kicked gives the seat up).
  `launch(seed)` needs a guest and no open seat: humans first (host, then guests in arrival order), then the
  AI, and creates the game from the lobby (`players`, `aiDifficulties`; the lobby's seed, or `seed`).
- **Net store** (`netStore.ts`): the session for the interface: `host(choice, lobby)`, `join(code, choice)`
  (the dialog's choices become the seat's once seated; no host within `CONNECT_TIMEOUT_MS` (20 s): `failed`),
  the lobby controls, `start`, `leave`. It owns the session's clock (the host's ticks at the lobby's speed, a
  guest's capped `pump`) and enters the game screen with the game store's `enterOnline(game, me, online)`.
  `setConnector` swaps in the memory network for tests.
- **The game store online** (`GameStore.online`): `issue` checks each order locally (the device's own
  empire only, for the notice and the sound) and sends it to the session, which applies it after the order
  delay (`showNotice` shows the host's refusals too); `advance`, `setSpeed` and `togglePause` do nothing;
  nothing is saved to the solo slots (autosave, leaving the page, the end); Exit to menu leaves the session.
- **In the game** (step 5): every frame (or snapshot) goes to the game store's `onlineFrame`, which does
  what `advance` does after time runs offline, without pausing: the store's own orders (`ownOrders`:
  merges, invasions, build modes) are sent, not applied, each at most once per `AUTO_RESEND_TICKS` (30), and
  a refusal of one shows no notice (`autoOrders` in the net store); the random event, war warning, offer
  and build mode dialogs open (as their auto-pause options say) but time runs on, and closing them runs
  nothing; the atomic bomb dialog, the end of the game (`resultFor`) and the selection follow as offline.
  The top bar shows `OnlineTimeControls`: the pause button (Space or 0: `togglePause` / `setSpeed(0)` call
  `online.pause`; it pauses, or while paused takes back our ready vote; watchers can't) and the lobby's
  speed as text; speed keys do nothing. The net store keeps `pauseState` (the host's, or what a guest was
  told), `ready`, `resumeWithoutThem`; `PauseBar` (under the top bar while paused) shows who paused or who
  lost the connection, the Ready button, who is ready and whom the vote waits for (`seats.ts`: `inPlay`,
  `voters`, `missing`), the countdown, and the host's Resume without them after two minutes. A human whose
  empire falls while the game goes on gets `FallenDialog`: Keep watching (the map revealed, `watching` in
  the net store) or Leave. The menu's `OnlineMenuSection`: the room code (Copy) and every seat's state
  (hosting, connected, disconnected, computer, out of the game); its hint says Exit to menu ends the game
  for everyone (the host) or leaves it. In dev builds the net store is on `window.__netStore`.
- **Resilience** (step 6): the host saves its whole session (`onlineSave.ts`, `sovereign-expanse.hostedGame`:
  room, seats without connections, lobby, game; both `SAVE_VERSION` and `PROTOCOL_VERSION` must match) once a
  game day in idle time, when the page is hidden or closed, and when it exits to the menu; a finished game
  is never kept. The start screen's `OnlineSaveCards` offer Continue (`resumeHost`: the same room, the
  host session's `resume`, paused until every guest is back, each getting `start` when it greets) and, for a
  guest who played (`sovereign-expanse.joinedGame`: room and name; dropped on a refusal or the end), Rejoin.
  `start` carries the pause (a message sent after a big one can overtake it). A guest whose host is gone
  sees "The host lost the connection" in the pause bar. While paused for a disconnect, the host has, for
  each missing player, Let the AI play (at a difficulty: `handToAi`) and Free the seat (`release`: anyone
  with the code takes the empire over, no ban). A guest more than `CATCH_UP_SECONDS` (10) of frames behind
  asks for a snapshot instead (`resync`). `reconnectOnWake` (main.tsx) connects again after the page was
  hidden `WAKE_RECONNECT_MS` (10 s) or more. Every end of a session leaves its Trystero room, and a new
  connection waits for the old one to have left (`connectTo`); a failed connection offers Try again.
- **Screens** (`components/online/`): **Play online** (`PlayOnlineDialog`, O on the start screen): the
  player's empire (`EmpireFields`, remembered with the start options), joining by code or link
  (`parseRoomCode`, Paste), and hosting with the galaxy (`GalaxyFields`) and speed. An invite link
  (`#join=<code>`) opens it with the code filled in, and the hash is dropped. The **lobby**
  (`LobbyScreen`, shown by `App` while a session has no game): the code large with Copy code, Copy link and
  Share; the seats (the host's difficulty buttons, ✕ and Kick); our own empire (colour and species are the
  seat's, so the host's word shows); the galaxy and speed (the host edits, guests read); Leave and Start
  (with a guest). It also shows connecting, a refusal, a failed connection and a closed room, with Back.
- **Message inspector** (`components/online/DevMultiplayerDebug`, with `VITE_MULTIPLAYER_DEBUG` only): a
  📡 button over the game opens every message, newest first, with its payload; counts and bytes by tag;
  frames without commands are only counted; a desync's snapshot shows in red.

### Victory and defeat

`victory.ts`, checked after every tick and every command.

- **Surrender** (`diplomacy/capitulation.ts`, `CAPITULATION` in `data/endgame.ts`; `docs/ENDGAME.md`): daily after the AI
  (`dailyCapitulation`), with at most 3 empires left and not in missions, a computer rival (not dormant) whose war
  against an empire is lost by what it knows (`hopeless`: that empire holds a colony it took from it
  (`lostColonies`), its people at most 0.25 × that empire's people it has seen, its fleets at most 0.5 × that empire's
  forces it has seen) offers to surrender: to a computer empire accepted at once, to a human a `surrender` proposal
  (`log.surrenderOffered`, the proposal dialog and the Diplomacy panel; refused while a 2D battle between them waits,
  `validateAcceptSurrender`). Not again for 60 days (`Empire.surrenderOfferedAt`, optional). Accepted, `annex` hands
  every colony over as a seceding colony would (`log.surrendered` to all), and the loser is out at once. Victory is
  checked before sight is worked out again (in `step` and `applyCommand`), so its fleets are gone from everyone's sight.
- **Dominance victory** (`dominance.ts`, `DOMINANCE` in `data/endgame.ts`; `GameOptions.dominance`, on by default in the
  new game dialog and the lobby, absent off; never in missions): daily before victory is checked (`dailyDominance`), an
  empire with at least 75% of the people in all colonies (`dominantEmpire`, `populationShares`; two or more empires left)
  starts a countdown (`GameState.dominance`, optional: empire and since when; `log.dominanceStarted`), dropped when it
  falls below (`log.dominanceLost`); with 30 days left everyone is warned (`log.dominanceNear`, `DOMINANCE.warningDays`); after 180 days that empire wins (`log.dominanceVictory`; victory for the player if
  it is theirs, defeat otherwise; with several humans, `winner`). The top bar's `DominanceChip` (👑, the days left, in the
  empire's colour) shows it. The start and the warning pause the game (auto-pause option "Someone nears dominance victory",
  on by default) and open `DominanceDialog` (`dominanceNoticeId` in the store): who holds the people and their share
  against the line, what dominance victory is (at the start), the days left, and what to do: hold on if it is the
  player's, break it if it is a rival's; Continue or Space resumes, ✕ stays paused.
- An empire with no colonies left gets `eliminatedAt` (its tick). Everyone gets a
  `log.empireEliminated` entry (for the player, with the auto-pause option for it on, the game pauses and
  `EliminatedDialog` announces it: who, lost its last colony or surrendered to whom, how many empires are left; Continue or
  Space resumes, ✕ stays paused; `eliminatedId` in the store, set by `newElimination` after time runs, an online frame or
  an order; never for the player's own defeat or once the game is over, where the end screen tells it), its remaining fleets disband (so they can't besiege or
  block anyone), and it can't give orders any more.
- The game ends with `outcome: { result, tick }`: defeat when the player is eliminated
  (this wins over rivals falling at the same moment), victory when every rival is. There is no allied victory:
  the last allies part (see Diplomacy → Alliances).
- From then on `step` returns the state unchanged and every command is rejected
  (`error.gameOver`).
- The store pauses, drops the save and opens the end screen. The end screen shows days
  played, systems owned, colonies, population, ships built and lost, and every empire's
  status (`empireSummary`). "View the galaxy" closes it over the frozen map, and the top
  bar's "Results" reopens it.

### Computer rivals (AI)

`src/game/ai/`, every number in `data/ai.ts`.

- **Timing:** `step` calls `runAi` at the end of each daily update. Every AI empire
  `observe`s every day; every `AI_TURN_DAYS` (5) days, each on its own day of the cycle,
  it runs `aiTurn`. That makes twelve decisions in order, each seeing the result of the one
  before: disbanding (when bankrupt), research, megaprojects, construction, shipyards, rushing, development, scouts, colony ships, espionage, diplomacy, military. On
  the days between, it only picks a new research project if it has none, and rushes and develops if
  rich. It acts only through `applyCommand`.
- **No cheating:** what it knows of other empires is its memory (`GameState.ai`):
  enemy colonies as last seen (owner, population, defense) and armed enemy forces seen
  per system (forgotten after 30 days). Both are updated only from systems it can see.
  It decides whether a planet is free only while it sees it (or by its memory).
  Pathfinding uses the full lane map.
- **Economy:**
  - It researches in `AI_RESEARCH_ORDER`, once it has labs making points and can pay for the next tech
    while keeping `AI_RESEARCH_RESERVE` (150 credits, 80 alloys); otherwise it tries again daily. Chosen again the day one is
    finished.
  - It builds one building per colony at a time (`chooseBuilding` in `economy/autoBuild.ts`, shared
    with the player's build modes), in this priority: Fortresses when
    an enemy is near; for a colony in unrest, a Fortress if it has none, else a
    Habitat Dome if crowded; a Trade Hub when income is thin; a Research Lab per colony; Trade
    Hub or Mine by whichever of credits and alloys is short (`AI_ALLOYS_PER_CREDIT`); more
    Shipyards at big colonies once it has 3+ colonies (2 in all, `AI_SHIPYARDS_RICH` (4)
    with `AI_RUSH_CREDITS` in hand); Habitat Domes when full. It puts a building where it
    gets its adjacency bonus when it can.
  - It keeps reserves (`AI_CREDIT_RESERVE`, `AI_ALLOY_RESERVE`).
  - Its production is multiplied by difficulty (`AI_PRODUCTION`: 0.75 / 1 / 1.25).
  - **Rushing** (`planRush`): with `AI_RUSH_CREDITS` (800) or more, it rushes the heads of
    its ship queues, then its construction queues, as long as `AI_RUSH_RESERVE` (400) is
    left. This runs every day, not just on its turns.
- **Shipyards:** each keeps 2 ships queued (`AI_SHIP_QUEUE_RICH` (4) when rich). The
  priority: warships if threatened, Troop Transports
  for the target (only once it has `minAttackShips` warships to escort them), one Colony
  Ship at a time, then warships up to `warships + warshipsPerColony × colonies`, plus one
  per `AI_CREDITS_PER_EXTRA_WARSHIP` (750) credits in hand, as long as it can pay their
  upkeep. Which warship: of the types it can build and afford, the one furthest below its
  share in `AI_WARSHIP_MIX` (frigate 2, destroyer 2, cruiser 3, monitor 1, battleship 2),
  so its fleets are mixed; it researches every Military and Shipbuilding tech
  (`AI_RESEARCH_ORDER`).
- **Fleets:**
  - Scouts (only the one each empire starts with: Scouts can't be built) chart the nearest uncharted system. With nothing left to chart, they watch
    known enemy colonies from a neighbouring system, out of reach of planetary guns.
  - Colony ships settle the best known free planet (habitability × room, less for
    distance), one ship per target.
  - Military fleets merge when stopped together, then each decides in this order:
    1. Retreat if outmatched (`AI_RETREAT_RATIO`).
    2. Invade if at the target with its defenses down and troops enough.
    3. Break a siege of one of its own colonies that can't hold out alone
       (`AI_SIEGE_BREAK_RATIO`).
    4. Hold a siege at the target until troops arrive.
    5. Defend a threatened colony.
    6. Attack, from any of its colony systems (the capital, or one it is guarding).
    7. Reinforce a siege in progress from the capital, unarmed Troop Transports included.
    8. Otherwise wait at the capital.
- **Attacking:**
  - Its target is the cheapest known enemy colony: defense strength, defenders and
    distance, chosen from `firstAttackDay` on. It keeps it only while a fleet is on its way
    there or besieging it; otherwise it chooses again every turn.
  - It sails with `minAttackShips` warships, troops enough to outnumber the defenders
    it last saw (batteries included), and `attackRatio(ctx)` × the estimated defense (the colony plus that
    empire's forces seen nearby).
  - **Boldness:** the ratio falls from the difficulty's `attackRatio` to
    `AI_MIN_ATTACK_RATIO` (0.9) as its credits approach `AI_BOLD_CREDITS` (3,000).
    Credits pile up while a war stands still, so equal rivals end up attacking.
  - Strength is √(total attack × total hull) (`ai/strength.ts`).
- **Difficulty** (`AI_AGGRESSION`): easy 2× / normal 1.5× / hard 1.2× strength needed,
  a fleet size cap, and the first attack day (150 / 90 / 50), on top of the production
  multiplier.
- **Tuning results:** against a passive player it attacks at around day 190–230 and wins
  within a day. Over 16 AI-vs-AI games of 1,500 days (sizes tiny to medium, 1–3 rivals,
  all difficulties), rivals capture about 10 colonies a game, every game sees fighting,
  and 4 of 16 end with a winner. With rushing, more Shipyards and the extra warships, a
  check of 8 such games (before morale and adjacency) left most treasuries between a few
  hundred and ~50,000 credits at day 1,500 (100,000–300,000 before), with more lopsided
  wars; the biggest winners still pile up ~100,000+. Income late in a game (300+ credits a
  day) outgrows what the AI can build.
- **Tests:** rule tests use the AI-free `step` / `stepMany` from `__tests__/helpers.ts`, so
  rivals don't interfere. `ai.test.ts` covers the AI itself and the bot simulations (AI vs
  AI for 500 days, every state checked with a save round trip).

### Options

⚙ in the top bar, and Options on the start screen (`OptionsDialog`; two columns from the
`md` breakpoint, like the new game dialog). Player
settings live in `src/settings.ts`, kept in localStorage (`sovereign-expanse.settings`,
via `persistence.ts`), not in the saved game. Unknown or invalid stored values fall back to
the defaults. Defaults are the same on every device.

- **Save every** 10 / 25 / 100 game days (default 25): the autosave interval
  (`settings.autosaveDays`, used by `isAutosaveDue` in the store's `advance`).
- **Save when switching away** (default on): saving on window blur and on the page being
  hidden (`settings.saveOnFocusLoss`, read by `saveWhenLeaving` at the moment it fires).
  Closing or reloading the page (`pagehide`) always saves, whatever the option says.
- **Merge fleets that meet** (default on): when one of the player's fleets arrives at a
  system where another of theirs is stopped, the store merges them with ordinary
  `mergeFleets` commands (`arrivalMerges` in `game/fleets/autoMerge.ts`). Only arrivals count,
  so a fleet split on purpose stays split. The selection follows the merged fleet.
- **Invade when troops suffice** (`settings.autoInvade`, default off): after every
  `advance`, each of the player's stopped fleets at a besieged enemy colony whose troops
  outnumber its defenders (population × 1, plus its staffed batteries) invades it with an ordinary `invade` command
  (`autoInvasions` in `game/fleets/autoInvade.ts`), in 2D unless Simulated ground battles is on.
  One fleet per colony, the first in creation order with troops enough. It never invades
  at even or worse odds; those stay a click in the fleet panel.
- **Sharp graphics** (default on): the map and 2D battles draw at the screen's full pixel
  density. Off, at 1 canvas pixel per CSS pixel (`renderResolution` in
  `render/resolution.ts`; the map applies a change at once): far less for the GPU on
  high-density screens such as tablets.
- **Simulated fleet battles** and **Simulated ground battles** (both default off): see
  2D battles.
- **Fight in 2D from** (`settings.tacticalMinShips`: all, 10, 20 or 40 ships; default all; shown only with Simulated
  fleet battles off): a ship battle with fewer ships there (every side's in it, `battleShips` in `combat.ts`) is simulated
  instead of waiting for 2D (`dailyCombat` / `step` take `tacticalMinShips`). A battle may still go 2D on a later day
  once reinforcements make it big enough.
- **Minimap** (default on; `settings.minimap`, also G in a game): see Interface → Minimap.
- **Sound:** Volume, Music, Sound effects, Narration and Mute, and Read the story aloud (default on;
  `settings.narration`; see Sound).
- **New colonies** (default Ask): the build mode of colonies the player founds or takes (see Build
  modes).
- **Pause the game when** (all on by default): one toggle per event in `settings.autoPause`
  (`AUTO_PAUSE_OPTIONS`, and the log entries behind each in `AUTO_PAUSE_EVENTS`): an enemy
  fleet reaches a colony (`log.enemyFleetArrived`), a battle starts (`log.battleStarted`,
  `log.laneBattleStarted`), a colony is besieged or bombarded, a colony is lost, research is complete,
  a rival declares war (`log.warDeclared`), a rival is considering war or ending your alliance (`log.consideringWar`,
  `log.allianceEnding`, which also open its dialog), foreign agents strike or are caught (`log.agentsStruck.*`,
  `log.spiesCaught`), a rival offers peace, trade or an alliance, or calls you to arms (`log.peaceProposed`,
  `log.tradeProposed`, `log.allianceProposed`, `log.callToArms`, which also open its dialog), a random event happens (`log.event.*`, which also opens its dialog: see Random events), an empire is out of the game
  (`log.empireEliminated`, which also opens its announcement).
  The store's `shouldAutoPause` pauses when the player gets one of them.

### Sound

All of `docs/SOUND.md`: sound effects and music, all made in code with the Web Audio API (no
audio files). The one exception is the story's narration, recorded ahead of time (below). Code in
`src/audio/`; `src/game/` knows nothing of it.

- **Engine** (`engine.ts`): one `AudioContext`, created and resumed on the first `pointerdown`
  or `keydown` (`unlockAudio`; browsers allow nothing earlier), suspended while the page is
  hidden. Master → music and effects gains (squared, so sliders feel even), and a compressor.
  A reverb made in code on the effects bus (`space` in a recipe sends to it).
  `playSound(id, { pan, pitch, volume })` skips a sound within its `cooldown` or past its
  `maxVoices`, cuts the oldest beyond `MAX_VOICES` (16), and varies the pitch by `jitter`.
  Without Web Audio (tests) every call does nothing. In dev builds `__sound('click')` plays one
  from the console.
- **Sounds** (`sounds.ts`, `SOUNDS`): recipes of oscillator or noise voices with a pitch
  sweep, envelope and filter, optional FM (`fm`, metallic and electric tones) and saturation
  (`drive`), and a reverb send (`space`). Tune them there.
- **What plays** (`useAudio.ts`, used once in `App`):
  - Buttons click (one listener on the document); switches go up or down; `data-sound` on a
    button picks another sound or `none`. The click gives way when the same click already made
    a sound (`soundJustPlayed`).
  - Panels opening and closing (`open` / `close`), a refused order (`refused`, with its notice).
  - The player's new log entries (`eventSounds` in `gameSounds.ts`, `EVENT_SOUNDS`: at most two
    kinds per update, the most important first; some, such as gifts sent, are silent),
    and their fleets reaching the end of a route (`fleetArrived`; patrolling and defending
    fleets don't count).
  - Orders (`commandSound`, played by the store's `issueAll` through `orders.ts`): moving,
    building, cancelling, rushing, invading (superweapons sound with their blast, from the log).
  - 2D battles (`battleSounds.ts`, fed each frame by the battle views): lasers by ship size
    (`laserLight`, `laserHeavy` from `SHIP_SIZE` 16) and their hits at the target (`hitLight`,
    `hitHeavy`); in ground battles energy weapons, no gunpowder: tanks', grav tanks' and turrets' laser cannon
    (`groundLaser`) and their blasts (`groundImpact`), militia blasters (`groundBlaster`, sparse), Fortresses' heavy lasers; explosions,
    panned by position, then victory or defeat. Simulated battles have only their log sounds.
- **Music** (`compose.ts` writes the notes, `music.ts` plays them): pieces made of a chord
  progression and melodies picked by a seeded generator, played by instruments made in code
  (pad, drone, bell, pluck, bass, stab, kick, snare, hat) through a reverb made in code. A
  scheduler queues notes 0.3 s ahead on the audio clock. `pieceFor`: Title (D Lydian, 70 BPM)
  on the start screen, Expanse (A minor, 55 BPM) in a game, Story (D minor, 48 BPM, quiet: a drone,
  pads and a few soft bells under the voice; always at a music volume of 55%, `STORY_MUSIC_VOLUME`,
  whatever the Music setting, though Mute silences it) while a prologue or epilogue plays its cinematic, Battle (the same chords as Expanse, 110 BPM)
  while a 2D battle waits (`isWaiting`), and a Victory or Defeat cue on the end screen.
  Changing pieces crossfades over 2.5 s. It plays on while the game is paused.
- **Narration** (`narration.ts`): the campaign's prologues and epilogues that have a cinematic are
  read aloud, a paragraph at a time.
  - **Recordings** (`npm run narration`, `scripts/narration.mjs`): every prologue and epilogue
    paragraph recorded ahead of time with Kokoro (an Apache-2.0 voice model, run on the CPU through
    `kokoro-js`, a dev dependency) in one voice (`NARRATOR`: `bm_lewis`, speed 0.9), a sentence at a time (0.45 s apart; each trimmed to its speech at 1.5% of its peak, keeping 120 ms after it, `TRIM`, so soft word endings stay),
    with timing marks (`[character, seconds]` where each sentence, and each clause after a comma,
    semicolon or colon, begins: clause starts from the pauses the voice leaves there; `marksFor`),
    levelled and
    encoded as mono MP3 (`wasm-media-encoders`): one file a paragraph in `public/narration/`
    (~5 MB in all), listed with a fingerprint of its text (`textHash` in `narrationHash.ts`, shared
    with the game) and named with one of the text and the narrator (so cached copies never go stale) and listed in `src/audio/narration.json`. A run records only paragraphs that are
    new or changed (`--only <campaign>`, `--force`), and deletes files no longer listed; changing
    the narrator records everything again. `--sample` writes a passage in several voices with a page
    to compare them (`narration-samples/`, git-ignored), `--list` lists the voices. The first run
    downloads the model (~330 MB) into the transformers.js cache. **After changing a prologue or
    epilogue, run it** (a test checks that every listed file exists, not that every paragraph has one).
  - **Playback:** `recordingsFor(key, paragraphs)` gives each paragraph's file while its text still
    has the recorded fingerprint; `fullRecording` all of them, or null if one is missing. A text is
    read aloud only with every paragraph recorded; otherwise (and if a recording fails to load, or
    sound isn't unlocked yet) its cinematic runs by reading time, as with narration off. Recordings
    play through the audio engine's context (`audioContext`) straight to the speakers at Volume ×
    Narration (the next one loads meanwhile; the last 6 decoded are kept). The service worker keeps
    each file once played (`CacheFirst`, not precached).
  - The voice leads the cinematic: a shot holds until its paragraph has been read
    (`CinematicCanvas`'s held mode); a click on a paragraph reads on from there. At the narrator's
    pace (`NARRATION_PACE` in `cinematic.ts`): the first shot plays 1.5 s before the voice begins,
    each later shot comes on as the paragraph before it ends and its voice 2 s later (`voicePause`),
    and the narration is over 3 s after the last voice (`narratedDurations`: the shots' lengths
    read aloud; cues are timed after the pause). On by default
    ("Read the story aloud"), silent when muted. The dev gallery's Cinematics tab plays each card on its
    own (Play / Pause on the card, one at a time; read aloud, on the narrated timeline, stopping at
    its end), sounding as the game does: the Story music, and
    with its Narration box on (kept in localStorage, `sovereign-expanse.devGallery.narration`) the
    text read aloud, seeks reading on from their shot (a card not fully recorded says so and plays silently).
- **Options:** Volume, Music, Sound effects and Narration (0–100 in steps of 5; 70 / 50 / 70 / 80), Read the story aloud and Mute,
  also the speaker button (`MuteButton`) in the top bar and on the start screen, and M in a game.
- **Sound gallery:** the dev gallery's Sounds tab (`npm run dev:pages`; page code in
  `scripts/dev-docs/sounds.ts`) has a button for every sound and piece of music, the volumes,
  and battle demos that fire many sounds at once to hear the limits. It reloads when a recipe is
  saved.

### Interface

- **Event log:** collapsible, and collapsed on screens narrower than 768 px at the start
  (`eventLogOpen` in the store). Collapsed, it is one small pill (at most 36rem wide): an "Events"
  button with a badge for unread entries (red if one is a warning), and beside it, past a divider, the
  latest entry on one line, clickable like an open entry. An entry too long for it scrolls
  (`ui/ScrollingText`, with the Web Animations API): it holds 2 s at the start, slides left at 40 px/s
  until its end shows, holds 2 s, fades out and back in at the start, and again; the pointer over it
  pauses it, and with reduced motion it wraps onto two lines instead. Opening or closing the log marks everything as
  seen (`logSeenId`), and a continued game starts with its old entries seen. Open, it shows
  the last 6 entries under a header with a "Hide" button. Finished buildings and ships are
  not logged: they crowded it out.
- **Screen layout:** the side panels (fleet, system) sit in the top-right corner and the
  event log in the bottom-left, so neither pushes the other aside. On narrow screens the
  panels stop above the collapsed log button. The top bar stays one row at every width from 320 px
  (with a long empire name, six-figure treasuries, debt, a mission's chip and diplomacy): below `2xl`
  the empire's name (renaming is in the menu too) and the Colonies, Fleets and Diplomacy labels give way
  to the colour dot and icons, below `xl` the research project's name too, below `lg` the speeds become
  one button stepping 1× → 2× → 4×, the sound button goes (Mute is in Options and on M) and gaps narrow.
- **Minimap** (`Minimap`, drawn by `render/minimap.ts` on a 2D canvas): bottom right, under the side panels in
  their column (which shrink to leave it room), smaller below `sm`. It fits the whole galaxy and shows what the map
  does, over the empires' **territory** as the player knows it (`territoryGrid`: every point within 0.9 median lanes of a
  colonised system in sight takes the nearest one's colour, so empires meet at a clean border, drawn stronger; on a
  2 px grid, smoothed, recomputed only when colonies, knowledge or size change): charted systems and lanes, unexplored systems next to them, owners and fleets in sight, the selected system,
  and a small ring where the map is looking (the screen's middle). It turns with the map's rotation, about its middle, so its
  up is the screen's up; the galaxy is fitted into a circle so nothing is cut off at any angle (`minimapTransform`,
  `minimapPoint`). A click or drag centres the map there, the point turned back (`minimapToWorld`, `Camera.centerOn`, through
  `render/mapView.ts`, which holds the map's camera and view). Redrawn on its own animation frames, only when something it
  shows changed. G, its ✕ (top right) or Options shows or hides it (`settings.minimap`); hidden, it leaves a small 🗺️ button with its
  keycap in its place, which opens it again. Beside it, in small letters, the map's tilt and rotation ("tilt 35°" over "turned −24°", live as the
  arrow keys change them; `mapView.view`). **Diplomacy view:** its 🤝 button (top left) switches the map between colouring
  empires by owner and by relation to the player (`mapMode` in the store, interface only; `render/relationColors.ts`): you
  light blue, allies green, peace violet, considering war amber (`Relation.hostile`), war red. System names, fleet icons
  and their routes, and the minimap's territories, systems and fleets all follow it; peaceful empires aren't faded in it
  (the colour says it); a legend sits above the minimap while it is on.
- **Phones and small tablets** (below `md`, 768 px): the top bar keeps only money and time: the
  mission chip (icon only below 360 px), credits and alloys (their daily rate only when negative), pause,
  the speed button, and ⋯ (`TopBarMore`): a list of large rows with the day, research and its project, Colonies, Fleets,
  Diplomacy, Centre on homeworld, sound and Menu. While a hint points at research, the fleet list or
  diplomacy, ⋯ is ringed too (`hint-more` in `index.css`). The
  colonies table becomes cards below `lg`. Segmented controls share their width equally, wrapping
  labels (smaller below `sm`), and the new game dialog fills the screen, so five options fit at 390 px.
  Panels have solid, semi-transparent backgrounds (no `backdrop-blur`: re-blurring the map
  every frame is too costly on tablets). Screens keep clear of camera cutouts and rounded
  corners with the `pad-safe-*` utility (`index.css`; `viewport-fit=cover` in
  `index.html`).
- **Touch screens** (`pointerType` other than mouse):
  - **Tooltips** (`TouchTooltip`, mounted once in `App`): holding a finger still (450 ms) on anything
    with a `title` shows it in a bubble (above the finger if there is room), and the tap ending the
    press is swallowed, so reading doesn't press. Small controls (✕, a queue's cancel and rush) have
    their hit areas padded out with negative margins, and top bar buttons are at least 36 px tall.
  - **Map:** taps hit stars and fleets within 1.5× the mouse distance (`TOUCH_HIT_SCALE`). A
    long press (`LONG_PRESS_MS`, 450 ms, without moving) on a system orders the selected
    fleet there, like a right-click. Tapping a system keeps the player's selected fleet
    selected (`selectSystem(id, keepFleet)`), and the system panel then offers "Send …
    here" (it also appears with a mouse, when a fleet is selected over an open system
    panel).
  - **2D battles:** with units selected, a tap on empty ground moves them and a tap on an
    enemy attacks it. Tapping one of your own adds it to the selection or takes it out (touch
    has no Shift); dragging draws a selection box as with a mouse.
  - **Shipyard:** every ship has ×5 and ♾ buttons (batch, continuous production), so nothing
    needs Ctrl or Shift.
  - **Queues** (`CompactQueue`): a waiting item shows its cancel mark on hover; on touch the
    first tap shows it and a second tap cancels.
  - **Surface grid:** a line under it describes the tile last tapped (or hovered with a
    mouse), since tooltips don't exist on touch screens.
  - **Screen stays on** (`keepScreenOn` in `wakeLock.ts`, used by `GameScreen`): on touch
    devices (`pointer: coarse`) a game holds a Screen Wake Lock while the page is visible,
    requesting it again after the page was hidden (the browser drops it then), paused or
    not. Released on leaving the game screen. Desktops and browsers without the API are
    left alone.
- **Version:** the Changelog dialog (from the start screen) shows `__APP_VERSION__` beside its title, set in `vite.config.ts` from git:
  "<commit date> · <short hash>" (e.g. "2026.12.01 · 8568976"), the same wherever the commit
  is built, shallow clones included (Vercel fetches only 10 commits, so a commit count is
  unusable). "-dev" marks the dev server and local builds with uncommitted changes; CI
  builds (`CI` / `VERCEL` set) never get it. "dev" without git. The build time is in its
  tooltip.
- **Dev tools:** in dev builds the new game dialog has an "All research done (dev)" switch (`GameOptions.allResearch`, not
  remembered with the start options; `withAllResearch` in `setup.ts`): every human empire starts with every tech it
  could research (the tree and its own species' pair) and its atomic bombs. Beside it, "Start with 10k resources (dev)"
  (`GameOptions.richStart`, likewise): every human empire starts with `RICH_START` (10,000 credits and alloys). In dev builds, Options has a Dev tools section
  (`import.meta.env.DEV`, left out of production builds): Reveal map ignores fog of war (the store's `revealMap`, not
  saved), and Show FPS (`settings.showFps`) shows an FPS counter in a game with the slowest frame of each half second
  (`FpsCounter`). In dev builds the store is on `window.__sovereignStore`. Debug mode (dev builds, or `?debug=1` in the
  address once, `?debug=0` to turn it off; see `debug.ts`) logs to the console. With
  `VITE_MULTIPLAYER_DEBUG` set, online play's message inspector shows, and its console harness
  (`window.__online`, also in every dev build) is in that build too (see Online play).

## Tech stack

Same base as the sibling project `../birdhouse`, plus PixiJS for the map:

- **Vite 8** + **React 19** + **TypeScript** (`create-vite`, `react-compiler-ts` template)
- **React Compiler** via `@rolldown/plugin-babel` + `reactCompilerPreset()`
- **PixiJS 8**: WebGL rendering of the galaxy map (stars, hyperlanes, fleets, fog of war).
  Used imperatively from one React component (`GalaxyCanvas`); no `@pixi/react`. The 2D
  battles draw on plain 2D canvases.
- **Tailwind CSS v4** via `@tailwindcss/vite`: all HTML UI (panels, planet grid, research)
- **zustand**: the app store (game state, UI selection, game speed, options)
- **clsx** and **tailwind-merge**: behind `cn` (`ui/cn.ts`), which joins conditional Tailwind classes and resolves conflicts
- **@dnd-kit/core**: drag and drop for placing buildings
- **i18next + react-i18next**: English (`en-us`) only for now
- **vite-plugin-pwa**: installable, offline-capable PWA
- **vite-plugin-mkcert**: local HTTPS for `dev` (`https://localhost:8345`) and `preview` (`https://localhost:4173`)
- **vitest** for tests, **oxlint** for linting
- **marked** (dev only): renders the docs in the dev gallery's Docs tab
- **playwright** and **@playwright/mcp** (dev only): `npm run shots` and the browser for agents (`.mcp.json`)
- **trystero**: online play's connection (WebRTC, Nostr relays for the handshake), lazy-loaded, as in Birdhouse
- **kokoro-js** and **wasm-media-encoders** (dev only): `npm run narration` records the story's narration
  with the Kokoro voice model and encodes it as MP3

### Commands

| Command                | Purpose                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Dev server (HTTPS, `https://localhost:8345`) and the dev gallery                                            |
| `npm run build`        | Type-check (`tsc -b`) + build                                                                               |
| `npm run lint`         | oxlint                                                                                                      |
| `npm run preview`      | Serve the production build (HTTPS)                                                                          |
| `npm run test`         | vitest: every `__tests__/*.test.ts` under `src/`                                                            |
| `npm run dev:pages`    | Only the dev gallery: docs, campaign, cinematics, effects, ships, fleets, space battle, ground, species, research, sounds |
| `npm run simulate`     | Plays AI-vs-AI games and prints balance statistics                                                          |
| `npm run narration`    | Records the story's narration with Kokoro (changed paragraphs)                                              |
| `npm run online:proof` | Two headless browsers play online over the real network (dev server)                                        |
| `npm run shots`        | Screenshots of the screens at every size (`screenshots/temp/`); `--readme`: the README's images             |

Requires Node.js v26.

The dev gallery (`scripts/dev-pages.mjs`, one page with a tab each for the docs, the campaign, its
cinematics, effects, ships, fleets (their map icons), space battle (a pre-made 2D ship battle of two mixed fleets in
open space, a nebula and an asteroid field, `scripts/dev-docs/spaceBattle.ts`: Fight fights them out live, Sound plays the
first one's sounds for tuning), ground (the ground battles' battlefield on each planet type,
`scripts/dev-docs/ground.ts`; Fight fights them out live, Sound plays the first one's sounds), species, the research tree and sounds, kept in the address as `#docs` / `#campaign` /
`#cinematics` / `#effects` / `#ships` / `#fleets` / `#space` / `#ground` / `#species` / `#research` / `#sounds`; served by `dev-page.mjs`) runs a small Vite dev server of its
own (from port 5180, with a cache of its own, `node_modules/.vite-dev-pages`) and prints its address;
it reloads by itself when a file it uses changes. `npm run dev` starts it beside the game's server.
With `--file` (`npm run dev:pages -- --file`) it writes a standalone HTML file instead
(`dev-docs.html`, git-ignored) and opens it in the default browser. The Docs tab, first
(`scripts/dev-docs/docs.ts`), shows every Markdown document about the game, a tab each: README.md
first, then AGENTS.md, then every file in `docs/` (a new one gets its tab by itself; `#docs/<name>`),
rendered with `marked`. Headings get GitHub's ids, so links to a section work, and a link to another
of them, or its name in code (`docs/SOUND.md`), opens its tab.

`npm run shots` (`scripts/screenshots.mjs`) opens the running dev server (`--url`, default
`https://localhost:8345`) in headless Chromium with a fresh profile per shot (your save and options are
never touched), reaches each scene through `window.__sovereignStore` (start, map, planet, research,
diplomacy, fleets, mission, goal, overview; `--scene`) and saves it per size (`--size`) in `screenshots/temp/`,
listing console errors. `--readme` makes the README's images instead (`screenshots/*.jpg`, tracked: galaxy-map,
diplomacy-and-spies, fleet-battle, ground-battle, start-screen; `--scene` picks some) at 1600×900, from a medium galaxy
the AI has played for 330 days (`README_GAME`, seed `readme-2026`), with staged battles; run it again when the screens
they show change. **Screenshots are JPEG** (quality 88), for file size: a PNG of a detailed battlefield is over a
megabyte. **Temporary screenshots** (comparisons while developing, an agent's checks) go in `screenshots/temp/`, which
is git-ignored; only the README's images live in `screenshots/` itself. After installing packages, restart the dev server: its prebundled dependencies
go stale and the map's lazily loaded PixiJS chunk fails (a 504). `.mcp.json` adds a Playwright MCP
server (headless, isolated) for agents such as `playtester` to drive the game in a browser.

CI (`.github/workflows/test.yml`) runs `npm test` on every push to any branch. `.github/workflows/changelog.yml`
runs `scripts/changelog.mjs` (on purpose no npm script, so it isn't run by hand) a minute after each push to master and pushes its `docs: changelog` commit, if any (pushes
close together share one run), so pull before pushing again.

> Scripts: Python should not be used in this project. Write throwaway scripts (bulk edits, data checks)
> in Node.js (`node script.mjs`, or `node -e`), as the project's own scripts are.

> Windows note: run vitest from a path with an upper-case drive letter (`C:\...`).
> With a `c:\...` cwd vitest loads two module copies and every suite fails with
> "Vitest failed to find the current suite".

## Architecture

### The simulation is pure and UI-free

- Everything in `src/game/` is plain TypeScript: no React, no Pixi, no DOM, no
  `Math.random()`, no `Date.now()`. Randomness goes through a seeded RNG stored in the
  state, so the same seed and the same commands always replay the same game.
- One `GameState` object holds the whole game. It changes in exactly two ways:
  - `applyCommand(state, command) => state`: a player or AI order (build, move fleet,
    set research, …), validated first. Invalid commands are rejected with a
    `GameMessage`, and the state is not changed.
  - `step(state) => state`: advances the simulation by **one tick**.
- **Immutable updates.** Never mutate state; return new objects and reuse unchanged
  branches (structural sharing) so React and the renderer can compare by reference.
- The AI uses the same `applyCommand` API as the player. It never touches state directly.
- The 2D battles (`src/tactical/`) run outside the simulation, in real time, and hand their
  result back as a command (`resolveBattle`, `resolveInvasion`).

### Time

- **1 tick = 0.1 game day.** Movement and combat advance every tick; economy
  (production, population growth, construction, research, upkeep) runs once per day,
  on every 10th tick.
- Game speeds: paused, 1× (10 ticks/s ≈ 1 day per second), 2×, 4×.
- The game loop (`src/loop.ts`, not in `src/game/`) uses `requestAnimationFrame` with a
  fixed-timestep accumulator: it runs as many `step`s as real time requires, capped per
  frame (`MAX_TICKS_PER_FRAME`) so a background tab doesn't freeze the page when it comes
  back. Commands are applied by the store as they are issued, between frames.
- The game pauses itself on important events (see Options → Pause the game when) and while
  a 2D battle waits.

### State store and rendering

- `src/store/gameStore.ts` (zustand) holds `game`, the speed, the options and UI-only
  state: the selected system / planet / fleet and open panels. UI-only state is never
  saved.
- **`me`:** the empire this device commands, set with `game` (`game.playerId` offline; `setMe`
  switches to another human empire, for tests and dev tools; online, the seat). Components read it
  with `useMe()` (or `s.me` in a selector), and helpers outside React take it as a parameter (the
  renderer, sounds, 2D battles, `ownSelected`, `cycleTarget`). Never `game.playerId` in the interface:
  the shared `GameState` must be the same on every device, so `me` can never live in it.
- **The store's own orders** (new ships joining a fleet, merging fleets that meet, invading when troops
  suffice, new colonies' build modes) are worked out by `ownOrders` for `me` after time runs, and
  applied through its one `give` function, so online play can send them instead.
- HTML panels read the store with selectors. **Selectors return existing values only**;
  derive new objects in components, or zustand re-renders forever (for a derived object,
  `useShallow`, as the top bar does for its daily rates).
- **Select narrowly.** `game` changes on every tick, so a component that selects all of it
  re-renders 10–40 times a second. Always-visible parts (top bar, event log, notices)
  select only what they show (`s.game?.log`, the day, …); `formatMessage` needs only
  `NameSource` (planets, systems, empires). Panels that show much of the game (system, fleet and planet
  panels, the colonies table, research, diplomacy) use `usePanelGame()` (`store/panelGame.ts`): the game at
  once after an order or any other change, but while time runs at most every `PANEL_REFRESH_MS` (250); the
  minimap follows the game as often.
- **Reports are cached per state:** `colonyReport` and `empireReport` (without bankruptcy's idled buildings)
  keep their result for the state object they were asked about (a `WeakMap`), so the AI's many asks within one
  state cost one report. Never mutate a report.
- `GalaxyCanvas` creates the Pixi `Application` once and reads the store every frame
  (`useGameStore.getState()`, not a React subscription). `GalaxyRenderer.update` redraws
  only the layers whose inputs changed and returns whether the frame needs rendering at
  all; Pixi's own per-frame render is taken off the ticker. While time runs with fleets in
  flight it renders every frame (fleets are interpolated between ticks with
  `tickFraction()`); with only pulsing rings (a selection, a battle) about 20 fps; an idle
  map not at all. While zooming, lanes scale with the map and are redrawn at the right
  width once the zoom settles.
- Star and label objects are kept in a map keyed by system id; fleets are drawn into one
  `Graphics`. Pointer events on the canvas go to store actions: left-click (tap) selects a
  fleet marker or system, a double click (double tap: two on the same system within `DOUBLE_CLICK_MS`, 400) opens
  its planet view (`openSystem`: the player's colony there first), right-click (long press) moves the selected fleet.
- The planet surface is drawn on a 2D canvas by the ground battle's own code (`colonySurface` in
  `tactical/surface/terrain.ts`: the ground by planet type, terrain, roads, and buildings in the owner's architecture
  and colour, queued ones faint, on square tiles; the same clouds drift over it on a canvas of their own, `CloudLayer`, fading
  out while a building is placed), under an HTML/CSS grid of transparent tiles (Tailwind), not Pixi:
  click handling, drag and drop and accessibility are easier in the DOM.

## Game design

Keep it **basic**. Fewer systems done well beat many half-done ones. All numbers are
starting points for balancing and live in `src/game/data/` as typed constants, never
inline in logic.

### Galaxy

- Sizes: tiny (6 systems), small (24), medium (40), large (60), galactic (100)
  (`SYSTEM_COUNT`). Rivals allowed per size (`MAX_RIVALS_BY_SIZE`): tiny 2, small 3, medium
  4, large 5, galactic 6, kept low so the late game doesn't turn chaotic (it was 1 / 3 / 4 / 7 / 10; saves of games
  started under the old limits still load, `SAVED_MAX_RIVALS_BY_SIZE` in `save.ts`). Choosing a size in the new game
  dialog sets the rival count to its preset (`DEFAULT_RIVALS_BY_SIZE`: 1 / 2 / 3 / 4 / 6, about 8–14 systems per
  empire), which the player can still change.
- Generated from a seed: Poisson-disc star placement, then hyperlanes from a minimum
  spanning tree plus extra short edges (each system has 2–5 lanes, none crossing). To
  avoid dead ends, the lane builder relaxes its rules step by step: star clearance first,
  then the minimum angle between lanes. Small maps need the latter.
- Each system has a star and one planet (`PLANETS_PER_SYSTEM`; the data model still allows
  several, as `StarSystem.planetIds`). About 1 system in 10 holds a gas giant and can't be
  settled; the five livable types are equally likely (18% each; the middle orbit zone of
  `PLANET_TYPE_WEIGHTS`, the only one a lone planet uses), so every species finds about as many
  of its best worlds (about 4 per empire in the presets). Planet types: `terran`, `ocean`, `desert`,
  `ice`, `barren`, `gas` (gas giants can't be colonised), and in new custom and online games
  (`GameOptions.newWorlds`, set by the new game dialog and the lobby; absent in missions, older saves and rule tests,
  so their galaxies are unchanged) `volcanic`, `toxic`, `verdant` and `crystal`: after the homeworlds, each livable
  planet nobody holds may become one (`NEW_WORLD_ODDS`: 9% / 8% / 9% / 3%) with a new surface, from a stream of its own
  (`${seed}:worlds`, `mixInNewWorlds` in `setup.ts`). Their tiles (`TERRAIN_WEIGHTS`): volcanic mostly ore and rock,
  verdant crowded with rough growth. Bonuses (`PLANET_BONUS`, `planetBonus` in `economy.ts`): Mines +0.5 alloys on
  volcanic, Habitat Domes +1 housing on verdant, Research Labs +1 on crystal; toxic has none, but only the Ashen Choir
  (0.65) lives there well (0.1–0.3 for the rest). The planet view and How to play name the bonus.
  Sizes: small (4×4 grid), medium (5×5), large (6×6); in new custom and online games (`GameOptions.largeSurfaces`, set
  by the new game dialog and the lobby; absent in missions, older saves and rule tests) about twice the area, small 6×6,
  medium 7×7, large 8×8 (`LARGE_SURFACE_SIDE`, `surfaceSide`), so room for layouts that shape a ground battle. The
  population cap (habitability × buildable tiles) doubles with it, and so does what a colony can build: not rebalanced
  yet, to be judged in play. Saves of either size load (`save.ts` accepts both sides); the planet view and the ground
  battle take the side from the surface itself. `npm run simulate` uses them (`--no-large-surfaces` for the classic).
- Habitability by type (max population per buildable tile): terran 1.0, ocean 0.8,
  desert 0.6, ice 0.4, barren 0.2, volcanic 0.3, toxic 0.1, verdant 0.8, crystal 0.3 (each species has its own
  table, `SPECIES[…].habitability`: the Lithari like crystal 1.0 and volcanic 0.8, the Concord, the Brood and the
  Tidebound verdant 0.8, the Choir verdant 0.75).
- Surface tiles: `plain` (buildable), `ore` (buildable, mines +50%), `rough` (not buildable).
- **Nebulae and asteroid fields** (`GameOptions.spaceTerrain`, set like `newWorlds` by the new game dialog and the lobby;
  absent in missions, older saves and rule tests, so their galaxies are unchanged; `StarSystem.terrain`, optional;
  `SPACE_TERRAIN` in `data/galaxy.ts`): after the homeworlds, from a stream of their own (`${seed}:terrain`,
  `mixInSpaceTerrain` in `setup.ts`), 12% of the systems outside the home systems become nebulae, in clumps (each first
  one brings each neighbour along at 55%), and 10% asteroid fields; never a home system.
  - **Nebula:** sight can't see into one from outside nor past it, and a sensor inside sees only its own system
    (`sightFrom` in `visibility.ts`, in place of the plain lane range for colonies and fleets), so fleets inside are
    hidden from everyone without a colony or fleet there. Spies' intel and megaprojects show through it as before.
  - **Asteroid field:** Mines in the system make +0.5 alloys (`colonyReport`).
  - **Battles** (in a system, not on lanes): in a nebula, on a battle's first day, fleets stopped there for a day or more
    (hidden from the newcomers) deal ×1.5 (`nebulaAmbush`; `Fleet.arrivedAt`, optional, noted on stopping only in
    galaxies with space terrain; absent counts as there all along); in an asteroid field ships take ×0.75 (`asteroidCover`;
    colonies unaffected). In 2D battles (`tactical/engine.ts`): a nebula's violet clouds, weapon ranges ×0.75
    (`NEBULA_RANGE`) and the ships lying in wait (`TacticalBattle.ambushers`) ×1.5 for the first 8 s (`AMBUSH`); they start
    hidden in dense clouds round where they stand (`TacticalBattle.clouds`, `hidden`): no enemy sees, targets or can click
    them (their own side sees them faint) until they leave the clouds, then for good; one that fires from the clouds is seen
    for `REVEAL_SECONDS` (3) after each shot (`exposed`), then hides again; ships that see no enemy advance towards the middle. An asteroid field's rocks across the middle (`TacticalBattle.rocks`,
    each shaped from its id) drift slowly and turn (`ROCK_DRIFT`, `ROCK_SPIN`, bouncing inside `ROCK_BAND`), block movement
    (ships steer round them, `steer`, and are pushed out, `keepOut`) and lasers (`lineClear`: a ship without a clear line
    moves until it has one), and a ship right beside one (in its faint ring) takes ×0.5 (`ROCK_COVER`, `inCover`). A line
    under the battle's help says which applies.
  - **Travel:** a hop into or out of a nebula takes 2× as long, of an asteroid field 1.5× (`hopLength`, the slower
    end's), and with terrain on, routes are the quickest by time even without free flight (`findRoute`), so they go round
    slow systems when that is faster. Sensor and other ranges still count lanes.
  - **Shown:** a soft violet haze of a few clouds round each charted nebula and a ring of rocks round each charted
    asteroid field on the map (`drawTerrain`, a layer under the lanes), a faint violet patch on the minimap, a line in
    the system panel saying what it does, and How to play → Fleets.
- Star and system names are generated from original syllable tables.
- Empires start on a medium terran homeworld, spread as far apart as possible, with a
  pre-built Habitat Dome, Mine, Trade Hub and Shipyard and population 4. Rivals get the colours most
  unlike those already taken (`distinctColors` in `setup.ts`: each in turn the free colour whose nearest taken one is
  farthest, by `colorDistance`; the shuffle breaks ties), so no two get the closest pair while others are free. The palette
  (`EMPIRE_COLORS`) has 8 colours chosen to tell apart in the map's small names: red, orange, yellow, green, cyan,
  blue, purple and pink, differing in lightness as well as hue, every pair at least 0.15 apart in OKLab (the old 11 had
  pairs at 0.08, such as orange and tan). Campaign missions use the species' colours from it; empires of older saves keep
  their colours.
- **Fog of war:** systems are `unknown` → `explored` (seen once: layout and planets) →
  `visible` (in sensor range of your colonies or fleets: you see fleets there now; see
  Sensors). The map shows it (`render/sensorFog.ts`, under the lanes and stars): a faint sky-blue glow around
  each of the player's sensors, its colonies and fleets (`sensorSources`), as wide as its range (n lanes drawn
  as n + 0.35 median lane lengths), charted space clear, and the starfield dimmed where nothing is charted.
  Discs on a small canvas, merged by their brightest (`lighten`), scaled up
  softly; redrawn when the player's sensors move by a fog pixel (not every tick a fleet moves), the colonies, the
  player's techs or knowledge change; charted space is a layer of its own, kept until knowledge or the view changes,
  and while only the camera moves the last fog is moved and scaled with it and redrawn at most every 100 ms
  (`PAN_REDRAW_MS`); off with Reveal map. Sight itself is unchanged (lanes counted), so the circles show its reach, and range research widens them.

### Economy

- **Empire stockpiles:** `credits` and `alloys`. **Research** is a flow (points per day),
  not stored.
- **Population** per colony, shown as millions (fractional; each whole unit is one
  worker). It grows by 2% of the current value per day (minimum 0.05) up to the cap:
  habitability × buildable tiles + housing from Habitat Domes. Each unit of population
  pays 0.2 credits per day in tax.
- **Buildings** take one tile, cost alloys and credits, take days to build (one
  construction at a time per colony, with a queue) and need workers. Each building
  employs 1 population; buildings without workers produce nothing (the newest go
  unstaffed first).

  | Building        | Cost (cr / al) | Days | Effect per day (when staffed)       |
  | --------------- | -------------- | ---- | ----------------------------------- |
  | Habitat Dome    | 40 / 20        | 10   | +3 population cap, needs no workers |
  | Mine            | 30 / 10        | 8    | +1.5 alloys (+2.25 on `ore`)        |
  | Trade Hub       | 40 / 15        | 8    | +3 credits                          |
  | Research Lab    | 50 / 20        | 12   | +2 research                         |
  | Shipyard        | 80 / 40        | 20   | Builds ships; max 1 per colony      |
  | Fortress        | 60 / 40        | 15   | +20 planetary defense; fights invasions; max 5 per colony |
  | Defense turret  | 15 / 10        | 4    | At a building's corner (up to 4, not a Fortress's); fights invasions; research |

- Buildings can be demolished (no refund). Upkeep: 0.5 credits per building per day.
- **Bankruptcy:** if credits go below 0, buildings switch off until the day's balance is
  no longer negative, and the player gets a warning (see Economy and colonies above).
- **Late game:** colonies beyond the first five cost administration, and any queue's head
  can be rushed for credits. Buildings next to the right neighbour get a small bonus, and
  each colony's morale (0–100) scales its output by ×0.75–×1.25. Random events (good
  and bad) strike every empire now and then. Details in Economy and colonies above.

### Ships and fleets

- No ship designer. Fixed ship types, built at a colony with a Shipyard (one at a time per
  shipyard, queued):

  | Ship            | Cost (cr / al) | Days | Hull | Attack | Speed (lanes/day) | Upkeep/day | Role                      |
  | --------------- | -------------- | ---- | ---- | ------ | ----------------- | ---------- | ------------------------- |
  | Scout           | (not built)    | –    | 10   | 0      | 0.5               | 0.2        | One per empire at start   |
  | Colony Ship     | 80 / 60        | 15   | 20   | 0      | 0.2               | 0.5        | Founds a colony, consumed |
  | Frigate         | 40 / 40        | 10   | 40   | 8      | 0.3               | 0.5        | Light; ×1.5 vs heavy      |
  | Destroyer       | 60 / 50        | 12   | 55   | 10     | 0.35              | 0.7        | Light; ×2 vs light (res.) |
  | Cruiser         | 90 / 100       | 20   | 120  | 20     | 0.2               | 1.2        | Heavy warship (research)  |
  | Siege Monitor   | 80 / 90        | 18   | 100  | 14     | 0.2               | 1          | ×3 vs defense, ×0.5 ships |
  | Battleship      | 220 / 260      | 35   | 400  | 50     | 0.15              | 3          | Heaviest (research)       |
  | Troop Transport | 50 / 40        | 10   | 30   | 0      | 0.25              | 0.5        | Invades, consumed         |
  | Grav Transport  | 70 / 60        | 12   | 30   | 0      | 0.25              | 0.6        | Lands a grav tank (res.)  |
  | Suicide Bomber  | 60 / 40        | 8    | 10   | 0      | 0.5               | 0.3        | Wipes out enemy ships (3) |
  | Planet Cracker  | 200 / 200      | 30   | 80   | 0      | 0.15              | 2          | Shatters a planet (3)     |
  | Space Base      | 150 / 200      | 25   | 350  | 24     | 0 (never moves)   | 1.5        | Guards its planet (3 each) |

- A **fleet** is a group of ships at one system or moving along a lane; it moves at the
  speed of its slowest ship. Orders: move (A\* over hyperlanes), colonise planet, invade
  planet, merge, split. Fleets merge on their own only with the "Merge fleets that meet"
  option, and invade on their own only with "Invade when troops suffice".
- Colonising needs a Colony Ship at a system with no hostile fleets; the new colony
  starts with population 1 and no buildings.

### Combat

- Without diplomacy, every empire is at war with every other; with it, only empires at
  war fight (see Diplomacy). A battle starts when fleets of empires at war are in the same
  system (or meet on a hyperlane), or a fleet is in a system with
  an enemy colony that has defense.
- Fleets can't slip past each other: a fleet passing through a system with an armed enemy
  fleet is stopped there and fights.
- **Simulated** (deterministic, with the seeded RNG): each day of battle, every armed side
  deals its total attack (±20% random) as damage, split across the enemy's ships and
  planetary defense, weighted by hull, times each ship type's bonus against light ships,
  heavy ships or defense (Scouts, Frigates, Destroyers, Transports and Bombers are light;
  the rest heavy). Ships at 0 hull are destroyed. Damaged ships repair 10% hull per day in
  a system with your Shipyard (5% elsewhere with Field Repairs).
- **In 2D:** by default the player commands their own ship battles and invasions in real
  time (see 2D battles); the options switch them to the simulated rules.
- **Planetary defense** = 10 base + Fortresses. Once it is 0, the planet is
  **besieged**: production stops and Troop Transports can invade (once its space bases are destroyed).
- **Invasion:** each Troop Transport lands 5 troops; the planet defends with
  population × 1, plus 4 for each staffed Fortress, which fight on the ground too (from their own tile, in
  2D) and are destroyed for good when beaten. If troops win, the colony (with its buildings) changes owner and loses
  half its population. Defense regenerates 5 per day when no enemy fleet is present.
- Every battle produces a `BattleReport` (participants, losses, outcome) shown in the log.

### Research

- One active research project at a time, with a queue of techs to follow; research points
  accumulate on the project per day.
- 25 base techs in four branches, each tier requiring the previous one in that branch, except three forks so no
  branch is more than five steps deep (`TECH_REQUIRES` in `data/techs.ts`: Planetary Shields needs Hardened Hulls, Plasma
  Weapons Targeting Computers, Fleet Logistics Destroyer Design; costs still go by tier), and Battleship Design also
  needs Composite Armor (`TECH_ALSO_REQUIRES`, a line across on the tree)
  (plus the Superweapons branch, and two techs of the empire's own species: see Species):
  - **Economy:** Efficient Mining (mines +0.5 alloys), Orbital Trade (trade hubs +1 credit),
    Arcology Design (Habitat Domes +2 cap), Automated Labs (labs need no workers).
  - **Military:** Hardened Hulls (+20% hull), Targeting Computers (+20% attack),
    Planetary Shields (+50% planetary defense), Composite Armor (+25% hull more), Defense Turrets (turrets on
    buildings, after Composite Armor), Plasma
    Weapons (+25% attack more), Field Repairs (5% hull a day anywhere outside battle).
  - **Shipbuilding** (after Hardened Hulls): Destroyer Design, Cruiser Design, Battleship Design (also
    needs Composite Armor), Siege Monitors, Fleet Logistics (−25% ship upkeep), Orbital Platforms (the Space Base).
  - **Expansion:** Improved Drives (+25% speed), Grav Tanks (the Grav Transport; a fork off Improved Drives), then on
    its lane Tank Plating, Heavy Cannons and Fire Control (ground troops' hit points, damage, range), Long-Range Sensors
    (+1 lane of sight),
    Frontier Medicine (colonies start at population 2, +1% growth), Xenoterraforming
    (barren and ice habitability +0.2).
- Costs rise by tier: 120, 300, 600, 1,000 (military goes on: 1,600, 2,400); shipbuilding
  300, 600, 1,000, 1,000, 1,600, 3,000 (Battleship Design 1,000, Orbital Platforms 3,000). Starting one also costs credits and alloys by branch (economy mostly
  credits, ships mostly alloys), paid once (see Research above).
- **Late game** (`docs/RESEARCH.md`): once a branch is done, ten of its techs can be researched again at
  higher tiers (II, III) for more of the same, and each branch but the superweapons ends with a repeatable
  tech (+3% output, attack, hull or population cap a level), each level dearer.

### Computer rivals

- Rule-based, in `src/game/ai/`. Each AI empire decides every 5 game days (at different
  offsets) and only issues commands through `applyCommand`.
- It develops its colonies, scouts, settles the best planets it knows of, defends what is
  threatened, and attacks the cheapest enemy colony it knows of once strong enough, then
  besieges and invades it (details above).
- It only knows what its own fog of war shows it. **No cheating.**
- Difficulty (easy / normal / hard) changes a production multiplier (0.75 / 1 / 1.25)
  and how aggressive it is.

### Victory and defeat

- **Victory:** every rival empire has lost all its colonies (or surrendered), or, with Dominance victory, you have held
  75% of the galaxy's people for 180 days.
- **Defeat:** you have lost all your colonies, or a rival has held dominance for 180 days.
- The end screen shows a summary: days played, systems owned, ships built and lost, and
  every empire's status.

## Screens

- **Start screen** (over a slowly drifting starfield, `StarfieldBackground`: three
  parallax layers whose drift direction wanders, still with reduced motion): a fullscreen button top right (browser tabs only: hidden in the installed app,
  which opens full screen anyway; `fullscreen.ts`, `FullscreenButton`), continue the saved custom game or campaign mission (a card each, side by side from `md` when there are both), Start new game (N), Campaign (C) and Play online (O; see Online play) (keys from `components/keys.ts`, not while typing or under a dialog), Options, "How to play", and a Changelog pill beside the credit line (`ChangelogDialog`: CHANGELOG.md, read with `?raw` and `parseChangelog` in `src/changelog.ts`, with the version beside its title, as a scrolling list of days, each entry tagged New feature, Improvement or Fix; Space or ✕ closes it). Each of them opens its own dialog, so the screen itself stays light.
  **Start new game** opens `NewGameDialog` (`components/newGame/`; full screen on phones, two columns from `md`): "Your empire" (`EmpireFields`: species with its card and ships, name, colour) and "Galaxy" (`GalaxyFields`: size, seed, random or typed, random events, diplomacy and megaprojects), plus a solo game's rivals and difficulty (`GalaxyFields`' `extra`). `EmpireFields` and `GalaxyFields` are shared with the online game's dialog to come (`EmpireFields` takes the colours other seats hold). All of it but the seed is remembered in localStorage as it was last left (`sovereign-expanse.startOptions`, via `loadStartOptions` / `saveStartOptions`). N again (or Enter in a field) starts the game, Space (not while typing) or ✕ closes it. "How to play" is a tabbed
  rules dialog (`components/rules/`) covering the goal and flow of a game, playing online, resources and
  research, colonies, fleets, combat and controls. Its numbers and the building and ship
  tables come from `src/game/data/`, so it stays in step with the rules: when a rule
  changes, update its text in `rules.*` in `en-us.json` too. (A language switch comes with
  a second language.)
- **Galaxy map** (main screen, Pixi): pan (drag, or hold W A S D: `input.ts` tracks the
  held keys by physical position, the renderer moves the camera each frame), zoom (wheel /
  pinch). **Seen at an angle** (`docs/CAMERA.md`, `render/view.ts`): the map's canvases lie on a plane CSS tilts
  (35° by default) and turns; hold ↑ / ↓ to tilt it (0–50°), ← / → to turn it, or Ctrl-drag (up / down tilts, sideways
  turns, `VIEW_DRAG`), or on touch two fingers (a twist turns, the point between them moving up or down tilts, a pinch
  only zooms: two fingers no longer pan), Home to set it back; kept with the
  options (`settings.cameraTilt` / `cameraRotation`), as is the zoom (`settings.cameraZoom`, kept once it has held still
  600 ms; new and loaded games start at it, `GalaxyRenderer.startZoom`). Names and fleet icons stand upright on flat layers above the plane
  (`render/billboards.ts`, placed by `projectToScreen`, which repeats the CSS maths; a little smaller farther away; the
  renderer hands over `names()` and `fleetBillboards`; a name can be clicked like its star, `nameAt`). A faint hologram grid lies on the plane (`drawGrid`), the far side
  is shaded a little darker (`depthShade`), and the minimap turns with the map, so its up is the screen's up (see
  Minimap). Docked fleets sit above their star (`viewRotation`), WASD pans along the screen, and pointers are read in the canvas's own
  coordinates (`offsetX` / `offsetY`). Systems show their owner by the colour of their name (no ring around them). Lanes, fleets
  (each drawn as a formation of the kinds of ship it holds: `render/fleetIcon.ts`, every ship type once, however many,
  with its 2D battle silhouette, in a triangle of rows of 1, 2, 3 and 4 (`triangleRows`; 10 slots, one per type) filled
  from the tip, lightest first (two ships side by side, as the second row), so heavier ships ride at the back, rows tucked close, each ship with a black outline (`drawShip`'s `outline`, none in
  battles); pointing where it heads, docked ones up in a row
  above the star, spaced by their icons' widths; one cached picture per set of types, colour and species; the dev
  gallery's Fleets tab draws examples) with movement lines (fleets of empires not at war with the player are faded,
  `NEUTRAL_FLEET_ALPHA`, and so are the names of their colonies, `NEUTRAL_NAME_ALPHA`, redrawn when relations change;
  an armed enemy fleet whose route passes one of the player's colonies shows that much of it in red dashes, and the colony's
  name gets "⚠ enemy in N days" under it, the soonest arrival, `threats` / `threatLabels`; a siege the player is part of,
  in sight, gets a slowly turning broken ring, red round its own colony, amber round one its fleets besiege, `siegeMarks`;
  How to play → Diplomacy explains them), and fog of war: uncharted systems are never drawn and can't be clicked or
  selected, and lanes into uncharted space aren't drawn either, except from a system where one of the player's fleets is stopped
  (`parkedSystems` in `render/frontier.ts`, space bases aside): there each such lane is a dashed stub part of the way
  (`laneStubs`, `STUB_SHARE`), on the minimap too, with a dot at its tip that a right-click, long press or F sends
  fleets to (`systemAt(…, orders)`), the system itself still hidden. Without the stubs, nebulae (which sight can't
  see into) could wall an empire in.
  Sight shows as a glow (see Galaxy → Fog of war). Each charted system's planet is a small shaded sphere
  circling its star on a faint orbit line (`render/planetSprites.ts`: one picture per type and ruin, drawn once on
  a 2D canvas; sized by planet size; each system's starting angle and speed from a hash of its id,
  `ORBIT_SPEED`), moving only while time runs. **Traffic** (`render/traffic.ts`, only for show, nothing in the game state): while time runs
  (the game ticked in the last 0.4 s, so online too), freighters fly the lanes between the player's colonies
  (each colonised system to its nearest other one) and, in amber, to each trade partner's nearest colony in
  sight, over charted space only, slowly (`FREIGHTER_SPEED`, a little faster or slower per route), in trips that each
  happen by chance in either direction (`SLOT_CHANCES`: mostly one freighter, now and then two or three, sometimes none); a craft circles each colony building a ship (`shipyardsAtWork`).
- **Top bar:** always on top: panels, dialogs, 2D battles and the end screen start under it
  (`--top-bar-h`, measured by `TopBar`), so its Menu button works on every screen (its research,
  fleet and diplomacy buttons are off during a 2D battle). The empire's colour dot (centres on the homeworld) and name
  (renames it: `RenameEmpireDialog`, `renameOpen` in the store, see Economy and colonies; the name is
  hidden below `xl`, where the menu's Rename empire… does it), a campaign mission's 🎯 chip, the day, credits (tap for where the
  day's credits come from and go: `CreditsBreakdown`; the top bar's popovers close with a click outside them, `useClickOutside`), alloys (stockpiles with thousands as "k" and
  millions as "M", `formatAmount`), research
  per day and the current project, speed controls (pause, 1×, 2×, 4×: keys 0 to 3, which their keycaps show;
  the pause button, an icon, only pauses, Space toggles), the menu (⚙: Options, Rename empire… (N; not in campaign missions), Exit to menu (Q, while the menu is open; `OptionsDialog`))
  (and Results after the game ends), and a mute button. Keys (in `GameScreen`): Space closes the topmost panel
  (`closeTopPanel`: the menu, the event and offer dialogs, which then let time run, patrol
  picking, the atomic bomb dialog, research, diplomacy, a battle report, the planet view; a
  dialog over a panel, such as the megaproject site dialog, How to play or a tech's card, closes itself first),
  or with none open pauses or resumes at the last speed used, 0 pauses and 1 / 2 / 3 set the speed (1×, 2×, 4×), R opens or closes the research panel, T the diplomacy panel (with diplomacy on), O the colonies table, L the
  fleet list, F
  sends the selected fleet to the system under the mouse pointer (or else the open system
  panel's; `sendSelectedFleet`, fed by the map's `onHover`), P opens or closes the planet of
  the selected system or fleet (`togglePlanet`), E opens or closes the event log, G shows or hides the minimap, M mutes or
  unmutes, N renames the empire, Page Down / Page Up step to the next or previous of the player's colonies, or fleets with
  one selected (`cycleSelection`, `store/cycle.ts`: colonies homeworld first, fleets in the fleet
  list's order; an open planet view moves to the next colony; centred on the map; not under the
  research, diplomacy (as a dialog: beside its card on wide screens they work) and other panels). Esc opens and closes the menu (Options) on every screen, the start screen and 2D
  battles included (`App`); a 2D battle stands still while it is open. Side panels (system,
  fleet, fleet list) close with their ✕. Keys are ignored while typing or with Ctrl / Alt / Cmd held,
  and speed keys do nothing once the game is over.
- **System panel** (side): the selected system's world as one card (its type and size, owner, population and
  defense; click it, or P, to open it), or a list of its planets where there are several, and the fleets there. Under the
  player's colony with a Shipyard, a quick ship order (`QuickShipOrder`, also in the colonies table, in place of its shipyard text): a
  select showing what is being built (♾ if continuously, days left, how many more wait) or "Idle", listing the ships it
  can build now with their price (picking one queues it, an ordinary `buildShip`), and a ♾ toggle: armed, the next ship
  picked is built continuously (`setRepeatShip`, one queued if the queue is empty); while one is, it stays lit (its title names the ship) and
  stops it. A ✕ (two clicks) clears the queue, every ship cancelled and refunded, and stops continuous production.
- **Planet view:** the surface, drawn as the ground battle draws it (the drawn colony view: `SurfaceGrid` paints it on a
  canvas, redrawn when the surface, the queue, the owner or the size changes), with transparent tiles over it that show
  what the drawing doesn't: drop targets, a battery's reach, ✦, unstaffed buildings (dimmed, a red mark), the
  construction under way (dashed, a progress bar); the build palette, whose buildings (and Demolish) are
  dragged onto tiles or picked and then clicked (one the colony already has as many of as it may, built or queued,
  such as a second Shipyard, is disabled: `atBuildingLimit`); the construction queue atop the build palette, and the ship build queue atop the shipyard if it
  has one (both with a ⚡ rush button on their head item); strategy and taxes over the details; population, jobs,
  defense, morale (tap to list its reasons) and output; ✦ marks buildings with their
  adjacency bonus. While a Fortress is picked or dragged, the grid shades in red the ground the colony's
  batteries (built or queued) fire on in an invasion, and outlines what one on the tile pointed at would cover
  (`batteryCover`; `placingBattery` on `SurfaceGrid`). While a building with an adjacency bonus is picked or dragged, the free tiles beside the building it
  needs (built or queued) are outlined in amber with ✦, and the line under the grid says what they give (`placing` on
  `SurfaceGrid`; or that no free tile qualifies yet). On wide screens (`xl`) the view widens and the build palette and
  shipyard sit side by side, so the ship list fits. Drag and drop uses `@dnd-kit/core`: the
  `DndContext` is in `PlanetView`, palette buttons are `DraggableTool`s, tiles are
  `SurfaceTile` drop targets. A mouse drag starts after 6 px (so a click still picks the
  tool) and a touch drag after a 180 ms hold (so a swipe still scrolls). While dragging,
  tiles that would take the drop are outlined (`validateCommand`), and the one under the
  pointer is ringed, red if the order would be refused. Dropping issues the same `build` /
  `demolish` command as a click. The target is the tile under the pointer or finger
  (`pointerWithin`), and the dragged label follows the pointer (`followPointer` in
  `dragPointer.ts`): centred on a mouse, just above a finger so it isn't hidden.
- **Shipyard list** (in the planet view): each ship's tooltip (`shipTooltip` in `shipText.ts`, texts in `shipInfo.*`) says
  what it is for, what it is good and bad at, and its hull, attack, speed, sight and upkeep for the empire (techs
  included); a test checks every ship type has its texts.
- **Fleet panel:** ships in the selected fleet, orders, split/merge, invade, patrol.
- **Colonies** (`ColonyOverview`; O, or Colonies 🪐 in the top bar; `overviewOpen` in the store): every
  colony of the player's in a table kept to what is read at a glance, the homeworld first: population and cap, its tax
  rate (a select), morale (red to 30, amber below 50) with any unrest, idle workers (a number; a shortfall of workers as a
  red −N), under a Shipyard the quick ship order (`QuickShipOrder`, see System panel), and its strategy (the build mode,
  a select). Besieged shows as a chip by the name. Columns sort; a name opens the planet view over the table (Space
  closes that first, `closeTopPanel`), ⌖ centres the map on it. Ticked colonies get a tax rate or a strategy at once
  from the footer's selects (ordinary `setTaxRate` / `setBuildMode` orders). Below `lg` (phones, upright tablets)
  each colony is a card instead, with a Sort by list and a direction button.
- **Fleet list** (`FleetList`; L, or Fleets in the top bar; `fleetListOpen` in the store; opening it closes Diplomacy,
  which on wide screens is a card in the same place):
  the player's fleets in creation order, top left above the event log: each one's name,
  where it is and what it does (stopped, in battle, en route with days left, patrolling),
  its ships by type as icons with counts (the name on hover), and its hull when damaged.
  Clicking one selects it and centres the map on it.
- **Research panel** (opened from the research counter in the top bar): the current
  project with its progress and days left, and the queue under it (each entry removable),
  then the tech tree as a graph (`TechTree`): a row per branch (the species' pair last), a node per
  tech with its icon (`TECH_ICON` in `icons.ts`), name and cost, progress or ✓, and a line from each
  tech to those it opens. Columns are steps down the chain of prerequisites (`techTreeLayout.ts`,
  shared with the dev gallery), so Shipbuilding starts a column after Hardened Hulls and Superweapons
  two after; a branch that forks gets a lane per fork in its band, above its main line (`TreeLayout.bands`). The tree
  is kept to five columns, repeatables included (a test checks it), so it fits the panel without scrolling. Nodes and lines look researched / researching / available / locked; queued nodes are
  dashed with their place as a badge. Clicking a node opens its card in a popup beside it (`TechCard`: effect, cost,
  what it needs, Research / Stop, Queue or remove; to the node's right, or its left near the right edge, rising from it in
  the tree's lower half). The card follows its node (a level researched moves it on to the next) and stays open while
  its buttons are used; a click outside it, on its node again, or Space closes it (Space the card first, then the
  panel). A campaign hint to queue research rings the first tech that can be started or queued (`hintTech`), and
  its card's Queue button once open.
- **Event log:** timestamped, clickable entries (`logAction` in `logActions.ts`): one with a place
  centres the map on it (a battle result also opens its report); without one, research entries
  open the research panel, entries about other empires (war, offers, spies) the diplomacy panel,
  and treasury entries (windfalls, embezzlement, bankruptcy) centre the map on the capital.
- **2D battles:** full-screen views for ship battles and ground battles (see 2D battles).

Desktop (mouse and keyboard) and tablets (touch) are both supported; the layout must work
on both. Phones get a compact layout (see Interface → Phones); `npm run shots` checks all of them.

## Conventions

- **No TS `enum`s or `namespace`s** (`erasableSyntaxOnly` is on). Use string-literal
  unions and `as const` objects.
- **Entities are referenced by id** (`SystemId`, `PlanetId`, `FleetId`, `EmpireId`;
  branded string types), stored in `Record<Id, T>` maps in `GameState`, never by object
  reference.
- **No manual memoization** (`useMemo` / `useCallback` / `React.memo`); React Compiler
  does it.
- **Styling:** Tailwind utility classes only. Classes that depend on something are joined with `cn`
  (`ui/cn.ts`: `clsx`, then `tailwind-merge`, so the later of two conflicting Tailwind classes wins), never
  template strings and never `clsx` directly: `cn('rounded-lg px-3', active && 'ring-2', size === 'big' ?
'text-lg' : 'text-sm', className)`. Components are function components, one per file, PascalCase filenames.
- **Buttons:** always `ui/Button`, never a bare `<button>`: it takes every `<button>` prop and defaults
  to `type="button"`. Give it the game's look with props rather than classes: `variant` (`solid` for the
  action a dialog is about, `outline` for the everyday button, `soft` for big tinted choices, `ghost` for
  text such as ✕), `tone` (sky, amber, emerald, red, violet, orange, fuchsia, neutral), `size` (`xs` to
  `xl`), `active` (pressed, armed, chosen), `block` (full width) and `shortcut` (the key: its
  `aria-keyshortcuts` and keycap, in colours that suit the variant; `shortcutWideOnly` for the top bar).
  `className` adds to or overrides that (layout, margins, a one-off). A button that is something else (a
  surface tile, a list row, a tab, a swatch, the top bar's compact controls) has no variant and its own
  classes.
- **Drop-downs:** always `ui/Select`, never a bare `<select>`: a native select (the device's own picker on touch
  screens) in the game's look with its own chevron. It takes every `<select>` prop, plus `size` (`sm`, `md`), `tone`
  (`neutral`, or `violet` for one armed for something) and `block` (full width); `className` goes on its wrapper, for layout.
- **Same look on every device.** No per-device visual or quality modes; a visual trade-off
  is either applied everywhere or offered as an option with one default for all. Input
  handling (mouse vs touch) may differ.
- **Controls are documented where players look.** Every key binding, click modifier and gesture
  is listed in How to play → Controls (`ControlsRules`, by screen) and in the README's controls
  table. Adding or changing one means updating both, and a button that a key works shows
  it (`Button`'s `shortcut` prop does both): a keycap (`ui/Kbd`: shown from `lg` with a mouse or trackpad, `any-pointer-fine`; `wideOnly` in the crowded top bar, from `xl`) plus
  `aria-keyshortcuts`; a ✕ that Space closes is `ui/CloseButton`.
- **No hardcoded user-facing text.** Every string comes from `src/i18n/en-us.json`
  through `t()` (a test checks that every key used in components exists). English is the
  only language for now; a later language (e.g. Hungarian, `hu-hu.json`) must have
  exactly the same keys, with a test for that.
  `src/game/` never imports i18n: it emits `GameMessage = { key, params }` for the log
  and errors, translated in the UI.
- **Tests:** every rule in `src/game/` gets vitest unit tests. Keep the determinism test
  (same seed + same commands → identical state after N ticks) and the bot simulation tests
  (AI vs AI games run without errors) passing.
- **Persistence:** `src/persistence.ts` is the only code touching storage for saves and
  options, and every call is wrapped in try/catch. The game is saved to `localStorage`, in
  one of two slots by its kind (`slotOf`): custom games in `sovereign-expanse.savedGame`, campaign
  missions in `sovereign-expanse.missionSave` (a mission found in the first, saved before missions had
  a slot, is moved over when saves are read). If saves outgrow localStorage, move to IndexedDB (a
  medium galaxy is about 115 KB; a test keeps a large one under 1 MB). Online games never go in those
  slots: the host keeps its session in `sovereign-expanse.hostedGame` and a guest its room in
  `sovereign-expanse.joinedGame` (`onlineSave.ts`; see Online play → Resilience).
  - `src/game/save.ts` owns the format `{ version: SAVE_VERSION, state }`;
    **bump `SAVE_VERSION` whenever `GameState`'s shape changes**. Older saves are then
    ignored (no migrations yet). Loading validates the structure and every id reference
    (`deserializeGame` returns null for anything wrong); extend the checks in `save.ts`
    together with `GameState`.
  - One save per slot. The store saves when a game starts (so a new game replaces the old
    save of its kind), every `settings.autosaveDays` game days in `advance` (in idle time,
    `scheduleAutosave`: it saves the game as it is by then, or nothing if the player has
    left it), and on "Exit to menu", which needs no confirmation because it saves.
    `GameScreen` installs `saveWhenLeaving` (`visibilitychange` → hidden, `pagehide`, and
    `blur` if the option is on).
  - The start screen reads both slots once and offers Continue for each (`ContinueCard`; a mission's
    names the mission). A continued game opens
    paused on the homeworld. The ✕ under the card's colour deletes that save (`SaveColorDelete`, `clearSavedGame`; a
    second click confirms, a click elsewhere cancels), and so does the hosted online game's (`clearOnlineSave`); the
    Rejoin card's ✕ forgets the room likewise.
  - A finished game is never kept: `saveGame` clears its slot instead when
    `state.outcome` is set. The store does this as soon as the game ends, and every later
    save attempt (leaving the page, "Exit to menu") does the same.
- **Debug logging:** a silent logger hook in `src/game/logger.ts`, connected to the
  console in debug mode (dev builds, `?debug=1`, or
  `localStorage.setItem('sovereign-expanse.debug', '1')`). Log new games with their seed,
  so any game can be replayed.
- **PWA:** as in birdhouse: `registerType: 'autoUpdate'`, Workbox precache of the whole
  build, icons generated from one source image in `public/`. The service worker only runs
  in production builds (`npm run build && npm run preview`).

## Project structure

```
src/
  main.tsx                 // entry: loads i18n, starts debug logging and the online wake reconnect, mounts <App/>
                           // (and, in dev builds, puts the stores on window and loads the online harness)
  index.css                // Tailwind, scrollbars (accent thumb, no track), and the pad-safe-* utility (safe areas)
  vite-env.d.ts            // __APP_VERSION__, __BUILD_TIME__ (set in vite.config.ts)
  App.tsx                  // picks the screen from the store
  loop.ts                  // fixed-timestep game loop (rAF), speed, tickFraction() for the renderer
  store/gameStore.ts       // zustand: game, speed, options, UI selection, issue(command), notice,
                           // auto-pause, autosave scheduling
  store/selection.ts       // which fleets are selected: one, or a group
  store/cycle.ts           // Page Up / Down: the next colony or fleet to select
  game/                    // PURE LOGIC: no React, no Pixi, no DOM. The core at the top, domains in folders
    types.ts               // ids, GameState, Empire, StarSystem, Planet, Fleet, Ship, Command, GameMessage
    state.ts               // immutable-update helpers: withPlanet/withFleet, logEvent, ids, fleetsAt
    commands.ts            // validateCommand, applyCommand
    step.ts                // step(state): movement; daily combat, economy, random events, unrest, AI (runAi)
    victory.ts             // checkVictory (elimination, outcome), empireSummary for the end screen
    dominance.ts           // dominance victory: populationShares, dominantEmpire, dailyDominance (docs/ENDGAME.md)
    players.ts             // several humans: humansOf, difficultyOf, resultFor, handToAi
    save.ts                // versioned save format + validation
    rng.ts                 // seeded PRNG (mulberry32)
    logger.ts
    data/                  // buildings (and adjacency), ships, techs, planet types, species, morale, random
                           // events, unrest, pirates, sentinels, campaign missions, AI tuning,
                           // name syllables (constants)
    galaxy/                // the map and what each empire sees of it:
      generate.ts          //   stars, planets, surfaces (plus lanes.ts, names.ts)
      setup.ts             //   createGame(options) => GameState, homeworld placement
      graph.ts             //   hyperlane graph helpers (hop distances, systems in range)
      visibility.ts        //   fog of war, and when it needs recomputing
    economy/
      autoBuild.ts         // chooseBuilding (shared with the AI), build modes: dailyAutoBuild
      economy.ts           // colonyReport/empireReport (morale, adjacency, administration), daily
                           // production, growth, queues, rush costs, bankruptcy
      money.ts             // prices, paying and earning, in credits or (Cryptocurrency) in alloys
      research.ts          // projects and queue, daily points (addResearch), researchBlocker
      modifiers.ts         // modifiersOf(empire): every tech effect; maxHull, shipAttack, shipSpeed, sensor ranges
      colonyOrders.ts      // restoreOrders: a retaken colony's old shipyard orders, given again
      development.ts       // developing a colony: developmentCost, develop (morale and defense levels for credits)
      taxes.ts             // tax rates per colony: taxRateOf, setTaxRate, endFestivals
    fleets/
      movement.ts          // fleet movement, pathfinding (A*), interception, enemy arrival log entries
      guard.ts             // defending an area: dailyGuards, lostColonies
      patrol.ts            // patrols: startPatrol, patrolFleets (stopped patrolling fleets set off again)
      autoMerge.ts         // arrivalMerges / newShipMerges: merge orders for the player's fleets
      autoInvade.ts        // autoInvasions: invade orders for the player's fleets (an option)
      bases.ts             // space bases: isBase, basesAt, the limit, basesDefend, scuttleOrphanBases
    combat/
      combat.ts            // dailyCombat (battles, lane battles, reports, defense regen, repairs), invade
      bombard.ts           // Orbital Lances: bombardBlocker, dailyBombardment, captureColony
      superweapons.ts      // ship limits, Planet Cracker, atomic bombs (the bomber is in combat.ts)
    diplomacy/
      relations.ts         // atWar, pairKey, relationOf (who fights whom), noteBattle, noteCapture
      capitulation.ts      // surrender: hopeless, dailyCapitulation, annex (docs/ENDGAME.md)
      diplomacy.ts         // declareWar, proposePeace / answerProposal / makePeace, warWeariness, acceptsPeace,
                           // updateContacts (first contact)
      attitude.ts          // attitudeOf (an AI's attitude toward an empire, with reasons), attitudeWord
    events/
      events.ts            // random events: dailyEvents, possibleEvents, applyEvent
      merchants.ts         // merchants' offers: createOffer, acceptOffer, expireOffers
      pirates.ts           // pirate raids: raidSystems, raidShips, spawnRaid, dailyPirates
      unrest.ts            // unrest and secession: dailyUnrest, canSecede, secessionTarget, secede
    espionage/
      networks.ts          // pure lookups: costs, intelLevel, growth (used by the economy and sight)
      espionage.ts         // fundNetwork, fundCounterIntel, stopFunding, caughtSpying, dailyEspionage
      missions.ts          // spyMission, missionOdds, missionCost, missionBlocker
    campaign/
      missions.ts          // the campaigns in order, and the missions built (setup, goals, locks)
      sentinels.ts         // the Dominion's sentinels: a guard faction holding its post (addSentinels)
      campaign.ts          // createMission, checkCampaign (goals), campaignSignal, campaignContinue, isLocked
    megaprojects/
      sites.ts             // lookups: siteOwner, siteAt, machineOf, activeSite
      megaprojects.ts      // startMegaproject, researchMegaproject, syncMegaprojects
    ai/                    // computer rivals: index.ts (runAi, aiTurn), memory.ts (observe), context.ts, diplomacy.ts, espionage.ts, megaprojects.ts,
                           // economy.ts (research, buildings, ships, rushing), fleets.ts (scouts, colonists,
                           // military), strength.ts (combat strength estimates)
    __tests__/             // every domain's tests side by side, and helpers.ts
  render/                  // Pixi: galaxyRenderer.ts (layers, render-on-change), camera.ts (pan/zoom),
                           // input.ts (mouse, touch, keys), resolution.ts (Sharp graphics), minimap.ts + mapView.ts (the minimap), sensorFog.ts (sight on the map), frontier.ts (stubs into uncharted space), planetSprites.ts + traffic.ts (planets and freighters), superweaponFx.ts +
                           // combatFx.ts + effectLayer.ts (blasts and lasers over the map, Canvas 2D),
                           // cinematics/ (the campaign's animations: cinematic.ts, paint.ts, a file per species)
  tactical/                // 2D battles: engine.ts + draw.ts + shipShapes.ts + shapes/ (ships by species),
                           // ground.ts + groundDraw.ts + groundUnits.ts (invasions)
  components/              // React UI: GameScreen, GalaxyCanvas, TopBar, SystemPanel, FleetPanel, FleetGroupPanel,
                           // PlanetView (SurfaceGrid + SurfaceTile, BuildPalette + DraggableTool, ShipyardPanel,
                           // ShipQueue, RallyPointPicker; CompactQueue for both queues, atop the build palette and the shipyard;
                           // rush.ts: rush buttons), CreditsBreakdown (top bar), EventLog, BattleReportView, EndScreen,
                           // FleetList, Minimap, ColonyOverview, Notice, OptionsDialog, AtomicBombDialog, RandomEventDialog, FpsCounter, StartScreen,
                           // ContinueCard, StarfieldBackground, newGame/ (NewGameDialog, EmpireFields, GalaxyFields), online/ (PlayOnlineDialog, LobbyScreen, OnlineTimeControls, PauseBar, FallenDialog, OnlineMenuSection, OnlineSaveCards, seats.ts, DevMultiplayerDebug), PatrolPickBanner, MerchantOfferCard, icons.ts, ui/, rules/ (How to play),
                           // MegaprojectList, MegaprojectLabel, DiplomacyPanel (IntelSection, SpyMissions: spies), ProposalDialog, RelationBadge, research/ (ResearchPanel, TechTree + techTreeLayout.ts, TechCard, MegaprojectSection), battle/ (TacticalBattleView,
                           // GroundBattleView)
  i18n/                    // index.ts, message.ts, en-us.json, __tests__/
  persistence.ts           // localStorage: saved game, options; autosave timing, saveWhenLeaving
  settings.ts              // the player's options: Settings, defaults, parseSettings, auto-pause events
  wakeLock.ts              // keepScreenOn: Screen Wake Lock on touch devices
  fullscreen.ts            // Fullscreen API for the start screen's button; isInstalledApp (PWA display modes)
  debug.ts                 // debug mode (console logging), env switches (online debug)
  multiplayer/             // online play (see Online play): netStore.ts (the session for the interface), protocol.ts (messages, parsing), lockstep.ts (frames,
                           // order delay, hashes), host.ts + guest.ts (sessions), transport.ts (the Transport
                           // interface and the Trystero adapter), memoryTransport.ts (an in-memory room for
                           // tests), roomCode.ts, netLog.ts, onlineSave.ts (what survives a reload), devOnline.ts
                           // (window.__online, a dev harness)
  audio/                   // sound (see Sound): engine.ts, sounds.ts (effects), gameSounds.ts + orders.ts
                           // (what makes which sound), battleSounds.ts, compose.ts + music.ts (music),
                           // useAudio.ts (hooks it all up)
  __tests__/               // store, persistence and wake lock tests
scripts/                   // dev-pages.mjs (npm run dev:pages: the dev gallery's docs, campaign, cinematics, effects, ships, species, research and sounds tabs) and its page code
                           // in dev-docs/, dev-page.mjs (serves such a page live, or writes it),
                           // simulate.mjs (npm run simulate: batches of AI-vs-AI games),
                           // narration.mjs (npm run narration: the story's narration, recorded with Kokoro),
                           // screenshots.mjs (npm run shots: the screens at every size, with Playwright),
                           // changelog.mjs (CHANGELOG.md from the commit history, run by GitHub Actions),
                           // online-proof.mjs (npm run online:proof: two browsers play online, with Playwright)
public/                    // icon.svg: app icon source (PWA icons are generated from it)
```

## Roadmap

Ideas, roughly in order.

**Already built from the original roadmap:** real-time 2D fleet battles you command
yourself, invasions fought on the planet's surface (with one unit type a side), the
late-game economy (rush buying, administration costs, an AI that spends its treasury), and
building adjacency bonuses, planet morale and random events.

Commented out lines are reserved for later consideration, skip for now.

<!-- 2. **Sound and music**, especially cues for the events that pause the game. -->

1. **Species and traits** (`docs/SPECIES.md`): stages 1–4 (species, traits, habitability, looks,
   special research, a balance check) are built. A campaign, one story across
   all five species (`docs/CAMPAIGN.md`), is begun: the campaign screen and all five campaigns and the finale (25 missions). Simpler than planned in
   places: rivals' directives, closed systems and the machines' spread aren't built.
2. **Diplomacy:** peace, war, trade agreements, alliances with AI empires (in progress:
`docs/DIPLOMACY.md`; all three stages are built; alliances and more are
later ideas there). Espionage (`docs/ESPIONAGE.md`) is built.
**Megaprojects** (`docs/MEGAPROJECTS.md`): all three stages are built.
**Research upgrades** (`docs/RESEARCH.md`): upgrades and repeatables are built.
<!-- 5. **Ship designer:** hulls with weapon / shield / engine slots, unlocked by research. -->
3. **Ground combat with unit types** instead of one tank per transport: begun. Built: Fortresses (at most 5), larger
   surfaces in new games, defense turrets on buildings and anti-gravity tanks (the Grav Transport). Still an idea:
   artillery, fighters.
4. **Online multiplayer** (`docs/MULTIPLAYER.md`: built; testing on separate devices and networks remains): friends join a hosted game by
   link or code, peer to peer over Trystero as in Birdhouse; every device runs the same deterministic
   simulation in lockstep on the host's clock, at a speed fixed in the lobby, pausing with a ready vote.
   <!-- 6. **Heroes/officers** who lead fleets and govern colonies. -->
