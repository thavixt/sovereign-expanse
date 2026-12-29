import { describe, expect, it } from 'vitest'
import { applyCommand, validateCommand } from '../commands'
import { BASES_PER_PLANET, damageAgainst, SHIPS } from '../data/ships'
import { TECHS } from '../data/techs'
import { TICKS_PER_DAY } from '../data/time'
import { arrivalMerges, newShipMerges } from '../fleets/autoMerge'
import { basesAt, isBase } from '../fleets/bases'
import { contextFor } from '../ai/context'
import { observe } from '../ai/memory'
import { planShipyards } from '../ai/economy'
import { deserializeGame, serializeGame } from '../save'
import type { EmpireId, FleetId, GameState, PlanetId, ShipId, ShipType, SystemId } from '../types'
import { edit, homeworld, newGame, run, stepMany } from './helpers'

const DAY = TICKS_PER_DAY

function placeFleet(d: GameState, owner: EmpireId, systemId: SystemId, types: ShipType[], id: string): FleetId {
  const fleetId = id as FleetId
  d.fleets[fleetId] = { id: fleetId, owner, ships: types.map((type, i) => ({ id: `${id}-${i}` as ShipId, type, hull: SHIPS[type].hull })), systemId, path: [], progress: 0 }
  return fleetId
}

/** No starting fleets, plenty of money, Orbital Platforms for the player. */
const setup = () =>
  edit(newGame(), (d) => {
    d.fleets = {}
    const p = d.empires[d.playerId]
    p.techs = ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms']
    p.credits = 10_000
    p.alloys = 10_000
  })

const build = (s: GameState, planetId: PlanetId) => applyCommand(s, { type: 'buildShip', empireId: s.playerId, planetId, ship: 'spaceBase' })

describe('the Orbital Platforms tech', () => {
  it('sits in Shipbuilding between Cruiser Design and Siege Monitors, leaving every other cost as it was', () => {
    expect(TECHS.orbitalPlatforms).toMatchObject({ branch: 'shipbuilding', requires: 'cruiserDesign', cost: 1000 })
    expect(TECHS.siegeMonitors).toMatchObject({ requires: 'orbitalPlatforms', cost: 1000 })
    expect(TECHS.fleetLogistics.cost).toBe(1600)
    expect(TECHS.battleshipDesign.cost).toBe(3000)
  })

  it('is needed to build a space base', () => {
    const s = edit(setup(), (d) => void (d.empires[d.playerId].techs = []))
    expect(validateCommand(s, { type: 'buildShip', empireId: s.playerId, planetId: homeworld(s).id, ship: 'spaceBase' })?.key).toBe('error.needsTech')
  })
})

describe('building space bases', () => {
  it('allows at most BASES_PER_PLANET at a planet, queued ones included', () => {
    let s = setup()
    const planet = homeworld(s)
    for (let i = 0; i < BASES_PER_PLANET; i++) s = build(s, planet.id)
    expect(basesAt(s, s.planets[planet.id])).toBe(BASES_PER_PLANET)
    expect(validateCommand(s, { type: 'buildShip', empireId: s.playerId, planetId: planet.id, ship: 'spaceBase' })?.key).toBe('error.baseLimit')
    // Cancelling one frees its place.
    s = run(s, { type: 'cancelShip', empireId: s.playerId, planetId: planet.id, index: 0 })
    expect(validateCommand(s, { type: 'buildShip', empireId: s.playerId, planetId: planet.id, ship: 'spaceBase' })).toBeNull()
  })

  it('counts bases in orbit against the limit', () => {
    const s0 = setup()
    const planet = homeworld(s0)
    const s = edit(s0, (d) => void placeFleet(d, d.playerId, planet.systemId, Array(BASES_PER_PLANET).fill('spaceBase'), 'fb'))
    expect(validateCommand(s, { type: 'buildShip', empireId: s.playerId, planetId: planet.id, ship: 'spaceBase' })?.key).toBe('error.baseLimit')
  })

  it("can't be built continuously", () => {
    const s = setup()
    expect(validateCommand(s, { type: 'setRepeatShip', empireId: s.playerId, planetId: homeworld(s).id, ship: 'spaceBase' })?.key).toBe('error.noRepeatBase')
  })

  it("joins the planet's other bases when finished, and ignores the rally point", () => {
    const s0 = setup()
    const planet = homeworld(s0)
    const elsewhere = Object.values(s0.planets).find((p) => p.systemId !== planet.systemId)!
    let s = edit(s0, (d) => {
      placeFleet(d, d.playerId, planet.systemId, ['spaceBase'], 'fb')
      d.planets[planet.id].colony!.shipQueue = [{ ship: 'spaceBase', daysLeft: 1 }]
      d.planets[planet.id].colony!.rallyPoint = elsewhere.id
      d.empires[d.playerId].knowledge[elsewhere.systemId] = 'explored'
    })
    s = stepMany(s, DAY)
    const bases = Object.values(s.fleets).filter((f) => f.owner === s.playerId && isBase(f))
    expect(bases).toHaveLength(1)
    expect(bases[0].ships).toHaveLength(2)
    expect(bases[0].path).toEqual([])
  })

  it('forms a fleet of its own when it is the first, which new ships of other types never join', () => {
    const s0 = setup()
    const planet = homeworld(s0)
    const before = edit(s0, (d) => void (d.planets[planet.id].colony!.shipQueue = [{ ship: 'spaceBase', daysLeft: 1 }]))
    const after = stepMany(before, DAY)
    const base = Object.values(after.fleets).find((f) => f.owner === after.playerId && isBase(f))!
    expect(base).toBeDefined()
    expect(newShipMerges(before, after, after.playerId)).toEqual([])
    // A frigate built next to it stays apart too.
    const withFrigate = edit(after, (d) => void (d.planets[planet.id].colony!.shipQueue = [{ ship: 'frigate', daysLeft: 1 }]))
    const later = stepMany(withFrigate, DAY)
    expect(newShipMerges(withFrigate, later, later.playerId)).toEqual([])
  })
})

describe('a base fleet', () => {
  const withBase = () => {
    const s0 = setup()
    const planet = homeworld(s0)
    const neighbour = s0.systems[planet.systemId].neighbours[0]
    const s = edit(s0, (d) => {
      placeFleet(d, d.playerId, planet.systemId, ['spaceBase'], 'fb')
      placeFleet(d, d.playerId, planet.systemId, ['frigate'], 'ff')
      d.empires[d.playerId].knowledge[neighbour] = 'explored'
    })
    return { s, planet, neighbour }
  }

  it('takes no travelling orders', () => {
    const { s, neighbour } = withBase()
    const fleetId = 'fb' as FleetId
    const empireId = s.playerId
    expect(validateCommand(s, { type: 'moveFleet', empireId, fleetId, to: neighbour })?.key).toBe('error.stationary')
    expect(validateCommand(s, { type: 'setPatrol', empireId, fleetId, systems: [s.fleets[fleetId].systemId, neighbour] })?.key).toBe('error.stationary')
    expect(validateCommand(s, { type: 'setGuard', empireId, fleetId, guard: { post: neighbour, retake: true } })?.key).toBe('error.stationary')
  })

  it('merges only with other bases', () => {
    const { s } = withBase()
    expect(validateCommand(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: 'ff' as FleetId, otherFleetId: 'fb' as FleetId })?.key).toBe('error.stationary')
    expect(validateCommand(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: 'fb' as FleetId, otherFleetId: 'ff' as FleetId })?.key).toBe('error.stationary')
    const two = edit(s, (d) => void placeFleet(d, d.playerId, s.fleets['fb' as FleetId].systemId, ['spaceBase'], 'fb2'))
    expect(validateCommand(two, { type: 'mergeFleets', empireId: s.playerId, fleetId: 'fb' as FleetId, otherFleetId: 'fb2' as FleetId })).toBeNull()
  })

  it('takes no part in automatic merges when a fleet arrives', () => {
    const { s, planet, neighbour } = withBase()
    const before = edit(s, (d) => {
      delete d.fleets['ff' as FleetId]
      placeFleet(d, d.playerId, neighbour, ['frigate'], 'fm')
      d.fleets['fm' as FleetId].path = [planet.systemId]
      d.fleets['fm' as FleetId].progress = 0.99
    })
    const after = edit(before, (d) => {
      d.fleets['fm' as FleetId].systemId = planet.systemId
      d.fleets['fm' as FleetId].path = []
      d.fleets['fm' as FleetId].progress = 0
    })
    expect(arrivalMerges(before, after, s.playerId)).toEqual([])
  })

  it('is hit by Siege Monitors as planetary defense', () => {
    expect(damageAgainst('monitor', 'spaceBase')).toBe(SHIPS.monitor.damageVs.planet)
    expect(damageAgainst('frigate', 'spaceBase')).toBe(SHIPS.frigate.damageVs.planet)
  })

  it('survives a save round trip', () => {
    const { s } = withBase()
    expect(deserializeGame(serializeGame(s))?.fleets['fb' as FleetId].ships[0].type).toBe('spaceBase')
  })
})

describe('bases and invasions', () => {
  /** The rival's homeworld besieged by the player's fleet with transports, guarded by a rival base. */
  const siege = () => {
    const s0 = setup()
    const rival = s0.empireOrder[1]
    const target = homeworld(s0, rival)
    const s = edit(s0, (d) => {
      placeFleet(d, d.playerId, target.systemId, ['battleship', 'troopTransport', 'troopTransport', 'troopTransport', 'troopTransport', 'troopTransport', 'troopTransport'], 'fi')
      placeFleet(d, rival, target.systemId, ['spaceBase'], 'fr')
      d.planets[target.id].colony!.defense = 0
    })
    return { s, target, rival }
  }

  it("can't invade a colony while its armed bases are in orbit", () => {
    const { s, target } = siege()
    expect(validateCommand(s, { type: 'invade', empireId: s.playerId, fleetId: 'fi' as FleetId, planetId: target.id })?.key).toBe('error.basesDefend')
    const gone = edit(s, (d) => void delete d.fleets['fr' as FleetId])
    expect(validateCommand(gone, { type: 'invade', empireId: s.playerId, fleetId: 'fi' as FleetId, planetId: target.id })).toBeNull()
  })

  it('scuttles the bases once their colony has changed hands, at the next command', () => {
    const { s, target } = siege()
    // (However it was taken: the check runs after every command and every day.)
    const taken = edit(s, (d) => void (d.planets[target.id].colony!.owner = d.playerId))
    const after = run(taken, { type: 'setResearch', empireId: s.playerId, tech: null })
    expect(after.fleets['fr' as FleetId]).toBeUndefined()
    expect(after.fleets['fi' as FleetId]).toBeDefined()
  })

  it('scuttles bases left with no colony of their owner in the system (a ruined planet), and logs it', () => {
    const s0 = setup()
    const planet = homeworld(s0)
    const other = Object.values(s0.planets).find((p) => p.systemId !== planet.systemId && !p.colony && !s0.systems[p.systemId].planetIds.some((id) => s0.planets[id].colony))!
    const s = edit(s0, (d) => {
      placeFleet(d, d.playerId, planet.systemId, ['spaceBase', 'spaceBase'], 'fb')
      // A second colony elsewhere, so the player is still in the game.
      d.planets[other.id].colony = { ...d.planets[planet.id].colony!, shipQueue: [], construction: [] }
      d.planets[planet.id].colony = null
      d.planets[planet.id].ruin = 'irradiated'
    })
    const after = stepMany(s, DAY)
    expect(after.fleets['fb' as FleetId]).toBeUndefined()
    expect(after.log.some((e) => e.message.key === 'log.basesScuttled' && e.empireId === s.playerId)).toBe(true)
  })
})

describe('the AI and bases', () => {
  it("doesn't count bases among its fleets to send, but remembers them as part of a colony's defense", () => {
    const s0 = setup()
    const rival = s0.empireOrder[1]
    const target = homeworld(s0, rival)
    const s = edit(s0, (d) => {
      placeFleet(d, rival, target.systemId, ['spaceBase'], 'fr')
      placeFleet(d, d.playerId, target.systemId, ['scout'], 'fs')
      d.empires[d.playerId].knowledge[target.systemId] = 'visible'
    })
    expect(contextFor(s, rival).fleets.military.map((f) => f.id)).not.toContain('fr')
    const seen = observe(s, s.playerId).ai[s.playerId].colonies[target.id]
    expect(seen.bases).toBeGreaterThan(0)
    expect(observe(s, s.playerId).ai[s.playerId].threats[target.systemId]).toBeUndefined()
  })
})

describe('the AI building bases', () => {
  /** A rival with the tech, a well-off capital (extra Trade Hubs and people) and credits enough. */
  const richRival = () =>
    edit(newGame(), (d) => {
      const rival = d.empireOrder[1]
      const e = d.empires[rival]
      e.techs = ['hardenedHulls', 'destroyerDesign', 'cruiserDesign', 'orbitalPlatforms']
      e.credits = 5_000
      e.alloys = 5_000
      const home = Object.values(d.planets).find((p) => p.colony?.owner === rival)!
      let hubs = 0
      home.surface.forEach((t) => {
        if (hubs < 4 && t.terrain !== 'rough' && !t.building) [t.building, t.builtAt, hubs] = ['tradeHub', 0, hubs + 1]
      })
      home.colony!.population = 12
    })

  it('queues a space base at its rich capital, and never more than it wants', () => {
    const s = richRival()
    const rival = s.empireOrder[1]
    const after = planShipyards(contextFor(s, rival))
    const queue = homeworld(after, rival).colony!.shipQueue
    expect(queue.filter((o) => o.ship === 'spaceBase')).toHaveLength(1)
    // Its next turn adds no second one while one is queued.
    const again = planShipyards(contextFor(after, rival))
    expect(homeworld(again, rival).colony!.shipQueue.filter((o) => o.ship === 'spaceBase')).toHaveLength(1)
  })

  it("builds none without the tech", () => {
    const s = edit(richRival(), (d) => void (d.empires[d.empireOrder[1]].techs = ['hardenedHulls', 'destroyerDesign', 'cruiserDesign']))
    const rival = s.empireOrder[1]
    expect(homeworld(planShipyards(contextFor(s, rival)), rival).colony!.shipQueue.some((o) => o.ship === 'spaceBase')).toBe(false)
  })
})
