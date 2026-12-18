import { describe, expect, it } from 'vitest'
import { SPECIES } from '../data/species'
import { TICKS_PER_DAY } from '../data/time'
import { checkCampaign, createMission, isLocked, opensCampaign } from '../campaign/campaign'
import { hopDistances } from '../galaxy/graph'
import { CAMPAIGNS, controlWorld, firstBloodSystems, MISSION_ORDER, MISSIONS } from '../campaign/missions'
import { SENTINEL_ID } from '../data/sentinels'
import { atWar } from '../diplomacy/relations'
import { validateCommand } from '../commands'
import { deserializeGame, serializeGame } from '../save'
import { coloniesOf, isBesieged } from '../state'
import { colonyReport } from '../economy/economy'
import { CAGE_TRANSPORTS } from '../data/campaign'
import { step as realStep, stepMany as realStepMany } from '../step'
import type { FleetId, GameState, SystemId } from '../types'
import { edit, homeworld, playerFleets, run, stepMany } from './helpers'

const NAMES = { empire: 'The Brood', rival: 'The Warden' }
const hatching = () => createMission('hatching', 'normal', NAMES)
const goalId = (s: GameState) => MISSIONS[s.campaign!.mission].goals[s.campaign!.goal]?.id
const read = (s: GameState) => run(s, { type: 'campaignContinue', empireId: s.playerId })

describe('the campaign', () => {
  it('lists every campaign in order, ending with the Aurel Concord', () => {
    expect(Object.keys(CAMPAIGNS)).toEqual(['brood', 'tidebound', 'lithari', 'choir', 'concord'])
    expect(MISSION_ORDER).toHaveLength(25)
    expect(MISSION_ORDER[0].id).toBe('hatching')
    for (const id of Object.keys(MISSIONS)) expect(MISSION_ORDER.some((m) => m.id === id)).toBe(true)
  })
})

describe('Hatching (the tutorial)', () => {
  it('sets up the Brood on a desert world, two livable worlds next door, and a sleeping warden', () => {
    const s = hatching()
    const player = s.empires[s.playerId]
    expect(player).toMatchObject({ name: NAMES.empire, species: 'brood' })
    expect(homeworld(s).type).toBe('desert')
    const rival = s.empires[s.empireOrder[1]]
    expect(rival).toMatchObject({ name: NAMES.rival, dormant: true })
    for (const systemId of s.systems[player.homeSystemId].neighbours.slice(0, 2)) {
      for (const pid of s.systems[systemId].planetIds) expect(SPECIES.brood.habitability[s.planets[pid].type]).toBeGreaterThanOrEqual(0.8)
    }
    expect(s.campaign).toEqual({ mission: 'hatching', goal: 0, story: 'intro', locks: ['research', 'buildModes'] })
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('opens the campaign with its prologue, then the briefing', () => {
    let s = hatching()
    expect(s.campaign!.story).toBe('intro')
    s = read(s)
    expect(s.campaign).toMatchObject({ story: 'briefing', goal: 0 })
    s = read(s)
    expect(s.campaign!.story).toBeNull()
    expect(s.outcome).toBeNull()
    // Later missions start with their briefing.
    expect(createMission('hunger', 'normal', NAMES).campaign!.story).toBe('briefing')
    expect(Object.values(MISSIONS).filter((m) => opensCampaign(m)).map((m) => m.id)).toEqual(['hatching'])
  })

  it('waits while a story beat is unread, and locks research', () => {
    const s = hatching()
    expect(stepMany(s, 20)).toBe(s)
    expect(isLocked(s, 'research')).toBe(true)
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'efficientMining' })?.key).toBe('error.locked')
    const tile = homeworld(s).surface.findIndex((t) => !t.building && t.terrain !== 'rough')
    expect(validateCommand(s, { type: 'build', empireId: s.playerId, planetId: homeworld(s).id, tile, building: 'researchLab' })?.key).toBe('error.locked')
  })

  it('is played goal by goal to the debriefing, which wins it', () => {
    let s = read(read(hatching()))
    expect(goalId(s)).toBe('openPlanet')
    // A signal for another goal does nothing.
    s = run(s, { type: 'campaignSignal', empireId: s.playerId, signal: 'timeRunning' })
    expect(goalId(s)).toBe('openPlanet')
    s = run(s, { type: 'campaignSignal', empireId: s.playerId, signal: 'planetOpened' })
    expect(goalId(s)).toBe('buildMine')
    const planet = homeworld(s)
    const tile = planet.surface.findIndex((t) => !t.building && t.terrain !== 'rough')
    s = run(s, { type: 'build', empireId: s.playerId, planetId: planet.id, tile, building: 'mine' })
    expect(goalId(s)).toBe('runTime')
    s = run(s, { type: 'campaignSignal', empireId: s.playerId, signal: 'timeRunning' })
    expect(goalId(s)).toBe('colonyShip')
    s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: planet.id, ship: 'colonyShip' })
    expect(goalId(s)).toBe('sendShip')
    // The ship is builtâ€¦
    s = stepMany(s, 20 * TICKS_PER_DAY)
    const fleet = Object.values(s.fleets).find((f) => f.owner === s.playerId && f.ships.some((ship) => ship.type === 'colonyShip'))!
    const target = s.systems[s.empires[s.playerId].homeSystemId].neighbours[0]
    // â€¦sentâ€¦
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: fleet.id as FleetId, to: target })
    expect(goalId(s)).toBe('settle')
    s = stepMany(s, 15 * TICKS_PER_DAY)
    // â€¦and settles.
    s = run(s, { type: 'colonise', empireId: s.playerId, fleetId: fleet.id as FleetId, planetId: s.systems[target].planetIds[0] })
    expect(coloniesOf(s, s.playerId)).toHaveLength(2)
    expect(s.campaign!.story).toBe('debriefing')
    expect(s.outcome).toBeNull()
    s = read(s)
    expect(s.outcome?.result).toBe('victory')
  })

  it('the warden sleeps: no AI turns for a dormant rival', () => {
    const s = read(read(hatching()))
    const rival = s.empireOrder[1]
    const later = Array.from({ length: 30 * TICKS_PER_DAY }).reduce<GameState>((state) => realStep(state), s)
    expect(coloniesOf(later, rival)[0].colony!.construction).toEqual([])
    expect(later.empires[rival].researching).toBeNull()
  })
})

describe('The Hunger', () => {
  const hunger = () => read(createMission('hunger', 'normal', NAMES))
  /** The player's colonies, made up to `count` on free planets (tests only). */
  const withColonies = (s: GameState, count: number) =>
    edit(s, (d) => {
      const home = homeworld(d)
      for (const planet of Object.values(d.planets)) {
        if (Object.values(d.planets).filter((p) => p.colony?.owner === d.playerId).length >= count) break
        if (!planet.colony && planet.type !== 'gas' && planet.surface.length > 0) planet.colony = { ...home.colony!, population: 1, construction: [], shipQueue: [] }
      }
    })

  it('puts poor worlds next door and good ones further out, and pays for the Colony Ships', () => {
    const s = hunger()
    const home = s.empires[s.playerId].homeSystemId
    const hops = hopDistances(s.systems, home)
    const at = (lanes: number) => [...hops].filter(([id, d]) => d === lanes && !s.systems[id].planetIds.some((p) => s.planets[p].colony)).flatMap(([id]) => s.systems[id].planetIds)
    for (const pid of at(1)) expect(SPECIES.brood.habitability[s.planets[pid].type]).toBeLessThan(0.5)
    const good = [...at(2), ...at(3)].filter((pid) => SPECIES.brood.habitability[s.planets[pid].type] >= 0.8)
    expect(good.length).toBeGreaterThanOrEqual(4)
    expect(s.empires[s.playerId].credits).toBeGreaterThanOrEqual(300)
    expect(s.empires[s.empireOrder[1]].dormant).toBe(true)
  })

  it('goes from charting systems to four colonies', () => {
    let s = hunger()
    expect(goalId(s)).toBe('explore')
    s = edit(s, (d) => {
      for (const id of Object.keys(d.systems).slice(0, 10)) d.empires[d.playerId].knowledge[id as keyof typeof d.systems] ??= 'explored'
    })
    s = checkCampaign(s)
    expect(goalId(s)).toBe('buildDome')
    const tile = homeworld(s).surface.findIndex((t) => !t.building && t.terrain !== 'rough')
    s = run(s, { type: 'build', empireId: s.playerId, planetId: homeworld(s).id, tile, building: 'habitatDome' })
    expect(goalId(s)).toBe('secondColony')
    s = checkCampaign(withColonies(s, 2))
    expect(goalId(s)).toBe('fourColonies')
    s = checkCampaign(withColonies(s, 4))
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost when day 150 passes with fewer than four colonies', () => {
    const s = edit(hunger(), (d) => void (d.campaign!.goal = 3))
    expect(checkCampaign(edit(s, (d) => void (d.tick = 149 * TICKS_PER_DAY))).outcome).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick = 150 * TICKS_PER_DAY))).outcome?.result).toBe('defeat')
  })
})

describe('First Blood', () => {
  const firstBlood = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('firstBlood', difficulty, NAMES))
  const sentinelFleets = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === SENTINEL_ID)
  const frigatesAt = (s: GameState, systemId: SystemId) => playerFleets(s).find((f) => f.systemId === systemId && f.ships.some((ship) => ship.type === 'frigate'))!
  const homePlanet = (s: GameState) => coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!

  it('puts a second colony with two Frigates next door, and the sentinels one lane past it', () => {
    const s = firstBlood()
    const { colony, sentinels } = firstBloodSystems(s)
    const hops = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
    expect([hops.get(colony), hops.get(sentinels)]).toEqual([1, 2])
    expect(coloniesOf(s, s.playerId).map((p) => p.systemId)).toContain(colony)
    expect(frigatesAt(s, colony).ships.map((ship) => ship.type)).toEqual(['frigate', 'frigate'])
    expect(sentinelFleets(s).map((f) => [f.systemId, f.ships.length])).toEqual([[sentinels, 3]])
    // An outsider like the pirates: not in the turn order, at war with everyone, and the player sees it.
    expect(s.empireOrder).not.toContain(SENTINEL_ID)
    expect(s.empires[SENTINEL_ID]).toMatchObject({ sentinel: true, pirate: false, species: 'choir' })
    expect(s.empires[s.playerId].knowledge[sentinels]).toBe('visible')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('sizes the sentinels by difficulty', () => {
    expect(sentinelFleets(firstBlood('easy'))[0].ships).toHaveLength(2)
    expect(sentinelFleets(firstBlood('hard'))[0].ships).toHaveLength(4)
  })

  it('the sentinels hold their post, and are always at war, with diplomacy on too', () => {
    const s = firstBlood()
    const later = stepMany(s, 30 * TICKS_PER_DAY)
    expect(sentinelFleets(later)).toEqual(sentinelFleets(s))
    expect(atWar(edit(s, (d) => void (d.options.diplomacy = true)), s.playerId, SENTINEL_ID)).toBe(true)
  })

  it('goes from building Frigates to a fleet of five to the sentinels destroyed', () => {
    let s = firstBlood()
    const { colony, sentinels } = firstBloodSystems(s)
    expect(goalId(s)).toBe('buildFrigates')
    const home = homePlanet(s)
    for (let i = 0; i < 3; i++) s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: home.id, ship: 'frigate' })
    expect(goalId(s)).toBe('gatherFleet')
    s = stepMany(s, 32 * TICKS_PER_DAY)
    // The new Frigates (merged at home by the store; here by hand) join the two next door.
    const built = playerFleets(s).filter((f) => f.systemId === home.systemId && f.ships.some((ship) => ship.type === 'frigate'))
    expect(built.reduce((n, f) => n + f.ships.length, 0)).toBe(3)
    for (const f of built.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: built[0].id, otherFleetId: f.id })
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: built[0].id, to: colony })
    s = stepMany(s, 6 * TICKS_PER_DAY)
    s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: frigatesAt(s, colony).id, otherFleetId: built[0].id })
    expect(goalId(s)).toBe('destroySentinels')
    // A 2D battle waits when the player commands itâ€¦
    const fleet = frigatesAt(s, colony)
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: fleet.id, to: sentinels })
    const tactical = realStepMany(s, 6 * TICKS_PER_DAY, () => false, s.playerId)
    expect(tactical.pendingBattles).toEqual([sentinels])
    // â€¦and the simulated battle wins it.
    s = stepMany(s, 20 * TICKS_PER_DAY)
    expect(sentinelFleets(s)).toEqual([])
    expect(s.campaign!.story).toBe('debriefing')
    expect(read(s).outcome?.result).toBe('victory')
  })
})

describe('The Cage', () => {
  const cage = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('cage', difficulty, NAMES))
  const wardenOf = (s: GameState) => s.empireOrder[1]
  const homePlanet = (s: GameState) => coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!

  it('fortifies the Warden’s world, guards it with Frigates, and charts it for the player', () => {
    const s = cage()
    const control = s.planets[controlWorld(s)]
    expect(control.colony).toMatchObject({ owner: wardenOf(s), defense: 10 + 2 * 20 })
    // Full, and the goal's transports outnumber it.
    expect(control.colony!.population).toBe(colonyReport(s, control).housing)
    expect(CAGE_TRANSPORTS * SPECIES.brood.trait.troopsPerTransport!).toBeGreaterThan(control.colony!.population)
    expect(control.surface.filter((t) => t.building === 'defenseBattery')).toHaveLength(2)
    const guard = Object.values(s.fleets).filter((f) => f.owner === wardenOf(s) && f.ships.some((ship) => ship.type === 'frigate'))
    expect(guard.map((f) => [f.systemId, f.ships.length])).toEqual([[control.systemId, 3]])
    expect(s.empires[s.playerId].knowledge[control.systemId]).not.toBe('unknown')
    expect(playerFleets(s).find((f) => f.ships.some((ship) => ship.type === 'frigate'))!.ships).toHaveLength(6)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('sizes the guard and the batteries by difficulty', () => {
    const easy = cage('easy')
    const hard = cage('hard')
    expect(easy.planets[controlWorld(easy)].colony!.defense).toBe(30)
    expect(hard.planets[controlWorld(hard)].colony!.defense).toBe(50)
  })

  it('the batteries are staffed, and the Warden stays asleep with its guard in orbit', () => {
    const s = cage()
    const later = stepMany(s, 30 * TICKS_PER_DAY)
    const control = later.planets[controlWorld(later)]
    expect(control.colony!.defense).toBe(50)
    expect(control.colony!.population).toBe(s.planets[controlWorld(s)].colony!.population)
    expect(Object.values(later.fleets).filter((f) => f.owner === wardenOf(later))).toEqual(Object.values(s.fleets).filter((f) => f.owner === wardenOf(s)))
  })

  it.each(['normal', 'hard'] as const)('goes from transports to a siege to the control world taken (%s)', (difficulty) => {
    let s = cage(difficulty)
    const control = () => s.planets[controlWorld(s)]
    expect(goalId(s)).toBe('buildTransports')
    const home = homePlanet(s).id
    // On hard the guard is too strong for the six Frigates alone: two more first.
    const extra = difficulty === 'hard' ? 2 : 0
    for (let i = 0; i < extra; i++) s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: home, ship: 'frigate' })
    for (let i = 0; i < CAGE_TRANSPORTS; i++) s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: home, ship: 'troopTransport' })
    expect(goalId(s)).toBe('siege')
    s = stepMany(s, (extra * 10 + 1) * TICKS_PER_DAY)
    const warships = playerFleets(s).filter((f) => f.ships.some((ship) => ship.type === 'frigate'))
    for (const f of warships.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: warships[0].id, otherFleetId: f.id })
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: warships[0].id, to: control().systemId })
    // The warships break the guard and the defense; the transports follow once it is besieged.
    for (let day = 0; day < 80 && !isBesieged(s, control()); day++) s = stepMany(s, TICKS_PER_DAY)
    expect(isBesieged(s, control())).toBe(true)
    expect(goalId(s)).toBe('invade')
    const transports = playerFleets(s).filter((f) => f.ships.some((ship) => ship.type === 'troopTransport'))
    for (const f of transports.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: transports[0].id, otherFleetId: f.id })
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: transports[0].id, to: control().systemId })
    for (let day = 0; day < 60 && s.fleets[transports[0].id]?.systemId !== control().systemId; day++) s = stepMany(s, TICKS_PER_DAY)
    s = run(s, { type: 'invade', empireId: s.playerId, fleetId: transports[0].id, planetId: control().id })
    expect(control().colony!.owner).toBe(s.playerId)
    expect(s.campaign!.story).toBe('debriefing')
    expect(read(s).outcome?.result).toBe('victory')
  })
})
