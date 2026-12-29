// Where each tech sits in the research panel's tree (and the dev gallery's): a band per branch, and a
// column per step down its chain of prerequisites, so a branch opened by another one's tech (the
// shipbuilding branch after Hardened Hulls) starts a column to the right of it. Where a branch forks (two
// techs needing the same one), the fork gets a lane of its own in the branch's band, above its main line (below
// it for Military and Shipbuilding).
import { TECHS, type TechBranch } from '../../game/data/techs'
import type { TechId } from '../../game/types'

/** The branches' bands, top to bottom: the military ones together, since they link to each other, Military between
 * Superweapons (opened by Targeting Computers) and Shipbuilding (opened by Hardened Hulls, and Battleship Design needing
 * Composite Armor), so every line between branches joins neighbouring bands and none crosses another. */
export const TREE_ROWS: readonly TechBranch[] = ['economy', 'expansion', 'superweapons', 'military', 'shipbuilding']

/**
 * Bands whose forks go below their main line rather than above it: Military's armour fork leads down to Shipbuilding, whose
 * main line (to Battleship Design, which needs that armour) then sits right under it.
 */
const FORKS_BELOW: readonly string[] = ['military', 'shipbuilding']

export interface TreeNode {
  tech: TechId
  /** Its line on screen, top to bottom (a branch's band takes one line per lane). */
  row: number
  col: number
}

/** A line from a tech to one that needs it. */
export interface TreeEdge {
  from: TechId
  to: TechId
}

/** A branch's band: its first line and how many lines it takes. */
export interface TreeBand {
  id: string
  row: number
  lanes: number
}

export interface TreeLayout {
  nodes: TreeNode[]
  edges: TreeEdge[]
  bands: TreeBand[]
  columns: number
  /** Lines in all. */
  rows: number
}

/** How many prerequisites stand before a tech. */
function depth(tech: TechId): number {
  const needs = TECHS[tech].requires
  return needs ? depth(needs) + 1 : 0
}

export function techTreeLayout(rows: readonly { id: string; techs: readonly TechId[] }[]): TreeLayout {
  const nodes: TreeNode[] = []
  const bands: TreeBand[] = []
  let line = 0
  for (const { id, techs } of rows) {
    // Lanes in the order given: each tech on its prerequisite's lane if that place is free, else the first free one.
    const lane = new Map<TechId, number>()
    const taken = new Set<string>()
    for (const tech of techs) {
      const col = depth(tech)
      const parent = TECHS[tech].requires
      let l = parent !== null && lane.has(parent) ? lane.get(parent)! : 0
      if (taken.has(`${col}:${l}`)) {
        l = 0
        while (taken.has(`${col}:${l}`)) l++
      }
      lane.set(tech, l)
      taken.add(`${col}:${l}`)
    }
    const count = Math.max(0, ...lane.values()) + 1
    // The main line (lane 0) at the bottom of the band, forks above it (or at the top, forks below).
    const below = FORKS_BELOW.includes(id)
    for (const tech of techs) nodes.push({ tech, row: line + (below ? lane.get(tech)! : count - 1 - lane.get(tech)!), col: depth(tech) })
    bands.push({ id, row: line, lanes: count })
    line += count
  }
  const shown = new Set(nodes.map((n) => n.tech))
  // A line from each tech it needs: its prerequisite, and a second one from another branch (alsoRequires).
  const edges = nodes.flatMap(({ tech }) =>
    [TECHS[tech].requires, TECHS[tech].alsoRequires].filter((from): from is TechId => !!from && shown.has(from)).map((from) => ({ from, to: tech })),
  )
  return { nodes, edges, bands, columns: Math.max(0, ...nodes.map((n) => n.col + 1)), rows: line }
}
