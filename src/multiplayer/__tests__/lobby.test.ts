import { describe, expect, it } from 'vitest'
import { serializeGame } from '../../game/save'
import type { GameState } from '../../game/types'
import { createGuestSession } from '../guest'
import { createHostSession, maxSeats } from '../host'
import { createMemoryNetwork } from '../memoryTransport'

/** A lobby: the host (red, Concord) and whoever joins. */
function lobby() {
  const net = createMemoryNetwork()
  let hostGame: GameState | null = null
  const host = createHostSession({
    transport: net.join('host-user'),
    seats: [{ kind: 'host', name: 'Host', color: 0xef4444, species: 'concord' }],
    lobby: { galaxySize: 'small', speed: 2 },
    getGame: () => hostGame,
    setGame: (g) => void (hostGame = g),
  })
  const join = (name: string) => {
    let game: GameState | null = null
    const session = createGuestSession({ transport: net.join(`${name}-user`), name, getGame: () => game, setGame: (g) => void (game = g) })
    net.flush()
    return { session, game: () => game }
  }
  return { net, host, join, hostGame: () => hostGame }
}

describe('lobby', () => {
  it('seats guests as they arrive, each with a colour and species nobody has, and shows them the options', () => {
    const { host, join } = lobby()
    const ann = join('Ann')
    const bo = join('Bo')
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'guest', 'guest'])
    const seats = bo.session.state().seats
    expect(new Set(seats.map((s) => s.color)).size).toBe(3)
    expect(new Set(seats.map((s) => s.species)).size).toBe(3)
    expect(ann.session.state()).toMatchObject({ status: 'lobby', you: 1, lobby: { galaxySize: 'small', speed: 2 } })
    expect(bo.session.state().you).toBe(2)
  })

  it("takes a guest's choices, but not a colour another seat has", () => {
    const { host, join, net } = lobby()
    const ann = join('Ann')
    ann.session.choose({ name: '  Ann of Tide ', color: 0x4ade80, species: 'tidebound' })
    net.flush()
    expect(host.seats()[1]).toMatchObject({ name: 'Ann of Tide', color: 0x4ade80, species: 'tidebound' })
    // The host's red: refused, the rest taken.
    ann.session.choose({ name: 'Ann', color: 0xef4444, species: 'brood' })
    net.flush()
    expect(host.seats()[1]).toMatchObject({ name: 'Ann', color: 0x4ade80, species: 'brood' })
    // The host chooses too, and can't take Ann's colour.
    expect(host.choose({ name: 'Boss', color: 0x4ade80, species: 'lithari' })).toBe(false)
    expect(host.seats()[0]).toMatchObject({ name: 'Boss', color: 0xef4444, species: 'lithari' })
    net.flush()
    expect(ann.session.state().seats[0].name).toBe('Boss')
  })

  it('adds AI seats while the galaxy has room, and refuses a guest once it is full', () => {
    const { host, join, net } = lobby()
    join('Ann')
    expect(maxSeats('small')).toBe(4)
    expect(host.addAi('hard')).toBe(true)
    expect(host.addAi()).toBe(true)
    expect(host.addAi()).toBe(false)
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'guest', 'ai', 'ai'])
    expect(host.setAiDifficulty(3, 'easy')).toBe(true)
    expect(host.setAiDifficulty(1, 'easy')).toBe(false)
    const late = join('Late')
    expect(late.session.state()).toMatchObject({ status: 'refused', refused: 'full' })
    // Only AI (and open) seats can be removed.
    expect(host.removeSeat(1)).toBe(false)
    expect(host.removeSeat(0)).toBe(false)
    expect(host.removeSeat(2)).toBe(true)
    net.flush()
    expect(host.seats().map((s) => s.difficulty)).toEqual([undefined, undefined, 'easy'])
  })

  it('drops AI seats that no longer fit a smaller galaxy, and refuses one too small for the humans', () => {
    const { host, join } = lobby()
    join('Ann')
    host.addAi()
    host.addAi()
    // A tiny galaxy holds three: one AI seat goes, and the room is full.
    expect(host.setLobbyOptions({ galaxySize: 'tiny' })).toBe(true)
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'guest', 'ai'])
    join('Bo')
    expect(host.seats()).toHaveLength(3)
    expect(host.removeSeat(2)).toBe(true)
    const bo = join('Bo')
    expect(bo.session.state().you).toBe(2)
    expect(host.setLobbyOptions({ galaxySize: 'small', speed: 4 })).toBe(true)
    join('Cy')
    // Four humans don't fit a tiny galaxy.
    expect(host.setLobbyOptions({ galaxySize: 'tiny' })).toBe(false)
    expect(host.lobbyOptions()).toMatchObject({ galaxySize: 'small', speed: 4 })
  })

  it('gives up the seat of a guest who leaves the lobby, and of one kicked', () => {
    const { host, join, net } = lobby()
    const ann = join('Ann')
    const bo = join('Bo')
    ann.session.leave()
    net.flush()
    expect(host.seats().map((s) => s.name)).toEqual(['Host', 'Bo'])
    expect(bo.session.state().you).toBe(1)
    expect(host.kick(1)).toBe(true)
    net.flush()
    expect(host.seats()).toHaveLength(1)
    expect(bo.session.state()).toMatchObject({ status: 'refused', refused: 'kicked' })
  })

  it('launches with the humans first and the AI after, as each chose', () => {
    const { host, join, net, hostGame } = lobby()
    expect(host.launch('seed-1')).toBe(false) // no guest yet
    host.addAi('hard')
    const ann = join('Ann')
    ann.session.choose({ name: 'Ann', color: 0x4ade80, species: 'tidebound' })
    net.flush()
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'ai', 'guest'])
    expect(host.launch('seed-1')).toBe(true)
    net.flush()
    expect(host.seats().map((s) => s.kind)).toEqual(['host', 'guest', 'ai'])
    const game = hostGame()!
    const [h, a, ai] = game.empireOrder.map((id) => game.empires[id])
    expect([h.name, h.color, h.species, h.isPlayer]).toEqual(['Host', 0xef4444, 'concord', true])
    expect([a.name, a.color, a.species, a.isPlayer]).toEqual(['Ann', 0x4ade80, 'tidebound', true])
    expect([ai.isPlayer, ai.difficulty]).toEqual([false, 'hard'])
    expect(game.options).toMatchObject({ seed: 'seed-1', galaxySize: 'small', rivals: 1 })
    // Ann gets the game, her seat (moved up to 1) and the lobby's speed.
    expect(ann.session.state()).toMatchObject({ status: 'playing', you: 1, speed: 2 })
    expect(serializeGame(ann.game()!)).toBe(serializeGame(game))
    // Once started, the lobby is closed.
    expect(host.addAi()).toBe(false)
    expect(host.setLobbyOptions({ speed: 4 })).toBe(false)
  })

  it("uses the lobby's seed when it has one", () => {
    const { host, join, hostGame } = lobby()
    join('Ann')
    host.setLobbyOptions({ seed: ' my-galaxy ' })
    host.launch('fallback')
    expect(hostGame()!.options.seed).toBe('my-galaxy')
  })
})
