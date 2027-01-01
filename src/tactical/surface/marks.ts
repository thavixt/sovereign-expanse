// The marks the fight leaves on the ground battle's battlefield, stage 4 of docs/GROUND.md, only for show: craters and
// scorch where tank shells land, tracks behind moving tanks, burnt wrecks that keep smoking, and buildings that look hit
// once fighting reaches them (scorched, smoking; nothing is destroyed). Stamped onto a layer of their own as the battle
// records shots and losses (each kept per battle, found by its objects, so the battle's rules are untouched), drawn over
// the ground every frame, with the smoke on top.

import { Rng } from '../../game/rng'
import { ARENA } from '../engine'
import { tileAt, type GroundBattle } from '../ground'

/** Pixels per arena unit in the marks layer. */
const SCALE = 1.5
/** A tank leaves a pair of track marks every this many arena units it moves. */
const TRACK_STEP = 9
/** Smoke: how long a wreck or a hit building smokes (battle seconds), and the most smoke plumes kept. */
const SMOKE_SECONDS = 40
const MAX_SMOKE = 40

interface Smoke {
  x: number
  y: number
  born: number
  size: number
}

interface Marks {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  /** Shots and losses already stamped. */
  seen: WeakSet<object>
  destroyed: number
  /** Razed buildings already stamped. */
  razed: number
  /** Where each tank last left a track mark. */
  tracks: Map<string, { x: number; y: number }>
  /** Buildings already hit (by tile). */
  hit: Set<number>
  smoke: Smoke[]
  rng: Rng
}

const layers = new WeakMap<GroundBattle, Marks>()

function marksOf(battle: GroundBattle): Marks {
  let marks = layers.get(battle)
  if (!marks) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(ARENA.width * SCALE)
    canvas.height = Math.round(ARENA.height * SCALE)
    const ctx = canvas.getContext('2d')!
    ctx.scale(SCALE, SCALE)
    marks = { canvas, ctx, seen: new WeakSet(), destroyed: 0, razed: 0, tracks: new Map(), hit: new Set(), smoke: [], rng: new Rng(7741) }
    layers.set(battle, marks)
  }
  return marks
}

/** A scorch mark: a soft dark patch. */
function scorch(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(10, 8, 6, ${alpha})`)
  g.addColorStop(0.6, `rgba(20, 16, 12, ${alpha * 0.5})`)
  g.addColorStop(1, 'rgba(20, 16, 12, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** A shell crater: scorch, a dark pit, a light rim. */
function crater(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number): void {
  const r = rng.range(4, 7)
  scorch(ctx, x, y, r * 2.4, 0.35)
  ctx.fillStyle = 'rgba(8, 6, 5, 0.55)'
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.12)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(x, y, r, Math.PI * 1.05, Math.PI * 1.9)
  ctx.stroke()
}

/** A burnt wreck: a big scorch with debris. */
function wreck(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, size: number): void {
  scorch(ctx, x, y, size * 2.6, 0.55)
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = rng.pick(['rgba(30, 28, 26, 0.9)', 'rgba(60, 55, 50, 0.8)', 'rgba(90, 40, 20, 0.7)'])
    const a = rng.range(0, Math.PI * 2)
    const d = rng.range(0, size)
    ctx.fillRect(x + Math.cos(a) * d - 1.5, y + Math.sin(a) * d - 1.5, rng.range(2, 4), rng.range(2, 4))
  }
}

/** Marks a building's tile as hit once: scorched, and smoking for a while. */
function hitBuilding(battle: GroundBattle, marks: Marks, x: number, y: number): void {
  const w = ARENA.width / battle.side
  const h = ARENA.height / battle.side
  const col = Math.floor(x / w)
  const row = Math.floor(y / h)
  if (col < 0 || row < 0 || col >= battle.side || row >= battle.side) return
  const index = row * battle.side + col
  if (!battle.tiles[index]?.building || marks.hit.has(index)) return
  marks.hit.add(index)
  const cx = col * w + w / 2 + marks.rng.range(-w * 0.15, w * 0.15)
  const cy = row * h + h / 2 + marks.rng.range(-h * 0.15, h * 0.15)
  scorch(marks.ctx, cx, cy, Math.min(w, h) * 0.3, 0.5)
  addSmoke(marks, cx, cy, battle.time, 1.3)
}

function addSmoke(marks: Marks, x: number, y: number, born: number, size: number): void {
  marks.smoke.push({ x, y, born, size })
  if (marks.smoke.length > MAX_SMOKE) marks.smoke.shift()
}

/** Stamps whatever the battle recorded since the last frame. */
export function updateMarks(battle: GroundBattle): void {
  const marks = marksOf(battle)
  const { ctx, rng } = marks
  // Tank shells: a crater where each lands (its blast), and the building there looks hit. A loss's blast is exactly
  // where the lost unit was: that one is stamped below, as a wreck.
  const losses = new Set(battle.destroyed.map((u) => `${u.x},${u.y}`))
  for (const blast of battle.blasts) {
    if (marks.seen.has(blast)) continue
    marks.seen.add(blast)
    if (losses.has(`${blast.x},${blast.y}`)) continue
    crater(ctx, rng, blast.x + rng.range(-3, 3), blast.y + rng.range(-3, 3))
    hitBuilding(battle, marks, blast.x, blast.y)
  }
  // Losses: a burnt wreck that smokes; a loss in a building's tile marks it hit too.
  for (let i = marks.destroyed; i < battle.destroyed.length; i++) {
    const unit = battle.destroyed[i]
    const size = unit.kind === 'battery' ? 20 : unit.kind === 'tank' || unit.kind === 'gravTank' ? 12 : 6
    wreck(ctx, rng, unit.x, unit.y, size)
    if (unit.kind !== 'militia') addSmoke(marks, unit.x, unit.y, battle.time, unit.kind === 'battery' ? 1.5 : 1)
    hitBuilding(battle, marks, unit.x, unit.y)
  }
  marks.destroyed = battle.destroyed.length
  // Razed buildings: scorched, and smoking for a while.
  for (let i = marks.razed; i < battle.ruins.length; i++) {
    const tile = battle.ruins[i]
    const x = ((tile % battle.side) + 0.5) * (ARENA.width / battle.side)
    const y = (Math.floor(tile / battle.side) + 0.5) * (ARENA.height / battle.side)
    scorch(ctx, x, y, Math.min(ARENA.width, ARENA.height) / battle.side * 0.4, 0.55)
    addSmoke(marks, x, y, battle.time, 1.6)
  }
  marks.razed = battle.ruins.length
  // Tracks: a faint pair of marks behind each tank, every few units it moves.
  for (const unit of battle.units) {
    if (unit.kind !== 'tank') continue
    const last = marks.tracks.get(unit.id)
    if (!last) {
      marks.tracks.set(unit.id, { x: unit.x, y: unit.y })
      continue
    }
    if (Math.hypot(unit.x - last.x, unit.y - last.y) < TRACK_STEP) continue
    const across = unit.heading + Math.PI / 2
    // Rough ground (rocks) keeps no tracks.
    if (tileAt(battle, unit.x, unit.y)?.terrain !== 'rough') {
      ctx.fillStyle = 'rgba(15, 12, 10, 0.22)'
      for (const side of [-1, 1]) {
        ctx.save()
        ctx.translate(unit.x + Math.cos(across) * side * 5, unit.y + Math.sin(across) * side * 5)
        ctx.rotate(unit.heading)
        ctx.fillRect(-2.5, -1.2, 5, 2.4)
        ctx.restore()
      }
    }
    marks.tracks.set(unit.id, { x: unit.x, y: unit.y })
  }
}

/** Draws the marks layer (in arena units). */
export function drawMarks(ctx: CanvasRenderingContext2D, battle: GroundBattle): void {
  ctx.drawImage(marksOf(battle).canvas, 0, 0, ARENA.width, ARENA.height)
}

/** Draws the smoke rising from wrecks and hit buildings (in arena units), by the battle's clock. */
export function drawSmoke(ctx: CanvasRenderingContext2D, battle: GroundBattle, still: boolean): void {
  const marks = marksOf(battle)
  for (const plume of marks.smoke) {
    const age = battle.time - plume.born
    if (age > SMOKE_SECONDS) continue
    const fade = 1 - age / SMOKE_SECONDS
    for (let k = 0; k < 4; k++) {
      // Each puff rises and drifts on a loop of its own; still frames (reduced motion) freeze them.
      const t = still ? k / 4 : (age * 0.35 + k / 4) % 1
      const x = plume.x + t * 22 + Math.sin((plume.born + k) * 3.1) * 4
      const y = plume.y - t * 38 * plume.size
      const r = (4 + t * 12) * plume.size
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(70, 70, 74, ${0.3 * (1 - t) * fade})`)
      g.addColorStop(1, 'rgba(70, 70, 74, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}
