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

/** Map units a freighter covers per second of game time at 1× (a lane is ~100–200). */
export const FREIGHTER_SPEED = 30
/** Map units of route per freighter (each route has at least one, at most MAX_FREIGHTERS). */
const ROUTE_PER_FREIGHTER = 220
const MAX_FREIGHTERS = 4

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

/** How many freighters fly a route: one per ROUTE_PER_FREIGHTER of it, 1 to MAX_FREIGHTERS. */
export const freighterCount = (r: TrafficRoute): number => Math.max(1, Math.min(MAX_FREIGHTERS, Math.round(r.length / ROUTE_PER_FREIGHTER)))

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
 * Where a route's freighters are at `time` (seconds of game time): spread evenly, every other one flying
 * the other way, each turning back at the ends.
 */
export function freighterPositions(r: TrafficRoute, time: number): { x: number; y: number }[] {
  const n = freighterCount(r)
  const positions: { x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    // Phase along a round trip (0–2): there in 0–1, back in 1–2.
    const phase = (((time * FREIGHTER_SPEED) / r.length + (2 * i) / n) % 2 + 2) % 2
    const share = phase <= 1 ? phase : 2 - phase
    positions.push(pointAlong(r, i % 2 === 0 ? share : 1 - share))
  }
  return positions
}

/** The player's colonies building a ship (a Shipyard with something in its queue): a craft circles each. */
export function shipyardsAtWork(game: GameState, me: EmpireId): PlanetId[] {
  return Object.values(game.planets)
    .filter((p) => p.colony?.owner === me && p.colony.shipQueue.length > 0 && p.surface.some((t) => t.building === 'shipyard'))
    .map((p) => p.id)
}
