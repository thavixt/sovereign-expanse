import { describe, expect, it } from 'vitest'
import { LARGE_SURFACE_SIDE, PLANET_SIZE_SIDE } from '../data/planets'
import { deserializeGame, serializeGame } from '../save'
import { homeworld, newGame } from './helpers'

const sides = (s: ReturnType<typeof newGame>) =>
  Object.values(s.planets)
    .filter((p) => p.surface.length > 0)
    .map((p) => ({ size: p.size, side: Math.sqrt(p.surface.length) }))

describe('large surfaces', () => {
  it('about double every planet surface in a game with the option', () => {
    const s = newGame({ largeSurfaces: true })
    for (const { size, side } of sides(s)) expect(side).toBe(LARGE_SURFACE_SIDE[size])
    expect(homeworld(s).surface).toHaveLength(LARGE_SURFACE_SIDE.medium ** 2)
    expect(homeworld(s).surface.filter((t) => t.building).length).toBeGreaterThan(0)
  })

  it('leave games without it on the classic sizes', () => {
    for (const { size, side } of sides(newGame())) expect(side).toBe(PLANET_SIZE_SIDE[size])
  })

  it('load from a save, as do classic surfaces', () => {
    const large = newGame({ largeSurfaces: true })
    expect(deserializeGame(serializeGame(large))).not.toBeNull()
    expect(deserializeGame(serializeGame(newGame()))).not.toBeNull()
  })
})
