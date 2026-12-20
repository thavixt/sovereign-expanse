# Campaign: plan

One story told across five species, played in order: each species' campaign picks up where the
last one left off, and the Aurel Concord's closes the whole story with a big final mission. The
missions are hand-built games on the same rules as a skirmish, and they bring in the game's
features one by one as the story needs them, so the campaign is also how a new player learns to
play.

It should give the game what random galaxies can't:
- **A way in.** The very first mission is the tutorial, and every later feature (research,
  diplomacy, spies, megaprojects…) is introduced by a mission built around it.
- **A reason to play every species,** each in the part of the story that suits it.
- **Situations a random galaxy never makes:** a breakout, a race, a last stand, a war won without
  firing a shot, and a finale with the whole galaxy at stake.

All names, places and story are **original to this project** (see AGENTS.md). All numbers are
starting points.

**Words used here:**
- **Campaign:** one species' five missions, in order. **The campaign** (singular): all 25.
- **Mission:** one game with a fixed setup, goals and story.
- **Goal:** what wins (or loses) a mission, instead of "take every rival's last colony".
- **Trigger:** a story beat: when something happens, something else does.
- **Directive:** an order a mission gives a computer rival (attack here, hold back, help the player).
- **Lock:** a feature a mission keeps out of the game until the story introduces it.

## Decisions

- **Maps:** a seed per mission, with overrides (planet types and sizes at named systems, colonies,
  fleets, systems revealed). No hand-drawn maps.
- **Difficulty:** chosen when starting a mission (easy / normal / hard), as in a skirmish: rivals'
  production and aggression, and the size of scripted fleets.
- **Nothing carries over** from one mission to the next (for now): every mission starts from its
  own setup.
- **The tutorial is the first mission** of the first campaign, not a separate entry.
- **Length:** the first missions take a couple of minutes, and they grow as the campaign goes on,
  with some longer ones where the story calls for it. The finale is the longest.
- **Features match the species:** each campaign introduces the features its species' trait shows
  off (the Tidebound's research bonus comes with research, the Lithari's defense with defense), so
  the trait matters from its first mission.
- **No checkpoints** (for now): a lost mission starts over, the finale too.
- **The ending is a story choice only:** a dialog when the player takes the Choirhall, which changes
  the conclusion's text and nothing else (see the finale).
- **Strictly in order:** mission after mission, campaign after campaign. Each campaign leads into the
  next, and the Aurel Concord's comes last, as the conclusion.
- **Features come with the story:** a mission locks what hasn't been introduced yet (no research
  panel in the first missions, no diplomacy before the story meets another empire), and the mission
  that introduces a feature is built around it, with hints the first time.

## The story

### The Pale Dominion

A thousand years ago one empire ruled the whole galaxy: the **Pale Dominion**, named for the white
stone of its ships and cities. It built the machines the megaprojects are based on (the Aegis, the
Deep-Space Array and the rest are rediscovered Dominion designs). Its end, the **Quieting**, came
from within: its rulers poured their minds into great singing machines to live forever, world after
world, and on a single night every machine went silent. The galaxy fell dark, and the young species
grew up in its ruins.

In the galactic core stands the **Choirhall**, the Dominion's last machine, where those minds
sleep in rows of chairs, humming. The campaign is the story of it waking up. Two things the story
reveals late: Cantor-Seven was one of the Choirhall's architects, and the mind in the **Cantor's
Throne**, the first to sit in the chair and the last to stop singing, was its teacher.

### The order, and why

| # | Campaign | The species' part in the story | What it introduces |
| --- | --- | --- | --- |
| 1 | **Thorn Brood:** The Swarm Breaks Free | A Dominion weapon, still caged in a Dominion lab, wakes up and breaks out. | The basics: building, colonising, exploring, warships, battles, invasion |
| 2 | **Tidebound:** The Drowned Archive | The Brood's breakout lands on Tidebound worlds. Rebuilding, the Tidebound find the Dominion's archive sunk in their seas. | Research, special research, first contact, spies |
| 3 | **Lithari:** What the Stone Remembers | The archive names the Lithari as the Quieting's only living witnesses. They remember, and dig in. | Defense, sieges, morale and unrest, war and peace, random events |
| 4 | **Ashen Choir:** Echoes of the Dominion | The Lithari's memory leads to the Choir: the Dominion's minds that woke up outside the Choirhall. The player is one of them, and must choose. | Megaprojects, superweapons, bombardment |
| 5 | **Aurel Concord:** The Concord of Worlds | The Choirhall wakes. Only the Concord can talk the young species into standing together. | Trade, gifts, many-sided diplomacy, then everything at once in the finale |

Each campaign hands over to the next: its epilogue, told by the narrator, ends on the next species,
and the next campaign's prologue picks up from there, seen from the other side.

### The speakers

Each campaign has a voice: one character who briefs, comments and reacts (the story dialog shows the
species' symbol and their name). A narrator, looking back from long after the story, tells the
prologues and epilogues. How each of them writes, with their wants and fears, is in
`docs/STORY_STYLE_GUIDE.md`, which every story text follows.

- **Thorn Brood:** the **Brood-Mother**, the shared mind of a living weapon, always "we": strange and
  hungry rather than simple, thinking in appetites and the body, learning words as she goes.
- **Tidebound:** **Archivist Nauleth**, a librarian made governor by disaster: measured, precise, dry.
- **Lithari:** **the Witness**, the eldest Lithari, who saw the Quieting: slow, certain, thinking in
  centuries and stone.
- **Ashen Choir:** **Cantor-Seven**, a Dominion mind woken outside the Choirhall, broken at first and
  fuller as its memory returns.
- **Aurel Concord:** **Envoy Ilen Sarou**, a trader from Port Aurel sent to talk the galaxy round:
  warm, quick, persuasive.

Recurring characters and places around them: **Firstborn**, the Brood's first hatchling, reckless and
curious, and **the Warden**, the sleeping mind in the lab's walls; **Pell**, Nauleth's apprentice,
**Diver-Captain Oru** and the city of **Vell Deep**; **Kesh**, a young Lithari commander of four hundred
years, and the **Patient Mountain**, the Lithari's oldest world; **Cantor-Two**, Cantor-Seven's old
companion, who leads the Loyal; **Mabbe**, Ilen's ledger-keeper, and the **Lantern Guild**, the Concord's
merchant council.

The speakers meet: the Witness answers Nauleth at the end of the Tidebound's campaign, Nauleth stays
on as a guest through the Lithari's, Cantor-Seven speaks to the Witness at the end of it, and in the
Concord's campaign they all sit at one table, every one of them on stage in the finale.

## The missions

Times are rough playing times at normal speed.

### 1. Thorn Brood: The Swarm Breaks Free

The tutorial campaign: small maps, few choices at a time, one feature at a mission. The Brood suit
it well: their trait is simple (grow fast, swarm), and they have no use for trade or spies, which
come later.

1. **Hatching** (the tutorial, ~3 min). A tiny map: one desert homeworld inside the lab's walls and
   two free planets. Step by step, each step a goal with a hint pointing at the screen: open the
   planet, drag a Mine onto a tile, start time and speed it up, build a Colony Ship, send it and
   settle the next world. Locked: research, diplomacy, spies, megaprojects, random events.
2. **The Hunger** (~4 min). Grow to four colonies by day 150. Introduces Scouts and fog of war,
   habitability (why desert and barren worlds), Habitat Domes, and Page Up / Down through colonies.
   (Built: goals chart 8 systems, build a dome, a second colony, four colonies by day 150. Page Up /
   Down is in a hint, not a goal: touch screens have no such keys.)
3. **First Blood** (~5 min). Dominion **sentinels** (a guard faction, like the pirates) block the
   way out. Build Frigates, merge them, and win a 2D battle. Introduces warships, fleets, the fleet
   list and the 2D battle controls. (Built: a second colony next door holds two Frigates, the
   sentinels sit one lane past it; goals have five Frigates, gather them in one fleet, destroy the
   sentinels.)
4. **The Cage** (~7 min). Take the lab's control world: wear down its defense, then land Troop
   Transports (8 troops each: the Brood's trait). Introduces sieges, invasion and ground battles.
   (Built: the control world is the Warden's homeworld, guarded by its Frigates and Defense
   Batteries and full of people; goals have three transports, besiege it, take it.)
5. **Over the Wall** (~10 min). Out of the lab and into the stars, straight into a Tidebound
   outpost. Take its colony. Introduces rally points, build modes and several fleets at once. The
   debriefing: in the outpost's data, a word the Brood-Mother half remembers: *Dominion*. (Built:
   a forward colony with a Shipyard, a Tidebound guard at the gate and another at their outpost, a
   full ocean world; goals set a rally point, a build mode, destroy the guards, take the outpost.)

### 2. Tidebound: The Drowned Archive

1. **Low Tide** (~6 min). After the Brood raid: rebuild two damaged colonies. Introduces Research
   Labs, choosing a tech and the research queue (the research panel unlocks here). (Built: goals
   build a lab, choose a tech, queue one, rebuild two colonies to 4 buildings, research two techs.)
2. **Pages in the Deep** (~8 min). The archive is under one of your oceans: research three techs
   before the Brood return. Introduces the species' special research (Tidal Archives) and how the
   trait shapes play (research ×1.25, ocean worlds). (Built: goals settle the ocean world next door,
   research Tidal Archives, have three techs by day 140.)
3. **Strangers** (~10 min). A Lithari ship arrives. Diplomacy unlocks: first contact, attitude,
   peace and war. Goal: keep the peace for 150 days while a third empire probes your borders.
   (Built: goals meet the Lithari, open Diplomacy, keep the peace until day 150; war with them
   loses it. The third empire is the Brood, awake.)
4. **Stolen Pages** (~12 min). A rival took part of the archive. Spies unlock: fund a network, reach
   40 strength, and steal research back without being caught twice. Introduces espionage and
   counter-intelligence. (Built: the Brood took the pages; goals fund counter-intelligence, a
   network, grow it to 40, steal research; caught twice loses it.)
5. **What the Water Kept** (~15 min, a longer one). The decoded archive names the Lithari as the
   Quieting's witnesses. Escort Nauleth (a Colony Ship) across a war zone to Lithari space.
   Introduces Defend area and patrols. (Built: raiders hold two systems on the way; goals set a
   patrol, Defend area, bring the ship to the Lithari homeworld; losing it loses the mission.)

### 3. Lithari: What the Stone Remembers

1. **Deep Roots** (~8 min). The Witness wakes. Build Defense Batteries (adjacency bonuses, the
   Defense build mode) and hold three colonies through two waves of attacks. (Built: raiders on days
   60 and 120; goals two batteries side by side, the Defense build mode, both waves gone; a colony
   besieged loses it.)
2. **Slow Fire** (~10 min). War on two sides, with slow ships. Make peace with one neighbour (war
   weariness, truces) to win against the other. Introduces war and peace in depth. (Built: at war
   with the Concord and the Brood; goals peace with the Concord, take a Brood colony; losing the
   homeworld loses it.)
3. **The Long Siege** (~12 min). Your second world is besieged for 100 days. Keep its morale up
   (morale, unrest, secession) and break the siege. Introduces morale and unrest. (Built: unrest on
   by itself; goals open the world, break the siege, unrest back to 0; losing the world loses it.)
4. **Ruins** (~12 min). Random events unlock, with scripted ones first: ancient ruins, a derelict
   Dominion ship, a merchant. Find three Dominion ruins before a rival does. Introduces random
   events and merchants. (Built: the three scripted events, then four ruins listed in the goal
   tracker; goals deal with the merchant, find three ruins; the Concord finding two loses it.)
5. **The Last to Fall** (~20 min, a longer one). The Witness remembers the Quieting itself, told in
   story beats as you play: the night the machines went silent. Hold the line against a Choir fleet
   until it breaks off. The debriefing: one of the Choir minds answers the Witness. (Built: four
   memories as interludes, four Choir assaults; goals a battery on every colony, every assault gone;
   a colony besieged for 10 days loses it.)

### 4. Ashen Choir: Echoes of the Dominion

1. **Waking** (~8 min). Cantor-Seven wakes on a dead world. No natural growth: reach 30 population
   with Habitat Domes (the trait), and Reclamation. Introduces the Choir's way of growing. (Built:
   goals a dome, Reclamation, 30 population; superweapons locked.)
2. **Voices in the Dark** (~12 min). Find and take three dormant Dominion colonies. Megaprojects
   unlock: start the Aegis, a Dominion design you remember. Introduces megaprojects. (Built: each
   hall's vault pays for the Aegis; goals take the three halls, start the Aegis.)
3. **The Loyal** (~15 min). Choir minds loyal to the Choirhall want you back. Defeat them. The
   Orbital Lances and superweapons unlock (atomic bombs, the Planet Cracker): Dominion weapons.
   Introduces bombardment and superweapons. (Built: the Lances already turning; goals a world
   yielding to them, the Atomic Bomb, the Loyal eliminated.)
4. **The Ledger of the Dead** (~15 min). Race the loyalists to finish Cryptocurrency, the
   Dominion's economy machine, or take their site. Introduces racing for a megaproject and
   capturing sites. (Built: their site half done, ~100 days from finished; goals take it, finish it;
   their finishing it loses the mission.)
5. **Refusal** (~20 min, a longer one). The Choirhall calls every Choir mind home. Cantor-Seven
   refuses: destroy the Choirhall's relay in your space. The debriefing: the Choirhall wakes
   fully, and its call reaches every species at once. (Built: sentinels guard the relay and the way;
   the relay raids the player; goals build a Planet Cracker, shatter the relay by day 240.)

### 5. Aurel Concord: The Concord of Worlds

1. **Silver Tongues** (~10 min). The Concord hears the call too, and sees the young species turning
   on each other in fear. Trade and gifts unlock: sign trade agreements with two empires. Introduces
   trade, gifts, Grand Embassy and the Concord's dislike of war. (Built: goals a gift, two trade
   agreements, Free Ports; declaring war loses it.)
2. **No Shots Fired** (~15 min). The Brood mass on your border. Win them over (gifts, trade, the
   embassy, spies watching their fleets) until their attitude is friendly, without declaring war.
   (Built: warm, not friendly, as the embassy alone makes them friendly; war with them loses it.)
3. **The Envoys** (~15 min). Bring the Lithari and the Tidebound to peace with each other (goals on
   relations between other empires), while the Choirhall's first machines appear in the core. (Built:
   trading with both lets the Concord mediate, peace in 30 days; the machines raid the player.)
4. **The Gathering Storm** (~20 min). The Choirhall's machines spread from the core, turning systems
   as they go. Hold the line with three allies (rivals told to fight beside you) and finish the
   Deep-Space Array to see the Choirhall. (Built: the allies are rivals bound by treaty, as
   directives aren't built yet; the machines raid the player and one ally a wave.)
5. **The Quieting** (the finale, ~45–60 min). See below.

### The finale: The Quieting

The biggest map of the campaign, the whole galaxy at stake, every feature unlocked, and every
species on stage.

- **Act 1: The Tide.** The Choirhall's machines (a faction of their own, like the pirates) spread out
  from the core, taking a system every few days. Your allies (the Brood-Mother, Nauleth, the Witness
  and Cantor-Seven's Choir) each hold a front. Goal: lose no allied capital for 150 days, while
  their speakers call for help where the line breaks.
- **Act 2: The Lance.** The Concord's answer: the **Concord Lance**, a megaproject only in this
  mission, built with research from every ally. Goal: finish it while the machines go for its site.
- **Act 3: The Choirhall.** The Lance cracks the Choirhall's shield. Goal: take the Choirhall itself,
  a fortress world with huge defense, guarded by the **Cantor's Throne**, a colossal Dominion ship.
  The last 2D battle is against it, with every ally's fleet arriving through the fight.
- **The ending:** taking the Choirhall opens a last dialog: Cantor-Seven asks what to do with the
  minds asleep inside. **Silence them** (the Quieting finished for good) or **wake them free** (the
  Dominion's minds join the young species). The choice changes only the conclusion's text: its
  own debriefing, with every speaker reacting. Either way the mission is won, the Concord's epilogue
  follows (written to fit both), and the young species have their first concord.

Spectacle to aim for: a finale music piece, a cinematic beside the finale's epilogue, the Throne's own silhouette and size, the map lighting
up in the allies' colours as the line holds, and story beats from every species as the acts change.

**Built** (simpler than planned): a large galaxy; the four allies are rivals bound by treaty (no
directives yet), and the Choirhall a dormant empire unknown to them, its world fortified, under the
Aegis, guarded by a heavy sentinel fleet standing for the Throne. Act 1: the machines raid us and an ally
every 30 days, heavier each time, until day 150. Act 2: the Concord Lance is the Orbital Lances
megaproject; finishing it breaks the Choirhall's Aegis. Act 3: take the Choirhall (invade, or
bombard with the Lance). The acts change with interludes, and the ending is a choice (silence or wake)
that picks the debriefing; the Concord's epilogue follows either. Not built: the machines' spread from
system to system, the Throne's own silhouette, the finale music.

## How a mission is built

Everything a mission does goes through the pure simulation in `src/game/` (no story code in the UI),
so a mission replays the same from the same orders, and saves and loads like any game.

### Scenario data

A mission is a typed constant in `src/game/campaign/missions/` (one file per campaign):

- **Galaxy:** a seed and a size, plus overrides: planet types and sizes at named systems, systems
  revealed at the start, systems the player can't enter yet (the lab's walls).
- **Empires:** for each (the player first): species, name, colour, temperament, credits, alloys,
  techs, colonies (system, population, buildings), fleets, and directives for rivals.
- **Relations:** who starts at war, at peace, trading.
- **Locks:** the features not introduced yet (research, diplomacy, espionage, trade, megaprojects,
  superweapons, random events, build modes, 2D battles), which hide their buttons and panels and
  make their commands refused.
- **Goals, triggers, hints, briefing and debriefing** (keys into `en-us.json`).
- **Difficulty** comes from the player's choice, not the mission.

`createMission(mission, difficulty)` builds the GameState from it with the same setup code as a new
game (`setup.ts`), then applies the overrides.

### Goals

`GameState.campaign` (optional, so saves without it load) holds the mission's id, its locks, each
goal's state and the triggers already fired. Kinds of goal:

- `build` a building or ship, `own` N colonies or N population, `research` techs, `eliminate` an
  empire, `take` or `hold` a colony (at a day, or for N days), `reach` a system with a fleet,
  `winBattle`, `finishMegaproject`, `peace` or `trade` with an empire, `attitude` of an empire,
  `relationBetween` two AI empires, `survive` N days, `spy` (a network's strength, a mission done).
- **Failure goals:** lose a named colony, a deadline passes, an escorted ship is lost, the player
  is eliminated.
- **Optional goals:** bonus stars on the campaign screen.
- **In order or all at once:** the tutorial's goals come one after another; later missions show
  them together.

A goal tracker on the screen lists them (with a countdown for deadlines). `checkGoals` runs daily
after `checkVictory`, and the mission ends with an `outcome` like any game (victory once every
required goal is met). `victory.ts`' rule becomes the default goal list of a skirmish.

### Triggers

A trigger is a condition and a list of effects, fired once (or every time, if marked):

- **When:** a day, a goal done, a colony changing hands, a fleet of the player's reaching a system,
  a battle won, a relation changing, a tech researched, a panel opened for the first time, another
  trigger fired (chains).
- **Then:** show a story beat or a hint, spawn a fleet, set a relation or declare war, give credits,
  alloys or techs, reveal systems, add a goal, change a directive, lift a lock.

Triggers run daily in `step`, before the AI. Their effects use the same helpers as commands
(`addFleet`, `declareWar`, `logEvent`, …), so the AI sees their results like anything else.

### Story beats and hints

- **Cinematics** (begun): a prologue or epilogue can have a small animation beside its text, drawn
  in code (`src/render/cinematics/`), one shot per paragraph. Built: the Thorn Brood's prologue (the
  Dominion, the Quieting, the lab, the hatching) and epilogue (the cage opening, the weapon deciding,
  the core stirring, the raid on the Tidebound). The others are to come, one species at a time.
- **Story beats** (built): the beat waiting to be read is `GameState.campaign.story`, and the store
  pauses and opens the **story dialog**, with the speaker's symbol and name, the text (it scrolls if
  long) and Continue (or Space). A campaign's first mission opens with its **prologue** and its last
  closes with its **epilogue**, both the narrator's under the campaign's name; every mission has a
  **briefing** and a **debriefing**, and may show **interludes** during play (the Witness's memories,
  the finale's acts). Texts are `campaign.prologue.*`, `campaign.epilogue.*` and
  `campaign.<mission>.story.*` in `en-us.json`, written to `docs/STORY_STYLE_GUIDE.md`.
- **A choice** (built, the finale's ending): a story beat with one button per answer instead of
  Continue. The answer is a command (`campaignChoose`), kept in `GameState.campaign.refs`, and it
  picks the debriefing that follows.
- **Hints** point at the screen: a short line by the thing to use (the planet in the system panel,
  the Mine in the build palette, the speed buttons), with a ring around it. They come with goals
  and with locks being lifted, and go once done. Purely UI, read from the current goal.

### Directives for computer rivals

The AI decides everything itself; a mission steers it without rewriting it. `Empire.directives`
(optional) holds switches the AI respects:

- `hold`: don't attack anyone (it still defends);
- `target`: attack this colony when ready (instead of the cheapest);
- `attackOn`: attack on this day, whatever its strength;
- `noPeace` / `noWar`: never accept or offer peace, never declare war;
- `stay`: its fleets don't leave their systems;
- `ally`: never at war with the player, at war with whoever the player fights, and shares its
  sight with the player (the finale's allies; the start of real alliances, an idea in
  docs/DIPLOMACY.md).

They are read in `ai/diplomacy.ts` and `ai/fleets.ts` where those decisions are made. Triggers can
change them mid-mission ("the rival's patience runs out on day 200").

### New pieces only missions use

- **The sentinels and the Choirhall's machines:** guard factions like the pirates (a pseudo-empire
  outside `empireOrder`), with fixed defenses and fleets, and (the machines) a slow spread from
  system to system.
- **Closed systems:** systems the player's fleets can't enter until a trigger opens them.
- **Gas clouds** (if the gas cloud mission is picked): systems inside a cloud, where every sensor
  range is 0 (only the system itself is seen), drawn as a haze on the map.
- **The Concord Lance** (a mission-only megaproject) and **the Cantor's Throne** (a unique ship:
  its own size, silhouette and numbers, only in the finale).
- **Music cues:** a piece per campaign (the species' key and tempo) and one for the finale.

### Campaign screen and progress

- **Start screen:** a **Campaign** button next to New game, opening a campaign screen: the five
  campaigns in order (locked until the one before is done), each with its missions: locked, next
  or done (with stars), and Play with a difficulty choice. A short "story so far" opens each
  campaign: a prologue dialog before its first mission's briefing, and an epilogue after its last
  mission's debriefing (both built, with all five texts each).
- **Progress** in localStorage (`sovereign-expanse.campaign`, through `persistence.ts`): the
  missions finished, their stars and difficulty. Kept apart from the saved game.
- **Saving:** a mission saves in a slot of its own, apart from custom games, so Continue (a card of
  its own on the start screen) resumes it. Losing
  offers Retry (start again) on the end screen; winning offers Next mission.
- **Replaying:** finished missions can be played again, at any difficulty.

### Tests

- Every mission builds, round-trips through a save, and plays its length with the AI in the player's
  seat without errors (like the bot simulations).
- Each goal, trigger, lock and directive kind has unit tests.
- The tutorial has a scripted run: the commands a new player would give, checking each goal and
  hint in turn.
- `npm run simulate -- --mission <id>` plays a mission with the AI in the player's seat, as a rough
  check that it can be won at each difficulty.

## Stages

> **Begun:** the campaign screen (with difficulty and progress), the story dialog, the goal tracker
> with hints that ring what to use, locks (research, build modes), dormant rivals, the campaign
> end screen (with Next mission), goal deadlines, the sentinels (holding their post), and missions
> 1 to 5, the Brood's whole campaign: Hatching (the tutorial), The Hunger, First Blood, The Cage
> and Over the Wall, with prologues and epilogues; then the Tidebound's: Low Tide and
> Pages in the Deep, Strangers, Stolen Pages and What the Water Kept (the whole campaign);
> then the Lithari's: Deep Roots, Slow Fire, The Long Siege, Ruins and The Last to Fall (the whole
> campaign); then the Choir's: Waking, Voices in the Dark, The Loyal, The Ledger of the Dead and Refusal (the
> whole campaign); then the Concord's: Silver Tongues, No Shots Fired, The Envoys, The Gathering Storm and the
> finale, The Quieting: all 25 missions. Also: a mission `update` hook (scripted arrivals and events, interludes: the
> triggers), per-mission options (diplomacy, random events, unrest), failure conditions, goals held
> until a day, map targets in the goal tracker, the espionage and superweapons locks, more rivals'
> names, and a story choice (the finale's). Not yet: directives other than dormant, closed systems. See AGENTS.md →
> Campaign for how it is built.

1. **The engine and the first campaign's first three missions:** scenarios, goals, triggers, locks,
   story dialogs, hints, directives, the sentinels, the campaign screen and progress; Hatching, The
   Hunger and First Blood. Then play them and decide whether the approach works.
2. **The rest of the Brood's campaign.**
3. **The Tidebound, Lithari and Ashen Choir campaigns,** one per stage.
4. **The Concord's campaign and the finale** (the machines' spread, allies, the Lance, the Throne).

## Ideas pool

Not decided; for picking from as missions get written.

**Missions**
- A mission played with no Shipyard at all (only what you start with, and merchants).
- A rescue: colonists stranded on a world about to be bombarded, Colony Ships against the clock.
- A mission from the defender's side of a ground battle, holding a capital in 2D.
- A Brood mission where your swarm can't stop growing: too many colonies and the administration
  cost bankrupts you (learning administration the hard way).
- A Tidebound mission in a galaxy of ocean worlds, against a species that can't live on them.
- A Lithari "last stand" with no way to win but to survive to a set day.
- A Choir mission where your own colonies slowly answer the Choirhall's call (rising unrest) unless
  you keep them busy.
- The Concord brokering peace between two empires at war, by trading with both.
- **A gas cloud mission:** an interstellar gas cloud over part of the map (or all of it), where
  sensors see only the system they are in: no Long-Range Sensors bonus, no Deep-Space Array, no spy
  sight. Fleets run into each other without warning, and Scouts matter again.

**Mechanics for the campaign**
- **Stars:** one for winning, one for the optional goal, one for winning on hard.
- **A codex:** lore entries unlocked by missions (the Dominion, each species, the Quieting),
  readable from the campaign screen.
- **Story choices with small effects** inside a mission (spare the sentinels or not), even if the
  campaign stays linear.
- **Speakers' reactions** to how you play (the Concord's envoy grumbling at every war you declare).
- **The map tells the story:** Dominion ruins marked on the map, the core glowing as the Choirhall
  wakes.
- **Skirmish rewards:** the Cantor's Throne or the Dominion's ship shapes unlocked for skirmish games
  after the finale.

## Open questions

- **Names:** the speakers, the recurring characters, the Dominion, the Choirhall, the Concord Lance
  and the Cantor's Throne are used throughout the texts now; renaming one means a pass over
  `en-us.json` and the style guide.
- **The finale's allies:** computer-controlled with directives (as planned), or partly the player's
  to command?
- **Skipping:** may a player who knows the game skip the Brood's tutorial missions?

## Size of the work

- **Engine:** goals, triggers, locks, directives (allies too), the story dialog and hints, the guard
  factions, the campaign screen and progress: bigger than the espionage feature.
- **Writing:** 25 missions, each with a briefing, a debriefing, hints for each goal and interludes
  where the story calls for them, plus five prologues and epilogues: written, and rewritten once to
  the style guide (about 120 story texts and 75 hints), doubled by a second language later.
- **Tuning:** each mission needs a few play-throughs at each difficulty, and simulator runs.
