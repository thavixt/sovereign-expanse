import { describe, expect, it } from 'vitest'
import { clampView, DEFAULT_VIEW, planeSize, TILT_RANGE } from '../render/view'
import { DEFAULT_SETTINGS, parseSettings } from '../settings'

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
})
