// The Species tab of the dev gallery (scripts/dev-gallery.mjs): every species' numbers side by side,
// then a card each with its trait, habitability, temperaments, techs, sample names, ships and ground
// units, all read from the game's own data and drawing code.
import { TROOPS_PER_TRANSPORT } from '../../src/game/data/combat'
import { GROWTH_RATE, MIN_GROWTH } from '../../src/game/data/economy'
import { SHIPS } from '../../src/game/data/ships'
import { SPECIES, SPECIES_IDS, type SpeciesId } from '../../src/game/data/species'
import { SPECIES_TECHS, TECHS } from '../../src/game/data/techs'
import { generateName } from '../../src/game/galaxy/names'
import { Rng, seedFromString } from '../../src/game/rng'
import { PLANET_TYPES, type ShipType } from '../../src/game/types'
import { SPECIES_ICON } from '../../src/components/icons'
import { TECH_EFFECT_PARAMS } from '../../src/components/research/techText'
import en from '../../src/i18n/en-us.json'
import { GROUND_UNITS } from '../../src/tactical/ground'
import { drawGroundUnit } from '../../src/tactical/groundUnits'
import { drawShip, SHIP_SIZE } from '../../src/tactical/shipShapes'

const COLOR = 0x38bdf8
const LIVABLE = PLANET_TYPES.filter((type) => type !== 'gas')
const SHOWN: ShipType[] = ['scout', 'frigate', 'destroyer', 'troopTransport', 'colonyShip', 'monitor', 'cruiser', 'planetCracker', 'battleship']

/** An i18next-style text with its {{params}} filled in. */
const fill = (text: string, params: Record<string, number | string>) => text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(params[key] ?? `{{${key}}}`))

const label = (id: SpeciesId) => `${SPECIES_ICON[id]} ${en.species.name[id]}`
const times = (x: number | undefined) => (x === undefined || x === 1 ? '–' : `×${x}`)
const plus = (x: number | undefined) => (!x ? '–' : x > 0 ? `+${x}` : String(x))

/** The same numbers as the start screen's card uses. */
function traitParams(id: SpeciesId): Record<string, number> {
  const { trait, habitability } = SPECIES[id]
  const percent = (m: number | undefined) => Math.round(Math.abs((m ?? 1) - 1) * 100)
  return {
    habitability: Math.round(Math.max(...PLANET_TYPES.map((type) => habitability[type])) * 100),
    hub: trait.tradeHubBonus ?? 0,
    trade: percent(trait.tradeIncome),
    attitude: trait.attitude ?? 0,
    growth: percent(trait.growth),
    slowGrowth: percent(trait.growth),
    troops: trait.troopsPerTransport ?? TROOPS_PER_TRANSPORT,
    spies: Math.round((trait.spyGrowth ?? 1) * 100),
    mines: percent(trait.mineOutput),
    hull: percent(trait.hull),
    defense: percent(trait.defense),
    slow: percent(trait.speed),
    research: percent(trait.researchOutput),
    sensors: trait.sensorBonus ?? 0,
    floor: trait.moraleFloor ?? 0,
    minGrowth: trait.assembly ?? MIN_GROWTH,
    dome: trait.domePeople ?? 0,
    warMorale: Math.abs(trait.warMorale ?? 0),
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, html = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.innerHTML = html
  if (className) node.className = className
  return node
}

/** Every species' numbers in one table, for comparing at a glance. */
function summary(): HTMLElement {
  const rows = SPECIES_IDS.map((id) => {
    const { trait, homeworld, habitability } = SPECIES[id]
    const growth = trait.assembled ? `flat ${trait.assembly ?? MIN_GROWTH}/day` : `${Math.round(GROWTH_RATE * (trait.growth ?? 1) * 1000) / 10}%/day`
    return [
      label(id),
      en.planetType[homeworld],
      ...LIVABLE.map((type) => `${Math.round(habitability[type] * 100)}%`),
      growth,
      String(trait.troopsPerTransport ?? TROOPS_PER_TRANSPORT),
      times(trait.mineOutput),
      times(trait.researchOutput),
      times(trait.hull),
      times(trait.speed),
      times(trait.defense),
      plus(trait.attitude),
      plus(trait.warMorale),
      trait.noTrade ? 'no' : times(trait.tradeIncome),
    ]
  })
  const header = ['Species', 'Home', ...LIVABLE.map((type) => en.planetType[type]), 'Growth', 'Troops', 'Mines', 'Research', 'Hull', 'Speed', 'Defense', 'Attitude', 'War morale', 'Trade']
  const table = el('table', `<thead><tr>${header.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody>`, 'summary')
  return table
}

/** A species' ships in a row, then its tank and militia, at the same zoom. */
function lineup(id: SpeciesId): HTMLCanvasElement {
  const zoom = 1.3
  const gap = 14
  const shipsWidth = SHOWN.reduce((w, type) => w + SHIP_SIZE[type] * 2.4 * zoom + gap, gap)
  const width = Math.ceil(shipsWidth + 120)
  const height = 100
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, width, height)
  let x = gap
  for (const type of SHOWN) {
    const r = SHIP_SIZE[type] * 1.2 * zoom
    ctx.save()
    ctx.translate(x + r, height / 2)
    drawShip(ctx, type, SHIP_SIZE[type] * zoom, COLOR, SHIPS[type].attack > 0, id)
    ctx.restore()
    x += r * 2 + gap
  }
  for (const [kind, dx] of [['tank', 40], ['militia', 90]] as const) {
    ctx.save()
    ctx.translate(shipsWidth + dx, height / 2)
    ctx.scale(2, 2)
    drawGroundUnit(ctx, kind, GROUND_UNITS[kind].size, COLOR, id)
    ctx.restore()
  }
  return canvas
}

/** Everything about one species. */
function card(id: SpeciesId): HTMLElement {
  const { trait, habitability, homeworld, temperaments } = SPECIES[id]
  const params = traitParams(id)
  const rng = new Rng(seedFromString(`names:${id}`))
  const names = Array.from({ length: 8 }, () => generateName(rng, id))
  const bars = LIVABLE.map((type) => {
    const value = habitability[type]
    return `<div class="bar"><span>${en.planetType[type]}${type === homeworld ? ' ★' : ''}</span><i style="width:${Math.min(100, value * 80)}%"></i><b>${Math.round(value * 100)}%</b></div>`
  }).join('')
  const techs = SPECIES_TECHS[id]
    .map((tech) => `<li><b>${en.tech[tech]}</b> (${TECHS[tech].cost}): ${fill(en.techEffect[tech], TECH_EFFECT_PARAMS[tech])}</li>`)
    .join('')
  const box = el(
    'div',
    `<h2>${label(id)} <small>${en.species.tagline[id]}</small></h2>
     <p class="trait"><b>${en.species.trait[id]}</b> · <span class="good">+ ${fill(en.species.bonus[id], params)}</span> · <span class="bad">− ${fill(en.species.drawback[id], params)}</span></p>
     <div class="cols">
       <div><h3>Habitability</h3>${bars}</div>
       <div><h3>Trait data</h3><pre>${JSON.stringify(trait, null, 1)}</pre></div>
       <div><h3>Temperaments (weights)</h3><pre>${Object.entries(temperaments).map(([k, v]) => `${k}: ${v}`).join('\n')}</pre>
            <h3>Sample empire names</h3><p>${names.join(', ')}</p></div>
       <div><h3>Special research</h3><ul>${techs}</ul></div>
     </div>`,
    'species-card',
  )
  box.append(lineup(id))
  return box
}

/** Fills the tab: no controls, the summary and a card per species. */
export function mountSpecies(_bar: HTMLElement, root: HTMLElement) {
  root.replaceChildren(el('h2', 'Side by side'), summary(), ...SPECIES_IDS.map(card))
}
