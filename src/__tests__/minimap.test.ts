import { describe, expect, it } from 'vitest'
import { createGame } from '../game/galaxy/setup'
import { Camera } from '../render/camera'
import { minimapToWorld, minimapTransform, territoryGrid, viewOutline } from '../render/minimap'
import { planeSize, projectToScreen } from '../render/view'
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

  it('colours the territory round colonised systems in sight, each point the nearest one’s, within reach', () => {
    const me = game.playerId
    const t = minimapTransform(game, 224, 160)
    const home = game.systems[game.empires[me].homeSystemId]
    const cellAt = (x: number, y: number, cell: number, cols: number) => Math.floor(y / cell) * cols + Math.floor(x / cell)
    // Only what the player sees: its own homeworld.
    const mine = territoryGrid(game, me, false, 224, 160)
    expect(mine.seeds.map((seed) => seed.owner)).toEqual([me])
    const hx = (home.x - t.originX) * t.scale + t.offsetX
    const hy = (home.y - t.originY) * t.scale + t.offsetY
    expect(mine.owner[cellAt(hx, hy, mine.cell, mine.cols)]).toBe(0)
    // Far from it (the opposite corner of the minimap), no one's.
    expect(mine.owner[cellAt(224 - hx, 160 - hy, mine.cell, mine.cols)]).toBe(-1)
    // With the whole map revealed, every empire's homeworld has its own territory.
    const all = territoryGrid(game, me, true, 224, 160)
    expect(new Set(all.seeds.map((seed) => seed.owner)).size).toBe(game.empireOrder.length)
  })

  it('outlines exactly what the screen shows, at any tilt and turn', () => {
    const host = { width: 1280, height: 704 }
    // Inside a convex polygon: on the same side of every edge.
    const inside = (p: { x: number; y: number }, poly: { x: number; y: number }[]) => {
      const sides = poly.map((a, i) => {
        const b = poly[(i + 1) % poly.length]
        return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
      })
      return sides.every((side) => side >= 0) || sides.every((side) => side <= 0)
    }
    for (const angle of [{ tilt: 0, rotation: 0 }, { tilt: 35, rotation: 0 }, { tilt: 50, rotation: 70 }, { tilt: 20, rotation: 250 }]) {
      const plane = planeSize(host.width, host.height, angle)
      const camera = new Camera()
      Object.assign(camera, { x: 0, y: 0, zoom: 1.5, width: plane.width, height: plane.height })
      const outline = viewOutline({ camera, view: { angle, host } })
      for (let i = 0; i < 200; i++) {
        const world = { x: ((i * 37) % 200) * 8 - 800, y: ((i * 53) % 200) * 6 - 600 }
        const canvas = camera.worldToScreen(world.x, world.y)
        const seen = projectToScreen(canvas.x, canvas.y, angle, plane, host)
        const onScreen = seen.x > 1 && seen.y > 1 && seen.x < host.width - 1 && seen.y < host.height - 1
        const offScreen = seen.x < -1 || seen.y < -1 || seen.x > host.width + 1 || seen.y > host.height + 1
        if (onScreen) expect(inside(world, outline)).toBe(true)
        if (offScreen) expect(inside(world, outline)).toBe(false)
      }
    }
  })
})
