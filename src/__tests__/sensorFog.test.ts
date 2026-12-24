import { describe, expect, it } from 'vitest'
import { createGame } from '../game/galaxy/setup'
import { knowledgeOf } from '../game/galaxy/visibility'
import { laneStubs, STUB_SHARE } from '../render/frontier'
import { fogPixel, medianLaneLength, sensorSources } from '../render/sensorFog'
import { colonySensorRange, shipSensorRange } from '../game/economy/modifiers'

const game = createGame({ seed: 'fog', galaxySize: 'medium', rivals: 2, difficulty: 'normal', empireName: 'Watchers', empireColor: 0x38bdf8 })
const player = game.empires[game.playerId]
const knowledge = (id: (typeof game.lanes)[number][number]) => knowledgeOf(player, id)

describe('sensor fog', () => {
  it('darkens uncharted space, leaves charted space clear and lights what is in sight', () => {
    const [, , , dark] = fogPixel(0)
    const [, , , charted] = fogPixel(128)
    const [r, g, b, lit] = fogPixel(255)
    expect(dark).toBeGreaterThan(150)
    expect(charted).toBe(0)
    expect(lit).toBeGreaterThan(0)
    expect(lit).toBeLessThan(dark)
    // The glow is sky blue.
    expect(b).toBeGreaterThan(r)
    expect(b).toBeGreaterThan(g)
    // Darker the less is known, steadily.
    expect(fogPixel(64)[3]).toBeLessThan(dark)
    expect(fogPixel(64)[3]).toBeGreaterThan(charted)
  })

  it('sizes its discs by the median lane length', () => {
    const lengths = game.lanes.map(([a, b]) => Math.hypot(game.systems[a].x - game.systems[b].x, game.systems[a].y - game.systems[b].y))
    const median = medianLaneLength(game)
    expect(lengths.filter((l) => l < median).length).toBeLessThanOrEqual(lengths.length / 2)
    expect(lengths.filter((l) => l > median).length).toBeLessThanOrEqual(lengths.length / 2)
  })
})

describe('sensors', () => {
  it('are the player’s colonies and fleets only, each with its sensor range', () => {
    const sources = sensorSources(game, game.playerId)
    const home = game.systems[player.homeSystemId]
    const fleets = Object.values(game.fleets).filter((f) => f.owner === game.playerId)
    expect(sources).toHaveLength(1 + fleets.length)
    expect(sources[0]).toEqual({ x: home.x, y: home.y, range: colonySensorRange(player) })
    // The starting Scout, docked at home, sees further.
    expect(sources[1]).toEqual({ x: home.x, y: home.y, range: shipSensorRange('scout', player) })
    expect(sources[1].range).toBeGreaterThan(sources[0].range)
  })

  it('follow a fleet along its lane', () => {
    const fleet = Object.values(game.fleets).find((f) => f.owner === game.playerId)!
    const next = game.lanes.find(([a, b]) => a === fleet.systemId || b === fleet.systemId)!
    const to = next[0] === fleet.systemId ? next[1] : next[0]
    const moving = { ...game, fleets: { ...game.fleets, [fleet.id]: { ...fleet, path: [to], progress: 0.5 } } }
    const [, source] = sensorSources(moving, game.playerId)
    const [a, b] = [game.systems[fleet.systemId], game.systems[to]]
    expect(source.x).toBeCloseTo((a.x + b.x) / 2)
    expect(source.y).toBeCloseTo((a.y + b.y) / 2)
  })
})

describe('lanes into uncharted space', () => {
  it('are stubs from their charted end, part of the way, pointing at the uncharted system', () => {
    const stubs = laneStubs(game, knowledge)
    expect(stubs.length).toBeGreaterThan(0)
    for (const stub of stubs) {
      expect(knowledge(stub.systemId)).toBe('unknown')
      const to = game.systems[stub.systemId]
      const from = Object.values(game.systems).find((s) => s.x === stub.fromX && s.y === stub.fromY)!
      expect(knowledge(from.id)).not.toBe('unknown')
      expect(stub.x).toBeCloseTo(from.x + (to.x - from.x) * STUB_SHARE)
      expect(stub.y).toBeCloseTo(from.y + (to.y - from.y) * STUB_SHARE)
    }
    // Every lane with exactly one charted end gives one, and no other lane does.
    const crossing = game.lanes.filter(([a, b]) => (knowledge(a) === 'unknown') !== (knowledge(b) === 'unknown'))
    expect(stubs).toHaveLength(crossing.length)
  })
})
