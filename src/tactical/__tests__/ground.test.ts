import { describe, expect, it } from 'vitest'
import { BATTERY_TROOPS } from '../../game/data/combat'
import { TURRET } from '../../game/data/buildings'
import { GRAV } from '../../game/data/combat'
import { batteryCover, defendingTroops, groundBatteries } from '../../game/combat/combat'
import { validateCommand } from '../../game/commands'
import { SHIPS } from '../../game/data/ships'
import { TICKS_PER_DAY } from '../../game/data/time'
import { deserializeGame, serializeGame } from '../../game/save'
import { edit, homeworld, newGame, run, stepMany } from '../../game/__tests__/helpers'
import { stepMany as realStepMany } from '../../game/step'
import type { FleetId, GameState, PlanetId, ShipId, ShipType } from '../../game/types'
import { autoResolveGround, createGroundBattle, GROUND_UNITS, dealDamage, groundResult, groundTargetAt, orderGroundMove, orderGroundRaze, RETREAT_LOSS, retreatResult, TURRETS, turretPoint, updateGroundBattle } from '../ground'

/**
 * The player's fleet above the rival's homeworld, its defense down and its population set
 * (test setup). Returns the state and the ids involved.
 */
function landing(transports: number, population: number, extra: ShipType[] = ['frigate']) {
  const base = newGame()
  const rival = base.empireOrder[1]
  const s = edit(base, (d) => {
    d.fleets = {}
    const home = Object.values(d.planets).find((p) => p.colony?.owner === rival)!
    home.colony!.defense = 0
    home.colony!.population = population
    const types: ShipType[] = [...Array.from({ length: transports }, () => 'troopTransport' as const), ...extra]
    d.fleets['mine' as FleetId] = {
      id: 'mine' as FleetId,
      owner: d.playerId,
      ships: types.map((type, i) => ({ id: `mine-${i}` as ShipId, type, hull: SHIPS[type].hull })),
      systemId: home.systemId,
      path: [],
      progress: 0,
    }
  })
  return { s, rival, planetId: homeworld(s, rival).id, fleetId: 'mine' as FleetId }
}

const invadeIn2D = (s: GameState, fleetId: FleetId, planetId: PlanetId) =>
  run(s, { type: 'invade', empireId: s.playerId, fleetId, planetId, tactical: true })

describe('pending ground battles', () => {
  it('wait for the player, holding the landing fleet and stopping time', () => {
    const { s, planetId, fleetId } = landing(4, 4)
    const after = invadeIn2D(s, fleetId, planetId)
    expect(after.pendingInvasions).toEqual([{ fleetId, planetId }])
    // Nothing is decided yet.
    expect(after.planets[planetId].colony!.owner).not.toBe(s.playerId)
    expect(after.fleets[fleetId].ships).toHaveLength(5)
    expect(stepMany(after, TICKS_PER_DAY).tick).toBe(after.tick)
    expect(validateCommand(after, { type: 'stopFleet', empireId: s.playerId, fleetId })?.key).toBe('error.fleetInBattle')
    expect(validateCommand(after, { type: 'invade', empireId: s.playerId, fleetId, planetId })?.key).toBe('error.fleetInBattle')
    expect(deserializeGame(serializeGame(after))).toEqual(after)
  })

  it('settle like simulated invasions: a win captures, survivors reboard', () => {
    const { s, planetId, fleetId } = landing(4, 4)
    let after = invadeIn2D(s, fleetId, planetId)
    after = run(after, { type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft: 11.5, defendersLeft: 0 })
    expect(after.pendingInvasions).toEqual([])
    expect(after.planets[planetId].colony!.owner).toBe(s.playerId)
    // 11 survivors crew two transports.
    expect(after.fleets[fleetId].ships.filter((sh) => sh.type === 'troopTransport')).toHaveLength(2)
  })

  it('a retreat brings survivors back and costs the colony its fallen defenders', () => {
    const { s, rival, planetId, fleetId } = landing(4, 10)
    let after = invadeIn2D(s, fleetId, planetId)
    after = run(after, { type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft: 10, defendersLeft: 6 })
    expect(after.planets[planetId].colony).toMatchObject({ owner: rival, population: 6 })
    expect(after.fleets[fleetId].ships.filter((sh) => sh.type === 'troopTransport')).toHaveLength(2)
    expect(after.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.invasionRetreated')).toBe(true)
  })

  it('rejects results that gain troops', () => {
    const { s, planetId, fleetId } = landing(2, 4)
    const after = invadeIn2D(s, fleetId, planetId)
    const result = (troopsLeft: number, defendersLeft: number) =>
      validateCommand(after, { type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft, defendersLeft })?.key
    expect(result(11, 0)).toBe('error.invalidBattleResult')
    expect(result(5, 5)).toBe('error.invalidBattleResult')
    expect(result(Number.NaN, 0)).toBe('error.invalidBattleResult')
    expect(result(10, 0)).toBeUndefined()
  })

  it('lets rivals invade a player who fights on the ground, and waits for the player', () => {
    // AI against AI, with the player's colonies defended in 2D: run until a rival invades the
    // player (or give up after a long game).
    let s = edit(newGame({ seed: 'ground-ai', galaxySize: 'small', rivals: 1, difficulty: 'hard' }), () => {})
    let waited = false
    for (let day = 0; day < 1500 && !s.outcome; day++) {
      s = realStepMany(s, TICKS_PER_DAY, undefined, null, s.playerId)
      if (s.pendingInvasions.length > 0) {
        waited = true
        const pending = s.pendingInvasions[0]
        expect(s.fleets[pending.fleetId].owner).not.toBe(s.playerId)
        expect(s.planets[pending.planetId].colony!.owner).toBe(s.playerId)
        break
      }
    }
    // Some seeds never get that far; when one does, it must have waited.
    if (waited) expect(realStepMany(s, TICKS_PER_DAY, undefined, null, s.playerId).tick).toBe(s.tick)
  })
})

describe('the ground battle engine', () => {
  it('lands one tank per transport and raises militia from the population', () => {
    const { s, planetId, fleetId } = landing(3, 6.5)
    const battle = createGroundBattle(invadeIn2D(s, fleetId, planetId), fleetId, planetId, s.playerId)
    expect(battle.playerSide).toBe('invaders')
    // The world, for the battlefield's art: its type, and its id as the seed for the details.
    expect(battle.planetType).toBe(s.planets[planetId].type)
    expect(battle.seed).toBe(planetId)
    // Whose colony it is, for its buildings' colour and architecture.
    expect(battle.defender).toBe(s.planets[planetId].colony!.owner)
    expect(battle.star).toBe(s.systems[s.planets[planetId].systemId].star)
    expect(battle.units.filter((u) => u.kind === 'tank')).toHaveLength(3)
    expect(battle.units.filter((u) => u.kind === 'militia')).toHaveLength(7)
    expect(groundResult(battle)).toEqual({ troopsLeft: 15, defendersLeft: expect.closeTo(6.5, 6), buildingsLost: [], turretsLost: [] })
  })

  it('lets the bigger force win, with losses', () => {
    // 20 troops against 10 defenders.
    const { s, planetId, fleetId } = landing(4, 10)
    const battle = createGroundBattle(invadeIn2D(s, fleetId, planetId), fleetId, planetId, s.playerId)
    autoResolveGround(battle)
    expect(battle.ended).toBe('victory')
    const { troopsLeft, defendersLeft } = groundResult(battle)
    expect(defendersLeft).toBe(0)
    expect(troopsLeft).toBeGreaterThan(0)
    expect(troopsLeft).toBeLessThan(19)
  })

  it('lets a strong garrison hold', () => {
    const { s, planetId, fleetId } = landing(1, 20)
    const battle = createGroundBattle(invadeIn2D(s, fleetId, planetId), fleetId, planetId, s.playerId)
    autoResolveGround(battle)
    expect(battle.ended).toBe('defeat')
    expect(groundResult(battle).troopsLeft).toBe(0)
  })

  it('moves units on orders, and its result is accepted by the game', () => {
    const { s, planetId, fleetId } = landing(4, 6)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, state.playerId)
    const tank = battle.units.find((u) => u.kind === 'tank')!
    const start = { x: tank.x, y: tank.y }
    orderGroundMove(battle, [tank.id], 600, 360)
    for (let i = 0; i < 20; i++) updateGroundBattle(battle, 0.05)
    expect(Math.hypot(tank.x - start.x, tank.y - start.y)).toBeGreaterThan(10)
    autoResolveGround(battle)
    const { troopsLeft, defendersLeft } = groundResult(battle)
    const after = run(state, { type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft, defendersLeft })
    expect(after.pendingInvasions).toEqual([])
  })
})

/** The landing above, with `batteries` staffed Defense Batteries on the rival's homeworld (on even, empty, open tiles). */
function fortified(transports: number, population: number, batteries: number) {
  const { s, rival, planetId, fleetId } = landing(transports, population)
  const state = edit(s, (d) => {
    let placed = 0
    d.planets[planetId].surface.forEach((t, i) => {
      if (placed < batteries && !t.building && t.terrain !== 'rough' && i % 2 === 0) {
        t.building = 'defenseBattery'
        t.builtAt = -1
        placed++
      }
    })
  })
  const tiles = state.planets[planetId].surface.flatMap((t, i) => (t.building === 'defenseBattery' ? [i] : []))
  return { s: state, rival, planetId, fleetId, tiles }
}

describe('Defense Batteries in invasions', () => {
  it('cover their tile and the eight around it', () => {
    expect(batteryCover(5, 12)).toEqual([6, 7, 8, 11, 12, 13, 16, 17, 18])
    expect(batteryCover(5, 0)).toEqual([0, 1, 5, 6])
    expect(batteryCover(4, 7)).toEqual([2, 3, 6, 7, 10, 11])
  })

  it('count as defenders while staffed', () => {
    const { s, planetId } = fortified(1, 6, 2)
    expect(groundBatteries(s, s.planets[planetId])).toHaveLength(2)
    expect(defendingTroops(s, s.planets[planetId])).toBe(6 + 2 * BATTERY_TROOPS)
    // Unstaffed (the newest buildings, with one worker for the older ones), they don't fight.
    const empty = edit(s, (d) => {
      d.planets[planetId].colony!.population = 1
      for (const t of d.planets[planetId].surface) if (t.building === 'defenseBattery') t.builtAt = 1e9
    })
    expect(defendingTroops(empty, empty.planets[planetId])).toBe(1)
  })

  it('in a simulated invasion: all destroyed when it wins, a share when it fails', () => {
    const won = fortified(4, 6, 2)
    let after = run(won.s, { type: 'invade', empireId: won.s.playerId, fleetId: won.fleetId, planetId: won.planetId })
    expect(after.planets[won.planetId].colony!.owner).toBe(won.s.playerId)
    expect(after.planets[won.planetId].surface.some((t) => t.building === 'defenseBattery')).toBe(false)
    // 10 troops against 14 defenders: they break 10 of the 14, so one battery of two falls.
    const failed = fortified(2, 6, 2)
    after = run(failed.s, { type: 'invade', empireId: failed.s.playerId, fleetId: failed.fleetId, planetId: failed.planetId })
    expect(after.planets[failed.planetId].colony!.owner).toBe(failed.rival)
    expect(after.planets[failed.planetId].surface.filter((t) => t.building === 'defenseBattery')).toHaveLength(1)
  })

  it('fire from their tiles in 2D, and those destroyed are gone from the colony', () => {
    const { s, planetId, fleetId, tiles } = fortified(5, 6, 2)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    const turrets = battle.units.filter((u) => u.kind === 'battery')
    expect(turrets.map((u) => u.tile)).toEqual(tiles)
    expect(battle.liveTiles).toEqual(tiles)
    const where = turrets.map((u) => ({ x: u.x, y: u.y }))
    for (let i = 0; i < 40; i++) updateGroundBattle(battle, 0.1)
    // They never move.
    battle.units.filter((u) => u.kind === 'battery').forEach((u) => expect({ x: u.x, y: u.y }).toEqual(where[turrets.indexOf(u)]))
    autoResolveGround(battle)
    expect(battle.ended).toBe('victory')
    const result = groundResult(battle)
    expect(result.buildingsLost.sort()).toEqual([...tiles].sort())
    const after = run(state, { type: 'resolveInvasion', empireId: s.playerId, planetId, ...result })
    expect(after.planets[planetId].colony!.owner).toBe(s.playerId)
    expect(after.planets[planetId].surface.some((t) => t.building === 'defenseBattery')).toBe(false)
  })

  it('end 2D battles close to the simulated rule', () => {
    // 14 defenders (6 people, 2 batteries): 10 troops fail, 20 win.
    for (const [transports, outcome] of [[2, 'defeat'], [4, 'victory']] as const) {
      const { s, planetId, fleetId } = fortified(transports, 6, 2)
      const battle = createGroundBattle(invadeIn2D(s, fleetId, planetId), fleetId, planetId, s.playerId)
      autoResolveGround(battle)
      expect(battle.ended).toBe(outcome)
    }
  })

  it('reject results that make buildings up', () => {
    const { s, planetId, fleetId, tiles } = fortified(4, 6, 2)
    const state = invadeIn2D(s, fleetId, planetId)
    const key = (defendersLeft: number, buildingsLost: number[]) =>
      validateCommand(state, { type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft: 5, defendersLeft, buildingsLost })?.key
    expect(key(2 * BATTERY_TROOPS, [])).toBeUndefined()
    expect(key(0, tiles)).toBeUndefined()
    // A tile without a building, one twice, or no defenders left with a battery still standing.
    const empty = state.planets[planetId].surface.findIndex((t) => !t.building)
    expect(key(0, [...tiles, empty])).toBe('error.invalidBattleResult')
    expect(key(0, [tiles[0], tiles[0]])).toBe('error.invalidBattleResult')
    expect(key(0, [tiles[0]])).toBe('error.invalidBattleResult')
  })
})

describe('buildings on the battlefield', () => {
  it('stand in the invaders’ way, who go round them; defenders garrison them', () => {
    const { s, planetId, fleetId } = landing(4, 6)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    expect(battle.obstacles.length).toBe(state.planets[planetId].surface.filter((t) => t.building).length)
    // Every tank sent to the far side of a building ends up there without ever driving through one.
    const tank = battle.units.find((u) => u.kind === 'tank')!
    const wall = battle.obstacles[0]
    const goal = { x: wall.x + (wall.x - tank.x) * 0.6, y: wall.y + (wall.y - tank.y) * 0.6 }
    // Only the tank, and a harmless defender far off (the battle would be over without one).
    const dummy = battle.units.find((u) => u.side === 'defenders')!
    Object.assign(dummy, { x: 1190, y: 710, hp: 1e9, damage: 0, order: { kind: 'hold', x: 1190, y: 710 } })
    battle.units = [tank, dummy]
    orderGroundMove(battle, [tank.id], goal.x, goal.y)
    for (let i = 0; i < 600 && tank.order?.kind === 'move'; i++) {
      updateGroundBattle(battle, 0.05)
      for (const o of battle.obstacles) expect(Math.hypot(tank.x - o.x, tank.y - o.y)).toBeGreaterThan(o.r)
    }
    expect(tank.order?.kind).toBe('hold')
    // Militia start at (and inside) their buildings.
    const fresh = createGroundBattle(state, fleetId, planetId, s.playerId)
    expect(fresh.units.some((u) => u.kind === 'militia' && fresh.obstacles.some((o) => Math.hypot(u.x - o.x, u.y - o.y) < o.r))).toBe(true)
  })

  it('block shots, except a battery’s; a destroyed battery stops blocking', () => {
    const { s, planetId, fleetId } = fortified(4, 6, 1)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    const wall = battle.obstacles.find((o) => !battle.liveTiles.includes(o.tile))!
    const tank = battle.units.find((u) => u.kind === 'tank')!
    const militia = battle.units.find((u) => u.kind === 'militia')!
    // A tank and a militia unit on opposite sides of a building, in range of each other: neither fires.
    battle.units = [tank, militia]
    battle.allOut = true
    Object.assign(tank, { x: wall.x - wall.r - 30, y: wall.y, order: { kind: 'hold', x: wall.x - wall.r - 30, y: wall.y } })
    Object.assign(militia, { x: wall.x + wall.r + 30, y: wall.y, order: { kind: 'hold', x: wall.x + wall.r + 30, y: wall.y } })
    for (let i = 0; i < 40; i++) updateGroundBattle(battle, 0.05)
    expect(battle.shots).toHaveLength(0)
    expect(tank.hp).toBe(tank.maxHp)
    // A battery is destroyed: its building no longer stands in the way.
    const fight = createGroundBattle(state, fleetId, planetId, s.playerId)
    const battery = fight.units.find((u) => u.kind === 'battery')!
    battery.hp = 0
    updateGroundBattle(fight, 0.05)
    expect(fight.obstacles.some((o) => o.tile === battery.tile)).toBe(false)
  })
})

describe('Defense Battery turrets', () => {
  const setup = () => {
    const { s, planetId, fleetId } = fortified(4, 6, 1)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    const battery = battle.units.find((u) => u.kind === 'battery')!
    const tank = battle.units.find((u) => u.kind === 'tank')!
    return { battle, battery, tank }
  }

  it('are four, sharing the building’s hit points', () => {
    const { battery } = setup()
    expect(battery.turrets).toHaveLength(TURRETS)
    expect(battery.turrets!.reduce((sum, t) => sum + t.hp, 0)).toBeCloseTo(battery.hp)
  })

  it('take a hit on the building together, and one aimed at a turret only from close range', () => {
    const { battle, battery, tank } = setup()
    const share = battery.maxHp / TURRETS
    // From afar: aimed at a turret or not, the building spreads it.
    Object.assign(tank, { x: battery.x - 200, y: battery.y })
    dealDamage(battle, tank, battery, 8, 0)
    expect(battery.turrets!.map((t) => t.hp)).toEqual(Array(TURRETS).fill(share - 2))
    // Close up: that turret alone; emptied, it is silenced, and the building is the rest.
    const corner = turretPoint(battle, battery, 0)
    Object.assign(tank, { x: battery.x - 50, y: corner.y })
    dealDamage(battle, tank, battery, 1e6, 0)
    expect(battery.turrets!.map((t) => t.hp)).toEqual([0, share - 2, share - 2, share - 2])
    expect(battery.hp).toBeCloseTo(3 * (share - 2))
    // Spread damage passes over what a silenced turret can't take; the last of it brings the building down.
    dealDamage(battle, tank, battery, 1e6)
    expect(battery.hp).toBe(0)
    updateGroundBattle(battle, 0.05)
    expect(battle.units).not.toContain(battery)
  })

  it('fire only while manned, and can be picked out at the pointer', () => {
    const { battle, battery } = setup()
    for (const [i, t] of battery.turrets!.entries()) if (i > 0) t.hp = 0
    battery.hp = battery.turrets![0].hp
    const at = turretPoint(battle, battery, 0)
    expect(groundTargetAt(battle, at.x, at.y)).toEqual({ unit: battery, turret: 0 })
    // A silenced turret is no target: the building is.
    const dead = turretPoint(battle, battery, 3)
    expect(groundTargetAt(battle, dead.x, dead.y)?.turret).toBeUndefined()
    // Only the manned turret shoots.
    battle.allOut = true
    const invader = battle.units.find((u) => u.kind === 'tank')!
    Object.assign(invader, { x: battery.x + 60, y: battery.y + 60, order: { kind: 'hold', x: battery.x + 60, y: battery.y + 60 }, hp: 1e9 })
    battle.units = [battery, invader]
    const shots: { x1: number; y1: number }[] = []
    for (let i = 0; i < 60; i++) {
      updateGroundBattle(battle, 0.05)
      shots.push(...battle.shots.filter((sh) => sh.kind === 'battery' && sh.age < 0.06))
    }
    expect(shots.length).toBeGreaterThan(0)
    for (const sh of shots) expect([sh.x1, sh.y1]).toEqual([at.x, at.y])
  })
})

describe('razing buildings and retreating', () => {
  it('give every building but a manned battery hit points below the battery’s, and nobody shoots them on their own', () => {
    const { s, planetId, fleetId } = fortified(5, 6, 1)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    const battery = battle.units.find((u) => u.kind === 'battery')!
    expect(battle.structures.map((st) => st.tile).sort()).toEqual(battle.obstacles.map((o) => o.tile).filter((tile) => tile !== battery.tile).sort())
    for (const st of battle.structures) expect(st.maxHp).toBeLessThan(battery.maxHp)
    autoResolveGround(battle)
    expect(battle.ruins).toEqual([])
    for (const st of battle.structures) expect(st.hp).toBe(st.maxHp)
  })

  it('raze a building on the invader’s order: gone from the battle and the colony, both sides told', () => {
    const { s, rival, planetId, fleetId } = landing(4, 4)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    const target = battle.structures.find((st) => st.building === 'shipyard')!
    // Defenders kept out of it, so only the order matters.
    for (const u of battle.units) if (u.side === 'defenders') Object.assign(u, { x: 1190, y: 710, hp: 1e9, damage: 0, order: { kind: 'hold', x: 1190, y: 710 } })
    const tanks = battle.units.filter((u) => u.kind === 'tank').map((u) => u.id)
    orderGroundRaze(battle, tanks, target.tile)
    for (let i = 0; i < 1200 && !battle.ruins.includes(target.tile); i++) updateGroundBattle(battle, 0.05)
    expect(battle.ruins).toEqual([target.tile])
    expect(battle.obstacles.some((o) => o.tile === target.tile)).toBe(false)
    // The defenders as they were (they only had to keep out of it).
    for (const u of battle.units) if (u.side === 'defenders') u.hp = u.maxHp
    const result = retreatResult(battle)
    expect(result.buildingsLost).toEqual([target.tile])
    const after = run(state, { type: 'resolveInvasion', empireId: s.playerId, planetId, ...result })
    expect(after.planets[planetId].surface[target.tile].building).toBeNull()
    expect(after.planets[planetId].colony!.owner).toBe(rival)
    const told = after.log.filter((e) => e.message.key === 'log.buildingsDestroyed').map((e) => e.empireId)
    expect(told.sort()).toEqual([s.playerId, rival].sort())
  })

  it('cost the rearguard when retreating: a share rolled for each invasion', () => {
    const { s, planetId, fleetId } = landing(4, 4)
    const state = invadeIn2D(s, fleetId, planetId)
    const battle = createGroundBattle(state, fleetId, planetId, s.playerId)
    expect(battle.retreatLoss).toBeGreaterThanOrEqual(RETREAT_LOSS.min)
    expect(battle.retreatLoss).toBeLessThanOrEqual(RETREAT_LOSS.max)
    expect(retreatResult(battle).troopsLeft).toBeCloseTo(groundResult(battle).troopsLeft * (1 - battle.retreatLoss))
    // A defender can't raze its own colony.
    const defending = { ...battle, playerSide: 'defenders' as const, units: battle.units.map((u) => ({ ...u })) }
    orderGroundRaze(defending, defending.units.map((u) => u.id), battle.structures[0].tile)
    expect(defending.units.some((u) => u.order?.kind === 'raze')).toBe(false)
  })
})

describe('defense turrets in invasions', () => {
  /** The rival's homeworld with turrets: two on its Mine (corners 0 and 3). */
  function turreted(transports: number, population: number) {
    const l = landing(transports, population)
    const s = edit(l.s, (d) => {
      const home = d.planets[l.planetId]
      home.surface[home.surface.findIndex((t) => t.building === 'mine')].turrets = 0b1001
    })
    const mine = s.planets[l.planetId].surface.findIndex((t) => t.building === 'mine')
    return { ...l, s, mine, turrets: [mine * 4, mine * 4 + 3] }
  }

  it('count as defenders, one troop each', () => {
    const plain = landing(4, 4)
    const { s, planetId } = turreted(4, 4)
    expect(defendingTroops(s, s.planets[planetId])).toBeCloseTo(defendingTroops(plain.s, plain.s.planets[planetId]) + 2 * TURRET.troops)
  })

  it('all fall in a won simulated invasion', () => {
    const { s, planetId, fleetId, mine } = turreted(6, 4)
    const after = run(s, { type: 'invade', empireId: s.playerId, fleetId, planetId })
    expect(after.planets[planetId].colony!.owner).toBe(s.playerId)
    expect(after.planets[planetId].surface[mine].turrets ?? 0).toBe(0)
  })

  it('stand at their corners in 2D, never moving', () => {
    const { s, planetId, fleetId, mine } = turreted(4, 4)
    const battle = createGroundBattle(invadeIn2D(s, fleetId, planetId), fleetId, planetId, s.playerId)
    const guns = battle.units.filter((u) => u.kind === 'turret')
    expect(guns.map((u) => [u.tile, u.corner])).toEqual([[mine, 0], [mine, 3]])
    const at = new Map(guns.map((u) => [u.id, [u.x, u.y]]))
    orderGroundMove(battle, guns.map((u) => u.id), 10, 10)
    for (let i = 0; i < 30; i++) updateGroundBattle(battle, 0.1)
    for (const u of battle.units.filter((x) => x.kind === 'turret')) expect([u.x, u.y]).toEqual(at.get(u.id))
  })

  it('lost in 2D are gone from the colony; a result naming turrets it has not is refused', () => {
    const { s, planetId, fleetId, mine, turrets } = turreted(4, 10)
    const pending = invadeIn2D(s, fleetId, planetId)
    const result = (turretsLost: number[], defendersLeft = 8) =>
      ({ type: 'resolveInvasion', empireId: s.playerId, planetId, troopsLeft: 5, defendersLeft, turretsLost }) as const
    expect(validateCommand(pending, result([mine * 4 + 1]))?.key).toBe('error.invalidBattleResult')
    expect(validateCommand(pending, result([turrets[0], turrets[0]]))?.key).toBe('error.invalidBattleResult')
    // One turret still standing counts among the defenders left.
    expect(validateCommand(pending, result([turrets[0]], 0.5))?.key).toBe('error.invalidBattleResult')
    const after = run(pending, result([turrets[0]]))
    expect(after.planets[planetId].surface[mine].turrets).toBe(1 << 3)
  })
})

describe('anti-gravity tanks', () => {
  /** Two Troop Transports and two Grav Transports over the rival's homeworld. */
  function mixed(population = 4) {
    const l = landing(2, population, ['gravTransport', 'gravTransport', 'frigate'])
    return { ...l, battle: createGroundBattle(invadeIn2D(l.s, l.fleetId, l.planetId), l.fleetId, l.planetId, l.s.playerId) }
  }

  it('land one per Grav Transport beside the tanks, weaker but full of troops', () => {
    const { battle } = mixed()
    const grav = battle.units.filter((u) => u.kind === 'gravTank')
    const tanks = battle.units.filter((u) => u.kind === 'tank')
    expect(grav).toHaveLength(2)
    expect(tanks).toHaveLength(2)
    // Troops 0.8 of a tank's, hit points 0.7 of a tank's of those troops.
    expect(grav[0].maxHp).toBeCloseTo(tanks[0].maxHp * GRAV.troopsShare * GRAV.toughness)
    // Untouched, they count every troop they landed.
    expect(groundResult(battle).troopsLeft).toBeCloseTo(2 * 5 + 2 * 5 * GRAV.troopsShare)
  })

  it('cross rough ground at full speed and fly over buildings', () => {
    const { battle } = mixed()
    const grav = battle.units.find((u) => u.kind === 'gravTank')!
    const tank = battle.units.find((u) => u.kind === 'tank')!
    const building = battle.obstacles[0]
    // Sent straight at the middle of a building: the grav tank ends on it, the tank at its edge.
    // Apart, so they don't push each other while the speed is measured.
    grav.x = building.x - 120
    grav.y = building.y
    tank.x = building.x - 120
    tank.y = building.y + 150
    // One defender far off in a corner, holding its post, so the battle goes on.
    const guard = battle.units.find((u) => u.side === 'defenders')!
    guard.x = building.x > 600 ? 20 : 1180
    guard.y = building.y > 360 ? 20 : 700
    battle.units = [grav, tank, guard]
    battle.tiles = battle.tiles.map((t) => ({ ...t, terrain: 'rough' as const }))
    orderGroundMove(battle, [grav.id], building.x, building.y)
    orderGroundMove(battle, [tank.id], building.x, building.y)
    const start = grav.x
    updateGroundBattle(battle, 0.5)
    // Full speed on rough ground: 0.5 s at 1.3 × a tank's speed.
    expect(grav.x - start).toBeCloseTo(0.5 * GROUND_UNITS.tank.speed * GRAV.speed, 0)
    for (let i = 0; i < 60; i++) updateGroundBattle(battle, 0.1)
    expect(Math.hypot(grav.x - building.x, grav.y - building.y)).toBeLessThan(building.r)
    expect(Math.hypot(tank.x - building.x, tank.y - building.y)).toBeGreaterThanOrEqual(building.r)
  })
})

describe('the tank upgrades', () => {
  const UPGRADES = ['improvedDrives', 'gravTanks', 'tankPlating', 'heavyCannons', 'fireControl'] as const
  const upgraded = (s: GameState, empire: string) =>
    edit(s, (d) => void (d.empires[empire as keyof typeof d.empires].techs = [...d.empires[empire as keyof typeof d.empires].techs, ...UPGRADES]))

  it('make troops count for more in a simulated invasion', () => {
    // 2 transports (10 troops) against 12 defenders: lost without the upgrades, won with both (10 × 1.15² = 13.2).
    const plain = landing(2, 12, [])
    expect(run(plain.s, { type: 'invade', empireId: plain.s.playerId, fleetId: plain.fleetId, planetId: plain.planetId }).planets[plain.planetId].colony!.owner).toBe(plain.rival)
    const s = upgraded(plain.s, plain.s.playerId)
    const after = run(s, { type: 'invade', empireId: s.playerId, fleetId: plain.fleetId, planetId: plain.planetId })
    expect(after.planets[plain.planetId].colony!.owner).toBe(s.playerId)
  })

  it('give tanks and turrets more hit points, damage and range in 2D, troops still counted in full', () => {
    const l = landing(2, 4, [])
    const place = (s: GameState) => edit(s, (d) => void (d.planets[l.planetId].surface[d.planets[l.planetId].surface.findIndex((t) => t.building === 'mine')].turrets = 1))
    const battle = (s: GameState) => createGroundBattle(invadeIn2D(s, l.fleetId, l.planetId), l.fleetId, l.planetId, s.playerId)
    const before = battle(place(l.s))
    const after = battle(place(upgraded(upgraded(l.s, l.s.playerId), l.rival)))
    for (const kind of ['tank', 'turret'] as const) {
      const a = before.units.find((u) => u.kind === kind)!
      const b = after.units.find((u) => u.kind === kind)!
      expect(b.maxHp).toBeCloseTo(a.maxHp * 1.25)
      expect(b.damage).toBeCloseTo(a.damage * 1.25)
      expect(b.range).toBeCloseTo(a.range! * 1.25)
    }
    expect(groundResult(after).troopsLeft).toBeCloseTo(10)
  })
})
