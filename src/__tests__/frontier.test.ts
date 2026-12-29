import { describe, expect, it } from 'vitest'
import { createGame } from '../game/galaxy/setup'
import { knowledgeOf } from '../game/galaxy/visibility'
import { laneStubs, parkedSystems, STUB_SHARE } from '../render/frontier'
import type { SystemId } from '../game/types'

const game = createGame({ seed: 'fog', galaxySize: 'medium', rivals: 2, difficulty: 'normal', empireName: 'Watchers', empireColor: 0x3b82f6 })
const player = game.empires[game.playerId]
const knowledge = (id: SystemId) => knowledgeOf(player, id)
const charted = (Object.keys(game.systems) as SystemId[]).filter((id) => knowledge(id) !== 'unknown')

describe('lanes into uncharted space', () => {
  it('are stubs from their charted end, part of the way, pointing at the uncharted system', () => {
    const stubs = laneStubs(game, knowledge, new Set(charted))
    expect(stubs.length).toBeGreaterThan(0)
    for (const stub of stubs) {
      expect(knowledge(stub.systemId)).toBe('unknown')
      const to = game.systems[stub.systemId]
      const from = Object.values(game.systems).find((s) => s.x === stub.fromX && s.y === stub.fromY)!
      expect(knowledge(from.id)).not.toBe('unknown')
      expect(stub.x).toBeCloseTo(from.x + (to.x - from.x) * STUB_SHARE)
      expect(stub.y).toBeCloseTo(from.y + (to.y - from.y) * STUB_SHARE)
    }
    // From every charted system, every lane with exactly one charted end gives one, and no other lane does.
    const crossing = game.lanes.filter(([a, b]) => (knowledge(a) === 'unknown') !== (knowledge(b) === 'unknown'))
    expect(stubs).toHaveLength(crossing.length)
  })

  it('are shown only from systems where a fleet is parked', () => {
    expect(laneStubs(game, knowledge, new Set())).toHaveLength(0)
    const edge = charted.find((id) => game.systems[id].neighbours.some((n) => knowledge(n) === 'unknown'))!
    const stubs = laneStubs(game, knowledge, new Set([edge]))
    const unknownNeighbours = game.systems[edge].neighbours.filter((n) => knowledge(n) === 'unknown')
    expect(stubs.map((s) => s.systemId).sort()).toEqual([...unknownNeighbours].sort())
  })

  it('parked systems are those with a stopped fleet of the empire', () => {
    const scout = Object.values(game.fleets).find((f) => f.owner === game.playerId)!
    expect(parkedSystems(game, game.playerId)).toEqual(new Set([scout.systemId]))
    const moving = { ...game, fleets: { ...game.fleets, [scout.id]: { ...scout, path: [game.systems[scout.systemId].neighbours[0]] } } }
    expect(parkedSystems(moving, game.playerId).size).toBe(0)
  })
})
