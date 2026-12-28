// Dev only (dev builds, or VITE_MULTIPLAYER_DEBUG): `window.__online`, a console harness that plays an
// online game over the real network before the lobby and interface exist (docs/MULTIPLAYER.md, plan
// step 3). It hosts or joins a room, starts the game, shows it on the normal game screen (the store's
// speed stays 0, so the game loop never steps it: the session does), gives orders and reports how the
// frames keep up and how big the messages are. `npm run online:proof` drives two browsers with it.
//
// Not the real thing: orders given through the interface still apply locally on a guest (the daily
// hash then catches the desync and a snapshot repairs it). Step 5 connects the store properly.
import { create } from 'zustand'
import { EMPIRE_COLORS } from '../game/data/empires'
import { MAX_TICKS_PER_FRAME, TICKS_PER_SECOND } from '../game/data/time'
import { createGame } from '../game/galaxy/setup'
import type { Command, EmpireId, GalaxySize, GameState } from '../game/types'
import { useGameStore } from '../store/gameStore'
import { createGuestSession, type GuestSession } from './guest'
import { createHostSession, type HostSeat, type HostSession } from './host'
import { stateHash } from './lockstep'
import { useNetLog } from './netLog'
import type { OnlineSpeed } from './protocol'
import { newRoomCode } from './roomCode'
import type { NetEvent, Transport } from './transport'

/** The dev harness's session, for the message inspector. */
export const useDevOnline = create<{ role: 'host' | 'guest' | null; roomCode: string | null; counts: Record<string, TagCount> }>()(() => ({
  role: null,
  roomCode: null,
  counts: {},
}))

/** Messages of one tag, sent and received: how many, how many bytes in all, the biggest. */
export type TagCount = { sent: number; received: number; bytes: number; max: number }

type HostOptions = { speed?: OnlineSpeed; seed?: string; galaxySize?: GalaxySize; guests?: number; rivals?: number; name?: string }

type Report = {
  role: 'host' | 'guest' | null
  roomCode: string | null
  tick: number
  /** Guest: frames received and not applied yet. */
  behind: number
  /** Ticks run (host) or applied (guest) a second, over the last report's interval. */
  ticksPerSecond: number
  hash: string | null
  paused: boolean
  seats: unknown
  host: ReturnType<HostSession['stats']> | null
  desyncs: number
  counts: Record<string, TagCount>
}

let transport: Transport | null = null
let host: HostSession | null = null
let guest: GuestSession | null = null
let timer: ReturnType<typeof setInterval> | null = null
let entered = false
let lastReport = { at: 0, tick: 0 }

const game = () => useGameStore.getState().game

/** Puts a game on screen the first time (paused, centred on our empire), then just swaps it. */
function show(next: GameState, me: EmpireId | null) {
  if (!entered || !game()) {
    entered = true
    useGameStore.getState().continueGame(next)
    if (me) useGameStore.getState().setMe(me)
  } else useGameStore.setState({ game: next })
}

const byteLength = (data: unknown) => {
  try {
    return new TextEncoder().encode(JSON.stringify(data)).length
  } catch {
    return 0
  }
}

/** Counts every message by tag, and logs all but empty frames (10–40 a second) to the inspector. */
function onEvent(event: NetEvent) {
  if (event.kind === 'sent' || event.kind === 'received') {
    const data = event.data as { t?: string; commands?: unknown[] }
    const tag = String(data?.t ?? '?')
    const bytes = byteLength(event.data)
    const counts = { ...useDevOnline.getState().counts }
    const c = counts[tag] ?? { sent: 0, received: 0, bytes: 0, max: 0 }
    counts[tag] = { ...c, [event.kind]: c[event.kind] + 1, bytes: c.bytes + bytes, max: Math.max(c.max, bytes) }
    useDevOnline.setState({ counts })
    if (tag === 'frame' && data.commands?.length === 0) return
  }
  useNetLog.getState().add(event)
}

async function open(roomCode: string): Promise<Transport> {
  const { connect } = await import('./transport')
  return connect(roomCode, onEvent)
}

function stop() {
  if (timer) clearInterval(timer)
  timer = null
}

/** The host's clock: runs as many ticks as real time asks at the game's speed, capped per call. */
function runHost(speed: OnlineSpeed) {
  let last = performance.now()
  let pending = 0
  stop()
  timer = setInterval(() => {
    const now = performance.now()
    pending = Math.min(pending + ((now - last) / 1000) * TICKS_PER_SECOND * speed, MAX_TICKS_PER_FRAME)
    last = now
    const whole = Math.floor(pending)
    // advance(0) still ends a finished countdown; paused, the time owed is dropped.
    if (host!.advance(whole) < whole) pending = 0
    else pending -= whole
  }, 16)
}

/** A guest applies what has come, a few frames' worth at most each time, so a slow device never freezes. */
function runGuest() {
  stop()
  timer = setInterval(() => guest?.pump(MAX_TICKS_PER_FRAME), 16)
}

const api = {
  /** Opens a room and returns its code; seats: the host, `guests` open seats, `rivals` AI empires. */
  async host(options: HostOptions = {}): Promise<string> {
    await api.leave()
    const { speed = 4, guests = 1, rivals = 1, name = 'Host' } = options
    const roomCode = newRoomCode()
    transport = await open(roomCode)
    const seats: HostSeat[] = [{ kind: 'host', name }, ...Array.from({ length: guests }, () => ({ kind: 'open', name: '' }) as HostSeat), ...Array.from({ length: rivals }, () => ({ kind: 'ai', name: 'AI' }) as HostSeat)]
    let hostGame: GameState | null = null
    host = createHostSession({
      transport,
      seats,
      speed,
      getGame: () => hostGame,
      setGame: (g) => {
        hostGame = g
        show(g, g.playerId)
      },
      onDesync: (seat, tick) => console.warn(`[online] desync: seat ${seat} at tick ${tick}`),
      onRejected: (error, command) => console.info('[online] refused', command.type, error.key),
    })
    useDevOnline.setState({ role: 'host', roomCode, counts: {} })
    pendingStart = { ...options, speed, guests, rivals, name }
    console.info(`[online] hosting ${roomCode}: share it, then __online.start() once the guests are in`)
    return roomCode
  },

  /** Host: starts the game with whoever has joined (every open seat must be taken). */
  start(): boolean {
    if (!host || !pendingStart) return false
    const seats = host.seats()
    if (seats.some((s) => s.kind === 'open')) return false
    const humans = seats.filter((s) => s.kind === 'host' || s.kind === 'guest')
    const colors = [EMPIRE_COLORS[5], EMPIRE_COLORS[0], EMPIRE_COLORS[3], EMPIRE_COLORS[2], EMPIRE_COLORS[6]]
    const options = pendingStart
    const g = createGame({
      seed: options.seed ?? `online-${Date.now()}`,
      galaxySize: options.galaxySize ?? 'small',
      rivals: options.rivals!,
      difficulty: 'normal',
      empireName: humans[0].name,
      empireColor: colors[0],
      diplomacy: true,
      randomEvents: true,
      species: 'concord',
      players: humans.map((s, i) => ({ name: s.name, color: colors[i % colors.length], species: (['concord', 'brood', 'lithari', 'tidebound', 'choir'] as const)[i % 5] })),
    })
    host.start(g)
    runHost(options.speed!)
    return true
  },

  /** Joins a room by its code. */
  async join(roomCode: string, name = 'Guest'): Promise<void> {
    await api.leave()
    transport = await open(roomCode)
    guest = createGuestSession({
      transport,
      name,
      getGame: game,
      setGame: (g) => show(g, null),
      // The seat comes with the game (after it is set): command our own empire from then on.
      onChange: (state) => {
        const empire = state.you !== null ? state.seats[state.you]?.empire : null
        if (empire && useGameStore.getState().me !== empire) useGameStore.getState().setMe(empire)
      },
      onRejected: (error, command) => console.info('[online] refused', command?.type, error.key),
    })
    useDevOnline.setState({ role: 'guest', roomCode, counts: {} })
    runGuest()
  },

  /** An order for our empire, through the session (never applied locally). */
  order(command: Command): boolean {
    if (host) {
      host.order(command)
      return true
    }
    return guest?.order(command) ?? false
  },

  /** Our empire (online, the device's seat). */
  me(): EmpireId | null {
    return useGameStore.getState().me
  },

  pause(): void {
    if (host) host.pause()
    else guest?.pause()
  },

  ready(ready = true): void {
    if (host) host.ready(ready)
    else guest?.ready(ready)
  },

  /** Guest: asks the host for the game as it is (to measure a snapshot). */
  resync(): void {
    transport?.send({ t: 'resync' })
  },

  /** How it is going: ticks, how far behind, stats and message sizes by tag. */
  report(): Report {
    const g = game()
    const now = performance.now()
    const tick = g?.tick ?? 0
    const ticksPerSecond = lastReport.at > 0 ? ((tick - lastReport.tick) * 1000) / (now - lastReport.at) : 0
    lastReport = { at: now, tick }
    const pause = host ? host.pauseState() : guest?.state().pause
    return {
      role: useDevOnline.getState().role,
      roomCode: useDevOnline.getState().roomCode,
      tick,
      behind: guest?.behind() ?? 0,
      ticksPerSecond: Math.round(ticksPerSecond * 10) / 10,
      hash: g ? stateHash(g) : null,
      paused: pause?.paused ?? false,
      seats: host ? host.seatInfo() : guest?.state().seats,
      host: host?.stats() ?? null,
      desyncs: guest?.state().desyncs ?? host?.stats().desyncs ?? 0,
      counts: useDevOnline.getState().counts,
    }
  },

  async leave(): Promise<void> {
    stop()
    if (host) await host.close()
    else if (guest) await guest.leave()
    else await transport?.leave()
    host = null
    guest = null
    transport = null
    entered = false
    pendingStart = null
    useDevOnline.setState({ role: null, roomCode: null })
  },
}

let pendingStart: HostOptions | null = null

export type DevOnline = typeof api

declare global {
  interface Window {
    __online?: DevOnline
  }
}

export function installDevOnline(): void {
  window.__online = api
}
