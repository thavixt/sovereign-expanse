// A full online game (docs/MULTIPLAYER.md, Tests): a host and two guests over the memory network, with
// an AI empire in the galaxy. Every human empire is played by the AI's own planning, but on its own
// device and with its orders sent over the network like a player's. Every device must end with exactly
// the same game, and so must an observer that only replays the frames.
import { describe, expect, it, vi } from 'vitest'
import { aiTurn } from '../../game/ai'
import { observe } from '../../game/ai/memory'
import { AI_TURN_DAYS } from '../../game/data/ai'
import { TICKS_PER_DAY } from '../../game/data/time'
import { OPTIONS } from '../../game/__tests__/helpers'
import { createGame } from '../../game/galaxy/setup'
import { deserializeGame, serializeGame } from '../../game/save'
import type { Command, EmpireId, GameOptions, GameState } from '../../game/types'
import { createGuestSession } from '../guest'
import { createHostSession, type HostSeat } from '../host'
import { applyFrame, stateHash } from '../lockstep'
import { createMemoryNetwork } from '../memoryTransport'
import { parseHostMessage, type Frame } from '../protocol'

// Every AI command goes through `act`: while a device plans for its human empire, record them instead
// of keeping its private copy of the game.
const recording = vi.hoisted(() => ({ commands: null as Command[] | null }))
vi.mock('../../game/ai/context', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../game/ai/context')>()
  return {
    ...mod,
    act: (state: GameState, command: Command) => {
      recording.commands?.push(command)
      return mod.act(state, command)
    },
  }
})

/** What the AI would order for `me` now, worked out on a private copy of the device's game. */
function plan(game: GameState, me: EmpireId): Command[] {
  recording.commands = []
  try {
    aiTurn(observe(game, me), me)
    return recording.commands.filter((c) => c.empireId === me)
  } finally {
    recording.commands = null
  }
}

const DAYS = 500

describe('a full online game', () => {
  it(`keeps a host, two guests and an observer in step for ${DAYS} days`, { timeout: 120_000 }, () => {
    const net = createMemoryNetwork()
    const options: GameOptions = {
      ...OPTIONS,
      seed: 'online-full',
      galaxySize: 'small',
      rivals: 1,
      diplomacy: true,
      randomEvents: true,
      players: [
        { name: 'Host', color: 0x38bdf8, species: 'concord' },
        { name: 'Ann', color: 0xf87171, species: 'brood' },
        { name: 'Bo', color: 0x4ade80, species: 'lithari' },
      ],
      species: 'concord',
      aiDifficulties: ['hard'],
    }
    const start = createGame(options)

    let hostGame: GameState | null = null
    const seats: HostSeat[] = [{ kind: 'host', name: 'Host' }, { kind: 'open', name: '' }, { kind: 'open', name: '' }, { kind: 'ai', name: 'AI' }]
    const host = createHostSession({ transport: net.join('host'), seats, speed: 2, getGame: () => hostGame, setGame: (g) => void (hostGame = g) })
    const guests = ['Ann', 'Bo'].map((name) => {
      let game: GameState | null = null
      const session = createGuestSession({ transport: net.join(name), name, getGame: () => game, setGame: (g) => void (game = g) })
      return { session, game: () => game! }
    })
    // The observer never says hello: it only hears the frames sent to everyone and replays them.
    let replay = start
    let replayed = 0
    net.join('observer').onMessage((data) => {
      const msg = parseHostMessage(data)
      if (msg?.t === 'frame') {
        replay = applyFrame(replay, msg as Frame)
        replayed++
      }
    })
    net.flush()
    host.start(start)
    net.flush()

    let sent = 0
    for (let day = 1; day <= DAYS; day++) {
      host.advance(TICKS_PER_DAY)
      net.flush()
      for (const g of guests) g.session.pump()
      // Each human device plans for its own empire on its own day of the cycle, and sends the orders.
      const devices = [
        { seat: 0, game: hostGame!, order: (c: Command) => host.order(c) },
        ...guests.map((g, i) => ({ seat: i + 1, game: g.game(), order: (c: Command) => g.session.order(c) })),
      ]
      for (const d of devices) {
        if (day % AI_TURN_DAYS !== d.seat % AI_TURN_DAYS || d.game.outcome) continue
        const me = d.game.empireOrder[d.seat]
        if (d.game.empires[me].eliminatedAt !== null) continue
        for (const command of plan(d.game, me)) {
          d.order(command)
          sent++
        }
      }
      net.flush()
      if (hostGame!.outcome) break
    }
    host.advance(TICKS_PER_DAY)
    net.flush()
    for (const g of guests) g.session.pump()

    const final = hostGame!
    const text = serializeGame(final)
    for (const g of guests) expect(serializeGame(g.game())).toBe(text)
    expect(serializeGame(replay)).toBe(text)
    expect(replayed).toBe(host.stats().frames)
    // No desync along the way, and the orders were real ones.
    expect(host.stats().desyncs).toBe(0)
    expect(guests.map((g) => g.session.state().desyncs)).toEqual([0, 0])
    expect(sent).toBeGreaterThan(100)
    // Many are refused at their tick: a plan's later orders lean on its earlier ones (a new fleet's id, say).
    expect(host.stats().rejected).toBeLessThan(sent * 0.6)
    // The humans' empires grew on their own devices' orders.
    for (const id of final.empireOrder.slice(0, 3)) {
      expect(final.empires[id].shipsBuilt + Object.values(final.planets).filter((p) => p.colony?.owner === id).length).toBeGreaterThan(3)
    }
    // The game is a valid save, and the same game everywhere by its hash too.
    expect(deserializeGame(text)).not.toBeNull()
    expect(stateHash(guests[0].game())).toBe(stateHash(final))
    // Frames are small: a few dozen bytes each on average (the start messages are most of the rest).
    expect(net.bytes() / host.stats().frames).toBeLessThan(5_000)
  })
})
