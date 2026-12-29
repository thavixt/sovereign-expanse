import { describe, expect, it } from 'vitest'
import { TECH_TREE } from '../../../game/data/techs'
import { techTreeLayout, TREE_ROWS } from '../techTreeLayout'

const rows = TREE_ROWS.map((branch) => ({ id: branch, techs: TECH_TREE[branch] }))

describe('techTreeLayout', () => {
  const layout = techTreeLayout(rows)
  const col = (tech: string) => layout.nodes.find((n) => n.tech === tech)?.col

  it('places each tech one column after the tech it needs', () => {
    expect(col('hardenedHulls')).toBe(0)
    expect(col('destroyerDesign')).toBe(1)
    expect(col('suicideBomber')).toBe(2)
    expect(col('fieldRepairs')).toBe(5)
    expect(col('battleshipDesign')).toBe(6)
    expect(layout.columns).toBe(7)
  })

  it('links each tech to the one it needs, across branches too', () => {
    expect(layout.edges).toContainEqual({ from: 'hardenedHulls', to: 'destroyerDesign' })
    expect(layout.edges).toContainEqual({ from: 'targetingComputers', to: 'suicideBomber' })
    expect(layout.edges).toContainEqual({ from: 'efficientMining', to: 'orbitalTrade' })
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
    expect(layout.nodes.find((n) => n.tech === 'atomicBomb')?.row).toBe(TREE_ROWS.indexOf('superweapons'))
  })

  it('adds a species row with its own link, and no links to techs left out', () => {
    expect(layout.edges.some((e) => e.to === 'bioShips')).toBe(false)
    const withSpecies = techTreeLayout([...rows, { id: 'species', techs: ['spawningPools', 'bioShips'] }])
    expect(withSpecies.edges).toContainEqual({ from: 'spawningPools', to: 'bioShips' })
    expect(withSpecies.nodes.find((n) => n.tech === 'bioShips')).toEqual({ tech: 'bioShips', row: TREE_ROWS.length, col: 1 })
  })
})
