import { describe, expect, it } from 'vitest'
import { TROOPS_PER_TRANSPORT } from '../data/combat'
import { GROWTH_RATE } from '../data/economy'
import { NAME_STARTS, SPECIES_NAMES } from '../data/names'
import { SHIPS } from '../data/ships'
import { SPECIES, SPECIES_IDS, type SpeciesId } from '../data/species'
import { TICKS_PER_DAY } from '../data/time'
import { invasionTroops } from '../combat/combat'
import { attitudeOf } from '../diplomacy/attitude'
import { validateProposeTrade } from '../diplomacy/diplomacy'
import { colonyReport, habitabilityFor, housingOf } from '../economy/economy'
import { maxHull, modifiersOf, shipSpeed } from '../economy/modifiers'
import { priceFor } from '../economy/money'
import { possibleEvents } from '../events/events'
import { normalizeOptions } from '../galaxy/setup'
import { deserializeGame, serializeGame } from '../save'
import { addFleet, coloniesOf, newShips } from '../state'
import { PLANET_TYPES, type EmpireId, type FleetId, type GameState, type ShipId, type ShipType, type SystemId, type TechId } from '../types'
import { BUILDINGS } from '../data/buildings'
import { SPECIES_TECHS, TECHS } from '../data/techs'
import { addResearch, researchBlocker } from '../economy/research'
import { stealableTechs } from '../espionage/missions'
import { edit, homeworld, newGame, run, stepMany } from './helpers'

/** The same game with one empire (the player by default) of another species. */
const as = (s: GameState, species: SpeciesId, empireId: EmpireId = s.playerId): GameState =>
  edit(s, (d) => void (d.empires[empireId].species = species))

describe('species in a new game', () => {
  it('none without the option: the plain rules, terran homeworlds', () => {
    const s = newGame()
    for (const id of s.empireOrder) {
      expect(s.empires[id].species).toBeUndefined()
      expect(homeworld(s, id).type).toBe('terran')
    }
    expect(modifiersOf(s.empires[s.playerId]).troopsPerTransport).toBe(TROOPS_PER_TRANSPORT)
  })

  it('the player’s choice; rivals get others first, with homeworlds of their kind, on the same map', () => {
    const plain = newGame({ rivals: 4 })
    const s = newGame({ rivals: 4, species: 'lithari' })
    const species = s.empireOrder.map((id) => s.empires[id].species)
    expect(species[0]).toBe('lithari')
    expect(new Set(species).size).toBe(SPECIES_IDS.length)
    for (const id of s.empireOrder) expect(homeworld(s, id).type).toBe(SPECIES[s.empires[id].species!].homeworld)
    expect(s.systems).toEqual(plain.systems)
    expect(s.lanes).toEqual(plain.lanes)
    expect(s.empireOrder.map((id) => s.empires[id].homeSystemId)).toEqual(plain.empireOrder.map((id) => plain.empires[id].homeSystemId))
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('names rivals in their species’ own style', () => {
    const s = newGame({ rivals: 4, species: 'concord', empireName: '' })
    for (const id of s.empireOrder.slice(1)) {
      const species = s.empires[id].species!
      const starts: readonly string[] = species === 'concord' ? NAME_STARTS : SPECIES_NAMES[species].starts
      expect(starts.some((start) => s.empires[id].name.startsWith(start))).toBe(true)
    }
  })

  it('ignores an unknown species, and a save with one doesn’t load', () => {
    expect(normalizeOptions({ ...newGame().options, species: 'nobody' as SpeciesId }).species).toBeUndefined()
    const s = newGame({ species: 'brood' })
    const broken = serializeGame(s).replace('"species":"brood"', '"species":"nobody"')
    expect(deserializeGame(broken)).toBeNull()
  })
})

describe('traits', () => {
  it('Silver Tongues: richer Trade Hubs and trade, liked by all', () => {
    const s = newGame()
    const concord = as(s, 'concord')
    expect(colonyReport(concord, homeworld(concord)).credits).toBeGreaterThan(colonyReport(s, homeworld(s)).credits)
    const rival = s.empireOrder[1]
    expect(attitudeOf(concord, rival, s.playerId).factors).toContainEqual({ reason: 'species', points: 10 })
  })

  it('Silver Tongues: its people hate war, at every colony', () => {
    const s = newGame({ diplomacy: true })
    const rival = s.empireOrder[1]
    const relation = (status: 'war' | 'peace') => ({ status, since: 0, truceUntil: null, lastBattle: null, captured: {}, treaty: false, declaredBy: null, warEndedAt: null, broken: [], lastProposal: null, trade: false, tradeCancelled: null, gifts: [], incidents: [] })
    const at = (state: GameState, status: 'war' | 'peace') => edit(state, (d) => void (d.relations[[d.playerId, rival].sort().join('|')] = relation(status)))
    const reasons = (state: GameState) => colonyReport(state, homeworld(state)).moraleFactors
    expect(reasons(at(as(s, 'concord'), 'peace')).map((f) => f.reason)).not.toContain('wartime')
    expect(reasons(at(as(s, 'concord'), 'war'))).toContainEqual({ reason: 'wartime', points: -10 })
    expect(reasons(at(as(s, 'lithari'), 'war')).map((f) => f.reason)).not.toContain('wartime')
    // Without diplomacy everyone is always at war: only a battle it fights counts.
    const plain = as(newGame(), 'concord')
    expect(reasons(plain).map((f) => f.reason)).not.toContain('wartime')
  })

  it('Hive: faster growth, no crowding blues, more troops, no trade, slow spies', () => {
    const s = newGame({ diplomacy: true })
    const brood = as(s, 'brood')
    const mods = modifiersOf(brood.empires[s.playerId])
    expect(mods.growthRate).toBeCloseTo(GROWTH_RATE * 1.5)
    expect(mods.spyGrowthMultiplier).toBe(0.5)
    const [ships, s1] = newShips(brood, ['troopTransport', 'troopTransport'], s.playerId)
    const [fleetId, s2] = addFleet(s1, s.playerId, homeworld(s).systemId, ships)
    expect(invasionTroops(s2.fleets[fleetId], s2.empires[s.playerId])).toBe(16)
    // Crowded: no morale lost for it.
    const full = edit(brood, (d) => void (homeworld(d).colony!.population = housingOf(homeworld(d), d.empires[d.playerId])))
    expect(colonyReport(full, homeworld(full)).moraleFactors.map((f) => f.reason)).not.toContain('crowded')
    const rival = s.empireOrder[1]
    const met = edit(brood, (d) => {
      d.relations[[d.playerId, rival].sort().join('|')] = { status: 'peace', since: 0, truceUntil: null, lastBattle: null, captured: {}, treaty: false, declaredBy: null, warEndedAt: null, broken: [], lastProposal: null, trade: false, tradeCancelled: null, gifts: [], incidents: [] }
    })
    expect(validateProposeTrade(met, s.playerId, rival)?.key).toBe('error.noTradeSpecies')
    expect(validateProposeTrade(met, rival, s.playerId)?.key).toBe('error.noTradeSpecies')
  })

  it('Stone Patience: richer Mines, tougher hulls, slower ships and growth', () => {
    const s = newGame()
    const lithari = as(s, 'lithari')
    expect(colonyReport(lithari, homeworld(lithari)).alloys).toBeCloseTo(colonyReport(s, homeworld(s)).alloys * 1.5)
    expect(maxHull('cruiser', lithari.empires[s.playerId])).toBeCloseTo(SHIPS.cruiser.hull * 1.2)
    expect(shipSpeed('frigate', lithari.empires[s.playerId])).toBeCloseTo(SHIPS.frigate.speed * 0.9)
    expect(modifiersOf(lithari.empires[s.playerId]).growthRate).toBeCloseTo(GROWTH_RATE * 0.6)
  })

  it('Deep Minds: more research and sight, at home in the sea, few troops', () => {
    const s = newGame()
    const tidebound = as(s, 'tidebound')
    const empire = tidebound.empires[s.playerId]
    expect(modifiersOf(empire).sensorBonus).toBe(1)
    expect(modifiersOf(empire).troopsPerTransport).toBe(4)
    expect(habitabilityFor('ocean', empire)).toBe(1.2)
    expect(habitabilityFor('barren', empire)).toBe(0.1)
    const lab = edit(tidebound, (d) => {
      const tile = homeworld(d).surface.findIndex((t) => !t.building && t.terrain !== 'rough')
      homeworld(d).surface[tile] = { ...homeworld(d).surface[tile], building: 'researchLab', builtAt: 0 }
    })
    const plainLab = as(lab, 'concord')
    expect(colonyReport(lab, homeworld(lab)).research).toBeCloseTo(colonyReport(plainLab, homeworld(plainLab)).research * 1.25)
  })

  it('No Flesh: livable anywhere, built not born, steady morale, no epidemics', () => {
    const s = newGame()
    const choir = as(s, 'choir')
    const empire = choir.empires[s.playerId]
    // Livable on every type but gas giants (by its own table, whatever its numbers).
    for (const type of PLANET_TYPES.filter((type) => type !== 'gas')) {
      expect(habitabilityFor(type, empire)).toBe(SPECIES.choir.habitability[type])
      expect(habitabilityFor(type, empire)).toBeGreaterThan(0)
    }
    expect(habitabilityFor('gas', empire)).toBe(0)
    expect(modifiersOf(empire).growthRate).toBe(0)
    // Growth is a flat number a day.
    const before = homeworld(choir).colony!.population
    const day = stepMany(choir, TICKS_PER_DAY)
    expect(homeworld(day).colony!.population).toBeCloseTo(before + 0.15)
    // A finished dome brings 3 people.
    const tile = homeworld(choir).surface.findIndex((t) => !t.building && t.terrain !== 'rough')
    let built = run(choir, { type: 'build', empireId: s.playerId, planetId: homeworld(choir).id, tile, building: 'habitatDome' })
    built = edit(built, (d) => void (homeworld(d).colony!.construction[0].daysLeft = 1))
    const after = stepMany(built, TICKS_PER_DAY)
    expect(homeworld(after).colony!.population).toBeCloseTo(before + 0.15 + 3)
    // Morale stays at 40 or more, however bad things get.
    const gloomy = edit(choir, (d) => {
      const planet = homeworld(d)
      planet.colony!.agitatedUntil = d.tick + 1000
      planet.colony!.population = housingOf(planet, d.empires[d.playerId])
    })
    const bad = edit(gloomy, (d) => {
      for (let i = 0; i < 30; i++) {
        const other = Object.values(d.planets).find((p) => !p.colony && p.type !== 'gas' && !p.ruin && p.surface.length > 0)!
        other.colony = { ...homeworld(d).colony!, population: 1 }
      }
    })
    expect(coloniesOf(bad, s.playerId).length).toBeGreaterThan(5)
    expect(colonyReport(bad, homeworld(bad)).morale).toBeGreaterThanOrEqual(40)
    const crowded = edit(choir, (d) => void (homeworld(d).colony!.population = 10))
    expect([...possibleEvents(crowded, s.playerId).keys()]).not.toContain('epidemic')
  })
})

describe('special research', () => {
  /** The empire, of a species, with these techs researched. */
  const knowing = (s: GameState, species: SpeciesId, ...techs: TechId[]) =>
    edit(as(s, species), (d) => void d.empires[d.playerId].techs.push(...techs))
  const fleetAt = (d: GameState, owner: EmpireId, systemId: SystemId, types: ShipType[], id: string): FleetId => {
    const fleetId = id as FleetId
    d.fleets[fleetId] = { id: fleetId, owner, ships: types.map((type, i) => ({ id: `${id}-${i}` as ShipId, type, hull: SHIPS[type].hull })), systemId, path: [], progress: 0 }
    return fleetId
  }

  it('only for its own species, early before late', () => {
    const s = newGame()
    const tidebound = as(s, 'tidebound')
    const empire = tidebound.empires[s.playerId]
    for (const species of SPECIES_IDS) expect(SPECIES_TECHS[species].every((tech) => TECHS[tech].species === species)).toBe(true)
    expect(researchBlocker(empire, 'tidalArchives')).toBeNull()
    expect(researchBlocker(empire, 'oceanSeeding')).toBe('techLocked')
    expect(researchBlocker(empire, 'freePorts')).toBe('otherSpecies')
    expect(researchBlocker(s.empires[s.playerId], 'tidalArchives')).toBe('otherSpecies')
    // A spy of the same species can't steal them either.
    const victim = { ...as(s, 'tidebound', s.empireOrder[1]).empires[s.empireOrder[1]], techs: ['tidalArchives' as TechId] }
    expect(stealableTechs(empire, victim)).toEqual([])
  })

  it('Free Ports and Grand Embassy', () => {
    const s = newGame()
    const concord = knowing(s, 'concord', 'freePorts', 'grandEmbassy')
    expect(modifiersOf(concord.empires[s.playerId]).merchantChance).toBe(2)
    expect(modifiersOf(concord.empires[s.playerId]).merchantShipPrice).toBe(0.75)
    const rival = s.empireOrder[1]
    const atPeace = edit(concord, (d) => {
      d.options.diplomacy = true
      d.relations[[d.playerId, rival].sort().join('|')] = { status: 'peace', since: 0, truceUntil: null, lastBattle: null, captured: {}, treaty: false, declaredBy: null, warEndedAt: null, broken: [], lastProposal: null, trade: false, tradeCancelled: null, gifts: [], incidents: [] }
    })
    expect(attitudeOf(atPeace, rival, s.playerId).factors).toContainEqual({ reason: 'embassy', points: 20 })
  })

  it('Spawning Pools and Bio-Ships', () => {
    const s = newGame()
    const brood = knowing(s, 'brood', 'spawningPools', 'bioShips')
    expect(priceFor(brood.empires[s.playerId], SHIPS.troopTransport)).toEqual({ credits: SHIPS.troopTransport.credits / 2, alloys: SHIPS.troopTransport.alloys / 2 })
    // A damaged ship heals far from any Shipyard.
    const away = Object.values(s.systems).find((sys) => !sys.planetIds.some((p) => s.planets[p].colony))!.id
    const hurt = edit(brood, (d) => {
      d.fleets = {}
      fleetAt(d, d.playerId, away, ['frigate'], 'hurt')
      d.fleets['hurt' as FleetId].ships[0].hull = 10
    })
    const later = stepMany(hurt, TICKS_PER_DAY)
    expect(later.fleets['hurt' as FleetId].ships[0].hull).toBeCloseTo(10 + SHIPS.frigate.hull * 0.05)
  })

  it('Resonant Lattice and Crystal Hulls', () => {
    const s = newGame()
    const withBattery = edit(as(s, 'lithari'), (d) => {
      const tile = homeworld(d).surface.findIndex((t) => !t.building && t.terrain !== 'rough')
      homeworld(d).surface[tile] = { ...homeworld(d).surface[tile], building: 'defenseBattery', builtAt: 0 }
    })
    const lattice = knowing(withBattery, 'lithari', 'resonantLattice')
    expect(colonyReport(lattice, homeworld(lattice)).defense).toBeCloseTo(colonyReport(withBattery, homeworld(withBattery)).defense * 1.5)
    // Crystal Hulls strengthen ships already built.
    const fleet = edit(as(s, 'lithari'), (d) => {
      d.fleets = {}
      fleetAt(d, d.playerId, homeworld(d).systemId, ['cruiser'], 'line')
      d.empires[d.playerId].researching = 'crystalHulls'
      d.empires[d.playerId].researchProgress.crystalHulls = 0
      d.empires[d.playerId].techs.push('resonantLattice')
    })
    const done = addResearch(fleet, s.playerId, TECHS.crystalHulls.cost)
    expect(done.fleets['line' as FleetId].ships[0].hull).toBeCloseTo(SHIPS.cruiser.hull * 1.15)
    expect(modifiersOf(done.empires[s.playerId]).repairMultiplier).toBe(2)
  })

  it('Tidal Archives and Ocean Seeding', () => {
    const s = newGame()
    const archives = edit(knowing(s, 'tidebound', 'tidalArchives'), (d) => {
      d.empires[d.playerId].researching = 'efficientMining'
      d.empires[d.playerId].researchProgress.efficientMining = 0
      d.empires[d.playerId].researchQueue = ['orbitalTrade']
      d.empires[d.playerId].credits = 1000
      d.empires[d.playerId].alloys = 1000
    })
    const done = addResearch(archives, s.playerId, TECHS.efficientMining.cost)
    expect(done.empires[s.playerId].researching).toBe('orbitalTrade')
    expect(done.empires[s.playerId].researchProgress.orbitalTrade).toBeCloseTo(TECHS.efficientMining.cost * 0.2)
    const seeded = knowing(s, 'tidebound', 'tidalArchives', 'oceanSeeding').empires[s.playerId]
    expect(habitabilityFor('desert', seeded)).toBeCloseTo(0.6)
    expect(habitabilityFor('ice', seeded)).toBeCloseTo(0.9)
  })

  it('Reclamation and Remnant Protocols', () => {
    const s = newGame()
    const choir = knowing(s, 'choir', 'reclamation', 'remnantProtocols')
    const tile = homeworld(choir).surface.findIndex((t) => t.building === 'mine')
    const demolished = run(choir, { type: 'demolish', empireId: s.playerId, planetId: homeworld(choir).id, tile })
    expect(demolished.empires[s.playerId].credits - choir.empires[s.playerId].credits).toBe(Math.floor(BUILDINGS.mine.credits / 2))
    expect(demolished.empires[s.playerId].alloys - choir.empires[s.playerId].alloys).toBe(Math.floor(BUILDINGS.mine.alloys / 2))
    // An invasion keeps everyone.
    const rival = s.empireOrder[1]
    const landing = edit(choir, (d) => {
      d.fleets = {}
      const home = Object.values(d.planets).find((p) => p.colony?.owner === rival)!
      home.colony!.defense = 0
      home.colony!.population = 4
      fleetAt(d, d.playerId, home.systemId, ['troopTransport', 'frigate'], 'mine')
    })
    const planetId = homeworld(landing, rival).id
    const after = run(landing, { type: 'invade', empireId: s.playerId, fleetId: 'mine' as FleetId, planetId })
    expect(after.planets[planetId].colony).toMatchObject({ owner: s.playerId, population: 4 })
  })
})
