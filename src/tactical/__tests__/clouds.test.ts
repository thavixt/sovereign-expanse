import { describe, expect, it } from 'vitest'
import { CLOUD_TEXELS, cloudField, seedOf, windOf } from '../surface/clouds'

const mean = (f: Float32Array) => f.reduce((a, b) => a + b, 0) / f.length

describe('clouds over a surface', () => {
  it('are the same every time for a planet, and different for another', () => {
    expect(cloudField(seedOf('p1'), 'terran')).toEqual(cloudField(seedOf('p1'), 'terran'))
    expect(cloudField(seedOf('p1'), 'terran')).not.toEqual(cloudField(seedOf('p2'), 'terran'))
  })

  it('tile seamlessly: the last column and row run on into the first', () => {
    const f = cloudField(seedOf('seam'), 'ocean')
    const n = CLOUD_TEXELS
    let jump = 0
    let inner = 0
    for (let i = 0; i < n; i++) {
      jump = Math.max(jump, Math.abs(f[i * n + n - 1] - f[i * n]), Math.abs(f[(n - 1) * n + i] - f[i]))
      inner = Math.max(inner, Math.abs(f[i * n + 1] - f[i * n]))
    }
    // Across the seam no bigger step than between any two neighbours inside.
    expect(jump).toBeLessThanOrEqual(inner + 0.05)
  })

  it('cover more of the sky where the air is thick, none over a gas giant, and stay subtle', () => {
    const seed = seedOf('air')
    expect(mean(cloudField(seed, 'ocean'))).toBeGreaterThan(mean(cloudField(seed, 'barren')))
    expect(mean(cloudField(seed, 'gas'))).toBe(0)
    // Clear sky somewhere, even on the cloudiest world.
    expect(Math.min(...cloudField(seed, 'ocean'))).toBe(0)
  })

  it('drift each planet its own way', () => {
    const w = windOf(seedOf('wind'))
    expect(Math.hypot(w.x, w.y)).toBeCloseTo(1)
  })
})
