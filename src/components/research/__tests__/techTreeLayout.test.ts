import { describe, expect, it } from 'vitest'
import { REPEATABLE_TECHS, TECH_TREE } from '../../../game/data/techs'
import { techTreeLayout, TREE_ROWS } from '../techTreeLayout'

// As the research panel shows them: each branch but the superweapons ending with its repeatable.
const rows = TREE_ROWS.map((branch) => ({ id: branch, techs: branch === 'superweapons' ? TECH_TREE[branch] : [...TECH_TREE[branch], REPEATABLE_TECHS[branch].id] }))

describe('techTreeLayout', () => {
  const layout = techTreeLayout(rows)
  const col = (tech: string) => layout.nodes.find((n) => n.tech === tech)?.col

  it('places each tech one column after the tech it needs', () => {
    expect(col('hardenedHulls')).toBe(0)
    expect(col('destroyerDesign')).toBe(1)
    expect(col('suicideBomber')).toBe(2)
    expect(col('planetaryShields')).toBe(1)
    expect(col('fieldRepairs')).toBe(3)
    expect(col('battleshipDesign')).toBe(3)
  })

  it('is at most five columns wide, repeatables included, so the panel needs no scrollbar', () => {
    expect(layout.columns).toBe(5)
  })

  it('gives a fork a lane of its own beside its branch’s main line (below it for Military), never two techs one place', () => {
    const military = layout.bands.find((b) => b.id === 'military')!
    expect(military.lanes).toBe(2)
    const row = (tech: string) => layout.nodes.find((n) => n.tech === tech)!.row
    expect(row('hardenedHulls')).toBe(military.row)
    expect(row('planetaryShields')).toBe(military.row + 1)
    expect(row('compositeArmor')).toBe(military.row + 1)
    expect(row('defenseTurrets')).toBe(military.row + 1)
    expect(row('plasmaWeapons')).toBe(military.row)
    const shipbuilding = layout.bands.find((b) => b.id === 'shipbuilding')!
    expect(row('destroyerDesign')).toBe(shipbuilding.row)
    expect(row('battleshipDesign')).toBe(shipbuilding.row)
    expect(row('fleetLogistics')).toBe(shipbuilding.row + 1)
    expect(row('orbitalPlatforms')).toBe(shipbuilding.row + 1)
    const places = layout.nodes.map((n) => n.row * 100 + n.col)
    expect(new Set(places).size).toBe(places.length)
  })

  it('links each tech to the one it needs, across branches too', () => {
    expect(layout.edges).toContainEqual({ from: 'hardenedHulls', to: 'destroyerDesign' })
    expect(layout.edges).toContainEqual({ from: 'targetingComputers', to: 'suicideBomber' })
    expect(layout.edges).toContainEqual({ from: 'efficientMining', to: 'orbitalTrade' })
    // A second requirement gets its line too.
    expect(layout.edges).toContainEqual({ from: 'compositeArmor', to: 'battleshipDesign' })
    expect(layout.edges).toContainEqual({ from: 'cruiserDesign', to: 'battleshipDesign' })
  })

  it('draws no lines across each other', () => {
    // A line between rows runs in the gap after its source's column; it crosses a line of a row it
    // passes over when that row has a line in the same gap.
    const at = new Map(layout.nodes.map((n) => [n.tech, n]))
    for (const edge of layout.edges) {
      const a = at.get(edge.from)!
      const b = at.get(edge.to)!
      const [top, bottom] = [Math.min(a.row, b.row), Math.max(a.row, b.row)]
      const crossed = layout.edges.filter((other) => {
        const c = at.get(other.from)!
        const d = at.get(other.to)!
        return c.row === d.row && c.row > top && c.row < bottom && c.col === a.col
      })
      expect(crossed, `${edge.from} → ${edge.to}`).toEqual([])
    }
  })

  it('keeps the rows in the order given', () => {
    expect(layout.nodes.find((n) => n.tech === 'efficientMining')?.row).toBe(0)
    const bandOf = (id: string) => layout.bands.find((b) => b.id === id)!
    expect(layout.bands.map((b) => b.id)).toEqual(TREE_ROWS)
    expect(layout.nodes.find((n) => n.tech === 'atomicBomb')?.row).toBe(bandOf('superweapons').row)
    // Each band starts where the one above it ends.
    layout.bands.slice(1).forEach((b, i) => expect(b.row).toBe(layout.bands[i].row + layout.bands[i].lanes))
  })

  it('adds a species row with its own link, and no links to techs left out', () => {
    expect(layout.edges.some((e) => e.to === 'bioShips')).toBe(false)
    const withSpecies = techTreeLayout([...rows, { id: 'species', techs: ['spawningPools', 'bioShips'] }])
    expect(withSpecies.edges).toContainEqual({ from: 'spawningPools', to: 'bioShips' })
    expect(withSpecies.nodes.find((n) => n.tech === 'bioShips')).toEqual({ tech: 'bioShips', row: layout.rows, col: 1 })
  })
})
