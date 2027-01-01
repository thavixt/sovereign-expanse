# Multiplayer — online play by link

> Status: **built**: every step of the [Plan](#plan). What remains is testing on real devices and networks
> (see the [Acceptance criteria](#acceptance-criteria) still open, and Tests → Manual). When a step is built, mark it in the Plan and move what it settled into `AGENTS.md`.

## Goal

A player hosts a game, sends a link or a code to friends, and they play the same galaxy from their
own devices in the browser, each with an empire of their own, against each other and the AI. Nothing
runs on a server we own: the game stays a static site and a PWA.

## Approach

The networking follows the sister project Birdhouse (`../birdhouse/docs/MULTIPLAYER.md`), which has
working online play. Its transport, room codes, lobby, identity and resume code carry over almost as
they are. What can't carry over is how the game is kept in step, because Birdhouse is turn-based and
this game runs in real time.

- **Transport: [Trystero](https://github.com/dmotz/trystero)** over WebRTC data channels, browser to
  browser. Signaling (the one-off handshake) over Trystero's **Nostr** strategy: free public relays.
  Default public STUN servers, **no TURN**: players behind strict NATs (roughly 10–20% of connections)
  can't connect, and get a clear error. Birdhouse measured ~1 s from opening a link to connected.
- **Lockstep, not state streaming.** Birdhouse's host sends each guest its view of the whole game
  after every move. Here the state changes 10 times a second and a medium galaxy is about 115 KB, so
  that is out. Instead **every device runs the same simulation**, and only commands travel:
  - The simulation is already deterministic: a seeded RNG in the state, a pure `step`, every change
    through `applyCommand`, and a test that the same seed and commands give the same state. So the
    same commands at the same ticks give every device the same game.
  - **The host owns the clock.** It steps the game and sends **frames**: "these commands, then step
    to tick N". Guests apply frames in order and never step on their own.
  - **Every order waits the same short delay,** the host's too, so the host has no head start. A
    device stamps each order for `its current tick + ORDER_DELAY` and sends it to the host (the host's
    own go straight into its schedule); the host applies it at that tick and puts it in that tick's
    frame. `ORDER_DELAY` is 0.3 s of real time at every speed (3 ticks at 1×, 6 at 2×, 12 at 4×), more
    than a usual round trip (~50–200 ms), so orders from every device normally land on the tick they
    were meant for. One that arrives after its tick has passed is applied at the next one (counted as
    late in the dev inspector). The order's sound and notice come at once; its effect shows 0.3 s later.
  - **Checks:** every device hashes its state once a game day and sends the hash to the host. A
    mismatch (a desync: a bug) gets that device a full snapshot. Snapshots are also how a player joins
    or rejoins mid-game.
- **The cost of lockstep:** every device holds the whole game, fog of war included, so a player could
  read hidden information through the browser's developer tools. For games among friends this is
  accepted (most real-time strategy games make the same trade). The interface never shows it.

## Scope

**In**

- Hosting from the start screen, inviting by link or code, joining by either (the installed app has
  no address bar).
- A lobby: up to the galaxy size's empire limit (`MAX_RIVALS_BY_SIZE` + 1), each seat a human on a
  device of its own or an AI. Each human picks a name, colour and species; each AI seat has a
  difficulty of its own.
- One fixed game speed for the whole game, chosen in the lobby.
- Pausing by anyone, resuming by a **ready vote** (see [Time](#time-speed-and-pausing)).
- Diplomacy, trade, espionage and war between humans, through the Diplomacy panel, as between a
  human and the AI today. Nothing about diplomacy is specific to online play: whatever the panel offers
  (alliances too, once they are built: a later idea in `docs/DIPLOMACY.md`) works between two humans,
  an offer to a human going to their device as a proposal (`ProposalDialog`), as offers from the AI do.
- Disconnects: the game pauses for a dropped player, who rejoins with the same link; the host can
  hand a missing empire to the AI. The host can reload and resume.

**Out (for now)**

- The campaign (missions are single-player stories).
- 2D battles between two humans (both would have to command at once; such battles are simulated).
- Moving the host role to another player (if the host leaves, the game waits for them).
- TURN relays, spectators who never had an empire, chat, public matchmaking or a room browser.
- Several humans on one device (hot-seat).

## User flow

1. **Host:** the start screen gets a **🌐 Play online** button beside Start new game. Like it, it opens a
   dialog, made of the same pieces (`components/newGame/`: `EmpireFields` for the player's species, name
   and colour, `GalaxyFields` for the galaxy), with a code box to join instead. **Host an online game**
   opens a room and the lobby, with the host's seat filled from those choices.
2. **Invite:** the lobby shows the **code** large (**Copy code**) and the **link**
   (`https://<site>/#join=<code>`; **Copy link**, **Share** where the Web Share API exists).
3. **Guest:** opens the link (or types or pastes the code in **Play online**), enters a name, and joins.
   They pick a colour (one no other seat has) and a species in the lobby.
4. **Lobby:** the host sets the galaxy (size, seed, random events, diplomacy, megaprojects), the
   **speed** (1×, 2× or 4×), and fills seats: guests as they arrive, AIs by hand, each AI with its own
   **difficulty** (easy, normal or hard; new ones start at normal). The host can remove an AI or kick a
   guest. **Start** needs at least one guest.
5. **Game:** everyone sees the normal game screen for their own empire. The speed shows in the top bar
   with no buttons to change it. The online status (who is connected, the room code, the hosting
   device) is in the menu (⚙).
6. **Defeated:** a human whose empire is eliminated while the game goes on gets the end screen's
   defeat, with two choices: **Keep watching** (the map with fog of war off, every empire's fleets and
   colonies in sight, until the end; no orders, no pausing, no vote) or **Leave** (back to the start
   screen). A watcher can still leave later from the menu (⚙). A defeated player leaving, or dropping,
   never pauses the game.
7. **End:** when one empire is left, every device still there shows the end screen: victory for the
   winner, defeat for the rest. Only the host can **Play again** with the same room and seats.

## Time: speed and pausing

### Speed

- Chosen in the lobby (1×, 2× or 4×; default 1×) and fixed for the game. At 1× a game day is a
  second, so a 1,500-day game takes about 25 minutes.
- The speed buttons and keys 1–3 are gone in an online game; the top bar shows the speed as text.
- It is session data, kept with the host's online save (not in `GameState`).

### Pausing

- **Anyone can pause:** the pause button or Space. Their device sends `pause`; the host stops at the
  next tick and tells everyone `paused` (by whom, at which tick). Every device stops at that tick.
- **No limits on pausing** for now (no budget per player); the ready vote and the host's override
  are the only checks. A budget can come later if pauses get abused.
- **Resuming is a ready vote.** While paused, every connected human sees a **Ready** button and who is
  ready ("2 of 3 ready: waiting for Auric Reach"). Pressing pause again takes your vote back. When
  every connected human is ready, the host sends `resuming`: a **3-second countdown** on every device,
  then frames start again. The player who paused starts as not ready; everyone else too.
- **A player who doesn't answer:** after **2 minutes** paused, the host gets **Resume without them**,
  which resumes as if the missing votes were in. Without it, one player away from the keyboard could
  hold everyone.
- **Automatic pauses:** when a human disconnects, the host pauses (`by: null`, reason
  `disconnected`); the vote starts once they are back, or the host hands their empire to the AI.
- The game's other reasons to stop time don't apply online:

| Stops time today | Online |
| --- | --- |
| Pause, Space, speed keys | Pause as above; no speed changes |
| Auto-pause on events (`settings.autoPause`) | Off: the notification and its sound still come, and anyone can pause |
| Random event, war warning, peace or trade offer, build mode dialogs | Open without pausing (offers already wait `PROPOSAL_DAYS`) |
| 2D battles (`isWaiting`) | Simulated, unless the lobby's **2D battles against the AI** option is on (off by default): then only fights between one human and the AI are 2D, and everyone waits for them as for a pause. (Not built yet: every online battle is simulated.) |
| Campaign story beats | No campaign online |

## Several humans in one game

The rules are partly ready: the AI and diplomacy already check each empire's `isPlayer`, so several
human empires mostly work. What singles out one player today:

- **`GameState.playerId`** is "the" player. Online, every human's empire has `isPlayer: true`;
  `playerId` stays (the host's empire, so saves and the campaign keep their meaning) but rules stop
  reading it:
  - **Victory** (`victory.ts`): today defeat when `playerId` falls, victory when every rival has. Online,
    the game ends when one empire is left (`outcome` gains `winner: EmpireId | null`; null when the
    last humans fall while AI empires remain, a defeat for everyone). An eliminated human's device
    shows the defeat with Keep watching or Leave (see [User flow](#user-flow)); the game goes on for
    the others. Watching is a device setting (the store's `revealMap`, which the dev tool uses today),
    not part of `GameState`. Watchers don't count in the ready vote and can't pause.
  - **War warnings** (`warnings.ts`): computed for every human, not only `playerId`.
  - **`runAi`** already skips empires with `isPlayer` (`controlled`); an empire handed to the AI gets
    `isPlayer: false` through a command (`handToAi`, host only), and its AI memory is created then.
- **"Which empire is mine"** is per device: a `me` in the store (offline: `game.playerId`; online: the
  device's seat). About 33 interface files read `game.playerId` today; they read `me` instead. The
  shared `GameState` must stay identical on every device, so `me` can never live in it.
- **Setup:** `GameOptions.players` (optional: absent means one human, as today) lists each human's
  name, colour and species; `createGame` gives the first that many empires `isPlayer`, spread as far
  apart as homeworlds are today.
- **Difficulty per AI seat:** today one `GameOptions.difficulty` sets every AI empire's production
  (`AI_PRODUCTION`) and aggression (`AI_AGGRESSION`). Each empire gets an optional `Empire.difficulty`
  (absent: `options.difficulty`, so older saves and single-player games are unchanged), set from its
  seat at setup and kept when a human's empire is handed to the AI (the host picks it then). Every rule
  that reads the AI's difficulty goes through one helper, `difficultyOf(state, empire)`: production
  (`economy.ts`), the AI's planning (`ai/diplomacy.ts`, `ai/economy.ts`, `ai/espionage.ts`,
  `ai/fleets.ts`: attack ratio, fleet cap, first attack day, escort size) and the war warnings
  (`warnings.ts`: the rival's first attack day). Campaign missions keep reading `options.difficulty`
  (one difficulty per mission). Humans' production stays ×1, as today.

## Architecture

Everything specific to online play lives under **`src/multiplayer/`**: the core (protocol, lockstep,
sessions, transport), its session store and its tests. The rest of the code only reaches it through a
few seams (the store's `online` field, `issue` and `onlineFrame`, the start screen's Play online button and
its dialog, `App` showing the lobby). Like `src/game/`, the core is plain TypeScript with no React; unlike it, it may use the
network and storage (through `persistence.ts`).

```
src/multiplayer/
  protocol.ts        // message types, PROTOCOL_VERSION, parsing and validation (pure)
  lockstep.ts        // frames: applying them in order, the daily state hash (pure)
  host.ts            // host session: seats, the clock and frames, pause votes, hashes, snapshots
  guest.ts           // guest session: hello, applies frames, sends orders, votes and hashes
  transport.ts       // Transport interface + the Trystero adapter (from Birdhouse; the only Trystero import)
  memoryTransport.ts // in-memory room for tests (from Birdhouse)
  roomCode.ts        // room codes and #join= links (from Birdhouse)
  netLog.ts          // record of every message, for the dev inspector (from Birdhouse)
  onlineSave.ts      // the host's running game and a guest's room, for resuming (from Birdhouse)
  netStore.ts        // zustand store for the session: role, status, seats, lobby, pause and votes, the clock
  devOnline.ts       // window.__online, a dev console harness (npm run online:proof drives it)
  __tests__/         // the core's tests, with the memory transport
src/components/online/  // the interface: Play online, lobby, time controls, pause bar, fallen player, menu, save cards, inspector
```

- **Host and guest sessions know nothing about React or storage,** as in Birdhouse. The host session
  gets `getGame()` / `setGame()` and runs `advance(ticks)`, applying the orders due and sending a frame each
  tick; the guest session applies the frames it receives with `pump(maxTicks)` and sends orders.
- **The game store stays the source of truth for the game on screen,** fed by the net store.
  - **Host:** the net store's clock (an interval) asks for as many ticks as real time needs at the lobby's
    speed, capped like `MAX_TICKS_PER_FRAME`, and the host session runs them (10 frames a second at 1×; each
    a few dozen bytes). The game loop never steps an online game.
  - **Guest:** the net store pumps the frames that came in, capped the same way, so a slow device never
    freezes; one more than `CATCH_UP_SECONDS` (10 s) behind asks for a snapshot instead. `issue(command)`
    checks it locally (for the notice) and sends it to the host instead of applying it.
  - **Orders the store gives by itself** (merging fleets that meet or new ships, invading when troops
    suffice, new colonies' build modes) are worked out on each device for its own empire after every frame
    (`onlineFrame` → `ownOrders`) and sent like any order, once (`AUTO_RESEND_TICKS`); never applied locally.
  - `step` runs with `tacticalEmpire` / `groundEmpire` null (battles simulated). The 2D option against the
    AI (see Time) isn't built.
- **Session data lives outside `GameState`:** seats, the speed, who is connected and the pause votes
  are in `netStore` (`src/multiplayer/netStore.ts`). `GameState` only gains what the rules need (`GameOptions.players`,
  `outcome.winner`), so `SAVE_VERSION` is bumped once, with the save validator extended.
- **Trystero is lazy-loaded** (`import('./multiplayer/transport')`) and kept out of the vendor chunk, as in
  Birdhouse: solo games never download it (~54 kB gzipped).

### Identity and seats

As in Birdhouse: a device is identified by Trystero's `userId` (a key pair kept in IndexedDB, proven
during the handshake), so a guest who reloads gets their empire back. Seats are host-side:
`{ kind: 'host' | 'ai' | 'open'; … }` or `{ kind: 'guest'; name; userId; peerId | null }`, one per
empire, in `empireOrder`. During the game a seat is never removed: a missing guest's seat waits, or the
host hands the empire to the AI (it stays the AI's for the rest of the game) or frees the seat for
another device (who takes over the empire).

## Protocol

All messages go through one Trystero action (`'msg'`) with a `t` tag.

```ts
const PROTOCOL_VERSION = 1

type Seat = {
  kind: 'host' | 'guest' | 'ai' | 'open'; name: string; connected: boolean; empire: EmpireId | null
  color?: number; species?: SpeciesId; difficulty?: Difficulty // a human's look, an AI's difficulty (the lobby)
}
type LobbyOptions = { galaxySize: GalaxySize; seed: string; randomEvents: boolean; diplomacy: boolean; megaprojects: boolean; speed: 1 | 2 | 4 }
type PausedInfo = { tick: number; by: number | null; reason: 'player' | 'disconnected' | 'battle'; ready: number[] }

type GuestMessage =
  | { t: 'hello'; protocol: number; saveVersion: number; name: string }
  | { t: 'lobbyChoice'; name: string; color: number; species: SpeciesId } // in the lobby
  | { t: 'order'; command: Command; at: number; id: number } // for tick `at`; `id` counts this device's orders
  | { t: 'pause' }
  | { t: 'ready'; ready: boolean }
  | { t: 'hash'; tick: number; hash: string }      // once a game day
  | { t: 'resync' }                               // a frame went missing: send a snapshot
  | { t: 'bye' }

type HostMessage =
  | { t: 'lobby'; seats: Seat[]; you: number; options: LobbyOptions }
  | { t: 'start'; state: GameState; speed: GameSpeed; seats: Seat[]; you: number; paused?: PausedInfo } // also to a device joining mid-game; the pause in it (a message after a big one can overtake it)
  | { t: 'frame'; tick: number; commands: { command: Command; from: number }[] } // apply, then step to `tick`
  | { t: 'snapshot'; state: GameState; reason: 'desync' | 'resync' }
  | { t: 'paused'; tick: number; by: number | null; reason: 'player' | 'disconnected' | 'battle'; ready: number[] }
  | { t: 'resuming'; inMs: number }                // the countdown: frames again in 3 s (devices' clocks differ)
  | { t: 'seats'; seats: Seat[] }
  | { t: 'rejected'; id: number; error: GameMessage }
  | { t: 'refused'; reason: 'full' | 'started' | 'version' | 'kicked' }
  | { t: 'closed' }
```

- **Frames are ordered and complete:** each names the tick it ends on, and holds every command the
  host applied before it, in order, with the seat that gave it. A guest applies frame after frame and
  can always check it missed none (the ticks are consecutive). The host's own orders are in the frames
  too, so every device applies the same list.
- **Order delay:** an `order`'s `at` is the sender's tick + `ORDER_DELAY` (the host's own orders get
  the same). The host keeps a schedule by tick and applies each order at its `at` (in arrival order
  among orders for the same tick), or at the next tick if `at` has passed. An `at` more than a
  second or two ahead of the host's tick is refused as malformed.
- **Host checks for every `order`:** well-formed (`parseGuestMessage`: a known command type, an empire,
  plain JSON; odd field values are caught at its tick, where an order that trips the rules is refused
  and never sent on), not one of the host's own commands (`HOST_ONLY_COMMANDS`: `handToAi`, 2D battles'
  results, the campaign's), sent by the device of the empire the command names (`command.empireId` is
  that seat's empire; a guest can never order another empire, nor the host: the rules trust
  `empireId`), an invasion always simulated (`tactical: false`), then, at its tick, `apply` (the engine validates the rules against the state then, which may
  differ from when it was given: an order refused only then gets `rejected` too). A refused order gets `rejected` with its
  `id`, and the guest's notice shows the reason as for a local refusal.
- **Hashes:** a fast hash (FNV-1a) of `serializeGame(state)` at the start of each game day. The host
  keeps its own for the last few days; a guest whose hash differs gets a `snapshot` and replaces its
  game. Desyncs go to the debug log and the dev inspector: each one is a bug to find.
- **Snapshots** are a few hundred kB for a large galaxy (a test keeps a large one under 1 MB); Trystero
  splits big messages itself.
- **Version check:** `hello` carries `PROTOCOL_VERSION` and `SAVE_VERSION`; a mismatch is refused with
  "Reload the page to update". Bump `PROTOCOL_VERSION` whenever a message's shape changes.

## Store changes

As built (the code is the reference; `AGENTS.md` → Online play has the details):

- **`me`** (see above), used by the interface everywhere it read `game.playerId`.
- **`gameStore.online: OnlineGame | null`**: `{ role, order, pause, leave }`, set by the net store with
  `enterOnline`.
  - Offline: `issue` applies as before. Online, on any device, the host included: `issue` checks the
    command against the current state (its own empire only; for the refusal notice and the order's sound,
    at once) and hands it to the session, which stamps it for `tick + ORDER_DELAY`.
  - The loop (`loop.ts`) never steps an online game (`advance` returns early): the session does, on the
    host's clock at the lobby's speed, and every frame reaches the store through `onlineFrame`.
  - `togglePause` and `setSpeed(0)` (Space, 0): online, `online.pause()` (pause, or take back a ready
    vote); other speeds do nothing.
  - Nothing auto-pauses online; dialogs open, and closing them runs nothing.
- **Saving:** an online game is never written to the custom-game or mission slot. The host saves it in
  `sovereign-expanse.hostedGame` (room, seats, lobby, full game) once a game day, when the page is hidden
  or closed, and on Exit to menu; a guest saves only the room and its name (`sovereign-expanse.joinedGame`)
  to rejoin. The start screen offers **Continue** for the first and **Rejoin** for the second.
- **`netStore` (`src/multiplayer/netStore.ts`)**: `role`, `roomCode`, `status` (connecting, lobby, playing,
  hostLost, refused, closed, failed), seats, `you`, lobby options, speed, `pauseState`, `watching`; actions
  `host`, `join`, `retry`, the lobby edits, `start`, `pause`, `ready`, `resumeWithoutThem`, `handToAi`,
  `release` (Free the seat), `resumeHost` (Continue), `reconnect`, `leave`. `setConnector` lets tests use
  the memory network.

## Disconnects and resuming

| Situation | What happens |
| --- | --- |
| Defeated guest leaves or drops | Nothing pauses: their empire is gone, and they can rejoin to watch. |
| Guest drops (tab closed, network) | The host pauses (`disconnected`) and everyone sees who is missing. The host can **Wait**, **Let the AI play** (the empire becomes the AI's, for good) or **Free the seat** (anyone with the code takes over the empire). The guest comes back with the link, the code or **Rejoin**, gets a `snapshot`, and the ready vote starts. |
| Guest reloads | **Rejoin** on the start screen (or the `#join=` link still in the address bar). |
| Host drops or reloads | Guests stop (no more frames) and see "The host disconnected. Waiting…". The host's **Continue** reopens the room from its save; guests find it again by themselves and get a `snapshot`. Anything after the host's last save is lost, so the host saves more often online: every game day while running, in idle time. |
| Host quits on purpose | Guests get `closed`. The host keeps the save and can continue later; guests rejoin with the code and get their empires back. |
| Phone sleeps / app switched | As in Birdhouse: after ≥ 10 s hidden, coming back reconnects. A hidden tab doesn't run the game, so a sleeping guest falls behind; frames wait for it, and its device catches up when it is back. |
| A guest falls far behind | More than ~10 s of frames behind (a slow device, a long hiccup): the host sends a `snapshot` instead of the frames. |
| Can't connect at all | After 20 s without the host, the join screen explains that some networks block direct connections. |
| Different app versions | Refused with "Reload the page to update". Online saves carry both versions and are dropped when either changes. |

## Interface and text

- **Start screen:** the **🌐 Play online** button, opening its dialog (host; code box with Paste), and
  Continue / Rejoin cards.
- **Lobby** (host and guest): the galaxy options (the host edits, guests see), the speed, the seats with
  each one's name, colour, species and connection, and the host's seat controls. Colours already taken
  are disabled for the others.
- **In game:** the top bar shows the speed as text; the pause button pauses or takes back a vote. A
  **pause bar** under the top bar while paused: who paused, the Ready button, who is ready, the
  countdown, and (host, after 2 minutes) Resume without them. The menu (⚙) gets an **Online** section:
  the room code, every seat and its connection, and the host's Let the AI play / Free the seat.
- **How to play** gets a "Playing online" tab, and **Controls** lists what changes online (no speed
  keys; Space pauses or takes back a vote). The README gets a line about it.
- All text under `online.*` in `en-us.json`, every status and refusal included.
- **Message inspector (dev only):** Birdhouse's `DevMultiplayerDebug`, behind `VITE_MULTIPLAYER_DEBUG`
  (in `.env.development.local`): every message with its size, frames summarised (tick, number of
  commands), hashes and desyncs highlighted.

## Tests

- **Lockstep core:** applying frames in order gives exactly the host's state; a missing frame is
  noticed; the daily hash is the same for the same state and changes when the state does.
- **Order delay:** the host's and a guest's orders given on the same tick apply on the same later tick
  (`ORDER_DELAY` at each speed); a late order applies on the next tick; an `at` far ahead is refused.
- **Difficulty per seat:** `difficultyOf` falls back to `options.difficulty`; two AI empires of
  different difficulties produce and attack by their own; older saves load unchanged.
- **Protocol parsing:** valid messages pass; malformed ones, unknown tags, commands for another
  empire and wrong versions are rejected.
- **Host session** (memory transport): seats, rejoin by `userId`, full room, kicked device refused;
  orders for another empire rejected; a valid order is applied once and reaches every guest in the
  next frame; pause stops every device at the same tick; the vote resumes only when every connected
  human is ready; Resume without them after 2 minutes; a disconnect pauses; a defeated player doesn't
  vote, can't pause, and their leaving or dropping pauses nothing.
- **Guest session:** applies frames and snapshots; sends orders instead of applying them; a desync
  (a state altered on purpose in the test) is caught by the hash and fixed by the snapshot.
- **A full online game:** a host and two guests over the memory transport, every empire played by the
  AI's own planning (as the bot simulations do) but with the humans' orders sent over the network,
  for 500 days: every device ends with exactly the same state, and the same as the game run locally.
- **Several humans offline:** victory with several humans, warnings for every human, handing an
  empire to the AI, saves with `GameOptions.players` round trip.
- **Manual:** two browsers on one machine; two devices on the same Wi-Fi; one on mobile data; host and
  guest reloads mid-game; a phone that sleeps.

## Plan

1. ✅ **Several humans in one game, without the network:** `GameOptions.players`, `isPlayer` for each,
   `me` in the store, victory and warnings for several humans, `handToAi`, the AI's difficulty per
   empire (`Empire.difficulty`, `difficultyOf`), the store's own orders given as commands,
   `SAVE_VERSION` bump. Testable in the store by switching `me`. Built: see `AGENTS.md` → Several humans.
   AI seats' difficulties are `GameOptions.aiDifficulties` (by AI, in order); no allied victory with
   several humans yet.
2. ✅ **Lockstep core:** `protocol.ts`, `lockstep.ts`, the host and guest sessions with the memory
   transport (from Birdhouse), the order delay and schedule, pause and votes, hashes and snapshots, and
   their tests, the full online game test included. Built: see `AGENTS.md` → Online play. Settled on the
   way: a device joining mid-game gets `start` (it needs the speed and its seat too), a guest that misses
   a frame asks with `resync`, `resuming` carries a countdown rather than a time, and `handToAi` from
   the host takes effect at the next tick without the delay (it may come while paused). In the full
   game test (500 days at 2×, AI planning for the humans on their own devices): ~2,000 orders, about
   half refused at their tick (plans whose later orders lean on earlier ones), no desync, ~1.2 MB sent.
3. ✅ **Proof over the network:** Birdhouse's `transport.ts`, `roomCode.ts`, `netLog.ts` and the
   message inspector; two browser contexts play a few days of the same game over real Trystero. Check
   how frames hold up at 4× and how big snapshots are. Built: `npm run online:proof` drives two headless
   browsers (separate profiles) through a dev console harness, `window.__online` (`devOnline.ts`). Measured
   on one machine (two profiles over public Nostr relays, then WebRTC):
   - **Connecting:** the guest was seated 0.6 s after joining.
   - **Keeping up:** at 4× both ran 40 ticks a second, the guest at most 5 ticks (0.13 s) behind in a small
     galaxy, 8 (0.2 s) in a large one: well inside the 0.3 s order delay, which stays as it is for now.
   - **Size:** frames ~40 B on average (~400 B with orders); the start message 31 KB (small galaxy) to 82 KB
     (large), a snapshot after a minute ~35 KB to ~100 KB: far below the 1 MB feared, no splitting needed.
   - Both devices ended on the same game every run, with no desync. A few of Trystero's public relays
     refuse connections; the others carry the handshake.
   - Rerun on 2027-01-01, 60 s at 4× in a small galaxy, twice: seated in 0.4–0.5 s, the guest at most 21 ticks
     (0.5 s) behind, a snapshot ~46 KB, the same game both times. One run failed at the end: the guest never
     showed the host's pause. A frame from before the pause that arrived after it ended the guest's pause (any
     frame did). Fixed: only a frame past the pause tick ends it (`guest.ts`, tested with a held-back frame).
   - Still to measure: two devices on different networks (and mobile data), in step 6.
4. ✅ **Lobby and joining:** Play online, the lobby (seats, options, speed, colours), the join screen.
   Built: see `AGENTS.md` → Online play. Settled on the way: Play online is a dialog like Start new game
   (the player's empire, a code box, and hosting with the galaxy and speed, which the lobby can still
   change); the lobby is a screen of its own, also for connecting, refusals and the end of a session; AI
   seats take no colour or species (the game draws them); a human's colour and species are the host's
   word (a taken colour is refused). Ahead of step 5, the interface's orders already go through the session
   (checked locally for the notice, the empire's own only), the game loop and speed buttons do nothing
   online, and an online game is never written to the solo save slots.
5. ✅ **In game:** guests' orders, the speed text, the pause bar and ready vote, events that don't
   pause, the Online section of the menu. Built: see `AGENTS.md` → Online play. Settled on the way: the
   store's own orders (merges, invasions, build modes) are worked out after every frame and sent once
   (`AUTO_RESEND_TICKS`, as a state-based one like an invasion would be sent every frame until it takes
   effect), their refusals silent; the pause key (0) pauses as Space does; a fallen player's Keep watching /
   Leave came here rather than step 6. Seen once in manual testing and not again in two reruns: a guest
   that stayed at the pause's tick after the countdown, while the host ran on. Watch for it.
6. ✅ **Resilience:** host save and Continue, guest Rejoin, a disconnect pausing, Let the AI play and
   Free the seat, catching up and snapshots for a guest far behind, reconnect on wake, version refusal.
   Built: see `AGENTS.md` → Online play. Settled on the way: the host also saves when it exits to the menu
   (the guests are told `closed` and rejoin once it continues), and a guest keeps its room after `closed`
   (only a refusal or the end of the game drops it). Found by testing in two browsers: a session that ended
   (closed, refused, timed out) never left its Trystero room, so joining it again failed ("already joined");
   every end now leaves it, and a new connection waits for the old one's leaving. `start` now carries the
   pause: sent after it, a small `paused` message overtook the big `start` (it arrives in chunks) and the
   guest showed no pause; the same overtaking may explain the frozen guest seen once in step 5. Rejoining
   through the public relays failed now and then (two browsers that never found each other within 20 s),
   so a failed connection offers Try again. Reconnecting on wake is tested only in code, not on a phone.
7. ✅ **Polish:** How to play and Controls, the README, `AGENTS.md`, a bundle check (Trystero lazy).
   Built: How to play → Playing online (`OnlineRules`, its numbers from the code), the controls online,
   the README's features. Bundle: Trystero only in its own lazy file (151 kB, 53 kB gzipped), loaded when a
   room opens, not precached; the dev harness and inspector are left out of builds without
   `VITE_MULTIPLAYER_DEBUG`.

## Acceptance criteria

- [ ] A host and two guests on separate devices play a game to the end screen, each commanding their
      own empire, with AI empires in the galaxy. (So far: two browsers on one machine, a few minutes; the
      full game test plays a host and two guests for 500 days over the in-memory network.)
- [x] Every device's daily hash matches through a whole game (no desyncs), and a desync forced in a
      test is repaired by a snapshot. (500 days in the full game test; to be watched in real games.)
- [x] Pausing stops every device at the same tick; play resumes only when every connected human is
      ready (or the host resumes without them after 2 minutes), after a 3-second countdown.
- [x] The speed chosen in the lobby holds for the whole game; nobody can change it.
- [x] Orders from the host and from guests take effect after the same delay.
- [x] A defeated player can keep watching with the map revealed, or leave, without pausing anyone.
      (Tested in code; the dialog not yet in a real game.)
- [x] Each AI seat plays at the difficulty chosen for it.
- [x] A guest who reloads rejoins their empire; a host who reloads continues the room. (Tried in two
      browsers with Exit to menu, which goes through the same saves; rejoining through the public relays
      sometimes needs Try again.)
- [x] Solo games and missions behave as before (all earlier tests unchanged) and never load Trystero.
- [x] `npm run test`, `npm run build` and `npm run lint` pass.

## Decided

- **One delay for every order** (`ORDER_DELAY`, the host's included), so the host has no head start.
- **No pause limits** for now: the ready vote and the host's override after 2 minutes are enough.
- **Alliances** (once built) and every other diplomatic act work between humans through the Diplomacy
  panel, as with the AI: nothing online-specific.
- **The AI's difficulty is set per seat** in the lobby.
- **Pausing:** anyone pauses; resuming is a ready vote of every connected human.
- **Speed:** fixed for the game, chosen in the lobby.
- **Defeated players** keep watching with the map revealed, or leave, as they like.
- **`ORDER_DELAY` is 0.3 s** for now; checked over real networks later (step 3) and tuned if needed.

## Open questions

- **Fog of war:** every device holds the whole game. Acceptable among friends; if it ever isn't, the
  alternative is host-authoritative views per player, at a much higher bandwidth cost.
- **Nostr relays' reliability** (Birdhouse found ~1 s handshakes), and players whose networks need
  TURN, which would be a server of our own.
