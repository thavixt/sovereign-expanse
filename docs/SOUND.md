# Sound and music: plan

The game is silent today. This plan adds sound effects and music, all **made in code** with the
Web Audio API, in three stages, one commit each:

| Stage | What                                             | Why                                                        |
| ----- | ------------------------------------------------ | ---------------------------------------------------------- |
| 1     | **The engine, the options and interface sounds** | Everything else builds on it; clicks are the simplest test |
| 2     | **Game and battle sounds**                       | Events, orders and 2D battles you can hear                 |
| 3     | **Music**                                        | A title theme, a calm game theme and a battle theme        |

Each stage is playable on its own.

## Why made in code

- **Original by construction.** No samples, no licences: every sound is oscillators, noise and
  filters, written for this game.
- **Tiny and offline.** No audio files, so nothing is added to the PWA's download.
- **It fits.** Synthesised tones, sweeps and pads suit a futuristic game.
- **Easy to tune.** A sound is a few numbers in `src/audio/`, like the rules' numbers in
  `src/game/data/`.

## Principles

- **The simulation stays silent.** Nothing in `src/game/` knows about sound. Sounds react to what
  the store and the 2D battles already see: new log entries, orders issued, shots fired.
- **Every sound needs a reason.** A 4× game can have hundreds of battles. Only what concerns the
  player makes a sound (their own fleets, their own log entries), each sound has a cooldown, and
  only a few play at once.
- **Same on every device.** One set of sounds and one default volume for desktop and tablet.
- **Browsers block sound until the first click or tap,** so the audio starts on the first one.
  Until then nothing plays and nothing breaks.

## Stage 1: the engine, the options and interface sounds (built)

Built as planned (all three stages together), with these differences:
- **Up to 16 effects** at once (`MAX_VOICES`), not 8: battles used them all, more so with hits.
- **A click gives way** when the same click already made a sound (an order, a panel opening).
- **The volume sample** is the `news` chime.

### The engine (`src/audio/engine.ts`)

- One `AudioContext`, created lazily and resumed on the first `pointerdown` or `keydown`.
- Three gain nodes: **master → music** and **master → effects**, plus a gentle compressor on the
  master so stacked sounds don't clip.
- `playSound(id)`: looks the sound up in `SOUNDS`, skips it while its cooldown runs or too many
  voices play (`MAX_VOICES`, 16, the oldest dropped first), and builds it from fresh nodes
  that are disconnected when done.
- A reverb made in code (1.8 s of fading stereo noise) on the effects bus: a sound sends some of
  itself to it with `space`, so shots and blasts ring out.
- While the page is hidden the context is suspended, and resumed when it is shown again.
- No `AudioContext` (old browsers, tests): every call does nothing.

### Sounds as data (`src/audio/sounds.ts`)

Each sound is a small recipe: one or more voices, each an oscillator (sine, square, sawtooth,
triangle) or filtered noise, with pitch (and a pitch sweep), an envelope (attack, decay,
release), a filter, optional frequency modulation (`fm`: a sine bending the pitch, for metallic
and electric tones) and saturation (`drive`), a volume, a cooldown and a reverb send. For
example a click is a 2 ms square blip at
1.8 kHz, and an explosion is low-passed noise falling from 800 Hz to 80 Hz over half a second.
Small random pitch changes (±3%) stop repeated sounds from sounding mechanical.

### Interface sounds

| Sound            | When                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `click`          | Any enabled button (one listener on the document, not one per button; `data-sound` on a button picks another sound or `none`) |
| `toggle`         | Toggles and segmented controls, down for on and up for off                                                                    |
| `open` / `close` | Panels and dialogs opening and closing                                                                                        |
| `place`          | A building dropped on a tile (a heavy thump, like setting down a weight)                                                       |
| `refused`        | A rejected order, together with its notice (a low double buzz)                                                                |
| `cancel`         | Cancelling a queued building or ship, demolishing                                                                             |

### Options

In the Options dialog, a new **Sound** section, kept in `settings.ts` like the others:

| Option         | Default |
| -------------- | ------- |
| Master volume  | 70%     |
| Music volume   | 50%     |
| Effects volume | 70%     |
| Mute           | off     |

Volumes are sliders (0–100, in steps of 5), so `ui/Slider.tsx` is new. **Mute** is also a speaker
button in the top bar and on the start screen, and the **M** key in a game. Changing a volume
plays a short sample at the new level.

**Tests:** `parseSettings` with the new fields; the engine does nothing without an
`AudioContext`; cooldowns and the voice limit (with a fake context).

## Stage 2: game and battle sounds (built)

Built as planned. Each shot sound has its own limit (3 or 4 at once, 35–70 ms apart), and at
most two event sounds play per update.

### Events (`src/audio/gameSounds.ts`)

After each `advance`, the store passes the new log entries the player got (as `shouldAutoPause`
already finds them) to `eventSounds`, which picks at most one sound per kind per update:

| Sound                          | Log entries                                              |
| ------------------------------ | -------------------------------------------------------- |
| `alert` (a rising two-tone)    | An enemy fleet arrives, a battle starts, war is declared, a rival is considering war |
| `danger` (a low pulse)         | A colony besieged or bombarded                           |
| `loss` (a falling minor chord) | A colony lost, captured or seceded                       |
| `success` (a bright arpeggio)  | A colony founded or captured, a battle won               |
| `research` (a shimmer)         | A tech researched                                        |
| `news` (a soft chime)          | Random events, merchants, offers, intel gained           |
| `spy` (a muted blip)           | Agents strike or are caught, missions                    |
| `megaproject` (a deep swell)   | A megaproject started, nearly done, finished or taken    |

The table lives in `gameSounds.ts`, next to the log keys, with a test that every key in it
exists in `en-us.json`.

### Orders

| Sound                       | When                                                                            |
| --------------------------- | ------------------------------------------------------------------------------- |
| `engage` (an engine whoosh) | The player sends fleets (once per order, whatever the number of fleets)         |
| `arrive` (a soft low tone)  | One of the player's fleets stops at the end of its route, at most once a second |
| `build`                     | A ship is queued, a megaproject started                                         |
| `rush`                      | A rush is bought                                                                |
| `invade`                    | Troops are sent down                                                            |
| `nuke`, `shatter`, `bomberBlast` | Since: an atomic bomb, a Planet Cracker, a Suicide Bomber going off, each with its effect on the map (was one `superweapon` sound) |

### 2D battles

The fleet and ground battle views compare `battle.shots`, `battle.destroyed` and `battle.blasts`
with the last frame and play:

| Sound                         | When                                                 |
| ----------------------------- | ---------------------------------------------------- |
| `laserLight` / `laserHeavy`   | A ship fires; pitch and length by ship size          |
| `hitLight` / `hitHeavy`       | The beam (or a tank shell) strikes, at the target    |
| `cannon`                      | A tank fires                                         |
| `rifle`                       | Militia fire                                         |
| `explosion`                   | A ship or tank is destroyed, bigger for bigger ships |
| `victory` / `defeat`          | The battle ends                                      |

Beams are FM zaps over a crack of noise, saturated, with a reverb tail; hits are a crunch, a
thump and a ring of hull metal; explosions add debris crackle (and a reactor whine for big ships).
Battles fire many shots per second, so each shot sound has a cooldown of about 60 ms and at most
4 play at once; the rest are skipped. Sounds are panned left or right by where the shooter is
on the battlefield, hits by where the target is. Pausing the battle stops new sounds.

**Simulated battles** make no shot sounds: only `alert` when one starts and the
`success` / `loss` of the result.

**Tests:** `eventSounds` (which entries make which sound, one per kind, only the player's), and
the shot throttle.

## Stage 3: music (built)

Built as planned, except the optional **mood**: Expanse doesn't change with wars or sieges. The
compositions are in `compose.ts` (pure, tested), the instruments and the scheduler in `music.ts`.

### Generative music (`src/audio/music.ts`)

The music is composed by code as it plays: a scheduler looks about 200 ms ahead and queues notes
on the `AudioContext` clock, so timing stays steady whatever the frame rate. Each piece is a set
of layers (a drone, pads, a slow melody, an arpeggio, percussion), each with its own instruments
(detuned oscillators through filters and a shared reverb made in code) and a seeded random
choice of notes from the piece's scale. So it never repeats exactly, but always sounds like
itself.

| Piece                    | Where                       | Character                                                                                   |
| ------------------------ | --------------------------- | ------------------------------------------------------------------------------------------- |
| **Title**                | Start screen                | Wide and hopeful: a rising melody over slow pads, in a major mode (Lydian), ~70 BPM         |
| **Expanse**              | Galaxy map                  | Somber and spacious: a drone, minor pads (Aeolian), a sparse melody, long silences, ~55 BPM |
| **Battle**               | 2D fleet and ground battles | The same key as Expanse, but with a pulsing bass, an ostinato arpeggio and drums, ~110 BPM  |
| **Victory** / **Defeat** | End screen                  | A short cue, then silence                                                                   |

- **Changing pieces:** a crossfade of 2–3 seconds. Expanse and Battle share a key and a tempo
  ratio (2:1), so going into battle sounds like the same music becoming tense.
- **Mood (optional):** Expanse could darken a little while the player is at war or a colony is
  besieged (a lower pad, a slow heartbeat). Only if it sounds good; it can be dropped.
- **Paused game:** the music goes on, since pausing is part of playing.
- **Which piece plays** is decided by the screen: the start screen, the game, a 2D battle view
  open, or the end screen (`pieceFor` in `src/audio/useAudio.ts`, used once in `App`).

**Tests:** the scheduler (notes are queued ahead and never twice), piece selection by screen,
and that the same seed gives the same notes.

## Files

| File                                                                                                             | Stage | Change                                 |
| ---------------------------------------------------------------------------------------------------------------- | ----- | -------------------------------------- |
| `src/audio/engine.ts`, `sounds.ts` (new)                                                                         | 1     | The engine and the sound recipes       |
| `src/settings.ts`, `OptionsDialog.tsx`, `ui/Slider.tsx` (new), `TopBar.tsx`, `StartScreen.tsx`, `GameScreen.tsx` | 1     | Options, mute button, M key            |
| `App.tsx`                                                                                                        | 1, 3  | The click listener, and the music      |
| `src/audio/gameSounds.ts` (new), `store/gameStore.ts`                                                            | 2     | Event and order sounds                 |
| `battle/TacticalBattleView.tsx`, `battle/GroundBattleView.tsx`                                                   | 2     | Battle sounds                          |
| `src/audio/compose.ts`, `music.ts`, `useAudio.ts` (new)                                                          | 3     | The music                              |
| `AGENTS.md`, `en-us.json`, How to play (Controls)                                                                | 1–3   | The rules, the option texts, the M key |

## Scripts and tools

- **The sound gallery** (built; since then the Sounds tab of the dev gallery, `npm run dev:pages`, beside the ships): a page, live, that plays every sound
  and piece of music with the game's own code, with the volumes and battle demos that fire many
  sounds at once to hear the limits. Save a recipe and the page reloads by itself.
