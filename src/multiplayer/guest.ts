// A guest's side of an online game (docs/MULTIPLAYER.md). The guest never steps on its own: it applies
// the host's frames in order (`pump`, from the game loop, capped so a slow device never freezes), sends
// its orders to the host instead of applying them, votes, and sends its state's hash once a game day.
// No React, no storage: the game lives wherever `getGame` / `setGame` point.
import { TICKS_PER_SECOND } from '../game/data/time'
import type { Command, GameMessage, GameState } from '../game/types'
import { applyFrame, isHashTick, orderDelay, stateHash } from './lockstep'
import { HELLO, parseHostMessage, type Frame, type GuestMessage, type LobbyChoice, type LobbyOptions, type OnlineSpeed, type PauseReason, type RefuseReason, type Seat } from './protocol'
import type { Transport } from './transport'

export type GuestStatus =
  /** Looking for the host. */
  | 'connecting'
  | 'lobby'
  | 'playing'
  /** The host disconnected; waiting for it to come back. */
  | 'hostLost'
  | 'refused'
  /** The host ended the session, or we left. */
  | 'closed'

export type GuestPause = {
  paused: boolean
  tick: number
  by: number | null
  reason: PauseReason | null
  ready: number[]
  /** When the countdown ends, on this device's clock (`now()`). */
  resumeAt: number | null
}

export type GuestState = {
  status: GuestStatus
  /** Our seat (its empire is `seats[you].empire`), once the host has told us. */
  you: number | null
  seats: Seat[]
  /** The lobby's galaxy and speed, as the host set them. */
  lobby: LobbyOptions | null
  speed: OnlineSpeed | null
  pause: GuestPause
  refused: RefuseReason | null
  /** Why the host refused our last refused order. */
  error: GameMessage | null
  /** Snapshots received because our game was out of step. */
  desyncs: number
}

export type GuestSessionOptions = {
  transport: Transport
  name: string
  getGame: () => GameState | null
  setGame: (game: GameState) => void
  now?: () => number
  onChange?: (state: GuestState) => void
  /** One of our orders was refused (`command`: the order, if still remembered). */
  onRejected?: (error: GameMessage, command: Command | null) => void
}

export type GuestSession = {
  state: () => GuestState
  /** Sends an order for our empire, stamped for our tick + ORDER_DELAY. False (nothing sent) outside a game. */
  order: (command: Command) => boolean
  /** In the lobby: our empire's name, colour and species (the host refuses a colour another seat has). */
  choose: (choice: LobbyChoice) => void
  /** The pause button: pauses, or while paused takes back our ready vote. */
  pause: () => void
  ready: (ready: boolean) => void
  /** Applies up to `maxTicks` waiting frames (all by default). Returns the ticks applied. */
  pump: (maxTicks?: number) => number
  /** Frames received and not applied yet. */
  behind: () => number
  /** Says goodbye and leaves the room (done when the promise is). */
  leave: () => Promise<void>
}

const NOT_PAUSED: GuestPause = { paused: false, tick: 0, by: null, reason: null, ready: [], resumeAt: null }

export const INITIAL_GUEST_STATE: GuestState = {
  status: 'connecting',
  you: null,
  seats: [],
  lobby: null,
  speed: null,
  pause: NOT_PAUSED,
  refused: null,
  error: null,
  desyncs: 0,
}

/** Orders remembered for their refusals. */
const ORDERS_KEPT = 200

/** More than this many seconds of frames waiting (a slow device, a hidden tab): the game as it is beats catching up. */
export const CATCH_UP_SECONDS = 10

export function createGuestSession(options: GuestSessionOptions): GuestSession {
  const { transport, name, getGame, setGame } = options
  const now = options.now ?? (() => Date.now())
  let state = INITIAL_GUEST_STATE
  /** The peer that answered our hello. Messages from anyone else are ignored. */
  let hostPeerId: string | null = null
  let frames: Frame[] = []
  /** The tick of the last frame applied (or of the state received). */
  let lastTick = 0
  let awaitingSnapshot = false
  let nextOrderId = 1
  const orders = new Map<number, Command>()

  const update = (patch: Partial<GuestState>) => {
    state = { ...state, ...patch }
    options.onChange?.(state)
  }
  const send = (msg: GuestMessage) => {
    if (hostPeerId) transport.send(msg, hostPeerId)
  }
  const finished = () => state.status === 'refused' || state.status === 'closed'

  /** A new game state from the host: frames up to it are done with. */
  const replaceGame = (game: GameState) => {
    setGame(game)
    lastTick = game.tick
    frames = frames.filter((f) => f.tick > lastTick)
    awaitingSnapshot = false
  }

  // We don't know which peer is the host, so we greet everyone we meet until one answers. Other guests
  // ignore a hello. After a host loss, the returning host is greeted the same way.
  transport.onPeerJoin((peer) => {
    if (hostPeerId === null && !finished()) transport.send({ t: 'hello', ...HELLO, name } satisfies GuestMessage, peer.peerId)
  })

  transport.onPeerLeave((peer) => {
    if (peer.peerId !== hostPeerId) return
    hostPeerId = null
    if (!finished()) update({ status: 'hostLost' })
  })

  transport.onMessage((data, from) => {
    if (finished() || (hostPeerId !== null && from.peerId !== hostPeerId)) return
    const msg = parseHostMessage(data)
    if (!msg) return
    hostPeerId = from.peerId
    switch (msg.t) {
      case 'lobby':
        return update({ status: 'lobby', seats: msg.seats, you: msg.you, lobby: msg.options })
      case 'start':
        frames = []
        replaceGame(msg.state)
        return update({
          status: 'playing',
          seats: msg.seats,
          you: msg.you,
          speed: msg.speed,
          pause: msg.paused ? { paused: true, ...msg.paused, resumeAt: null } : NOT_PAUSED,
          error: null,
        })
      case 'frame':
        if (state.status !== 'playing') return
        frames.push(msg)
        // Frames past the pause tick flow again: whatever paused is over. One from before it can arrive after the
        // pause (a message sent after a big one can overtake it), and ends nothing.
        if (state.pause.paused && msg.tick > state.pause.tick) update({ pause: NOT_PAUSED })
        return
      case 'snapshot':
        replaceGame(msg.state)
        return update({ desyncs: state.desyncs + (msg.reason === 'desync' ? 1 : 0) })
      case 'paused':
        return update({ pause: { paused: true, tick: msg.tick, by: msg.by, reason: msg.reason, ready: msg.ready, resumeAt: null } })
      case 'resuming':
        return update({ pause: { ...state.pause, resumeAt: now() + msg.inMs } })
      case 'seats':
        return update({ seats: msg.seats })
      case 'rejected':
        options.onRejected?.(msg.error, orders.get(msg.id) ?? null)
        return update({ error: msg.error })
      case 'refused':
        hostPeerId = null
        return update({ status: 'refused', refused: msg.reason })
      case 'closed':
        hostPeerId = null
        return update({ status: 'closed' })
    }
  })

  return {
    state: () => state,

    order: (command) => {
      if (state.status !== 'playing' || !hostPeerId || !state.speed || !getGame()) return false
      const id = nextOrderId++
      orders.set(id, command)
      orders.delete(id - ORDERS_KEPT)
      send({ t: 'order', command, at: lastTick + orderDelay(state.speed), id })
      return true
    },

    choose: (choice) => {
      if (state.status === 'lobby') send({ t: 'lobbyChoice', ...choice })
    },

    pause: () => send({ t: 'pause' }),
    ready: (ready) => send({ t: 'ready', ready }),

    pump: (maxTicks = Infinity) => {
      let applied = 0
      // Far behind: ask for the game as it is instead of applying every frame (the snapshot keeps the later ones).
      if (state.speed && !awaitingSnapshot && frames.length > CATCH_UP_SECONDS * TICKS_PER_SECOND * state.speed) {
        awaitingSnapshot = true
        frames = []
        send({ t: 'resync' })
        return 0
      }
      while (frames.length > 0 && applied < maxTicks && !awaitingSnapshot) {
        const frame = frames[0]
        if (frame.tick <= lastTick) {
          frames.shift()
          continue
        }
        const game = getGame()
        if (!game) break
        if (frame.tick !== lastTick + 1) {
          // A frame went missing: ask for the game as it is.
          awaitingSnapshot = true
          send({ t: 'resync' })
          break
        }
        frames.shift()
        const next = applyFrame(game, frame)
        lastTick = frame.tick
        setGame(next)
        applied++
        if (next.tick === frame.tick && isHashTick(frame.tick)) send({ t: 'hash', tick: frame.tick, hash: stateHash(next) })
      }
      return applied
    },

    behind: () => frames.length,

    leave: () => {
      send({ t: 'bye' })
      hostPeerId = null
      update({ status: 'closed' })
      return transport.leave()
    },
  }
}
