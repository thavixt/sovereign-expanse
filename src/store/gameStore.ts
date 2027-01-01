// The app store: the game in progress, the game speed and UI-only state (selection, open
// panels, camera requests, notices). UI-only state is never saved.
import type { MapMode } from '../render/relationColors'
import { create } from 'zustand'
import { applyCommand, validateCommand } from '../game/commands'
import { describeMessage, gameLog } from '../game/logger'
import { createGame } from '../game/galaxy/setup'
import { isWaiting, stepMany } from '../game/step'
import { isAutosaveDue, loadSettings, markMissionDone, saveGame, saveSettings } from '../persistence'
import { createMission } from '../game/campaign/campaign'
import type { MissionNames } from '../game/campaign/missions'
import { autoInvasions } from '../game/fleets/autoInvade'
import { arrivalMerges, newShipMerges } from '../game/fleets/autoMerge'
import { hopDistances } from '../game/galaxy/graph'
import { coloniesOf, fleetsAt } from '../game/state'
import { ownSelected, refreshSelection, selectionOf, type FleetSelection } from './selection'
import { cycleTarget } from './cycle'
import { knowledgeOf } from '../game/galaxy/visibility'
import { AUTO_PAUSE_EVENTS, AUTO_PAUSE_OPTIONS, type Settings } from '../settings'
import { playOrderSounds } from '../audio/orders'
import type { BuildMode, CampaignSignal, Command, Difficulty, EmpireId, FleetId, GameMessage, GameOptions, GameSpeed, GameState, PlanetId, ShipId, SystemId } from '../game/types'
import { FX_DURATION, FX_OF_LOG } from '../render/superweaponFx'
import { resultFor } from '../game/players'
import { isBase } from '../game/fleets/bases'

/**
 * An online game in progress, set by the net store (src/multiplayer/netStore.ts). Online, nothing is saved
 * to the solo slots, the game loop never steps the game (the session does), and orders go to the session.
 */
export type OnlineGame = {
  role: 'host' | 'guest'
  /** Sends an order for our empire (validated here first, for the notice). `auto`: one the store gives by itself (a refusal shows no notice). */
  order: (command: Command, auto?: boolean) => void
  /** The pause button: pauses, or while paused takes back our ready vote. */
  pause: () => void
  /** Leaves the session (Exit to menu). */
  leave: () => void
}

/** An automatic order (merging, invading, a build mode) isn't sent again within this many ticks: it takes effect after the order delay. */
const AUTO_RESEND_TICKS = 30
/** Automatic orders sent lately, by their JSON, with the tick each was sent at. */
const autoSent = new Map<string, number>()

/** Sends one of the store's own orders online, unless the same one went out lately. */
function sendAuto(online: OnlineGame, command: Command, tick: number): void {
  const key = JSON.stringify(command)
  const at = autoSent.get(key)
  if (at !== undefined && tick - at < AUTO_RESEND_TICKS && tick >= at) return
  autoSent.set(key, tick)
  for (const [k, t] of autoSent) if (tick - t >= AUTO_RESEND_TICKS || t > tick) autoSent.delete(k)
  online.order(command, true)
}

export interface GameStore extends FleetSelection {
  game: GameState | null
  /** The online game this is (null: a solo game or mission). */
  online: OnlineGame | null
  /**
   * The empire this device commands: `game.playerId` offline, the device's seat online (docs/MULTIPLAYER.md).
   * Set with `game`; the interface reads it, never `game.playerId`. Never part of `GameState`, which must be
   * the same on every device.
   */
  me: EmpireId | null
  speed: GameSpeed
  /** The speed Space resumes to. */
  resumeSpeed: Exclude<GameSpeed, 0>
  selectedSystemId: SystemId | null
  /** The planet whose surface view is open. */
  selectedPlanetId: PlanetId | null
  /** The system under the mouse pointer on the map (the F key sends the selected fleet there). */
  hoveredSystemId: SystemId | null
  /** Dev only: draw the whole galaxy, ignoring fog of war. */
  revealMap: boolean
  /** Asks the map to centre on a system; `nonce` makes repeated requests distinct. */
  focusRequest: { systemId: SystemId; nonce: number } | null
  /** A rejected command's reason, shown briefly. */
  notice: { message: GameMessage; nonce: number } | null
  /** The battle report shown in a dialog (BattleReport.id), or null. */
  openReportId: number | null
  /** Whether the event log is expanded (it starts collapsed on narrow screens). */
  eventLogOpen: boolean
  /** How the map colours empires: by owner, or by relation to the player (the minimap's 🤝 button, render/relationColors.ts). */
  mapMode: MapMode
  /** Id of the newest log entry the player has seen; newer ones count as unread while the log is collapsed. */
  logSeenId: number
  /** The victory / defeat screen is showing (it opens when the game ends; "View the galaxy" hides it). */
  endScreenOpen: boolean
  /** The start screen's campaign screen is open. */
  campaignScreenOpen: boolean
  setCampaignScreenOpen: (open: boolean) => void
  /** Starts a campaign mission (`names`: the empires' names in the player's language). */
  startMission: (missionId: string, difficulty: Difficulty, names: MissionNames) => void
  /** The research panel is open. */
  researchOpen: boolean
  /** The diplomacy panel is open. */
  diplomacyOpen: boolean
  /** The list of the player's fleets is shown. */
  fleetListOpen: boolean
  /** The Options dialog is open. */
  optionsOpen: boolean
  /** The dialog renaming the empire is open. */
  renameOpen: boolean
  /** The table of the player's colonies (ColonyOverview) is open. */
  overviewOpen: boolean
  /** A campaign mission's hint is shown with its goal (both goal cards share it). */
  goalHintOpen: boolean
  /** The atomic bomb targeting dialog is open. */
  bombTargetingOpen: boolean
  /** The log entry of the random event shown in its dialog (null: none shown). */
  randomEventId: number | null
  /** A computer rival's offer shown in its dialog (null: none shown). */
  proposalId: number | null
  /** The log entry of a rival's war warning shown in its dialog (null: none shown). */
  warWarningId: number | null
  /** The log entry announcing an empire out of the game (EliminatedDialog), or null. */
  eliminatedId: number | null
  /** The log entry of a dominance countdown starting or nearly over (DominanceDialog), or null. */
  dominanceNoticeId: number | null
  /** The player's new colonies waiting for their build mode to be chosen (in BuildModeDialog), oldest first. */
  buildModeQueue: PlanetId[]
  /** Picking the two systems of a patrol on the map: the fleet, and the first system once picked (null: not picking). */
  patrolPick: { fleetId: FleetId; first: SystemId | null } | null
  /** The player's options (see settings.ts). */
  settings: Settings

  /** Starts a new game (and saves it, replacing any saved game). */
  newGame: (options: GameOptions) => void
  /** Resumes a game loaded from storage (paused). */
  continueGame: (game: GameState) => void
  /** Saves the game and returns to the start screen. */
  quitToMenu: () => void
  setSpeed: (speed: GameSpeed) => void
  togglePause: () => void
  /** Runs `ticks` simulation steps (called by the game loop). */
  advance: (ticks: number) => void
  /**
   * Validates and applies a player command. Commands are applied between frames, so always
   * at a tick boundary. Returns false (and shows the reason) if it was rejected.
   */
  issue: (command: Command) => boolean
  /** The same for several commands: those that are valid are applied. False (with the reason) if none was. */
  issueAll: (commands: readonly Command[]) => boolean
  /** `keepFleet`: keep the player's selected fleet selected (taps on touch screens). */
  selectSystem: (id: SystemId | null, keepFleet?: boolean) => void
  selectFleet: (id: FleetId | null) => void
  /** Adds one of the player's fleets to those selected, or takes it out. */
  toggleFleet: (id: FleetId) => void
  /** Adds the player's fleets among these to those selected. */
  addFleets: (ids: readonly FleetId[]) => void
  /** Sends the player's selected fleets to a system. */
  sendFleets: (to: SystemId) => void
  setHoveredSystem: (id: SystemId | null) => void
  /**
   * The F key: sends the player's selected fleets to the system under the pointer, or else to
   * the system whose panel is open. Does nothing without such a fleet or destination.
   */
  sendSelectedFleet: () => void
  /** The P key: closes the open planet, or opens the planet of the selected system (or fleet). */
  togglePlanet: () => void
  /** Opens a charted system's planet view (a double click on the map): the player's colony there first, else its first planet. */
  openSystem: (id: SystemId) => void
  /** Page Down (1) / Page Up (−1): the next or previous of the player's colonies (or fleets, with one selected; see cycle.ts), centred on the map. */
  cycleSelection: (step: 1 | -1) => void
  openPlanet: (id: PlanetId | null) => void
  focusSystem: (id: SystemId) => void
  toggleRevealMap: () => void
  dismissNotice: () => void
  openReport: (id: number | null) => void
  toggleEventLog: () => void
  setMapMode: (mode: MapMode) => void
  setEndScreenOpen: (open: boolean) => void
  setResearchOpen: (open: boolean) => void
  setDiplomacyOpen: (open: boolean) => void
  setFleetListOpen: (open: boolean) => void
  setOptionsOpen: (open: boolean) => void
  setRenameOpen: (open: boolean) => void
  setOverviewOpen: (open: boolean) => void
  setGoalHintOpen: (open: boolean) => void
  setBombTargetingOpen: (open: boolean) => void
  /** Closes the random event dialog; `resume`: and lets time run again at the last speed. */
  closeRandomEvent: (resume: boolean) => void
  /** Closes the war warning dialog; `resume`: time runs again. */
  closeWarWarning: (resume: boolean) => void
  /** Closes the announcement of an empire out of the game; `resume`: time runs again. */
  closeEliminated: (resume: boolean) => void
  /** Closes the dominance notice; `resume`: time runs again. */
  closeDominanceNotice: (resume: boolean) => void
  /** Closes the offer dialog (the offer stays open in the diplomacy panel); `resume`: time runs again. */
  closeProposal: (resume: boolean) => void
  /** Ends the waiting 2D battle with its result; `withdraw` also sends the player's surviving ships away. */
  resolveBattle: (hulls: Record<ShipId, number>, withdraw: boolean) => void
  /** Ends the waiting ground battle with the troops and defenders left (a retreat leaves both). */
  resolveInvasion: (troopsLeft: number, defendersLeft: number, buildingsLost?: number[], turretsLost?: number[]) => void
  /** Starts picking a patrol for one of the player's fleets on the map (closing what covers the map). */
  startPatrolPick: (fleetId: FleetId) => void
  /** A system clicked while picking a patrol: the first end, or the second (which gives the order). */
  pickPatrolSystem: (systemId: SystemId) => void
  cancelPatrolPick: () => void
  /**
   * The Space key with a panel open: closes the topmost of the menu, the event and offer dialogs
   * (letting time run again), patrol picking and the full-screen panels. False if none was open.
   */
  closeTopPanel: () => boolean
  /**
   * The build mode chosen for the first colony waiting in buildModeQueue; `remember`: for new
   * colonies from now on too. With none left waiting, `resume` lets time run again.
   */
  chooseBuildMode: (mode: BuildMode, remember: boolean, resume: boolean) => void
  /** Changes some options and keeps them (in the browser, not in the game). */
  updateSettings: (change: Partial<Settings>) => void
  /** Commands another human empire of the game from this device (tests and dev tools; online, the seat decides). */
  setMe: (id: EmpireId) => void
  /** Shows an online game (the net store, when it starts or is joined), commanding `me`. */
  enterOnline: (game: GameState, me: EmpireId, online: OnlineGame) => void
  /**
   * The online game moved on (a frame, or a snapshot): what `advance` does after time runs offline, but the
   * store's own orders are sent (not applied) and nothing pauses: dialogs just open.
   */
  onlineFrame: (next: GameState) => void
}

/** The empire this device commands, in components shown only during a game. */
export const useMe = (): EmpireId => useGameStore((s) => s.me!)

/**
 * Online: each order is checked against the game as it is now (for the refusal notice and the order's
 * sound, at once) and sent to the session, which applies it after the order delay; nothing changes here.
 */
function sendOnline(game: GameState, me: EmpireId, commands: readonly Command[], online: OnlineGame): boolean {
  let refused: GameMessage | null = null
  const sent: Command[] = []
  for (const command of commands) {
    // (The rules trust a command's empire; the host refuses another's, so it isn't even sent.)
    const error = command.empireId === me ? validateCommand(game, command) : { key: 'error.notYourEmpire' }
    if (error) refused ??= error
    else {
      online.order(command)
      sent.push(command)
    }
  }
  if (sent.length > 0) playOrderSounds(sent)
  else if (refused) showNotice(refused)
  return sent.length > 0 || refused === null
}

/** A refused order's reason, shown briefly (online, also one the host refused at its tick). */
export function showNotice(message: GameMessage): void {
  useGameStore.setState({ notice: { message, nonce: (useGameStore.getState().notice?.nonce ?? 0) + 1 } })
}

/** The player's nearest colony system other than `from`, by lanes (where withdrawing ships go). */
function retreatTarget(game: GameState, me: EmpireId, from: SystemId): SystemId | null {
  const hops = hopDistances(game.systems, from)
  const options = coloniesOf(game, me)
    .map((p) => p.systemId)
    .filter((id) => id !== from && hops.has(id))
    .sort((a, b) => hops.get(a)! - hops.get(b)! || a.localeCompare(b))
  return options[0] ?? null
}

/** An autosave waits for idle time at most this long (ms). */
const AUTOSAVE_IDLE_TIMEOUT = 2000
let autosavePending = false

/**
 * Autosaves in the browser's idle time (soon after, at the latest), so writing the save
 * doesn't make a frame stutter. It saves the game as it is by then; if the player has
 * left it meanwhile (it was saved on the way out), there is nothing to do.
 */
function scheduleAutosave(): void {
  if (autosavePending) return
  autosavePending = true
  const run = () => {
    autosavePending = false
    const { game, online } = useGameStore.getState()
    if (game && !online) saveGame(game, 'autosave')
  }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: AUTOSAVE_IDLE_TIMEOUT })
  else setTimeout(run, 0)
}

/** True if the player got a log entry between `before` and `after` that pauses the game (see the options). */
export function shouldAutoPause(before: GameState, after: GameState, autoPause: Settings['autoPause'], me: EmpireId): boolean {
  const keys = new Set(AUTO_PAUSE_OPTIONS.filter((option) => autoPause[option]).flatMap((option) => AUTO_PAUSE_EVENTS[option]))
  const lastSeen = before.log.at(-1)?.id ?? -1
  return after.log.some((e) => e.id > lastSeen && e.empireId === me && keys.has(e.message.key))
}

/**
 * The player's colonies that are new between `before` and `after`: build-mode orders for them
 * (the default from the options, for founded and captured colonies alike), or, with the option
 * on "ask", the colonies they founded, to ask about (captured ones stay manual).
 */
export function newColonyModes(before: GameState, after: GameState, setting: Settings['newColonyBuildMode'], me: EmpireId): { orders: Command[]; ask: PlanetId[] } {
  const orders: Command[] = []
  const ask: PlanetId[] = []
  if (before.planets === after.planets) return { orders, ask }
  for (const planet of Object.values(after.planets)) {
    if (planet.colony?.owner !== me) continue
    const was = before.planets[planet.id].colony
    if (was?.owner === me) continue
    if (setting === 'ask') {
      if (!was) ask.push(planet.id)
    } else if (setting !== 'manual') orders.push({ type: 'setBuildMode', empireId: me, planetId: planet.id, mode: setting })
  }
  return { orders, ask }
}

/**
 * Build-mode orders for the colonies `me` starts a game with (the homeworld), from the option for new
 * colonies: none with "ask" or "manual", in a campaign mission (its colonies start manual), or once the
 * game is under way (a continued game keeps what was chosen).
 */
export function startingColonyModes(game: GameState, setting: Settings['newColonyBuildMode'], me: EmpireId): Command[] {
  if (setting === 'ask' || setting === 'manual' || game.campaign || game.tick > 0) return []
  return Object.values(game.planets)
    .filter((planet) => planet.colony?.owner === me && (planet.colony.buildMode ?? 'manual') === 'manual')
    .map((planet) => ({ type: 'setBuildMode', empireId: me, planetId: planet.id, mode: setting }))
}

/** Id of the player's newest log entry (-1 if none). */
function latestPlayerLogId(game: GameState | null, me: EmpireId | null): number {
  if (!game) return -1
  for (let i = game.log.length - 1; i >= 0; i--) if (game.log[i].empireId === me) return game.log[i].id
  return -1
}

/** Id of the player's newest log entry with this key added between `before` and `after` (null if none). */
export function newPlayerEntry(before: GameState, after: GameState, key: string, me: EmpireId): number | null {
  const lastSeen = before.log.at(-1)?.id ?? -1
  for (let i = after.log.length - 1; i >= 0 && after.log[i].id > lastSeen; i--) {
    const entry = after.log[i]
    if (entry.empireId === me && entry.message.key === key) return entry.id
  }
  return null
}

/**
 * Id of the player's newest entry between `before` and `after` announcing another empire out of the game (null if none,
 * or if the game is over: the end screen tells it then, as it does the player's own defeat).
 */
export function newElimination(before: GameState, after: GameState, me: EmpireId): number | null {
  if (after.outcome) return null
  const lastSeen = before.log.at(-1)?.id ?? -1
  for (let i = after.log.length - 1; i >= 0 && after.log[i].id > lastSeen; i--) {
    const entry = after.log[i]
    if (entry.empireId === me && entry.message.key === 'log.empireEliminated' && entry.message.params?.empire !== me) return entry.id
  }
  return null
}

/** Id of the player's newest random event logged between `before` and `after` (null if none). */
export function newRandomEvent(before: GameState, after: GameState, me: EmpireId): number | null {
  const lastSeen = before.log.at(-1)?.id ?? -1
  for (let i = after.log.length - 1; i >= 0 && after.log[i].id > lastSeen; i--) {
    const entry = after.log[i]
    if (entry.empireId === me && entry.message.key.startsWith('log.event.')) return entry.id
  }
  return null
}

/**
 * The orders the store gives by itself for the device's empire after time ran from `before` to `after`:
 * new ships join the last fleet above their planet, fleets that meet merge and fleets with troops enough
 * invade (options), and new colonies get their build mode (or are asked about). Ordinary commands, as if
 * clicked, each worked out from the state the ones before it left and applied through `give`, the one
 * place they take effect: online (docs/MULTIPLAYER.md) they are to be sent like any order instead, never
 * applied on the spot.
 */
export function ownOrders(
  before: GameState,
  after: GameState,
  me: EmpireId,
  settings: Settings,
  give: (state: GameState, command: Command) => GameState = applyCommand,
): { state: GameState; merged: Map<FleetId, FleetId>; ask: PlanetId[] } {
  let next = after
  const merged = new Map<FleetId, FleetId>()
  for (const merge of [...newShipMerges(before, after, me), ...(settings.autoMergeFleets ? arrivalMerges(before, after, me) : [])]) {
    next = give(next, merge)
    if (merge.type === 'mergeFleets') merged.set(merge.otherFleetId, merge.fleetId)
  }
  if (settings.autoInvade) for (const invasion of autoInvasions(next, me, !settings.simulatedGroundBattles)) next = give(next, invasion)
  const modes = newColonyModes(before, next, before.campaign ? 'manual' : settings.newColonyBuildMode, me)
  for (const order of modes.orders) next = give(next, order)
  return { state: next, merged, ask: modes.ask }
}

const gameJustEnded = (before: GameState, after: GameState) => before.outcome === null && after.outcome !== null

/** A campaign story beat has come up to be read (the game pauses for it). */
const storyArrived = (before: GameState, after: GameState) => !before.campaign?.story && !!after.campaign?.story

/** Something the player did in the interface that a campaign goal may be waiting for (nothing outside a mission). */
function signal(name: CampaignSignal): void {
  const { game, me, issue } = useGameStore.getState()
  if (game?.campaign && !game.outcome && me) issue({ type: 'campaignSignal', empireId: me, signal: name })
}

/**
 * When the game ends: stop, drop the save (a finished game isn't kept), show the end screen. If a
 * superweapon ended it, the end screen waits until its blast has played on the map.
 */
function endGame(game: GameState, before: GameState, me: EmpireId): Partial<GameStore> {
  gameLog('info', `Game over: ${resultFor(game, me)} on tick ${game.outcome!.tick}`)
  // (An online game is never in the solo slots: clearing one would drop someone's solo game.)
  if (!useGameStore.getState().online) saveGame(game, 'game over')
  // A campaign mission won opens the next one.
  if (game.campaign && resultFor(game, me) === 'victory') markMissionDone(game.campaign.mission, game.options.difficulty)
  const blasts = game.log.filter((e) => e.id >= before.nextId && e.empireId === me && FX_OF_LOG[e.message.key])
  const wait = Math.max(0, ...blasts.map((e) => FX_DURATION[FX_OF_LOG[e.message.key]] * 1000))
  if (wait > 0) setTimeout(() => useGameStore.getState().game === game && useGameStore.setState({ endScreenOpen: true }), wait)
  return { speed: 0, endScreenOpen: wait === 0, selectedPlanetId: null, openReportId: null, researchOpen: false, diplomacyOpen: false, overviewOpen: false, bombTargetingOpen: false, randomEventId: null, proposalId: null, warWarningId: null, eliminatedId: null, dominanceNoticeId: null }
}

/** Store state for showing `game` from the start (commanding `me`, the player's empire offline): paused, home system selected and centred. */
function openGame(game: GameState, me: EmpireId = game.playerId): Partial<GameStore> {
  const home = game.empires[me].homeSystemId
  return {
    game,
    me,
    speed: 0,
    selectedSystemId: home,
    selectedFleetId: null,
    fleetGroup: [],
    selectedPlanetId: null,
    focusRequest: { systemId: home, nonce: Date.now() },
    notice: null,
    openReportId: null,
    logSeenId: latestPlayerLogId(game, me),
    endScreenOpen: game.outcome !== null,
    researchOpen: false,
    diplomacyOpen: false,
    optionsOpen: false,
    renameOpen: false,
    overviewOpen: false,
    bombTargetingOpen: false,
    randomEventId: null,
    proposalId: null,
    warWarningId: null,
    eliminatedId: null,
    dominanceNoticeId: null,
    buildModeQueue: [],
    patrolPick: null,
  }
}

export const useGameStore = create<GameStore>()((set, get) => ({
  game: null,
  me: null,
  online: null,
  speed: 0,
  resumeSpeed: 1,
  selectedSystemId: null,
  selectedFleetId: null,
  fleetGroup: [],
  selectedPlanetId: null,
  hoveredSystemId: null,
  revealMap: false,
  focusRequest: null,
  notice: null,
  openReportId: null,
  eventLogOpen: false,
  mapMode: 'owners',
  logSeenId: -1,
  endScreenOpen: false,
  campaignScreenOpen: false,
  setCampaignScreenOpen: (open) => set({ campaignScreenOpen: open }),

  startMission: (missionId, difficulty, names) => {
    const game = createMission(missionId, difficulty, names)
    gameLog('info', `Campaign mission "${missionId}" (${difficulty})`)
    saveGame(game, 'new mission')
    set({ ...openGame(game), online: null, campaignScreenOpen: false })
  },
  researchOpen: false,
  diplomacyOpen: false,
  fleetListOpen: false,
  optionsOpen: false,
  renameOpen: false,
  overviewOpen: false,
  goalHintOpen: true,
  bombTargetingOpen: false,
  randomEventId: null,
  proposalId: null,
  warWarningId: null,
  eliminatedId: null,
  dominanceNoticeId: null,
  buildModeQueue: [],
  patrolPick: null,
  settings: loadSettings(),

  newGame: (options) => {
    let game = createGame(options)
    // The homeworld gets the build mode set for new colonies, as every later colony does.
    for (const order of startingColonyModes(game, get().settings.newColonyBuildMode, game.playerId)) game = applyCommand(game, order)
    gameLog('info', `New game, seed "${game.options.seed}"`, game.options)
    // Replaces any earlier saved game right away, so "Continue" always means this one.
    saveGame(game, 'new game')
    set({ ...openGame(game), online: null })
  },

  continueGame: (game) => {
    gameLog('info', `Continuing saved game, seed "${game.options.seed}"`)
    set({ ...openGame(game), online: null })
  },

  quitToMenu: () => {
    const { game, online } = get()
    if (online) online.leave()
    else if (game) saveGame(game, 'quit to menu')
    set({
      game: null,
      me: null,
      online: null,
      speed: 0,
      selectedSystemId: null,
      selectedFleetId: null,
      fleetGroup: [],
      selectedPlanetId: null,
      focusRequest: null,
      notice: null,
      openReportId: null,
      endScreenOpen: false,
      researchOpen: false,
      diplomacyOpen: false,
      optionsOpen: false,
      bombTargetingOpen: false,
      randomEventId: null,
      proposalId: null,
      warWarningId: null,
    eliminatedId: null,
    dominanceNoticeId: null,
      buildModeQueue: [],
      patrolPick: null,
    })
  },

  setSpeed: (speed) => {
    // Online the speed is the lobby's and time is the session's: 0 (the pause key) pauses, as Space does.
    const { online } = get()
    if (online) return speed === 0 ? online.pause() : undefined
    set(speed === 0 ? { speed } : { speed, resumeSpeed: speed })
    if (speed > 0) signal('timeRunning')
  },

  togglePause: () => {
    const { online } = get()
    if (online) return online.pause()
    const { speed, resumeSpeed } = get()
    set({ speed: speed === 0 ? resumeSpeed : 0 })
    if (speed === 0) signal('timeRunning')
  },

  advance: (ticks) => {
    const { game, me, settings, patrolPick, online } = get()
    // Time stands still while a 2D battle waits for the player; online, the session steps the game.
    if (!game || !me || online || ticks <= 0 || isWaiting(game)) return
    const stepped = stepMany(game, ticks, undefined, settings.simulatedFleetBattles ? null : me, settings.simulatedGroundBattles ? null : me, settings.tacticalMinShips)
    const { state: next, merged, ask } = ownOrders(game, stepped, me, settings)
    if (isAutosaveDue(game, next, settings.autosaveDays)) scheduleAutosave()
    const pause = shouldAutoPause(game, next, settings.autoPause, me)
    // Atomic Bomb research done: pick a target right away.
    const bombsArrived = next.empires[me].atomicBombs > game.empires[me].atomicBombs
    // (An option) a random event pauses the game and opens its dialog.
    const randomEvent = settings.autoPause.randomEvent ? newRandomEvent(game, next, me) : null
    // (An option) a rival's warning of war pauses the game and opens its dialog.
    const warWarning = settings.autoPause.consideringWar ? (newPlayerEntry(game, next, 'log.consideringWar', me) ?? newPlayerEntry(game, next, 'log.allianceEnding', me)) : null
    // (An option) an empire out of the game pauses it and opens its announcement.
    const eliminated = settings.autoPause.empireEliminated ? newElimination(game, next, me) : null
    // (An option) a dominance countdown starting or nearly over pauses it and opens its notice.
    const dominance = settings.autoPause.dominance ? (newPlayerEntry(game, next, 'log.dominanceNear', me) ?? newPlayerEntry(game, next, 'log.dominanceStarted', me)) : null
    // (An option) a rival's offer pauses the game and opens its dialog.
    const proposal = settings.autoPause.proposal ? next.proposals.find((p) => p.to === me && !game.proposals.some((q) => q.id === p.id)) : undefined
    // Selected fleets can disappear (colony ship used up, destroyed in battle).
    set({
      game: next,
      ...(pause || isWaiting(next) || ask.length > 0 || storyArrived(game, next) ? { speed: 0 } : {}),
      ...(ask.length > 0 ? { buildModeQueue: [...get().buildModeQueue, ...ask] } : {}),
      ...(bombsArrived ? { bombTargetingOpen: true, researchOpen: false } : {}),
      ...(randomEvent !== null ? { randomEventId: randomEvent } : {}),
      ...(warWarning !== null ? { warWarningId: warWarning } : {}),
      ...(eliminated !== null ? { eliminatedId: eliminated } : {}),
      ...(dominance !== null ? { dominanceNoticeId: dominance } : {}),
      ...(proposal ? { proposalId: proposal.id } : {}),
      ...(gameJustEnded(game, next) ? endGame(next, game, me) : {}),
      ...refreshSelection(get(), next, merged),
      // So can the fleet a patrol is being picked for (or it is merged away).
      ...(patrolPick && !next.fleets[patrolPick.fleetId] ? { patrolPick: null } : {}),
    })
  },

  issue: (command) => get().issueAll([command]),

  issueAll: (commands) => {
    const { game, me, online } = get()
    if (!game || !me) return false
    if (online) return sendOnline(game, me, commands, online)
    let next = game
    let refused: GameMessage | null = null
    const merged = new Map<FleetId, FleetId>()
    const applied: Command[] = []
    for (const command of commands) {
      const error = validateCommand(next, command)
      if (error) {
        gameLog('debug', `Rejected ${command.type}: ${describeMessage(error)}`, command)
        refused ??= error
        continue
      }
      next = applyCommand(next, command)
      applied.push(command)
      if (command.type === 'mergeFleets') merged.set(command.otherFleetId, command.fleetId)
    }
    if (next === game) {
      if (refused) set({ notice: { message: refused, nonce: (get().notice?.nonce ?? 0) + 1 } })
      return refused === null
    }
    playOrderSounds(applied)
    // A colony just founded (or taken) gets its build mode, or is asked about.
    const modes = newColonyModes(game, next, game.campaign ? 'manual' : get().settings.newColonyBuildMode, me)
    for (const order of modes.orders) next = applyCommand(next, order)
    // An order that put an empire out of the game (an invasion, a bomb): its announcement, pausing (an option).
    const eliminated = get().settings.autoPause.empireEliminated ? newElimination(game, next, me) : null
    set({
      game: next,
      ...(eliminated !== null ? { eliminatedId: eliminated, speed: 0 } : {}),
      ...(modes.ask.length > 0 ? { speed: 0, buildModeQueue: [...get().buildModeQueue, ...modes.ask] } : {}),
      ...(storyArrived(game, next) ? { speed: 0 } : {}),
      ...(gameJustEnded(game, next) ? endGame(next, game, me) : {}),
      ...refreshSelection(get(), next, merged),
    })
    return true
  },

  selectSystem: (id, keepFleet = false) => {
    const { game } = get()
    const keep = keepFleet && game && ownSelected(game, get(), get().me).length > 0
    set({ selectedSystemId: id, selectedPlanetId: null, ...(keep ? {} : selectionOf([])) })
  },

  selectFleet: (id) => set(selectionOf(id ? [id] : [])),

  toggleFleet: (id) => {
    const { game, me } = get()
    if (!game || !me || game.fleets[id]?.owner !== me) return
    const ids = ownSelected(game, get(), get().me).map((f) => f.id)
    set(selectionOf(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
  },

  addFleets: (ids) => {
    const { game, me } = get()
    if (!game) return
    const own = ids.filter((id) => game.fleets[id]?.owner === me)
    if (own.length > 0) set(selectionOf([...ownSelected(game, get(), get().me).map((f) => f.id), ...own]))
  },

  sendFleets: (to) => {
    const { game, me, issueAll } = get()
    if (!game || !me) return
    issueAll(ownSelected(game, get(), get().me).map((f) => ({ type: 'moveFleet', empireId: me, fleetId: f.id, to })))
  },

  openPlanet: (id) => {
    set({ selectedPlanetId: id })
    if (id) signal('planetOpened')
  },

  setHoveredSystem: (id) => {
    if (get().hoveredSystemId !== id) set({ hoveredSystemId: id })
  },

  sendSelectedFleet: () => {
    const { game, me, hoveredSystemId, selectedSystemId, issueAll } = get()
    const to = hoveredSystemId ?? selectedSystemId
    if (!game || !me || !to) return
    // Those already there or on their way have nothing to do.
    const fleets = ownSelected(game, get(), get().me).filter((f) => (f.path.at(-1) ?? f.systemId) !== to)
    issueAll(fleets.map((f) => ({ type: 'moveFleet', empireId: me, fleetId: f.id, to })))
  },

  openSystem: (id) => {
    const { game, me, revealMap, patrolPick, openPlanet } = get()
    if (!game || !me || patrolPick) return
    if (!revealMap && knowledgeOf(game.empires[me], id) === 'unknown') return
    const planets = game.systems[id].planetIds
    const planetId = planets.find((p) => game.planets[p].colony?.owner === me) ?? planets[0]
    if (!planetId) return
    set({ selectedSystemId: id })
    openPlanet(planetId)
  },

  togglePlanet: () => {
    const { game, me, selectedPlanetId, selectedSystemId, selectedFleetId, revealMap } = get()
    if (selectedPlanetId) return set({ selectedPlanetId: null })
    const fleet = game && selectedFleetId ? game.fleets[selectedFleetId] : undefined
    const systemId = selectedSystemId ?? fleet?.systemId
    if (!game || !me || !systemId) return
    // As in the system panel: an uncharted system's planet isn't known yet.
    if (!revealMap && knowledgeOf(game.empires[me], systemId) === 'unknown') return
    const planetId = game.systems[systemId].planetIds[0]
    if (planetId) set({ selectedPlanetId: planetId })
  },

  cycleSelection: (step) => {
    const { game, focusSystem } = get()
    const target = game && get().me && cycleTarget(game, get().me!, get(), step)
    if (!target) return
    if (target.kind === 'fleet') {
      const { fleet } = target
      set(selectionOf([fleet.id]))
      // The nearer end of the lane it is on, as in the fleet list.
      focusSystem(fleet.path.length > 0 && fleet.progress >= 0.5 ? fleet.path[0] : fleet.systemId)
    } else {
      const { planet, openPlanet } = target
      set({ selectedSystemId: planet.systemId, selectedPlanetId: openPlanet ? planet.id : null, ...selectionOf([]) })
      focusSystem(planet.systemId)
    }
  },

  focusSystem: (id) => set({ focusRequest: { systemId: id, nonce: (get().focusRequest?.nonce ?? 0) + 1 } }),

  toggleRevealMap: () => set({ revealMap: !get().revealMap }),

  dismissNotice: () => set({ notice: null }),

  openReport: (id) => set({ openReportId: id }),

  // Opening or closing the log marks everything in it as seen.
  setMapMode: (mapMode) => set({ mapMode }),
  toggleEventLog: () => set({ eventLogOpen: !get().eventLogOpen, logSeenId: latestPlayerLogId(get().game, get().me) }),

  setEndScreenOpen: (open) => set({ endScreenOpen: open }),

  setResearchOpen: (open) => set({ researchOpen: open }),
  // Diplomacy and the fleet list share a place on wide screens: one of them at a time (everywhere, for one behaviour).
  setDiplomacyOpen: (open) => {
    set(open ? { diplomacyOpen: true, fleetListOpen: false } : { diplomacyOpen: false })
    if (open) signal('diplomacyOpened')
  },

  setFleetListOpen: (open) => set(open ? { fleetListOpen: true, diplomacyOpen: false } : { fleetListOpen: false }),
  setOptionsOpen: (open) => set({ optionsOpen: open }),
  // (Never in a campaign mission: its empire has the story's name.)
  setRenameOpen: (open) => set({ renameOpen: open && !get().game?.campaign }),
  setOverviewOpen: (open) => set({ overviewOpen: open }),
  setGoalHintOpen: (open) => set({ goalHintOpen: open }),
  setBombTargetingOpen: (open) => set({ bombTargetingOpen: open }),
  closeProposal: (resume) => {
    const { game, resumeSpeed } = get()
    const canRun = resume && game !== null && !game.outcome && !isWaiting(game) && !get().online
    set({ proposalId: null, ...(canRun ? { speed: resumeSpeed } : {}) })
  },
  closeWarWarning: (resume) => {
    const { game, resumeSpeed } = get()
    const canRun = resume && game !== null && !game.outcome && !isWaiting(game) && !get().online
    set({ warWarningId: null, ...(canRun ? { speed: resumeSpeed } : {}) })
  },
  closeDominanceNotice: (resume) => {
    const { game, resumeSpeed } = get()
    const canRun = resume && game !== null && !game.outcome && !isWaiting(game) && !get().online
    set({ dominanceNoticeId: null, ...(canRun ? { speed: resumeSpeed } : {}) })
  },
  closeEliminated: (resume) => {
    const { game, resumeSpeed } = get()
    const canRun = resume && game !== null && !game.outcome && !isWaiting(game) && !get().online
    set({ eliminatedId: null, ...(canRun ? { speed: resumeSpeed } : {}) })
  },
  closeRandomEvent: (resume) => {
    const { game, resumeSpeed } = get()
    const canRun = resume && game !== null && !game.outcome && !isWaiting(game) && !get().online
    set({ randomEventId: null, ...(canRun ? { speed: resumeSpeed } : {}) })
  },

  resolveBattle: (hulls, withdraw) => {
    const { game, me, issue } = get()
    const systemId = game?.pendingBattles[0]
    if (!game || !me || !systemId) return
    if (!issue({ type: 'resolveBattle', empireId: me, systemId, hulls })) return
    if (!withdraw) return
    // Withdrawing: the surviving ships fall back to the nearest other colony of the player's.
    const after = get().game!
    const retreat = retreatTarget(after, me, systemId)
    if (!retreat) return
    // (Space bases stay: they never leave their planet.)
    for (const fleet of fleetsAt(after, systemId).filter((f) => f.owner === me && !isBase(f))) {
      issue({ type: 'moveFleet', empireId: me, fleetId: fleet.id, to: retreat })
    }
  },

  resolveInvasion: (troopsLeft, defendersLeft, buildingsLost = [], turretsLost = []) => {
    const { game, me, issue } = get()
    const pending = game?.pendingInvasions[0]
    if (!game || !me || !pending) return
    issue({ type: 'resolveInvasion', empireId: me, planetId: pending.planetId, troopsLeft, defendersLeft, buildingsLost, turretsLost })
  },

  startPatrolPick: (fleetId) =>
    set({ patrolPick: { fleetId, first: null }, ...selectionOf([fleetId]), selectedPlanetId: null, openReportId: null, researchOpen: false, diplomacyOpen: false }),

  pickPatrolSystem: (systemId) => {
    const { game, me, patrolPick, issue } = get()
    if (!game || !me || !patrolPick) return
    if (patrolPick.first === null || patrolPick.first === systemId) return set({ patrolPick: { ...patrolPick, first: systemId } })
    if (issue({ type: 'setPatrol', empireId: me, fleetId: patrolPick.fleetId, systems: [patrolPick.first, systemId] })) set({ patrolPick: null })
  },

  cancelPatrolPick: () => set({ patrolPick: null }),

  chooseBuildMode: (mode, remember, resume) => {
    const { game, me, buildModeQueue, resumeSpeed, issue, updateSettings } = get()
    const [planetId, ...rest] = buildModeQueue
    if (!game || !me || !planetId) return
    // Manual is what a colony starts with; a colony lost meanwhile can't be given orders.
    if (mode !== 'manual' && game.planets[planetId].colony?.owner === me) issue({ type: 'setBuildMode', empireId: me, planetId, mode })
    if (remember) updateSettings({ newColonyBuildMode: mode })
    const after = get().game!
    const canRun = resume && rest.length === 0 && !after.outcome && !isWaiting(after) && !get().online
    set({ buildModeQueue: rest, ...(canRun ? { speed: resumeSpeed } : {}) })
  },

  closeTopPanel: () => {
    const s = get()
    if (s.optionsOpen) s.setOptionsOpen(false)
    else if (s.game?.campaign?.story && s.me) s.issue({ type: 'campaignContinue', empireId: s.me })
    else if (s.buildModeQueue.length > 0) s.chooseBuildMode('manual', false, true)
    else if (s.randomEventId !== null) s.closeRandomEvent(true)
    else if (s.proposalId !== null) s.closeProposal(true)
    else if (s.warWarningId !== null) s.closeWarWarning(true)
    else if (s.eliminatedId !== null) s.closeEliminated(true)
    else if (s.dominanceNoticeId !== null) s.closeDominanceNotice(true)
    else if (s.patrolPick) s.cancelPatrolPick()
    else if (s.bombTargetingOpen) s.setBombTargetingOpen(false)
    else if (s.researchOpen) s.setResearchOpen(false)
    else if (s.diplomacyOpen) s.setDiplomacyOpen(false)
    else if (s.openReportId !== null) s.openReport(null)
    else if (s.selectedPlanetId) s.openPlanet(null)
    else if (s.overviewOpen) s.setOverviewOpen(false)
    else return false
    return true
  },

  updateSettings: (change) => {
    const settings = { ...get().settings, ...change }
    saveSettings(settings)
    set({ settings })
  },

  setMe: (id) => {
    const { game } = get()
    if (!game?.empires[id]?.isPlayer) return
    set({ ...openGame(game, id), speed: get().speed })
  },

  enterOnline: (game, me, online) => {
    gameLog('info', `Online game (${online.role}), seed "${game.options.seed}"`)
    autoSent.clear()
    set({ ...openGame(game, me), online })
    // Our starting colonies get the build mode set for new colonies, sent like any of the store's own orders.
    for (const order of startingColonyModes(game, get().settings.newColonyBuildMode, me)) sendAuto(online, order, game.tick)
  },

  onlineFrame: (next) => {
    const { game, me, online, settings, patrolPick } = get()
    if (!game || !me || !online) return set({ game: next })
    // The store's own orders for our empire, sent like any order (once).
    const { ask } = ownOrders(game, next, me, settings, (state, command) => {
      sendAuto(online, command, next.tick)
      return state
    })
    const bombsArrived = next.empires[me].atomicBombs > game.empires[me].atomicBombs
    const randomEvent = settings.autoPause.randomEvent ? newRandomEvent(game, next, me) : null
    const warWarning = settings.autoPause.consideringWar ? (newPlayerEntry(game, next, 'log.consideringWar', me) ?? newPlayerEntry(game, next, 'log.allianceEnding', me)) : null
    const eliminated = settings.autoPause.empireEliminated ? newElimination(game, next, me) : null
    const dominance = settings.autoPause.dominance ? (newPlayerEntry(game, next, 'log.dominanceNear', me) ?? newPlayerEntry(game, next, 'log.dominanceStarted', me)) : null
    const proposal = settings.autoPause.proposal ? next.proposals.find((p) => p.to === me && !game.proposals.some((q) => q.id === p.id)) : undefined
    set({
      game: next,
      ...(eliminated !== null ? { eliminatedId: eliminated } : {}),
      ...(dominance !== null ? { dominanceNoticeId: dominance } : {}),
      ...(ask.length > 0 ? { buildModeQueue: [...get().buildModeQueue, ...ask] } : {}),
      ...(bombsArrived ? { bombTargetingOpen: true, researchOpen: false } : {}),
      ...(randomEvent !== null ? { randomEventId: randomEvent } : {}),
      ...(warWarning !== null ? { warWarningId: warWarning } : {}),
      ...(proposal ? { proposalId: proposal.id } : {}),
      ...(gameJustEnded(game, next) ? endGame(next, game, me) : {}),
      ...refreshSelection(get(), next),
      ...(patrolPick && !next.fleets[patrolPick.fleetId] ? { patrolPick: null } : {}),
    })
  },
}))
