// Where each tech sits in the research panel's tree (and the dev gallery's): a row per branch, and a
// column per step down its chain of prerequisites, so a branch opened by another one's tech (the
// shipbuilding branch after Hardened Hulls) starts a column to the right of it.
import { TECHS, type TechBranch } from '../../game/data/techs'
import type { TechId } from '../../game/types'

/** The branches' rows, top to bottom: the military ones together, since they link to each other, with
 * Superweapons above Shipbuilding so no lines cross (Hardened Hulls' line to Destroyer Design passes
 * Superweapons' row before its first tech). */
export const TREE_ROWS: readonly TechBranch[] = ['economy', 'expansion', 'military', 'superweapons', 'shipbuilding']

export interface TreeNode {
  tech: TechId
  row: number
  col: number
}

/** A line from a tech to one that needs it. */
export interface TreeEdge {
  from: TechId
  to: TechId
}

export interface TreeLayout {
  nodes: TreeNode[]
  edges: TreeEdge[]
  columns: number
}

/** How many prerequisites stand before a tech. */
function depth(tech: TechId): number {
  const needs = TECHS[tech].requires
  return needs ? depth(needs) + 1 : 0
}

export function techTreeLayout(rows: readonly { id: string; techs: readonly TechId[] }[]): TreeLayout {
  const nodes = rows.flatMap(({ techs }, row) => techs.map((tech) => ({ tech, row, col: depth(tech) })))
  const shown = new Set(nodes.map((n) => n.tech))
  const edges = nodes.flatMap(({ tech }) => {
    const from = TECHS[tech].requires
    return from && shown.has(from) ? [{ from, to: tech }] : []
  })
  return { nodes, edges, columns: Math.max(0, ...nodes.map((n) => n.col + 1)) }
}
