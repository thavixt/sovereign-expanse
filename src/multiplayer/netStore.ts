// The online session (docs/MULTIPLAYER.md): hosting or joining a room, the lobby, and the game once it
// starts. It owns the host or guest session and their clock, and puts the game on screen through the
// game store (`enterOnline`), which then sends the player's orders here. Trystero is loaded only when a
// room is opened (`connector`; tests swap in the memory network with `setConnector`).
import { create } from 'zustand'
import { MAX_TICKS_PER_FRAME, TICKS_PER_SECOND } from '../game/data/time'
import type { Command, Difficulty, GameState } from '../game/types'
import { showNotice, useGameStore, type OnlineGame } from '../store/gameStore'
import { createGuestSession, type GuestSession } from './guest'
import { createHostSession, type HostSession } from './host'
import type { LobbyChoice, LobbyOptions, OnlineSpeed, PauseReason, RefuseReason, Seat } from './protocol'
import { newRoomCode } from './roomCode'
import type { NetEvent, Transport } from './transport'

export type NetStatus =
  | 'idle'
  /** Looking for the host (a guest). */
  | 'connecting'
  | 'lobby'
  | 'playing'
  /** The host disconnected; waiting for it to come back. */
  | 'hostLost'
  | 'refused'
  /** The host ended the session. */
  | 'closed'
  /** No host answered in time: some networks block direct connections. */
  | 'failed'

/** The pause as this device sees it (`resumeAt`: when the countdown ends, on this device's clock). */
export type NetPause = { paused: boolean; tick: number; by: number | null; reason: PauseReason | null; ready: number[]; resumeAt: number | null }

const NOT_PAUSED: NetPause = { paused: false, tick: 0, by: null, reason: null, ready: [], resumeAt: null }

/** A guest waits this long (ms) for the host before giving up. */
export const CONNECT_TIMEOUT_MS = 20_000

export type NetState = {
  role: 'host' | 'guest' | null
  roomCode: string | null
  status: NetStatus
  seats: Seat[]
  /** Our seat. */
  you: number | null
  lobby: LobbyOptions | null
  refused: RefuseReason | null
  /** The game's speed, once it started. */
  speed: OnlineSpeed | null
  pauseState: NetPause
  /** Our empire fell and we chose to keep watching (the map revealed). */
  watching: boolean

  /** Opens a room as its host, our seat from `choice`, the galaxy and speed from `lobby`. */
  host: (choice: LobbyChoice, lobby: Partial<LobbyOptions>, fallbackName?: (seat: number) => string) => Promise<void>
  /** Joins a room by its code; `choice` becomes our seat's name, colour and species once seated. */
  join: (roomCode: string, choice: LobbyChoice) => Promise<void>
  /** Our own name, colour and species in the lobby. */
  choose: (choice: LobbyChoice) => void
  // The host's lobby controls.
  setLobbyOptions: (change: Partial<LobbyOptions>) => boolean
  addAi: (difficulty?: Difficulty) => boolean
  removeSeat: (seat: number) => boolean
  setAiDifficulty: (seat: number, difficulty: Difficulty) => boolean
  kick: (seat: number) => boolean
  /** The host starts the game (at least one guest, no open seat). */
  start: () => boolean
  /** The pause button: pauses, or while paused takes back our ready vote. */
  pause: () => void
  ready: (ready: boolean) => void
  /** The host, paused for two minutes: resumes without the votes still missing. */
  canResumeWithoutThem: () => boolean
  resumeWithoutThem: () => boolean
  /** Our empire fell: keep watching (true) or not yet decided. */
  setWatching: (watching: boolean) => void
  /** Leaves the room (the host closes it for everyone). */
  leave: () => void
}

type Connector = (roomCode: string) => Promise<Transport>

/** Logs every message for the dev inspector (VITE_MULTIPLAYER_DEBUG), all but empty frames. */
async function inspectorLog(): Promise<((event: NetEvent) => void) | undefined> {
  if (!import.meta.env.VITE_MULTIPLAYER_DEBUG) return undefined
  const { useNetLog } = await import('./netLog')
  return (event) => {
    if ((event.kind === 'sent' || event.kind === 'received') && (event.data as { t?: string; commands?: unknown[] })?.commands?.length === 0) return
    useNetLog.getState().add(event)
  }
}

const defaultConnector: Connector = async (roomCode) => {
  const [{ connect }, log] = await Promise.all([import('./transport'), inspectorLog()])
  return connect(roomCode, log)
}

let connector: Connector = defaultConnector
/** Tests: rooms over the memory network instead of Trystero. Null puts the real one back. */
export function setConnector(c: Connector | null): void {
  connector = c ?? defaultConnector
}

// The UI may use Math.random(); the simulation only sees the resulting seed string.
const randomSeed = () => Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')

let transport: Transport | null = null
let hostSession: HostSession | null = null
let guestSession: GuestSession | null = null
let timer: ReturnType<typeof setInterval> | null = null
let connectTimer: ReturnType<typeof setTimeout> | null = null
/** The session's game (the game store shows it once entered). */
let game: GameState | null = null
let entered = false
/** Orders the game store gave by itself: their refusal shows no notice. */
let autoOrders = new WeakSet<Command>()
const refused = (error: Parameters<typeof showNotice>[0], command: Command | null) => {
  if (!command || !autoOrders.has(command)) showNotice(error)
}

const stopTimers = () => {
  if (timer) clearInterval(timer)
  if (connectTimer) clearTimeout(connectTimer)
  timer = null
  connectTimer = null
}

/** Shows a change of the session's game: the first one enters the game screen. */
function showGame(next: GameState, me: string | null, online: OnlineGame) {
  game = next
  if (entered) useGameStore.getState().onlineFrame(next)
  else if (me) {
    entered = true
    useGameStore.getState().enterOnline(next, me as never, online)
  }
}

/** The host's clock: as many ticks as real time asks at the game's speed, capped per call. */
function runHost(session: HostSession, speed: OnlineSpeed) {
  let last = performance.now()
  let pending = 0
  timer = setInterval(() => {
    const now = performance.now()
    pending = Math.min(pending + ((now - last) / 1000) * TICKS_PER_SECOND * speed, MAX_TICKS_PER_FRAME)
    last = now
    const whole = Math.floor(pending)
    // advance(0) still ends a finished countdown; paused, the time owed is dropped.
    if (session.advance(whole) < whole) pending = 0
    else pending -= whole
  }, 16)
}

/** A guest applies what has come, a few frames' worth at most each time, so a slow device never freezes. */
function runGuest(session: GuestSession) {
  timer = setInterval(() => session.pump(MAX_TICKS_PER_FRAME), 16)
}

const NOT_CONNECTED: Pick<NetState, 'role' | 'roomCode' | 'status' | 'seats' | 'you' | 'lobby' | 'refused' | 'speed' | 'pauseState' | 'watching'> = {
  role: null,
  roomCode: null,
  status: 'idle',
  seats: [],
  you: null,
  lobby: null,
  refused: null,
  speed: null,
  pauseState: NOT_PAUSED,
  watching: false,
}

export const useNetStore = create<NetState>()((set, get) => {
  /** Back to no session; the game screen too, if the session's game is on it. */
  const reset = (status: NetStatus = 'idle', keep = false) => {
    stopTimers()
    if (entered && useGameStore.getState().online) useGameStore.setState({ game: null, me: null, online: null })
    hostSession = null
    guestSession = null
    transport = null
    game = null
    entered = false
    autoOrders = new WeakSet()
    set(keep ? { status, pauseState: NOT_PAUSED } : { ...NOT_CONNECTED, status })
  }

  const online = (role: 'host' | 'guest'): OnlineGame => ({
    role,
    order: (command: Command, auto = false) => {
      if (auto) autoOrders.add(command)
      if (role === 'host') hostSession?.order(command)
      else guestSession?.order(command)
    },
    pause: () => get().pause(),
    leave: () => get().leave(),
  })

  return {
    ...NOT_CONNECTED,

    host: async (choice, lobby, fallbackName) => {
      get().leave()
      const roomCode = newRoomCode()
      set({ role: 'host', roomCode, status: 'connecting', refused: null })
      const t = await connector(roomCode)
      if (get().roomCode !== roomCode) return void t.leave()
      transport = t
      const session = createHostSession({
        transport: t,
        seats: [{ kind: 'host', name: choice.name, color: choice.color, species: choice.species }],
        lobby,
        fallbackName,
        getGame: () => game,
        setGame: (g) => showGame(g, g.empireOrder[0], online('host')),
        onRejected: refused,
        onChange: () => {
          const { paused, tick, by, reason, ready, resumeAt } = session.pauseState()
          set({ seats: session.seatInfo(), lobby: session.lobbyOptions(), status: game ? 'playing' : 'lobby', pauseState: { paused, tick, by, reason, ready, resumeAt } })
        },
      })
      hostSession = session
      set({ status: 'lobby', seats: session.seatInfo(), you: 0, lobby: session.lobbyOptions() })
    },

    join: async (roomCode, choice) => {
      get().leave()
      set({ role: 'guest', roomCode, status: 'connecting', refused: null })
      const t = await connector(roomCode)
      if (get().roomCode !== roomCode) return void t.leave()
      transport = t
      let chosen = false
      const session = createGuestSession({
        transport: t,
        name: choice.name,
        getGame: () => game,
        onRejected: refused,
        setGame: (g) => {
          const s = guestSession?.state()
          showGame(g, s && s.you !== null ? (s.seats[s.you]?.empire ?? null) : null, online('guest'))
        },
        onChange: (state) => {
          if (connectTimer && state.status !== 'connecting') {
            clearTimeout(connectTimer)
            connectTimer = null
          }
          // Seated: our dialog's choices become the seat's (the host refuses a colour someone has).
          if (state.status === 'lobby' && !chosen) {
            chosen = true
            session.choose(choice)
          }
          // The seat comes with the game (after it is set): enter it then.
          if (state.status === 'playing' && !entered && game && state.you !== null) showGame(game, state.seats[state.you]?.empire ?? null, online('guest'))
          if (state.status === 'refused' || state.status === 'closed') {
            const status = state.status
            const refused = state.refused
            reset(status, true)
            return set({ refused })
          }
          set({ status: state.status, seats: state.seats, you: state.you, lobby: state.lobby, speed: state.speed, pauseState: state.pause })
        },
      })
      guestSession = session
      runGuest(session)
      connectTimer = setTimeout(() => {
        if (get().status === 'connecting' && get().roomCode === roomCode) reset('failed', true)
      }, CONNECT_TIMEOUT_MS)
    },

    choose: (choice) => {
      if (hostSession) hostSession.choose(choice)
      else guestSession?.choose(choice)
    },

    setLobbyOptions: (change) => hostSession?.setLobbyOptions(change) ?? false,
    addAi: (difficulty) => hostSession?.addAi(difficulty) ?? false,
    removeSeat: (seat) => hostSession?.removeSeat(seat) ?? false,
    setAiDifficulty: (seat, difficulty) => hostSession?.setAiDifficulty(seat, difficulty) ?? false,
    kick: (seat) => hostSession?.kick(seat) ?? false,

    start: () => {
      const session = hostSession
      if (!session || !session.launch(randomSeed())) return false
      runHost(session, session.lobbyOptions().speed)
      set({ status: 'playing', seats: session.seatInfo(), you: 0, speed: session.lobbyOptions().speed })
      return true
    },

    pause: () => {
      if (hostSession) hostSession.pause()
      else guestSession?.pause()
    },
    ready: (ready) => {
      if (hostSession) hostSession.ready(ready)
      else guestSession?.ready(ready)
    },
    canResumeWithoutThem: () => hostSession?.canResumeWithoutThem() ?? false,
    resumeWithoutThem: () => hostSession?.resumeWithoutThem() ?? false,
    setWatching: (watching) => set({ watching }),

    leave: () => {
      if (hostSession) hostSession.close()
      else if (guestSession) guestSession.leave()
      else void transport?.leave()
      reset()
    },
  }
})
