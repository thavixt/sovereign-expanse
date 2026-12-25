// The colony's roads on the ground battle's battlefield (stage 2 of docs/GROUND.md), only for show: they change no
// rule. A tree from the colony's heart (its Shipyard, else its most central building) to every building, each branch the
// cheapest path over the tile grid: rough tiles are crossed only when there is no way around. Pure and deterministic,
// so a colony always has the same roads.

import type { BuildingType, Terrain } from '../../game/types'

/** What crossing a tile costs a road: rocks only when there is no way round. */
const COST: Record<Terrain, number> = { plain: 1, ore: 1.3, rough: 8 }

export interface RoadNetwork {
  /** The tile the roads start from. */
  heart: number
  /** Road segments, each between two side-by-side tiles (by index, the smaller first), in a fixed order. */
  segments: [number, number][]
}

/** The colony's heart: its Shipyard, else the building nearest the grid's middle; null without buildings. */
export function colonyHeart(side: number, tiles: readonly { building: BuildingType | null }[]): number | null {
  const shipyard = tiles.findIndex((t) => t.building === 'shipyard')
  if (shipyard >= 0) return shipyard
  const middle = (side - 1) / 2
  let best: number | null = null
  let bestDist = Infinity
  tiles.forEach((t, i) => {
    if (!t.building) return
    const d = Math.hypot((i % side) - middle, Math.floor(i / side) - middle)
    if (d < bestDist) [best, bestDist] = [i, d]
  })
  return best
}

/** The colony's roads: the cheapest path from its heart to every building, merged into one tree. */
export function roadNetwork(side: number, tiles: readonly { terrain: Terrain; building: BuildingType | null }[]): RoadNetwork | null {
  const heart = colonyHeart(side, tiles)
  if (heart === null) return null
  // Dijkstra from the heart over the grid (neighbours in a fixed order, so ties always go the same way).
  const cost = new Array<number>(tiles.length).fill(Infinity)
  const from = new Array<number>(tiles.length).fill(-1)
  const done = new Array<boolean>(tiles.length).fill(false)
  cost[heart] = 0
  for (;;) {
    let current = -1
    for (let i = 0; i < tiles.length; i++) if (!done[i] && cost[i] < Infinity && (current < 0 || cost[i] < cost[current])) current = i
    if (current < 0) break
    done[current] = true
    const x = current % side
    const y = Math.floor(current / side)
    const next = [y > 0 ? current - side : -1, x < side - 1 ? current + 1 : -1, y < side - 1 ? current + side : -1, x > 0 ? current - 1 : -1]
    for (const n of next) {
      if (n < 0 || done[n]) continue
      const c = cost[current] + COST[tiles[n].terrain]
      if (c < cost[n]) [cost[n], from[n]] = [c, current]
    }
  }
  const segments = new Set<string>()
  tiles.forEach((t, i) => {
    if (!t.building) return
    for (let at = i; at !== heart && from[at] >= 0; at = from[at]) {
      const a = Math.min(at, from[at])
      const b = Math.max(at, from[at])
      segments.add(`${a},${b}`)
    }
  })
  return {
    heart,
    segments: [...segments].map((k) => k.split(',').map(Number) as [number, number]).sort((p, q) => p[0] - q[0] || p[1] - q[1]),
  }
}
