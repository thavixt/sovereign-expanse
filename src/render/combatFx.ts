// Lasers on the galaxy map: fleets trading fire in a simulated battle, and a fleet with the Orbital
// Lances bombarding a planet. Unlike the superweapons' blasts (superweaponFx.ts) these last as long as
// the fight does, so they are drawn from `t`, a running clock in seconds, with a pattern of shots that
// repeats from `seed` and never ends. Plain Canvas 2D, drawn by the map's effect layer
// (effectLayer.ts) and the dev gallery's Effects tab.

export interface Point {
  x: number
  y: number
}

const TAU = Math.PI * 2

/**
 * How far to the side of the lane a lane battle's fleets sit, for each step back along it (0.5:
 * about 17° off the lane). The map (galaxyRenderer.ts) places them so, facing the meeting point.
 */
export const LANE_BATTLE_SIDE = 0.5

/** A number in [0, 1) from two integers, the same every time (a hash, for the pattern of shots). */
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

const css = (color: number, alpha: number) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

/** The colour mixed towards white by `amount` (0–1). */
const lighter = (color: number, amount: number) => {
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  return (mix((color >> 16) & 255) << 16) | (mix((color >> 8) & 255) << 8) | mix(color & 255)
}

function flash(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.fill()
}

/** Seconds between one fleet's shots, and how long a beam shows. */
const SHOT_EVERY = 0.28
const SHOT_SHOWS = 0.22

/**
 * One fleet firing at another in a simulated battle: short beams in its empire's colour, a few a
 * second, landing around the target (within `spread` pixels) with a small flash.
 */
export function drawBattleBeams(ctx: CanvasRenderingContext2D, shooter: Point, target: Point, t: number, color: number, seed: number, spread: number): void {
  // Fleets that met on a lane sit on top of each other: the beams cross between two points to
  // either side instead, so they still show.
  let from = shooter
  let to = target
  if (Math.hypot(target.x - shooter.x, target.y - shooter.y) < spread * 2.5) {
    const axis = (seed % 360) * (Math.PI / 180)
    const dx = Math.cos(axis) * spread * 2.4
    const dy = Math.sin(axis) * spread * 2.4
    from = { x: shooter.x + dx, y: shooter.y + dy }
    to = { x: target.x - dx, y: target.y - dy }
  }
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  const slot = Math.floor(t / SHOT_EVERY)
  for (let k = slot - 1; k <= slot; k++) {
    const start = k * SHOT_EVERY + hash(seed, k) * (SHOT_EVERY - SHOT_SHOWS)
    const age = t - start
    if (age < 0 || age > SHOT_SHOWS) continue
    const fade = 1 - age / SHOT_SHOWS
    const angle = hash(seed + 1, k) * TAU
    const off = hash(seed + 2, k) * spread
    const hit = { x: to.x + Math.cos(angle) * off, y: to.y + Math.sin(angle) * off }
    // The beam travels: its head races to the target, its tail follows.
    const head = Math.min(1, age / (SHOT_SHOWS * 0.35))
    const tail = Math.max(0, (age - SHOT_SHOWS * 0.4) / (SHOT_SHOWS * 0.6))
    const px = (f: number) => from.x + (hit.x - from.x) * f
    const py = (f: number) => from.y + (hit.y - from.y) * f
    ctx.strokeStyle = css(color, 0.6 * fade)
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.moveTo(px(tail), py(tail))
    ctx.lineTo(px(head), py(head))
    ctx.stroke()
    ctx.strokeStyle = css(lighter(color, 0.7), fade)
    ctx.lineWidth = 1.8
    ctx.stroke()
    if (head >= 1) flash(ctx, hit.x, hit.y, 4 + spread * 0.35, css(lighter(color, 0.5), 0.8 * fade))
  }
  ctx.restore()
}

/**
 * A fleet bombarding a planet with the Orbital Lances: three golden beams from the fleet converge on
 * the planet (`r` pixels across), pulsing, with a burning glow where they land and fires flaring up
 * on its surface.
 */
export function drawLanceBombardment(ctx: CanvasRenderingContext2D, from: Point, planet: Point, r: number, t: number, seed: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  const pulse = 0.75 + 0.25 * Math.sin(t * 9)
  const angle = Math.atan2(planet.y - from.y, planet.x - from.x)
  for (let i = -1; i <= 1; i++) {
    // Each beam starts a little to the side of the fleet and wanders over the planet's face.
    const sway = Math.sin(t * 1.3 + i * 2.1 + seed) * 0.25
    const sx = from.x + Math.cos(angle + Math.PI / 2) * i * r * 0.3
    const sy = from.y + Math.sin(angle + Math.PI / 2) * i * r * 0.3
    const ex = planet.x + Math.cos(angle + Math.PI / 2) * (i * 0.35 + sway) * r
    const ey = planet.y + Math.sin(angle + Math.PI / 2) * (i * 0.35 + sway) * r
    ctx.strokeStyle = `rgba(251, 146, 60, ${0.35 * pulse})`
    ctx.lineWidth = 6 * pulse
    ctx.beginPath()
    ctx.moveTo(sx, sy)
    ctx.lineTo(ex, ey)
    ctx.stroke()
    ctx.strokeStyle = `rgba(254, 243, 199, ${0.95 * pulse})`
    ctx.lineWidth = 1.8
    ctx.stroke()
    flash(ctx, ex, ey, r * 0.35 * pulse, 'rgba(254, 215, 170, 0.9)')
  }
  // The planet burns where the lances strike.
  flash(ctx, planet.x, planet.y, r * 0.9, `rgba(234, 88, 12, ${0.35 + 0.15 * pulse})`)
  // Fires flaring up across the surface: each lives a moment, then another starts elsewhere.
  for (let i = 0; i < 4; i++) {
    const cycle = 0.7 + hash(seed, i) * 0.6
    const k = Math.floor((t + i * 0.37) / cycle)
    const age = ((t + i * 0.37) % cycle) / cycle
    const a = hash(seed + i, k) * TAU
    const d = Math.sqrt(hash(seed - i, k)) * r * 0.5
    flash(ctx, planet.x + Math.cos(a) * d, planet.y + Math.sin(a) * d, r * 0.25 * (0.5 + age), `rgba(253, 224, 71, ${0.8 * (1 - age)})`)
  }
  ctx.restore()
}

/** A fleet marker as the map draws it (an arrowhead), for the dev gallery's scenes. */
export function drawFleetIcon(ctx: CanvasRenderingContext2D, at: Point, size: number, angle: number, color: number): void {
  const point = (a: number, r: number): [number, number] => [at.x + Math.cos(angle + a) * r, at.y + Math.sin(angle + a) * r]
  ctx.beginPath()
  ctx.moveTo(...point(0, size))
  ctx.lineTo(...point(2.5, size * 0.85))
  ctx.lineTo(...point(Math.PI, size * 0.25))
  ctx.lineTo(...point(-2.5, size * 0.85))
  ctx.closePath()
  ctx.fillStyle = css(color, 1)
  ctx.fill()
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)'
  ctx.lineWidth = 1.2
  ctx.stroke()
}
