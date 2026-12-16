// The Ships tab of the dev gallery (scripts/dev-gallery.mjs): every ship type of a species drawn by
// the same code as the 2D battles, large and at battle scale, in a few empire colours, and every
// species' ground units.
import { SHIPS } from '../../src/game/data/ships'
import { SPECIES_IDS, type SpeciesId } from '../../src/game/data/species'
import { GROUND_UNITS } from '../../src/tactical/ground'
import { drawGroundUnit } from '../../src/tactical/groundUnits'
import { SHIP_TYPES, type ShipType } from '../../src/game/types'
import en from '../../src/i18n/en-us.json'
import { drawShip, SHIP_SIZE } from '../../src/tactical/shipShapes'

const COLORS = [0x38bdf8, 0xf87171, 0x4ade80, 0xfacc15, 0xc084fc, 0xfb923c]
const BACKGROUND = '#020617'

let color = COLORS[0]
let heading = 0
let species: SpeciesId = 'concord'
let gallery: HTMLElement

const byMass = [...SHIP_TYPES].sort((a, b) => SHIP_SIZE[a] - SHIP_SIZE[b])
const armed = (type: ShipType) => SHIPS[type].attack > 0

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  el.width = width * dpr
  el.height = height * dpr
  el.style.width = `${width}px`
  el.style.height = `${height}px`
  const ctx = el.getContext('2d')!
  ctx.scale(dpr, dpr)
  return [el, ctx]
}

function clear(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.fillStyle = BACKGROUND
  ctx.fillRect(0, 0, width, height)
}

/** One card per ship type: the ship enlarged, its name and numbers. */
function cards(): HTMLElement {
  const grid = document.createElement('div')
  grid.className = 'grid'
  const largest = Math.max(...Object.values(SHIP_SIZE))
  for (const type of byMass) {
    const card = document.createElement('div')
    card.className = 'card'
    const [el, ctx] = canvas(220, 160)
    clear(ctx, 220, 160)
    ctx.translate(110, 80)
    ctx.rotate(heading)
    // Same zoom for every card, so the sizes compare.
    drawShip(ctx, type, SHIP_SIZE[type] * (70 / largest), color, armed(type), species)
    const def = SHIPS[type]
    const bonus = Object.entries(def.damageVs)
      .filter(([, v]) => v !== 1)
      .map(([k, v]) => `×${v} vs ${k}`)
      .join(', ')
    card.append(el)
    card.insertAdjacentHTML(
      'beforeend',
      `<h3>${en.ship[type]}</h3>
       <p>${def.size} · ${armed(type) ? 'armed' : 'unarmed (outlined)'} · size ${SHIP_SIZE[type]}</p>
       <p>hull ${def.hull} · attack ${def.attack}${bonus ? ` · ${bonus}` : ''}</p>`,
    )
    grid.append(card)
  }
  return grid
}

/** Every ship side by side at battlefield scale (zoomed like a typical screen). */
function lineup(zoom: number): HTMLElement {
  const gap = 30
  const width = byMass.reduce((w, t) => w + SHIP_SIZE[t] * 2 * zoom + gap, gap)
  const height = 160
  const [el, ctx] = canvas(Math.ceil(width), height)
  clear(ctx, width, height)
  let x = gap
  for (const type of byMass) {
    const r = SHIP_SIZE[type] * zoom
    ctx.save()
    ctx.translate(x + r, height / 2)
    ctx.rotate(heading)
    ctx.scale(zoom, zoom)
    drawShip(ctx, type, SHIP_SIZE[type], color, armed(type), species)
    ctx.restore()
    x += r * 2 + gap
  }
  return el
}

/** Two fleets facing each other, as a battle starts. */
function skirmish(): HTMLElement {
  const width = 800
  const height = 600
  const [el, ctx] = canvas(width, height)
  clear(ctx, width, height)
  const enemy = COLORS.find((c) => c !== color)!
  const fleet: ShipType[] = ['battleship', 'cruiser', 'cruiser', 'monitor', 'destroyer', 'destroyer', 'frigate', 'frigate', 'frigate', 'suicideBomber']
  const support: ShipType[] = ['troopTransport', 'troopTransport', 'colonyShip', 'scout', 'planetCracker']
  // The enemy is the next species, so two sets can be compared.
  const enemySpecies = SPECIES_IDS[(SPECIES_IDS.indexOf(species) + 1) % SPECIES_IDS.length]
  const place = (ships: ShipType[], x: number, facing: number, c: number, kind: SpeciesId) =>
    ships.forEach((type, i) => {
      const y = 30 + ((height - 60) / ships.length) * (i + 0.5)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(facing)
      drawShip(ctx, type, SHIP_SIZE[type], c, armed(type), kind)
      ctx.restore()
    })
  place(fleet, 260, 0, color, species)
  place(support, 170, 0, color, species)
  place(fleet, width - 260, Math.PI, enemy, enemySpecies)
  place(support, width - 170, Math.PI, enemy, enemySpecies)
  return el
}

/** Each species' tank and militia, enlarged and at battle scale. */
function groundUnits(): HTMLElement {
  const grid = document.createElement('div')
  grid.className = 'grid'
  for (const id of SPECIES_IDS) {
    const card = document.createElement('div')
    card.className = 'card'
    const [el, ctx] = canvas(220, 110)
    clear(ctx, 220, 110)
    const draw = (kind: 'tank' | 'militia', x: number, y: number, zoom: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(heading)
      ctx.scale(zoom, zoom)
      drawGroundUnit(ctx, kind, GROUND_UNITS[kind].size, color, id)
      ctx.restore()
    }
    draw('tank', 55, 50, 3)
    draw('militia', 135, 50, 3)
    draw('tank', 175, 85, 1)
    draw('militia', 200, 85, 1)
    card.append(el)
    card.insertAdjacentHTML('beforeend', `<h3>${en.species.name[id]}</h3>`)
    grid.append(card)
  }
  return grid
}

function section(title: string, body: HTMLElement): HTMLElement {
  const s = document.createElement('section')
  s.innerHTML = `<h2>${title}</h2>`
  s.append(body)
  return s
}

function render() {
  gallery.replaceChildren(
    section('Ship types (same zoom, smallest to largest)', cards()),
    section('At battle scale ×1', lineup(1)),
    section('At battle scale ×2', lineup(2)),
    section(`Skirmish against the ${en.species.name[SPECIES_IDS[(SPECIES_IDS.indexOf(species) + 1) % SPECIES_IDS.length]]} (battle scale)`, skirmish()),
    section('Ground units of every species (tank, militia; ×3 and battle scale)', groundUnits()),
  )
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
  pick.style.marginLeft = '0'
  pick.style.marginRight = '16px'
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
  const slider = document.createElement('input')
  slider.type = 'range'
  slider.min = '0'
  slider.max = '360'
  slider.value = '0'
  slider.oninput = () => {
    heading = (Number(slider.value) * Math.PI) / 180
    render()
  }
  const label = document.createElement('label')
  label.append('Heading ', slider)
  bar.append(label)
}

/** Fills the tab: its controls bar and its gallery. */
export function mountShips(bar: HTMLElement, root: HTMLElement) {
  gallery = root
  controls(bar)
  render()
}
