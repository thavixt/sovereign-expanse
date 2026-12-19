// The campaign (docs/CAMPAIGN.md): five species' campaigns played in order, and the missions built
// so far. A mission is a seed and a size, its own setup on top of a new game, the features it locks,
// and its goals, worked through one after another. The texts are in en-us.json under
// `campaign.<mission>.*`; the simulation knows only the ids.
import { addFleet, coloniesOf, isBesieged, logEvent, newShips } from '../state'
import { siteOwner } from '../megaprojects/sites'
import { atWar, pairKey, relationOf } from '../diplomacy/relations'
import { firstRelation, makePeace } from '../diplomacy/diplomacy'
import { attitudeOf } from '../diplomacy/attitude'
import { maxDefense } from '../combat/combat'
import { colonyReport, neighbourTiles } from '../economy/economy'
import { BASE_DEFENSE } from '../data/combat'
import { CAGE_START, CAGE_TRANSPORTS, CAGE_WARDEN, FIRST_BLOOD_SENTINELS, LOW_TIDE, PAGES_IN_THE_DEEP, STOLEN_PAGES, STRANGERS, WATER_KEPT, DEEP_ROOTS, LAST_TO_FALL, LONG_SIEGE, RUINS, SIEGE_GRACE_DAYS, SLOW_FIRE, THE_LOYAL, VOICES, WAKING, LEDGER, REFUSAL, SILVER_TONGUES, NO_SHOTS, ENVOYS, STORM, QUIETING, OVER_THE_WALL_GUARD, OVER_THE_WALL_START } from '../data/campaign'
import { addSentinels, sentinelsLeft, withSentinels } from './sentinels'
import { SENTINEL_ID } from '../data/sentinels'
import { addRaiders, sendRaid } from '../events/pirates'
import { applyEvent, possibleEvents } from '../events/events'
import { PIRATE_ID } from '../data/pirates'
import { hopDistances } from '../galaxy/graph'
import { knowledgeOf } from '../galaxy/visibility'
import type { SpeciesId } from '../data/species'
import { generateSurface } from '../galaxy/generate'
import { Rng, seedFromString } from '../rng'
import { SHIPS } from '../data/ships'
import { MEGAPROJECTS } from '../data/megaprojects'
import type { BuildingType, CampaignLock, Fleet, RandomEvent, ShipType, CampaignSignal, EmpireId, GalaxySize, GameOptions, GameState, PlanetId, PlanetType, SystemId, Temperament } from '../types'
import { SPECIES } from '../data/species'
import { TICKS_PER_DAY } from '../data/time'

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
export type HintTarget = 'system-planet' | 'build-mine' | 'build-dome' | 'speed' | 'shipyard-colony' | 'shipyard-frigate' | 'shipyard-transport' | 'fleet-colonise' | 'fleet-invade' | 'fleet-list' | 'rally-point' | 'build-mode' | 'build-lab' | 'research' | 'tech-queue' | 'diplomacy' | 'fleet-patrol' | 'fleet-guard' | 'build-battery' | 'start-aegis' | 'start-deepSpaceArray' | 'fleet-bombard' | 'shipyard-cracker'

/** The empires' names, in the player's language (from `campaign.<mission>.empire` / `.rival` / `.other` / `.third`). */
export interface MissionNames {
  empire: string
  rival: string
  /** A second rival's, for missions with two. */
  other?: string
  /** A third rival's (`.third`). */
  third?: string
  /** A fourth and fifth rival's (`.fourth`, `.fifth`). */
  fourth?: string
  fifth?: string
}

export interface Goal {
  id: string
  /** Done when the player does this in the interface… */
  signal?: CampaignSignal
  /** …or once this holds. */
  done?: (state: GameState) => boolean
  hint?: HintTarget
  /** It must be met by the end of this day, or the mission is lost. */
  deadline?: number
  /** It holds out until this day (the tracker counts the days; its `done` checks the day). */
  until?: number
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
  /**
   * The answers to its choice, asked after its last goal (`campaign.<mission>.choice.<answer>`): the
   * answer picks its debriefing (`story.debriefing_<answer>`).
   */
  choice?: string[]
  /** Story beats it shows during play, set by its `update` (texts `campaign.<mission>.story.<id>`). */
  beats?: string[]
  /** Who speaks in its story (`campaign.speaker.<id>`). */
  speaker: string
  goals: Goal[]
  /** Once this holds, the mission is lost, whatever goal is being worked on (`campaign.<mission>.fail` says what not to do). */
  fail?: (state: GameState) => boolean
  /**
   * Its own doings, after every tick and command while no story beat waits (scripted arrivals, story
   * beats on a day…). Keep what it has done in `refs` (`withRef`), so it happens once.
   */
  update?: (state: GameState) => GameState
  /** What it keeps track of by id (`CampaignState.refs`), found once its setup is done. */
  refs?: (state: GameState) => Record<string, string>
  /** New-game options it brings in (all off otherwise: random events, diplomacy, megaprojects). */
  options?: Partial<Pick<GameOptions, 'diplomacy' | 'unrest' | 'randomEvents' | 'megaprojects'>>
  /** Places on the map it asks for, read from its `refs`: the goal tracker lists them (✓ the player's, ✗ lost). */
  targets?: (refs: Readonly<Record<string, string>>) => { systemId: SystemId; by?: 'player' | 'rival' }[]
  /** Its own changes to the new game. */
  setup: (state: GameState, names: MissionNames) => GameState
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

/**
 * A colony of `owner` on the system's planet, made livable of this type (medium), with these
 * buildings on its first buildable tiles (Defense Batteries apart from each other, so no adjacency
 * bonus) and full defense. `population`: a number, or 'full' (at its cap, so it doesn't grow).
 */
function placeColony(state: GameState, systemId: SystemId, owner: EmpireId, type: Exclude<PlanetType, 'gas'>, population: number | 'full', buildings: readonly BuildingType[]): GameState {
  let s = livableNear(state, [systemId], [type])
  const planetId = s.systems[systemId].planetIds[0] as PlanetId
  const planet = s.planets[planetId]
  const surface = planet.surface.map((t) => ({ ...t }))
  for (const building of buildings) {
    const at = surface.findIndex(
      (t, i) => !t.building && t.terrain !== 'rough' && (building !== 'defenseBattery' || !neighbourTiles(planet, i).some((n) => surface[n].building === 'defenseBattery')),
    )
    if (at >= 0) surface[at] = { ...surface[at], building }
  }
  const colony = { owner, population: 1, construction: [], shipQueue: [], repeatShip: null, rallyPoint: null, defense: BASE_DEFENSE, unrest: 0, agitatedUntil: null }
  s = { ...s, planets: { ...s.planets, [planetId]: { ...planet, surface, colony } } }
  // The people first, then the defense (its batteries need their workers).
  const placed = s.planets[planetId]
  const peopled = { ...placed, colony: { ...colony, population: population === 'full' ? colonyReport(s, placed).housing : population } }
  s = { ...s, planets: { ...s.planets, [planetId]: peopled } }
  return { ...s, planets: { ...s.planets, [planetId]: { ...peopled, colony: { ...peopled.colony, defense: maxDefense(s, peopled) } } } }
}

/** A docked fleet of `count` ships of one type for `owner`. */
function placeFleet(state: GameState, owner: EmpireId, systemId: SystemId, type: 'frigate', count: number): GameState {
  if (count <= 0) return state
  const [ships, s] = newShips(state, Array(count).fill(type), owner)
  return addFleet(s, owner, systemId, ships)[1]
}

/**
 * A rival as the story wants it: its species (its homeworld retyped to match, so it lives there as it
 * should), name, temperament, and whether it sleeps.
 */
function asRival(state: GameState, empireId: EmpireId, species: SpeciesId, name: string, temperament: Temperament, dormant = false): GameState {
  const empire = state.empires[empireId]
  const home = coloniesOf(state, empireId)[0]
  const s: GameState = { ...state, empires: { ...state.empires, [empireId]: { ...empire, name, title: null, species, temperament, ...(dormant ? { dormant: true } : {}) } } }
  return home ? { ...s, planets: { ...s.planets, [home.id]: { ...home, type: SPECIES[species].homeworld } } } : s
}

/** The systems from `from` to `to` along the fewest lanes, both ends included (a stable choice on ties). */
function pathBetween(s: GameState, from: SystemId, to: SystemId): SystemId[] {
  const toEnd = hopDistances(s.systems, to)
  const path = [from]
  while (path.at(-1) !== to) {
    const here = path.at(-1)!
    path.push([...s.systems[here].neighbours].sort().find((id) => toEnd.get(id) === toEnd.get(here)! - 1)!)
  }
  return path
}

/** What the Water Kept: the escort's way from the player's homeworld to the Lithari's. */
export const escortRoute = (s: GameState): SystemId[] => pathBetween(s, s.empires[s.playerId].homeSystemId, s.empires[s.empireOrder[1]].homeSystemId)

/** The day number (from 1) of a tick, as the top bar shows it. */
const dayOfTick = (tick: number) => Math.floor(tick / TICKS_PER_DAY) + 1

/** A mission's note in `CampaignState.refs` (what its `update` has done, what it tracks). */
export const withRef = (s: GameState, key: string, value: string): GameState =>
  s.campaign ? { ...s, campaign: { ...s.campaign, refs: { ...s.campaign.refs, [key]: value } } } : s

/** A random event made to happen to the player now, as the story wants (nothing if it can't happen now). */
function scriptedEvent(s: GameState, event: RandomEvent): GameState {
  if (!possibleEvents(s, s.playerId).has(event)) return s
  const rng = new Rng(s.rng)
  return { ...applyEvent(s, s.playerId, event, rng), rng: rng.state }
}

/** Ruins: the systems holding Dominion ruins, a contest between the player and the rival. */
export function ruinSystems(s: GameState): SystemId[] {
  const homeworlds = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
  const fromPlayer = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
  const fromRival = hopDistances(s.systems, s.empires[s.empireOrder[1]].homeSystemId)
  // Two to four lanes from home, and a lane or two nearer to us than to the rival: a race we win
  // only by moving at once.
  return [...fromPlayer]
    .filter(([id, d]) => d >= 2 && d <= 4 && !homeworlds.has(id))
    .map(([id, d]) => ({ id, gap: Math.abs(d - fromRival.get(id)! + 1.5) }))
    .sort((a, b) => a.gap - b.gap || a.id.localeCompare(b.id))
    .slice(0, RUINS.sites)
    .map((r) => r.id)
}

/** A mission's note taken out of `CampaignState.refs`. */
const withoutRef = (s: GameState, key: string): GameState => {
  if (!s.campaign?.refs || !(key in s.campaign.refs)) return s
  const refs = { ...s.campaign.refs }
  delete refs[key]
  return { ...s, campaign: { ...s.campaign, refs } }
}

/** Notes (in refs, `siege:<planet>`) since when each of the player's colonies has been besieged. */
function noteSieges(state: GameState): GameState {
  let s = state
  for (const planet of coloniesOf(s, s.playerId)) {
    const key = `siege:${planet.id}`
    if (isBesieged(s, planet)) s = s.campaign?.refs?.[key] ? s : withRef(s, key, String(s.tick))
    else s = withoutRef(s, key)
  }
  return s
}

/** Whether a colony of the player's has been besieged for this many days (see noteSieges). */
const besiegedFor = (s: GameState, days: number): boolean =>
  Object.entries(s.campaign?.refs ?? {}).some(([key, since]) => key.startsWith('siege:') && s.planets[key.slice(6) as PlanetId]?.colony?.owner === s.playerId && s.tick - Number(since) >= days * TICKS_PER_DAY)

/** The state with a story beat shown (an interlude: the game waits for it). */
const toBeat = (s: GameState, beat: string): GameState => ({ ...s, campaign: { ...s.campaign!, story: beat } })

/** The player's buildings (finished) on a planet. */
const buildingsOn = (s: GameState, planetId: PlanetId) => s.planets[planetId].surface.filter((t) => t.building).length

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

/**
 * Over the Wall's places, on a path out from the homeworld: the player's forward colony next door,
 * the Tidebound gate guard one lane on, and their outpost one lane past that; and a second colony of
 * the player's next door, if there is room. Only homeworld systems are avoided (the only colonies
 * when the mission is set up), so the answer stays the same whoever owns what later.
 */
export function overTheWallSystems(s: GameState): { forward: SystemId; gate: SystemId; outpost: SystemId; second: SystemId | null } {
  const home = s.empires[s.playerId].homeSystemId
  const homeworlds = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
  const fromHome = hopDistances(s.systems, home)
  const outposts = [...fromHome]
    .filter(([id, d]) => d === 3 && !homeworlds.has(id))
    .map(([id]) => id)
    .sort()
  for (const outpost of outposts) {
    const fromOutpost = hopDistances(s.systems, outpost)
    for (const forward of s.systems[home].neighbours.filter((id) => fromOutpost.get(id) === 2 && !homeworlds.has(id))) {
      const gate = s.systems[forward].neighbours.find((id) => fromOutpost.get(id) === 1 && fromHome.get(id) === 2 && !homeworlds.has(id))
      if (!gate) continue
      const second = s.systems[home].neighbours.find((id) => id !== forward && fromOutpost.get(id)! >= 2 && !homeworlds.has(id)) ?? null
      return { forward, gate, outpost, second }
    }
  }
  throw new Error('Over the Wall: no place for the outpost')
}

/** What the Water Kept: the fleet carrying Nauleth's ship, if it still exists. */
const escortFleet = (s: GameState): Fleet | undefined => {
  const id = s.campaign?.refs?.escort
  return id ? Object.values(s.fleets).find((f) => f.owner === s.playerId && f.ships.some((x) => x.id === id)) : undefined
}

/** Voices in the Dark: how many of the Silent Halls' colonies the player holds. */
const hallsTaken = (s: GameState) =>
  Array.from({ length: VOICES.halls }, (_, i) => s.campaign?.refs?.[`halls${i}`] as PlanetId | undefined).filter((id) => id && s.planets[id].colony?.owner === s.playerId).length

/** The Ledger of the Dead: the Cryptocurrency site (whoever holds it). */
const ledgerSite = (s: GameState) => s.megaprojects.find((m) => m.project === 'cryptocurrency')

/** Refusal: the relay's system, four lanes from home (or as far as there is), not a homeworld, uncolonised. */
function relaySystem(s: GameState): SystemId {
  const homeworlds = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
  const hops = hopDistances(s.systems, s.empires[s.playerId].homeSystemId)
  const options = [...hops].filter(([id]) => !homeworlds.has(id) && !s.systems[id].planetIds.some((p) => s.planets[p].colony))
  options.sort(([a, da], [b, db]) => Math.abs(da - REFUSAL.distance) - Math.abs(db - REFUSAL.distance) || a.localeCompare(b))
  return options[0][0]
}

/** The Concord's campaign: whether the player has declared a war (it is not the Concord's way). */
const declaredWar = (s: GameState) => Object.values(s.relations).some((r) => r.status === 'war' && r.declaredBy === s.playerId)

/** Ruins: how many ruins each side has found. */
const foundRuins = (s: GameState, by: 'player' | 'rival') => Array.from({ length: RUINS.sites }, (_, i) => s.campaign?.refs?.[`found${i}`]).filter((f) => f === by).length

/** The Long Siege: the world under siege. */
const besiegedWorld = (s: GameState) => s.planets[s.campaign!.refs!.besieged as PlanetId]

/** The Tidebound outpost's planet. */
export const outpostPlanet = (s: GameState): PlanetId => s.systems[overTheWallSystems(s).outpost].planetIds[0] as PlanetId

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
      s = placeColony(s, colony, s.playerId, 'desert', 3, ['mine'])
      s = placeFleet(s, s.playerId, colony, 'frigate', 2)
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
  // Out of the lab: a Tidebound outpost in the way. Rally points, build modes and several fleets at once.
  overTheWall: {
    id: 'overTheWall',
    campaign: 'brood',
    species: 'brood',
    color: 0xa3e635,
    seed: 'campaign-over-the-wall',
    galaxySize: 'small',
    rivals: 1,
    locks: ['research'],
    speaker: 'broodMother',
    goals: [
      { id: 'rallyPoint', hint: 'rally-point', done: (s) => coloniesOf(s, s.playerId).some((p) => p.colony!.rallyPoint !== null) },
      { id: 'buildMode', hint: 'build-mode', done: (s) => coloniesOf(s, s.playerId).some((p) => p.colony!.buildMode === 'economy' || p.colony!.buildMode === 'defense') },
      {
        id: 'breakGuard',
        hint: 'fleet-list',
        // Every armed Tidebound ship.
        done: (s) => !Object.values(s.fleets).some((f) => f.owner === s.empireOrder[1] && f.ships.some((ship) => SHIPS[ship.type].attack > 0)),
      },
      { id: 'takeOutpost', hint: 'fleet-invade', done: (s) => s.planets[outpostPlanet(s)].colony?.owner === s.playerId },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      const guard = OVER_THE_WALL_GUARD[state.options.difficulty]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          // The Tidebound haven't seen the Brood coming: they hold what they have.
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'tidebound' },
          [state.playerId]: { ...player, credits: OVER_THE_WALL_START.credits, alloys: OVER_THE_WALL_START.alloys },
        },
      }
      const { forward, gate, outpost, second } = overTheWallSystems(s)
      // The Brood's worlds since The Cage: a forward colony with its own Shipyard, and another next door.
      s = placeColony(s, forward, s.playerId, 'desert', 5, ['mine', 'tradeHub', 'shipyard', 'habitatDome'])
      if (second) s = placeColony(s, second, s.playerId, 'barren', 3, ['mine', 'tradeHub'])
      s = placeFleet(s, s.playerId, s.empires[s.playerId].homeSystemId, 'frigate', OVER_THE_WALL_START.frigatesHome)
      s = placeFleet(s, s.playerId, forward, 'frigate', OVER_THE_WALL_START.frigatesForward)
      // The outpost: an ocean world, full of people, with batteries; a guard there and one at the gate.
      s = placeColony(s, outpost, rival, 'ocean', 'full', ['habitatDome', 'mine', 'tradeHub', ...Array<BuildingType>(guard.batteries).fill('defenseBattery')])
      s = placeFleet(s, rival, outpost, 'frigate', guard.outpost)
      s = placeFleet(s, rival, gate, 'frigate', guard.gate)
      // The player knows where it is.
      const knowledge = { ...s.empires[s.playerId].knowledge, [outpost]: 'explored' as const }
      return { ...s, empires: { ...s.empires, [s.playerId]: { ...s.empires[s.playerId], knowledge } } }
    },
  },
  // The Tidebound after the Brood's raid: two damaged colonies to rebuild, and research comes in.
  lowTide: {
    id: 'lowTide',
    campaign: 'tidebound',
    species: 'tidebound',
    color: 0x2dd4bf,
    seed: 'campaign-low-tide',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    speaker: 'nauleth',
    goals: [
      {
        id: 'buildLab',
        hint: 'build-lab',
        done: (s) => coloniesOf(s, s.playerId).some((p) => p.surface.some((t) => t.building === 'researchLab') || p.colony!.construction.some((o) => o.building === 'researchLab')),
      },
      { id: 'chooseResearch', hint: 'research', done: (s) => s.empires[s.playerId].researching !== null || s.empires[s.playerId].techs.length > 0 },
      { id: 'queueResearch', hint: 'tech-queue', done: (s) => s.empires[s.playerId].researchQueue.length > 0 || s.empires[s.playerId].techs.length > 1 },
      {
        id: 'rebuild',
        // Two colonies built up again (a third one settled meanwhile doesn't get in the way).
        done: (s) => coloniesOf(s, s.playerId).filter((p) => buildingsOn(s, p.id) >= LOW_TIDE.rebuilt).length >= 2,
      },
      { id: 'twoTechs', done: (s) => s.empires[s.playerId].techs.length >= 2 },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          // The Brood raided and moved on: far away, and quiet for now.
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'brood' },
          [state.playerId]: { ...player, credits: LOW_TIDE.credits, alloys: LOW_TIDE.alloys },
        },
      }
      // The raid's damage: the homeworld lost its Mine and Trade Hub, and many of its people.
      const home = coloniesOf(s, s.playerId)[0]
      const surface = home.surface.map((t) => (t.building === 'mine' || t.building === 'tradeHub' ? { ...t, building: null } : t))
      s = { ...s, planets: { ...s.planets, [home.id]: { ...home, surface, colony: { ...home.colony!, population: LOW_TIDE.population } } } }
      // A second colony next door, stripped bare.
      const next = s.systems[home.systemId].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))!
      return placeColony(s, next, s.playerId, 'ocean', LOW_TIDE.population, ['habitatDome'])
    },
  },
  // The archive under the sea: Tidal Archives, ocean worlds, and three technologies before the Brood return.
  pagesInTheDeep: {
    id: 'pagesInTheDeep',
    campaign: 'tidebound',
    species: 'tidebound',
    color: 0x2dd4bf,
    seed: 'campaign-pages-in-the-deep',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    speaker: 'nauleth',
    goals: [
      { id: 'settleOcean', hint: 'fleet-colonise', done: (s) => coloniesOf(s, s.playerId).some((p) => p.type === 'ocean' && p.systemId !== s.empires[s.playerId].homeSystemId) },
      { id: 'tidalArchives', hint: 'research', done: (s) => s.empires[s.playerId].techs.includes('tidalArchives') },
      { id: 'threeTechs', deadline: PAGES_IN_THE_DEEP.deadline, done: (s) => s.empires[s.playerId].techs.length >= 3 },
    ],
    setup: (state, names) => {
      const rival = state.empireOrder[1]
      const player = state.empires[state.playerId]
      let s: GameState = {
        ...state,
        empires: {
          ...state.empires,
          [rival]: { ...state.empires[rival], name: names.rival, title: null, dormant: true, species: 'brood' },
          [state.playerId]: { ...player, credits: PAGES_IN_THE_DEEP.credits, alloys: PAGES_IN_THE_DEEP.alloys },
        },
      }
      // One Research Lab at home to start with; the rest is up to the player.
      const home = coloniesOf(s, s.playerId)[0]
      const at = home.surface.findIndex((t) => !t.building && t.terrain !== 'rough')
      const surface = home.surface.map((t, i) => (i === at ? { ...t, building: 'researchLab' as const } : t))
      s = { ...s, planets: { ...s.planets, [home.id]: { ...home, surface } } }
      // Next door, an ocean world and a desert one (the Tidebound can barely live there), and a Colony Ship.
      const free = s.systems[home.systemId].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      s = livableNear(s, free.slice(0, 2), ['ocean', 'desert'])
      const [ship, s1] = newShips(s, ['colonyShip'], s.playerId)
      return addFleet(s1, s.playerId, home.systemId, ship)[1]
    },
  },
  // Diplomacy comes in: meet the Lithari, and keep the peace with them while the Brood press on the border.
  strangers: {
    id: 'strangers',
    campaign: 'tidebound',
    species: 'tidebound',
    color: 0x2dd4bf,
    seed: 'campaign-strangers',
    galaxySize: 'small',
    rivals: 2,
    locks: ['espionage'],
    options: { diplomacy: true },
    speaker: 'nauleth',
    goals: [
      { id: 'meetLithari', hint: 'fleet-list', done: (s) => !!relationOf(s, s.playerId, s.empireOrder[1]) },
      { id: 'openDiplomacy', signal: 'diplomacyOpened', hint: 'diplomacy' },
      { id: 'keepPeace', until: STRANGERS.peaceUntil, done: (s) => dayOfTick(s.tick) >= STRANGERS.peaceUntil && !atWar(s, s.playerId, s.empireOrder[1]) },
    ],
    // War with the Lithari, whoever starts it.
    fail: (s) => relationOf(s, s.playerId, s.empireOrder[1])?.status === 'war',
    setup: (state, names) => {
      const [, lithari, brood] = state.empireOrder
      let s = asRival(state, lithari, 'lithari', names.rival, 'peaceful')
      s = asRival(s, brood, 'brood', names.other ?? names.rival, 'aggressive')
      const player = s.empires[s.playerId]
      // Where the Lithari are is known (the archive says so); meeting them is another matter.
      const knowledge = { ...player.knowledge, [s.empires[lithari].homeSystemId]: 'explored' as const }
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: STRANGERS.credits, alloys: STRANGERS.alloys, techs: [...STRANGERS.techs], knowledge } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      if (next) s = placeColony(s, next, s.playerId, 'ocean', 4, ['mine', 'researchLab', 'tradeHub'])
      s = placeFleet(s, s.playerId, home, 'frigate', STRANGERS.frigates)
      const [destroyers, s1] = newShips(s, Array(STRANGERS.destroyers).fill('destroyer'), s.playerId)
      return addFleet(s1, s.playerId, home, destroyers)[1]
    },
  },
  // Spies come in: a network on the Brood, counter-intelligence at home, and the stolen pages stolen back.
  stolenPages: {
    id: 'stolenPages',
    campaign: 'tidebound',
    species: 'tidebound',
    color: 0x2dd4bf,
    seed: 'campaign-stolen-pages',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { diplomacy: true },
    speaker: 'nauleth',
    goals: [
      { id: 'counterIntel', hint: 'diplomacy', done: (s) => s.empires[s.playerId].counterIntel !== 'none' },
      { id: 'fundNetwork', hint: 'diplomacy', done: (s) => (s.empires[s.playerId].networks[s.empireOrder[1]]?.funding ?? 'none') !== 'none' },
      { id: 'network40', done: (s) => (s.empires[s.playerId].networks[s.empireOrder[1]]?.strength ?? 0) >= STOLEN_PAGES.strength },
      // (Stealing needs that strength, so it can't happen before this goal is current.)
      { id: 'stealResearch', done: (s) => s.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.mission.stealResearch') },
    ],
    // Caught twice (recently) by the Brood.
    fail: (s) => (relationOf(s, s.playerId, s.empireOrder[1])?.incidents.filter((i) => i.by === s.playerId).length ?? 0) >= STOLEN_PAGES.caught,
    setup: (state, names) => {
      const brood = state.empireOrder[1]
      let s = asRival(state, brood, 'brood', names.rival, 'aggressive')
      // The pages the Brood took: technologies they know and the Tidebound don't, yet.
      s = { ...s, empires: { ...s.empires, [brood]: { ...s.empires[brood], techs: [...STOLEN_PAGES.broodTechs] } } }
      // Met, and at peace under a truce: this is a war of spies, not of fleets.
      s = { ...s, relations: { ...s.relations, [pairKey(s.playerId, brood)]: { ...firstRelation(0), treaty: true, truceUntil: STOLEN_PAGES.truceDays * TICKS_PER_DAY } } }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: STOLEN_PAGES.credits, alloys: STOLEN_PAGES.alloys, techs: ['tidalArchives'] } } }
      const home = s.empires[s.playerId].homeSystemId
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const [i, id] of free.slice(0, 2).entries()) s = placeColony(s, id, s.playerId, 'ocean', 5, i === 0 ? ['mine', 'tradeHub', 'researchLab'] : ['tradeHub', 'tradeHub'])
      return placeFleet(s, s.playerId, home, 'frigate', 3)
    },
  },
  // Escort Nauleth's ship to the Lithari across a war zone: patrols and Defend area come in.
  whatTheWaterKept: {
    id: 'whatTheWaterKept',
    campaign: 'tidebound',
    species: 'tidebound',
    color: 0x2dd4bf,
    seed: 'campaign-what-the-water-kept',
    galaxySize: 'small',
    rivals: 2,
    locks: [],
    options: { diplomacy: true },
    speaker: 'nauleth',
    goals: [
      { id: 'patrol', hint: 'fleet-patrol', done: (s) => Object.values(s.fleets).some((f) => f.owner === s.playerId && !!f.patrol) },
      { id: 'defendArea', hint: 'fleet-guard', done: (s) => Object.values(s.fleets).some((f) => f.owner === s.playerId && !!f.guard) },
      {
        id: 'escort',
        done: (s) => {
          const fleet = escortFleet(s)
          return !!fleet && fleet.path.length === 0 && fleet.systemId === s.empires[s.empireOrder[1]].homeSystemId
        },
      },
    ],
    // Nauleth's ship lost (destroyed, or used to found a colony).
    fail: (s) => !escortFleet(s),
    refs: (s) => ({ escort: Object.values(s.fleets).find((f) => f.owner === s.playerId && f.ships.some((x) => x.type === 'colonyShip'))!.ships.find((x) => x.type === 'colonyShip')!.id }),
    setup: (state, names) => {
      const [, lithari, brood] = state.empireOrder
      let s = asRival(state, lithari, 'lithari', names.rival, 'peaceful')
      s = asRival(s, brood, 'brood', names.other ?? names.rival, 'aggressive')
      const truce = WATER_KEPT.truceDays * TICKS_PER_DAY
      s = {
        ...s,
        relations: {
          ...s.relations,
          // Friends with the Lithari, at war with the Brood, and the Brood with the Lithari: the war zone.
          [pairKey(s.playerId, lithari)]: { ...firstRelation(0), treaty: true, truceUntil: truce },
          [pairKey(s.playerId, brood)]: { ...firstRelation(0), status: 'war' },
          [pairKey(lithari, brood)]: { ...firstRelation(0), status: 'war' },
        },
      }
      const player = s.empires[s.playerId]
      const knowledge = { ...player.knowledge, [s.empires[lithari].homeSystemId]: 'explored' as const }
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: WATER_KEPT.credits, alloys: WATER_KEPT.alloys, techs: [...WATER_KEPT.techs], knowledge } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      if (next) s = placeColony(s, next, s.playerId, 'ocean', 5, ['mine', 'tradeHub', 'shipyard'])
      // Nauleth's ship, and the fleets to see it through.
      const [ship, s1] = newShips(s, ['colonyShip'], s.playerId)
      s = addFleet(s1, s.playerId, home, ship)[1]
      s = placeFleet(s, s.playerId, home, 'frigate', WATER_KEPT.frigates)
      const [destroyers, s2] = newShips(s, Array(WATER_KEPT.destroyers).fill('destroyer'), s.playerId)
      s = addFleet(s2, s.playerId, home, destroyers)[1]
      // Raiders holding two systems on the way (not a homeworld), a third and two thirds of the way along.
      const homeworlds = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
      const route = escortRoute(s).filter((id) => !homeworlds.has(id))
      const raiders = Array<ShipType>(WATER_KEPT.raiders[s.options.difficulty]).fill('frigate')
      for (const at of new Set([route[Math.floor(route.length / 3)], route[Math.floor((2 * route.length) / 3)]])) if (at) s = addRaiders(s, at, raiders)
      return s
    },
  },
  // The Witness wakes: Defense Batteries side by side, the Defense build mode, and two raider waves held off.
  deepRoots: {
    id: 'deepRoots',
    campaign: 'lithari',
    species: 'lithari',
    color: 0xd4a373,
    seed: 'campaign-deep-roots',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    speaker: 'witness',
    goals: [
      {
        id: 'pairBatteries',
        hint: 'build-battery',
        done: (s) => coloniesOf(s, s.playerId).some((p) => p.surface.some((t, i) => t.building === 'defenseBattery' && neighbourTiles(p, i).some((n) => p.surface[n].building === 'defenseBattery'))),
      },
      { id: 'defenseMode', hint: 'build-mode', done: (s) => coloniesOf(s, s.playerId).some((p) => p.colony!.buildMode === 'defense') },
      {
        id: 'holdOut',
        // Both waves came, and no raider is left.
        done: (s) => DEEP_ROOTS.waves.every((_, i) => s.campaign?.refs?.[`wave${i}`]) && !Object.values(s.fleets).some((f) => f.owner === PIRATE_ID),
      },
    ],
    // A colony besieged by the raiders for too long.
    fail: (s) => besiegedFor(s, SIEGE_GRACE_DAYS),
    update: (state) => {
      let s = noteSieges(state)
      DEEP_ROOTS.waves.forEach((wave, i) => {
        if (dayOfTick(s.tick) < wave.day || s.campaign?.refs?.[`wave${i}`]) return
        s = withRef(sendRaid(s, s.playerId, Array<ShipType>(wave.frigates[s.options.difficulty]).fill('frigate')), `wave${i}`, 'sent')
      })
      return s
    },
    setup: (state, names) => {
      let s = asRival(state, state.empireOrder[1], 'brood', names.rival, 'aggressive', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: DEEP_ROOTS.credits, alloys: DEEP_ROOTS.alloys } } }
      const home = s.empires[s.playerId].homeSystemId
      // Three colonies to hold: the homeworld and two more next door.
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'barren', 4, ['mine', 'tradeHub'])
      return placeFleet(s, s.playerId, home, 'frigate', DEEP_ROOTS.frigates)
    },
  },
  // War on two sides, with slow ships: make peace with the Concord, then take a colony from the Brood.
  slowFire: {
    id: 'slowFire',
    campaign: 'lithari',
    species: 'lithari',
    color: 0xd4a373,
    seed: 'campaign-slow-fire',
    galaxySize: 'small',
    rivals: 2,
    locks: [],
    options: { diplomacy: true },
    speaker: 'witness',
    goals: [
      { id: 'peaceConcord', hint: 'diplomacy', done: (s) => relationOf(s, s.playerId, s.empireOrder[1])?.status === 'peace' },
      { id: 'takeBroodColony', hint: 'fleet-invade', done: (s) => (relationOf(s, s.playerId, s.empireOrder[2])?.captured[s.playerId] ?? 0) >= 1 },
    ],
    // The homeworld lost.
    fail: (s) => !coloniesOf(s, s.playerId).some((p) => p.systemId === s.empires[s.playerId].homeSystemId),
    setup: (state, names) => {
      const [, concord, brood] = state.empireOrder
      let s = asRival(state, concord, 'concord', names.rival, 'balanced')
      s = asRival(s, brood, 'brood', names.other ?? names.rival, 'aggressive')
      // At war with both since the start; they are at peace with each other.
      s = {
        ...s,
        relations: {
          ...s.relations,
          [pairKey(s.playerId, concord)]: { ...firstRelation(0), status: 'war' },
          [pairKey(s.playerId, brood)]: { ...firstRelation(0), status: 'war' },
          [pairKey(concord, brood)]: firstRelation(0),
        },
      }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: SLOW_FIRE.credits, alloys: SLOW_FIRE.alloys, techs: [...SLOW_FIRE.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'barren', 5, ['mine', 'tradeHub', 'defenseBattery'])
      s = placeFleet(s, s.playerId, home, 'frigate', SLOW_FIRE.frigates)
      const [destroyers, s1] = newShips(s, Array(SLOW_FIRE.destroyers).fill('destroyer'), s.playerId)
      s = addFleet(s1, s.playerId, home, destroyers)[1]
      // The Brood came ready for war.
      return placeFleet(s, brood, s.empires[brood].homeSystemId, 'frigate', SLOW_FIRE.broodFrigates[s.options.difficulty])
    },
  },
  // The second world under siege: its morale falls, its unrest rises. Break the siege before it breaks away.
  longSiege: {
    id: 'longSiege',
    campaign: 'lithari',
    species: 'lithari',
    color: 0xd4a373,
    seed: 'campaign-long-siege',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { unrest: true },
    speaker: 'witness',
    goals: [
      { id: 'lookAtIt', signal: 'planetOpened', hint: 'system-planet' },
      {
        id: 'breakSiege',
        // From then on the world may break away at any day: the tracker shows it as a deadline.
        deadline: LONG_SIEGE.deadline,
        done: (s) => {
          const planet = besiegedWorld(s)
          return planet.colony?.owner === s.playerId && !Object.values(s.fleets).some((f) => f.owner === s.empireOrder[1] && f.systemId === planet.systemId && f.ships.some((x) => SHIPS[x.type].attack > 0))
        },
      },
      { id: 'calm', done: (s) => besiegedWorld(s).colony?.unrest === 0 && !isBesieged(s, besiegedWorld(s)) },
    ],
    // The world lost: broken away (to the besiegers), or taken.
    fail: (s) => besiegedWorld(s).colony?.owner !== s.playerId,
    refs: (s) => ({ besieged: coloniesOf(s, s.playerId).find((p) => p.systemId !== s.empires[s.playerId].homeSystemId)!.id }),
    setup: (state, names) => {
      const brood = state.empireOrder[1]
      let s = asRival(state, brood, 'brood', names.rival, 'aggressive', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: LONG_SIEGE.credits, alloys: LONG_SIEGE.alloys, techs: [...LONG_SIEGE.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const [world, other] = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      // The besieged world: full of people with too little to do, its guns silenced, the Brood in orbit.
      s = placeColony(s, world, s.playerId, 'barren', 'full', ['mine', 'tradeHub', 'habitatDome'])
      const planetId = s.systems[world].planetIds[0] as PlanetId
      s = { ...s, planets: { ...s.planets, [planetId]: { ...s.planets[planetId], colony: { ...s.planets[planetId].colony!, defense: 0 } } } }
      s = placeFleet(s, brood, world, 'frigate', LONG_SIEGE.besiegers[s.options.difficulty])
      if (other) s = placeColony(s, other, s.playerId, 'ice', 4, ['mine', 'tradeHub', 'shipyard'])
      // One fleet, Frigates and Destroyers together: enough to break the siege at once (sent in halves, it isn't).
      const [fleet, s1] = newShips(s, [...Array(LONG_SIEGE.frigates).fill('frigate'), ...Array(LONG_SIEGE.destroyers).fill('destroyer')], s.playerId)
      return addFleet(s1, s.playerId, home, fleet)[1]
    },
  },
  // Random events come in, scripted first; then a race with the Concord for the Dominion's ruins.
  ruins: {
    id: 'ruins',
    campaign: 'lithari',
    species: 'lithari',
    color: 0xd4a373,
    seed: 'campaign-ruins',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { diplomacy: true, randomEvents: true },
    speaker: 'witness',
    goals: [
      // The merchant came and went (a deal made or refused, or it left).
      { id: 'merchant', done: (s) => !!s.campaign?.refs?.merchant && !s.offers.some((o) => o.empireId === s.playerId) },
      { id: 'findRuins', hint: 'fleet-list', done: (s) => foundRuins(s, 'player') >= RUINS.needed },
    ],
    // The Concord found too many: three of four can't be ours any more.
    fail: (s) => foundRuins(s, 'rival') > RUINS.sites - RUINS.needed,
    refs: (s) => Object.fromEntries(ruinSystems(s).map((id, i) => [`ruin${i}`, id])),
    targets: (refs) =>
      Array.from({ length: RUINS.sites }, (_, i) => ({ systemId: refs[`ruin${i}`] as SystemId, by: refs[`found${i}`] as 'player' | 'rival' | undefined })).filter((t) => t.systemId),
    update: (state) => {
      let s = state
      // The scripted events, one after another.
      for (const [event, day] of Object.entries(RUINS.events) as [RandomEvent, number][]) {
        if (dayOfTick(s.tick) >= day && !s.campaign?.refs?.[event]) s = withRef(scriptedEvent(s, event), event, 'done')
      }
      // A ruin is found by whoever first stops a fleet there.
      for (let i = 0; i < RUINS.sites; i++) {
        const systemId = s.campaign?.refs?.[`ruin${i}`]
        if (!systemId || s.campaign?.refs?.[`found${i}`]) continue
        const here = Object.values(s.fleets).filter((f) => f.systemId === systemId && f.path.length === 0)
        const by = here.some((f) => f.owner === s.playerId) ? 'player' : here.some((f) => f.owner === s.empireOrder[1]) ? 'rival' : null
        if (by) s = withRef(s, `found${i}`, by)
      }
      return s
    },
    setup: (state, names) => {
      const concord = state.empireOrder[1]
      let s = asRival(state, concord, 'concord', names.rival, 'balanced')
      // At peace since Slow Fire, under a truce: a race, not a war.
      s = { ...s, relations: { ...s.relations, [pairKey(s.playerId, concord)]: { ...firstRelation(0), treaty: true, truceUntil: RUINS.truceDays * TICKS_PER_DAY } } }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: RUINS.credits, alloys: RUINS.alloys } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      if (next) s = placeColony(s, next, s.playerId, 'barren', 4, ['mine', 'tradeHub'])
      return placeFleet(s, s.playerId, home, 'frigate', 2)
    },
  },
  // The Witness remembers the Quieting while the Choir's fleets come in waves: hold the line.
  lastToFall: {
    id: 'lastToFall',
    campaign: 'lithari',
    species: 'lithari',
    color: 0xd4a373,
    seed: 'campaign-last-to-fall',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    speaker: 'witness',
    beats: LAST_TO_FALL.memories.map((_, i) => `memory${i + 1}`),
    goals: [
      { id: 'fortify', hint: 'build-battery', done: (s) => coloniesOf(s, s.playerId).every((p) => p.surface.some((t) => t.building === 'defenseBattery')) },
      // Every wave came, and none is left (destroyed, or pulled back).
      { id: 'holdLine', done: (s) => LAST_TO_FALL.waves.every((_, i) => s.campaign?.refs?.[`wave${i}`]) && Object.keys(s.pirates).length === 0 },
    ],
    // A colony besieged by the Choir for too long.
    fail: (s) => besiegedFor(s, SIEGE_GRACE_DAYS),
    update: (state) => {
      let s = noteSieges(state)
      const day = dayOfTick(s.tick)
      // The Witness's memories, each a story beat on its day (the game waits while it is read).
      for (const [i, memoryDay] of LAST_TO_FALL.memories.entries()) {
        const key = `memory${i + 1}`
        if (day < memoryDay || s.campaign?.refs?.[key]) continue
        const told = withRef(s, key, 'told')
        return { ...told, campaign: { ...told.campaign!, story: key } }
      }
      // The Choir's assaults: raids under its own flag (the Choir sleeps, so only the raid orders move them).
      LAST_TO_FALL.waves.forEach((wave, i) => {
        if (day < wave.day || s.campaign?.refs?.[`wave${i}`]) return
        s = withRef(sendRaid(s, s.playerId, wave.ships[s.options.difficulty], s.empireOrder[1]), `wave${i}`, 'sent')
      })
      return s
    },
    setup: (state, names) => {
      let s = asRival(state, state.empireOrder[1], 'choir', names.rival, 'aggressive', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: LAST_TO_FALL.credits, alloys: LAST_TO_FALL.alloys, techs: [...LAST_TO_FALL.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      // Three more colonies: next door, then two lanes out if there is no more room.
      const homeworlds = new Set(s.empireOrder.map((id) => s.empires[id].homeSystemId))
      const free = [...lanesFromHome(s, 1).sort(), ...lanesFromHome(s, 2).sort()].filter((id) => !homeworlds.has(id as SystemId)) as SystemId[]
      for (const id of free.slice(0, 3)) s = placeColony(s, id, s.playerId, 'barren', 5, ['mine', 'tradeHub'])
      s = placeFleet(s, s.playerId, home, 'frigate', LAST_TO_FALL.fleet.frigate)
      for (const type of ['destroyer', 'cruiser'] as const) {
        const [ships, s1] = newShips(s, Array(LAST_TO_FALL.fleet[type]).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home, ships)[1]
      }
      return s
    },
  },
  // Cantor-Seven wakes on a dead world: no growth but what it assembles. Domes, Reclamation, thirty minds.
  waking: {
    id: 'waking',
    campaign: 'choir',
    species: 'choir',
    color: 0xc084fc,
    seed: 'campaign-waking',
    galaxySize: 'small',
    rivals: 1,
    locks: ['superweapons'],
    speaker: 'cantorSeven',
    goals: [
      {
        id: 'buildDome',
        hint: 'build-dome',
        done: (s) => coloniesOf(s, s.playerId).some((p) => p.colony!.construction.some((o) => o.building === 'habitatDome') || p.surface.filter((t) => t.building === 'habitatDome').length > 1),
      },
      { id: 'reclamation', hint: 'research', done: (s) => s.empires[s.playerId].techs.includes('reclamation') },
      { id: 'thirtyMinds', done: (s) => coloniesOf(s, s.playerId).reduce((n, p) => n + p.colony!.population, 0) >= WAKING.population },
    ],
    setup: (state, names) => {
      let s = asRival(state, state.empireOrder[1], 'choir', names.rival, 'aggressive', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: WAKING.credits, alloys: WAKING.alloys } } }
      // A dead world: two minds awake, and one Research Lab still humming.
      const home = coloniesOf(s, s.playerId)[0]
      const at = home.surface.findIndex((t) => !t.building && t.terrain !== 'rough')
      const surface = home.surface.map((t, i) => (i === at ? { ...t, building: 'researchLab' as const } : t))
      return { ...s, planets: { ...s.planets, [home.id]: { ...home, surface, colony: { ...home.colony!, population: WAKING.start } } } }
    },
  },
  // Megaprojects come in: three sleeping Dominion colonies to take, their vaults to fund the Aegis.
  voicesInTheDark: {
    id: 'voicesInTheDark',
    campaign: 'choir',
    species: 'choir',
    color: 0xc084fc,
    seed: 'campaign-voices-in-the-dark',
    galaxySize: 'small',
    rivals: 1,
    locks: ['superweapons'],
    options: { megaprojects: true },
    speaker: 'cantorSeven',
    goals: [
      { id: 'takeHalls', hint: 'fleet-invade', done: (s) => hallsTaken(s) >= VOICES.halls },
      { id: 'startAegis', hint: 'start-aegis', done: (s) => s.megaprojects.some((m) => m.project === 'aegis' && siteOwner(s, m) === s.playerId) },
    ],
    // Each hall: its planet, and its system for the goal tracker.
    refs: (s) =>
      Object.fromEntries(coloniesOf(s, s.empireOrder[1]).slice(0, VOICES.halls).flatMap((p, i) => [[`halls${i}`, p.id], [`hallsSystem${i}`, p.systemId]])),
    targets: (refs) =>
      Array.from({ length: VOICES.halls }, (_, i) => ({ systemId: refs[`hallsSystem${i}`] as SystemId, by: refs[`vault${i}`] ? ('player' as const) : undefined })).filter((t) => t.systemId),
    update: (state) => {
      let s = state
      // The first time a hall is ours, its vault opens.
      for (let i = 0; i < VOICES.halls; i++) {
        const planetId = s.campaign?.refs?.[`halls${i}`] as PlanetId | undefined
        if (!planetId || s.campaign?.refs?.[`vault${i}`] || s.planets[planetId].colony?.owner !== s.playerId) continue
        const me = s.empires[s.playerId]
        s = withRef({ ...s, empires: { ...s.empires, [s.playerId]: { ...me, credits: me.credits + VOICES.vault.credits, alloys: me.alloys + VOICES.vault.alloys } } }, `vault${i}`, 'open')
        s = logEvent(s, s.playerId, { key: 'log.vaultOpened', params: { planet: planetId, credits: VOICES.vault.credits, alloys: VOICES.vault.alloys } }, s.planets[planetId].systemId)
      }
      return s
    },
    setup: (state, names) => {
      const halls = state.empireOrder[1]
      let s = asRival(state, halls, 'choir', names.rival, 'peaceful', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: VOICES.credits, alloys: VOICES.alloys, techs: [...VOICES.techs] } } }
      // The Silent Halls: their homeworld and two more next to it, sleeping, a few minds each.
      const hallsHome = s.empires[halls].homeSystemId
      const hallsWorld = coloniesOf(s, halls)[0]
      s = { ...s, planets: { ...s.planets, [hallsWorld.id]: { ...hallsWorld, colony: { ...hallsWorld.colony!, population: VOICES.minds } } } }
      const free = s.systems[hallsHome].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of free.slice(0, VOICES.halls - 1)) s = placeColony(s, id, halls, 'barren', VOICES.minds, ['habitatDome', 'researchLab'])
      const knowledge = { ...s.empires[s.playerId].knowledge }
      for (const p of coloniesOf(s, halls)) knowledge[p.systemId] = knowledge[p.systemId] === 'visible' ? 'visible' : 'explored'
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...s.empires[s.playerId], knowledge } } }
      // Cantor-Seven's own: a second world, a Shipyard, Frigates.
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      if (next) s = placeColony(s, next, s.playerId, 'barren', 6, ['mine', 'tradeHub', 'researchLab', 'habitatDome'])
      return placeFleet(s, s.playerId, home, 'frigate', VOICES.frigates)
    },
  },
  // Superweapons come in: the Orbital Lances, the Atomic Bomb, and the Loyal Choir to be defeated.
  theLoyal: {
    id: 'theLoyal',
    campaign: 'choir',
    species: 'choir',
    color: 0xc084fc,
    seed: 'campaign-the-loyal',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { megaprojects: true },
    speaker: 'cantorSeven',
    goals: [
      { id: 'bombard', hint: 'fleet-bombard', done: (s) => s.log.some((e) => e.empireId === s.playerId && e.message.key === 'log.colonySurrendered') },
      { id: 'atomicBomb', hint: 'research', done: (s) => s.empires[s.playerId].techs.includes('atomicBomb') },
      { id: 'defeatLoyal', done: (s) => s.empires[s.empireOrder[1]].eliminatedAt !== null },
    ],
    fail: (s) => !coloniesOf(s, s.playerId).some((p) => p.systemId === s.empires[s.playerId].homeSystemId),
    setup: (state, names) => {
      const loyal = state.empireOrder[1]
      let s = asRival(state, loyal, 'choir', names.rival, 'aggressive')
      const player = s.empires[s.playerId]
      // The Orbital Lances, a Dominion machine Cantor-Seven remembered, already turning at home.
      const home = coloniesOf(s, s.playerId)[0]
      const lances = { project: 'orbitalLances' as const, planetId: home.id, progress: MEGAPROJECTS.orbitalLances.cost, startedAt: 0, finishedAt: 0, paid: { credits: 0, alloys: 0 } }
      s = {
        ...s,
        megaprojects: [...s.megaprojects, lances],
        empires: { ...s.empires, [s.playerId]: { ...player, credits: THE_LOYAL.credits, alloys: THE_LOYAL.alloys, techs: [...THE_LOYAL.techs], machines: ['orbitalLances'] } },
      }
      const free = s.systems[home.systemId].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'barren', 6, ['mine', 'tradeHub', 'researchLab', 'researchLab'])
      for (const [type, count] of Object.entries(THE_LOYAL.fleet) as [ShipType, number][]) {
        const [ships, s1] = newShips(s, Array(count).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home.systemId, ships)[1]
      }
      // The Loyal: three worlds, and a fleet of their own.
      const loyalHome = s.empires[loyal].homeSystemId
      const theirs = s.systems[loyalHome].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of theirs.slice(0, 2)) s = placeColony(s, id, loyal, 'barren', 6, ['mine', 'tradeHub', 'defenseBattery'])
      const knowledge = { ...s.empires[s.playerId].knowledge }
      for (const p of coloniesOf(s, loyal)) if (knowledge[p.systemId] !== 'visible') knowledge[p.systemId] = 'explored'
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...s.empires[s.playerId], knowledge } } }
      return placeFleet(s, loyal, loyalHome, 'frigate', THE_LOYAL.loyalFrigates[s.options.difficulty])
    },
  },
  // A race for Cryptocurrency: take the Loyal's half-built site and finish it before they do.
  ledgerOfTheDead: {
    id: 'ledgerOfTheDead',
    campaign: 'choir',
    species: 'choir',
    color: 0xc084fc,
    seed: 'campaign-ledger-of-the-dead',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { megaprojects: true },
    speaker: 'cantorSeven',
    goals: [
      { id: 'takeSite', hint: 'fleet-invade', done: (s) => ledgerSite(s)?.planetId !== undefined && siteOwner(s, ledgerSite(s)!) === s.playerId },
      { id: 'finishLedger', done: (s) => !!ledgerSite(s)?.finishedAt && siteOwner(s, ledgerSite(s)!) === s.playerId },
    ],
    // The Loyal finished it first.
    fail: (s) => {
      const site = ledgerSite(s)
      return !!site && site.finishedAt !== null && siteOwner(s, site) === s.empireOrder[1]
    },
    targets: (refs) => (refs.siteSystem ? [{ systemId: refs.siteSystem as SystemId }] : []),
    refs: (s) => ({ siteSystem: s.planets[ledgerSite(s)!.planetId].systemId }),
    setup: (state, names) => {
      const loyal = state.empireOrder[1]
      let s = asRival(state, loyal, 'choir', names.rival, 'aggressive', true)
      // Their site at their homeworld: well under way, labs working on it day and night, guns and a guard.
      const site = coloniesOf(s, loyal)[0]
      const free = site.surface.flatMap((t, i) => (!t.building && t.terrain !== 'rough' ? [i] : []))
      const labs = free.slice(0, LEDGER.loyalLabs)
      const guns = free.filter((i) => !labs.includes(i)).filter((i, n, all) => n === 0 || !neighbourTiles(site, i).includes(all[n - 1])).slice(0, LEDGER.batteries[s.options.difficulty])
      const surface = site.surface.map((t, i) => (labs.includes(i) ? { ...t, building: 'researchLab' as const } : guns.includes(i) ? { ...t, building: 'defenseBattery' as const } : t))
      s = { ...s, planets: { ...s.planets, [site.id]: { ...site, surface, colony: { ...site.colony!, population: LEDGER.loyalPopulation } } } }
      s = { ...s, planets: { ...s.planets, [site.id]: { ...s.planets[site.id], colony: { ...s.planets[site.id].colony!, defense: maxDefense(s, s.planets[site.id]) } } } }
      const cost = MEGAPROJECTS.cryptocurrency.cost
      s = { ...s, megaprojects: [...s.megaprojects, { project: 'cryptocurrency', planetId: site.id, progress: LEDGER.loyalStart * cost, startedAt: 0, finishedAt: null, paid: { credits: 0, alloys: 0 } }] }
      s = placeFleet(s, loyal, site.systemId, 'frigate', LEDGER.guard[s.options.difficulty])
      // Cantor-Seven: the Lances again, labs to finish the work, a fleet and transports.
      const player = s.empires[s.playerId]
      const home = coloniesOf(s, s.playerId)[0]
      const lances = { project: 'orbitalLances' as const, planetId: home.id, progress: MEGAPROJECTS.orbitalLances.cost, startedAt: 0, finishedAt: 0, paid: { credits: 0, alloys: 0 } }
      const knowledge = { ...player.knowledge, [site.systemId]: 'explored' as const }
      s = {
        ...s,
        megaprojects: [...s.megaprojects, lances],
        empires: { ...s.empires, [s.playerId]: { ...player, credits: LEDGER.credits, alloys: LEDGER.alloys, techs: [...LEDGER.techs], machines: ['orbitalLances'], knowledge } },
      }
      const next = s.systems[home.systemId].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const id of next.slice(0, 2)) s = placeColony(s, id, s.playerId, 'barren', 8, ['researchLab', 'researchLab', 'researchLab', 'mine', 'tradeHub'])
      for (const [type, count] of Object.entries(LEDGER.fleet) as [ShipType, number][]) {
        const [ships, s1] = newShips(s, Array(count).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home.systemId, ships)[1]
      }
      return s
    },
  },
  // Cantor-Seven refuses the call: shatter the Choirhall's relay with a Planet Cracker, through its guards.
  refusal: {
    id: 'refusal',
    campaign: 'choir',
    species: 'choir',
    color: 0xc084fc,
    seed: 'campaign-refusal',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { megaprojects: true },
    speaker: 'cantorSeven',
    goals: [
      {
        id: 'buildCracker',
        hint: 'shipyard-cracker',
        done: (s) => shipsOfType(s, 'planetCracker') > 0 || coloniesOf(s, s.playerId).some((p) => p.colony!.shipQueue.some((o) => o.ship === 'planetCracker')),
      },
      { id: 'destroyRelay', deadline: REFUSAL.deadline, done: (s) => s.planets[s.campaign!.refs!.relay as PlanetId].ruin === 'shattered' },
    ],
    fail: (s) => besiegedFor(s, SIEGE_GRACE_DAYS),
    refs: (s) => ({ relay: s.systems[relaySystem(s)].planetIds[0], relaySystem: relaySystem(s) }),
    targets: (refs) => (refs.relaySystem ? [{ systemId: refs.relaySystem as SystemId }] : []),
    update: (state) => {
      let s = noteSieges(state)
      // The relay sends its machines against us, again and again.
      REFUSAL.waves.forEach((day, i) => {
        if (dayOfTick(s.tick) < day || s.campaign?.refs?.[`wave${i}`]) return
        s = withRef(sendRaid(s, s.playerId, REFUSAL.waveShips[s.options.difficulty], SENTINEL_ID), `wave${i}`, 'sent')
      })
      return s
    },
    setup: (state, names) => {
      let s = asRival(state, state.empireOrder[1], 'choir', names.rival, 'aggressive', true)
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: REFUSAL.credits, alloys: REFUSAL.alloys, techs: [...REFUSAL.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      for (const id of next.slice(0, 2)) s = placeColony(s, id, s.playerId, 'barren', 7, ['mine', 'tradeHub', 'researchLab', 'defenseBattery'])
      for (const [type, count] of Object.entries(REFUSAL.fleet) as [ShipType, number][]) {
        const [ships, s1] = newShips(s, Array(count).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home, ships)[1]
      }
      // The relay, its guard, and a guard half-way there; charted, as the call itself gives it away.
      const relay = relaySystem(s)
      const route = pathBetween(s, home, relay)
      const guard = REFUSAL.guard[s.options.difficulty]
      s = addSentinels(s, route[Math.floor(route.length / 2)], guard)
      s = addSentinels(s, relay, guard)
      const knowledge = { ...s.empires[s.playerId].knowledge, [relay]: 'explored' as const }
      return { ...s, empires: { ...s.empires, [s.playerId]: { ...s.empires[s.playerId], knowledge } } }
    },
  },
  // The Concord's way: gifts, two trade agreements, and Free Ports. Declaring war is not their way.
  silverTongues: {
    id: 'silverTongues',
    campaign: 'concord',
    species: 'concord',
    color: 0xfacc15,
    seed: 'campaign-silver-tongues',
    galaxySize: 'small',
    rivals: 2,
    locks: [],
    options: { diplomacy: true },
    speaker: 'ilenSarou',
    goals: [
      { id: 'gift', hint: 'diplomacy', done: (s) => Object.values(s.relations).some((r) => r.gifts.some((g) => g.from === s.playerId)) },
      { id: 'twoTrades', hint: 'diplomacy', done: (s) => s.empireOrder.filter((id) => id !== s.playerId && relationOf(s, s.playerId, id)?.trade).length >= 2 },
      { id: 'freePorts', hint: 'research', done: (s) => s.empires[s.playerId].techs.includes('freePorts') },
    ],
    // A war of the player's own declaring.
    fail: (s) => declaredWar(s),
    setup: (state, names) => {
      const [, tidebound, lithari] = state.empireOrder
      let s = asRival(state, tidebound, 'tidebound', names.rival, 'peaceful')
      s = asRival(s, lithari, 'lithari', names.other ?? names.rival, 'balanced')
      // Everyone has met; nobody is at war.
      s = {
        ...s,
        relations: {
          ...s.relations,
          [pairKey(s.playerId, tidebound)]: firstRelation(0),
          [pairKey(s.playerId, lithari)]: firstRelation(0),
          [pairKey(tidebound, lithari)]: firstRelation(0),
        },
      }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: SILVER_TONGUES.credits, alloys: SILVER_TONGUES.alloys } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.find((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony))
      return next ? placeColony(s, next, s.playerId, 'terran', 4, ['tradeHub', 'researchLab']) : s
    },
  },
  // The Brood mass on the border: win them over (spies, the Grand Embassy, gifts) without a war.
  noShotsFired: {
    id: 'noShotsFired',
    campaign: 'concord',
    species: 'concord',
    color: 0xfacc15,
    seed: 'campaign-no-shots-fired',
    galaxySize: 'small',
    rivals: 1,
    locks: [],
    options: { diplomacy: true },
    speaker: 'ilenSarou',
    goals: [
      { id: 'watchThem', hint: 'diplomacy', done: (s) => (s.empires[s.playerId].networks[s.empireOrder[1]]?.funding ?? 'none') !== 'none' },
      { id: 'grandEmbassy', hint: 'research', done: (s) => s.empires[s.playerId].techs.includes('grandEmbassy') },
      { id: 'warm', hint: 'diplomacy', done: (s) => attitudeOf(s, s.empireOrder[1], s.playerId).attitude >= NO_SHOTS.warm },
    ],
    // War with the Brood, whoever starts it.
    fail: (s) => relationOf(s, s.playerId, s.empireOrder[1])?.status === 'war',
    setup: (state, names) => {
      const brood = state.empireOrder[1]
      let s = asRival(state, brood, 'brood', names.rival, 'aggressive')
      s = { ...s, relations: { ...s.relations, [pairKey(s.playerId, brood)]: firstRelation(0) } }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: NO_SHOTS.credits, alloys: NO_SHOTS.alloys, techs: [...NO_SHOTS.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'terran', 5, ['tradeHub', 'researchLab', 'researchLab'])
      // The swarm on our border: next to one of our colonies, on the way to the Brood.
      const fromBrood = hopDistances(s.systems, s.empires[brood].homeSystemId)
      const border = [...hopDistances(s.systems, home)]
        .filter(([id, d]) => d === 2 && !s.systems[id].planetIds.some((p) => s.planets[p].colony))
        .sort(([a], [b]) => fromBrood.get(a)! - fromBrood.get(b)! || a.localeCompare(b))[0]?.[0]
      return border ? placeFleet(s, brood, border, 'frigate', NO_SHOTS.swarm[s.options.difficulty]) : s
    },
  },
  // Envoys between two empires at war: trade with both, and the Concord's mediation makes the peace.
  envoys: {
    id: 'envoys',
    campaign: 'concord',
    species: 'concord',
    color: 0xfacc15,
    seed: 'campaign-envoys',
    galaxySize: 'small',
    rivals: 2,
    locks: [],
    options: { diplomacy: true },
    speaker: 'ilenSarou',
    goals: [
      { id: 'tradeLithari', hint: 'diplomacy', done: (s) => !!relationOf(s, s.playerId, s.empireOrder[1])?.trade },
      { id: 'tradeTidebound', hint: 'diplomacy', done: (s) => !!relationOf(s, s.playerId, s.empireOrder[2])?.trade },
      { id: 'peaceBetween', done: (s) => relationOf(s, s.empireOrder[1], s.empireOrder[2])?.status === 'peace' },
    ],
    // At war with either of them.
    fail: (s) => [s.empireOrder[1], s.empireOrder[2]].some((id) => relationOf(s, s.playerId, id)?.status === 'war'),
    update: (state) => {
      let s = state
      const [, lithari, tidebound] = s.empireOrder
      // Mediation: while trading with both sides of the war, the Concord talks them round.
      const mediating = !!relationOf(s, s.playerId, lithari)?.trade && !!relationOf(s, s.playerId, tidebound)?.trade && relationOf(s, lithari, tidebound)?.status === 'war'
      const since = s.campaign?.refs?.talks
      if (mediating && !since) s = logEvent(withRef(s, 'talks', String(s.tick)), s.playerId, { key: 'log.talksBegin', params: { empire: lithari, other: tidebound } })
      else if (!mediating && since) s = withoutRef(s, 'talks')
      else if (mediating && since && s.tick - Number(since) >= ENVOYS.talkDays * TICKS_PER_DAY) s = makePeace(s, lithari, tidebound)
      // The Choirhall's first machines, raiding us.
      ENVOYS.machines.forEach((day, i) => {
        if (dayOfTick(s.tick) < day || s.campaign?.refs?.[`machines${i}`]) return
        s = withRef(sendRaid(withSentinels(s), s.playerId, ENVOYS.machineShips[s.options.difficulty], SENTINEL_ID), `machines${i}`, 'sent')
      })
      return s
    },
    setup: (state, names) => {
      const [, lithari, tidebound] = state.empireOrder
      let s = asRival(state, lithari, 'lithari', names.rival, 'balanced')
      s = asRival(s, tidebound, 'tidebound', names.other ?? names.rival, 'peaceful')
      s = {
        ...s,
        relations: {
          ...s.relations,
          [pairKey(s.playerId, lithari)]: firstRelation(0),
          [pairKey(s.playerId, tidebound)]: firstRelation(0),
          // At war with each other, over the old archive.
          [pairKey(lithari, tidebound)]: { ...firstRelation(0), status: 'war' },
        },
      }
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: ENVOYS.credits, alloys: ENVOYS.alloys, techs: [...ENVOYS.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'terran', 5, ['tradeHub', 'researchLab', 'defenseBattery'])
      s = placeFleet(s, s.playerId, home, 'frigate', ENVOYS.frigates)
      const [destroyers, s1] = newShips(s, Array(ENVOYS.destroyers).fill('destroyer'), s.playerId)
      return addFleet(s1, s.playerId, home, destroyers)[1]
    },
  },
  // The machines spread from the core: hold the line with three allies, and build the Deep-Space Array.
  gatheringStorm: {
    id: 'gatheringStorm',
    campaign: 'concord',
    species: 'concord',
    color: 0xfacc15,
    seed: 'campaign-gathering-storm',
    galaxySize: 'medium',
    rivals: 3,
    locks: [],
    options: { diplomacy: true, megaprojects: true },
    speaker: 'ilenSarou',
    goals: [
      { id: 'startArray', hint: 'start-deepSpaceArray', done: (s) => s.megaprojects.some((m) => m.project === 'deepSpaceArray' && siteOwner(s, m) === s.playerId) },
      { id: 'finishArray', done: (s) => s.megaprojects.some((m) => m.project === 'deepSpaceArray' && m.finishedAt !== null && siteOwner(s, m) === s.playerId) },
    ],
    fail: (s) => besiegedFor(s, SIEGE_GRACE_DAYS),
    update: (state) => {
      let s = noteSieges(state)
      // Each wave strikes us, and one ally in turn.
      const allies = s.empireOrder.slice(1).filter((id) => s.empires[id].eliminatedAt === null)
      STORM.waves.forEach((day, i) => {
        if (dayOfTick(s.tick) < day || s.campaign?.refs?.[`wave${i}`]) return
        const ships = STORM.waveShips[s.options.difficulty]
        s = sendRaid(withSentinels(s), s.playerId, ships, SENTINEL_ID)
        if (allies.length > 0) s = sendRaid(s, allies[i % allies.length], ships, SENTINEL_ID)
        s = withRef(s, `wave${i}`, 'sent')
      })
      return s
    },
    setup: (state, names) => {
      const [, brood, tidebound, lithari] = state.empireOrder
      let s = asRival(state, brood, 'brood', names.rival, 'aggressive')
      s = asRival(s, tidebound, 'tidebound', names.other ?? names.rival, 'peaceful')
      s = asRival(s, lithari, 'lithari', names.third ?? names.rival, 'balanced')
      // Allies: a treaty and a long truce between every pair of us.
      const everyone = [s.playerId, brood, tidebound, lithari]
      const relations = { ...s.relations }
      for (const a of everyone) for (const b of everyone) if (a < b) relations[pairKey(a, b)] = { ...firstRelation(0), treaty: true, truceUntil: STORM.truceDays * TICKS_PER_DAY }
      s = { ...s, relations }
      // The allies pay into the Array: the Concord holds the purse.
      const player = s.empires[s.playerId]
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: STORM.credits, alloys: STORM.alloys, techs: [...STORM.techs] } } }
      const home = s.empires[s.playerId].homeSystemId
      const free = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of free.slice(0, 2)) s = placeColony(s, id, s.playerId, 'terran', 7, ['researchLab', 'researchLab', 'researchLab', 'tradeHub', 'defenseBattery'])
      for (const [type, count] of Object.entries(STORM.fleet) as [ShipType, number][]) {
        const [ships, s1] = newShips(s, Array(count).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home, ships)[1]
      }
      return s
    },
  },
  // The finale: hold the tide with every ally, build the Lance that breaks the Choirhall's shield,
  // take the Choirhall from under the Cantor's Throne, and choose what becomes of the minds inside.
  quieting: {
    id: 'quieting',
    campaign: 'concord',
    species: 'concord',
    color: 0xfacc15,
    seed: 'campaign-quieting',
    galaxySize: 'large',
    rivals: 5,
    locks: [],
    options: { diplomacy: true, megaprojects: true },
    speaker: 'ilenSarou',
    beats: ['act2', 'act3'],
    choice: ['silence', 'wake'],
    goals: [
      { id: 'holdTide', until: QUIETING.tideUntil, done: (s) => dayOfTick(s.tick) >= QUIETING.tideUntil },
      { id: 'buildLance', hint: 'research', done: (s) => s.megaprojects.some((m) => m.project === 'orbitalLances' && m.finishedAt !== null && siteOwner(s, m) === s.playerId) },
      { id: 'takeChoirhall', hint: 'fleet-bombard', done: (s) => s.planets[s.campaign!.refs!.choirhall as PlanetId].colony?.owner === s.playerId },
    ],
    fail: (s) => besiegedFor(s, SIEGE_GRACE_DAYS),
    refs: (s) => ({ choirhall: coloniesOf(s, s.empireOrder[5])[0].id, choirhallSystem: s.empires[s.empireOrder[5]].homeSystemId }),
    targets: (refs) => (refs.choirhallSystem ? [{ systemId: refs.choirhallSystem as SystemId }] : []),
    update: (state) => {
      let s = noteSieges(state)
      const goal = s.campaign!.goal
      // The acts change with a story beat; the Lance's completion breaks the Choirhall's shield.
      if (goal >= 1 && !s.campaign?.refs?.act2) return toBeat(withRef(s, 'act2', 'told'), 'act2')
      if (goal >= 2 && !s.campaign?.refs?.act3) {
        const hall = s.empireOrder[5]
        s = {
          ...s,
          megaprojects: s.megaprojects.filter((m) => m.project !== 'aegis'),
          lostMegaprojects: [...s.lostMegaprojects, 'aegis'],
          empires: { ...s.empires, [hall]: { ...s.empires[hall], machines: s.empires[hall].machines.filter((m) => m !== 'aegis') } },
        }
        s = logEvent(s, s.playerId, { key: 'log.shieldBroken', params: { planet: s.campaign!.refs!.choirhall } }, s.campaign!.refs!.choirhallSystem as SystemId)
        return toBeat(withRef(s, 'act3', 'told'), 'act3')
      }
      // The tide: the machines strike us and every ally, again and again, heavier as time goes on.
      const allies = s.empireOrder.slice(1, 5).filter((id) => s.empires[id].eliminatedAt === null)
      for (let i = 0; i * QUIETING.waveEvery <= dayOfTick(s.tick); i++) {
        if (i === 0 || s.campaign?.refs?.[`wave${i}`]) continue
        const ships = QUIETING.waveShips[s.options.difficulty].slice(0, 3 + Math.min(i, QUIETING.waveShips[s.options.difficulty].length - 3))
        s = sendRaid(withSentinels(s), s.playerId, ships, SENTINEL_ID)
        s = sendRaid(s, allies[i % allies.length], ships, SENTINEL_ID)
        s = withRef(s, `wave${i}`, 'sent')
      }
      return s
    },
    setup: (state, names) => {
      const [, brood, tidebound, lithari, choir, hall] = state.empireOrder
      let s = asRival(state, brood, 'brood', names.rival, 'aggressive')
      s = asRival(s, tidebound, 'tidebound', names.other ?? names.rival, 'peaceful')
      s = asRival(s, lithari, 'lithari', names.third ?? names.rival, 'balanced')
      s = asRival(s, choir, 'choir', names.fourth ?? names.rival, 'balanced')
      s = asRival(s, hall, 'choir', names.fifth ?? names.rival, 'aggressive', true)
      // The concord: a treaty between every pair of allies; the Choirhall at war with the Concord, unknown to the rest.
      const allies = [s.playerId, brood, tidebound, lithari, choir]
      const relations = { ...s.relations }
      for (const a of allies) for (const b of allies) if (a < b) relations[pairKey(a, b)] = { ...firstRelation(0), treaty: true, truceUntil: QUIETING.truceDays * TICKS_PER_DAY }
      relations[pairKey(s.playerId, hall)] = { ...firstRelation(0), status: 'war' }
      s = { ...s, relations }
      // The Choirhall: full of sleeping minds, its guns many, the Aegis over it, the Cantor's Throne in its sky.
      const fortress = coloniesOf(s, hall)[0]
      const free = fortress.surface.flatMap((t, i) => (!t.building && t.terrain !== 'rough' ? [i] : [])).slice(0, QUIETING.batteries)
      s = { ...s, planets: { ...s.planets, [fortress.id]: { ...fortress, surface: fortress.surface.map((t, i) => (free.includes(i) ? { ...t, building: 'defenseBattery' as const } : t)) } } }
      const aegis = { project: 'aegis' as const, planetId: fortress.id, progress: MEGAPROJECTS.aegis.cost, startedAt: 0, finishedAt: 0, paid: { credits: 0, alloys: 0 } }
      s = { ...s, megaprojects: [...s.megaprojects, aegis], empires: { ...s.empires, [hall]: { ...s.empires[hall], machines: ['aegis'] } } }
      const built = s.planets[fortress.id]
      const peopled = { ...built, colony: { ...built.colony!, population: colonyReport(s, built).housing } }
      s = { ...s, planets: { ...s.planets, [fortress.id]: peopled } }
      s = { ...s, planets: { ...s.planets, [fortress.id]: { ...peopled, colony: { ...peopled.colony, defense: maxDefense(s, peopled) } } } }
      s = addSentinels(s, fortress.systemId, QUIETING.throne[s.options.difficulty])
      // The Concord: the treasury for the Lance, the techs to build it and the ships to use it.
      const player = s.empires[s.playerId]
      const knowledge = { ...player.knowledge, [fortress.systemId]: 'explored' as const }
      s = { ...s, empires: { ...s.empires, [s.playerId]: { ...player, credits: QUIETING.credits, alloys: QUIETING.alloys, techs: [...QUIETING.techs], knowledge } } }
      const home = s.empires[s.playerId].homeSystemId
      const next = s.systems[home].neighbours.filter((id) => !s.systems[id].planetIds.some((p) => s.planets[p].colony)).sort()
      for (const id of next.slice(0, 3)) s = placeColony(s, id, s.playerId, 'terran', 8, ['researchLab', 'researchLab', 'researchLab', 'tradeHub', 'mine', 'shipyard'])
      for (const [type, count] of Object.entries(QUIETING.fleet) as [ShipType, number][]) {
        const [ships, s1] = newShips(s, Array(count).fill(type), s.playerId)
        s = addFleet(s1, s.playerId, home, ships)[1]
      }
      return s
    },
  },
}
