import { describe, expect, it } from 'vitest'
import { createGame } from '../game/galaxy/setup'
import { Camera } from '../render/camera'
import { minimapToWorld, minimapTransform } from '../render/minimap'
import { DEFAULT_SETTINGS, parseSettings } from '../settings'

const game = createGame({ seed: 'minimap', galaxySize: 'medium', rivals: 2, difficulty: 'normal', empireName: 'Mappers', empireColor: 0x38bdf8 })

describe('minimap', () => {
  it('fits every star inside the minimap and maps points back to the galaxy', () => {
    const t = minimapTransform(game, 224, 160)
    for (const s of Object.values(game.systems)) {
      const x = (s.x - t.originX) * t.scale + t.offsetX
      const y = (s.y - t.originY) * t.scale + t.offsetY
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(224)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(160)
      const back = minimapToWorld(t, x, y)
      expect(back.x).toBeCloseTo(s.x)
      expect(back.y).toBeCloseTo(s.y)
    }
  })

  it('centres the camera on a point', () => {
    const camera = new Camera()
    camera.bounds = { minX: 0, minY: 0, maxX: 1000, maxY: 1000 }
    camera.target = { x: 5, y: 5 }
    camera.centerOn(400, 300)
    expect(camera).toMatchObject({ x: 400, y: 300, target: null })
    camera.centerOn(5000, -5000) // kept near the stars, as when dragging
    expect(camera.x).toBeLessThan(5000)
    expect(camera.y).toBeGreaterThan(-5000)
  })

  it('is shown by default, and the choice is remembered', () => {
    expect(DEFAULT_SETTINGS.minimap).toBe(true)
    expect(parseSettings(JSON.stringify({ minimap: false })).minimap).toBe(false)
    expect(parseSettings(JSON.stringify({ minimap: 'no' })).minimap).toBe(true)
  })
})
