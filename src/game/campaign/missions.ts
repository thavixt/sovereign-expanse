// The campaign (docs/CAMPAIGN.md): five species' campaigns played in order, and the missions built
// so far. A mission is a seed and a size, its own setup on top of a new game, the features it locks,
// and its goals, worked through one after another. The texts are in en-us.json under
// `campaign.<mission>.*`; the simulation knows only the ids.
import { coloniesOf } from '../state'
import { hopDistances } from '../galaxy/graph'
import { knowledgeOf } from '../galaxy/visibility'
import type { SpeciesId } from '../data/species'
import { generateSurface } from '../galaxy/generate'
import { Rng, seedFromString } from '../rng'
import type { CampaignLock, CampaignSignal, GalaxySize, GameState, PlanetType } from '../types'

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
export type HintTarget = 'system-planet' | 'build-mine' | 'build-dome' | 'speed' | 'shipyard-colony' | 'fleet-colonise'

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
}
