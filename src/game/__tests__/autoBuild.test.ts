import { describe, expect, it } from 'vitest'
import { AUTO_BUILD } from '../data/economy'
import { BUILDINGS } from '../data/buildings'
import { TICKS_PER_DAY } from '../data/time'
import { dailyAutoBuild, threatenedNow } from '../economy/autoBuild'
import { validateCommand } from '../commands'
import { secede } from '../events/unrest'
import { deserializeGame, serializeGame } from '../save'
import type { BuildMode, FleetId, GameState, ShipId } from '../types'
import { edit, homeworld, newGame, run, stepMany } from './helpers'

const rich = (s: GameState) => edit(s, (d) => void Object.assign(d.empires[d.playerId], { credits: 5000, alloys: 5000 }))
const withMode = (s: GameState, mode: BuildMode) => run(s, { type: 'setBuildMode', empireId: s.playerId, planetId: homeworld(s).id, mode })
const queued = (s: GameState) => homeworld(s).colony!.construction.map((o) => o.building)
/** Every building on the homeworld, finished or queued. */
const all = (s: GameState) => [...homeworld(s).surface.flatMap((t) => (t.building ? [t.building] : [])), ...queued(s)]

describe('colonies that build on their own', () => {
  it('start a building when their queue is empty, and manual ones don’t', () => {
    const s = rich(newGame())
    expect(queued(dailyAutoBuild(s))).toEqual([])
    const economy = dailyAutoBuild(withMode(s, 'economy'))
    expect(queued(economy)).toHaveLength(1)
    // One at a time.
    expect(queued(dailyAutoBuild(economy))).toHaveLength(1)
  })

  it('in defense mode put up Defense Batteries first', () => {
    let s = withMode(rich(newGame()), 'defense')
    // Plenty of people to staff them.
    s = edit(s, (d) => void (d.planets[homeworld(d).id].colony!.population = 20))
    s = dailyAutoBuild(s)
    expect(queued(s)).toEqual(['defenseBattery'])
    s = stepMany(s, (BUILDINGS.defenseBattery.days * AUTO_BUILD.defenseBatteries + 5) * TICKS_PER_DAY)
    expect(all(s).filter((b) => b === 'defenseBattery').length).toBeGreaterThanOrEqual(AUTO_BUILD.defenseBatteries)
  })

  it('in economy mode build no batteries without an enemy near, and never Shipyards', () => {
    let s = withMode(rich(newGame()), 'economy')
    s = edit(s, (d) => void (d.planets[homeworld(d).id].colony!.population = 20))
    s = stepMany(s, 200 * TICKS_PER_DAY)
    expect(all(s).filter((b) => b === 'defenseBattery')).toEqual([])
    expect(all(s).filter((b) => b === 'shipyard')).toHaveLength(1)
    expect(all(s).length).toBeGreaterThan(homeworld(newGame()).surface.filter((t) => t.building).length + 3)
  })

  it('leave the empire its reserve', () => {
    const s = withMode(edit(newGame(), (d) => void Object.assign(d.empires[d.playerId], { credits: AUTO_BUILD.reserveCredits + 10, alloys: 5000 })), 'economy')
    expect(queued(dailyAutoBuild(s))).toEqual([])
  })

  it('see threats only where the empire can see, and build batteries then', () => {
    const s0 = withMode(rich(newGame()), 'economy')
    const home = homeworld(s0).systemId
    const rival = s0.empireOrder.find((id) => id !== s0.playerId)!
    const raid = (d: GameState) => {
      d.fleets['raid' as FleetId] = { id: 'raid' as FleetId, owner: rival, ships: [{ id: 'r0' as ShipId, type: 'frigate', hull: 40 }], systemId: home, path: [], progress: 0 }
    }
    const seen = edit(s0, raid)
    expect(threatenedNow(seen, s0.playerId).has(home)).toBe(true)
    expect(queued(dailyAutoBuild(seen))).toEqual(['defenseBattery'])
    const unseen = edit(s0, (d) => {
      raid(d)
      d.empires[d.playerId].knowledge[home] = 'explored'
    })
    expect(threatenedNow(unseen, s0.playerId).size).toBe(0)
  })

  it('are only the owner’s to set, survive saving, and go back to manual on secession', () => {
    const s = withMode(newGame(), 'defense')
    const rival = s.empireOrder.find((id) => id !== s.playerId)!
    expect(validateCommand(s, { type: 'setBuildMode', empireId: rival, planetId: homeworld(s).id, mode: 'economy' })?.key).toBe('error.notYourColony')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
    expect(deserializeGame(serializeGame(edit(s, (d) => void (d.planets[homeworld(d).id].colony!.buildMode = 'lazy' as never))))).toBeNull()
    const seceded = secede(s, homeworld(s), rival)
    expect(seceded.planets[homeworld(s).id].colony!.buildMode).toBe('manual')
  })
})
