import { describe, expect, it } from 'vitest'
import { clampView, DEFAULT_VIEW, planeSize, projectToScreen, TILT_RANGE, unprojectFromScreen } from '../render/view'
import { DEFAULT_SETTINGS, parseSettings } from '../settings'
import { DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM } from '../render/camera'

describe('the map view', () => {
  it('starts at a 35° tilt, unturned, and is kept with the options', () => {
    expect(DEFAULT_VIEW).toEqual({ tilt: 35, rotation: 0 })
    expect([DEFAULT_SETTINGS.cameraTilt, DEFAULT_SETTINGS.cameraRotation]).toEqual([35, 0])
    expect(parseSettings(JSON.stringify({ cameraTilt: 45, cameraRotation: 90 }))).toMatchObject({ cameraTilt: 45, cameraRotation: 90 })
    expect(parseSettings(JSON.stringify({ cameraTilt: 'x', cameraRotation: 90 })).cameraTilt).toBe(35)
  })

  it('keeps the tilt in range and the rotation within a turn', () => {
    expect(clampView({ tilt: 99, rotation: -30 })).toEqual({ tilt: TILT_RANGE.max, rotation: 330 })
    expect(clampView({ tilt: -5, rotation: 725 })).toEqual({ tilt: TILT_RANGE.min, rotation: 5 })
  })

  it('sizes the plane to fill the screen: flat it is the screen, turned or tilted it is bigger', () => {
    expect(planeSize(1280, 704, { tilt: 0, rotation: 0 })).toEqual({ width: 1280, height: 704 })
    const turned = planeSize(1280, 704, { tilt: 0, rotation: 90 })
    expect(turned.width).toBeGreaterThanOrEqual(704)
    expect(turned.height).toBeGreaterThanOrEqual(1280)
    const tilted = planeSize(1280, 704, { tilt: 35, rotation: 0 })
    expect(tilted.width).toBeGreaterThan(1280)
    expect(tilted.height).toBeGreaterThan(704)
  })

  it('projects a point of the plane where the CSS shows it', () => {
    const host = { width: 1280, height: 704 }
    const flat = { tilt: 0, rotation: 0 }
    // Flat and unturned: the plane is the screen.
    expect(projectToScreen(100, 200, flat, host, host)).toEqual({ x: 100, y: 200, scale: 1 })
    // The plane's middle is always the screen's middle, at depth 1.
    const view = { tilt: 35, rotation: 30 }
    const plane = planeSize(host.width, host.height, view)
    const middle = projectToScreen(plane.width / 2, plane.height / 2, view, plane, host)
    expect(middle.x).toBeCloseTo(640)
    expect(middle.y).toBeCloseTo(352)
    expect(middle.scale).toBeCloseTo(1)
    // Tilted: the far side (up the plane) is smaller and squashed, the near side bigger.
    const tilted = { tilt: 35, rotation: 0 }
    const p = planeSize(host.width, host.height, tilted)
    const far = projectToScreen(p.width / 2, p.height / 2 - 200, tilted, p, host)
    const near = projectToScreen(p.width / 2, p.height / 2 + 200, tilted, p, host)
    expect(far.scale).toBeLessThan(1)
    expect(near.scale).toBeGreaterThan(1)
    expect(352 - far.y).toBeLessThan(200)
    // Turned a quarter, clockwise: a point to the right of the middle appears below it.
    const quarter = { tilt: 0, rotation: 90 }
    const q = planeSize(host.width, host.height, quarter)
    const right = projectToScreen(q.width / 2 + 100, q.height / 2, quarter, q, host)
    expect(right.x).toBeCloseTo(640)
    expect(right.y).toBeCloseTo(452)
  })

  it('finds the point of the plane under a point of the screen (the reverse of the projection)', () => {
    const host = { width: 1280, height: 704 }
    for (const view of [{ tilt: 0, rotation: 0 }, { tilt: 35, rotation: 0 }, { tilt: 50, rotation: 123 }, { tilt: 20, rotation: 300 }]) {
      const plane = planeSize(host.width, host.height, view)
      for (const [px, py] of [[plane.width / 2, plane.height / 2], [plane.width * 0.3, plane.height * 0.4], [plane.width * 0.6, plane.height * 0.7]]) {
        const at = projectToScreen(px, py, view, plane, host)
        const back = unprojectFromScreen(at.x, at.y, view, plane, host)!
        expect(back.x).toBeCloseTo(px, 6)
        expect(back.y).toBeCloseTo(py, 6)
      }
    }
  })

  it('keeps the zoom with the options, within its limits', () => {
    expect(DEFAULT_SETTINGS.cameraZoom).toBe(DEFAULT_ZOOM)
    expect(parseSettings(JSON.stringify({ cameraZoom: 1.7 })).cameraZoom).toBe(1.7)
    expect(parseSettings(JSON.stringify({ cameraZoom: 99 })).cameraZoom).toBe(MAX_ZOOM)
    expect(parseSettings(JSON.stringify({ cameraZoom: 0 })).cameraZoom).toBe(MIN_ZOOM)
    expect(parseSettings(JSON.stringify({ cameraZoom: 'far' })).cameraZoom).toBe(DEFAULT_ZOOM)
  })

  it('sizes the plane just big enough to cover the screen, at any tilt and turn', () => {
    const host = { width: 1280, height: 704 }
    for (const view of [{ tilt: 35, rotation: 0 }, { tilt: 50, rotation: 45 }, { tilt: 10, rotation: 200 }, { tilt: 0, rotation: 30 }]) {
      const plane = planeSize(host.width, host.height, view)
      // Every point of the screen (its corners and edges) lies on the plane.
      for (const [sx, sy] of [[0, 0], [host.width, 0], [host.width, host.height], [0, host.height], [host.width / 2, 0], [0, host.height / 2]]) {
        const p = unprojectFromScreen(sx, sy, view, plane, host)!
        expect(p.x).toBeGreaterThanOrEqual(-1e-6)
        expect(p.y).toBeGreaterThanOrEqual(-1e-6)
        expect(p.x).toBeLessThanOrEqual(plane.width + 1e-6)
        expect(p.y).toBeLessThanOrEqual(plane.height + 1e-6)
      }
    }
    // Tilted 35°, about one and a half screens of pixels (it was over three).
    const tilted = planeSize(host.width, host.height, { tilt: 35, rotation: 0 })
    expect((tilted.width * tilted.height) / (host.width * host.height)).toBeLessThan(2)
  })
})
