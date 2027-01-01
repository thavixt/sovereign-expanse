// createGame(options): a new galaxy with the player (or several humans: options.players) and rival empires on their homeworlds.
import {
  DEFAULT_EMPIRE_COLOR,
  EMPIRE_COLORS,
  HOMEWORLD_BUILDINGS,
  HOMEWORLD_MIN_PLAIN,
  HOMEWORLD_POPULATION,
  MAX_RIVALS_BY_SIZE,
  MIN_RIVALS,
  RICH_START,
  START_ALLOYS,
  START_CREDITS,
  START_SHIPS,
} from '../data/empires'
import { BASE_DEFENSE } from '../data/combat'
import { generateGalaxy, generateSurface, type Galaxy } from './generate'
import { generateName } from './names'
import { hopDistances } from './graph'
import { Rng, seedFromString } from '../rng'
import { NEW_WORLD_ODDS } from '../data/planets'
import { SPACE_TERRAIN } from '../data/galaxy'
import { TECHS } from '../data/techs'
import { ATOMIC_BOMBS } from '../data/ships'
import { TEMPERAMENTS } from '../data/diplomacy'
import { SPECIES, SPECIES_IDS, type SpeciesId } from '../data/species'
import { emptyMemory } from '../ai/memory'
import { addFleet, newShips } from '../state'
import { EMPIRE_TITLES, type Empire, type EmpireId, type GameOptions, type GameState, type HumanSeat, type Planet, type PlanetType, type SpaceTerrain, type StarSystem, type SystemId, type Tile } from '../types'
import { updateVisibility } from './visibility'

export const empireId = (index: number) => `e${index}` as EmpireId

/** How many random starting systems pickHomeSystems tries before keeping the best spread. */
const HOME_PLACEMENT_TRIES = 12

/**
 * `count` systems spread as far apart as possible: greedy farthest-point picks by lane
 * hops (ties broken by straight-line distance), from several random starts.
 */
export function pickHomeSystems(rng: Rng, galaxy: Galaxy, count: number): SystemId[] {
  const ids = Object.keys(galaxy.systems) as SystemId[]
  const hops = new Map(ids.map((id) => [id, hopDistances(galaxy.systems, id)]))
  const euclid = (a: SystemId, b: SystemId) =>
    Math.hypot(galaxy.systems[a].x - galaxy.systems[b].x, galaxy.systems[a].y - galaxy.systems[b].y)
  // Score of a candidate: its closest chosen system, by hops then by distance.
  const spread = (id: SystemId, chosen: SystemId[]) => ({
    hops: Math.min(...chosen.map((c) => hops.get(id)!.get(c)!)),
    dist: Math.min(...chosen.map((c) => euclid(id, c))),
  })
  const better = (a: { hops: number; dist: number }, b: { hops: number; dist: number }) =>
    a.hops > b.hops || (a.hops === b.hops && a.dist > b.dist)

  let best: { homes: SystemId[]; score: { hops: number; dist: number } } | null = null
  for (let attempt = 0; attempt < HOME_PLACEMENT_TRIES; attempt++) {
    const homes = [rng.pick(ids)]
    while (homes.length < count) {
      let pick: SystemId | null = null
      let pickScore = { hops: -1, dist: -1 }
      for (const id of ids) {
        if (homes.includes(id)) continue
        const score = spread(id, homes)
        if (better(score, pickScore)) [pick, pickScore] = [id, score]
      }
      homes.push(pick!)
    }
    const score = homes.reduce(
      (min, id, i) => {
        const s = spread(id, homes.filter((_, j) => j !== i))
        return better(min, s) ? s : min
      },
      { hops: Infinity, dist: Infinity },
    )
    if (!best || better(score, best.score)) best = { homes, score }
  }
  return best!.homes
}

/** A medium surface (terran, or the species' own type) with room to grow and the homeworld buildings already placed. */
export function homeworldSurface(rng: Rng, type: Exclude<PlanetType, 'gas'> = 'terran', large = false): Tile[] {
  let surface = generateSurface(rng, type, 'medium', large)
  const count = (s: Tile[], t: Tile['terrain']) => s.filter((tile) => tile.terrain === t).length
  for (let i = 0; i < 50 && (count(surface, 'plain') < HOMEWORLD_MIN_PLAIN || count(surface, 'ore') < 1); i++) {
    surface = generateSurface(rng, type, 'medium', large)
  }
  if (count(surface, 'ore') < 1) surface[0] = { terrain: 'ore', building: null, builtAt: 0 }

  const tiles = surface.map((t) => ({ ...t }))
  const free = (terrain: Tile['terrain']) =>
    rng.shuffle(tiles.map((t, i) => (t.terrain === terrain && !t.building ? i : -1)).filter((i) => i >= 0))
  for (const building of HOMEWORLD_BUILDINGS) {
    const index = (building === 'mine' ? free('ore') : [])[0] ?? free('plain')[0] ?? free('ore')[0]
    if (index !== undefined) tiles[index].building = building
  }
  return tiles
}

/** How unlike two colours look (the "redmean" weighting of RGB distance: cheap, and close to how eyes judge it). */
export function colorDistance(a: number, b: number): number {
  const [r1, g1, b1] = [(a >> 16) & 255, (a >> 8) & 255, a & 255]
  const [r2, g2, b2] = [(b >> 16) & 255, (b >> 8) & 255, b & 255]
  const mean = (r1 + r2) / 2
  const [dr, dg, db] = [r1 - r2, g1 - g2, b1 - b2]
  return Math.sqrt((2 + mean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - mean) / 256) * db * db)
}

/**
 * `count` colours from `candidates` (in their order), each in turn the one whose nearest colour among those taken so
 * far (`taken` and the ones already picked) is farthest from it: so rivals never get two similar shades (orange and
 * tan) while more distinct ones are free. Ties go to the earlier candidate.
 */
export function distinctColors(candidates: readonly number[], taken: readonly number[], count: number): number[] {
  const free = [...candidates]
  const used = [...taken]
  const picked: number[] = []
  while (picked.length < count && free.length > 0) {
    let best = 0
    let bestGap = -1
    free.forEach((color, i) => {
      const gap = used.length === 0 ? Infinity : Math.min(...used.map((other) => colorDistance(color, other)))
      if (gap > bestGap) [best, bestGap] = [i, gap]
    })
    const [color] = free.splice(best, 1)
    picked.push(color)
    used.push(color)
  }
  return picked
}

const isColor = (color: number) => (EMPIRE_COLORS as readonly number[]).includes(color)
const isSpecies = (species: SpeciesId | undefined): species is SpeciesId => !!species && (SPECIES_IDS as readonly string[]).includes(species)

/**
 * Several humans (`players`): at most the galaxy's empires, each with a colour of its own (a taken or
 * unknown one gives way to the first free one). The first seat gives the player's name, colour and species.
 */
function normalizePlayers(options: GameOptions): HumanSeat[] | undefined {
  if (!options.players) return undefined
  const taken = new Set<number>()
  return options.players.slice(0, MAX_RIVALS_BY_SIZE[options.galaxySize] + 1).map((seat) => {
    const color = isColor(seat.color) && !taken.has(seat.color) ? seat.color : EMPIRE_COLORS.find((c) => !taken.has(c))!
    taken.add(color)
    return { name: seat.name.trim(), color, ...(isSpecies(seat.species) ? { species: seat.species } : {}) }
  })
}

export function normalizeOptions(options: GameOptions): GameOptions {
  const players = normalizePlayers(options)
  const first = players?.[0]
  const base = first ? { ...options, empireName: first.name, empireColor: first.color, species: first.species } : options
  const humans = players?.length ?? 1
  // With several humans the galaxy may hold no AI at all.
  const minRivals = humans > 1 ? 0 : MIN_RIVALS
  return {
    ...base,
    rivals: Math.max(minRivals, Math.min(MAX_RIVALS_BY_SIZE[options.galaxySize] + 1 - humans, Math.round(options.rivals))),
    empireName: base.empireName.trim(),
    randomEvents: options.randomEvents !== false,
    empireColor: isColor(base.empireColor) ? base.empireColor : DEFAULT_EMPIRE_COLOR,
    species: isSpecies(base.species) ? base.species : undefined,
    ...(players ? { players } : {}),
  }
}

/**
 * Every empire's species, the humans' first (as they chose): none without the option. Rivals (and a human
 * who chose none) draw from a stream of their own (so the galaxy is the same either way), each a species not
 * taken yet while any is left.
 */
function speciesFor(options: GameOptions, count: number): (SpeciesId | undefined)[] {
  if (!options.species) return Array.from({ length: count }, () => undefined)
  const humans = options.players?.map((p) => p.species) ?? [options.species]
  const rng = new Rng(seedFromString(`${options.seed}:species`))
  const others = rng.shuffle(SPECIES_IDS.filter((id) => !humans.includes(id)))
  const pool = [...others, ...rng.shuffle(SPECIES_IDS)]
  let next = 0
  return Array.from({ length: count }, (_, i) => (i < humans.length ? humans[i] : undefined) ?? pool[next++ % pool.length])
}

/**
 * With `newWorlds`: some livable planets outside the home systems become volcanic, toxic, verdant or crystal
 * (NEW_WORLD_ODDS), with a new surface to match, drawn from a stream of their own so the rest of the galaxy (and
 * every game without the option, missions included) is as before. Changes `planets` in place.
 */
function mixInNewWorlds(planets: Record<string, Planet>, seed: string, largeSurfaces = false): void {
  const rng = new Rng(seedFromString(`${seed}:worlds`))
  for (const id of Object.keys(planets).sort()) {
    const planet = planets[id]
    if (planet.colony || planet.type === 'gas') continue
    let roll = rng.next()
    for (const [type, odds] of Object.entries(NEW_WORLD_ODDS) as [keyof typeof NEW_WORLD_ODDS, number][]) {
      roll -= odds
      if (roll < 0) {
        planets[id] = { ...planet, type, surface: generateSurface(rng, type, planet.size, largeSurfaces) }
        break
      }
    }
  }
}

/**
 * With `spaceTerrain`: nebulae in clumps and single asteroid fields (SPACE_TERRAIN), never in a home system, drawn from a
 * stream of their own so the rest of the galaxy (and every game without the option, missions included) is as before.
 */
function mixInSpaceTerrain(systems: Record<SystemId, StarSystem>, homes: ReadonlySet<SystemId>, seed: string): Record<SystemId, StarSystem> {
  const rng = new Rng(seedFromString(`${seed}:terrain`))
  const terrain = new Map<SystemId, SpaceTerrain>()
  const free = () => (Object.keys(systems).sort() as SystemId[]).filter((id) => !homes.has(id) && !terrain.has(id))
  const outside = Object.keys(systems).length - homes.size
  const nebulae = Math.round(outside * SPACE_TERRAIN.nebulaShare)
  while (terrain.size < nebulae && free().length > 0) {
    const first = rng.pick(free())
    terrain.set(first, 'nebula')
    for (const next of systems[first].neighbours) {
      if (terrain.size >= nebulae) break
      if (!homes.has(next) && !terrain.has(next) && rng.chance(SPACE_TERRAIN.nebulaSpread)) terrain.set(next, 'nebula')
    }
  }
  const asteroids = Math.round(outside * SPACE_TERRAIN.asteroidShare)
  for (let i = 0; i < asteroids && free().length > 0; i++) terrain.set(rng.pick(free()), 'asteroids')
  return Object.fromEntries(Object.entries(systems).map(([id, s]) => [id, terrain.has(id as SystemId) ? { ...s, terrain: terrain.get(id as SystemId) } : s])) as Record<SystemId, StarSystem>
}

/**
 * With `allResearch` (a dev switch): the empire has every tech it could research (the whole tree, and its own species'
 * pair, not another's), and the atomic bombs that finishing the Atomic Bomb research would give.
 */
function withAllResearch(empire: Empire): Empire {
  // Every tech it could research, upgrades included; repeatables are never done, so they stay at level 0.
  const techs = (Object.keys(TECHS) as (keyof typeof TECHS)[]).filter((id) => !TECHS[id].repeatable && (!TECHS[id].species || TECHS[id].species === empire.species))
  return { ...empire, techs, researching: null, researchQueue: [], atomicBombs: ATOMIC_BOMBS }
}

export function createGame(rawOptions: GameOptions): GameState {
  const options = normalizeOptions(rawOptions)
  const rng = new Rng(seedFromString(options.seed))
  const galaxy = generateGalaxy(rng, options.galaxySize, options.largeSurfaces)
  // The humans' seats (one, the player, unless `players` lists several), then the AI empires.
  const seats: HumanSeat[] = options.players ?? [{ name: options.empireName, color: options.empireColor }]
  const humans = seats.length
  const empireCount = options.rivals + humans
  const homes = pickHomeSystems(rng, galaxy, empireCount)

  const planets = { ...galaxy.planets }
  const usedNames = new Set(Object.values(galaxy.systems).map((s) => s.name))
  const titles = rng.shuffle(EMPIRE_TITLES)
  // Rivals' colours: each the free one most unlike every colour taken so far (the shuffle only breaks ties).
  const rivalColors = distinctColors(rng.shuffle(EMPIRE_COLORS.filter((c) => !seats.some((seat) => seat.color === c))), seats.map((seat) => seat.color), options.rivals)
  // Rivals' temperaments from a stream of their own, so the rest of the galaxy is as before.
  const temperaments = new Rng(seedFromString(`${options.seed}:temperament`))
  const empires: Record<EmpireId, Empire> = {}
  const empireOrder: EmpireId[] = []
  const species = speciesFor(options, empireCount)

  homes.forEach((homeSystemId, i) => {
    const id = empireId(i)
    const isPlayer = i < humans
    const own = species[i]
    let name = isPlayer ? seats[i].name : ''
    while (!name || (!isPlayer && usedNames.has(name))) name = generateName(rng, own)
    usedNames.add(name)
    const difficulty = isPlayer ? undefined : options.aiDifficulties?.[i - humans]
    empires[id] = {
      id,
      name,
      title: isPlayer && seats[i].name ? null : titles[i % titles.length],
      color: isPlayer ? seats[i].color : rivalColors[i - humans],
      isPlayer,
      pirate: false,
      temperament: isPlayer ? 'balanced' : own ? temperaments.weighted(SPECIES[own].temperaments) : temperaments.pick(TEMPERAMENTS),
      ...(own ? { species: own } : {}),
      ...(difficulty ? { difficulty } : {}),
      homeSystemId,
      credits: START_CREDITS,
      alloys: START_ALLOYS,
      techs: [],
      researching: null,
      researchProgress: {},
      researchQueue: [],
      bankrupt: false,
      shipsBuilt: 0,
      shipsLost: 0,
      superweaponsBuilt: {},
      atomicBombs: 0,
      eliminatedAt: null,
      knowledge: {},
      networks: {},
      counterIntel: 'none',
      alertUntil: null,
      machines: [],
      megaprojectFocus: true,
    }
    empireOrder.push(id)

    // The homeworld replaces the planet nearest the middle orbit.
    const system = galaxy.systems[homeSystemId]
    const pid = system.planetIds[Math.floor((system.planetIds.length - 1) / 2)]
    const homeworld: Planet = {
      ...planets[pid],
      type: own ? SPECIES[own].homeworld : 'terran',
      size: 'medium',
      surface: homeworldSurface(rng, own ? SPECIES[own].homeworld : 'terran', options.largeSurfaces),
      colony: { owner: id, population: HOMEWORLD_POPULATION, construction: [], shipQueue: [], repeatShip: null, rallyPoint: null, defense: BASE_DEFENSE, unrest: 0, agitatedUntil: null },
    }
    planets[pid] = homeworld
  })
  if (options.newWorlds) mixInNewWorlds(planets, options.seed, options.largeSurfaces)
  const systems = options.spaceTerrain ? mixInSpaceTerrain(galaxy.systems, new Set(homes), options.seed) : galaxy.systems
  if (options.allResearch) for (const id of empireOrder) if (empires[id].isPlayer) empires[id] = withAllResearch(empires[id])
  // (A dev switch) rich from the start.
  if (options.richStart) for (const id of empireOrder) if (empires[id].isPlayer) empires[id] = { ...empires[id], ...RICH_START }

  let state: GameState = {
    options,
    rng: rng.state,
    tick: 0,
    nextId: 1,
    systems,
    planets,
    lanes: galaxy.lanes,
    empires,
    fleets: {},
    empireOrder,
    playerId: empireOrder[0],
    log: [],
    battles: {},
    battleReports: [],
    outcome: null,
    pendingBattles: [],
    pendingInvasions: [],
    laneBattles: [],
    offers: [],
    pirates: {},
    rememberedOrders: {},
    relations: {},
    proposals: [],
    megaprojects: [],
    lostMegaprojects: [],
    ai: Object.fromEntries(empireOrder.filter((id) => !empires[id].isPlayer).map((id) => [id, emptyMemory()])),
  }
  for (const id of empireOrder) {
    if (START_SHIPS.length === 0) break
    const [ships, withShips] = newShips(state, START_SHIPS, id)
    state = addFleet(withShips, id, empires[id].homeSystemId, ships)[1]
  }
  return updateVisibility(state)
}
