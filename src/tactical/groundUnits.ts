// The units of 2D ground battles, by species: what an invader's tank and a defender's militia
// look like. Drawn at the origin facing +x; the caller translates and rotates. The same rules apply
// to every species' units underneath.
import { DEFAULT_SPECIES, type SpeciesId } from '../game/data/species'

export type GroundUnitKind = 'tank' | 'militia'

const DARK = '#0f172a'
const LIGHT = '#e2e8f0'
const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

function poly(ctx: CanvasRenderingContext2D, points: readonly (readonly [number, number])[], s: number) {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * s, y * s) : ctx.lineTo(x * s, y * s)))
  ctx.closePath()
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
}

function strokeLines(ctx: CanvasRenderingContext2D, lines: readonly (readonly [number, number, number, number])[], s: number) {
  ctx.beginPath()
  for (const [x1, y1, x2, y2] of lines) {
    ctx.moveTo(x1 * s, y1 * s)
    ctx.lineTo(x2 * s, y2 * s)
  }
  ctx.stroke()
}

type Drawer = (ctx: CanvasRenderingContext2D, s: number, color: number) => void

const UNITS: Record<SpeciesId, Record<GroundUnitKind, Drawer>> = {
  // A tracked tank with a turret; militia are soldiers with rifles.
  concord: {
    tank: (ctx, s, color) => {
      ctx.fillStyle = DARK
      ctx.fillRect(-s, -s * 0.75, s * 2, s * 1.5)
      ctx.fillStyle = css(color)
      ctx.fillRect(-s * 0.85, -s * 0.55, s * 1.7, s * 1.1)
      ctx.fillStyle = css(color, 0.6)
      circle(ctx, 0, 0, s * 0.45)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.fillStyle = LIGHT
      ctx.fillRect(s * 0.3, -1.5, s * 1.1, 3)
    },
    militia: (ctx, s, color) => {
      ctx.fillStyle = css(color)
      circle(ctx, 0, 0, s)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.fillStyle = LIGHT
      ctx.fillRect(s * 0.4, -1, s, 2)
    },
  },
  // A great armoured beetle with mandibles; militia are a swarm of small bugs.
  brood: {
    tank: (ctx, s, color) => {
      ctx.strokeStyle = DARK
      ctx.lineWidth = 2
      strokeLines(ctx, [[0.3, 0.4, 0.5, 1], [-0.1, 0.5, -0.1, 1.05], [-0.5, 0.4, -0.7, 1], [0.3, -0.4, 0.5, -1], [-0.1, -0.5, -0.1, -1.05], [-0.5, -0.4, -0.7, -1]], s)
      ctx.fillStyle = css(color)
      ctx.beginPath()
      ctx.ellipse(-0.1 * s, 0, s * 0.85, s * 0.6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
      strokeLines(ctx, [[-0.1, -0.6, -0.1, 0.6]], s)
      ctx.fillStyle = css(color, 0.7)
      circle(ctx, s * 0.75, 0, s * 0.3)
      ctx.fill()
      ctx.strokeStyle = LIGHT
      ctx.lineWidth = 2
      strokeLines(ctx, [[0.95, 0.15, 1.35, 0.3], [0.95, -0.15, 1.35, -0.3]], s)
    },
    militia: (ctx, s, color) => {
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      strokeLines(ctx, [[0.2, 0.5, 0.5, 1.1], [-0.3, 0.5, -0.6, 1.1], [0.2, -0.5, 0.5, -1.1], [-0.3, -0.5, -0.6, -1.1]], s)
      ctx.fillStyle = css(color)
      ctx.beginPath()
      ctx.ellipse(0, 0, s, s * 0.7, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = LIGHT
      strokeLines(ctx, [[0.9, 0.2, 1.4, 0.35], [0.9, -0.2, 1.4, -0.35]], s)
    },
  },
  // A slow faceted walker firing a crystal shard; militia are small shards.
  lithari: {
    tank: (ctx, s, color) => {
      ctx.fillStyle = css(color)
      poly(ctx, [[1, 0], [0.2, 0.8], [-0.9, 0.55], [-0.9, -0.55], [0.2, -0.8]], s)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
      strokeLines(ctx, [[0.2, 0.8, 0.1, 0], [0.2, -0.8, 0.1, 0], [-0.9, 0.55, 0.1, 0], [-0.9, -0.55, 0.1, 0]], s)
      ctx.fillStyle = LIGHT
      poly(ctx, [[1.5, 0], [0.7, 0.12], [0.7, -0.12]], s)
      ctx.fill()
    },
    militia: (ctx, s, color) => {
      ctx.fillStyle = css(color)
      poly(ctx, [[1.2, 0], [-0.8, 0.85], [-0.4, 0], [-0.8, -0.85]], s)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
    },
  },
  // A hover skimmer on a ring of spray; militia are droplets.
  tidebound: {
    tank: (ctx, s, color) => {
      ctx.fillStyle = 'rgba(94, 234, 212, 0.3)'
      circle(ctx, 0, 0, s * 1.05)
      ctx.fill()
      ctx.fillStyle = css(color)
      ctx.beginPath()
      ctx.moveTo(s, 0)
      ctx.quadraticCurveTo(s * 0.2, s * 0.7, -s * 0.8, s * 0.35)
      ctx.lineTo(-s * 0.8, -s * 0.35)
      ctx.quadraticCurveTo(s * 0.2, -s * 0.7, s, 0)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.fillStyle = css(color, 0.6)
      circle(ctx, -s * 0.05, 0, s * 0.3)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = LIGHT
      ctx.fillRect(s * 0.2, -1.2, s * 1.1, 2.4)
    },
    militia: (ctx, s, color) => {
      ctx.fillStyle = css(color)
      ctx.beginPath()
      ctx.moveTo(s * 1.3, 0)
      ctx.quadraticCurveTo(s * 0.3, s * 0.95, -s * 0.6, s * 0.55)
      ctx.arc(-s * 0.35, 0, s * 0.6, Math.PI * 0.6, Math.PI * 1.4)
      ctx.quadraticCurveTo(s * 0.3, -s * 0.95, s * 1.3, 0)
      ctx.fill()
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.stroke()
    },
  },
  // A four-legged mech with a boxy turret; militia are small drones with a single eye.
  choir: {
    tank: (ctx, s, color) => {
      ctx.fillStyle = DARK
      for (const [x, y] of [[0.65, 0.65], [0.65, -0.65], [-0.65, 0.65], [-0.65, -0.65]]) ctx.fillRect((x - 0.25) * s, (y - 0.25) * s, s * 0.5, s * 0.5)
      ctx.fillStyle = css(color)
      ctx.fillRect(-s * 0.7, -s * 0.6, s * 1.4, s * 1.2)
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.strokeRect(-s * 0.7, -s * 0.6, s * 1.4, s * 1.2)
      ctx.fillStyle = css(color, 0.6)
      ctx.fillRect(-s * 0.35, -s * 0.35, s * 0.7, s * 0.7)
      ctx.strokeRect(-s * 0.35, -s * 0.35, s * 0.7, s * 0.7)
      ctx.fillStyle = LIGHT
      ctx.fillRect(s * 0.35, -1.5, s * 1.05, 3)
    },
    militia: (ctx, s, color) => {
      ctx.fillStyle = css(color)
      ctx.fillRect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.7)
      ctx.strokeStyle = DARK
      ctx.lineWidth = 1.2
      ctx.strokeRect(-s * 0.85, -s * 0.85, s * 1.7, s * 1.7)
      ctx.fillStyle = 'rgba(251, 146, 60, 0.95)'
      circle(ctx, s * 0.35, 0, s * 0.3)
      ctx.fill()
      ctx.fillStyle = LIGHT
      ctx.fillRect(s * 0.85, -1, s * 0.6, 2)
    },
  },
}

/** Draws a ground unit of a species (the default species' without one) in its empire's colour. */
export function drawGroundUnit(ctx: CanvasRenderingContext2D, kind: GroundUnitKind, size: number, color: number, species: SpeciesId = DEFAULT_SPECIES) {
  UNITS[species][kind](ctx, size, color)
}
