import { describe, expect, it } from 'vitest'
import { SPECIES } from '../data/species'
import { TICKS_PER_DAY } from '../data/time'
import { checkCampaign, createMission, isLocked } from '../campaign/campaign'
import { hopDistances } from '../galaxy/graph'
import { CAMPAIGNS, MISSION_ORDER, MISSIONS } from '../campaign/missions'
import { validateCommand } from '../commands'
import { deserializeGame, serializeGame } from '../save'
import { coloniesOf } from '../state'
import { step as realStep } from '../step'
import type { FleetId, GameState } from '../types'
import { edit, homeworld, run, stepMany } from './helpers'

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
    expect(s.campaign).toEqual({ mission: 'hatching', goal: 0, story: 'briefing', locks: ['research', 'buildModes'] })
    expect(deserializeGame(serializeGame(s))).toEqual(s)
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
    let s = read(hatching())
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
    // The ship is built…
    s = stepMany(s, 20 * TICKS_PER_DAY)
    const fleet = Object.values(s.fleets).find((f) => f.owner === s.playerId && f.ships.some((ship) => ship.type === 'colonyShip'))!
    const target = s.systems[s.empires[s.playerId].homeSystemId].neighbours[0]
    // …sent…
    s = run(s, { type: 'moveFleet', empireId: s.playerId, fleetId: fleet.id as FleetId, to: target })
    expect(goalId(s)).toBe('settle')
    s = stepMany(s, 15 * TICKS_PER_DAY)
    // …and settles.
    s = run(s, { type: 'colonise', empireId: s.playerId, fleetId: fleet.id as FleetId, planetId: s.systems[target].planetIds[0] })
    expect(coloniesOf(s, s.playerId)).toHaveLength(2)
    expect(s.campaign!.story).toBe('debriefing')
    expect(s.outcome).toBeNull()
    s = read(s)
    expect(s.outcome?.result).toBe('victory')
  })

  it('the warden sleeps: no AI turns for a dormant rival', () => {
    const s = read(hatching())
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
