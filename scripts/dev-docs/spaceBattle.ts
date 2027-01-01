// The Space battle tab of the dev gallery (scripts/dev-pages.mjs): a pre-made 2D ship battle, two mixed fleets facing
// each other, drawn and fought by the battle's own code (src/tactical/engine.ts, draw.ts), in open space, a nebula and
// an asteroid field. Fight fights them out live (each starts again a few seconds after it ends); Sound plays the open
// space battle's sounds through the game's own (src/audio/battleSounds.ts), for tuning them by ear.
import { battleSounds } from '../../src/audio/battleSounds'
import { setVolumes, unlockAudio } from '../../src/audio/engine'
import { SPECIES_IDS, type SpeciesId } from '../../src/game/data/species'
import { createGame } from '../../src/game/galaxy/setup'
import { addFleet, newShips } from '../../src/game/state'
import type { EmpireId, GameState, ShipType, SpaceTerrain } from '../../src/game/types'
import en from '../../src/i18n/en-us.json'
import { DEFAULT_SETTINGS } from '../../src/settings'
import { createBattle, updateBattle, type TacticalBattle } from '../../src/tactical/engine'
import { drawBattle } from '../../src/tactical/draw'
import { SHIP_SIZE } from '../../src/tactical/shipShapes'

/**
 * Both sides' fleet, the same on each (a fair fight: only the species' designs differ): every kind of warship, and two
 * unarmed support ships that keep away from the enemy's guns behind the line.
 */
const FLEET: ShipType[] = ['battleship', 'cruiser', 'cruiser', 'monitor', 'destroyer', 'destroyer', 'frigate', 'frigate', 'frigate', 'troopTransport', 'colonyShip']
const LEFT = FLEET
const RIGHT = FLEET
const LEFT_COLOR = 0x3b82f6
const RIGHT_COLOR = 0xef4444
/** The places fought in: open space, and the two kinds of space terrain (see SPACE_TERRAIN). */
const PLACES: { title: string; terrain: SpaceTerrain | undefined }[] = [
  { title: 'Open space', terrain: undefined },
  { title: 'Nebula (shorter range; the right fleet lies hidden in its clouds until it leaves them)', terrain: 'nebula' },
  { title: 'Asteroid field (drifting rocks block ships and lasers)', terrain: 'asteroids' },
]

let left: SpeciesId = 'concord'
let right: SpeciesId = 'brood'
let gallery: HTMLElement
let fighting = false
let withSound = false
let last = 0

/** A game with both fleets stopped in one system (with `terrain`), and the battle made from it. */
function sampleBattle(terrain: SpaceTerrain | undefined) {
  let s: GameState = createGame({ seed: 'space-gallery', galaxySize: 'small', rivals: 1, difficulty: 'normal', empireName: 'Left', empireColor: LEFT_COLOR, species: left })
  const me = s.playerId
  const enemy = s.empireOrder.find((id) => id !== me)!
  // A system with no colony in it, so only the fleets fight.
  const system = Object.values(s.systems).find((sys) => sys.planetIds.every((p) => !s.planets[p].colony))!
  s = {
    ...s,
    fleets: {},
    systems: { ...s.systems, [system.id]: { ...system, terrain } },
    empires: { ...s.empires, [enemy]: { ...s.empires[enemy], species: right, color: RIGHT_COLOR } },
  }
  const [mine, a] = newShips(s, LEFT, me)
  const [myFleet, b] = addFleet(a, me, system.id, mine)
  const [theirs, c] = newShips(b, RIGHT, enemy)
  const [, d] = addFleet(c, enemy, system.id, theirs)
  // The left fleet has just arrived; the right one was there all along: in a nebula it lies hidden in wait.
  const arrived = { ...d, fleets: { ...d.fleets, [myFleet]: { ...d.fleets[myFleet], arrivedAt: d.tick } } }
  return { battle: createBattle(arrived, system.id, me), me, enemy }
}

interface Live {
  battle: TacticalBattle
  draw: (battle: TacticalBattle) => void
  restart: () => TacticalBattle
  sounds?: ReturnType<typeof battleSounds>
  endedAt?: number
}
let lives: Live[] = []

function fight(now: number) {
  if (!fighting) return
  const dt = Math.min(0.1, (now - last) / 1000 || 0)
  last = now
  for (const live of lives) {
    updateBattle(live.battle, dt)
    if (withSound && live.sounds) live.sounds.update({ shots: live.battle.shots, destroyed: live.battle.destroyed.map((u) => ({ x: u.x, size: SHIP_SIZE[u.type] })), ended: live.battle.ended })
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

function card(place: (typeof PLACES)[number], index: number): HTMLElement {
  const el = document.createElement('div')
  el.className = index === 0 ? 'card wide' : 'card'
  const title = document.createElement('h3')
  title.textContent = index === 0 ? `${place.title}: the one heard with Sound` : place.title
  el.append(title)
  const width = index === 0 ? 1000 : 640
  const height = index === 0 ? 600 : 384
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = width * dpr
  canvas.height = height * dpr
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const { battle, me, enemy } = sampleBattle(place.terrain)
  const colors = new Map<EmpireId, number>([[me, LEFT_COLOR], [enemy, RIGHT_COLOR]])
  const kinds = new Map<EmpireId, SpeciesId>([[me, left], [enemy, right]])
  const live: Live = {
    battle,
    draw: (b) => drawBattle(ctx, width, height, b, colors, kinds, new Set(), null),
    restart: () => sampleBattle(place.terrain).battle,
    ...(index === 0 ? { sounds: battleSounds() } : {}),
  }
  live.draw(battle)
  lives.push(live)
  el.append(canvas)
  return el
}

function render() {
  gallery.replaceChildren()
  lives = []
  const grid = document.createElement('div')
  grid.className = 'grid'
  PLACES.forEach((place, i) => grid.append(card(place, i)))
  const legend = document.createElement('p')
  legend.textContent = `Each side (the same fleet): ${FLEET.map((t) => en.ship[t]).join(', ')}. The unarmed support ships keep away from the enemy's guns, behind the line.`
  gallery.append(legend, grid)
}

function picker(label: string, value: SpeciesId, set: (id: SpeciesId) => void): HTMLElement {
  const select = document.createElement('select')
  for (const id of SPECIES_IDS) select.append(new Option(en.species.name[id], id))
  select.value = value
  select.onchange = () => {
    set(select.value as SpeciesId)
    render()
  }
  const el = document.createElement('label')
  el.append(`${label} `, select)
  return el
}

function checkbox(label: string, title: string, onChange: (on: boolean) => void): HTMLElement {
  const box = document.createElement('input')
  box.type = 'checkbox'
  box.onchange = () => onChange(box.checked)
  const el = document.createElement('label')
  el.title = title
  el.append(box, ` ${label}`)
  return el
}

export function mountSpaceBattle(bar: HTMLElement, root: HTMLElement) {
  gallery = root
  // Sound as the game makes it, once a click unlocks it (browsers allow nothing earlier).
  setVolumes({ master: DEFAULT_SETTINGS.masterVolume / 100, music: DEFAULT_SETTINGS.musicVolume / 100, effects: DEFAULT_SETTINGS.effectsVolume / 100, muted: false })
  document.addEventListener('pointerdown', unlockAudio, true)
  bar.append(
    picker('Left', left, (id) => (left = id)),
    picker('Right', right, (id) => (right = id)),
    checkbox('Fight', 'Fight every battle out live; each starts again a few seconds after it ends', (on) => {
      fighting = on
      last = performance.now()
      if (on) requestAnimationFrame(fight)
    }),
    checkbox('Sound', 'Play the open space battle’s sounds while it is fought', (on) => (withSound = on)),
  )
  render()
}
