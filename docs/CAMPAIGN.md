# Campaign: plan

A campaign for each species: a short run of hand-built missions with a story, played on the same
rules as a skirmish game. Each campaign plays to its species' trait, and all five tell one shared
history from different sides, ending in a finale.

It should give the game what random galaxies can't:
- **A way in.** The first mission doubles as the tutorial the game doesn't have yet.
- **A reason to try every species.** Each campaign is built around what its species does best and
  what it lacks.
- **Situations a random galaxy never makes:** a last stand, a race, a rescue, a war won without
  firing a shot.

All names, places and story are **original to this project** (see AGENTS.md). All numbers are
starting points.

**Words used here:**
- **Campaign:** one species' missions, in order.
- **Mission:** one game with a fixed setup, goals and story.
- **Goal:** what wins (or loses) a mission, instead of "take every rival's last colony".
- **Trigger:** a story beat: when something happens, something else does.
- **Directive:** an order a mission gives a computer rival (attack here, hold back).

## The story

### The Pale Dominion

A thousand years ago one empire ruled the whole galaxy: the **Pale Dominion**. It built the
machines the megaprojects are based on (the Aegis, the Deep-Space Array and the rest are
rediscovered Dominion designs). Its end, the **Quieting**, came from within: its rulers uploaded
themselves into their machines to live forever, and the machines went silent. The galaxy fell dark,
and the young species grew up in its ruins.

- **The Ashen Choir** are what is left of the Dominion's minds: machines that woke up again,
  remembering pieces of what they were.
- **The Aurel Concord** grew rich trading in Dominion relics, and believe the Dominion fell
  because it stopped talking to anyone.
- **The Thorn Brood** were a Dominion experiment: a living weapon that outlived its makers.
- **The Lithari** were there when the Dominion fell. They remember, slowly.
- **The Tidebound** found the Dominion's archives sunk in their oceans, and want to read them
  first.

### What the campaigns tell

Each campaign is one species' road to the same discovery: the Quieting isn't over. Something in the
galactic core (the **Choirhall**, the Dominion's last machine) is waking up, and it means to finish
what the Dominion began. The finale is the same final mission from every species' side, unlocked
by finishing any campaign.

## The campaigns

Five missions each, about 30–60 minutes a mission. The first species (the Aurel Concord, the
closest to the plain rules) also teaches the game.

### Aurel Concord: The Silver Road (the prologue)

1. **First Light** (the tutorial). A tiny galaxy, one far-off rival that stays put (a directive),
   pirates later. Goals one after another, each with a short story beat and a hint: build a
   Research Lab, choose a tech, build a Colony Ship and settle a planet, build three warships and
   beat a pirate raid. Every pause-worthy screen is explained the first time it opens.
2. **Silver Tongues** (diplomacy). Two rivals, one aggressive and soon considering war. Win by
   having a trade agreement with both, or peace with both for 200 days, without losing a colony.
   Bonus goal: never declare war. Teaches attitudes, gifts, trade and spies.
3. **The Relic Market** (a race). A rival starts the Deep-Space Array. Finish it first, or take
   their site. The machine shows something moving in the core: the first glimpse of the Choirhall.
4. **No Shots Fired** (espionage). A stronger rival masses fleets on the border. Keep every
   colony for 300 days; it backs down if its attitude rises above neutral. Spies, gifts, a trade
   offer at the right moment.
5. **The Concord of Worlds**. Bring three empires to peace with each other (relations between AI
   empires) before the Choirhall wakes its first machine.

### Thorn Brood: The Swarm Remembers

1. **Hatching**: grow from one desert world to six colonies before day 250.
2. **Fortress World**: take a heavily defended colony before its megaproject is finished
   (a deadline goal).
3. **No Masters**: the Choir claims the Brood as their property and demands they stand down;
   defeat their fleet.
4. **Living Tide**: invade three colonies in one war, never stopping for peace.
5. **The Maker's Lab**: find the Dominion lab where the Brood were made, and destroy it.

### Lithari: What the Stone Remembers

1. **Deep Roots**: hold three colonies through four waves of attacks (scripted fleets).
2. **Slow Fire**: with slow ships, win a war by holding a chokepoint system.
3. **The Witness**: escort a Lithari elder (a Colony Ship) across the galaxy to the core's edge.
4. **Lattice**: build Defense Batteries on five colonies and survive a siege of each.
5. **The Last to Fall**: remember the Quieting; hold the line while the others arrive.

### Tidebound: The Drowned Archive

1. **Low Tide**: settle the ocean worlds around your home before your rival does.
2. **The Race to Read**: research five techs before a stronger rival does.
3. **Stolen Pages**: steal a rival's research twice without being caught more than once.
4. **The Archive Opens**: finish a megaproject while at war, defending its site.
5. **What the Water Kept**: decode the Choirhall's location: hold three relay systems at once.

### Ashen Choir: Echoes of the Dominion

1. **Waking**: from one colony and no natural growth, build Habitat Domes to reach 30 population.
2. **Voices in the Dark**: find and take three dormant Dominion colonies (fixed planets).
3. **The Remnant War**: other Choir factions want you to join the Choirhall; defeat one.
4. **Remnant Protocols**: take an enemy capital and keep every person in it.
5. **Refusal**: turn against the Choirhall's call: destroy its relay in your own space.

### The finale: The Quieting

One mission, from the side of the species whose campaign unlocked it: every empire faces the
Choirhall's machines spreading from the core. Win by destroying the Choirhall (a fixed planet,
heavily defended), with or without the other species as allies depending on choices in your
campaign (optional, later).

## How a mission is built

Everything a mission does goes through the pure simulation in `src/game/` (no story code in the UI),
so a mission replays the same from the same orders, and saves and loads like any game.

### Scenario data

A mission is a typed constant in `src/game/campaign/missions/` (one file per campaign):

- **Galaxy:** a seed and a size, plus overrides: planet types and sizes at named systems, extra
  lanes, systems revealed at the start. Hand-drawn maps are left for later (see Open questions).
- **Empires:** for each (the player first): species, name, colour, temperament, credits, alloys,
  techs, colonies (system, population, buildings), fleets, and directives for rivals.
- **Relations:** who starts at war, at peace, trading.
- **Options:** random events, diplomacy, megaprojects on or off; difficulty fixed per mission.
- **Goals, triggers and the briefing text** (keys into `en-us.json`).

`createMission(mission)` builds the GameState from it with the same setup code as a new game
(`setup.ts`), then applies the overrides.

### Goals

`GameState.campaign` (optional, so saves without it load) holds the mission's id, each goal's
state and the triggers already fired. Kinds of goal:

- `eliminate` an empire, `hold` a colony (at a day, or for N days), `own` N colonies or N
  population, `research` techs, `finishMegaproject`, `reach` a system with a fleet, `peace` or
  `trade` with an empire, `relationBetween` two AI empires, `survive` N days.
- **Failure goals:** lose a named colony, a deadline passes, the player is eliminated.
- **Optional goals:** bonus stars on the campaign screen.

`checkGoals` runs daily after `checkVictory`, and the mission ends with an `outcome` like any game
(victory once every required goal is met). `victory.ts`' rule (take every rival's last colony)
becomes the default goal list of a skirmish.

### Triggers

A trigger is a condition and a list of effects, fired once (or every time, if marked):

- **When:** a day, a goal done, a colony changing hands, a fleet of the player's arriving in a
  system, a relation changing, a tech researched, another trigger fired (chains).
- **Then:** show a story beat, spawn a fleet for an empire, set a relation or declare war, give
  credits, alloys or techs, reveal systems, add a goal, change a directive.

Triggers run daily in `step`, before the AI. Their effects use the same helpers as commands
(`addFleet`, `declareWar`, `logEvent`, …), so the AI sees their results like anything else.

### Story beats

A story beat is a log entry (`campaign.<mission>.<beat>`) marked as story. With it the store pauses
the game and opens a **story dialog** like the random event dialog: the speaker's species symbol
and name, the text, and Continue (or Space). Long texts can be paged. The briefing before a mission
and the debriefing after it use the same dialog.

### Directives for computer rivals

The AI decides everything by itself; a mission needs to steer it without rewriting it.
`Empire.directives` (optional) holds a few switches the AI respects:

- `hold`: don't attack anyone (it still defends);
- `target`: attack this colony when ready (instead of the cheapest);
- `attackOn`: attack on this day, whatever its strength;
- `noPeace` / `noWar`: never accept or offer peace, never declare war;
- `stay`: its fleets don't leave their systems.

They are read in `ai/diplomacy.ts` and `ai/fleets.ts` where those decisions are made. Triggers can
change them mid-mission ("the rival's patience runs out on day 200").

### Campaign screen and progress

- **Start screen:** a **Campaign** button next to New game, opening a campaign screen: the five
  species (with their symbols and a line each), and each one's missions: locked, open or done
  (with its stars). The finale appears once any campaign is finished.
- **Progress** in localStorage (`sovereign-expanse.campaign`, through `persistence.ts`): the missions
  finished and their stars. Kept apart from the saved game.
- **Saving:** a mission saves in the one save slot like any game, so Continue resumes it. Losing a
  mission offers Retry (start it again) on the end screen; winning offers Next mission.

### Tests

- Every mission builds, round-trips through a save, and plays 300 days with the AI in the player's
  seat without errors (like the bot simulations).
- Each goal and trigger kind has unit tests.
- The tutorial has a scripted run: the commands a new player would give, checking each goal is met
  and each story beat appears.
- `npm run simulate` can play a mission (`--mission <id>`) to see how often the AI wins it from the
  player's seat: a rough check that it can be won.

## Stages

1. **The engine and the prologue's first three missions:** scenarios, goals, triggers, story
   dialogs, directives, the campaign screen and progress; First Light, Silver Tongues and The Relic
   Market. Then play them and decide whether the approach works before writing more.
2. **The Concord's last two missions.**
3. **The other four campaigns,** one species at a time (one commit each).
4. **The finale.**

## Open questions

- **Maps:** seeds with overrides (cheap, but each mission's map is only as good as its seed), or
  hand-drawn maps (systems and lanes listed by hand: more control, more work)?
- **Difficulty:** fixed per mission, or chosen (easy / normal / hard) when starting one?
- **Carry-over:** does anything carry from one mission to the next (techs, a ship)? Simplest: no,
  every mission stands alone.
- **The tutorial:** part of the Concord's campaign (as planned), or a separate "Learn to play"
  entry on the start screen that is also the Concord's first mission?
- **Length:** 30–60 minutes a mission, or shorter ones?
- **Order:** must the campaigns be played in a certain order, or all open from the start (with the
  Concord suggested first)?
- **Choices:** should missions branch (a choice in one changing the next), or stay linear?
  Linear is far less work.

## Size of the work

- **Engine:** goals, triggers, directives, the story dialog, the campaign screen and progress, about
  the size of the espionage feature.
- **Writing:** 26 missions, each with a briefing, 5–10 story beats and a debriefing: roughly 300
  texts in `en-us.json`, doubled by a second language later.
- **Tuning:** each mission needs a few play-throughs and simulator runs.

## Later ideas (not in this plan)

- Branching campaigns and a choice-driven finale.
- A mission editor (a dev page like the dev gallery) for building scenarios.
- Achievements across missions (win a mission without losing a ship…).
- Skirmish "scenarios": single missions with no story, as challenges.
