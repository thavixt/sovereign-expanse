import { describe, expect, it } from 'vitest'
import { FREE_FLIGHT } from '../data/galaxy'
import { TICKS_PER_DAY } from '../data/time'
import { canJump, findPath, findRoute, fleetSpeed, freeFlightShortcuts, hopLength, medianLaneLength, routeDays } from '../fleets/movement'
import type { GameState, SystemId } from '../types'
import { edit, newGame, playerFleets, run, SEEDS, stepMany } from './helpers'

/** A game with free flight (or not) where the player has charted every system. */
function charted(freeFlight: boolean, seed = 'flight'): GameState {
  return edit(newGame({ seed, galaxySize: 'medium', freeFlight }), (d) => {
    const player = d.empires[d.playerId]
    for (const id of Object.keys(d.systems) as SystemId[]) player.knowledge[id] ??= 'explored'
  })
}

const distance = (s: GameState, a: SystemId, b: SystemId) => Math.hypot(s.systems[a].x - s.systems[b].x, s.systems[a].y - s.systems[b].y)

/** A pair of systems where flying straight beats the lanes: a shortcut across a gap. */
function shortcut(s: GameState): { from: SystemId; to: SystemId } | null {
  const player = s.empires[s.playerId]
  const ids = Object.keys(s.systems) as SystemId[]
  for (const from of ids) {
    for (const to of ids) {
      if (!canJump(s, player, from, to)) continue
      if (hopLength(s.systems, from, to) < findPath(s.systems, from, to)!.length) return { from, to }
    }
  }
  return null
}

describe('free flight', () => {
  it('is off unless chosen: routes are the lanes', () => {
    const s = charted(false)
    const player = s.empires[s.playerId]
    const [a, b] = Object.keys(s.systems) as SystemId[]
    expect(findRoute(s, player, a, b)).toEqual(findPath(s.systems, a, b))
    for (const from of Object.keys(s.systems) as SystemId[]) for (const to of Object.keys(s.systems) as SystemId[]) expect(canJump(s, player, from, to)).toBe(false)
  })

  it('jumps go to charted systems in range with no lane between them', () => {
    const s = charted(true)
    const player = s.empires[s.playerId]
    const range = FREE_FLIGHT.range * medianLaneLength(s.systems)
    const ids = Object.keys(s.systems) as SystemId[]
    for (const a of ids) {
      for (const b of ids) {
        const expected = a !== b && !s.systems[a].neighbours.includes(b) && distance(s, a, b) <= range
        expect(canJump(s, player, a, b)).toBe(expected)
      }
    }
    // Not into uncharted space.
    const [a, b] = ids.flatMap((x) => ids.map((y) => [x, y] as const)).find(([x, y]) => canJump(s, player, x, y))!
    const blind = edit(s, (d) => void delete d.empires[d.playerId].knowledge[b])
    expect(canJump(blind, blind.empires[blind.playerId], a, b)).toBe(false)
  })

  it('a jump takes slowdown × its length in median lanes; a lane takes one', () => {
    const s = charted(true)
    const [a] = Object.keys(s.systems) as SystemId[]
    const lane = s.systems[a].neighbours[0]
    expect(hopLength(s.systems, a, lane)).toBe(1)
    const far = (Object.keys(s.systems) as SystemId[]).find((id) => id !== a && !s.systems[a].neighbours.includes(id))!
    expect(hopLength(s.systems, a, far)).toBeCloseTo((FREE_FLIGHT.slowdown * distance(s, a, far)) / medianLaneLength(s.systems))
  })

  it('routes take a shortcut where it is faster, and the fleet flies it at its slower pace', () => {
    let found: { s: GameState; from: SystemId; to: SystemId } | null = null
    for (const seed of SEEDS) {
      const s = charted(true, seed)
      const pair = shortcut(s)
      if (pair) {
        found = { s, ...pair }
        break
      }
    }
    expect(found).not.toBeNull()
    const { from, to } = found!
    // The player's Scout, moved to the start of the shortcut.
    let s = edit(found!.s, (d) => {
      const scout = Object.values(d.fleets).find((f) => f.owner === d.playerId)!
      scout.systemId = from
    })
    const scout = playerFleets(s)[0]
    expect(findRoute(s, s.empires[s.playerId], from, to)).toEqual([to])
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: scout.id, to })
    const moving = s.fleets[scout.id]
    expect(moving.path).toEqual([to])
    const days = routeDays(s, moving)
    expect(days).toBeCloseTo(hopLength(s.systems, from, to) / fleetSpeed(moving, s.empires[s.playerId]))
    // Not there a tick early; there by the time it says.
    const ticks = Math.ceil(days * TICKS_PER_DAY)
    expect(stepMany(s, ticks - 1).fleets[scout.id].systemId).toBe(from)
    const arrived = stepMany(s, ticks).fleets[scout.id]
    expect(arrived.systemId).toBe(to)
    expect(arrived.path).toEqual([])
  })
})

describe('free flight shortcuts', () => {
  it('are the straight flights faster than the lanes, and only those', () => {
    const s = charted(true)
    const player = s.empires[s.playerId]
    let shown = 0
    let hidden = 0
    for (const from of Object.keys(s.systems) as SystemId[]) {
      const shortcuts = new Set(freeFlightShortcuts(s, player, from))
      for (const to of Object.keys(s.systems) as SystemId[]) {
        if (!canJump(s, player, from, to)) continue
        const lanes = findPath(s.systems, from, to)!.length
        expect(shortcuts.has(to)).toBe(hopLength(s.systems, from, to) < lanes)
        if (shortcuts.has(to)) shown++
        else hidden++
      }
    }
    // Some flights are worth it, some aren't.
    expect(shown).toBeGreaterThan(0)
    expect(hidden).toBeGreaterThan(0)
    expect(freeFlightShortcuts(charted(false), player, Object.keys(s.systems)[0] as SystemId)).toEqual([])
  })
})
