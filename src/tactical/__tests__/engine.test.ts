import { describe, expect, it } from 'vitest'
import { applyCommand, validateCommand } from '../../game/commands'
import { SHIPS } from '../../game/data/ships'
import { TICKS_PER_DAY } from '../../game/data/time'
import { edit, newGame, stepMany } from '../../game/__tests__/helpers'
import { stepMany as realStepMany } from '../../game/step'
import type { EmpireId, FleetId, GameState, ShipId, ShipType, SystemId } from '../../game/types'
import { ARENA, autoResolve, battleResult, createBattle, GUNS, orderAttack, orderMove, REVEAL_SECONDS, unitAt, updateBattle } from '../engine'
import { SHIP_SIZE } from '../shipShapes'
import { SHIP_TYPES } from '../../game/types'

/** The player's and a rival's ships stopped together in an empty system (test setup). */
function clash(mine: ShipType[], theirs: ShipType[]): { s: GameState; at: SystemId; rival: EmpireId } {
  const base = newGame()
  const rival = base.empireOrder[1]
  const at = (Object.keys(base.systems) as SystemId[]).find(
    (id) => base.systems[id].planetIds.every((p) => !base.planets[p].colony) && !Object.values(base.fleets).some((f) => f.systemId === id),
  )!
  const s = edit(base, (d) => {
    d.fleets = {}
    const add = (id: string, owner: EmpireId, types: ShipType[]) => {
      d.fleets[id as FleetId] = {
        id: id as FleetId,
        owner,
        ships: types.map((type, i) => ({ id: `${id}-${i}` as ShipId, type, hull: SHIPS[type].hull })),
        systemId: at,
        path: [],
        progress: 0,
      }
    }
    add('mine', d.playerId, mine)
    add('theirs', rival, theirs)
  })
  return { s, at, rival }
}

describe('2D battles in the simulation', () => {
  it('wait for the player instead of being simulated, and stop time until resolved', () => {
    const { s, at } = clash(['frigate', 'frigate'], ['frigate'])
    const waiting = realStepMany(s, TICKS_PER_DAY, () => false, s.playerId)
    expect(waiting.pendingBattles).toEqual([at])
    expect(waiting.fleets['theirs' as FleetId].ships[0].hull).toBe(SHIPS.frigate.hull) // nobody was shot
    expect(waiting.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.battleStarted')).toBe(true)
    // Frozen: no time passes while the battle waits.
    expect(realStepMany(waiting, 50, () => false, s.playerId)).toBe(waiting)
  })

  it('hold every fleet in the system until resolved (no slipping away, AI or player)', () => {
    const { s, at, rival } = clash(['frigate'], ['frigate'])
    const waiting = realStepMany(s, TICKS_PER_DAY, () => false, s.playerId)
    const away = waiting.systems[at].neighbours[0]
    expect(validateCommand(waiting, { type: 'moveFleet', empireId: rival, fleetId: 'theirs' as FleetId, to: away })?.key).toBe('error.fleetInBattle')
    expect(validateCommand(waiting, { type: 'moveFleet', empireId: s.playerId, fleetId: 'mine' as FleetId, to: away })?.key).toBe('error.fleetInBattle')
    // With the rivals' AI running too, the battle still has both sides when the player gets to it.
    const withAi = realStepMany(s, TICKS_PER_DAY * 5, undefined, s.playerId)
    expect(withAi.pendingBattles).toEqual([at])
    expect(withAi.fleets['theirs' as FleetId].path).toEqual([])
  })

  it('are simulated as before when nobody fights in 2D', () => {
    const { s } = clash(['frigate', 'frigate'], ['frigate'])
    const after = stepMany(s, TICKS_PER_DAY)
    expect(after.pendingBattles).toEqual([])
    expect(after.battleReports.length + Object.keys(after.battles).length).toBeGreaterThan(0)
  })

  it('apply the 2D result: losses, damage, a battle report, and time moves on', () => {
    const { s, at, rival } = clash(['frigate', 'frigate'], ['frigate', 'scout'])
    const waiting = realStepMany(s, TICKS_PER_DAY, () => false, s.playerId)
    const hulls = { 'mine-0': 12, 'theirs-0': 0, 'theirs-1': -5 } as Record<ShipId, number>
    const cmd = { type: 'resolveBattle', empireId: s.playerId, systemId: at, hulls } as const
    expect(validateCommand(waiting, cmd)).toBeNull()
    const after = applyCommand(waiting, cmd)
    expect(after.pendingBattles).toEqual([])
    expect(after.fleets['mine' as FleetId].ships.map((sh) => sh.hull)).toEqual([12, SHIPS.frigate.hull])
    expect(after.fleets['theirs' as FleetId]).toBeUndefined()
    expect(after.empires[rival].shipsLost).toBe(2)
    const report = after.battleReports.at(-1)!
    expect(report.outcomes).toEqual(['victory', 'defeat'])
    expect(report.sides.find((x) => x.empireId === rival)!.lost).toEqual({ frigate: 1, scout: 1 })
    expect(realStepMany(after, 5, () => false, s.playerId).tick).toBe(after.tick + 5)
  })

  it('reject results that heal ships, name ships elsewhere, or come with no battle waiting', () => {
    const { s, at } = clash(['frigate'], ['frigate'])
    const waiting = realStepMany(s, TICKS_PER_DAY, () => false, s.playerId)
    const result = (hulls: Record<string, number>) => ({ type: 'resolveBattle', empireId: s.playerId, systemId: at, hulls: hulls as Record<ShipId, number> }) as const
    expect(validateCommand(waiting, result({ 'mine-0': 99 }))?.key).toBe('error.invalidBattleResult')
    expect(validateCommand(waiting, result({ nowhere: 0 }))?.key).toBe('error.invalidBattleResult')
    expect(validateCommand(s, result({ 'mine-0': 0 }))?.key).toBe('error.noPendingBattle')
  })
})

describe('the 2D battle engine', () => {
  it('sets up both sides facing each other, with the ships’ real hull', () => {
    const { s, at } = clash(['frigate', 'scout'], ['cruiser'])
    const battle = createBattle(s, at, s.playerId)
    const mine = battle.units.filter((u) => u.owner === s.playerId)
    const theirs = battle.units.filter((u) => u.owner !== s.playerId)
    expect(mine).toHaveLength(2)
    expect(theirs).toHaveLength(1)
    expect(Math.max(...mine.map((u) => u.x))).toBeLessThan(Math.min(...theirs.map((u) => u.x)))
    expect(theirs[0].hull).toBe(SHIPS.cruiser.hull)
    expect(mine.find((u) => u.type === 'scout')!.damage).toBe(0)
  })

  it('fights to a finish, and the stronger side wins', () => {
    const { s, at } = clash(['frigate', 'frigate', 'frigate'], ['frigate'])
    const battle = createBattle(s, at, s.playerId)
    autoResolve(battle)
    expect(battle.ended).toBe('victory')
    const result = battleResult(battle)
    expect(result['theirs-0' as ShipId]).toBe(0)
    expect(Object.keys(result).sort()).toEqual(['mine-0', 'mine-1', 'mine-2', 'theirs-0'])
  })

  it('is a draw when nobody can shoot', () => {
    const { s, at } = clash(['scout'], ['colonyShip'])
    const battle = createBattle(s, at, s.playerId)
    updateBattle(battle, 0.1)
    expect(battle.ended).toBe('draw')
  })

  it('follows the player’s orders: move, then hold; focus fire on a target', () => {
    const { s, at } = clash(['frigate', 'frigate'], ['frigate', 'frigate'])
    const battle = createBattle(s, at, s.playerId)
    const [a, b] = battle.units.filter((u) => u.owner === s.playerId)
    orderMove(battle, [a.id], a.x, a.y - 50)
    for (let i = 0; i < 20; i++) updateBattle(battle, 0.1)
    expect(a.order?.kind).toBe('hold')
    const target = battle.units.find((u) => u.owner !== s.playerId)!
    orderAttack(battle, [b.id], target.id)
    expect(b.order).toEqual({ kind: 'attack', target: target.id })
    // Orders for enemy ships are ignored.
    orderMove(battle, [target.id], 0, 0)
    expect(target.order).toBeNull()
  })
})

describe('space bases in 2D battles', () => {
  it('stand behind every other ship of their side, bigger than any of them, and never move', () => {
    const { s, at } = clash(['frigate', 'frigate', 'troopTransport', 'spaceBase', 'spaceBase'], ['frigate'])
    const battle = createBattle(s, at, s.playerId)
    const mine = battle.units.filter((u) => u.owner === s.playerId)
    const bases = mine.filter((u) => u.type === 'spaceBase')
    const rearmost = Math.min(...mine.filter((u) => u.type !== 'spaceBase').map((u) => u.x))
    for (const b of bases) expect(b.x).toBeLessThan(rearmost - SHIP_SIZE.spaceBase)
    expect(SHIP_SIZE.spaceBase).toBeGreaterThan(Math.max(...SHIP_TYPES.filter((t) => t !== 'spaceBase').map((t) => SHIP_SIZE[t])))
    const where = bases.map((b) => [b.x, b.y])
    for (let i = 0; i < 30; i++) updateBattle(battle, 0.1)
    expect(battle.units.filter((u) => u.type === 'spaceBase').map((b) => [b.x, b.y])).toEqual(where)
  })

  it('end the battle at once when all the enemy has left is unarmed ships (they would stay out of reach)', () => {
    const { s, at } = clash(['spaceBase'], ['troopTransport', 'troopTransport'])
    const battle = createBattle(s, at, s.playerId)
    updateBattle(battle, 0.1)
    expect(battle.ended).toBe('victory')
    expect(battle.destroyed.map((u) => u.type)).toEqual(['troopTransport', 'troopTransport'])
  })

  it('lose the player their unarmed ships too, when only those face armed enemies', () => {
    const { s, at } = clash(['troopTransport'], ['spaceBase'])
    const battle = createBattle(s, at, s.playerId)
    updateBattle(battle, 0.1)
    expect(battle.ended).toBe('defeat')
  })
})

describe('guns per ship', () => {
  /** One ship of the player's facing `count` rival Frigates, all in range of it, with its first volley about to fire. */
  function volley(type: ShipType, count: number) {
    const { s, at } = clash([type], Array.from({ length: count }, () => 'frigate' as const))
    const battle = createBattle(s, at, s.playerId)
    const shooter = battle.units.find((u) => u.owner === s.playerId)!
    const targets = battle.units.filter((u) => u.owner !== s.playerId)
    // Close together, well in range; only the shooter fires.
    targets.forEach((u, i) => {
      u.x = shooter.x + 120
      u.y = shooter.y + (i - (count - 1) / 2) * 40
      u.cooldown = 1e9
    })
    shooter.cooldown = 0
    const before = targets.map((u) => u.hull)
    // Long enough for a whole staggered volley, not for a second one; every beam seen (each fades after a moment).
    const seen = new Set<(typeof battle.shots)[number]>()
    for (let i = 0; i < 5; i++) {
      updateBattle(battle, 0.05)
      for (const sh of battle.shots) seen.add(sh)
    }
    const hit = targets.filter((u, i) => u.hull < before[i]).length
    const dealt = targets.reduce((sum, u, i) => sum + before[i] - u.hull, 0)
    return { battle, shooter, hit, dealt, shots: seen.size, beams: [...seen] }
  }

  it('give a Battleship 3, a Cruiser 2 and a Frigate 1, each at its own target', () => {
    expect(GUNS.battleship).toBe(3)
    expect(GUNS.cruiser).toBe(2)
    expect(volley('battleship', 5).hit).toBe(3)
    expect(volley('cruiser', 5).hit).toBe(2)
    expect(volley('frigate', 5).hit).toBe(1)
  })

  it('split the shot between the guns: the same firepower, spread', () => {
    const one = volley('battleship', 1)
    const three = volley('battleship', 5)
    // Against one target all three beams hit it; spread over three, the same total.
    expect(one.hit).toBe(1)
    expect(one.shots).toBe(3)
    expect(three.dealt).toBeCloseTo(one.dealt)
  })

  it('fire from the turrets, one after another', () => {
    const { beams, shooter } = volley('battleship', 3)
    const starts = beams.map((sh) => `${Math.round(sh.x1)},${Math.round(sh.y1)}`)
    expect(new Set(starts).size).toBe(3)
    for (const sh of beams) expect(Math.hypot(sh.x1 - shooter.x, sh.y1 - shooter.y)).toBeLessThan(SHIP_SIZE.battleship * 1.1)
    expect(beams.map((sh) => sh.volley)).toEqual([0, 1, 2])
  })
})

describe('space terrain in 2D battles', () => {
  /** A clash in a system with `terrain` (and the rival's fleet there a day or more before the player's, in a nebula). */
  function terrainClash(terrain: 'asteroids' | 'nebula', mine: ShipType[], theirs: ShipType[]) {
    const { s, at } = clash(mine, theirs)
    const withTerrain = edit(s, (d) => {
      d.systems[at].terrain = terrain
      d.fleets['theirs' as FleetId].arrivedAt = 0
      d.fleets['mine' as FleetId].arrivedAt = d.tick
    })
    const later = { ...withTerrain, tick: withTerrain.tick + TICKS_PER_DAY * 2 }
    const fresh = edit(later, (d) => void (d.fleets['mine' as FleetId].arrivedAt = d.tick))
    return createBattle(fresh, at, s.playerId)
  }

  it('asteroids drift slowly and turn, staying in the middle of the battlefield', () => {
    const battle = terrainClash('asteroids', ['frigate'], ['frigate'])
    const before = battle.rocks.map((r) => ({ x: r.x, y: r.y, angle: r.angle }))
    for (let i = 0; i < 300; i++) updateBattle(battle, 0.1)
    battle.rocks.forEach((rock, i) => {
      expect(rock.x !== before[i].x || rock.y !== before[i].y).toBe(true)
      expect(rock.angle).not.toBe(before[i].angle)
      expect(rock.x).toBeGreaterThan(ARENA.width * 0.2)
      expect(rock.x).toBeLessThan(ARENA.width * 0.8)
    })
  })

  it('asteroids block ships: they go round, never through', () => {
    const battle = terrainClash('asteroids', ['frigate'], ['frigate'])
    const rock = battle.rocks[0]
    for (const r of battle.rocks) r.vx = r.vy = r.spin = 0
    battle.rocks = [rock]
    const ship = battle.units.find((u) => u.owner === battle.playerId)!
    battle.units = [ship, battle.units.find((u) => u.owner !== battle.playerId)!]
    battle.units[1].x = ARENA.width - 30
    battle.units[1].y = 30
    ship.x = rock.x - rock.r - 80
    ship.y = rock.y
    orderMove(battle, [ship.id], rock.x + rock.r + 80, rock.y)
    let closest = Infinity
    for (let i = 0; i < 200; i++) {
      updateBattle(battle, 0.05)
      closest = Math.min(closest, Math.hypot(ship.x - rock.x, ship.y - rock.y))
    }
    expect(closest).toBeGreaterThanOrEqual(rock.r)
    expect(Math.hypot(ship.x - (rock.x + rock.r + 80), ship.y - rock.y)).toBeLessThan(20)
  })

  it('asteroids block shots: no hit through a rock', () => {
    const battle = terrainClash('asteroids', ['cruiser'], ['cruiser'])
    const rock = battle.rocks[0]
    for (const r of battle.rocks) r.vx = r.vy = r.spin = 0
    battle.rocks = [rock]
    const [a, b] = [battle.units.find((u) => u.owner === battle.playerId)!, battle.units.find((u) => u.owner !== battle.playerId)!]
    a.x = rock.x - rock.r - 60
    b.x = rock.x + rock.r + 60
    a.y = b.y = rock.y
    a.order = { kind: 'hold', x: a.x, y: a.y }
    b.order = { kind: 'hold', x: b.x, y: b.y }
    a.cooldown = b.cooldown = 0
    for (let i = 0; i < 10; i++) updateBattle(battle, 0.05)
    expect(b.hull).toBe(b.maxHull)
    expect(a.hull).toBe(a.maxHull)
  })

  it('a hidden ship that fires from the clouds is seen for a moment, then hides again', () => {
    const battle = terrainClash('nebula', ['frigate'], ['frigate'])
    const lurker = battle.units.find((u) => u.owner !== battle.playerId)!
    const mine = battle.units.find((u) => u.owner === battle.playerId)!
    // In range of each other, the player's ship just out of the clouds' way.
    mine.x = lurker.x - 150
    mine.y = lurker.y
    mine.order = { kind: 'hold', x: mine.x, y: mine.y }
    lurker.order = { kind: 'hold', x: lurker.x, y: lurker.y }
    mine.cooldown = 1e9
    lurker.cooldown = 0
    updateBattle(battle, 0.05)
    // It fired: seen, and pickable, for a moment.
    expect(unitAt(battle, lurker.x, lurker.y)).toBe(lurker)
    expect(battle.hidden).toContain(lurker.id)
    lurker.cooldown = 1e9
    for (let i = 0; i < Math.ceil((REVEAL_SECONDS + 0.2) / 0.05); i++) updateBattle(battle, 0.05)
    expect(unitAt(battle, lurker.x, lurker.y)).toBeNull()
  })

  it('a nebula hides ships lying in wait until they leave its clouds', () => {
    const battle = terrainClash('nebula', ['frigate'], ['frigate'])
    const lurker = battle.units.find((u) => u.owner !== battle.playerId)!
    const mine = battle.units.find((u) => u.owner === battle.playerId)!
    expect(battle.hidden).toContain(lurker.id)
    // Hidden: nobody can pick it out, however close.
    mine.x = lurker.x - 60
    mine.y = lurker.y
    expect(unitAt(battle, lurker.x, lurker.y)).toBeNull()
    mine.cooldown = 0
    lurker.cooldown = 1e9
    updateBattle(battle, 0.05)
    expect(lurker.hull).toBe(lurker.maxHull)
    // Out of the clouds: seen for good.
    lurker.x = ARENA.width / 2
    lurker.y = ARENA.height / 2
    battle.clouds = battle.clouds.map((c) => ({ ...c, x: ARENA.width - 60, y: 60, r: 40 }))
    updateBattle(battle, 0.05)
    expect(battle.hidden).not.toContain(lurker.id)
  })
})
