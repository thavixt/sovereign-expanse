# Changelog

What changed in Sovereign Expanse, day by day, newest first. Made from the commit history after each push to master
(`scripts/changelog.mjs`, run by `.github/workflows/changelog.yml`): new features, improvements and fixes.

## 2026-12-30

- New feature: The endgame: surrender, dominance victory, Attack area, 2D only for big battles

## 2026-12-29

- New feature: Keys for every event popup's buttons
- New feature: Lanes into uncharted space shown beside stopped fleets
- New feature: Reveal map and Show FPS as dev-build options, not env variables
- New feature: Double-click a system to open its planet view
- New feature: No lanes into uncharted space on the map
- New feature: Research tree five columns wide, tech cards as popups
- New feature: Space bases
- New feature: Auto resolve battle against unarmed fleets
- New feature: Mark the tiles where a building being placed gets its adjacency bonus
- New feature: Nebulae and asteroid fields in battles
- New feature: Nebulae and asteroid fields
- New feature: Drawn colony view: the planet view's surface drawn like the ground battle's
- New feature: Diplomacy view for the map, switched by a button on the minimap
- Improvement: Translation
- Fix: Fleet selection box stays an upright rectangle on a tilted map

## 2026-12-28

- New feature: Fewer empires and a more distinct colour palette
- New feature: Crypto improvement
- New feature: Clearer galaxy map: faded peaceful empires, incoming enemies, sieges
- New feature: Performance improvements
- New feature: Improve reseach, add tiers, repeatables

## 2026-12-25

- New feature: The hologram grid fades out beyond the galaxy instead of ending at a hard edge
- New feature: System names on the map can be clicked like their stars
- New feature: Picking on the tilted map is measured on screen
- New feature: Two-finger gestures tilt and turn the map on touch screens
- New feature: A gentler perspective on the tilted map
- New feature: Random events from day 100, at least 60 days apart for each empire
- New feature: The map's zoom is kept with the options; new and loaded games start at it
- New feature: The minimap shows the camera's view as a faint beam over exactly what the screen shows
- New feature: Diplomacy is a card on the left on wide screens, in the fleet list's place
- New feature: Rivals get the most distinct colours still free
- New feature: Ctrl-drag turns and tilts the map view, applied once a frame without resizing the map every step
- New feature: Hologram grid, depth shade and the camera's outline on the minimap (camera plan stage 3); territory on the minimap
- New feature: Fleet icons stand upright above the tilted map (camera plan stage 2)
- New feature: System names stand upright above the tilted map (camera plan stage 1)
- New feature: The galaxy map seen at an angle: tilt (up/down) and turn (left/right) the view
- New feature: No allied victory: the last allies give notice in their own time and part
- New feature: No owner ring on the map, bigger minimap fleets, quick ship order shows what is being built
- New feature: Quick ship order in the system panel and colonies table, one Shipyard per colony in the palette, ui/Select
- New feature: 1× / 2× speed buttons and keys in 2D battles
- New feature: Show only real free-flight shortcuts; slower, more random freighters
- New feature: Solid buildings and Defense Battery turrets in ground battles
- New feature: Defense Batteries reach 2 tiles and are sturdier
- New feature: Defense Batteries fight invasions from their tiles and can be destroyed (ground plan stage 5)
- New feature: Marks, weather and star light on the ground battle's battlefield (ground plan stage 4)
- New feature: Buildings drawn by species on the ground battle's battlefield (ground plan stage 3)
- New feature: Roads and a lived-in colony on the ground battle's battlefield (ground plan stage 2)
- New feature: Ground docs
- New feature: Ground surface improvement wip
- New feature: Fleet icons as formations, a Fleets gallery tab, dev start options, clearer free flight
- New feature: The shipyard lists only ships already researched, its rally point first
- New feature: Free flight is on by default (new games and the lobby), with a hint to match
- New feature: Free flight, a new-game option: fleets may fly straight between nearby systems
- New feature: Planets and traffic on the map, colony names, and four new world types
- New feature: Sensor ranges on the map, and uncharted systems hidden in the fog
- New feature: Delete the hosted online game, or forget the rejoin room, from the start screen
- New feature: Delete a saved game from its start-screen card
- New feature: A minimap, bottom right (G)
- Improvement: Version display, changelog
- Improvement: Minimap
- Improvement: Size the tilted plane exactly to what the screen shows
- Improvement: Battle speed
- Improvement: Ground battles, invasion retreat, ui
- Improvement: Fow color
- Fix: Page Up / Down step through colonies and fleets beside the Diplomacy card
- Fix: Messages name every empire, system and planet they mention, whatever the param is called
- Fix: The Retreat button reads its loss from the battle's snapshot, not a ref during render
- Fix: Starting colonies get the build mode set for new colonies

## 2026-12-23

- New feature: The saved game's card shows its difficulty
- New feature: Online games survive reloads and drop-outs (multiplayer step 6)
- New feature: Online play in the game (multiplayer step 5)
- New feature: The online lobby and joining (multiplayer step 4)
- New feature: Start new game opens a dialog; the start screen is lighter
- New feature: Online play over the real network (multiplayer step 3)
- New feature: The lockstep core for online play (multiplayer step 2)
- New feature: Several humans in one game (multiplayer step 1)
- New feature: A Button component for every button, accent scrollbars, keycaps only with a keyboard at hand
- Improvement: Button variants, and cn in place of clsx
- Improvement: Conditional classes with clsx
- Fix: No renaming the empire in campaign missions
- Fix: Start btn order
- Fix: Buttons no longer grow on hover
- Fix: Wording of the version line and the hull techs

## 2026-12-20

- New feature: Keys for the start screen and the menu, save cards side by side, Exit to menu
- New feature: Credit the author on the start screen
- New feature: The collapsed event log is one pill, and its latest entry scrolls
- New feature: Research takes twice as long and costs credits and alloys to start
- New feature: The top bar's popovers close with a click outside them
- New feature: The research panel as a tech tree graph, and a Research tab in the dev gallery
- New feature: Alliances (diplomacy stage 4)
- New feature: One goal card, opened from the top bar's chip
- New feature: A map pin for Centre on homeworld
- New feature: A phone layout
- New feature: A Docs tab in the dev gallery
- New feature: Colony development, a credit sink for the late game
- New feature: The colonies table
- New feature: Tablet fixes: long-press tooltips, a mission chip, bigger touch targets
- New feature: Env
- New feature: The top bar hides the empire's name below xl
- New feature: The FPS counter shows only with VITE_SHOW_FPS set
- New feature: The collapsed event log shows the latest event
- New feature: A one-row top bar with compact counters
- New feature: Top bar keycaps show from the xl breakpoint
- New feature: The campaign's goal tracker moves to the top left
- New feature: The Aurel Concord's cinematics
- New feature: The Ashen Choir's cinematics
- New feature: The Lithari's cinematics
- New feature: The Tidebound's cinematics
- New feature: Campaign cinematics with recorded narration
- Improvement: Dev servers
- Fix: Narration in bm_lewis's voice, with sentence endings no longer cut off
- Fix: Version string in title
- Fix: Utils page
- Fix: The top bar fits in one row at every width
- Fix: Rm console log
- Fix: A campaign's dormant rival takes no offer of peace
- Fix: Env switches set to "false" are off
- Fix: Panels and dialogs open over the campaign's goal tracker
- Fix: Version display
- Fix: The cinematics' music always plays, at 55% music volume
- Fix: Rallying ships to a colony keeps its own new ships there
- Fix: Panels and dialogs end above the campaign's goal tracker
- Fix: End screen text
- Fix: Cinematic clock never runs backwards
- Fix: Mission end text

## 2026-12-19

- New feature: Rewrite the Aurel Concord's story texts
- New feature: Rewrite the Ashen Choir's story texts
- New feature: Rewrite the Lithari's story texts
- New feature: Rewrite the Tidebound's story texts
- New feature: Rewrite the Thorn Brood's story texts
- New feature: Concord mission 5, the finale, The Quieting
- New feature: Concord mission 4, The Gathering Storm
- New feature: Concord mission 3, The Envoys
- New feature: Concord mission 2, No Shots Fired
- New feature: Concord mission 1, Silver Tongues
- Improvement: Misc improvements
- Improvement: Tech cards
- Fix: Translation

## 2026-12-18

- New feature: Choir mission 5, Refusal
- New feature: Choir mission 4, The Ledger of the Dead
- New feature: Choir mission 3, The Loyal
- New feature: Choir mission 2, Voices in the Dark
- New feature: Choir mission 1, Waking
- New feature: Lithari mission 5, The Last to Fall
- New feature: Lithari mission 4, Ruins
- New feature: Lithari mission 3, The Long Siege
- New feature: Lithari mission 2, Slow Fire
- New feature: Lithari mission 1, Deep Roots
- New feature: Tidebound mission 5, What the Water Kept
- New feature: Tidebound mission 4, Stolen Pages
- New feature: Tidebound mission 3, Strangers
- New feature: Tidebound mission 2, Pages in the Deep
- New feature: Tidebound mission 1, Low Tide
- New feature: Campaign mission 5, Over the Wall, and campaign epilogues
- New feature: Separate saves for custom games and campaign missions
- New feature: A prologue before each species' first mission
- New feature: Collapsible missions in the dev gallery's Campaign tab
- New feature: Campaign mission 4, The Cage
- New feature: Campaign mission 3, First Blood
- New feature: Campaign mission 2, The Hunger
- New feature: A Campaign tab in the dev gallery
- New feature: The Campaign button next to Start new game
- New feature: The campaign begins: its screen, and the tutorial mission
- New feature: Superweapon blasts and combat lasers on the map
- Fix: "Thrives on … planets" in the species card
- Fix: Readable keycaps on coloured buttons
- Fix: Quieter high notes in the title music

## 2026-12-17

- Improvement: Battle sounds

## 2026-12-16

- New feature: New symbols for the Aurel Concord (⚖️) and the Ashen Choir (📡)
- New feature: Species symbols, and a Species tab in the dev gallery
- New feature: Two techs only each species can research (species stage 3)
- New feature: Each species looks its own (species stage 2)
- New feature: Species and their traits (species stage 1)
- New feature: A more intimidating battleship
- New feature: One dev gallery page with Ships and Sounds tabs
- New feature: The pause button is the 0 key; Space toggles pause
- New feature: Show each button's keyboard shortcut as a keycap
- New feature: Page Up / Page Down step through colonies or fleets
- New feature: A dialog for rivals considering war
- New feature: Warn when a rival is considering war
- New feature: W withdraws from a ship battle, or retreats from an invasion
- New feature: A auto-resolves a 2D battle
- New feature: Colonies that place their own buildings (build modes)
- New feature: Rename your empire from the top bar
- New feature: Rally ships to a colony from several shipyards at once
- New feature: Esc opens the menu everywhere, Space closes panels, the top bar stays on top
- New feature: Live dev galleries
- New feature: Pick a megaproject's planet on a map
- New feature: A quieter, clickable event log
- New feature: Music and sound feedback
- Improvement: Every livable planet type equally likely
- Improvement: The Aurel Concord's people hate war
- Improvement: Lightspeed Travel makes fleets 2× as fast, not 3×
- Improvement: Switch sounds, a heavy thump for placing buildings, a heavier heavy laser
- Fix: The Ashen Choir's card says it can thrive on any planet, at 75%

## 2026-12-11

- New feature: Fleets can defend an area on their own (fleets step 3)
- New feature: Several fleets can be selected and ordered at once (fleets step 2)
- New feature: Ships can be disbanded (fleets step 1)
- Improvement: Start screen
- Fix: Megaproject costs

## 2026-12-10

- New feature: Cryptocurrency (megaprojects stage 3)
- New feature: Orbital Lances (megaprojects stage 2)
- New feature: Megaprojects, with the Aegis, Deep-Space Array and Lightspeed Travel (stage 1)
- New feature: Spy missions and counter-intelligence (espionage stage 2)
- New feature: Spy networks and intel (espionage stage 1)
- New feature: Misc fixes, balance
- New feature: Subagents and a balance simulator
- Improvement: Everything that uses credits goes through money.ts
- Improvement: The simulator's income is called netCredits
- Fix: The simulator checks the --json folder before playing
- Fix: The simulator rejects an empty --ref
- Fix: The simulator plays older commits
- Fix: One crashed game no longer loses the whole simulation
- Fix: A simulated game's crash prints a readable stack trace
- Fix: The simulator gives elimination times in days
- Fix: The simulator counts pirate battles apart from wars
- Fix: The simulator counts days spent bankrupt
- Fix: No simulated empire counts as a human player
- Fix: Simulated games go on until one empire is left

## 2026-12-08

- New feature: Update node types
- New feature: Npm v26
- New feature: Hold the split counter's − and + to repeat
- New feature: Fleet list panel
- New feature: Fleet patrols between two systems picked on the map
- New feature: Fade fleets of empires not at war with the player
- Improvement: Group src/game files into domain folders
- Improvement: Ship shapes
- Fix: Script

## 2026-12-07

- New feature: Random events scale to the late game
- New feature: Diplomacy, stage 3: trade agreements and gifts
- New feature: Diplomacy, stage 2: attitudes and AI diplomacy
- New feature: Diplomacy, stage 1: war and peace
- New feature: Retaken colonies get their old shipyard orders back
- New feature: Pirate raiders
- New feature: Refugees event
- New feature: Ancient ruins event
- New feature: Mutiny event
- New feature: Solar flare event
- New feature: Travelling merchants
- New feature: Unrest and secession
- New feature: Auto-invade
- New feature: Shipbuilding branch, ship counters, wider planet view
- New feature: Remember player color
- Improvement: Random event
- Improvement: Menu
- Fix: Log, options dialog
- Fix: Lower the unrest threshold to 15 morale

## 2026-12-03

- New feature: Interception, random events, late-game economy, morale and adjacency
- New feature: Pc keybinds
- New feature: 1 planet per galaxy
- New feature: Fullscreen button

## 2026-12-01

- New feature: Dnd
- New feature: Wake lock
- New feature: Versioning
- New feature: Research queue
- New feature: Touch controls
- New feature: Auto-pause options
- New feature: More visible planets
- Improvement: Version string
- Improvement: Touch controls
- Improvement: Galaxy size and rival count preset, default player color
- Improvement: Autosave in idle time
- Improvement: Recompute fog of war only when it can change
- Improvement: Fewer React re-renders while time runs
- Improvement: Don't rebuild lanes on every zoom frame
- Improvement: Render the map only when it changes
- Improvement: No backdrop blur
- Improvement: "Sharp graphics" option
- Improvement: FPS counter for measuring
- Fix: Duplicate day counter display
- Fix: AI stalemates

## 2026-11-29

- New feature: System rings split by planet ownership
- New feature: 2d planetary ground battles
- New feature: Time counter, options order
- New feature: Invasion survivors
- New feature: Build queues under the planet surface
- New feature: Pwa
- New feature: Superweapons
- New feature: Empire colours sorted by hue
- New feature: Options on the start screen
- New feature: Fleet combat mid-flight on hyperlanes
- New feature: Queue five ships with ctrl-click
- New feature: New ships join the last fleet above their planet
- New feature: Continuous shipyard production (shift-click)
- New feature: 2d fleet combat (simulated fleet battles option)
- New feature: Option to save when switching away
- New feature: Autosave interval option
- New feature: Options dialog with merging fleets that meet
- New feature: Animated starfield background on the start screen
- New feature: Ai improvements
- New feature: Basic enemy ai
- New feature: Basics of a galaxy 4x game
- Improvement: Panel background opacity
- Fix: Dev debug option
- Fix: Mobile top cutout
