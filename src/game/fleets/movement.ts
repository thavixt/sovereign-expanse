// Fleet movement along hyperlanes. Speeds are in lanes per day, so every lane takes the
// same time whatever its drawn length; routes minimise the number of lanes.
//
// Free flight (GameOptions.freeFlight, FREE_FLIGHT): a fleet may also fly straight to a charted system with no lane to it,
// up to a range, as one hop of the route. Such a hop takes `slowdown` × its length in median lanes as long as a lane
// would (hopLength); everything else (battles along the way, sight from both ends, interception) treats it like a lane.
import { shipSpeed } from '../economy/modifiers'
import { hopDistances } from '../galaxy/graph'
import { FREE_FLIGHT, SPACE_TERRAIN } from '../data/galaxy'
import { knowledgeOf } from '../galaxy/visibility'
import { TICKS_PER_DAY } from '../data/time'
import { atWar } from '../diplomacy/relations'
import { fleetAttack, logEvent, withFleet } from '../state'
import type { Empire, EmpireId, Fleet, FleetId, GameState, StarSystem, SystemId } from '../types'

/** The galaxy's median lane length (map units), cached by its systems (they never change during a game). */
const medianLanes = new WeakMap<object, number>()
export function medianLaneLength(systems: Readonly<Record<SystemId, StarSystem>>): number {
  let median = medianLanes.get(systems)
  if (median === undefined) {
    const lengths: number[] = []
    for (const s of Object.values(systems)) for (const n of s.neighbours) if (s.id < n) lengths.push(Math.hypot(s.x - systems[n].x, s.y - systems[n].y))
    lengths.sort((a, b) => a - b)
    median = lengths.length > 0 ? lengths[Math.floor(lengths.length / 2)] : 100
    medianLanes.set(systems, median)
  }
  return median
}

/** How much longer a hop into or out of a system takes for what fills it (SPACE_TERRAIN): 1 in open space. */
const terrainSlowdown = (system: StarSystem): number =>
  system.terrain === 'nebula' ? SPACE_TERRAIN.nebulaSlowdown : system.terrain === 'asteroids' ? SPACE_TERRAIN.asteroidSlowdown : 1

/**
 * How long a hop from `a` to `b` takes, in lanes: 1 along a lane; free flight, `slowdown` × its length in median lanes;
 * either way longer into or out of a nebula or an asteroid field (the slower end's slowdown).
 */
export function hopLength(systems: Readonly<Record<SystemId, StarSystem>>, a: SystemId, b: SystemId): number {
  const slowdown = Math.max(terrainSlowdown(systems[a]), terrainSlowdown(systems[b]))
  if (systems[a].neighbours.includes(b)) return slowdown
  const distance = Math.hypot(systems[a].x - systems[b].x, systems[a].y - systems[b].y)
  return (slowdown * FREE_FLIGHT.slowdown * distance) / medianLaneLength(systems)
}

/** Whether a fleet of `empire` may fly straight from `a` to `b` (free flight): no lane between them, both charted, within range. */
export function canJump(state: Pick<GameState, 'systems' | 'options'>, empire: Empire, a: SystemId, b: SystemId): boolean {
  if (!state.options.freeFlight || a === b || state.systems[a].neighbours.includes(b)) return false
  if (knowledgeOf(empire, a) === 'unknown' || knowledgeOf(empire, b) === 'unknown') return false
  const distance = Math.hypot(state.systems[a].x - state.systems[b].x, state.systems[a].y - state.systems[b].y)
  return distance <= FREE_FLIGHT.range * medianLaneLength(state.systems)
}

/**
 * The fastest route for `empire`'s fleets (with free flight: lanes and straight flights mixed, by time), as findPath
 * returns it. Without free flight, findPath itself.
 */
export function findRoute(state: Pick<GameState, 'systems' | 'options'>, empire: Empire, from: SystemId, to: SystemId): SystemId[] | null {
  // Fewest lanes, unless hops differ in time (free flight, or nebulae and asteroid fields): then the quickest route.
  if (!state.options.freeFlight && !state.options.spaceTerrain) return findPath(state.systems, from, to)
  if (from === to) return []
  const { systems } = state
  if (!systems[from] || !systems[to]) return null
  // Charted systems a fleet may jump between (the endpoints of any flight off the lanes).
  const charted = (Object.keys(systems) as SystemId[]).filter((id) => knowledgeOf(empire, id) !== 'unknown')
  const g = new Map<SystemId, number>([[from, 0]])
  const cameFrom = new Map<SystemId, SystemId>()
  const open = new Set<SystemId>([from])
  const done = new Set<SystemId>()
  while (open.size > 0) {
    // Dijkstra (the graph is small): the cheapest open system next.
    let current: SystemId | null = null
    let best = Infinity
    for (const id of open) if (g.get(id)! < best) [current, best] = [id, g.get(id)!]
    if (current === to) {
      const path: SystemId[] = []
      for (let at: SystemId = to; at !== from; at = cameFrom.get(at)!) path.unshift(at)
      return path
    }
    open.delete(current!)
    done.add(current!)
    const nexts = [...systems[current!].neighbours, ...charted.filter((id) => canJump(state, empire, current!, id))]
    for (const next of nexts) {
      if (done.has(next)) continue
      // Time, plus a tiny distance term to break ties deterministically.
      const cost = g.get(current!)! + hopLength(systems, current!, next) + Math.hypot(systems[current!].x - systems[next].x, systems[current!].y - systems[next].y) / 1e6
      if (cost < (g.get(next) ?? Infinity)) {
        g.set(next, cost)
        cameFrom.set(next, current!)
        open.add(next)
      }
    }
  }
  return null
}

/** The systems an empire's fleet at `from` could fly straight to (canJump) faster than along the lanes: real shortcuts. */
export function freeFlightShortcuts(state: Pick<GameState, 'systems' | 'options'>, empire: Empire, from: SystemId): SystemId[] {
  if (!state.options.freeFlight) return []
  const byLane = hopDistances(state.systems, from)
  return (Object.keys(state.systems) as SystemId[]).filter((id) => canJump(state, empire, from, id) && hopLength(state.systems, from, id) < (byLane.get(id) ?? Infinity))
}

/** Days a fleet needs to reach the end of its route at its speed (0 when stopped). */
export function routeDays(state: Pick<GameState, 'systems' | 'empires'>, fleet: Fleet): number {
  if (fleet.path.length === 0) return 0
  let lanes = (1 - fleet.progress) * hopLength(state.systems, fleet.systemId, fleet.path[0])
  for (let i = 1; i < fleet.path.length; i++) lanes += hopLength(state.systems, fleet.path[i - 1], fleet.path[i])
  return lanes / fleetSpeed(fleet, state.empires[fleet.owner])
}

/** Lanes per day: the speed of the slowest ship, with its empire's techs. */
export const fleetSpeed = (fleet: Fleet, empire: Pick<Empire, 'techs'>): number => Math.min(...fleet.ships.map((s) => shipSpeed(s.type, empire)))

/**
 * Shortest route by lane count (A*; ties go to the shorter distance on the map).
 * Returns the systems after `from`, ending with `to`; [] if from === to; null if unreachable.
 */
export function findPath(systems: Readonly<Record<SystemId, StarSystem>>, from: SystemId, to: SystemId): SystemId[] | null {
  if (from === to) return []
  if (!systems[from] || !systems[to]) return null
  const goal = systems[to]
  const dist = (a: StarSystem, b: StarSystem) => Math.hypot(a.x - b.x, a.y - b.y)
  // No route can cover more than the longest lane per hop, so this never overestimates.
  let longestLane = 1
  for (const s of Object.values(systems)) for (const n of s.neighbours) longestLane = Math.max(longestLane, dist(s, systems[n]))
  const h = (id: SystemId) => dist(systems[id], goal) / longestLane
  // Cost: lanes, plus a tiny distance term to break ties deterministically.
  const laneCost = (a: SystemId, b: SystemId) => 1 + Math.hypot(systems[a].x - systems[b].x, systems[a].y - systems[b].y) / 1e6
  const g = new Map<SystemId, number>([[from, 0]])
  const cameFrom = new Map<SystemId, SystemId>()
  const open = new Set<SystemId>([from])
  while (open.size > 0) {
    let current: SystemId | null = null
    let best = Infinity
    for (const id of open) {
      const f = g.get(id)! + h(id)
      if (f < best) [current, best] = [id, f]
    }
    if (current === to) {
      const path: SystemId[] = []
      for (let at: SystemId = to; at !== from; at = cameFrom.get(at)!) path.unshift(at)
      return path
    }
    open.delete(current!)
    for (const next of systems[current!].neighbours) {
      const cost = g.get(current!)! + laneCost(current!, next)
      if (cost < (g.get(next) ?? Infinity)) {
        g.set(next, cost)
        cameFrom.set(next, current!)
        open.add(next)
      }
    }
  }
  return null
}

/**
 * The fleet's new position fields for an order to go to `to`, or null if there is no route.
 * A fleet in the middle of a lane first finishes it, unless `to` is where it came from:
 * then it turns around.
 */
export function routeTo(state: GameState, fleet: Fleet, to: SystemId): Pick<Fleet, 'systemId' | 'path' | 'progress'> | null {
  const empire = state.empires[fleet.owner]
  if (fleet.path.length === 0 || fleet.progress === 0) {
    const path = findRoute(state, empire, fleet.systemId, to)
    return path && { systemId: fleet.systemId, path, progress: 0 }
  }
  const next = fleet.path[0]
  if (to === fleet.systemId) return { systemId: next, path: [fleet.systemId], progress: 1 - fleet.progress }
  const rest = findRoute(state, empire, next, to)
  return rest && { systemId: fleet.systemId, path: [next, ...rest], progress: fleet.progress }
}

/**
 * One tick of movement for every fleet.
 *
 * Interception: a fleet passing through a system (not stopping there) is stopped in it when
 * an armed enemy fleet is there: stopped in the system, or reaching it in the same tick.
 * Both then stay, and the daily combat makes them fight, so fleets can't slip past each
 * other at a system. Unarmed fleets stop nobody (a Scout can't blockade a fleet).
 */
export function moveFleets(state: GameState): GameState {
  let s = state
  // Fleets fighting on a lane hold their position until the battle is over.
  const engaged = new Set(state.laneBattles.flatMap((b) => b.lane.fleetIds))
  const moved: Fleet[] = []
  /** Fleets that reached a system this tick and would carry on through it. */
  const passing = new Set<FleetId>()
  /** Fleets that came to a system this tick (to stop or to pass), by system. */
  const reached = new Map<SystemId, Fleet[]>()
  for (const fleet of Object.values(state.fleets)) {
    if (fleet.path.length === 0 || engaged.has(fleet.id)) continue
    let { systemId, progress } = fleet
    const path = [...fleet.path]
    let reachedSystem = false
    if (!state.options.freeFlight) {
      // Lanes only: every hop is one lane (kept exactly as it always was, so these games replay the same).
      progress += fleetSpeed(fleet, state.empires[fleet.owner]) / TICKS_PER_DAY
      while (progress >= 1 && path.length > 0) {
        systemId = path.shift()!
        progress -= 1
        reachedSystem = true
      }
    }
    // This tick's travel, in lanes; a hop of free flight takes longer than one lane (hopLength).
    let budget = state.options.freeFlight ? fleetSpeed(fleet, state.empires[fleet.owner]) / TICKS_PER_DAY : 0
    while (budget > 0 && path.length > 0) {
      const length = hopLength(state.systems, systemId, path[0])
      const left = (1 - progress) * length
      if (budget < left - 1e-12) {
        progress += budget / length
        break
      }
      budget -= left
      systemId = path.shift()!
      progress = 0
      reachedSystem = true
    }
    const next: Fleet = { ...fleet, systemId, path, progress: path.length === 0 ? 0 : progress }
    moved.push(next)
    if (reachedSystem) {
      reached.set(systemId, [...(reached.get(systemId) ?? []), next])
      if (path.length > 0) passing.add(fleet.id)
    }
  }

  // An armed enemy at the system: one stopped there before this tick, or one reaching it now.
  const blockedBy = (fleet: Fleet): EmpireId | null => {
    const there = [
      ...Object.values(state.fleets).filter((f) => f.path.length === 0 && f.systemId === fleet.systemId),
      ...(reached.get(fleet.systemId) ?? []),
    ]
    return there.find((f) => atWar(state, f.owner, fleet.owner) && fleetAttack(f) > 0)?.owner ?? null
  }

  for (const fleet of moved) {
    let next = fleet
    if (passing.has(fleet.id)) {
      const enemy = blockedBy(fleet)
      if (enemy) {
        next = { ...fleet, path: [], progress: 0 }
        s = logEvent(s, fleet.owner, { key: 'log.fleetIntercepted', params: { system: fleet.systemId, empire: enemy } }, fleet.systemId)
        s = logEvent(s, enemy, { key: 'log.fleetBlockaded', params: { system: fleet.systemId, empire: fleet.owner } }, fleet.systemId)
      }
    }
    if (next.path.length === 0) {
      s = logArrival(state, s, next)
      // When it stopped there (a nebula's ambush goes to those already waiting): only with nebulae in the galaxy.
      if (state.options.spaceTerrain) next = { ...next, arrivedAt: state.tick }
    }
    s = withFleet(s, next)
  }
  return s
}

/**
 * Log entries for a fleet that has just stopped in a system: every other empire with a
 * colony there sees it come in. (Its owner gets none: one per arrival was far too many.)
 */
function logArrival(before: GameState, state: GameState, fleet: Fleet): GameState {
  const { systemId } = fleet
  let s = state
  const owners = new Set(before.systems[systemId].planetIds.map((id) => before.planets[id].colony?.owner))
  for (const owner of owners) {
    if (owner && atWar(state, owner, fleet.owner)) s = logEvent(s, owner, { key: 'log.enemyFleetArrived', params: { system: systemId, empire: fleet.owner } }, systemId)
  }
  return s
}
