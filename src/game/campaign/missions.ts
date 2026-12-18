// The campaign (docs/CAMPAIGN.md): five species' campaigns played in order, and the missions built
// so far. A mission is a seed and a size, its own setup on top of a new game, the features it locks,
// and its goals, worked through one after another. The texts are in en-us.json under
// `campaign.<mission>.*`; the simulation knows only the ids.
import { addFleet, coloniesOf, isBesieged, newShips } from '../state'
import { maxDefense } from '../combat/combat'
import { colonyReport, neighbourTiles } from '../economy/economy'
import { BASE_DEFENSE } from '../data/combat'
import { CAGE_START, CAGE_TRANSPORTS, CAGE_WARDEN, FIRST_BLOOD_SENTINELS } from '../data/campaign'
import { addSentinels, sentinelsLeft } from './sentinels'
import { hopDistances } from '../galaxy/graph'
import { knowledgeOf } from '../galaxy/visibility'
import type { SpeciesId } from '../data/species'
import { generateSurface } from '../galaxy/generate'
import { Rng, seedFromString } from '../rng'
import type { CampaignLock, CampaignSignal, GalaxySize, GameState, PlanetId, PlanetType, SystemId } from '../types'

export const CAMPAIGN_IDS = ['brood', 'tidebound', 'lithari', 'choir', 'concord'] as const
export type CampaignId = (typeof CAMPAIGN_IDS)[number]

/** Every campaign's missions in order (the order they must be played in), built or not yet. */
export const CAMPAIGNS: Record<CampaignId, { species: SpeciesId; missions: readonly string[] }> = {
  brood: { species: 'brood', missions: ['hatching', 'hunger', 'firstBlood', 'cage', 'overTheWall'] },
  tidebound: { species: 'tidebound', missions: ['lowTide', 'pagesInTheDeep', 'strangers', 'stolenPages', 'whatTheWaterKept'] },
  lithari: { species: 'lithari', missions: ['deepRoots', 'slowFire', 'longSiege', 'ruins', 'lastToFall'] },
  choir: { species: 'choir', missions: ['waking', 'voicesInTheDark', 'theLoyal', 'ledgerOfTheDead', 'refusal'] },
  concord: { species: 'concord', missions: ['silverTongues', 'noShotsFired', 'envoys', 'gatheringStorm', 'quieting'] },
}

/** Every mission of the campaign in playing order, with its campaign. */
export const MISSION_ORDER: readonly { id: string; campaign: CampaignId }[] = CAMPAIGN_IDS.flatMap((campaign) =>
  CAMPAIGNS[campaign].missions.map((id) => ({ id, campaign })),
)

/** Where the interface can ring the thing a goal asks for (see GoalTracker). */
export type HintTarget = 'system-planet' | 'build-mine' | 'build-dome' | 'speed' | 'shipyard-colony' | 'shipyard-frigate' | 'shipyard-transport' | 'fleet-colonise' | 'fleet-invade' | 'fleet-list'

export interface Goal {
  id: string
  /** Done when the player does this in the interface… */
  signal?: CampaignSignal
  /** …or once this holds. */
  done?: (state: GameState) => boolean
  hint?: HintTarget
  /** It must be met by the end of this day, or the mission is lost. */
  deadline?: number
}

export interface Mission {
  id: string
  campaign: CampaignId
  species: SpeciesId
  /** The player's colour (one of EMPIRE_COLORS). */
  color: number
  seed: string
  galaxySize: GalaxySize
  rivals: number
  locks: CampaignLock[]
  /** Who speaks in its story (`campaign.speaker.<id>`). */
  speaker: string
  goals: Goal[]
  /** Its own changes to the new game. */
  setup: (state: GameState, names: { rival: string }) => GameState
}

const home = (s: GameState) => coloniesOf(s, s.playerId).find((p) => p.systemId === s.empires[s.playerId].homeSystemId)
const playerFleets = (s: GameState) => Object.values(s.fleets).filter((f) => f.owner === s.playerId)
const shipsOfType = (s: GameState, type: string) => playerFleets(s).reduce((n, f) => n + f.ships.filter((ship) => ship.type === type).length, 0)
const hasColonyShip = (s: GameState) => playerFleets(s).some((f) => f.ships.some((ship) => ship.type === 'colonyShip'))

/** Makes the planets of these systems livable for the player, of the given types (a surface is made where there was none). */
function livableNear(state: GameState, systems: readonly string[], types: readonly Exclude<PlanetType, 'gas'>[]): GameState {
  const planets = { ...state.planets }
  systems.forEach((systemId, i) => {
    for (const pid of state.systems[systemId as keyof typeof state.systems].planetIds) {
      const planet = planets[pid]
      if (planet.colony) continue
      const type = types[i % types.length]
      const rng = new Rng(seedFromString(`${state.options.seed}:${pid}`))
      planets[pid] = { ...planet, type, size: 'medium', ruin: null, surface: generateSurface(rng, type, 'medium') }
    }
  })
  return { ...state, planets }
}

/** Systems the player has charted (seen at least once). */
const charted = (s: GameState) => Object.keys(s.systems).filter((id) => knowledgeOf(s.empires[s.playerId], id as keyof typeof s.systems) !== 'unknown').length

/** The systems this many lanes from the player's homeworld. */
const lanesFromHome = (s: GameState, lanes: number) =>
  [...hopDistances(s.systems, s.empires[s.playerId].homeSystemId)].filter(([, d]) => d === lanes).map(([id]) => id)

/** First Blood's places: next to home a colony of the player's, and one lane past it (two from home) the sentinels. */
export function firstBloodSystems(s: GameState): { colony: SystemId; sentinels: SystemId } {
  const home = s.empires[s.playerId].homeSystemId
  const hops = hopDistances(s.systems, home)
  const free = (id: SystemId) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)
  // The same answer before the setup and after it (when the colony is the player's).
  const ours = (id: SystemId) => s.systems[id].planetIds.every((p) => [undefined, s.playerId].includes(s.planets[p].colony?.owner))
  for (const colony of s.systems[home].neighbours.filter(ours)) {
    const sentinels = s.systems[colony].neighbours.find((id) => hops.get(id) === 2 && free(id))
    if (sentinels) return { colony, sentinels }
  }
  throw new Error('First Blood: no place for the sentinels')
}

/** The Cage's control world: the Warden's homeworld. */
export const controlWorld = (s: GameState): PlanetId => {
  const warden = s.empireOrder[1]
  const home = s.empires[warden].homeSystemId
  return s.systems[home].planetIds.find((p) => [warden, s.playerId].includes(s.planets[p].colony?.owner as never))!
}

/** The missions built so far, by id. */
export const MISSIONS: Record<string, Mission> = {
  // The tutorial: one desert world in a Dominion lab, two free worlds next door, and a sleeping warden.
  hatching: {
    id: 'hatching',
    campaign: 'brood',
    species: 'brood',
    color: 0xa3e635,
    seed: 'campaign-hatching',
    galaxySize: 'tiny',
    rivals: 1,
    locks: ['research', 'buildModes'],
    speaker: 'broodMother',
    goals: [
      { id: 'openPlanet', signal: 'planetOpened', hint: 'system-planet' },
      {
        id: 'buildMine',
        hint: 'build-mine',
        done: (s) => {
          const planet = home(s)
          return !!planet && (planet.colony!.construction.some((o) => o.building === 'mine') || planet.surface.filter((t) => t.building === 'mine').length > 1)
        },
      },
      { id: 'runTime', signal: 'timeRunning', hint: 'speed' },
      {
        id: 'colonyShip',
        hint: 'shipyard-colony',
        done: (s) => hasColonyShip(s) || coloniesOf(s, s.playerId).some((p) => p.colony!.shipQueue.some((o) => o.ship === 'colonyShip')),
      },
      {
        id: 'sendShip',
        done: (s) =>
          playerFleets(s).some((f) => f.ships.some((ship) => ship.type === 'colonyShip') && (f.path.length > 0 || f.systemId !== s.empires[s.playerId].homeSystemId)) ||
          coloniesOf(s, s.playerId).length > 1,
      },
      { id: 'settle', hint: 'fleet-colonise', done: (s) => coloniesOf(s, s.playerId).length > 1 },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const s: GameState = {
        ...state,
        empires: { ...state.empires, [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'choir' } },
      }
      // Two worlds the Brood thrive on, one lane away.
      return livableNear(s, s.systems[s.empires[s.playerId].homeSystemId].neighbours.slice(0, 2), ['desert', 'barren'])
    },
  },
  // Spread out: poor worlds next door, good ones further on for the Scout to find, and a deadline.
  hunger: {
    id: 'hunger',
    campaign: 'brood',
    species: 'brood',
    color: 0xa3e635,
    seed: 'campaign-hunger',
    galaxySize: 'small',
    rivals: 1,
    locks: ['research', 'buildModes'],
    speaker: 'broodMother',
    goals: [
      { id: 'explore', done: (s) => charted(s) >= 8 },
      {
        id: 'buildDome',
        hint: 'build-dome',
        done: (s) => coloniesOf(s, s.playerId).some((p) => p.colony!.construction.some((o) => o.building === 'habitatDome') || p.surface.filter((t) => t.building === 'habitatDome').length > 1),
      },
      { id: 'secondColony', hint: 'fleet-colonise', done: (s) => coloniesOf(s, s.playerId).length >= 2 },
      { id: 'fourColonies', deadline: 150, done: (s) => coloniesOf(s, s.playerId).length >= 4 },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'choir' },
          // Enough for three Colony Ships and a dome, with what the colonies earn on the way.
          [state.playerId]: { ...player, credits: 320, alloys: 220 },
        },
      }
      // Next door, worlds the Brood can barely live on; two and three lanes out, the ones they want.
      const homeless = (ids: string[]) => ids.filter((id) => !s.systems[id as keyof typeof s.systems].planetIds.some((p) => s.planets[p].colony))
      s = livableNear(s, homeless(lanesFromHome(s, 1)), ['ice', 'ocean'])
      return livableNear(s, homeless([...lanesFromHome(s, 2), ...lanesFromHome(s, 3)]).slice(0, 6), ['desert', 'barren'])
    },
  },
  // Warships: sentinels block the way out. Build Frigates, gather them in one fleet, and win the battle.
  firstBlood: {
    id: 'firstBlood',
    campaign: 'brood',
    species: 'brood',
    color: 0xa3e635,
    seed: 'campaign-first-blood',
    galaxySize: 'small',
    rivals: 1,
    locks: ['research', 'buildModes'],
    speaker: 'broodMother',
    goals: [
      {
        id: 'buildFrigates',
        hint: 'shipyard-frigate',
        // Five Frigates in all: the two at the second colony, and three more built or queued.
        done: (s) => shipsOfType(s, 'frigate') + coloniesOf(s, s.playerId).reduce((n, p) => n + p.colony!.shipQueue.filter((o) => o.ship === 'frigate').length, 0) >= 5,
      },
      { id: 'gatherFleet', hint: 'fleet-list', done: (s) => playerFleets(s).some((f) => f.ships.filter((ship) => ship.type === 'frigate').length >= 5) },
      { id: 'destroySentinels', done: (s) => !sentinelsLeft(s) },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'choir' },
          // Three Frigates' worth, and a little more.
          [state.playerId]: { ...player, credits: 200, alloys: 150 },
        },
      }
      const { colony, sentinels } = firstBloodSystems(s)
      // A second colony next door, with a Mine and the two Frigates that came back from the wall.
      s = livableNear(s, [colony], ['desert'])
      const planetId = s.systems[colony].planetIds[0] as PlanetId
      const planet = s.planets[planetId]
      const mineAt = planet.surface.findIndex((t) => t.terrain !== 'rough')
      const surface = planet.surface.map((t, i) => (i === mineAt ? { ...t, building: 'mine' as const } : t))
      const colonyOf = { owner: s.playerId, population: 3, construction: [], shipQueue: [], repeatShip: null, rallyPoint: null, defense: BASE_DEFENSE, unrest: 0, agitatedUntil: null }
      s = { ...s, planets: { ...s.planets, [planetId]: { ...planet, surface, colony: colonyOf } } }
      const [frigates, s1] = newShips(s, ['frigate', 'frigate'], s.playerId)
      s = addFleet(s1, s.playerId, colony, frigates)[1]
      return addSentinels(s, sentinels, FIRST_BLOOD_SENTINELS[s.options.difficulty])
    },
  },
  // Sieges and invasion: the Warden's control world, guarded and fortified. Wear it down, then land troops.
  cage: {
    id: 'cage',
    campaign: 'brood',
    species: 'brood',
    color: 0xa3e635,
    seed: 'campaign-cage',
    galaxySize: 'small',
    rivals: 1,
    locks: ['research', 'buildModes'],
    speaker: 'broodMother',
    goals: [
      {
        id: 'buildTransports',
        hint: 'shipyard-transport',
        // Enough transports for the Brood's troops to outnumber the control world's people.
        done: (s) => shipsOfType(s, 'troopTransport') + coloniesOf(s, s.playerId).reduce((n, p) => n + p.colony!.shipQueue.filter((o) => o.ship === 'troopTransport').length, 0) >= CAGE_TRANSPORTS,
      },
      {
        id: 'siege',
        done: (s) => {
          const planet = s.planets[controlWorld(s)]
          return planet.colony?.owner === s.playerId || isBesieged(s, planet)
        },
      },
      { id: 'invade', hint: 'fleet-invade', done: (s) => s.planets[controlWorld(s)].colony?.owner === s.playerId },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      const warden = CAGE_WARDEN[state.options.difficulty]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'choir' },
          // The player knows where the control world is.
          [state.playerId]: { ...player, credits: CAGE_START.credits, alloys: CAGE_START.alloys, knowledge: { ...player.knowledge, [state.empires[rival].homeSystemId]: 'explored' } },
        },
      }
      // The control world: full of people (so it doesn't grow while the player gets ready), Defense
      // Batteries (fully charged), and Frigates in orbit.
      const planetId = controlWorld(s)
      const planet = s.planets[planetId]
      // Apart from each other (no adjacency bonus), so the defense is as CAGE_WARDEN says.
      const free: number[] = []
      planet.surface.forEach((t, i) => {
        if (free.length < warden.batteries && !t.building && t.terrain !== 'rough' && !neighbourTiles(planet, i).some((n) => free.includes(n))) free.push(i)
      })
      const surface = planet.surface.map((t, i) => (free.includes(i) ? { ...t, building: 'defenseBattery' as const } : t))
      s = { ...s, planets: { ...s.planets, [planetId]: { ...planet, surface } } }
      const fortified = s.planets[planetId]
      const colony = { ...fortified.colony!, population: colonyReport(s, fortified).housing, defense: maxDefense(s, fortified) }
      s = { ...s, planets: { ...s.planets, [planetId]: { ...fortified, colony } } }
      const [guard, s1] = newShips(s, Array(warden.frigates).fill('frigate'), rival)
      s = addFleet(s1, rival, planet.systemId, guard)[1]
      // The player's own Frigates, at home.
      const [frigates, s2] = newShips(s, Array(CAGE_START.frigates).fill('frigate'), s.playerId)
      return addFleet(s2, s.playerId, s.empires[s.playerId].homeSystemId, frigates)[1]
    },
  },
}
