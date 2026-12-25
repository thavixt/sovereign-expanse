import { describe, expect, it } from 'vitest'
import { findPath } from '../game/fleets/movement'
import { createGame } from '../game/galaxy/setup'
import type { GameState, Planet, SystemId } from '../game/types'
import { freighterPositions, pointAlong, shipyardsAtWork, trafficRoutes } from '../render/traffic'

const base = createGame({ seed: 'traffic', galaxySize: 'medium', rivals: 2, difficulty: 'normal', empireName: 'Traders', empireColor: 0x38bdf8 })
const me = base.playerId
const homeSystem = base.empires[me].homeSystemId
const home = Object.values(base.planets).find((p) => p.colony?.owner === me)!
const charted = () => 'explored' as const

/** The game with colonies of ours on free planets this many lanes from home. */
function withColonies(lanes: number, count: number): { game: GameState; planets: Planet[] } {
  const free = Object.values(base.planets)
    .filter((p) => !p.colony && p.type !== 'gas' && (findPath(base.systems, homeSystem, p.systemId) ?? []).length === lanes)
    .slice(0, count)
  const planets = { ...base.planets }
  for (const p of free) planets[p.id] = { ...p, colony: { ...home.colony!, population: 2, construction: [], shipQueue: [] } }
  return { game: { ...base, planets }, planets: free }
}

describe('traffic routes', () => {
  it('link each colony to its nearest other one, each pair once, over charted space only', () => {
    expect(trafficRoutes(base, me, charted)).toEqual([])
    const { game, planets } = withColonies(1, 1)
    const routes = trafficRoutes(game, me, charted)
    expect(routes).toHaveLength(1)
    expect(routes[0].kind).toBe('home')
    const [a, b] = [game.systems[homeSystem], game.systems[planets[0].systemId]]
    // (Either way round: freighters fly both ways.)
    const ends = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]
    expect([ends, [...ends].reverse()]).toContainEqual(routes[0].points)
    expect(routes[0].length).toBeCloseTo(Math.hypot(a.x - b.x, a.y - b.y))
    // Nothing over uncharted space.
    const unknownThere = (id: SystemId) => (id === planets[0].systemId ? ('unknown' as const) : ('explored' as const))
    expect(trafficRoutes(game, me, unknownThere)).toEqual([])
  })

  it('run to a trade partner’s nearest colony in sight', () => {
    const partner = base.empireOrder.find((id) => id !== me)!
    const relations = { ...base.relations, [[me, partner].sort().join('|')]: { status: 'peace', since: 0, trade: true } }
    const game = { ...base, relations } as unknown as GameState
    const visible = () => 'visible' as const
    const routes = trafficRoutes(game, me, visible)
    expect(routes.map((r) => r.kind)).toEqual(['trade'])
    const theirs = game.systems[game.empires[partner].homeSystemId]
    expect(routes[0].points.at(-1)).toEqual({ x: theirs.x, y: theirs.y })
    // Not without the partner in sight.
    expect(trafficRoutes(game, me, charted)).toEqual([])
  })
})

describe('freighters', () => {
  const route = { points: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 400 }], length: 700, kind: 'home' as const }

  it('fly along the route: mostly one, now and then more, sometimes none', () => {
    expect(pointAlong(route, 0)).toEqual({ x: 0, y: 0 })
    expect(pointAlong(route, 1)).toEqual({ x: 300, y: 400 })
    expect(pointAlong(route, 3 / 7)).toEqual({ x: 300, y: 0 })
    const counts = new Map<number, number>()
    for (let time = 0; time < 4000; time += 7.3) {
      const positions = freighterPositions(route, time)
      counts.set(positions.length, (counts.get(positions.length) ?? 0) + 1)
      for (const p of positions) {
        // On one of the two legs.
        expect((p.y === 0 && p.x >= 0 && p.x <= 300) || (Math.abs(p.x - 300) < 1e-9 && p.y >= 0 && p.y <= 400)).toBe(true)
      }
    }
    expect(Math.max(...counts.keys())).toBeGreaterThanOrEqual(2)
    expect((counts.get(1) ?? 0)).toBeGreaterThan(counts.get(2) ?? 0)
  })

  it('stand still when time does', () => {
    expect(freighterPositions(route, 12.5)).toEqual(freighterPositions(route, 12.5))
    expect(freighterPositions(route, 12.5)).not.toEqual(freighterPositions(route, 13))
  })
})

describe('shipyards at work', () => {
  it('are colonies of ours with a Shipyard and a ship in the queue', () => {
    expect(shipyardsAtWork(base, me)).toEqual([])
    const building = { ...base, planets: { ...base.planets, [home.id]: { ...home, colony: { ...home.colony!, shipQueue: [{ ship: 'frigate', daysLeft: 5 }] } } } } as unknown as GameState
    expect(shipyardsAtWork(building, me)).toEqual([home.id])
  })
})
