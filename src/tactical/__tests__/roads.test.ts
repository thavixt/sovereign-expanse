import { describe, expect, it } from 'vitest'
import { generateSurface } from '../../game/galaxy/generate'
import { Rng, seedFromString } from '../../game/rng'
import type { BuildingType, Terrain } from '../../game/types'
import { colonyHeart, roadNetwork } from '../surface/roads'

type Tile = { terrain: Terrain; building: BuildingType | null }

/** A 4 × 4 colony from a picture: '.' plain, 'o' ore, '#' rough; letters are buildings (S Shipyard, M Mine, H dome, L lab). */
function colony(rows: string[]): { side: number; tiles: Tile[] } {
  const KIND: Record<string, BuildingType> = { S: 'shipyard', M: 'mine', H: 'habitatDome', L: 'researchLab' }
  const tiles = rows.join('').split('').map((c) => ({ terrain: (c === '#' ? 'rough' : c === 'o' ? 'ore' : 'plain') as Terrain, building: KIND[c] ?? null }))
  return { side: rows.length, tiles }
}

/** The tiles a network's roads reach. */
const reached = (segments: [number, number][]) => new Set(segments.flat())

describe('colony roads', () => {
  it('start at the Shipyard, else the building nearest the middle', () => {
    expect(colonyHeart(4, colony(['H...', '....', '..S.', '....']).tiles)).toBe(10)
    expect(colonyHeart(4, colony(['H...', '....', '.L..', '....']).tiles)).toBe(9)
    expect(roadNetwork(4, colony(['....', '....', '....', '....']).tiles)).toBeNull()
  })

  it('reach every building, as one tree of side-by-side steps', () => {
    const { side, tiles } = colony(['H..M', '.#..', 'S.#.', '..L.'])
    const network = roadNetwork(side, tiles)!
    const buildings = tiles.map((t, i) => (t.building ? i : -1)).filter((i) => i >= 0)
    for (const b of buildings) expect(reached(network.segments).has(b)).toBe(true)
    // A tree: one fewer segment than the tiles it joins, and every segment between neighbours.
    expect(network.segments.length).toBe(reached(network.segments).size - 1)
    for (const [a, b] of network.segments) expect(b - a === 1 ? Math.floor(a / side) === Math.floor(b / side) : b - a === side).toBe(true)
  })

  it('go round rocks when they can, and through them only when there is no other way', () => {
    // The Mine is reachable round the rocks: the road avoids them.
    const open = colony(['S#M.', '.#..', '....', '....'])
    const around = roadNetwork(open.side, open.tiles)!
    expect([...reached(around.segments)].some((i) => open.tiles[i].terrain === 'rough')).toBe(false)
    // Walled in: the road has to cross.
    const walled = colony(['S#M.', '##..', '....', '....'])
    const through = roadNetwork(walled.side, walled.tiles)!
    expect(reached(through.segments).has(2)).toBe(true)
  })

  it('are always the same for the same colony', () => {
    const surface = generateSurface(new Rng(seedFromString('roads')), 'terran', 'large').map((t, i) => ({ terrain: t.terrain, building: (i % 5 === 0 && t.terrain !== 'rough' ? 'habitatDome' : null) as BuildingType | null }))
    expect(roadNetwork(6, surface)).toEqual(roadNetwork(6, surface))
  })
})
