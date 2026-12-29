// The Research tab of the dev gallery (scripts/dev-pages.mjs): the whole tech tree as the research
// panel lays it out (src/components/research/techTreeLayout.ts), every species' pair included, with
// each tech's icon, cost, price and effect (a base tech's upgrades on its node, each branch's repeatable at
// its end), then every tech in a table, upgrades included. All read from the game's own data.
import { SPECIES_IDS } from '../../src/game/data/species'
import { REPEAT_COST_GROWTH, REPEATABLE_TECHS, SPECIES_TECHS, TECH_TREE, TECH_UPGRADES, TECHS } from '../../src/game/data/techs'
import type { TechId } from '../../src/game/types'
import { ALLOYS_ICON, CREDITS_ICON, SPECIES_ICON, TECH_ICON } from '../../src/components/icons'
import { researchPrice } from '../../src/game/economy/research'
import { TECH_EFFECT_PARAMS } from '../../src/components/research/techText'
import { techTreeLayout, TREE_ROWS } from '../../src/components/research/techTreeLayout'
import { levelsOf } from '../../src/components/research/techLevels'
import en from '../../src/i18n/en-us.json'

const LABEL_W = 150
const NODE_W = 200
const NODE_H = 112
const COL_GAP = 40
const ROW_GAP = 16
const SVG_NS = 'http://www.w3.org/2000/svg'

/** An i18next-style text with its {{params}} filled in. */
const fill = (text: string, params: Record<string, number | string>) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(params[key] ?? `{{${key}}}`))
/** What starting it costs an empire without bonuses. */
const price = (tech: TechId) => {
  const { credits, alloys } = researchPrice({ techs: [], machines: [], species: undefined }, tech)
  return `${CREDITS_ICON} ${credits} ${ALLOYS_ICON} ${alloys}`
}
const effect = (tech: TechId) => fill(en.techEffect[tech], TECH_EFFECT_PARAMS[tech])
/** Its points: a repeatable's first level, and how each level grows. */
const points = (tech: TechId) => (TECHS[tech].repeatable ? `${TECHS[tech].cost} ×${REPEAT_COST_GROWTH} a level` : String(TECHS[tech].cost))
/** A base tech's upgrades with their points, for its node. */
const upgrades = (tech: TechId) => (TECH_UPGRADES[tech] ?? []).map((u) => `${en.tech[u.id].split(' ').at(-1)} ${u.cost}`).join(' · ')

const ROWS = [
  ...TREE_ROWS.map((branch) => ({
    id: branch,
    title: en.researchBranch[branch],
    techs: branch === 'superweapons' ? TECH_TREE[branch] : [...TECH_TREE[branch], REPEATABLE_TECHS[branch].id],
  })),
  ...SPECIES_IDS.map((species) => ({ id: species, title: `${SPECIES_ICON[species]} ${en.species.name[species]}`, techs: SPECIES_TECHS[species] })),
]

function el<K extends keyof HTMLElementTagNameMap>(tag: K, html = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.innerHTML = html
  if (className) node.className = className
  return node
}

/** The tree as a graph: the same layout as the research panel, with bigger nodes. */
function tree(): HTMLElement {
  const layout = techTreeLayout(ROWS)
  const x = (col: number) => LABEL_W + col * (NODE_W + COL_GAP)
  const y = (row: number) => row * (NODE_H + ROW_GAP)
  const width = x(layout.columns) - COL_GAP
  const height = y(layout.rows) - ROW_GAP
  const place = new Map(layout.nodes.map((n) => [n.tech, n]))

  const box = el('div', '', 'tree')
  box.style.width = `${width}px`
  box.style.height = `${height}px`
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  for (const { from, to } of layout.edges) {
    const a = place.get(from)!
    const b = place.get(to)!
    const [x1, y1, x2, y2] = [x(a.col) + NODE_W, y(a.row) + NODE_H / 2, x(b.col), y(b.row) + NODE_H / 2]
    const mid = (x1 + x2) / 2
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`)
    path.classList.toggle('cross', a.row !== b.row)
    svg.append(path)
  }
  box.append(svg)

  ROWS.forEach((row, i) => {
    const label = el('h3', row.title, 'row-label')
    label.style.top = `${y(layout.bands[i].row)}px`
    label.style.height = `${y(layout.bands[i].lanes) - ROW_GAP}px`
    label.style.width = `${LABEL_W}px`
    box.append(label)
  })
  for (const { tech, row, col } of layout.nodes) {
    const node = el(
      'div',
      `<span class="icon">${TECH_ICON[tech]}</span><span><b>${en.tech[tech]}</b><small>${points(tech)} pts · ${price(tech)}</small>${upgrades(tech) ? `<small>Upgrades: ${upgrades(tech)}</small>` : ''}<em>${effect(tech)}</em></span>`,
      'node',
    )
    node.title = tech
    Object.assign(node.style, { left: `${x(col)}px`, top: `${y(row)}px`, width: `${NODE_W}px`, height: `${NODE_H}px` })
    box.append(node)
  }
  const scroller = el('div', '', 'scroller')
  scroller.append(box)
  return scroller
}

/** Every tech in one table, for checking numbers and texts. */
function table(): HTMLElement {
  const rows = ROWS.flatMap((row) =>
    row.techs.flatMap(levelsOf).map((tech) => {
      const needs = [TECHS[tech].requires, TECHS[tech].alsoRequires].filter((t): t is TechId => !!t)
      return `<tr><td>${TECH_ICON[tech]}</td><td>${en.tech[tech]} <code>${tech}</code></td><td>${row.title}</td><td>${TECHS[tech].tier}</td><td>${points(tech)}</td><td>${price(tech)}</td><td>${needs.length ? needs.map((t) => en.tech[t]).join(', ') : '–'}</td><td>${effect(tech)}</td></tr>`
    }),
  )
  return el('table', `<thead><tr><th></th><th>Tech</th><th>Branch</th><th>Tier</th><th>Points</th><th>Price</th><th>Needs</th><th>Effect</th></tr></thead><tbody>${rows.join('')}</tbody>`, 'techs')
}

/** Fills the tab: no controls, the tree and the table. */
export function mountResearch(_bar: HTMLElement, root: HTMLElement) {
  root.replaceChildren(el('h2', 'The tree'), tree(), el('h2', 'Every tech'), table())
}
