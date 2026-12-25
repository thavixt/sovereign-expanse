// The Fleets tab of the dev gallery (scripts/dev-pages.mjs): fleets' icons on the galaxy map, drawn by the map's own
// code (src/render/fleetIcon.ts). Each card is one fleet: its icon enlarged, at map size (as at the start zoom and
// zoomed in), and heading four ways, as fleets do when they fly along lanes. Each kind of ship it holds is drawn
// once, in a triangle of rows of 1, 2, 3 and 4 filled from the tip, lightest first.
import { SPECIES_IDS, type SpeciesId } from '../../src/game/data/species'
import { SHIP_TYPES, type ShipType } from '../../src/game/types'
import en from '../../src/i18n/en-us.json'
import { drawFleetIcon, fleetComposition, fleetIconLayout, type FleetPart } from '../../src/render/fleetIcon'

const COLORS = [0x38bdf8, 0xf87171, 0x4ade80, 0xfacc15, 0xc084fc, 0xfb923c]
const BACKGROUND = '#020617'
/** As on the map: map units per icon unit, and the star size multiplier at the start zoom (0.8) and zoomed in (2). */
const MAP_ICON_SCALE = 1.6
const ZOOMS = [0.8, 2] as const

/** Example fleets, by what they hold. */
const FLEETS: { title: string; ships: Partial<Record<ShipType, number>> }[] = [
  { title: 'A Scout', ships: { scout: 1 } },
  { title: 'Twelve Frigates (one kind: one ship)', ships: { frigate: 12 } },
  { title: 'Frigates and Destroyers', ships: { frigate: 4, destroyer: 2 } },
  { title: 'Invasion force', ships: { frigate: 3, troopTransport: 4, cruiser: 1 } },
  { title: 'Siege group', ships: { monitor: 2, destroyer: 1, frigate: 2, troopTransport: 2 } },
  { title: 'Battle group', ships: { battleship: 1, cruiser: 2, destroyer: 3, frigate: 4, scout: 1 } },
  { title: 'Six kinds', ships: { scout: 1, frigate: 2, destroyer: 2, cruiser: 1, monitor: 1, battleship: 1 } },
  { title: 'Seven kinds (a row of four begun)', ships: { scout: 1, frigate: 2, destroyer: 2, troopTransport: 1, cruiser: 1, monitor: 1, battleship: 1 } },
  { title: 'Every kind (the full triangle)', ships: Object.fromEntries(SHIP_TYPES.map((type) => [type, 1])) },
]

let color = COLORS[0]
let species: SpeciesId = 'concord'
let gallery: HTMLElement

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  el.width = Math.ceil(width * dpr)
  el.height = Math.ceil(height * dpr)
  el.style.width = `${width}px`
  el.style.height = `${height}px`
  const ctx = el.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.fillStyle = BACKGROUND
  ctx.fillRect(0, 0, width, height)
  return [el, ctx]
}

/** The icon drawn centred at (x, y), `scale` px per icon unit, heading `angle`. */
function icon(ctx: CanvasRenderingContext2D, parts: FleetPart[], x: number, y: number, scale: number, angle: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  drawFleetIcon(ctx, parts, color, species)
  ctx.restore()
}

/** "Battleship, Cruiser ×2, Frigate ×4": what the fleet holds. */
const contents = (parts: FleetPart[]) => parts.map((p) => `${en.ship[p.type]}${p.count > 1 ? ` ×${p.count}` : ''}`).join(', ')

function card(fleet: (typeof FLEETS)[number]): HTMLElement {
  const ships = (Object.entries(fleet.ships) as [ShipType, number][]).flatMap(([type, n]) => Array.from({ length: n }, () => ({ type })))
  const parts = fleetComposition(ships)
  const { length, width } = fleetIconLayout(parts)
  const el = document.createElement('div')
  el.className = 'card'
  const title = document.createElement('h3')
  title.textContent = fleet.title
  const what = document.createElement('p')
  what.textContent = `${contents(parts)} · ${ships.length} ship${ships.length > 1 ? 's' : ''}`
  el.append(title, what)

  // Enlarged, pointing up as docked fleets do.
  const big = Math.min(6, 260 / Math.max(width, 1), 150 / Math.max(length, 1))
  const [large, lctx] = canvas(300, 170)
  icon(lctx, parts, 150, 85, big, -Math.PI / 2)
  el.append(large)

  // At map size: each zoom's scale (map units × zoom × the stars' 1/√zoom), pointing up, then four headings.
  const row = document.createElement('div')
  row.className = 'row'
  for (const zoom of ZOOMS) {
    const px = MAP_ICON_SCALE * zoom * (1 / Math.sqrt(zoom))
    const side = Math.ceil(Math.max(length, width) * px) + 16
    const [small, sctx] = canvas(Math.max(side * 4, 120), side)
    ;[-Math.PI / 2, 0, Math.PI / 4, Math.PI].forEach((angle, i) => icon(sctx, parts, side / 2 + i * side, side / 2, px, angle))
    const label = document.createElement('p')
    label.textContent = `At map size, zoom ${zoom}: docked (up), then flying east, south-east and west`
    row.append(label, small)
  }
  el.append(row)
  return el
}

function render() {
  gallery.replaceChildren()
  const grid = document.createElement('div')
  grid.className = 'grid'
  for (const fleet of FLEETS) grid.append(card(fleet))
  gallery.append(grid)
}

function controls(bar: HTMLElement) {
  const picker = document.createElement('select')
  for (const id of SPECIES_IDS) picker.append(new Option(en.species.name[id], id))
  picker.onchange = () => {
    species = picker.value as SpeciesId
    render()
  }
  const pick = document.createElement('label')
  pick.append('Species ', picker)
  bar.append(pick)
  for (const c of COLORS) {
    const b = document.createElement('button')
    b.style.background = `#${c.toString(16).padStart(6, '0')}`
    b.title = 'Empire colour'
    b.onclick = () => {
      color = c
      render()
    }
    bar.append(b)
  }
}

export function mountFleets(bar: HTMLElement, root: HTMLElement) {
  gallery = root
  controls(bar)
  render()
}
