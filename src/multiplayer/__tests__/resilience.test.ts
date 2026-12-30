import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OPTIONS } from '../../game/__tests__/helpers'
import { createGame } from '../../game/galaxy/setup'
import { serializeGame } from '../../game/save'
import type { GameState } from '../../game/types'
import { loadHostedGame, loadJoinedGame } from '../../persistence'
import { useGameStore } from '../../store/gameStore'
import { CATCH_UP_SECONDS, createGuestSession } from '../guest'
import { createHostSession, type HostSeat } from '../host'
import { createMemoryNetwork, type MemoryNetwork } from '../memoryTransport'
import { setConnector, useNetStore } from '../netStore'
import { deserializeHostedGame, deserializeJoinedGame, serializeHostedGame, serializeJoinedGame } from '../onlineSave'

const players = [
  { name: 'Host', color: 0x3b82f6 },
  { name: 'Ann', color: 0xef4444 },
]
const twoHumans = () => createGame({ ...OPTIONS, galaxySize: 'small', rivals: 1, players })

describe('online saves', () => {
  it('round-trip, without the guests’ connections, and drop what is malformed or finished', () => {
    const game = twoHumans()
    const seats: HostSeat[] = [{ kind: 'host', name: 'Host' }, { kind: 'guest', name: 'Ann', userId: 'u-ann', peerId: 'peer9' }, { kind: 'ai', name: '', difficulty: 'hard' }]
    const lobby = { galaxySize: 'small' as const, seed: 's', randomEvents: true, diplomacy: true, megaprojects: false, dominance: false, freeFlight: false, speed: 2 as const }
    const text = serializeHostedGame({ roomCode: 'abcdefghjk', seats, lobby, game })
    const back = deserializeHostedGame(text)!
    expect(back.seats[1]).toEqual({ kind: 'guest', name: 'Ann', userId: 'u-ann', peerId: null })
    expect(serializeGame(back.game)).toBe(serializeGame(game))
    expect(deserializeHostedGame(text.replace('abcdefghjk', 'nope'))).toBeNull()
    expect(deserializeHostedGame(serializeHostedGame({ roomCode: 'abcdefghjk', seats: seats.slice(0, 2), lobby, game }))).toBeNull()
    expect(deserializeHostedGame(serializeHostedGame({ roomCode: 'abcdefghjk', seats, lobby, game: { ...game, outcome: { result: 'victory', tick: 1 } } }))).toBeNull()
    expect(deserializeJoinedGame(serializeJoinedGame({ roomCode: 'abcdefghjk', name: 'Ann' }))).toEqual({ roomCode: 'abcdefghjk', name: 'Ann' })
    expect(deserializeJoinedGame('{"version":{"save":1,"protocol":1},"roomCode":"abcdefghjk","name":"Ann"}')).toBeNull()
  })
})

describe('host session: resuming and freeing seats', () => {
  it('reopens a saved game paused until the guest is back, who gets it on greeting', () => {
    const net = createMemoryNetwork()
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host'),
      seats: [{ kind: 'host', name: 'Host' }, { kind: 'guest', name: 'Ann', userId: 'u-ann', peerId: null }, { kind: 'ai', name: '' }],
      speed: 1,
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    host.resume(twoHumans())
    expect(host.pauseState()).toMatchObject({ paused: true, reason: 'disconnected' })
    expect(host.advance(5)).toBe(0)
    let annGame: GameState | null = null
    const ann = createGuestSession({ transport: net.join('u-ann'), name: 'Ann', getGame: () => annGame, setGame: (g) => void (annGame = g) })
    net.flush()
    expect(ann.state()).toMatchObject({ status: 'playing', you: 1, pause: { paused: true } })
    expect(serializeGame(annGame!)).toBe(serializeGame(hostGame!))
  })

  it('frees a missing player’s seat for someone else, and the vote no longer waits for it', () => {
    const net = createMemoryNetwork()
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host'),
      seats: [{ kind: 'host', name: 'Host' }, { kind: 'guest', name: 'Ann', userId: 'u-ann', peerId: null }, { kind: 'ai', name: '' }],
      speed: 1,
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    host.resume(twoHumans())
    expect(host.release(0)).toBe(false)
    expect(host.release(1)).toBe(true)
    host.ready(true)
    expect(host.pauseState().resumeAt).not.toBeNull()
    // Someone new takes the empire over.
    let bo: GameState | null = null
    const newcomer = createGuestSession({ transport: net.join('u-bo'), name: 'Bo', getGame: () => bo, setGame: (g) => void (bo = g) })
    net.flush()
    expect(newcomer.state()).toMatchObject({ status: 'playing', you: 1 })
    expect(host.seats()[1]).toMatchObject({ kind: 'guest', userId: 'u-bo', name: 'Ann' })
  })
})

describe('guest session: far behind', () => {
  it(`asks for the game as it is once more than ${CATCH_UP_SECONDS} s of frames wait`, () => {
    const net = createMemoryNetwork()
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host'),
      seats: [{ kind: 'host', name: 'Host' }, { kind: 'open', name: '' }, { kind: 'ai', name: '' }],
      speed: 1,
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    let annGame: GameState | null = null
    const ann = createGuestSession({ transport: net.join('u-ann'), name: 'Ann', getGame: () => annGame, setGame: (g) => void (annGame = g) })
    net.flush()
    host.start(twoHumans())
    net.flush()
    // A hidden tab: 12 s of frames pile up unapplied.
    for (let i = 0; i < 120; i++) host.advance(1)
    net.flush()
    expect(ann.behind()).toBe(120)
    expect(ann.pump()).toBe(0)
    net.flush()
    ann.pump()
    expect(serializeGame(annGame!)).toBe(serializeGame(hostGame!))
    expect(ann.state().desyncs).toBe(0)
  })
})

describe('net store: leaving and continuing', () => {
  let net: MemoryNetwork
  let storage: Map<string, string>
  beforeEach(() => {
    storage = new Map()
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'Date'] })
    net = createMemoryNetwork()
    let n = 0
    setConnector(async () => net.join(`device-${n++}`))
  })
  afterEach(() => {
    useNetStore.getState().leave()
    useGameStore.getState().quitToMenu()
    setConnector(null)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const passes = (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      vi.advanceTimersByTime(100)
      net.flush()
    }
  }

  it('the host keeps its game when it leaves, continues the same room, and the guest comes back to it', async () => {
    await useNetStore.getState().host({ name: 'Host', color: 0x3b82f6, species: 'concord' }, { galaxySize: 'small', speed: 1, seed: 'resume' })
    let annGame: GameState | null = null
    const ann = createGuestSession({ transport: net.join('u-ann'), name: 'Ann', getGame: () => annGame, setGame: (g) => void (annGame = g) })
    net.flush()
    useNetStore.getState().start()
    passes(2000)
    ann.pump()
    const roomCode = useNetStore.getState().roomCode
    // Exit to menu: the guest is told, and the host's save is there.
    useGameStore.getState().quitToMenu()
    net.flush()
    expect(ann.state().status).toBe('closed')
    const saved = loadHostedGame()!
    expect(saved.roomCode).toBe(roomCode)
    expect(saved.game.tick).toBeGreaterThan(0)

    // Continue: the same room, paused until Ann (a new connection of her device) is back.
    await useNetStore.getState().resumeHost(saved)
    expect(useNetStore.getState()).toMatchObject({ status: 'playing', pauseState: { paused: true, reason: 'disconnected' } })
    expect(useGameStore.getState().online?.role).toBe('host')
    let back: GameState | null = null
    const again = createGuestSession({ transport: net.join('u-ann'), name: 'Ann', getGame: () => back, setGame: (g) => void (back = g) })
    net.flush()
    expect(again.state()).toMatchObject({ status: 'playing', you: 1 })
    expect(serializeGame(back!)).toBe(serializeGame(useGameStore.getState().game!))
  })

  it('a guest remembers the room it plays in, to rejoin', async () => {
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host-device'),
      seats: [{ kind: 'host', name: 'Host' }],
      lobby: { galaxySize: 'small' },
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    await useNetStore.getState().join('abcdefghjk', { name: 'Ann', color: 0xef4444, species: 'brood' })
    net.flush()
    net.flush()
    expect(loadJoinedGame()).toBeNull()
    host.launch('rejoin')
    passes(200)
    expect(loadJoinedGame()).toEqual({ roomCode: 'abcdefghjk', name: 'Ann' })
  })
})

describe('net store: rejoining a paused game', () => {
  let net: MemoryNetwork
  beforeEach(() => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
    net = createMemoryNetwork()
    let n = 0
    setConnector(async () => net.join(`u-ann-${n++}`))
  })
  afterEach(() => {
    useNetStore.getState().leave()
    useGameStore.getState().quitToMenu()
    setConnector(null)
    vi.unstubAllGlobals()
  })

  it('shows the pause to a guest who comes back to it', async () => {
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host'),
      seats: [{ kind: 'host', name: 'Host' }, { kind: 'guest', name: 'Ann', userId: 'u-ann-0', peerId: null }, { kind: 'ai', name: '' }],
      speed: 1,
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    host.resume(twoHumans())
    await useNetStore.getState().join('abcdefghjk', { name: 'Ann', color: 0xef4444, species: 'brood' })
    net.flush()
    net.flush()
    expect(useNetStore.getState()).toMatchObject({ status: 'playing', you: 1 })
    expect(useNetStore.getState().pauseState).toMatchObject({ paused: true, reason: 'disconnected' })
  })
})
