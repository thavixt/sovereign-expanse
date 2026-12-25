// Traffic on the galaxy map: freighters flying the lanes between the player's colonies and to the empires it
// trades with, and a craft circling each colony building ships. Purely for show: nothing here is in the game
// state, and it moves only while time runs. Only charted space carries traffic (uncharted systems stay hidden).

import type { SystemKnowledge } from '../game/galaxy/visibility'
import { findPath } from '../game/fleets/movement'
import { relationOf } from '../game/diplomacy/relations'
import type { EmpireId, GameState, PlanetId, SystemId } from '../game/types'

export interface TrafficRoute {
  /** The systems it passes through, in order (map units). */
  points: { x: number; y: number }[]
  /** Its length (map units). */
  length: number
  /** Between the player's own colonies, or to a trade partner. */
  kind: 'home' | 'trade'
}

/** Map units a freighter covers per second of game time at 1× (a lane is ~100–200); each route's are a little faster or slower. */
export const FREIGHTER_SPEED = 15
/**
 * Each route has a few freighter slots, each flying trips end to end, one after another. Every trip happens with its
 * slot's chance, in a direction of its own, so a route mostly carries one freighter, now and then two or three, either
 * way, and sometimes none for a while.
 */
const SLOT_CHANCES = [0.8, 0.3, 0.12]

/** A number in [0, 1) from a few integers, the same every time. */
function hash(a: number, b: number, c: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
  return v - Math.floor(v)
}

/** The route between two systems over charted space, or null if there is none (or it would cross uncharted space). */
function route(game: GameState, from: SystemId, to: SystemId, kind: TrafficRoute['kind'], knowledge: (id: SystemId) => SystemKnowledge): TrafficRoute | null {
  if (from === to) return null
  const path = findPath(game.systems, from, to)
  if (!path) return null
  const ids = [from, ...path]
  if (ids.some((id) => knowledge(id) === 'unknown')) return null
  const points = ids.map((id) => ({ x: game.systems[id].x, y: game.systems[id].y }))
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  return { points, length, kind }
}

/**
 * The routes freighters fly for `me`: each colonised system to the nearest other one (by route length, each
 * pair once), and for every trade agreement, from the colony of ours nearest to the partner's nearest colony
 * in sight. Routes over uncharted space are left out.
 */
export function trafficRoutes(game: GameState, me: EmpireId, knowledge: (id: SystemId) => SystemKnowledge): TrafficRoute[] {
  const routes: TrafficRoute[] = []
  const ownSystems = [...new Set(Object.values(game.planets).filter((p) => p.colony?.owner === me).map((p) => p.systemId))]
  const paired = new Set<string>()
  for (const from of ownSystems) {
    let best: TrafficRoute | null = null
    let bestTo: SystemId | null = null
    for (const to of ownSystems) {
      const candidate = to === from ? null : route(game, from, to, 'home', knowledge)
      if (candidate && (!best || candidate.length < best.length)) [best, bestTo] = [candidate, to]
    }
    const key = bestTo && (from < bestTo ? `${from}|${bestTo}` : `${bestTo}|${from}`)
    if (best && key && !paired.has(key)) {
      paired.add(key)
      routes.push(best)
    }
  }
  if (ownSystems.length === 0) return routes
  for (const partner of Object.keys(game.empires) as EmpireId[]) {
    if (partner === me || !relationOf(game, me, partner)?.trade) continue
    const theirs = [...new Set(Object.values(game.planets).filter((p) => p.colony?.owner === partner && knowledge(p.systemId) === 'visible').map((p) => p.systemId))]
    let best: TrafficRoute | null = null
    for (const from of ownSystems) {
      for (const to of theirs) {
        const candidate = route(game, from, to, 'trade', knowledge)
        if (candidate && (!best || candidate.length < best.length)) best = candidate
      }
    }
    if (best) routes.push(best)
  }
  return routes
}


/** The point a share (0–1) of the way along a route. */
export function pointAlong(r: TrafficRoute, share: number): { x: number; y: number } {
  let left = Math.max(0, Math.min(1, share)) * r.length
  for (let i = 1; i < r.points.length; i++) {
    const [a, b] = [r.points[i - 1], r.points[i]]
    const leg = Math.hypot(b.x - a.x, b.y - a.y)
    if (left <= leg || i === r.points.length - 1) {
      const k = leg > 0 ? Math.min(1, left / leg) : 0
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
    }
    left -= leg
  }
  return r.points[0]
}

/**
 * Where a route's freighters are at `time` (seconds of game time): each slot (SLOT_CHANCES) on its current trip, if
 * that trip happens, in its direction. Worked out from the time alone, so nothing is stored and they stand still
 * while time does.
 */
export function freighterPositions(r: TrafficRoute, time: number): { x: number; y: number }[] {
  if (r.length <= 0) return []
  // Each route its own pattern, from where it starts.
  const salt = Math.round(r.points[0].x * 7 + r.points[0].y * 13 + r.length)
  const positions: { x: number; y: number }[] = []
  SLOT_CHANCES.forEach((chance, slot) => {
    const speed = FREIGHTER_SPEED * (0.8 + 0.4 * hash(salt, slot, 1))
    const trips = (time * speed) / r.length + hash(salt, slot, 2)
    const trip = Math.floor(trips)
    if (hash(salt + trip, slot, 3) >= chance) return
    const share = trips - trip
    positions.push(pointAlong(r, hash(salt + trip, slot, 4) < 0.5 ? share : 1 - share))
  })
  return positions
}

/** The player's colonies building a ship (a Shipyard with something in its queue): a craft circles each. */
export function shipyardsAtWork(game: GameState, me: EmpireId): PlanetId[] {
  return Object.values(game.planets)
    .filter((p) => p.colony?.owner === me && p.colony.shipQueue.length > 0 && p.surface.some((t) => t.building === 'shipyard'))
    .map((p) => p.id)
}
