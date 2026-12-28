// Nebulae and asteroid fields (GameOptions.spaceTerrain; data/galaxy.ts, SPACE_TERRAIN).
import { describe, expect, it } from 'vitest'
import { SPACE_TERRAIN } from '../data/galaxy'
import { colonyReport } from '../economy/economy'
import { findRoute, hopLength } from '../fleets/movement'
import { visibleSystems } from '../galaxy/visibility'
import { deserializeGame, serializeGame } from '../save'
import type { GameState, SpaceTerrain, SystemId } from '../types'
import { edit, homeworld, newGame } from './helpers'

const withTerrain = (s: GameState, terrain: Partial<Record<SystemId, SpaceTerrain>>) =>
  edit(s, (d) => {
    for (const [id, kind] of Object.entries(terrain)) d.systems[id as SystemId].terrain = kind
  })

describe('generating nebulae and asteroid fields', () => {
  it('only with the option, from a stream of its own: the galaxy is otherwise the same', () => {
    const plain = newGame({ galaxySize: 'large', rivals: 3 })
    expect(Object.values(plain.systems).some((s) => s.terrain)).toBe(false)
    const s = newGame({ galaxySize: 'large', rivals: 3, spaceTerrain: true })
    const withoutTerrain = Object.values(s.systems).map((sys) => {
      const copy = { ...sys }
      delete copy.terrain
      return copy
    })
    expect(withoutTerrain).toEqual(Object.values(plain.systems))
    expect(s.lanes).toEqual(plain.lanes)
    expect(newGame({ galaxySize: 'large', rivals: 3, spaceTerrain: true }).systems).toEqual(s.systems)
  })

  it('makes about the planned shares, never in a home system', () => {
    const s = newGame({ galaxySize: 'galactic', rivals: 4, spaceTerrain: true })
    const homes = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
    const outside = Object.keys(s.systems).length - homes.size
    const count = (kind: SpaceTerrain) => Object.values(s.systems).filter((sys) => sys.terrain === kind).length
    expect(count('nebula')).toBe(Math.round(outside * SPACE_TERRAIN.nebulaShare))
    expect(count('asteroids')).toBe(Math.round(outside * SPACE_TERRAIN.asteroidShare))
    for (const id of homes) expect(s.systems[id].terrain).toBeUndefined()
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('travel', () => {
  it('takes longer into or out of a nebula or an asteroid field', () => {
    const s = newGame()
    const home = homeworld(s).systemId
    const [a, b] = s.systems[home].neighbours
    expect(hopLength(s.systems, home, a)).toBe(1)
    const t = withTerrain(s, { [a]: 'nebula', [b]: 'asteroids' })
    expect(hopLength(t.systems, home, a)).toBe(SPACE_TERRAIN.nebulaSlowdown)
    expect(hopLength(t.systems, a, home)).toBe(SPACE_TERRAIN.nebulaSlowdown)
    expect(hopLength(t.systems, home, b)).toBe(SPACE_TERRAIN.asteroidSlowdown)
  })

  it('routes go round slow systems when that is quicker (lanes only)', () => {
    // Find a system two lanes out, reached by two different middle systems.
    const s = newGame({ spaceTerrain: true, freeFlight: false })
    const home = homeworld(s).systemId
    const player = s.empires[s.playerId]
    for (const mid of s.systems[home].neighbours) {
      for (const far of s.systems[mid].neighbours) {
        if (far === home || s.systems[home].neighbours.includes(far)) continue
        const others = s.systems[far].neighbours.filter((n) => n !== mid && s.systems[home].neighbours.includes(n))
        if (others.length === 0) continue
        const clear = withTerrain(edit(s, (d) => Object.values(d.systems).forEach((sys) => delete sys.terrain)), { [mid]: 'nebula' })
        const route = findRoute(clear, player, home, far)!
        expect(route).toHaveLength(2)
        expect(route[0]).not.toBe(mid)
        return
      }
    }
    throw new Error('no system two lanes out by two ways in this galaxy')
  })
})

describe('sight', () => {
  it('a nebula is seen only from inside it, sight doesn’t reach past it, and a sensor inside sees only its own system', () => {
    const s = edit(newGame(), (d) => {
      d.empires[d.playerId].techs = ['longRangeSensors']
      d.fleets = {}
    })
    const home = homeworld(s).systemId
    const graph = s.systems
    // A neighbour, and a system beyond it that is two lanes out only through it.
    for (const near of graph[home].neighbours) {
      const beyond = graph[near].neighbours.find(
        (far) => far !== home && !graph[home].neighbours.includes(far) && !graph[far].neighbours.some((n) => n !== near && graph[home].neighbours.includes(n)),
      )
      if (!beyond) continue
      expect(visibleSystems(s, s.playerId).has(near)).toBe(true)
      expect(visibleSystems(s, s.playerId).has(beyond)).toBe(true)
      const t = withTerrain(s, { [near]: 'nebula' })
      expect(visibleSystems(t, s.playerId).has(near)).toBe(false)
      expect(visibleSystems(t, s.playerId).has(beyond)).toBe(false)
      // A fleet inside sees its own system and nothing else.
      const inside = edit(t, (d) => {
        d.fleets['f-in' as never] = { id: 'f-in', owner: d.playerId, ships: [{ id: 'sh-in', type: 'scout', hull: 10 }], systemId: near, path: [], progress: 0 } as never
      })
      expect(visibleSystems(inside, s.playerId).has(near)).toBe(true)
      expect(visibleSystems(inside, s.playerId).has(beyond)).toBe(false)
      return
    }
    throw new Error('no system beyond a neighbour in this galaxy')
  })
})

describe('asteroid fields', () => {
  it('give Mines in the system more alloys', () => {
    const s = newGame()
    const home = homeworld(s)
    expect(home.surface.some((t) => t.building === 'mine')).toBe(true)
    const before = colonyReport(s, home).alloys
    const t = withTerrain(s, { [home.systemId]: 'asteroids' })
    expect(colonyReport(t, homeworld(t)).alloys).toBeGreaterThan(before)
  })
})
