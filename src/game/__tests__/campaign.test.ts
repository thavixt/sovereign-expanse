import { describe, expect, it } from 'vitest'
import { defendingTroops } from '../combat/combat'
import { SPECIES } from '../data/species'
import { TICKS_PER_DAY } from '../data/time'
import { checkCampaign, closesCampaign, createMission, isLocked, opensCampaign } from '../campaign/campaign'
import { hopDistances } from '../galaxy/graph'
import { CAMPAIGNS, controlWorld, escortRoute, firstBloodSystems, outpostPlanet, overTheWallSystems, MISSION_ORDER, MISSIONS } from '../campaign/missions'
import { SENTINEL_ID } from '../data/sentinels'
import { autoResolve, battleResult, createBattle } from '../../tactical/engine'
import { PIRATE_ID } from '../data/pirates'
import { atWar, pairKey, relationOf } from '../diplomacy/relations'
import { firstRelation } from '../diplomacy/diplomacy'
import { attitudeOf } from '../diplomacy/attitude'
import { validateCommand } from '../commands'
import { deserializeGame, serializeGame } from '../save'
import { coloniesOf, isBesieged } from '../state'
import { colonyReport } from '../economy/economy'
import { CAGE_TRANSPORTS, LOW_TIDE, PAGES_IN_THE_DEEP, SIEGE_GRACE_DAYS, STOLEN_PAGES, VOICES, WAKING, LEDGER, REFUSAL, NO_SHOTS, QUIETING } from '../data/campaign'
import { step as realStep, stepMany as realStepMany } from '../step'
import type { Command, EmpireId, FleetId, GameState, SystemId } from '../types'
import { edit, homeworld, playerFleets, run, step, stepMany } from './helpers'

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
    // Each campaign's first mission, and only those.
    for (const m of Object.values(MISSIONS)) expect(opensCampaign(m)).toBe(CAMPAIGNS[m.campaign].missions[0] === m.id)
    expect(opensCampaign(MISSIONS.hatching)).toBe(true)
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
    // Full, and the goal's transports outnumber it, its batteries included.
    expect(control.colony!.population).toBe(colonyReport(s, control).housing)
    expect(CAGE_TRANSPORTS * SPECIES.brood.trait.troopsPerTransport!).toBeGreaterThan(defendingTroops(s, control))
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
    const carrying = () => playerFleets(s).filter((f) => f.ships.some((ship) => ship.type === 'troopTransport'))
    const built = () => carrying().reduce((n, f) => n + f.ships.filter((ship) => ship.type === 'troopTransport').length, 0)
    for (let day = 0; day < 60 && built() < CAGE_TRANSPORTS; day++) s = stepMany(s, TICKS_PER_DAY)
    const transports = carrying()
    for (const f of transports.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: transports[0].id, otherFleetId: f.id })
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: transports[0].id, to: control().systemId })
    for (let day = 0; day < 60 && s.fleets[transports[0].id]?.systemId !== control().systemId; day++) s = stepMany(s, TICKS_PER_DAY)
    s = run(s, { type: 'invade', empireId: s.playerId, fleetId: transports[0].id, planetId: control().id })
    expect(control().colony!.owner).toBe(s.playerId)
    expect(s.campaign!.story).toBe('debriefing')
    expect(read(s).outcome?.result).toBe('victory')
  })
})

describe('Over the Wall', () => {
  const overTheWall = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('overTheWall', difficulty, NAMES))
  const tidebound = (s: GameState) => s.empireOrder[1]
  const guards = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === tidebound(s) && f.ships.some((ship) => ship.type === 'frigate'))
  const planetAt = (s: GameState, systemId: SystemId) => s.planets[s.systems[systemId].planetIds[0]]

  it('lays a path out: a forward colony, a guarded gate, and a full, fortified outpost', () => {
    const s = overTheWall()
    const { forward, gate, outpost, second } = overTheWallSystems(s)
    const hops = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
    expect([hops.get(forward), hops.get(gate), hops.get(outpost)]).toEqual([1, 2, 3])
    expect(planetAt(s, forward).colony).toMatchObject({ owner: s.playerId, population: 5 })
    expect(planetAt(s, forward).surface.some((t) => t.building === 'shipyard')).toBe(true)
    if (second) expect(planetAt(s, second).colony!.owner).toBe(s.playerId)
    const post = planetAt(s, outpost)
    expect(post).toMatchObject({ id: outpostPlanet(s), type: 'ocean' })
    expect(post.colony).toMatchObject({ owner: tidebound(s), population: colonyReport(s, post).housing, defense: 50 })
    expect(guards(s).map((f) => [f.systemId, f.ships.length]).sort()).toEqual([[gate, 3], [outpost, 3]].sort())
    expect(s.empires[tidebound(s)]).toMatchObject({ dormant: true, species: 'tidebound' })
    expect(s.empires[s.playerId].knowledge[outpost]).not.toBe('unknown')
    expect(s.campaign!.locks).toEqual(['research'])
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('sizes the guards and the batteries by difficulty', () => {
    expect(guards(overTheWall('easy')).map((f) => f.ships.length)).toEqual([2, 2])
    const hard = overTheWall('hard')
    expect(guards(hard).map((f) => f.ships.length)).toEqual([4, 4])
    expect(planetAt(hard, overTheWallSystems(hard).outpost).colony!.defense).toBe(50)
  })

  it('closes the campaign: the debriefing, then the epilogue, then victory', () => {
    // The outpost taken: the last goal met.
    let s = checkCampaign(edit(overTheWall(), (d) => {
      d.campaign!.goal = 3
      d.planets[outpostPlanet(d)].colony!.owner = d.playerId
    }))
    expect(s.campaign!.story).toBe('debriefing')
    s = read(s)
    expect(s.campaign!.story).toBe('outro')
    expect(s.outcome).toBeNull()
    expect(read(s).outcome?.result).toBe('victory')
    for (const m of Object.values(MISSIONS)) expect(closesCampaign(m)).toBe(CAMPAIGNS[m.campaign].missions.at(-1) === m.id)
  })

  it.each(['normal', 'hard'] as const)('is played from a rally point to the outpost taken (%s)', (difficulty) => {
    let s = overTheWall(difficulty)
    const { forward, outpost } = overTheWallSystems(s)
    const home = coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!.id
    const front = planetAt(s, forward).id
    const post = () => planetAt(s, outpost)
    expect(goalId(s)).toBe('rallyPoint')
    s = run(s, { type: 'setRallyPoint', empireId: s.playerId, planetId: home, target: front })
    expect(goalId(s)).toBe('buildMode')
    s = run(s, { type: 'setBuildMode', empireId: s.playerId, planetId: home, mode: 'economy' })
    expect(goalId(s)).toBe('breakGuard')
    // Frigates at home (they rally to the front), transports at the front: enough troops for a full world.
    const extra = difficulty === 'hard' ? 4 : 2
    const transports = Math.floor(defendingTroops(s, post()) / SPECIES.brood.trait.troopsPerTransport!) + 1
    for (let i = 0; i < extra; i++) s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: home, ship: 'frigate' })
    for (let i = 0; i < transports; i++) s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: front, ship: 'troopTransport' })
    // The Frigates at home join the ones at the front.
    const homeFleet = playerFleets(s).find((f) => f.systemId === s.empires[s.playerId].homeSystemId && f.ships.some((ship) => ship.type === 'frigate'))!
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: homeFleet.id, to: forward })
    s = stepMany(s, (extra * 10 + 8) * TICKS_PER_DAY)
    const fleetsWith = (type: string) => playerFleets(s).filter((f) => f.systemId === forward && f.path.length === 0 && f.ships.some((ship) => ship.type === type))
    const warships = fleetsWith('frigate')
    for (const f of warships.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: warships[0].id, otherFleetId: f.id })
    const war = warships[0].id
    // On to the outpost: stopped at the gate, the fleet fights, then is sent on again.
    for (let day = 0; day < 80 && !isBesieged(s, post()); day++) {
      const fleet = s.fleets[war]
      if (!fleet) break
      if (fleet.path.length === 0 && fleet.systemId !== outpost && !s.battles[fleet.systemId]) s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: war, to: outpost })
      s = stepMany(s, TICKS_PER_DAY)
    }
    expect(isBesieged(s, post())).toBe(true)
    expect(goalId(s)).toBe('takeOutpost')
    const built = () => fleetsWith('troopTransport').reduce((n, f) => n + f.ships.length, 0)
    for (let day = 0; day < 40 && built() < transports; day++) s = stepMany(s, TICKS_PER_DAY)
    const carriers = fleetsWith('troopTransport')
    for (const f of carriers.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: carriers[0].id, otherFleetId: f.id })
    expect(s.fleets[carriers[0].id].ships).toHaveLength(transports)
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: carriers[0].id, to: outpost })
    for (let day = 0; day < 40 && s.fleets[carriers[0].id]?.systemId !== outpost; day++) s = stepMany(s, TICKS_PER_DAY)
    s = run(s, { type: 'invade', empireId: s.playerId, fleetId: carriers[0].id, planetId: post().id })
    expect(post().colony!.owner).toBe(s.playerId)
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('Low Tide', () => {
  const lowTide = () => read(read(createMission('lowTide', 'normal', { empire: 'The Tidebound', rival: 'The Brood' })))
  const free = (s: GameState, planetId: string) => s.planets[planetId as keyof typeof s.planets].surface.findIndex((t) => !t.building && t.terrain !== 'rough')

  it('opens the Tidebound campaign with its prologue, on two damaged colonies, research unlocked', () => {
    const s = createMission('lowTide', 'normal', NAMES)
    expect(s.campaign).toMatchObject({ story: 'intro', locks: [] })
    const colonies = coloniesOf(s, s.playerId)
    expect(colonies).toHaveLength(2)
    expect(colonies.map((p) => p.colony!.population)).toEqual([LOW_TIDE.population, LOW_TIDE.population])
    expect(colonies.flatMap((p) => p.surface.filter((t) => t.building === 'mine' || t.building === 'tradeHub'))).toEqual([])
    expect(s.empires[s.playerId].species).toBe('tidebound')
    expect(s.empires[s.empireOrder[1]]).toMatchObject({ dormant: true, species: 'brood' })
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from a Research Lab to a queue to two technologies, with both colonies rebuilt', () => {
    let s = lowTide()
    const [home, second] = coloniesOf(s, s.playerId).map((p) => p.id)
    expect(goalId(s)).toBe('buildLab')
    s = run(s, { type: 'build', empireId: s.playerId, planetId: home, tile: free(s, home), building: 'researchLab' })
    expect(goalId(s)).toBe('chooseResearch')
    s = run(s, { type: 'setResearch', empireId: s.playerId, tech: 'efficientMining' })
    expect(goalId(s)).toBe('queueResearch')
    s = run(s, { type: 'queueResearch', empireId: s.playerId, tech: 'improvedDrives' })
    expect(goalId(s)).toBe('rebuild')
    // Rebuilt (by hand here), and the people back to staff it all.
    s = edit(s, (d) => {
      for (const id of [home, second]) {
        const planet = d.planets[id]
        for (let n = planet.surface.filter((t) => t.building).length; n < LOW_TIDE.rebuilt; n++) planet.surface[free(d, id)].building = 'mine'
        planet.colony!.population = 8
      }
    })
    s = checkCampaign(s)
    expect(goalId(s)).toBe('twoTechs')
    for (let day = 0; day < 120 && s.empires[s.playerId].techs.length < 2; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.empires[s.playerId].techs).toEqual(['efficientMining', 'improvedDrives'])
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('Pages in the Deep', () => {
  const pages = () => read(createMission('pagesInTheDeep', 'normal', NAMES))

  it('starts with one Research Lab, a Colony Ship, and an ocean world and a desert one next door', () => {
    const s = pages()
    const home = homeworld(s)
    expect(home.surface.filter((t) => t.building === 'researchLab')).toHaveLength(1)
    expect(playerFleets(s).some((f) => f.ships.some((ship) => ship.type === 'colonyShip'))).toBe(true)
    const next = s.systems[home.systemId].neighbours.flatMap((id) => s.systems[id].planetIds.map((p) => s.planets[p].type))
    expect(next).toEqual(expect.arrayContaining(['ocean', 'desert']))
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('is lost when the Brood return before three technologies, even with an earlier goal still open', () => {
    const s = pages()
    expect(goalId(s)).toBe('settleOcean')
    expect(checkCampaign(edit(s, (d) => void (d.tick = (PAGES_IN_THE_DEEP.deadline - 1) * TICKS_PER_DAY))).outcome).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick = PAGES_IN_THE_DEEP.deadline * TICKS_PER_DAY))).outcome?.result).toBe('defeat')
  })

  it('can be won in time: an ocean colony, two more labs, Tidal Archives and two more technologies', () => {
    let s = pages()
    const home = homeworld(s)
    const ocean = s.systems[home.systemId].neighbours.map((id) => s.planets[s.systems[id].planetIds[0]]).find((p) => p.type === 'ocean')!
    const ship = playerFleets(s).find((f) => f.ships.some((x) => x.type === 'colonyShip'))!
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: ship.id, to: ocean.systemId })
    s = run(s, { type: 'setResearch', empireId: s.playerId, tech: 'tidalArchives' })
    s = run(s, { type: 'queueResearch', empireId: s.playerId, tech: 'efficientMining' })
    s = run(s, { type: 'queueResearch', empireId: s.playerId, tech: 'improvedDrives' })
    const tiles = home.surface.flatMap((t, i) => (!t.building && t.terrain !== 'rough' ? [i] : [])).slice(0, 2)
    for (const tile of tiles) s = run(s, { type: 'build', empireId: s.playerId, planetId: home.id, tile, building: 'researchLab' })
    for (let day = 0; day < 20 && s.fleets[ship.id]?.systemId !== ocean.systemId; day++) s = stepMany(s, TICKS_PER_DAY)
    s = run(s, { type: 'colonise', empireId: s.playerId, fleetId: ship.id, planetId: ocean.id })
    expect(goalId(s)).toBe('tidalArchives')
    for (let day = 0; day < PAGES_IN_THE_DEEP.deadline && !s.campaign!.story && !s.outcome; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.outcome).toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
    expect(s.empires[s.playerId].techs).toContain('tidalArchives')
  })
})

describe('Strangers', () => {
  const names = { empire: 'The Tidebound', rival: 'The Stone Assembly', other: 'The Brood' }
  const strangers = () => read(createMission('strangers', 'normal', names))
  const meet = (s: GameState) =>
    edit(s, (d) => {
      d.relations[pairKey(d.playerId, d.empireOrder[1])] = firstRelation(d.tick)
    })

  it('brings in diplomacy with spies kept out, and two awake rivals: the Lithari and the Brood', () => {
    const s = strangers()
    const [, lithari, brood] = s.empireOrder
    expect(s.options.diplomacy).toBe(true)
    expect(s.empires[lithari]).toMatchObject({ name: names.rival, species: 'lithari', temperament: 'peaceful' })
    expect(s.empires[brood]).toMatchObject({ name: names.other, species: 'brood', temperament: 'aggressive' })
    expect(s.empires[lithari].dormant).toBeUndefined()
    expect(homeworld(s, lithari).type).toBe(SPECIES.lithari.homeworld)
    expect(s.empires[s.playerId].knowledge[s.empires[lithari].homeSystemId]).not.toBe('unknown')
    expect(validateCommand(s, { type: 'fundCounterIntel', empireId: s.playerId, funding: 'low' })?.key).toBe('error.locked')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from meeting the Lithari to Diplomacy to a peace kept until day 150', () => {
    let s = strangers()
    expect(goalId(s)).toBe('meetLithari')
    s = checkCampaign(meet(s))
    expect(goalId(s)).toBe('openDiplomacy')
    s = run(s, { type: 'campaignSignal', empireId: s.playerId, signal: 'diplomacyOpened' })
    expect(goalId(s)).toBe('keepPeace')
    expect(checkCampaign(edit(s, (d) => void (d.tick = 148 * TICKS_PER_DAY))).campaign!.story).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick = 149 * TICKS_PER_DAY))).campaign!.story).toBe('debriefing')
  })

  it('is lost at war with the Lithari, whoever declares it', () => {
    const s = meet(strangers())
    const war = edit(s, (d) => void (d.relations[pairKey(d.playerId, d.empireOrder[1])].status = 'war'))
    expect(checkCampaign(war).outcome?.result).toBe('defeat')
  })

  it('plays 150 days with both rivals awake without errors', () => {
    let s = strangers()
    for (let i = 0; i < 150 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('Stolen Pages', () => {
  const stolen = () => read(createMission('stolenPages', 'normal', NAMES))

  it('meets the Brood at peace under a truce, with the pages’ techs, and spies unlocked', () => {
    const s = stolen()
    const brood = s.empireOrder[1]
    expect(relationOf(s, s.playerId, brood)).toMatchObject({ status: 'peace', treaty: true, truceUntil: STOLEN_PAGES.truceDays * TICKS_PER_DAY })
    expect(s.empires[brood].techs).toEqual(STOLEN_PAGES.broodTechs)
    expect(validateCommand(s, { type: 'fundCounterIntel', empireId: s.playerId, funding: 'low' })).toBeNull()
    expect(coloniesOf(s, s.playerId)).toHaveLength(3)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from counter-intelligence to a network of 40 to research stolen', () => {
    let s = stolen()
    const brood = s.empireOrder[1]
    s = run(s, { type: 'fundCounterIntel', empireId: s.playerId, funding: 'low' })
    expect(goalId(s)).toBe('fundNetwork')
    s = run(s, { type: 'fundNetwork', empireId: s.playerId, target: brood, funding: 'high' })
    expect(goalId(s)).toBe('network40')
    for (let day = 0; day < 120 && goalId(s) === 'network40'; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(goalId(s)).toBe('stealResearch')
    // Missions until one works (each may fail, or be caught).
    for (let day = 0; day < 200 && goalId(s) === 'stealResearch' && !s.outcome; day++) {
      if (!validateCommand(s, { type: 'spyMission', empireId: s.playerId, target: brood, mission: 'stealResearch' }))
        s = run(s, { type: 'spyMission', empireId: s.playerId, target: brood, mission: 'stealResearch' })
      else s = stepMany(s, TICKS_PER_DAY)
    }
    expect(s.outcome).toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost when caught spying twice', () => {
    const s = stolen()
    const caught = (times: number) =>
      edit(s, (d) => void (d.relations[pairKey(d.playerId, d.empireOrder[1])].incidents = Array.from({ length: times }, () => ({ by: d.playerId, tick: 0 }))))
    expect(checkCampaign(caught(1)).outcome).toBeNull()
    expect(checkCampaign(caught(2)).outcome?.result).toBe('defeat')
  })
})

describe('What the Water Kept', () => {
  const names = { empire: 'The Tidebound', rival: 'The Stone Assembly', other: 'The Brood' }
  const water = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('whatTheWaterKept', difficulty, names))
  const raiders = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === PIRATE_ID)
  const escortOf = (s: GameState) => Object.values(s.fleets).find((f) => f.ships.some((x) => x.id === s.campaign!.refs!.escort))

  it('sets up the war zone: friends with the Lithari, at war with the Brood, raiders on the way, Nauleth’s ship tracked', () => {
    const s = water()
    const [, lithari, brood] = s.empireOrder
    expect(relationOf(s, s.playerId, lithari)).toMatchObject({ status: 'peace', treaty: true })
    expect(relationOf(s, s.playerId, brood)!.status).toBe('war')
    expect(relationOf(s, lithari, brood)!.status).toBe('war')
    const route = escortRoute(s)
    expect(route[0]).toBe(s.empires[s.playerId].homeSystemId)
    expect(route.at(-1)).toBe(s.empires[lithari].homeSystemId)
    expect(raiders(s).length).toBeGreaterThanOrEqual(1)
    for (const f of raiders(s)) {
      expect(route).toContain(f.systemId)
      expect(f.ships).toHaveLength(3)
    }
    expect(escortOf(s)).toMatchObject({ owner: s.playerId })
    expect(escortOf(s)!.ships.find((x) => x.id === s.campaign!.refs!.escort)!.type).toBe('colonyShip')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('sizes the raiders by difficulty, and they hold their systems', () => {
    expect(raiders(water('hard'))[0].ships).toHaveLength(4)
    const s = water('easy')
    expect(raiders(s)[0].ships).toHaveLength(2)
    expect(raiders(stepMany(s, 20 * TICKS_PER_DAY)).map((f) => f.systemId)).toEqual(raiders(s).map((f) => f.systemId))
  })

  it('goes from a patrol to Defend area to Nauleth delivered, then the Tidebound’s epilogue', () => {
    let s = water()
    const [a, b] = escortRoute(s)
    const warships = playerFleets(s).filter((f) => f.ships.some((x) => x.type === 'frigate' || x.type === 'destroyer'))
    s = run(s, { type: 'setPatrol', empireId: s.playerId, fleetId: warships[0].id, systems: [a, b] })
    expect(goalId(s)).toBe('defendArea')
    s = run(s, { type: 'setGuard', empireId: s.playerId, fleetId: warships[1].id, guard: { post: a, retake: true } })
    expect(goalId(s)).toBe('escort')
    // Delivered (moved there by hand here).
    const lithariHome = s.empires[s.empireOrder[1]].homeSystemId
    s = checkCampaign(edit(s, (d) => void (d.fleets[escortOf(d)!.id].systemId = lithariHome)))
    expect(s.campaign!.story).toBe('debriefing')
    s = read(s)
    expect(s.campaign!.story).toBe('outro')
    expect(read(s).outcome?.result).toBe('victory')
  })

  it('is lost with Nauleth’s ship: destroyed, or spent on a colony', () => {
    const s = water()
    const gone = edit(s, (d) => {
      const fleet = escortOf(d)!
      fleet.ships = fleet.ships.filter((x) => x.id !== d.campaign!.refs!.escort)
      if (fleet.ships.length === 0) delete d.fleets[fleet.id]
    })
    expect(checkCampaign(gone).outcome?.result).toBe('defeat')
  })

  it('plays 100 days with both rivals awake without errors', () => {
    let s = water()
    for (let i = 0; i < 100 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('Deep Roots', () => {
  const deepRoots = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(read(createMission('deepRoots', difficulty, NAMES)))
  const raiders = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === PIRATE_ID)

  it('opens the Lithari campaign: three colonies to hold, raiders yet to come', () => {
    const s = createMission('deepRoots', 'normal', NAMES)
    expect(s.campaign!.story).toBe('intro')
    expect(s.empires[s.playerId].species).toBe('lithari')
    expect(coloniesOf(s, s.playerId)).toHaveLength(3)
    expect(raiders(s)).toEqual([])
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from batteries side by side to the Defense build mode', () => {
    let s = deepRoots()
    const home = homeworld(s)
    const side = Math.round(Math.sqrt(home.surface.length))
    const pair = home.surface.findIndex((t, i) => !t.building && t.terrain !== 'rough' && i % side < side - 1 && !home.surface[i + 1].building && home.surface[i + 1].terrain !== 'rough')
    s = edit(s, (d) => {
      d.planets[home.id].surface[pair].building = 'defenseBattery'
      d.planets[home.id].surface[pair + 1].building = 'defenseBattery'
    })
    s = checkCampaign(s)
    expect(goalId(s)).toBe('defenseMode')
    s = run(s, { type: 'setBuildMode', empireId: s.playerId, planetId: home.id, mode: 'defense' })
    expect(goalId(s)).toBe('holdOut')
  })

  it('sends the waves on their days, by difficulty, and is won once both are gone', () => {
    let s = edit(deepRoots(), (d) => void (d.campaign!.goal = 2))
    // (Day 60 starts at tick 59 days: day numbers start at 1.)
    s = checkCampaign(edit(s, (d) => void (d.tick = 58 * TICKS_PER_DAY)))
    expect(raiders(s)).toEqual([])
    s = checkCampaign(edit(s, (d) => void (d.tick = 59 * TICKS_PER_DAY)))
    expect(raiders(s).map((f) => f.ships.length)).toEqual([3])
    expect(s.campaign!.refs).toMatchObject({ wave0: 'sent' })
    // Sent once only.
    expect(raiders(checkCampaign(s))).toHaveLength(1)
    s = checkCampaign(edit(s, (d) => void (d.tick = 119 * TICKS_PER_DAY)))
    expect(raiders(s).map((f) => f.ships.length).sort()).toEqual([3, 5])
    // Both gone (destroyed, or they left): won.
    s = checkCampaign(edit(s, (d) => {
      for (const f of Object.values(d.fleets)) if (f.owner === PIRATE_ID) delete d.fleets[f.id]
      d.pirates = {}
    }))
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost when a colony stays besieged for 10 days', () => {
    let s = edit(deepRoots(), (d) => void (d.tick = 60 * TICKS_PER_DAY))
    s = checkCampaign(s)
    const raid = raiders(s)[0]
    const victim = coloniesOf(s, s.playerId)[1]
    s = edit(s, (d) => {
      d.fleets[raid.id].systemId = victim.systemId
      d.fleets[raid.id].path = []
      d.planets[victim.id].colony!.defense = 0
    })
    // Besieged: not lost yet, while help may still come.
    s = checkCampaign(s)
    expect(s.outcome).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick += (SIEGE_GRACE_DAYS - 1) * TICKS_PER_DAY))).outcome).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick += SIEGE_GRACE_DAYS * TICKS_PER_DAY))).outcome?.result).toBe('defeat')
  })
})

describe('Slow Fire', () => {
  const names = { empire: 'The Lithari', rival: 'The Aurel Concord', other: 'The Brood' }
  const slowFire = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('slowFire', difficulty, names))

  it('starts at war with the Concord and the Brood, who are at peace with each other', () => {
    const s = slowFire()
    const [, concord, brood] = s.empireOrder
    expect(relationOf(s, s.playerId, concord)!.status).toBe('war')
    expect(relationOf(s, s.playerId, brood)!.status).toBe('war')
    expect(relationOf(s, concord, brood)!.status).toBe('peace')
    expect(s.empires[concord]).toMatchObject({ species: 'concord', name: names.rival })
    expect(Object.values(s.fleets).filter((f) => f.owner === brood && f.ships.some((x) => x.type === 'frigate'))[0].ships).toHaveLength(4)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from peace with the Concord to a Brood colony taken; losing the homeworld loses it', () => {
    let s = slowFire()
    const [, concord, brood] = s.empireOrder
    s = checkCampaign(edit(s, (d) => void (d.relations[pairKey(d.playerId, concord)] = { ...firstRelation(d.tick), treaty: true })))
    expect(goalId(s)).toBe('takeBroodColony')
    s = checkCampaign(edit(s, (d) => void (d.relations[pairKey(d.playerId, brood)].captured = { [d.playerId]: 1 })))
    expect(s.campaign!.story).toBe('debriefing')
    const fresh = slowFire()
    const home = coloniesOf(fresh, fresh.playerId).find((p) => p.systemId === fresh.empires[fresh.playerId].homeSystemId)!
    expect(checkCampaign(edit(fresh, (d) => void (d.planets[home.id].colony!.owner = d.empireOrder[2]))).outcome?.result).toBe('defeat')
  })

  it('the Concord come to accept peace, with every rival awake', () => {
    let s = slowFire()
    const concord = s.empireOrder[1]
    let day = 0
    for (; day < 300 && relationOf(s, s.playerId, concord)!.status === 'war' && !s.outcome; day++) {
      if (day % 10 === 0 && !validateCommand(s, { type: 'proposePeace', empireId: s.playerId, target: concord })) s = run(s, { type: 'proposePeace', empireId: s.playerId, target: concord })
      for (let i = 0; i < TICKS_PER_DAY; i++) s = realStep(s)
    }
    expect(relationOf(s, s.playerId, concord)!.status).toBe('peace')
    expect(day).toBeGreaterThanOrEqual(90)
  })
})

describe('The Long Siege', () => {
  const siege = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('longSiege', difficulty, NAMES))
  const world = (s: GameState) => s.planets[s.campaign!.refs!.besieged as keyof typeof s.planets]
  const besiegers = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === s.empireOrder[1] && f.systemId === world(s).systemId)

  it('starts with the second world besieged and miserable, unrest switched on alone', () => {
    const s = siege()
    expect(s.options).toMatchObject({ unrest: true, randomEvents: false })
    expect(isBesieged(s, world(s))).toBe(true)
    expect(besiegers(s)[0].ships).toHaveLength(6)
    expect(colonyReport(s, world(s)).morale).toBeLessThan(15)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('its unrest grows while the siege lasts; still besieged after day 60 (it may break away from then), lost', () => {
    let s = edit(siege(), (d) => void (d.campaign!.goal = 1))
    s = stepMany(s, 30 * TICKS_PER_DAY)
    expect(world(s).colony!.unrest).toBeGreaterThanOrEqual(25)
    s = stepMany(s, 29 * TICKS_PER_DAY)
    expect(s.outcome).toBeNull()
    for (let day = 0; day < 5 && !s.outcome; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.outcome?.result).toBe('defeat')
    // Losing the world itself loses it too.
    expect(checkCampaign(edit(siege(), (d) => void (world(d).colony!.owner = d.empireOrder[1]))).outcome?.result).toBe('defeat')
  })

  it.each([false, true])('the starting fleet (one fleet) breaks the siege at once on hard (2D battles: %s)', (tactical) => {
    let s = run(siege('hard'), { type: 'campaignSignal', empireId: siege().playerId, signal: 'planetOpened' })
    const fleet = playerFleets(s).find((f) => f.ships.some((x) => x.type === 'frigate'))!
    expect(fleet.ships.map((x) => x.type).sort()).toEqual(['destroyer', 'destroyer', 'frigate', 'frigate', 'frigate', 'frigate'])
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: fleet.id, to: world(s).systemId })
    for (let i = 0; i < 60 * TICKS_PER_DAY && !s.outcome && s.campaign!.story !== 'debriefing'; i++) {
      if (s.pendingBattles.length) {
        const battle = createBattle(s, s.pendingBattles[0], s.playerId)
        autoResolve(battle)
        s = run(s, { type: 'resolveBattle', empireId: s.playerId, systemId: s.pendingBattles[0], hulls: battleResult(battle) })
        continue
      }
      s = realStep(s, (e) => !e.isPlayer, tactical ? s.playerId : null)
    }
    expect(s.outcome).toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('goes from opening the world to the siege broken to its people calm again', () => {
    let s = siege()
    s = run(s, { type: 'campaignSignal', empireId: s.playerId, signal: 'planetOpened' })
    expect(goalId(s)).toBe('breakSiege')
    s = stepMany(s, 20 * TICKS_PER_DAY)
    expect(world(s).colony!.unrest).toBeGreaterThan(0)
    // The besiegers destroyed (by hand here).
    s = checkCampaign(edit(s, (d) => {
      for (const f of besiegers(d)) delete d.fleets[f.id]
    }))
    expect(goalId(s)).toBe('calm')
    for (let day = 0; day < 60 && !s.campaign!.story; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(world(s).colony!.unrest).toBe(0)
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('Ruins', () => {
  const ruins = () => read(createMission('ruins', 'normal', NAMES))
  const ruinAt = (s: GameState, i: number) => s.campaign!.refs![`ruin${i}`] as SystemId
  const parkAt = (s: GameState, owner: EmpireId, systemId: SystemId) =>
    edit(s, (d) => {
      const fleet = Object.values(d.fleets).find((f) => f.owner === owner)!
      fleet.systemId = systemId
      fleet.path = []
    })

  it('brings in random events, four ruins two to four lanes out, and the Concord at peace', () => {
    const s = ruins()
    expect(s.options.randomEvents).toBe(true)
    const sites = [0, 1, 2, 3].map((i) => ruinAt(s, i))
    expect(new Set(sites).size).toBe(4)
    const hops = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
    for (const id of sites) expect(hops.get(id)).toBeGreaterThanOrEqual(2)
    expect(MISSIONS.ruins.targets!(s.campaign!.refs!).map((t) => t.systemId)).toEqual(sites)
    expect(relationOf(s, s.playerId, s.empireOrder[1])).toMatchObject({ status: 'peace', treaty: true })
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('scripts the first events: ruins on day 3, a derelict on day 10, a merchant on day 18', () => {
    let s = ruins()
    const logged = (key: string) => s.log.some((e) => e.empireId === s.playerId && e.message.key === key)
    s = checkCampaign(edit(s, (d) => void (d.tick = 2 * TICKS_PER_DAY)))
    expect(s.campaign!.refs!.ancientRuins).toBe('done')
    expect(s.campaign!.refs!.derelictShip).toBeUndefined()
    s = checkCampaign(edit(s, (d) => void (d.tick = 9 * TICKS_PER_DAY)))
    expect(logged('log.event.derelictShip')).toBe(true)
    s = checkCampaign(edit(s, (d) => void (d.tick = 17 * TICKS_PER_DAY)))
    expect(s.offers.some((o) => o.empireId === s.playerId)).toBe(true)
    expect(goalId(s)).toBe('merchant')
    s = run(s, { type: 'declineOffer', empireId: s.playerId, offerId: s.offers.find((o) => o.empireId === s.playerId)!.id })
    expect(goalId(s)).toBe('findRuins')
  })

  it.each([true, false])('is a race: a player sending every ship at once wins it, a passive one loses (active: %s)', (active) => {
    let s = ruins()
    const sites = [0, 1, 2, 3].map((i) => ruinAt(s, i))
    for (let i = 0; i < 200 * TICKS_PER_DAY && !s.outcome && s.campaign!.story !== 'debriefing'; i++) {
      if (s.campaign!.story) s = read(s)
      // Every idle ship sails for the nearest ruin nobody has found or is heading for.
      const heading = new Set(playerFleets(s).filter((f) => f.path.length > 0).map((f) => f.path.at(-1)))
      for (const f of active ? playerFleets(s).filter((f) => f.path.length === 0) : []) {
        const hops = hopDistances(s.systems, f.systemId)
        const open = sites.filter((id, k) => !s.campaign!.refs![`found${k}`] && !heading.has(id) && id !== f.systemId).sort((a, b) => hops.get(a)! - hops.get(b)!)
        if (!open[0] || validateCommand(s, { type: 'moveFleet', empireId: s.playerId, fleetId: f.id, to: open[0] })) continue
        s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: f.id, to: open[0] })
        heading.add(open[0])
      }
      s = realStep(s)
    }
    if (active) expect(s.campaign!.story).toBe('debriefing')
    else expect(s.outcome?.result).toBe('defeat')
  })

  it('a ruin is found by whoever stops there first: three for the player wins, two for the Concord loses', () => {
    let s = edit(ruins(), (d) => void (d.campaign!.goal = 1))
    for (const i of [0, 1]) s = checkCampaign(parkAt(s, s.playerId, ruinAt(s, i)))
    // Found already: the Concord stopping there later changes nothing.
    s = checkCampaign(parkAt(s, s.empireOrder[1], ruinAt(s, 0)))
    expect(MISSIONS.ruins.targets!(s.campaign!.refs!).map((t) => t.by)).toEqual(['player', 'player', undefined, undefined])
    const lost = checkCampaign(parkAt(checkCampaign(parkAt(s, s.empireOrder[1], ruinAt(s, 2))), s.empireOrder[1], ruinAt(s, 3)))
    expect(lost.outcome?.result).toBe('defeat')
    s = checkCampaign(parkAt(s, s.playerId, ruinAt(s, 3)))
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('The Last to Fall', () => {
  const last = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('lastToFall', difficulty, NAMES))
  const choirFleets = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === s.empireOrder[1] && s.pirates[f.id])
  const atDay = (s: GameState, day: number) => checkCampaign(edit(s, (d) => void (d.tick = (day - 1) * TICKS_PER_DAY)))

  it('sets up four colonies, a strong fleet, and the Choir asleep', () => {
    const s = last()
    expect(coloniesOf(s, s.playerId)).toHaveLength(4)
    expect(s.empires[s.empireOrder[1]]).toMatchObject({ species: 'choir', dormant: true })
    expect(s.empires[s.playerId].techs).toContain('resonantLattice')
    expect(MISSIONS.lastToFall.beats).toEqual(['memory1', 'memory2', 'memory3', 'memory4'])
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('tells the Witness’s memories on their days, the game waiting for each', () => {
    let s = atDay(last(), 24)
    expect(s.campaign!.story).toBeNull()
    s = atDay(s, 25)
    expect(s.campaign!.story).toBe('memory1')
    expect(stepMany(s, 10)).toBe(s)
    s = read(s)
    expect(s.campaign!.story).toBeNull()
    // Told once.
    expect(checkCampaign(s).campaign!.story).toBeNull()
  })

  it('sends the Choir’s assaults under its own flag, with raid orders', () => {
    let s = read(atDay(last(), 25))
    s = atDay(s, 30)
    expect(choirFleets(s).map((f) => f.ships.length)).toEqual([4])
    expect(s.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.raidSighted')).toBe(true)
    // They sail for a colony on their own.
    s = stepMany(s, 3 * TICKS_PER_DAY)
    expect(choirFleets(s)[0].path.length + (s.pirates[choirFleets(s)[0].id].target ? 1 : 0)).toBeGreaterThan(0)
  })

  it('is won once every wave came and none is left, then the Lithari’s epilogue', () => {
    let s = edit(last(), (d) => {
      d.campaign!.goal = 1
      d.campaign!.refs = { memory1: 'told', memory2: 'told', memory3: 'told', memory4: 'told', wave0: 'sent', wave1: 'sent', wave2: 'sent', wave3: 'sent' }
    })
    s = checkCampaign(s)
    expect(s.campaign!.story).toBe('debriefing')
    expect(read(s).campaign!.story).toBe('outro')
  })

  it('can be held on hard: a battery on every colony, Cruisers queued, the fleet sent to whichever colony the Choir go for', () => {
    let s = last('hard')
    const order = (c: Command) => {
      if (!validateCommand(s, c)) s = run(s, c)
    }
    for (const p of coloniesOf(s, s.playerId)) {
      order({ type: 'build', empireId: s.playerId, planetId: p.id, tile: p.surface.findIndex((t) => !t.building && t.terrain !== 'rough'), building: 'defenseBattery' })
    }
    const home = coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!
    order({ type: 'setRepeatShip', empireId: s.playerId, planetId: home.id, ship: 'cruiser' })
    for (let i = 0; i < 260 * TICKS_PER_DAY && !s.outcome && s.campaign!.story !== 'debriefing'; i++) {
      if (s.campaign!.story) s = read(s)
      if (i % TICKS_PER_DAY === 0) {
        const docked = playerFleets(s).filter((f) => f.path.length === 0)
        for (const f of docked.slice(1)) if (f.systemId === docked[0].systemId) order({ type: 'mergeFleets', empireId: s.playerId, fleetId: docked[0].id, otherFleetId: f.id })
        const target = Object.values(s.pirates).map((o) => o.target).find(Boolean)
        const where = target ? s.planets[target].systemId : s.empires[s.playerId].homeSystemId
        for (const f of playerFleets(s).filter((f) => f.path.length === 0 && f.systemId !== where && !s.battles[f.systemId])) order({ type: 'moveFleet', empireId: s.playerId, fleetId: f.id, to: where })
      }
      s = step(s)
    }
    expect(s.outcome).toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost when a colony stays besieged by the Choir for 10 days', () => {
    let s = read(atDay(last(), 25))
    s = atDay(s, 30)
    const victim = coloniesOf(s, s.playerId)[1]
    s = edit(s, (d) => {
      const fleet = Object.values(d.fleets).find((f) => f.owner === d.empireOrder[1] && d.pirates[f.id])!
      fleet.systemId = victim.systemId
      fleet.path = []
      d.planets[victim.id].colony!.defense = 0
    })
    s = checkCampaign(s)
    expect(s.outcome).toBeNull()
    expect(checkCampaign(edit(s, (d) => void (d.tick += SIEGE_GRACE_DAYS * TICKS_PER_DAY))).outcome?.result).toBe('defeat')
  })
})

describe('Waking', () => {
  const waking = () => read(read(createMission('waking', 'normal', NAMES)))

  it('opens the Choir campaign on a dead world, superweapons locked', () => {
    const s = createMission('waking', 'normal', NAMES)
    expect(s.campaign).toMatchObject({ story: 'intro', locks: ['superweapons'] })
    expect(homeworld(s).colony!.population).toBe(WAKING.start)
    expect(s.empires[s.playerId].species).toBe('choir')
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'suicideBomber' })?.key).toBe('error.locked')
    expect(validateCommand(s, { type: 'queueResearch', empireId: s.playerId, tech: 'atomicBomb' })?.key).toBe('error.locked')
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'reclamation' })).toBeNull()
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('can be played to thirty minds: domes, and Reclamation researched', () => {
    let s = waking()
    const home = homeworld(s)
    s = run(s, { type: 'setResearch', empireId: s.playerId, tech: 'reclamation' })
    for (let day = 0; day < 300 && !s.campaign!.story; day++) {
      // A dome whenever nothing is being built and it can be paid for.
      const planet = homeworld(s)
      const tile = planet.surface.findIndex((t) => !t.building && t.terrain !== 'rough')
      if (planet.colony!.construction.length === 0 && tile >= 0) {
        const cmd = { type: 'build', empireId: s.playerId, planetId: home.id, tile, building: 'habitatDome' } as const
        if (!validateCommand(s, cmd)) s = run(s, cmd)
      }
      s = stepMany(s, TICKS_PER_DAY)
    }
    expect(s.empires[s.playerId].techs).toContain('reclamation')
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('Voices in the Dark', () => {
  const voices = () => read(createMission('voicesInTheDark', 'normal', NAMES))
  const hall = (s: GameState, i: number) => s.campaign!.refs![`halls${i}`] as keyof GameState['planets']

  it('brings in megaprojects, with three sleeping halls charted for the player', () => {
    const s = voices()
    expect(s.options.megaprojects).toBe(true)
    const halls = [0, 1, 2].map((i) => s.planets[hall(s, i)])
    expect(halls.map((p) => [p.colony!.owner, p.colony!.population])).toEqual(Array(3).fill([s.empireOrder[1], VOICES.minds]))
    for (const p of halls) expect(s.empires[s.playerId].knowledge[p.systemId]).not.toBe('unknown')
    expect(MISSIONS.voicesInTheDark.targets!(s.campaign!.refs!)).toHaveLength(3)
    expect(s.empires[s.playerId].techs).toContain('planetaryShields')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('opens each hall’s vault once when it is ours, and then the Aegis can be started', () => {
    let s = voices()
    const credits = s.empires[s.playerId].credits
    s = checkCampaign(edit(s, (d) => void (d.planets[hall(d, 0)].colony!.owner = d.playerId)))
    expect(s.empires[s.playerId].credits).toBe(credits + VOICES.vault.credits)
    expect(checkCampaign(s).empires[s.playerId].credits).toBe(credits + VOICES.vault.credits)
    expect(MISSIONS.voicesInTheDark.targets!(s.campaign!.refs!).map((t) => t.by)).toEqual(['player', undefined, undefined])
    s = checkCampaign(edit(s, (d) => {
      d.planets[hall(d, 1)].colony!.owner = d.playerId
      d.planets[hall(d, 2)].colony!.owner = d.playerId
    }))
    expect(goalId(s)).toBe('startAegis')
    // At Cantor-Seven's own world with a Research Lab (a hall just taken would do too).
    const halls = [0, 1, 2].map((i) => hall(s, i))
    const lab = coloniesOf(s, s.playerId).find((p) => p.surface.some((t) => t.building === 'researchLab') && !halls.includes(p.id))!
    s = run(s, { type: 'startMegaproject', empireId: s.playerId, project: 'aegis', planetId: lab.id })
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('The Loyal', () => {
  const loyal = () => read(createMission('theLoyal', 'normal', NAMES))
  const loyalId = (s: GameState) => s.empireOrder[1]

  it('starts with the Orbital Lances turning at home, superweapons open, and three Loyal worlds', () => {
    const s = loyal()
    const home = coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!
    expect(s.megaprojects).toEqual([expect.objectContaining({ project: 'orbitalLances', planetId: home.id, finishedAt: 0 })])
    expect(s.empires[s.playerId].machines).toEqual(['orbitalLances'])
    expect(s.campaign!.locks).toEqual([])
    expect(coloniesOf(s, loyalId(s))).toHaveLength(3)
    expect(s.empires[loyalId(s)].dormant).toBeUndefined()
    expect(validateCommand(s, { type: 'setResearch', empireId: s.playerId, tech: 'atomicBomb' })).toBeNull()
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from a world yielding to the Lances to the Atomic Bomb to the Loyal destroyed', () => {
    let s = loyal()
    const [target, ...rest] = coloniesOf(s, loyalId(s)).filter((p) => p.systemId !== s.empires[loyalId(s)].homeSystemId).concat(coloniesOf(s, loyalId(s)).filter((p) => p.systemId === s.empires[loyalId(s)].homeSystemId))
    const fleet = playerFleets(s).find((f) => f.ships.some((x) => x.type === 'cruiser'))!
    // In orbit of a besieged Loyal world (placed there by hand), bombarding.
    s = edit(s, (d) => {
      d.fleets[fleet.id].systemId = target.systemId
      d.planets[target.id].colony!.defense = 0
      for (const f of Object.values(d.fleets)) if (f.owner === d.empireOrder[1]) delete d.fleets[f.id]
    })
    s = run(s, { type: 'bombard', empireId: s.playerId, fleetId: fleet.id, planetId: target.id })
    for (let day = 0; day < 40 && goalId(s) === 'bombard'; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.planets[target.id].colony!.owner).toBe(s.playerId)
    expect(goalId(s)).toBe('atomicBomb')
    s = checkCampaign(edit(s, (d) => {
      d.empires[d.playerId].techs.push('atomicBomb')
      d.empires[d.playerId].atomicBombs = 3
      for (const p of rest) d.empires[d.playerId].knowledge[p.systemId] = 'explored'
    }))
    expect(goalId(s)).toBe('defeatLoyal')
    for (const p of rest) s = run(s, { type: 'dropAtomicBomb', empireId: s.playerId, planetId: p.id })
    expect(s.empires[loyalId(s)].eliminatedAt).not.toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('plays 100 days with the Loyal awake without errors', () => {
    let s = loyal()
    for (let i = 0; i < 100 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('The Ledger of the Dead', () => {
  const ledger = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('ledgerOfTheDead', difficulty, NAMES))
  const site = (s: GameState) => s.megaprojects.find((m) => m.project === 'cryptocurrency')!

  it('puts the Loyal’s Cryptocurrency site at their homeworld, half done, guarded', () => {
    const s = ledger()
    expect(site(s)).toMatchObject({ progress: LEDGER.loyalStart * 3000, finishedAt: null })
    const world = s.planets[site(s).planetId]
    expect(world.colony!.owner).toBe(s.empireOrder[1])
    expect(world.colony!.defense).toBe(50)
    expect(MISSIONS.ledgerOfTheDead.targets!(s.campaign!.refs!)).toEqual([{ systemId: world.systemId }])
    expect(s.empires[s.playerId].machines).toEqual(['orbitalLances'])
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('left alone, the Loyal finish it, though not soon: lost', () => {
    let s = ledger()
    let day = 0
    for (; day < 400 && !s.outcome; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.outcome?.result).toBe('defeat')
    expect(day).toBeGreaterThan(90)
  })

  it('taken, the site is ours with the work done, and our labs finish it', () => {
    let s = ledger()
    const progress = site(s).progress
    s = checkCampaign(edit(s, (d) => {
      d.planets[site(d).planetId].colony!.owner = d.playerId
      for (const f of Object.values(d.fleets)) if (f.owner === d.empireOrder[1]) delete d.fleets[f.id]
    }))
    expect(goalId(s)).toBe('finishLedger')
    expect(site(s).progress).toBe(progress)
    for (let day = 0; day < 120 && !s.campaign!.story; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(site(s).finishedAt).not.toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })
})

describe('Refusal', () => {
  const refusal = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('refusal', difficulty, NAMES))
  const relay = (s: GameState) => s.planets[s.campaign!.refs!.relay as keyof GameState['planets']]
  const sentinels = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === SENTINEL_ID)

  it('puts the relay four lanes out, guarded there and half-way, charted', () => {
    const s = refusal()
    const hops = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
    expect(hops.get(relay(s).systemId)).toBe(4)
    expect(relay(s).colony).toBeNull()
    expect(sentinels(s).map((f) => f.systemId)).toContain(relay(s).systemId)
    expect(sentinels(s)).toHaveLength(2)
    expect(s.empires[s.playerId].knowledge[relay(s).systemId]).not.toBe('unknown')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('sends the relay’s machines against us on their days, with raid orders', () => {
    let s = refusal()
    s = checkCampaign(edit(s, (d) => void (d.tick = 59 * TICKS_PER_DAY)))
    const raid = sentinels(s).filter((f) => s.pirates[f.id])
    expect(raid.map((f) => f.ships.length)).toEqual([5])
  })

  it.each(['normal', 'hard'] as const)('can be played through: the Cracker built, the way cleared, the relay shattered; then the Choir’s epilogue (%s)', (difficulty) => {
    let s = refusal(difficulty)
    const home = coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)!
    s = run(s, { type: 'buildShip', empireId: s.playerId, planetId: home.id, ship: 'planetCracker' })
    expect(goalId(s)).toBe('destroyRelay')
    const target = relay(s)
    const warships = playerFleets(s)
    for (const f of warships.slice(1)) s = run(s, { type: 'mergeFleets', empireId: s.playerId, fleetId: warships[0].id, otherFleetId: f.id })
    const war = warships[0].id
    for (let day = 0; day < REFUSAL.deadline && !s.outcome && !s.campaign!.story; day++) {
      const fleet = s.fleets[war]
      if (fleet && fleet.path.length === 0 && fleet.systemId !== target.systemId && !s.battles[fleet.systemId]) s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: war, to: target.systemId })
      // The Cracker sails once the guard at the relay is gone, and fires on arrival.
      const cracker = playerFleets(s).find((f) => f.ships.some((x) => x.type === 'planetCracker'))
      const guarded = sentinels(s).some((f) => f.systemId === target.systemId && !s.pirates[f.id])
      if (cracker && cracker.path.length === 0) {
        if (cracker.systemId === target.systemId) s = run(s, { type: 'firePlanetLaser', empireId: s.playerId, fleetId: cracker.id, planetId: target.id })
        else if (!guarded && !s.battles[cracker.systemId]) s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: cracker.id, to: target.systemId })
      }
      s = stepMany(s, TICKS_PER_DAY)
    }
    expect(s.outcome).toBeNull()
    expect(relay(s).ruin).toBe('shattered')
    expect(s.campaign!.story).toBe('debriefing')
    expect(read(s).campaign!.story).toBe('outro')
  })

  it('is lost when day 240 passes with the relay standing', () => {
    const s = edit(refusal(), (d) => void (d.campaign!.goal = 1))
    expect(checkCampaign(edit(s, (d) => void (d.tick = REFUSAL.deadline * TICKS_PER_DAY))).outcome?.result).toBe('defeat')
  })
})

describe('Silver Tongues', () => {
  const names = { empire: 'The Aurel Concord', rival: 'The Tidebound', other: 'The Lithari' }
  const silver = () => read(read(createMission('silverTongues', 'normal', names)))

  it('opens the Concord campaign with everyone met and at peace', () => {
    const s = createMission('silverTongues', 'normal', names)
    expect(s.campaign!.story).toBe('intro')
    const [, tidebound, lithari] = s.empireOrder
    expect(s.empires[tidebound]).toMatchObject({ species: 'tidebound', name: names.rival })
    expect(s.empires[lithari]).toMatchObject({ species: 'lithari', name: names.other })
    for (const [a, b] of [[s.playerId, tidebound], [s.playerId, lithari], [tidebound, lithari]]) expect(relationOf(s, a, b)!.status).toBe('peace')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from a gift to two trade agreements to Free Ports', () => {
    let s = silver()
    const [, tidebound, lithari] = s.empireOrder
    for (const target of [tidebound, lithari]) s = run(s, { type: 'giveCredits', empireId: s.playerId, target, credits: 100 })
    expect(goalId(s)).toBe('twoTrades')
    for (const target of [tidebound, lithari]) s = run(s, { type: 'proposeTrade', empireId: s.playerId, target })
    expect(relationOf(s, s.playerId, tidebound)!.trade && relationOf(s, s.playerId, lithari)!.trade).toBe(true)
    expect(goalId(s)).toBe('freePorts')
    s = run(s, { type: 'setResearch', empireId: s.playerId, tech: 'freePorts' })
    for (let day = 0; day < 200 && !s.campaign!.story; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost by declaring war', () => {
    const s = silver()
    expect(run(s, { type: 'declareWar', empireId: s.playerId, target: s.empireOrder[1] }).outcome?.result).toBe('defeat')
  })
})

describe('No Shots Fired', () => {
  const noShots = (difficulty: 'easy' | 'normal' | 'hard' = 'normal') => read(createMission('noShotsFired', difficulty, NAMES))
  const brood = (s: GameState) => s.empireOrder[1]

  it('puts the Brood at peace with us, their swarm two lanes from home', () => {
    const s = noShots()
    expect(relationOf(s, s.playerId, brood(s))!.status).toBe('peace')
    const swarm = Object.values(s.fleets).find((f) => f.owner === brood(s) && f.ships.length === 9)!
    expect(hopDistances(s.systems, s.empires[s.playerId].homeSystemId).get(swarm.systemId)).toBe(2)
    expect(attitudeOf(s, brood(s), s.playerId).attitude).toBeLessThan(NO_SHOTS.warm)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it.each(['normal', 'hard'] as const)('a generous Concord wins the Brood over without a war (%s)', (difficulty) => {
    let s = noShots(difficulty)
    s = run(s, { type: 'fundNetwork', empireId: s.playerId, target: brood(s), funding: 'low' })
    s = run(s, { type: 'setResearch', empireId: s.playerId, tech: 'grandEmbassy' })
    for (let day = 0; day < 300 && !s.outcome && !s.campaign!.story; day++) {
      const gift = { type: 'giveCredits', empireId: s.playerId, target: brood(s), credits: 100 } as const
      if (day % 5 === 0 && attitudeOf(s, brood(s), s.playerId).attitude < NO_SHOTS.warm + 5 && !validateCommand(s, gift)) s = run(s, gift)
      for (let i = 0; i < TICKS_PER_DAY; i++) s = realStep(s)
    }
    expect(s.outcome).toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('is lost at war with the Brood, whoever starts it', () => {
    const s = noShots()
    expect(checkCampaign(edit(s, (d) => void (d.relations[pairKey(d.playerId, d.empireOrder[1])].status = 'war'))).outcome?.result).toBe('defeat')
  })
})

describe('The Envoys', () => {
  const names = { empire: 'The Aurel Concord', rival: 'The Lithari', other: 'The Tidebound' }
  const envoys = () => read(createMission('envoys', 'normal', names))
  const trade = (s: GameState) => {
    for (const target of [s.empireOrder[1], s.empireOrder[2]]) {
      s = run(s, { type: 'giveCredits', empireId: s.playerId, target, credits: 100 })
      s = run(s, { type: 'proposeTrade', empireId: s.playerId, target })
    }
    return s
  }

  it('puts the Lithari and the Tidebound at war with each other, at peace with us', () => {
    const s = envoys()
    const [, lithari, tidebound] = s.empireOrder
    expect(relationOf(s, lithari, tidebound)!.status).toBe('war')
    expect(relationOf(s, s.playerId, lithari)!.status).toBe('peace')
    expect(relationOf(s, s.playerId, tidebound)!.status).toBe('peace')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('trading with both starts the talks, and 30 days later they make peace', () => {
    let s = trade(envoys())
    const [, lithari, tidebound] = s.empireOrder
    expect(goalId(s)).toBe('peaceBetween')
    expect(s.log.some((e) => e.message.key === 'log.talksBegin')).toBe(true)
    s = stepMany(s, 29 * TICKS_PER_DAY)
    expect(relationOf(s, lithari, tidebound)!.status).toBe('war')
    s = stepMany(s, 2 * TICKS_PER_DAY)
    expect(relationOf(s, lithari, tidebound)!.status).toBe('peace')
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('the talks stop when an agreement ends, and start again from nothing', () => {
    let s = trade(envoys())
    s = stepMany(s, 20 * TICKS_PER_DAY)
    s = run(s, { type: 'cancelTrade', empireId: s.playerId, target: s.empireOrder[1] })
    expect(s.campaign!.refs?.talks).toBeUndefined()
  })

  it('sends the Choirhall’s first machines against us, and war with either side loses it', () => {
    let s = envoys()
    s = checkCampaign(edit(s, (d) => void (d.tick = 49 * TICKS_PER_DAY)))
    expect(Object.values(s.fleets).filter((f) => f.owner === SENTINEL_ID && s.pirates[f.id]).map((f) => f.ships.length)).toEqual([5])
    expect(run(s, { type: 'declareWar', empireId: s.playerId, target: s.empireOrder[2] }).outcome?.result).toBe('defeat')
  })

  it('plays 120 days with both rivals awake and the machines raiding, without errors', () => {
    let s = envoys()
    for (let i = 0; i < 120 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('The Gathering Storm', () => {
  const names = { empire: 'The Aurel Concord', rival: 'The Brood', other: 'The Tidebound', third: 'The Lithari' }
  const storm = () => read(createMission('gatheringStorm', 'normal', names))
  const array = (s: GameState) => s.megaprojects.find((m) => m.project === 'deepSpaceArray')

  it('binds four peoples in treaties, and puts the allies’ money in the Concord’s treasury', () => {
    const s = storm()
    const [me, brood, tidebound, lithari] = s.empireOrder
    expect([brood, tidebound, lithari].map((id) => [s.empires[id].species, s.empires[id].name])).toEqual([['brood', names.rival], ['tidebound', names.other], ['lithari', names.third]])
    for (const a of [me, brood, tidebound, lithari]) for (const b of [me, brood, tidebound, lithari]) if (a < b) expect(relationOf(s, a, b)).toMatchObject({ status: 'peace', treaty: true })
    expect(s.empires[me].credits).toBeGreaterThanOrEqual(10_000)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('goes from the Array started to the Array finished', () => {
    let s = storm()
    const lab = coloniesOf(s, s.playerId).find((p) => p.surface.filter((t) => t.building === 'researchLab').length >= 3)!
    s = run(s, { type: 'startMegaproject', empireId: s.playerId, project: 'deepSpaceArray', planetId: lab.id })
    expect(goalId(s)).toBe('finishArray')
    for (let day = 0; day < 160 && !s.campaign!.story; day++) s = stepMany(s, TICKS_PER_DAY)
    expect(array(s)!.finishedAt).not.toBeNull()
    expect(s.campaign!.story).toBe('debriefing')
  })

  it('each wave strikes the Concord and one ally in turn', () => {
    let s = checkCampaign(edit(storm(), (d) => void (d.tick = 39 * TICKS_PER_DAY)))
    const raids = Object.entries(s.pirates).filter(([id]) => s.fleets[id as FleetId]?.owner === SENTINEL_ID).map(([, o]) => o.victim)
    expect(raids).toEqual([s.playerId, s.empireOrder[1]])
  })

  it('plays 160 days with every ally awake and the machines striking, without errors or wars between allies', () => {
    let s = storm()
    for (let i = 0; i < 160 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    expect(Object.values(s.relations).every((r) => r.status === 'peace')).toBe(true)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})

describe('The Quieting (the finale)', () => {
  const names = { empire: 'The Aurel Concord', rival: 'The Brood', other: 'The Tidebound', third: 'The Lithari', fourth: 'The Choir', fifth: 'The Choirhall' }
  const quieting = () => read(createMission('quieting', 'normal', names))
  const hallOf = (s: GameState) => s.planets[s.campaign!.refs!.choirhall as keyof GameState['planets']]

  it('sets the stage: four allies in treaty, the Choirhall shielded, fortified and guarded by the Throne', () => {
    const s = quieting()
    const [me, brood, tidebound, lithari, choir, hall] = s.empireOrder
    expect([brood, tidebound, lithari, choir, hall].map((id) => s.empires[id].name)).toEqual([names.rival, names.other, names.third, names.fourth, names.fifth])
    for (const a of [me, brood, tidebound, lithari, choir]) for (const b of [me, brood, tidebound, lithari, choir]) if (a < b) expect(relationOf(s, a, b)).toMatchObject({ status: 'peace', treaty: true })
    expect(relationOf(s, me, hall)!.status).toBe('war')
    expect(s.empires[hall]).toMatchObject({ dormant: true, machines: ['aegis'] })
    expect(hallOf(s).surface.filter((t) => t.building === 'defenseBattery')).toHaveLength(QUIETING.batteries)
    expect(Object.values(s.fleets).find((f) => f.owner === SENTINEL_ID && f.systemId === hallOf(s).systemId)!.ships).toHaveLength(8)
    expect(s.empires[me].credits).toBeGreaterThanOrEqual(20_000)
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })

  it('the tide strikes us and an ally every 30 days', () => {
    const s = checkCampaign(edit(quieting(), (d) => void (d.tick = 29 * TICKS_PER_DAY)))
    const victims = Object.entries(s.pirates).filter(([id]) => s.fleets[id as FleetId]?.owner === SENTINEL_ID).map(([, o]) => o.victim)
    expect(victims).toHaveLength(2)
    expect(victims[0]).toBe(s.playerId)
  })

  it('goes through the acts: the tide held, the Lance built (the shield breaks), the Choirhall taken, then the choice', () => {
    let s = edit(quieting(), (d) => {
      d.tick = 149 * TICKS_PER_DAY
      d.campaign!.refs = { ...d.campaign!.refs, wave1: 's', wave2: 's', wave3: 's', wave4: 's', wave5: 's' }
    })
    s = checkCampaign(s)
    expect(goalId(s)).toBe('buildLance')
    s = checkCampaign(s)
    expect(s.campaign!.story).toBe('act2')
    s = read(s)
    const lab = coloniesOf(s, s.playerId).find((p) => p.surface.some((t) => t.building === 'researchLab'))!
    s = run(s, { type: 'startMegaproject', empireId: s.playerId, project: 'orbitalLances', planetId: lab.id })
    s = checkCampaign(edit(s, (d) => {
      const lance = d.megaprojects.find((m) => m.project === 'orbitalLances')!
      lance.progress = 3000
      lance.finishedAt = d.tick
    }))
    expect(goalId(s)).toBe('takeChoirhall')
    s = checkCampaign(s)
    expect(s.campaign!.story).toBe('act3')
    expect(s.megaprojects.some((m) => m.project === 'aegis')).toBe(false)
    expect(s.empires[s.empireOrder[5]].machines).toEqual([])
    expect(s.log.some((e) => e.message.key === 'log.shieldBroken')).toBe(true)
    s = read(s)
    s = checkCampaign(edit(s, (d) => void (d.planets[hallOf(d).id].colony!.owner = d.playerId)))
    expect(s.campaign!.story).toBe('choice')
    // A choice is answered, not read past; only its own answers count.
    expect(read(s).campaign!.story).toBe('choice')
    expect(validateCommand(s, { type: 'campaignChoose', empireId: s.playerId, choice: 'flee' })?.key).toBe('error.notFound')
    s = run(s, { type: 'campaignChoose', empireId: s.playerId, choice: 'wake' })
    expect(s.campaign).toMatchObject({ story: 'debriefing', refs: expect.objectContaining({ choice: 'wake' }) })
    s = read(s)
    expect(s.campaign!.story).toBe('outro')
    expect(read(s).outcome?.result).toBe('victory')
  })

  it('plays 150 days with every ally awake and the tide striking, without errors or wars between allies', () => {
    let s = quieting()
    for (let i = 0; i < 150 * TICKS_PER_DAY && !s.outcome; i++) s = realStep(s)
    const allies = s.empireOrder.slice(0, 5)
    for (const a of allies) for (const b of allies) if (a < b) expect(relationOf(s, a, b)!.status).toBe('peace')
    expect(deserializeGame(serializeGame(s))).toEqual(s)
  })
})
