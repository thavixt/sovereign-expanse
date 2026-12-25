import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, parseSettings } from '../settings'

describe('the battle speed setting', () => {
  it('is 1× at first, and keeps 1× or 2× (one for fleet and ground battles alike)', () => {
    expect(DEFAULT_SETTINGS.battleSpeed).toBe(1)
    expect(parseSettings(JSON.stringify({ battleSpeed: 2 })).battleSpeed).toBe(2)
    expect(parseSettings(JSON.stringify({ battleSpeed: 4 })).battleSpeed).toBe(1)
    expect(parseSettings(JSON.stringify({ battleSpeed: '2' })).battleSpeed).toBe(1)
  })
})
