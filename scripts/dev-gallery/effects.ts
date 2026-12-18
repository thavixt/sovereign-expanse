// The Effects tab of the dev gallery (scripts/dev-gallery.mjs): each superweapon's effect, drawn by
// the same code as the map (src/render/superweaponFx.ts) with its sound (src/audio/sounds.ts), to
// play, slow down, scrub through and tune; then the lasers that last as long as a fight
// (src/render/combatFx.ts): the Orbital Lances bombarding a planet, and simulated battles.
import { playSound } from '../../src/audio/engine'
import { drawFx, FX_DURATION, FX_KINDS, FX_SOUND, type FxKind } from '../../src/render/superweaponFx'
import { FX_RADIUS, LANCE_RADIUS } from '../../src/render/effectLayer'
import { drawBattleBeams, drawFleetIcon, drawLanceBombardment, LANE_BATTLE_SIDE, type Point } from '../../src/render/combatFx'

const WIDTH = 460
const HEIGHT = 320
const NAMES: Record<FxKind, string> = { atomicBomb: 'Atomic bomb', planetCracker: 'Planet Cracker', suicideBomber: 'Suicide Bomber' }

const settings = { speed: 1, size: FX_RADIUS, loop: false, sound: true }

interface Card {
  kind: FxKind
  ctx: CanvasRenderingContext2D
  /** Effect time in seconds, or null when idle. */
  time: number | null
  /** Being scrubbed by hand: the clock doesn't move it. */
  held: boolean
  seed: number
  scrub: HTMLInputElement
  readout: HTMLElement
}

const cards: Card[] = []

/** Background stars, fixed per canvas. */
const STARS = Array.from({ length: 90 }, (_, i) => [((i * 7919) % 997) / 997, ((i * 104729) % 991) / 991, 0.3 + ((i * 31) % 7) / 10] as const)

function drawScene(card: Card) {
  const { ctx, kind, time } = card
  const x = WIDTH / 2
  const y = HEIGHT / 2
  const r = settings.size
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  for (const [sx, sy, a] of STARS) {
    ctx.fillStyle = `rgba(226, 232, 240, ${a})`
    ctx.fillRect(sx * WIDTH, sy * HEIGHT, 1.5, 1.5)
  }
  // The system's ring, as on the map.
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
  // The planet (gone once a Planet Cracker has burst it).
  const shattered = kind === 'planetCracker' && time !== null && time > 1.1
  if (!shattered) {
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r * 0.6)
    g.addColorStop(0, '#86efac')
    g.addColorStop(1, '#166534')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r * 0.55, 0, Math.PI * 2)
    ctx.fill()
  }
  if (time !== null) drawFx(ctx, kind, time, x, y, r, card.seed)
}

function play(card: Card) {
  card.time = 0
  card.held = false
  card.seed = Math.floor(Math.random() * 1e9)
  if (settings.sound) playSound(FX_SOUND[card.kind])
}

function makeCard(kind: FxKind): HTMLElement {
  const box = document.createElement('div')
  box.className = 'card'
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = WIDTH * dpr
  canvas.height = HEIGHT * dpr
  canvas.style.width = `${WIDTH}px`
  canvas.style.height = `${HEIGHT}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const scrub = document.createElement('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.max = String(FX_DURATION[kind])
  scrub.step = '0.01'
  scrub.value = '0'
  const readout = document.createElement('span')
  const card: Card = { kind, ctx, time: null, held: false, seed: 1, scrub, readout }
  scrub.oninput = () => {
    card.held = true
    card.time = Number(scrub.value)
  }
  const button = document.createElement('button')
  button.className = 'sound'
  button.innerHTML = `<b>▶ ${NAMES[kind]}</b><span>${FX_DURATION[kind]} s · sound: ${FX_SOUND[kind]}</span>`
  button.onclick = () => play(card)
  const row = document.createElement('label')
  row.className = 'scrub'
  row.append('Time ', scrub, readout)
  box.append(canvas, button, row)
  cards.push(card)
  return box
}

function control(label: string, input: HTMLInputElement, show: () => string): HTMLElement {
  const value = document.createElement('span')
  value.textContent = show()
  input.addEventListener('input', () => (value.textContent = show()))
  const el = document.createElement('label')
  el.append(label, input, value)
  return el
}

function range(min: number, max: number, step: number, value: number, set: (v: number) => void): HTMLInputElement {
  const input = document.createElement('input')
  input.type = 'range'
  input.min = String(min)
  input.max = String(max)
  input.step = String(step)
  input.value = String(value)
  input.oninput = () => set(Number(input.value))
  return input
}

function checkbox(checked: boolean, set: (v: boolean) => void): HTMLInputElement {
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.checked = checked
  input.onchange = () => set(input.checked)
  return input
}

// Fights: scenes that run on as long as they are left playing.
const BLUE = 0x38bdf8
const RED = 0xf87171
const GOLD = 0xfacc15
type FightKind = 'lances' | 'systemBattle' | 'laneBattle'
const FIGHT_NAMES: Record<FightKind, [string, string]> = {
  lances: ['Orbital Lances', 'A fleet bombarding a besieged colony'],
  systemBattle: ['Battle in a system', 'Simulated: docked fleets trade fire'],
  laneBattle: ['Battle on a lane', 'Simulated: fleets meeting in flight'],
}

interface FightCard {
  kind: FightKind
  ctx: CanvasRenderingContext2D
  time: number
  playing: boolean
}
const fightCards: FightCard[] = []

function background(ctx: CanvasRenderingContext2D) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  for (const [sx, sy, a] of STARS) {
    ctx.fillStyle = `rgba(226, 232, 240, ${a})`
    ctx.fillRect(sx * WIDTH, sy * HEIGHT, 1.5, 1.5)
  }
}

function planetAt(ctx: CanvasRenderingContext2D, at: Point, r: number) {
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.7)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2)
  ctx.stroke()
  const g = ctx.createRadialGradient(at.x - r * 0.25, at.y - r * 0.25, 0, at.x, at.y, r * 0.6)
  g.addColorStop(0, '#fcd34d')
  g.addColorStop(1, '#92400e')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(at.x, at.y, r * 0.55, 0, Math.PI * 2)
  ctx.fill()
}

/** Fleet markers and their sizes scale with the Size slider, as with the map's zoom. */
function drawFight(card: FightCard) {
  const { ctx, kind, time } = card
  const zoom = settings.size / FX_RADIUS
  const icon = 15 * zoom * 1.4
  const centre = { x: WIDTH / 2, y: HEIGHT / 2 + 40 }
  background(ctx)
  if (kind === 'lances') {
    planetAt(ctx, centre, 12 * zoom * 1.4)
    const fleet = { x: centre.x, y: centre.y - 120 * zoom }
    drawFleetIcon(ctx, fleet, icon, -Math.PI / 2, GOLD)
    drawLanceBombardment(ctx, fleet, centre, Math.max(6, LANCE_RADIUS * zoom * 1.4), time, 7)
    return
  }
  if (kind === 'systemBattle') {
    planetAt(ctx, centre, 12 * zoom * 1.4)
    // In a battle the docked fleets face off above their star, each side back from the middle and a
    // little to one side, facing it (as on the map: galaxyRenderer.ts), more of a side further out.
    const meet = { x: centre.x, y: centre.y - 40 * zoom * 1.4 }
    const spot = (side: number, k: number) => {
      const out = (1 + k * 0.9) * icon
      return { x: meet.x + side * out * 1.6, y: meet.y + side * out * LANE_BATTLE_SIDE }
    }
    const row = [
      { color: BLUE, at: spot(-1, 0) },
      { color: BLUE, at: spot(-1, 1) },
      { color: RED, at: spot(1, 0) },
      { color: RED, at: spot(1, 1) },
    ]
    const fleets = [[0, 2], [1, 3], [2, 0], [3, 1]] as const
    // On the map the effect layer sits above the fleet markers: the beams go on top here too.
    for (const f of row) drawFleetIcon(ctx, f.at, icon, Math.atan2(meet.y - f.at.y, meet.x - f.at.x), f.color)
    for (const [a, b] of fleets) drawBattleBeams(ctx, row[a].at, row[b].at, time, row[a].color, 11 + a * 31, icon * 0.6)
    return
  }
  // On a lane: two systems, and the fleets stopped where they met.
  const left = { x: 60, y: HEIGHT / 2 + 30 }
  const right = { x: WIDTH - 60, y: HEIGHT / 2 - 30 }
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.8)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(left.x, left.y)
  ctx.lineTo(right.x, right.y)
  ctx.stroke()
  for (const s of [left, right]) {
    ctx.fillStyle = '#fde68a'
    ctx.beginPath()
    ctx.arc(s.x, s.y, 5, 0, Math.PI * 2)
    ctx.fill()
  }
  const along = (f: number) => ({ x: left.x + (right.x - left.x) * f, y: left.y + (right.y - left.y) * f })
  const angle = Math.atan2(right.y - left.y, right.x - left.x)
  // They stop where they met; the map draws each side back along the lane and a little to one side,
  // facing the meeting point (so at a slight angle to the lane).
  const meet = along(0.5)
  const side = (s: number) => ({
    x: meet.x + s * (Math.cos(angle) * icon * 1.6 + Math.cos(angle + Math.PI / 2) * icon * LANE_BATTLE_SIDE),
    y: meet.y + s * (Math.sin(angle) * icon * 1.6 + Math.sin(angle + Math.PI / 2) * icon * LANE_BATTLE_SIDE),
  })
  const facing = (from: Point) => Math.atan2(meet.y - from.y, meet.x - from.x)
  const blue = side(-1)
  const red = side(1)
  drawFleetIcon(ctx, blue, icon, facing(blue), BLUE)
  drawFleetIcon(ctx, red, icon, facing(red), RED)
  drawBattleBeams(ctx, blue, red, time, BLUE, 50, icon * 0.6)
  drawBattleBeams(ctx, red, blue, time, RED, 50, icon * 0.6)
}

function makeFightCard(kind: FightKind): HTMLElement {
  const box = document.createElement('div')
  box.className = 'card'
  const canvas = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  canvas.width = WIDTH * dpr
  canvas.height = HEIGHT * dpr
  canvas.style.width = `${WIDTH}px`
  canvas.style.height = `${HEIGHT}px`
  const ctx = canvas.getContext('2d')!
  ctx.scale(dpr, dpr)
  const card: FightCard = { kind, ctx, time: 0, playing: true }
  const button = document.createElement('button')
  button.className = 'sound'
  const label = () => (button.innerHTML = `<b>${card.playing ? '❚❚' : '▶'} ${FIGHT_NAMES[kind][0]}</b><span>${FIGHT_NAMES[kind][1]}; runs as long as the fight</span>`)
  button.onclick = () => {
    card.playing = !card.playing
    label()
  }
  label()
  box.append(canvas, button)
  fightCards.push(card)
  return box
}

/** Fills the tab: speed, size, loop and sound controls, then a card per effect. */
export function mountEffects(bar: HTMLElement, root: HTMLElement) {
  const all = document.createElement('button')
  all.className = 'sound'
  all.innerHTML = '<b>▶ Play all</b>'
  all.onclick = () => cards.forEach(play)
  bar.append(
    control('Speed', range(0.1, 2, 0.05, settings.speed, (v) => (settings.speed = v)), () => `${settings.speed.toFixed(2)}×`),
    control('Size', range(8, 70, 1, settings.size, (v) => (settings.size = v)), () => `${settings.size} px`),
    control('Loop', checkbox(settings.loop, (v) => (settings.loop = v)), () => ''),
    control('Sound', checkbox(settings.sound, (v) => (settings.sound = v)), () => ''),
    all,
  )
  const grid = document.createElement('div')
  grid.className = 'grid'
  grid.append(...FX_KINDS.map(makeCard))
  const fights = document.createElement('div')
  fights.className = 'grid'
  fights.append(...(['lances', 'systemBattle', 'laneBattle'] as const).map(makeFightCard))
  const heading = (text: string) => Object.assign(document.createElement('h2'), { textContent: text })
  root.replaceChildren(heading('Superweapons'), grid, heading('Fights (for as long as they last)'), fights)

  let last = performance.now()
  const frame = (now: number) => {
    const dt = ((now - last) / 1000) * settings.speed
    last = now
    for (const card of cards) {
      if (card.time !== null && !card.held) {
        card.time += dt
        if (card.time > FX_DURATION[card.kind]) {
          if (settings.loop) play(card)
          else card.time = null
        }
      }
      if (!card.held) card.scrub.value = String(card.time ?? 0)
      card.readout.textContent = card.time === null ? '–' : `${card.time.toFixed(2)} s`
      drawScene(card)
    }
    for (const card of fightCards) {
      if (card.playing) card.time += dt
      drawFight(card)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
