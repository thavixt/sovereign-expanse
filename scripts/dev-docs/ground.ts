// The Ground tab of the dev gallery (scripts/dev-pages.mjs): the 2D ground battle's battlefield, drawn by the battle's
// own code (src/tactical/groundDraw.ts), on a sample colony of each planet type, with the invaders' tanks landed and the
// garrison at its posts. The plan for the battlefield's art is docs/GROUND.md; each stage shows up here as it is built.
import { SPECIES_IDS, type SpeciesId } from '../../src/game/data/species'
import { generateSurface } from '../../src/game/galaxy/generate'
import { createGame } from '../../src/game/galaxy/setup'
import { Rng, seedFromString } from '../../src/game/rng'
import { addFleet, newShips } from '../../src/game/state'
import { PLANET_TYPES, type BuildingType, type EmpireId, type GameState, type PlanetType, type Tile } from '../../src/game/types'
import en from '../../src/i18n/en-us.json'
import { createGroundBattle, GROUND_UNITS, updateGroundBattle, type GroundBattle } from '../../src/tactical/ground'
import { battleSounds } from '../../src/audio/battleSounds'
import { setVolumes, unlockAudio } from '../../src/audio/engine'
import { DEFAULT_SETTINGS } from '../../src/settings'
import { drawGroundBattle } from '../../src/tactical/groundDraw'
import { drawBuilding } from '../../src/tactical/surface/buildings'
import { BUILDING_TYPES } from '../../src/game/types'

const COLORS = [0xef4444, 0x3b82f6, 0x4ade80, 0xfde047, 0xc084fc, 0xfb923c]
/** The invaders' colour and species (the defenders' are picked above the cards). */
const INVADER = { color: 0x3b82f6, species: 'concord' as SpeciesId }
/** A sample colony's buildings, in the order they are placed on its buildable tiles (Mines go on ore first). */
const LAYOUT: BuildingType[] = ['shipyard', 'habitatDome', 'tradeHub', 'researchLab', 'habitatDome', 'defenseBattery', 'tradeHub', 'researchLab', 'defenseBattery', 'tradeHub', 'habitatDome', 'researchLab']
/** How many of a large world's buildable tiles get a building: the rest stay empty, as in a growing colony. */
const BUILT_SHARE = 0.6
const LIVABLE = PLANET_TYPES.filter((type) => type !== 'gas')

let color = COLORS[0]
let species: SpeciesId = 'lithari'
let gallery: HTMLElement

/** A large world of `type` with a colony on it, buildings placed by LAYOUT, deterministically. */
function sampleSurface(type: PlanetType): Tile[] {
  const rng = new Rng(seedFromString(`ground:${type}`))
  const surface = generateSurface(rng, type, 'large')
  const buildable = surface.map((t, i) => ({ t, i })).filter(({ t }) => t.terrain !== 'rough')
  const count = Math.round(buildable.length * BUILT_SHARE)
  const ore = buildable.filter(({ t }) => t.terrain === 'ore')
  const plain = buildable.filter(({ t }) => t.terrain === 'plain')
  let placed = 0
  for (const { i } of ore.slice(0, Math.ceil(count / 4))) {
    surface[i] = { ...surface[i], building: 'mine', builtAt: 0 }
    placed++
  }
  for (const [k, { i }] of plain.entries()) {
    if (placed >= count) break
    // Every other plain tile, so empty ground shows between buildings.
    if (k % 3 === 2) continue
    surface[i] = { ...surface[i], building: LAYOUT[placed % LAYOUT.length], builtAt: 0 }
    placed++
  }
  return surface
}

/** A game with the sample colony on a world of `type`, the invaders' transports in orbit, and the battle made from it. */
function sampleBattle(type: PlanetType) {
  let s: GameState = createGame({ seed: 'ground-gallery', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Invaders', empireColor: INVADER.color, species: INVADER.species })
  const me = s.playerId
  const defender = s.empireOrder.find((id) => id !== me)!
  const planet = Object.values(s.planets).find((p) => p.colony?.owner === defender)!
  s = {
    ...s,
    empires: { ...s.empires, [defender]: { ...s.empires[defender], species, color } },
    planets: { ...s.planets, [planet.id]: { ...planet, type, size: 'large', surface: sampleSurface(type), colony: { ...planet.colony!, population: 14, defense: 0 } } },
  }
  const [ships, withShips] = newShips(s, Array.from({ length: 6 }, () => 'troopTransport' as const), me)
  const [fleetId, withFleet] = addFleet(withShips, me, planet.systemId, ships)
  return { battle: createGroundBattle(withFleet, fleetId, planet.id, me), me, defender }
}

function card(type: PlanetType, index: number): HTMLElement {
  const el = document.createElement('div')
  el.className = 'card'
  const title = document.createElement('h3')
  // The first battle is the one heard with Sound (all of them at once would be a wash).
  title.textContent = index === 0 ? `${en.planetType[type]}: the one heard with Sound` : en.planetType[type]
  el.append(title)

  const width = 520
  const height = 380
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const { battle, me, defender } = sampleBattle(type)
  const colors = new Map<EmpireId, number>([[me, INVADER.color], [defender, color]])
  const kinds = new Map<EmpireId, SpeciesId>([[me, INVADER.species], [defender, species]])
  const live: Live = {
    battle,
    draw: (b) => drawGroundBattle(ctx, width, height, b, colors, kinds, new Set(), null),
    restart: () => sampleBattle(type).battle,
    ...(index === 0 ? { sounds: battleSounds() } : {}),
  }
  live.draw(battle)
  lives.push(live)
  el.append(canvas)
  return el
}

/** A card's battle, fought live while Fight is on (stage 4 of docs/GROUND.md: marks, smoke and weather). */
interface Live {
  battle: GroundBattle
  draw: (battle: GroundBattle) => void
  restart: () => GroundBattle
  /** The first card's: its sounds while Sound is on. */
  sounds?: ReturnType<typeof battleSounds>
  endedAt?: number
}
let lives: Live[] = []
let fighting = false
let withSound = false
let last = 0

function fight(now: number) {
  if (!fighting) return
  const dt = Math.min(0.1, (now - last) / 1000 || 0)
  last = now
  for (const live of lives) {
    live.battle.allOut = true
    updateGroundBattle(live.battle, dt)
    if (withSound && live.sounds) live.sounds.update({ shots: live.battle.shots, destroyed: live.battle.destroyed.map((u) => ({ x: u.x, size: GROUND_UNITS[u.kind].size })), ended: live.battle.ended })
    // Over: a few seconds to look at it, then a fresh one.
    if (live.battle.ended) {
      live.endedAt ??= now
      if (now - live.endedAt > 4000) {
        live.battle = live.restart()
        live.endedAt = undefined
        if (live.sounds) live.sounds = battleSounds()
      }
    }
    live.draw(live.battle)
  }
  requestAnimationFrame(fight)
}

/** Every building in every species' architecture, enlarged, in the defenders' colour (stage 3 of docs/GROUND.md). */
function buildingSheet(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'card sheet'
  const title = document.createElement('h3')
  title.textContent = 'Buildings, by species'
  el.append(title)
  const cell = 96
  const label = 120
  const width = label + cell * BUILDING_TYPES.length
  const height = 28 + cell * SPECIES_IDS.length
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  ctx.fillStyle = '#20262b'
  ctx.fillRect(0, 0, width, height)
  ctx.font = '12px system-ui, sans-serif'
  ctx.fillStyle = '#cbd5e1'
  ctx.textAlign = 'center'
  BUILDING_TYPES.forEach((b, i) => ctx.fillText(en.building[b], label + cell * i + cell / 2, 18))
  SPECIES_IDS.forEach((id, row) => {
    const y = 28 + row * cell + cell / 2
    ctx.textAlign = 'left'
    ctx.fillStyle = '#cbd5e1'
    ctx.fillText(en.species.name[id], 8, y + 4)
    BUILDING_TYPES.forEach((b, i) => drawBuilding(ctx, new Rng(seedFromString(`${id}:${b}`)), b, label + cell * i + cell / 2, y, cell * 0.72, color, id))
  })
  el.append(canvas)
  return el
}

function render() {
  gallery.replaceChildren()
  lives = []
  const grid = document.createElement('div')
  grid.className = 'grid'
  grid.append(buildingSheet())
  LIVABLE.forEach((type, i) => grid.append(card(type, i)))
  gallery.append(grid)
}

function controls(bar: HTMLElement) {
  const picker = document.createElement('select')
  for (const id of SPECIES_IDS) picker.append(new Option(en.species.name[id], id))
  picker.value = species
  picker.onchange = () => {
    species = picker.value as SpeciesId
    render()
  }
  const pick = document.createElement('label')
  pick.append('Defenders ', picker)
  bar.append(pick)
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.onchange = () => {
    fighting = box.checked
    last = performance.now()
    if (fighting) requestAnimationFrame(fight)
  }
  const fightLabel = document.createElement('label')
  fightLabel.title = 'Fight every battle out live: marks, smoke and weather'
  fightLabel.append(box, ' Fight')
  bar.append(fightLabel)
  // Sound: the first battle's, as the game makes it (browsers allow it only after a click).
  setVolumes({ master: DEFAULT_SETTINGS.masterVolume / 100, music: DEFAULT_SETTINGS.musicVolume / 100, effects: DEFAULT_SETTINGS.effectsVolume / 100, muted: false })
  document.addEventListener('pointerdown', unlockAudio, true)
  const soundBox = document.createElement('input')
  soundBox.type = 'checkbox'
  soundBox.onchange = () => (withSound = soundBox.checked)
  const soundLabel = document.createElement('label')
  soundLabel.title = 'Play the first battle’s sounds while it is fought'
  soundLabel.append(soundBox, ' Sound')
  bar.append(soundLabel)
  for (const c of COLORS) {
    const b = document.createElement('button')
    b.style.background = `#${c.toString(16).padStart(6, '0')}`
    b.title = 'Defenders’ colour'
    b.onclick = () => {
      color = c
      render()
    }
    bar.append(b)
  }
}

export function mountGround(bar: HTMLElement, root: HTMLElement) {
  gallery = root
  controls(bar)
  render()
}
