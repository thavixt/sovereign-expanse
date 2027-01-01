// Messages between host and guests (docs/MULTIPLAYER.md, "Protocol"). Pure. Everything that arrives
// over the network is untrusted: parse it here before use.
import { isGameState, SAVE_VERSION } from '../game/save'
import { EMPIRE_COLORS } from '../game/data/empires'
import { SPECIES_IDS, type SpeciesId } from '../game/data/species'
import { DIFFICULTIES, GALAXY_SIZES, type Command, type Difficulty, type EmpireId, type GalaxySize, type GameMessage, type GameSpeed, type GameState } from '../game/types'

/** Bump whenever a message's shape changes, like SAVE_VERSION for saves. */
export const PROTOCOL_VERSION = 6 // 6: the Grav Transport; 5: the buildTurret command; 4: the setTaxRate command; 3: LobbyOptions.dominance; 2: LobbyOptions.freeFlight

/** Longest name a guest can choose. */
export const MAX_NAME_LENGTH = 24

/** An online game runs at one of these, fixed in the lobby. */
export type OnlineSpeed = Exclude<GameSpeed, 0>
export const ONLINE_SPEEDS: readonly OnlineSpeed[] = [1, 2, 4]

/** Who plays a seat (one per empire, in `empireOrder`). */
export type SeatKind = 'host' | 'guest' | 'ai' | 'open'

/**
 * A seat as everyone sees it. `empire`: null before the game starts. In the lobby a human's seat has
 * its `color` and `species`, an AI's its `difficulty`.
 */
export type Seat = {
  kind: SeatKind
  name: string
  connected: boolean
  empire: EmpireId | null
  color?: number
  species?: SpeciesId
  difficulty?: Difficulty
}

/** The galaxy and speed of the game being set up, as the host chose them in the lobby. */
export type LobbyOptions = {
  galaxySize: GalaxySize
  seed: string
  randomEvents: boolean
  diplomacy: boolean
  megaprojects: boolean
  dominance: boolean
  freeFlight: boolean
  speed: OnlineSpeed
}

/** What a human picks for their own empire in the lobby. */
export type LobbyChoice = { name: string; color: number; species: SpeciesId }

export type RefuseReason = 'full' | 'started' | 'version' | 'kicked'
export type PauseReason = 'player' | 'disconnected' | 'battle'
/** A pause as the host tells it: the tick time stands still at, who paused it (null: the host, for a disconnect), why, who is ready. */
export type PausedInfo = { tick: number; by: number | null; reason: PauseReason; ready: number[] }

/** A command the host applied, with the seat that gave it. */
export type FrameCommand = { command: Command; from: number }

/** Apply these commands, in order, then step to `tick` (the tick before it + 1). */
export type Frame = { t: 'frame'; tick: number; commands: FrameCommand[] }

export type GuestMessage =
  | { t: 'hello'; protocol: number; saveVersion: number; name: string }
  /** In the lobby: our empire's name, colour (one no other seat has) and species. */
  | ({ t: 'lobbyChoice' } & LobbyChoice)
  /** For tick `at` (the sender's tick + ORDER_DELAY); `id` counts this device's orders, for `rejected`. */
  | { t: 'order'; command: Command; at: number; id: number }
  /** Pause; while paused, takes back a ready vote. */
  | { t: 'pause' }
  | { t: 'ready'; ready: boolean }
  /** The state's hash at the start of a game day (lockstep.ts), to catch desyncs. */
  | { t: 'hash'; tick: number; hash: string }
  /** A frame went missing: send a snapshot. */
  | { t: 'resync' }
  | { t: 'bye' }

export type HostMessage =
  /** Before the game: the line-up, which seat is yours, and the galaxy and speed chosen. */
  | { t: 'lobby'; seats: Seat[]; you: number; options: LobbyOptions }
  /**
   * The game starts, or you join it under way: the state, the speed, your seat, and the pause if time stands
   * still (in here, not a message of its own: a big message arrives in chunks, and a small one sent after it
   * can overtake it).
   */
  | { t: 'start'; state: GameState; speed: OnlineSpeed; seats: Seat[]; you: number; paused?: PausedInfo }
  | Frame
  /** Your game is out of step (or you asked): replace it with this one. */
  | { t: 'snapshot'; state: GameState; reason: 'desync' | 'resync' }
  /** Time stands still at `tick`. `by`: the seat that paused (null: the host, for a disconnect). `ready`: the seats ready to go on. */
  | { t: 'paused'; tick: number; by: number | null; reason: PauseReason; ready: number[] }
  /** Everyone is ready: frames start again in `inMs` (a countdown; the devices' clocks differ, so no time of day). */
  | { t: 'resuming'; inMs: number }
  | { t: 'seats'; seats: Seat[] }
  /** Your order `id` was refused (when it arrived, or at its tick). */
  | { t: 'rejected'; id: number; error: GameMessage }
  | { t: 'refused'; reason: RefuseReason }
  /** The host ended the session. */
  | { t: 'closed' }

/** What every hello carries: guests and host must run the same protocol and game data. */
export const HELLO = { protocol: PROTOCOL_VERSION, saveVersion: SAVE_VERSION } as const

/** Every command type, so a command from the network can be checked (a compile-time check below keeps it complete). */
export const COMMAND_TYPES = [
  'build', 'cancelConstruction', 'rush', 'demolish', 'buildShip', 'cancelShip', 'setRepeatShip', 'setRallyPoint', 'moveFleet',
  'stopFleet', 'setPatrol', 'setGuard', 'colonise', 'invade', 'resolveInvasion', 'bombard', 'firePlanetLaser', 'dropAtomicBomb',
  'setResearch', 'queueResearch', 'unqueueResearch', 'resolveBattle', 'splitFleet', 'mergeFleets', 'disbandShips', 'acceptOffer',
  'declineOffer', 'declareWar', 'proposePeace', 'proposeTrade', 'cancelTrade', 'proposeAlliance', 'endAlliance', 'giveCredits',
  'setBuildMode', 'develop', 'setTaxRate', 'buildTurret', 'renameEmpire', 'renamePlanet', 'handToAi', 'campaignSignal', 'campaignContinue', 'campaignChoose', 'startMegaproject',
  'focusMegaproject', 'fundNetwork', 'fundCounterIntel', 'spyMission', 'answerProposal',
] as const satisfies readonly Command['type'][]
// A command type missing from the list above fails to compile here.
const everyCommandListed: [Exclude<Command['type'], (typeof COMMAND_TYPES)[number]>] extends [never] ? true : never = true
void everyCommandListed

/**
 * Commands a guest may never send: the host's (handing an empire to the AI), 2D battles' results
 * (battles are simulated online) and the campaign's (no campaign online).
 */
export const HOST_ONLY_COMMANDS: readonly Command['type'][] = ['handToAi', 'resolveBattle', 'resolveInvasion', 'campaignSignal', 'campaignContinue', 'campaignChoose']

// ---- validation

type Obj = Record<string, unknown>
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0
const isString = (v: unknown): v is string => typeof v === 'string'

/** Plain JSON of bounded size and depth: what a command's fields can be. */
function isPlainData(v: unknown, depth = 0): boolean {
  if (depth > 4) return false
  if (v === null || typeof v === 'boolean' || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) return true
  if (Array.isArray(v)) return v.length <= 1000 && v.every((x) => isPlainData(x, depth + 1))
  return isObject(v) && Object.keys(v).length <= 1000 && Object.values(v).every((x) => isPlainData(x, depth + 1))
}

/**
 * The shape of a command: a known type, an empire, plain data. Whether it is legal is
 * `validateCommand`'s job, at its tick on the host, which also guards against odd field values.
 */
export function isCommand(v: unknown): v is Command {
  return isObject(v) && (COMMAND_TYPES as readonly unknown[]).includes(v.type) && isString(v.empireId) && isPlainData(v)
}

const SEAT_KINDS: readonly unknown[] = ['host', 'guest', 'ai', 'open'] satisfies SeatKind[]
const REFUSE_REASONS: readonly unknown[] = ['full', 'started', 'version', 'kicked'] satisfies RefuseReason[]
const PAUSE_REASONS: readonly unknown[] = ['player', 'disconnected', 'battle'] satisfies PauseReason[]

const isColor = (v: unknown): v is number => (EMPIRE_COLORS as readonly unknown[]).includes(v)
const isSpecies = (v: unknown): v is SpeciesId => (SPECIES_IDS as readonly unknown[]).includes(v)
const isSeat = (v: unknown) =>
  isObject(v) &&
  SEAT_KINDS.includes(v.kind) &&
  isString(v.name) &&
  typeof v.connected === 'boolean' &&
  (v.empire === null || isString(v.empire)) &&
  (v.color === undefined || isColor(v.color)) &&
  (v.species === undefined || isSpecies(v.species)) &&
  (v.difficulty === undefined || (DIFFICULTIES as readonly unknown[]).includes(v.difficulty))
const isLobbyOptions = (v: unknown): v is LobbyOptions =>
  isObject(v) &&
  (GALAXY_SIZES as readonly unknown[]).includes(v.galaxySize) &&
  isString(v.seed) &&
  v.seed.length <= 40 &&
  typeof v.randomEvents === 'boolean' &&
  typeof v.diplomacy === 'boolean' &&
  typeof v.megaprojects === 'boolean' &&
  typeof v.dominance === 'boolean' &&
  typeof v.freeFlight === 'boolean' &&
  isSpeed(v.speed)
function isSpeed(v: unknown): v is OnlineSpeed {
  return (ONLINE_SPEEDS as readonly unknown[]).includes(v)
}
const isPausedInfo = (v: unknown): v is PausedInfo =>
  isObject(v) && isCount(v.tick) && (v.by === null || isCount(v.by)) && PAUSE_REASONS.includes(v.reason) && Array.isArray(v.ready) && v.ready.every(isCount)
const isSeats = (v: unknown): v is Seat[] => Array.isArray(v) && v.length >= 1 && v.length <= 16 && v.every(isSeat)
const isGameMessage = (v: unknown): v is GameMessage => isObject(v) && isString(v.key) && (v.params === undefined || isObject(v.params))
const isFrameCommand = (v: unknown) => isObject(v) && isCommand(v.command) && isCount(v.from)

/** A guest's message, or null if it is malformed. */
export function parseGuestMessage(data: unknown): GuestMessage | null {
  if (!isObject(data)) return null
  switch (data.t) {
    case 'hello':
      return isCount(data.protocol) && isCount(data.saveVersion) && isString(data.name) ? (data as GuestMessage) : null
    case 'lobbyChoice':
      return isString(data.name) && isColor(data.color) && isSpecies(data.species) ? { t: 'lobbyChoice', name: data.name, color: data.color, species: data.species } : null
    case 'order':
      return isCommand(data.command) && isCount(data.at) && isCount(data.id) ? (data as GuestMessage) : null
    case 'pause':
    case 'resync':
    case 'bye':
      return { t: data.t }
    case 'ready':
      return typeof data.ready === 'boolean' ? { t: 'ready', ready: data.ready } : null
    case 'hash':
      return isCount(data.tick) && isString(data.hash) && data.hash.length <= 16 ? { t: 'hash', tick: data.tick, hash: data.hash } : null
    default:
      return null
  }
}

/** The host's message, or null if it is malformed. */
export function parseHostMessage(data: unknown): HostMessage | null {
  if (!isObject(data)) return null
  switch (data.t) {
    case 'lobby':
      return isSeats(data.seats) && isCount(data.you) && isLobbyOptions(data.options) ? (data as HostMessage) : null
    case 'start':
      return isGameState(data.state) && isSpeed(data.speed) && isSeats(data.seats) && isCount(data.you) && (data.paused === undefined || isPausedInfo(data.paused))
        ? (data as HostMessage)
        : null
    case 'frame':
      return isCount(data.tick) && Array.isArray(data.commands) && data.commands.every(isFrameCommand) ? (data as HostMessage) : null
    case 'snapshot':
      return isGameState(data.state) && (data.reason === 'desync' || data.reason === 'resync') ? (data as HostMessage) : null
    case 'paused':
      return isCount(data.tick) && (data.by === null || isCount(data.by)) && PAUSE_REASONS.includes(data.reason) && Array.isArray(data.ready) && data.ready.every(isCount)
        ? (data as HostMessage)
        : null
    case 'resuming':
      return isCount(data.inMs) ? (data as HostMessage) : null
    case 'seats':
      return isSeats(data.seats) ? (data as HostMessage) : null
    case 'rejected':
      return isCount(data.id) && isGameMessage(data.error) ? (data as HostMessage) : null
    case 'refused':
      return REFUSE_REASONS.includes(data.reason) ? (data as HostMessage) : null
    case 'closed':
      return { t: 'closed' }
    default:
      return null
  }
}

/** A name as a guest typed it, trimmed and cut to MAX_NAME_LENGTH; `fallback` if nothing is left. */
export function cleanName(name: string, fallback: string): string {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)
  return clean || fallback
}
