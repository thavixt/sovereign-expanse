// Nebulae and asteroid fields (GameOptions.spaceTerrain; data/galaxy.ts, SPACE_TERRAIN).
import { describe, expect, it } from 'vitest'
import { SPACE_TERRAIN } from '../data/galaxy'
import { colonyReport } from '../economy/economy'
import { findRoute, hopLength } from '../fleets/movement'
import { visibleSystems } from '../galaxy/visibility'
import { deserializeGame, serializeGame } from '../save'
import type { GameState, SpaceTerrain, SystemId } from '../types'
import { edit, homeworld, newGame, run, stepMany } from './helpers'
import { TICKS_PER_DAY } from '../data/time'
import { createBattle, inCover, NEBULA_RANGE } from '../../tactical/engine'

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

describe('battles in a nebula or an asteroid field', () => {
  /** Two fleets of frigates, the player's and a rival's, in an empty system of this terrain; very sturdy, so none dies. */
  const fight = (terrain: SpaceTerrain | undefined, rivalArrivedAt?: number) => {
    const s = edit(newGame({ spaceTerrain: true }), (d) => {
      d.fleets = {}
      const system = (Object.keys(d.systems) as SystemId[]).find(
        (id) => d.systems[id].planetIds.every((p) => !d.planets[p].colony) && d.empireOrder.every((e) => d.empires[e].homeSystemId !== id),
      )!
      d.systems[system].terrain = terrain
      const ships = (prefix: string) => Array.from({ length: 4 }, (_, i) => ({ id: `${prefix}-${i}`, type: 'frigate' as const, hull: 10_000 }))
      d.fleets['f-me' as never] = { id: 'f-me', owner: d.playerId, ships: ships('me'), systemId: system, path: [], progress: 0 } as never
      d.fleets['f-them' as never] = { id: 'f-them', owner: d.empireOrder[1], ships: ships('them'), systemId: system, path: [], progress: 0, ...(rivalArrivedAt !== undefined ? { arrivedAt: rivalArrivedAt } : {}) } as never
    })
    const after = stepMany(s, TICKS_PER_DAY)
    const lost = (id: string) => s.fleets[id as never].ships.reduce((sum, ship) => sum + ship.hull, 0) - after.fleets[id as never].ships.reduce((sum, ship) => sum + ship.hull, 0)
    return { me: lost('f-me'), them: lost('f-them'), state: s }
  }

  it('a fleet waiting in a nebula ambushes one that just arrived: more damage on the first day', () => {
    const open = fight(undefined)
    // The rival arrived late on the battle's day; the player's fleet was there all along.
    const nebula = fight('nebula', TICKS_PER_DAY - 2)
    expect(nebula.them).toBeCloseTo(open.them * SPACE_TERRAIN.nebulaAmbush)
    expect(nebula.me).toBeCloseTo(open.me)
  })

  it('an asteroid field gives every ship cover', () => {
    const open = fight(undefined)
    const field = fight('asteroids')
    expect(field.them).toBeCloseTo(open.them * SPACE_TERRAIN.asteroidCover)
    expect(field.me).toBeCloseTo(open.me * SPACE_TERRAIN.asteroidCover)
  })

  it('a fleet notes when it stops (only with space terrain)', () => {
    const route = (opts: Parameters<typeof newGame>[0]) => {
      const s = newGame(opts)
      const scout = Object.values(s.fleets).find((f) => f.owner === s.playerId)!
      const to = s.systems[scout.systemId].neighbours[0]
      return stepMany(run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: scout.id, to }), TICKS_PER_DAY * 10).fleets[scout.id]
    }
    expect(route({ spaceTerrain: true }).arrivedAt).toBeGreaterThan(0)
    expect(route({}).arrivedAt).toBeUndefined()
  })
})

describe('2D battles in a nebula or an asteroid field', () => {
  const battleIn = (terrain: SpaceTerrain, arrivedAt?: number) => {
    const s = edit(newGame({ spaceTerrain: true }), (d) => {
      d.fleets = {}
      const system = d.empires[d.empireOrder[1]].homeSystemId
      d.systems[system].terrain = terrain
      d.fleets['f-me' as never] = { id: 'f-me', owner: d.playerId, ships: [{ id: 'me-0', type: 'frigate', hull: 40 }], systemId: system, path: [], progress: 0 } as never
      d.fleets['f-them' as never] = { id: 'f-them', owner: d.empireOrder[1], ships: [{ id: 'them-0', type: 'frigate', hull: 40 }], systemId: system, path: [], progress: 0, ...(arrivedAt !== undefined ? { arrivedAt } : {}) } as never
    })
    return createBattle(s, s.empires[s.empireOrder[1]].homeSystemId, s.playerId)
  }

  it('a nebula shortens ranges and marks the ships lying in wait', () => {
    const open = createBattle(edit(newGame(), (d) => void (d.fleets = {})), newGame().empires[newGame().empireOrder[1]].homeSystemId, newGame().playerId)
    expect(open.rocks).toEqual([])
    const battle = battleIn('nebula', 0)
    expect(battle.ambushers).toEqual(['me-0'])
    expect(battle.units.find((u) => u.id === 'me-0')!.range).toBeCloseTo(230 * NEBULA_RANGE)
  })

  it('an asteroid field has rocks, and ships among them are in cover', () => {
    const battle = battleIn('asteroids')
    expect(battle.rocks.length).toBeGreaterThan(0)
    const rock = battle.rocks[0]
    expect(inCover(battle, rock)).toBe(true)
    expect(inCover(battle, { x: -1000, y: -1000 })).toBe(false)
  })
})
