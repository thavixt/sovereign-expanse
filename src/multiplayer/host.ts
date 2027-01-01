// The host's side of an online game (docs/MULTIPLAYER.md). The host owns the clock: it steps the game,
// applies every order (its own and guests') at the tick it was stamped for, and sends a frame each
// tick. It also runs the pause and its ready vote, compares guests' daily hashes and sends snapshots.
// No React, no storage: the game lives wherever `getGame` / `setGame` point, so tests can drive this
// with a plain variable, and `now` is injectable for the countdowns. Before the game it runs the lobby:
// the seats (guests as they arrive, AI seats by hand), each human's colour and species, each AI's
// difficulty, and the galaxy and speed; `launch` then creates the game and starts it.
import { applyCommand, validateCommand } from '../game/commands'
import { EMPIRE_COLORS, MAX_RIVALS_BY_SIZE } from '../game/data/empires'
import { SPECIES_IDS, type SpeciesId } from '../game/data/species'
import { createGame } from '../game/galaxy/setup'
import type { Command, Difficulty, GameMessage, GameOptions, GameState } from '../game/types'
import { HASH_DAYS_KEPT, isHashTick, maxOrderAhead, orderDelay, stateHash, stepOnline } from './lockstep'
import {
  cleanName,
  HELLO,
  HOST_ONLY_COMMANDS,
  parseGuestMessage,
  type FrameCommand,
  type HostMessage,
  type LobbyChoice,
  type LobbyOptions,
  type OnlineSpeed,
  type PauseReason,
  type Seat,
} from './protocol'
import type { PeerRef, Transport } from './transport'
import { TICKS_PER_DAY } from '../game/data/time'

/** After everyone is ready, frames start again this long after (ms): a countdown on every device. */
export const RESUME_COUNTDOWN_MS = 3000
/** Paused this long (ms), the host may resume without the votes still missing. */
export const RESUME_WITHOUT_THEM_MS = 120_000

/** What a seat's empire looks like: a human's colour and species, an AI's difficulty (set in the lobby). */
export type SeatLook = { color?: number; species?: SpeciesId; difficulty?: Difficulty }

/**
 * A seat on the host, one per empire in `empireOrder` once the game starts. Guest seats remember the
 * device (`userId`) so it can come back.
 */
export type HostSeat = ({ kind: 'host' | 'ai' | 'open'; name: string } | { kind: 'guest'; name: string; userId: string; peerId: string | null }) & SeatLook

/** A new lobby's galaxy and speed, until the host changes them. */
export const DEFAULT_LOBBY: LobbyOptions = { galaxySize: 'small', seed: '', randomEvents: true, diplomacy: true, megaprojects: true, dominance: true, freeFlight: true, speed: 1 }

/** Empires (seats) a galaxy of this size holds. */
export const maxSeats = (galaxySize: LobbyOptions['galaxySize']): number => MAX_RIVALS_BY_SIZE[galaxySize] + 1

export type PauseState = {
  paused: boolean
  /** The tick time stands still at. */
  tick: number
  /** The seat that paused; null for a pause of the host's own making (a disconnect). */
  by: number | null
  reason: PauseReason | null
  /** Seats ready to go on. */
  ready: number[]
  /** When it paused (`now()`), for Resume without them. */
  since: number | null
  /** When the countdown ends (`now()`), once everyone is ready. */
  resumeAt: number | null
}

/** Counts for the dev inspector. */
export type HostStats = { frames: number; late: number; rejected: number; desyncs: number }

export type HostSessionOptions = {
  transport: Transport
  /** The line-up, seat 0 the host's. Once the game starts, seat i commands `empireOrder[i]`. */
  seats: HostSeat[]
  /** The galaxy and speed to begin with (the lobby can change them until the game starts). */
  lobby?: Partial<LobbyOptions>
  /** The speed, when there is no lobby (tests start a game they made). */
  speed?: OnlineSpeed
  /** The game on the host (null before it starts). */
  getGame: () => GameState | null
  setGame: (game: GameState) => void
  now?: () => number
  /** Seats or the pause changed. */
  onChange?: () => void
  /** One of the host's own orders was refused at its tick. */
  onRejected?: (error: GameMessage, command: Command) => void
  /** A guest's hash didn't match (it gets a snapshot): a bug to find. */
  onDesync?: (seat: number, tick: number) => void
  /** Name for a guest who didn't give one (the interface passes a translated "Player N"). */
  fallbackName?: (seat: number) => string
}

export type HostSession = {
  seats: () => readonly HostSeat[]
  /** The seats as everyone sees them. */
  seatInfo: () => Seat[]
  pauseState: () => PauseState
  stats: () => HostStats
  /** The lobby's galaxy and speed. */
  lobbyOptions: () => LobbyOptions
  /** Lobby only. A smaller galaxy drops AI seats that no longer fit; false if its humans wouldn't fit. */
  setLobbyOptions: (change: Partial<LobbyOptions>) => boolean
  /** Lobby only: the host's own name, colour (none another seat has) and species. */
  choose: (choice: LobbyChoice) => boolean
  /** Lobby only: an AI seat, while the galaxy has room. */
  addAi: (difficulty?: Difficulty) => boolean
  /** Lobby only: an AI or open seat. */
  removeSeat: (seat: number) => boolean
  setAiDifficulty: (seat: number, difficulty: Difficulty) => boolean
  /**
   * Lobby only: with at least one guest and no open seat, puts the humans first (the host, then the guests
   * in the order they came) and the AI after, creates the game from the lobby and starts it. `seed` is used
   * when the lobby's is empty.
   */
  launch: (seed: string) => boolean
  /** Starts a game made elsewhere (its humans must be the host and guest seats, in order) and sends it to every guest. */
  start: (game: GameState) => void
  /**
   * Reopens a saved game (the room again, after the host reloaded): under way at once, the guests' seats
   * waiting for their devices (each gets `start` when it greets us), paused until they are all back.
   */
  resume: (game: GameState) => void
  /** Opens a disconnected guest's seat for another device, who takes over the empire (no ban). */
  release: (seat: number) => boolean
  /** One of the host's own orders, for its own empire: it takes effect after the same delay as a guest's. */
  order: (command: Command) => void
  /** Runs up to `ticks` ticks (from the game loop), unless paused; ends a finished countdown first. Returns the ticks run. */
  advance: (ticks: number) => number
  /** The host's pause button: pauses, or while paused takes back the host's ready vote. */
  pause: () => void
  ready: (ready: boolean) => void
  canResumeWithoutThem: () => boolean
  /** Starts the countdown without the votes still missing (after RESUME_WITHOUT_THEM_MS paused). */
  resumeWithoutThem: () => boolean
  /** A human seat's empire becomes the AI's for good (its player left); the seat stops counting for the vote at once. */
  handToAi: (seat: number, difficulty: Difficulty) => boolean
  /** Removes a guest for good: their device is refused from now on; in the lobby the seat goes, in a game it opens. */
  kick: (seat: number) => boolean
  /** Ends the session: tells the guests and leaves the room (done when the promise is). */
  close: () => Promise<void>
}

type Scheduled = { at: number; command: Command; from: number; id: number | null }

const err = (key: string): GameMessage => ({ key: `error.${key}` })

const NOT_PAUSED: PauseState = { paused: false, tick: 0, by: null, reason: null, ready: [], since: null, resumeAt: null }

export function createHostSession(options: HostSessionOptions): HostSession {
  const { transport, getGame, setGame } = options
  let lobby: LobbyOptions = { ...DEFAULT_LOBBY, ...(options.speed ? { speed: options.speed } : {}), ...options.lobby }
  let speed = lobby.speed
  const now = options.now ?? (() => Date.now())
  const fallbackName = options.fallbackName ?? ((i: number) => `Player ${i + 1}`)
  let seats: HostSeat[] = options.seats.map((s) => ({ ...s }))
  const banned = new Set<string>()
  let started = false
  let schedule: Scheduled[] = []
  let pause: PauseState = NOT_PAUSED
  const hashes = new Map<number, string>()
  const stats: HostStats = { frames: 0, late: 0, rejected: 0, desyncs: 0 }

  const changed = () => options.onChange?.()
  const send = (msg: HostMessage, to?: string) => transport.send(msg, to)
  const guestAt = (peerId: string) => seats.findIndex((s) => s.kind === 'guest' && s.peerId === peerId)
  const replace = (idx: number, seat: HostSeat) => {
    seats = seats.map((s, i) => (i === idx ? seat : s))
  }

  const seatInfo = (): Seat[] => {
    const game = started ? getGame() : null
    return seats.map((s, i) => ({
      kind: s.kind,
      name: s.name,
      connected: s.kind === 'guest' ? s.peerId !== null : s.kind !== 'open',
      empire: game?.empireOrder[i] ?? null,
      ...(s.color !== undefined ? { color: s.color } : {}),
      ...(s.species ? { species: s.species } : {}),
      ...(s.difficulty ? { difficulty: s.difficulty } : {}),
    }))
  }

  /** The seat's empire is a human's still in the game (watchers, the AI's and the fallen don't vote or pause). */
  const inPlay = (idx: number): boolean => {
    const game = getGame()
    const seat = seats[idx]
    if (!game || !started || !seat || (seat.kind !== 'host' && seat.kind !== 'guest')) return false
    const empire = game.empires[game.empireOrder[idx]]
    return !!empire && empire.isPlayer && empire.eliminatedAt === null
  }
  const connected = (idx: number) => seats[idx].kind === 'host' || (seats[idx].kind === 'guest' && (seats[idx] as { peerId: string | null }).peerId !== null)
  const voters = () => seats.map((_, i) => i).filter((i) => inPlay(i) && connected(i))
  /** A human still in the game whose device is gone: the vote waits for them (or the host decides). */
  const missing = () => seats.map((_, i) => i).filter((i) => inPlay(i) && !connected(i))

  /** Tells every connected guest about the seats (the lobby before the game, `seats` during it). */
  const announce = () => {
    const info = seatInfo()
    seats.forEach((seat, idx) => {
      if (seat.kind !== 'guest' || !seat.peerId) return
      send(started ? { t: 'seats', seats: info } : { t: 'lobby', seats: info, you: idx, options: lobby }, seat.peerId)
    })
    changed()
  }

  const pausedMessage = (): HostMessage => ({ t: 'paused', tick: pause.tick, by: pause.by, reason: pause.reason ?? 'player', ready: pause.ready })

  const startPause = (by: number | null, reason: PauseReason) => {
    const game = getGame()!
    pause = { paused: true, tick: game.tick, by, reason, ready: [], since: now(), resumeAt: null }
    send(pausedMessage())
    changed()
  }

  const startCountdown = () => {
    pause = { ...pause, resumeAt: now() + RESUME_COUNTDOWN_MS }
    send({ t: 'resuming', inMs: RESUME_COUNTDOWN_MS })
    changed()
  }

  /** Every connected human in play is ready, and none is missing: the countdown starts. */
  const checkVotes = () => {
    if (!pause.paused || pause.resumeAt !== null) return
    const all = voters()
    if (all.length > 0 && missing().length === 0 && all.every((i) => pause.ready.includes(i))) startCountdown()
  }

  const setReady = (idx: number, ready: boolean) => {
    if (!pause.paused || !inPlay(idx)) return
    const has = pause.ready.includes(idx)
    if (has === ready && (ready || pause.resumeAt === null)) return
    pause = { ...pause, ready: ready ? [...pause.ready, idx] : pause.ready.filter((i) => i !== idx), ...(ready ? {} : { resumeAt: null }) }
    send(pausedMessage())
    changed()
    checkVotes()
  }

  const requestPause = (idx: number) => {
    const game = getGame()
    if (!started || !game || game.outcome || !inPlay(idx)) return
    if (pause.paused) setReady(idx, false)
    else startPause(idx, 'player')
  }

  const rejectOrder = (o: Scheduled, error: GameMessage) => {
    stats.rejected++
    if (o.id === null) return options.onRejected?.(error, o.command)
    const seat = seats[o.from]
    if (seat?.kind === 'guest' && seat.peerId) send({ t: 'rejected', id: o.id, error }, seat.peerId)
  }

  const sendStart = (idx: number) => {
    const seat = seats[idx]
    const game = getGame()
    if (seat.kind !== 'guest' || !seat.peerId || !game) return
    const paused = pause.paused ? { tick: pause.tick, by: pause.by, reason: pause.reason ?? 'player', ready: pause.ready } : undefined
    send({ t: 'start', state: game, speed, seats: seatInfo(), you: idx, ...(paused ? { paused } : {}) }, seat.peerId)
    // A countdown under way goes in a message of its own (after the start, so it may arrive first: harmless, it repeats).
    if (pause.paused && pause.resumeAt !== null) send({ t: 'resuming', inMs: Math.max(0, pause.resumeAt - now()) }, seat.peerId)
  }

  /** A colour no seat but `except` has. */
  const colorFree = (color: number, except: number) => !seats.some((s, i) => i !== except && (s.kind === 'host' || s.kind === 'guest') && s.color === color)
  /** A newcomer's look: the first colour nobody has, and a species no human has yet (while one is left). */
  const newcomerLook = (): SeatLook => {
    const humans = seats.filter((s) => s.kind === 'host' || s.kind === 'guest')
    return {
      color: EMPIRE_COLORS.find((c) => !humans.some((s) => s.color === c)) ?? EMPIRE_COLORS[0],
      species: SPECIES_IDS.find((id) => !humans.some((s) => s.species === id)) ?? SPECIES_IDS[0],
    }
  }

  const onHello = (from: PeerRef, name: string, protocol: number, saveVersion: number) => {
    if (protocol !== HELLO.protocol || saveVersion !== HELLO.saveVersion) return send({ t: 'refused', reason: 'version' }, from.peerId)
    if (banned.has(from.userId)) return send({ t: 'refused', reason: 'kicked' }, from.peerId)
    // A device we know gets its seat back (reload, new connection).
    let idx = seats.findIndex((s) => s.kind === 'guest' && s.userId === from.userId)
    if (idx >= 0) {
      const seat = seats[idx] as Extract<HostSeat, { kind: 'guest' }>
      replace(idx, { ...seat, peerId: from.peerId, name: started ? seat.name : cleanName(name, seat.name) })
    } else {
      idx = seats.findIndex((s) => s.kind === 'open')
      // In the lobby the line-up grows as friends arrive, while the galaxy has room.
      if (idx < 0 && !started && seats.length < maxSeats(lobby.galaxySize)) {
        seats = [...seats, { kind: 'open', name: '' }]
        idx = seats.length - 1
      }
      if (idx < 0) return send({ t: 'refused', reason: started ? 'started' : 'full' }, from.peerId)
      // Once the game is under way the seat's name is its empire's player's; a newcomer takes it over.
      const look = started ? { color: seats[idx].color, species: seats[idx].species } : newcomerLook()
      replace(idx, {
        kind: 'guest',
        name: started ? seats[idx].name || cleanName(name, fallbackName(idx)) : cleanName(name, fallbackName(idx)),
        userId: from.userId,
        peerId: from.peerId,
        ...look,
      })
    }
    announce()
    if (started) {
      sendStart(idx)
      checkVotes()
    }
  }

  const onOrder = (from: PeerRef, command: Command, at: number, id: number) => {
    const idx = guestAt(from.peerId)
    const game = getGame()
    if (idx < 0 || !started || !game) return
    const reject = (error: GameMessage) => {
      stats.rejected++
      send({ t: 'rejected', id, error }, from.peerId)
    }
    if (game.outcome) return reject(err('gameOver'))
    if (HOST_ONLY_COMMANDS.includes(command.type)) return reject(err('notOnline'))
    // A guest commands its own empire only.
    if (command.empireId !== game.empireOrder[idx]) return reject(err('notYourEmpire'))
    if (!inPlay(idx)) return reject(err('eliminated'))
    if (at > game.tick + maxOrderAhead(speed)) return reject(err('badOrder'))
    if (at < game.tick) stats.late++
    // Battles are simulated online: no invasion waits for a 2D fight.
    const order = command.type === 'invade' ? { ...command, tactical: false } : command
    schedule.push({ at: Math.max(at, game.tick), command: order, from: idx, id })
  }

  const onHash = (from: PeerRef, tick: number, hash: string) => {
    const idx = guestAt(from.peerId)
    const ours = hashes.get(tick)
    const game = getGame()
    if (idx < 0 || ours === undefined || ours === hash || !game) return
    stats.desyncs++
    options.onDesync?.(idx, tick)
    send({ t: 'snapshot', state: game, reason: 'desync' }, from.peerId)
  }

  /** A guest's device left (a goodbye or a dropped connection). */
  const onGone = (peerId: string) => {
    const idx = guestAt(peerId)
    if (idx < 0) return
    const seat = seats[idx] as Extract<HostSeat, { kind: 'guest' }>
    // Leaving the lobby (or dropping out of it) gives the seat up; leaving a game keeps it, so they can come back.
    if (started) replace(idx, { ...seat, peerId: null })
    else seats = seats.filter((_, i) => i !== idx)
    announce()
    if (!started || !inPlay(idx) || getGame()?.outcome) return
    if (!pause.paused) startPause(null, 'disconnected')
    else if (pause.ready.includes(idx) || pause.resumeAt !== null) {
      pause = { ...pause, ready: pause.ready.filter((i) => i !== idx), resumeAt: null }
      send(pausedMessage())
      changed()
    }
  }

  /** A human's choices in the lobby: the name cleaned, a colour another seat has refused (the old one stays). */
  const applyChoice = (idx: number, choice: LobbyChoice): boolean => {
    const seat = seats[idx]
    if (started || !seat || (seat.kind !== 'host' && seat.kind !== 'guest')) return false
    const color = colorFree(choice.color, idx) ? choice.color : seat.color
    replace(idx, { ...seat, name: cleanName(choice.name, seat.name || fallbackName(idx)), color, species: choice.species })
    announce()
    return color === choice.color
  }

  transport.onMessage((data, from) => {
    const msg = parseGuestMessage(data)
    if (!msg) return
    if (msg.t === 'hello') return onHello(from, msg.name, msg.protocol, msg.saveVersion)
    const idx = guestAt(from.peerId)
    if (idx < 0) return
    switch (msg.t) {
      case 'lobbyChoice':
        return void applyChoice(idx, msg)
      case 'order':
        return onOrder(from, msg.command, msg.at, msg.id)
      case 'pause':
        return requestPause(idx)
      case 'ready':
        return setReady(idx, msg.ready)
      case 'hash':
        return onHash(from, msg.tick, msg.hash)
      case 'resync': {
        const game = getGame()
        if (started && game) send({ t: 'snapshot', state: game, reason: 'resync' }, from.peerId)
        return
      }
      case 'bye':
        return onGone(from.peerId)
    }
  })

  transport.onPeerLeave((peer) => onGone(peer.peerId))

  const session: HostSession = {
    seats: () => seats,
    seatInfo,
    pauseState: () => pause,
    stats: () => ({ ...stats }),
    lobbyOptions: () => lobby,

    setLobbyOptions: (change) => {
      if (started) return false
      const next = { ...lobby, ...change }
      const room = maxSeats(next.galaxySize)
      const humans = seats.filter((s) => s.kind !== 'ai').length
      if (humans > room) return false
      // AI seats past the galaxy's room go, the last added first.
      while (seats.length > room) {
        const last = seats.map((x) => x.kind).lastIndexOf('ai')
        seats = seats.filter((_, i) => i !== last)
      }
      lobby = next
      speed = next.speed
      announce()
      return true
    },

    choose: (choice) => applyChoice(0, choice),

    addAi: (difficulty = 'normal') => {
      if (started || seats.length >= maxSeats(lobby.galaxySize)) return false
      seats = [...seats, { kind: 'ai', name: '', difficulty }]
      announce()
      return true
    },

    removeSeat: (idx) => {
      if (started || (seats[idx]?.kind !== 'ai' && seats[idx]?.kind !== 'open')) return false
      seats = seats.filter((_, i) => i !== idx)
      announce()
      return true
    },

    setAiDifficulty: (idx, difficulty) => {
      const seat = seats[idx]
      if (started || seat?.kind !== 'ai') return false
      replace(idx, { ...seat, difficulty })
      announce()
      return true
    },

    launch: (seed) => {
      const humans = seats.filter((x) => x.kind === 'host' || x.kind === 'guest')
      const ais = seats.filter((x) => x.kind === 'ai')
      if (started || seats.some((x) => x.kind === 'open') || !humans.some((x) => x.kind === 'guest')) return false
      // The humans first, then the AI: seat i commands empireOrder[i].
      seats = [...humans, ...ais]
      const players = humans.map((x, i) => ({ name: x.name, color: x.color ?? EMPIRE_COLORS[i], ...(x.species ? { species: x.species } : {}) }))
      const gameOptions: GameOptions = {
        seed: lobby.seed.trim() || seed,
        galaxySize: lobby.galaxySize,
        rivals: ais.length,
        difficulty: 'normal',
        empireName: players[0].name,
        empireColor: players[0].color,
        randomEvents: lobby.randomEvents,
        diplomacy: lobby.diplomacy,
        megaprojects: lobby.megaprojects,
        dominance: lobby.dominance,
        newWorlds: true,
        spaceTerrain: true,
        largeSurfaces: true,
        freeFlight: lobby.freeFlight,
        ...(players[0].species ? { species: players[0].species } : {}),
        players,
        aiDifficulties: ais.map((x) => x.difficulty ?? 'normal'),
      }
      session.start(createGame(gameOptions))
      return true
    },

    start: (game) => {
      if (started) return
      const humans = seats.map((s) => s.kind === 'host' || s.kind === 'guest')
      if (seats.length !== game.empireOrder.length || game.empireOrder.some((id, i) => game.empires[id].isPlayer !== humans[i])) {
        throw new Error('host session: the seats must match the game\'s empires (humans first, then the AI)')
      }
      started = true
      setGame(game)
      seats.forEach((_, idx) => sendStart(idx))
      changed()
    },

    resume: (game) => {
      if (started) return
      started = true
      seats = seats.map((x) => (x.kind === 'guest' ? { ...x, peerId: null } : x))
      setGame(game)
      if (missing().length > 0 && !game.outcome) startPause(null, 'disconnected')
      changed()
    },

    release: (idx) => {
      const seat = seats[idx]
      if (!started || seat?.kind !== 'guest' || seat.peerId !== null) return false
      replace(idx, { kind: 'open', name: seat.name, color: seat.color, species: seat.species })
      announce()
      checkVotes()
      return true
    },

    order: (command) => {
      const game = getGame()
      if (!started || !game) return
      // The host too commands its own empire only (handing one to the AI is handToAi's).
      if (command.empireId !== game.empireOrder[0] || HOST_ONLY_COMMANDS.includes(command.type)) {
        stats.rejected++
        return options.onRejected?.(err(command.empireId !== game.empireOrder[0] ? 'notYourEmpire' : 'notOnline'), command)
      }
      schedule.push({ at: game.tick + orderDelay(speed), command, from: 0, id: null })
    },

    advance: (ticks) => {
      const game = getGame()
      if (!started || !game) return 0
      if (pause.paused && pause.resumeAt !== null && now() >= pause.resumeAt) {
        pause = NOT_PAUSED
        changed()
      }
      if (pause.paused) return 0
      let s = game
      let ran = 0
      for (; ran < ticks && !s.outcome; ran++) {
        const tick = s.tick
        const due = schedule.filter((o) => o.at <= tick)
        schedule = schedule.filter((o) => o.at > tick)
        const applied: FrameCommand[] = []
        for (const o of due) {
          let error: GameMessage | null
          try {
            error = validateCommand(s, o.command)
            if (!error) s = applyCommand(s, o.command)
          } catch {
            // Odd field values from the network can trip the rules: such an order is refused, never sent on.
            error = err('badOrder')
          }
          if (error) rejectOrder(o, error)
          else applied.push({ command: o.command, from: o.from })
        }
        s = stepOnline(s)
        send({ t: 'frame', tick: tick + 1, commands: applied })
        stats.frames++
        if (s.tick === tick + 1 && isHashTick(s.tick)) {
          hashes.set(s.tick, stateHash(s))
          hashes.delete(s.tick - HASH_DAYS_KEPT * TICKS_PER_DAY)
        }
      }
      setGame(s)
      return ran
    },

    pause: () => requestPause(0),
    ready: (ready) => setReady(0, ready),

    canResumeWithoutThem: () => pause.paused && pause.resumeAt === null && pause.since !== null && now() - pause.since >= RESUME_WITHOUT_THEM_MS,

    resumeWithoutThem: () => {
      if (!session.canResumeWithoutThem()) return false
      startCountdown()
      return true
    },

    handToAi: (idx, difficulty) => {
      const game = getGame()
      const seat = seats[idx]
      if (!started || !game || idx === 0 || (seat?.kind !== 'guest' && seat?.kind !== 'open') || !game.empires[game.empireOrder[idx]].isPlayer) return false
      replace(idx, { kind: 'ai', name: seat.name })
      // At the very next tick (no delay: it is the host's decision, and it may be made while paused).
      schedule.push({ at: game.tick, command: { type: 'handToAi', empireId: game.empireOrder[idx], difficulty }, from: 0, id: null })
      announce()
      checkVotes()
      return true
    },

    kick: (idx) => {
      const seat = seats[idx]
      if (seat?.kind !== 'guest') return false
      banned.add(seat.userId)
      if (seat.peerId) send({ t: 'refused', reason: 'kicked' }, seat.peerId)
      // In the lobby the seat goes; during the game it opens for someone else (the empire stays).
      if (started) replace(idx, { kind: 'open', name: seat.name, color: seat.color, species: seat.species })
      else seats = seats.filter((_, i) => i !== idx)
      announce()
      checkVotes()
      return true
    },

    close: () => {
      for (const seat of seats) if (seat.kind === 'guest' && seat.peerId) send({ t: 'closed' }, seat.peerId)
      return transport.leave()
    },
  }
  return session
}
