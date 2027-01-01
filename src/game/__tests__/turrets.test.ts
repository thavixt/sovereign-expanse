import { describe, expect, it } from 'vitest'
import { atBuildingLimit, validateCommand } from '../commands'
import { TURRET } from '../data/buildings'
import { colonyReport } from '../economy/economy'
import { turretCount } from '../economy/turrets'
import { captureColony } from '../combat/bombard'
import { deserializeGame, serializeGame } from '../save'
import type { Command, GameState } from '../types'
import { edit, homeworld, newGame, run, stepMany } from './helpers'
import { contextFor } from '../ai/context'
import { aiTurretCap, planTurrets } from '../ai/economy'

const DAY = 10
/** A new game whose player has Defense Turrets and money, and a Fortress on its homeworld. */
function ready(): GameState {
  return edit(newGame(), (d) => {
    const e = d.empires[d.playerId]
    e.techs = [...e.techs, 'hardenedHulls', 'planetaryShields', 'compositeArmor', 'defenseTurrets']
    e.credits = 5000
    e.alloys = 5000
    const free = homeworld(d).surface.findIndex((t) => t.terrain !== 'rough' && !t.building)
    homeworld(d).surface[free].building = 'defenseBattery'
  })
}
const tileOf = (s: GameState, building: string) => homeworld(s).surface.findIndex((t) => t.building === building)
const turret = (s: GameState, tile: number, corner: number): Command => ({ type: 'buildTurret', empireId: s.playerId, planetId: homeworld(s).id, tile, corner })

describe('defense turrets', () => {
  it('need the research, a building that is not a Fortress, and a free corner', () => {
    const s = ready()
    const mine = tileOf(s, 'mine')
    const untaught = edit(s, (d) => void (d.empires[d.playerId].techs = []))
    expect(validateCommand(untaught, turret(untaught, mine, 0))?.key).toBe('error.needsTech')
    expect(validateCommand(s, turret(s, tileOf(s, 'defenseBattery'), 0))?.key).toBe('error.noTurretHere')
    const empty = homeworld(s).surface.findIndex((t) => t.terrain !== 'rough' && !t.building)
    expect(validateCommand(s, turret(s, empty, 0))?.key).toBe('error.noBuilding')
    expect(validateCommand(s, turret(s, mine, 4))?.key).toBe('error.badOrder')
    const queued = run(s, turret(s, mine, 0))
    expect(validateCommand(queued, turret(queued, mine, 0))?.key).toBe('error.turretThere')
    expect(validateCommand(queued, turret(queued, mine, 1))).toBeNull()
  })

  it('are paid when queued and built in the construction queue', () => {
    const s = ready()
    const mine = tileOf(s, 'mine')
    const queued = run(s, turret(s, mine, 2))
    expect(queued.empires[s.playerId].credits).toBe(5000 - TURRET.credits)
    expect(queued.empires[s.playerId].alloys).toBe(5000 - TURRET.alloys)
    expect(homeworld(queued).colony!.construction.at(-1)).toMatchObject({ tile: mine, building: 'turret', corner: 2, daysLeft: TURRET.days })
    const done = stepMany(queued, TURRET.days * DAY)
    expect(homeworld(done).surface[mine].turrets).toBe(1 << 2)
    expect(turretCount(homeworld(done).surface[mine])).toBe(1)
    expect(homeworld(done).colony!.construction).toHaveLength(0)
  })

  it('refund when cancelled, and can be rushed', () => {
    const s = ready()
    const queued = run(s, turret(s, tileOf(s, 'mine'), 0))
    const cancelled = run(queued, { type: 'cancelConstruction', empireId: s.playerId, planetId: homeworld(s).id, index: 0 })
    expect(cancelled.empires[s.playerId].credits).toBe(5000)
    const rushed = run(queued, { type: 'rush', empireId: s.playerId, planetId: homeworld(s).id, queue: 'construction' })
    expect(homeworld(rushed).colony!.construction[0].daysLeft).toBe(1)
  })

  it('go with their building, and a turret queued on it is refunded', () => {
    let s = ready()
    const mine = tileOf(s, 'mine')
    s = stepMany(run(s, turret(s, mine, 0)), TURRET.days * DAY)
    s = run(s, turret(s, mine, 1))
    const credits = s.empires[s.playerId].credits
    const demolished = run(s, { type: 'demolish', empireId: s.playerId, planetId: homeworld(s).id, tile: mine })
    expect(homeworld(demolished).surface[mine].turrets ?? 0).toBe(0)
    expect(homeworld(demolished).colony!.construction.some((o) => o.building === 'turret')).toBe(false)
    expect(demolished.empires[s.playerId].credits).toBe(credits + TURRET.credits)
  })

  it('stay when the colony changes hands', () => {
    let s = ready()
    const mine = tileOf(s, 'mine')
    s = stepMany(run(s, turret(s, mine, 3)), TURRET.days * DAY)
    const taken = captureColony(s, homeworld(s), s.empireOrder[1], 1)
    expect(taken.planets[homeworld(s).id].surface[mine].turrets).toBe(1 << 3)
  })

  it('cost upkeep, and a queued one is no building', () => {
    let s = ready()
    const mine = tileOf(s, 'mine')
    const before = colonyReport(s, homeworld(s)).upkeep
    s = run(s, turret(s, mine, 0))
    expect(atBuildingLimit(homeworld(s), 'defenseBattery')).toBe(false)
    s = stepMany(s, TURRET.days * DAY)
    expect(colonyReport(s, homeworld(s)).upkeep).toBeCloseTo(before + TURRET.upkeep)
  })

  it('survive a save, and a bad corner is refused', () => {
    let s = ready()
    s = run(s, turret(s, tileOf(s, 'mine'), 1))
    expect(deserializeGame(serializeGame(s))).not.toBeNull()
    const done = stepMany(s, TURRET.days * DAY)
    expect(homeworld(deserializeGame(serializeGame(done))!).surface[tileOf(s, 'mine')].turrets).toBe(2)
    const bad = edit(done, (d) => void (homeworld(d).surface[tileOf(d, 'mine')].turrets = 16))
    expect(deserializeGame(serializeGame(bad))).toBeNull()
  })
})

describe('the AI and defense turrets', () => {
  it('puts turrets on the buildings of a threatened colony with its Fortresses up, one a turn, two a building', () => {
    const base = newGame()
    const id = base.empireOrder[1]
    let s = edit(base, (d) => {
      const e = d.empires[id]
      e.techs = [...e.techs, 'hardenedHulls', 'planetaryShields', 'compositeArmor', 'defenseTurrets']
      e.credits = 5000
      e.alloys = 5000
      const home = homeworld(d, id)
      const free = home.surface.map((t, i) => (t.terrain !== 'rough' && !t.building ? i : -1)).filter((i) => i >= 0)
      for (const i of free.slice(0, 2)) home.surface[i].building = 'defenseBattery'
    })
    const threatened = (st: GameState) => ({ ...contextFor(st, id), threatened: new Set([homeworld(st, id).systemId]) })
    s = planTurrets(threatened(s))
    const queue = homeworld(s, id).colony!.construction
    expect(queue).toHaveLength(1)
    expect(queue[0]).toMatchObject({ building: 'turret' })
    expect(homeworld(s, id).surface[queue[0].tile].building).not.toBe('defenseBattery')
    // Not threatened: nothing.
    expect(homeworld(planTurrets(contextFor(base, id)), id).colony!.construction).toHaveLength(0)
  })

  it('stops at AI_TURRETS_PER_BUILDING_SHARE of the colony’s buildings, on those nearest the landing edges', () => {
    // 12 buildings allow 12 turrets.
    expect(aiTurretCap(12)).toBe(12)
    const base = newGame({ largeSurfaces: true })
    const id = base.empireOrder[1]
    let s = edit(base, (d) => {
      const e = d.empires[id]
      e.techs = [...e.techs, 'hardenedHulls', 'planetaryShields', 'compositeArmor', 'defenseTurrets']
      e.credits = 100_000
      e.alloys = 100_000
      // A built-up colony: every free tile a Mine, two of them Fortresses.
      const home = homeworld(d, id)
      home.surface.forEach((t) => {
        if (t.terrain !== 'rough' && !t.building) t.building = 'mine'
      })
      const mines = home.surface.map((t, i) => (t.building === 'mine' ? i : -1)).filter((i) => i >= 0)
      for (const i of mines.slice(0, 2)) home.surface[i].building = 'defenseBattery'
    })
    const threatened = (st: GameState) => ({ ...contextFor(st, id), threatened: new Set([homeworld(st, id).systemId]) })
    // Many turns, each turret finished at once (the queue must be empty for the next).
    for (let turn = 0; turn < 120; turn++) {
      s = planTurrets(threatened(s))
      s = edit(s, (d) => {
        const home = homeworld(d, id)
        for (const o of home.colony!.construction) home.surface[o.tile].turrets = (home.surface[o.tile].turrets ?? 0) | (1 << o.corner!)
        home.colony!.construction = []
      })
    }
    const home = homeworld(s, id)
    const side = Math.sqrt(home.surface.length)
    const turreted = home.surface.map((t, i) => ({ n: turretCount(t), i })).filter((x) => x.n > 0)
    const buildings = home.surface.filter((t) => t.building).length
    expect(turreted.reduce((sum, x) => sum + x.n, 0)).toBe(aiTurretCap(buildings))
    // On the outermost columns it has buildings in.
    const edge = (i: number) => Math.min(i % side, side - 1 - (i % side))
    const untouched = home.surface.map((t, i) => (t.building && t.building !== 'defenseBattery' && !turretCount(t) ? edge(i) : Infinity))
    expect(Math.max(...turreted.map((x) => edge(x.i)))).toBeLessThanOrEqual(Math.min(...untouched))
  })
})
