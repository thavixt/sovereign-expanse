import { describe, expect, it } from 'vitest'
import { compositionKey, fleetComposition, fleetIconLayout, triangleRows } from '../render/fleetIcon'
import { SHIP_TYPES, type ShipType } from '../game/types'
import { SHIP_SIZE } from '../tactical/shipShapes'
import { isStationary } from '../game/data/ships'

const ships = (...types: ShipType[]) => types.map((type) => ({ type }))
const layout = (...types: ShipType[]) => fleetIconLayout(fleetComposition(ships(...types)))

describe('fleet icons', () => {
  it('show each ship type once, however many of it the fleet has', () => {
    expect(layout('frigate').ships).toHaveLength(1)
    expect(layout('frigate', 'frigate', 'frigate', 'frigate').ships).toHaveLength(1)
    expect(layout('frigate', 'frigate', 'battleship', 'scout', 'scout').ships.map((s) => s.type).sort()).toEqual(['battleship', 'frigate', 'scout'])
    // How many doesn't change the picture.
    expect(compositionKey(fleetComposition(ships('frigate', 'frigate', 'cruiser')))).toBe(compositionKey(fleetComposition(ships('frigate', 'cruiser', 'cruiser'))))
  })

  it('fill a triangle of rows of 1, 2, 3 and 4 from its tip', () => {
    expect([1, 2, 3, 4, 6, 7, 10].map(triangleRows)).toEqual([[1], [2], [1, 2], [1, 2, 1], [1, 2, 3], [1, 2, 3, 1], [1, 2, 3, 4]])
    // Every type that flies (space bases never leave their planet, so they are never in an icon).
    const all = fleetIconLayout(fleetComposition(ships(...SHIP_TYPES.filter((type) => !isStationary(type)))))
    expect(all.ships).toHaveLength(11)
    // Rows one behind the other, each a slot wider than the one ahead: a triangle pointing where it heads (+x). With
    // every one of the 11 types aboard, the eleventh starts a fifth row.
    const rows = [...new Set(all.ships.map((s) => s.x))].sort((a, b) => b - a)
    expect(rows).toHaveLength(5)
    const counts = rows.map((x) => all.ships.filter((s) => s.x === x).length)
    expect(counts).toEqual([1, 2, 3, 4, 1])
    const spans = rows.slice(0, 4).map((x) => {
      const ys = all.ships.filter((s) => s.x === x).map((s) => s.y)
      return Math.max(...ys) - Math.min(...ys)
    })
    for (let i = 1; i < spans.length; i++) expect(spans[i]).toBeGreaterThan(spans[i - 1])
    // Each row centred across the heading.
    for (const x of rows) {
      const ys = all.ships.filter((s) => s.x === x).map((s) => s.y)
      expect(ys.reduce((a, b) => a + b, 0)).toBeCloseTo(0)
    }
  })

  it('put two ships side by side, as the second row', () => {
    const two = layout('frigate', 'cruiser')
    expect(two.ships[0].x).toBe(two.ships[1].x)
    expect(two.ships[0].y).toBeCloseTo(-two.ships[1].y)
    expect(two.ships[0].y).not.toBe(two.ships[1].y)
  })

  it('put the lightest ship at the tip and the heavier ones towards the back', () => {
    const icon = layout('battleship', 'scout', 'cruiser')
    const tip = icon.ships.reduce((a, b) => (b.x > a.x ? b : a))
    expect(tip.type).toBe('scout')
    const back = icon.ships.filter((s) => s.x < tip.x).map((s) => s.type).sort()
    expect(back).toEqual(['battleship', 'cruiser'])
    // Heavier ships are drawn a little bigger.
    const size = (type: ShipType) => icon.ships.find((s) => s.type === type)!.size
    expect(size('battleship')).toBeGreaterThan(size('scout'))
    expect(SHIP_SIZE.battleship).toBeGreaterThan(SHIP_SIZE.scout)
  })

  it('grow with the kinds of ship, and keep every ship inside its extent', () => {
    const one = layout('frigate')
    const three = layout('frigate', 'destroyer', 'cruiser')
    const all = fleetIconLayout(fleetComposition(ships(...SHIP_TYPES)))
    expect(three.length).toBeGreaterThan(one.length)
    expect(all.width).toBeGreaterThan(three.width)
    for (const icon of [one, three, all]) {
      for (const ship of icon.ships) {
        expect(Math.abs(ship.y)).toBeLessThanOrEqual(icon.width / 2 + 1e-9)
        expect(Math.abs(ship.x)).toBeLessThanOrEqual(icon.length / 2 + 1e-9)
      }
    }
  })
})
