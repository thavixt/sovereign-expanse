import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { serializeGame } from '../../game/save'
import type { Command, GameState } from '../../game/types'
import { useGameStore } from '../../store/gameStore'
import { createGuestSession } from '../guest'
import { createHostSession } from '../host'
import { createMemoryNetwork, type MemoryNetwork } from '../memoryTransport'
import { setConnector, useNetStore } from '../netStore'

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

/** Real time passes: the host's clock runs (and the guest's pump), then everything sent is delivered. */
const passes = (ms: number) => {
  for (let t = 0; t < ms; t += 100) {
    vi.advanceTimersByTime(100)
    net.flush()
  }
}

const moveScout = (game: GameState, empire: string): Command => {
  const scout = Object.values(game.fleets).find((f) => f.owner === empire)!
  return { type: 'moveFleet', empireId: empire as never, fleetId: scout.id, to: game.systems[scout.systemId].neighbours[0] }
}

describe('net store: hosting', () => {
  it('opens a lobby, starts the game on screen, and sends the interface’s orders through the session', async () => {
    await useNetStore.getState().host({ name: 'Host', color: 0xef4444, species: 'concord' }, { galaxySize: 'small', speed: 1, seed: 'net-host' })
    expect(useNetStore.getState()).toMatchObject({ role: 'host', status: 'lobby', you: 0 })
    // A friend joins.
    let guestGame: GameState | null = null
    const guest = createGuestSession({ transport: net.join('friend'), name: 'Ann', getGame: () => guestGame, setGame: (g) => void (guestGame = g) })
    net.flush()
    expect(useNetStore.getState().seats.map((s) => s.kind)).toEqual(['host', 'guest'])
    expect(useNetStore.getState().addAi('hard')).toBe(true)
    net.flush()

    expect(useNetStore.getState().start()).toBe(true)
    net.flush()
    const store = useGameStore.getState()
    expect(store.online?.role).toBe('host')
    expect(store.me).toBe(store.game!.empireOrder[0])
    expect(guest.state()).toMatchObject({ status: 'playing', you: 1 })

    // Time runs on the host's clock (1×: about 10 ticks a second); the game loop and speed buttons do nothing.
    passes(1000)
    guest.pump()
    const tick = useGameStore.getState().game!.tick
    expect(tick).toBeGreaterThanOrEqual(9)
    useGameStore.getState().setSpeed(4)
    expect(useGameStore.getState().speed).toBe(0)
    expect(serializeGame(guestGame!)).toBe(serializeGame(useGameStore.getState().game!))

    // An order from the interface: checked, sent, and applied after the delay, on both devices.
    const game = useGameStore.getState().game!
    const cmd = moveScout(game, game.empireOrder[0])
    expect(useGameStore.getState().issue(cmd)).toBe(true)
    const fleet = (cmd as { fleetId: string }).fleetId as keyof GameState['fleets']
    expect(useGameStore.getState().game!.fleets[fleet].path).toEqual([])
    passes(1000)
    guest.pump()
    expect(useGameStore.getState().game!.fleets[fleet].path).toHaveLength(1)
    expect(serializeGame(guestGame!)).toBe(serializeGame(useGameStore.getState().game!))
    // One for another empire is refused at once, with its notice.
    expect(useGameStore.getState().issue(moveScout(game, game.empireOrder[1]))).toBe(false)
    expect(useGameStore.getState().notice?.message).toEqual({ key: 'error.notYourEmpire' })

    // Exit to menu leaves the session (the guest is told) and saves nothing to the solo slots.
    useGameStore.getState().quitToMenu()
    net.flush()
    expect(useNetStore.getState().role).toBeNull()
    expect(guest.state().status).toBe('closed')
    expect([...storage.keys()].filter((k) => k.endsWith('.savedGame') || k.endsWith('.missionSave'))).toEqual([])
    // (The host keeps its own save, to continue the room later.)
    expect(storage.has('sovereign-expanse.hostedGame')).toBe(true)
  })
})

describe('net store: joining', () => {
  it('joins a lobby by its code with the dialog’s choices, and enters the game when the host starts it', async () => {
    let hostGame: GameState | null = null
    const host = createHostSession({
      transport: net.join('host-device'),
      seats: [{ kind: 'host', name: 'Host', color: 0xef4444, species: 'concord' }],
      lobby: { galaxySize: 'small', speed: 2 },
      getGame: () => hostGame,
      setGame: (g) => void (hostGame = g),
    })
    await useNetStore.getState().join('abcdefghjk', { name: 'Ann', color: 0x4ade80, species: 'tidebound' })
    expect(useNetStore.getState()).toMatchObject({ role: 'guest', status: 'connecting' })
    net.flush()
    net.flush()
    expect(useNetStore.getState()).toMatchObject({ status: 'lobby', you: 1, lobby: { galaxySize: 'small', speed: 2 } })
    expect(host.seats()[1]).toMatchObject({ name: 'Ann', color: 0x4ade80, species: 'tidebound' })

    expect(host.launch('net-join')).toBe(true)
    passes(200)
    const store = useGameStore.getState()
    expect(store.online?.role).toBe('guest')
    expect(store.me).toBe(hostGame!.empireOrder[1])
    expect(store.game!.empires[store.me!].name).toBe('Ann')
    expect(useNetStore.getState().status).toBe('playing')

    // The guest's order goes to the host.
    host.advance(5)
    passes(200)
    useGameStore.getState().issue(moveScout(store.game!, store.me!))
    passes(100)
    host.advance(10)
    passes(200)
    const scout = Object.values(hostGame!.fleets).find((f) => f.owner === store.me)!
    expect(scout.path).toHaveLength(1)
    expect(serializeGame(useGameStore.getState().game!)).toBe(serializeGame(hostGame!))
  })

  it('gives up after a while when no host answers, and tells a refused guest why', async () => {
    await useNetStore.getState().join('abcdefghjk', { name: 'Ann', color: 0x4ade80, species: 'tidebound' })
    passes(21_000)
    expect(useNetStore.getState()).toMatchObject({ status: 'failed', role: 'guest' })
    useNetStore.getState().leave()
    expect(useNetStore.getState().status).toBe('idle')

    // A full room: a tiny galaxy holds three, the host's and two others.
    createHostSession({
      transport: net.join('host-device'),
      seats: [{ kind: 'host', name: 'Host' }, { kind: 'ai', name: '' }, { kind: 'ai', name: '' }],
      lobby: { galaxySize: 'tiny' },
      getGame: () => null,
      setGame: () => {},
    })
    await useNetStore.getState().join('abcdefghjk', { name: 'Ann', color: 0x4ade80, species: 'tidebound' })
    net.flush()
    net.flush()
    expect(useNetStore.getState()).toMatchObject({ status: 'refused', refused: 'full' })
  })
})

describe('net store: pausing', () => {
  it('pauses from the game store, shows the vote, and resumes after the countdown once everyone is ready', async () => {
    await useNetStore.getState().host({ name: 'Host', color: 0xef4444, species: 'concord' }, { galaxySize: 'small', speed: 1, seed: 'net-pause' })
    let guestGame: GameState | null = null
    const guest = createGuestSession({ transport: net.join('friend'), name: 'Ann', getGame: () => guestGame, setGame: (g) => void (guestGame = g) })
    net.flush()
    useNetStore.getState().start()
    net.flush()
    passes(500)

    // Space in the game: the host pauses for everyone.
    useGameStore.getState().togglePause()
    net.flush()
    const at = useGameStore.getState().game!.tick
    expect(useNetStore.getState().pauseState).toMatchObject({ paused: true, by: 0, reason: 'player', ready: [] })
    expect(guest.state().pause).toMatchObject({ paused: true, by: 0 })
    passes(1000)
    expect(useGameStore.getState().game!.tick).toBe(at)

    // Both ready: a 3-second countdown, then time runs again.
    useNetStore.getState().ready(true)
    guest.ready(true)
    net.flush()
    expect(useNetStore.getState().pauseState.resumeAt).not.toBeNull()
    passes(2000)
    expect(useGameStore.getState().game!.tick).toBe(at)
    passes(1500)
    expect(useNetStore.getState().pauseState.paused).toBe(false)
    expect(useGameStore.getState().game!.tick).toBeGreaterThan(at)
  })
})
