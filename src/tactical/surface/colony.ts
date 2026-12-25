// The colony on the ground battle's battlefield, stage 2 of docs/GROUND.md: its roads (roads.ts; only for show) drawn in
// the world's style, and small details on empty ground near them (fields, solar panels, cargo…), so the colony looks
// lived in. Drawn into the battlefield's still background by terrain.ts. Plain canvas code with no game state.

import type { Rng } from '../../game/rng'
import type { PlanetType } from '../../game/types'
import type { Battlefield } from './terrain'
import { roadNetwork } from './roads'

interface RoadStyle {
  /** The road, its edge (or banks), and the centre line (none for tracks and walkways). */
  surface: string
  edge: string
  centre: string | null
  /** Width as a share of a tile's shorter side. */
  width: number
}

const PAVED: RoadStyle = { surface: '#3a3e44', edge: '#5a5f67', centre: 'rgba(214, 200, 140, 0.45)', width: 0.15 }
const ROADS: Record<PlanetType, RoadStyle> = {
  terran: PAVED,
  // Walkways between the platforms, over the shallows.
  ocean: { surface: '#56636d', edge: 'rgba(200, 225, 240, 0.35)', centre: null, width: 0.1 },
  desert: { surface: '#6a5638', edge: '#8a7350', centre: 'rgba(240, 220, 170, 0.3)', width: 0.15 },
  // Ploughed roads between snow banks.
  ice: { surface: '#46525d', edge: 'rgba(210, 225, 235, 0.45)', centre: 'rgba(214, 200, 140, 0.35)', width: 0.15 },
  barren: PAVED,
  volcanic: { surface: '#2e2a28', edge: '#4a4440', centre: 'rgba(240, 160, 80, 0.35)', width: 0.15 },
  toxic: { surface: '#3a3d2e', edge: '#55583f', centre: 'rgba(200, 230, 110, 0.35)', width: 0.15 },
  // Cleared tracks through the growth.
  verdant: { surface: '#4f4330', edge: 'rgba(30, 20, 10, 0.35)', centre: null, width: 0.13 },
  crystal: { surface: '#3d3848', edge: '#5e5672', centre: 'rgba(220, 190, 255, 0.4)', width: 0.15 },
  gas: PAVED,
}

type Detail = 'field' | 'solar' | 'crates' | 'pad' | 'pipes' | 'tanks' | 'vents'

/** What an empty, lived-in tile may hold on each world. */
const DETAILS: Record<PlanetType, Detail[]> = {
  terran: ['field', 'solar', 'crates', 'pad'],
  ocean: ['crates', 'pad', 'solar'],
  desert: ['solar', 'crates', 'pipes', 'pad'],
  ice: ['vents', 'crates', 'pad'],
  barren: ['solar', 'pad', 'crates'],
  volcanic: ['pipes', 'crates', 'pad'],
  toxic: ['tanks', 'pipes', 'crates'],
  verdant: ['field', 'crates'],
  crystal: ['pad', 'solar', 'crates'],
  gas: ['crates'],
}

/** The share of empty plain tiles near a road that get a detail. */
const LIVED_IN = 0.7

const centreOf = (side: number, w: number, h: number, i: number) => ({ x: (i % side) * w + w / 2, y: Math.floor(i / side) * h + h / 2 })

/** The roads, in the world's style: the edge (or banks) first, then the surface, then the centre line. */
function drawRoads(ctx: CanvasRenderingContext2D, field: Battlefield, segments: [number, number][], w: number, h: number): void {
  const style = ROADS[field.planetType]
  const width = Math.min(w, h) * style.width
  const path = () => {
    ctx.beginPath()
    for (const [a, b] of segments) {
      const p = centreOf(field.side, w, h, a)
      const q = centreOf(field.side, w, h, b)
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
  }
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  path()
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.lineWidth = width * 1.6
  ctx.stroke()
  ctx.strokeStyle = style.edge
  ctx.lineWidth = width * 1.3
  ctx.stroke()
  ctx.strokeStyle = style.surface
  ctx.lineWidth = width
  ctx.stroke()
  if (style.centre) {
    ctx.setLineDash([width * 0.6, width * 0.7])
    ctx.lineCap = 'butt'
    ctx.strokeStyle = style.centre
    ctx.lineWidth = Math.max(1, width * 0.08)
    ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()
}

/** One small detail centred at (x, y), `s` across. */
function drawDetail(ctx: CanvasRenderingContext2D, rng: Rng, detail: Detail, x: number, y: number, s: number, type: PlanetType): void {
  const shadow = (fn: () => void) => {
    ctx.save()
    ctx.translate(s * 0.08, s * 0.1)
    ctx.globalAlpha = 0.3
    ctx.fillStyle = '#000'
    fn()
    ctx.restore()
  }
  switch (detail) {
    case 'field': {
      // Crop rows.
      const [a, b] = type === 'verdant' ? ['#2f6b35', '#3c7f40'] : ['#5f7a33', '#7a8f3a']
      const fw = s
      const fh = s * 0.8
      for (let r = 0; r < 6; r++) {
        ctx.fillStyle = r % 2 ? a : b
        ctx.fillRect(x - fw / 2, y - fh / 2 + (r * fh) / 6, fw, fh / 6)
      }
      ctx.strokeStyle = 'rgba(30, 25, 10, 0.4)'
      ctx.lineWidth = 1
      ctx.strokeRect(x - fw / 2, y - fh / 2, fw, fh)
      break
    }
    case 'solar': {
      const pw = s
      const ph = s * 0.6
      shadow(() => ctx.fillRect(x - pw / 2, y - ph / 2, pw, ph))
      ctx.fillStyle = '#1e3a5f'
      ctx.fillRect(x - pw / 2, y - ph / 2, pw, ph)
      ctx.strokeStyle = 'rgba(160, 200, 240, 0.45)'
      ctx.lineWidth = 1
      for (let c = 1; c < 4; c++) {
        ctx.beginPath()
        ctx.moveTo(x - pw / 2 + (c * pw) / 4, y - ph / 2)
        ctx.lineTo(x - pw / 2 + (c * pw) / 4, y + ph / 2)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.moveTo(x - pw / 2, y)
      ctx.lineTo(x + pw / 2, y)
      ctx.stroke()
      ctx.strokeStyle = '#94a3b8'
      ctx.strokeRect(x - pw / 2, y - ph / 2, pw, ph)
      break
    }
    case 'crates': {
      const c = s * 0.32
      for (let k = 0; k < 3; k++) {
        const cx = x + (k - 1) * c * 1.1
        const cy = y + (k === 1 ? -c * 0.5 : c * 0.2)
        shadow(() => ctx.fillRect(cx - c / 2, cy - c / 2, c, c))
        ctx.fillStyle = rng.pick(['#8a6a3a', '#5b6b7a', '#7a4a3a', '#6b7a4a'])
        ctx.fillRect(cx - c / 2, cy - c / 2, c, c)
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)'
        ctx.lineWidth = 1
        ctx.strokeRect(cx - c / 2, cy - c / 2, c, c)
      }
      break
    }
    case 'pad': {
      const r = s * 0.5
      ctx.fillStyle = 'rgba(15, 20, 30, 0.7)'
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'
      ctx.lineWidth = Math.max(1, r * 0.08)
      ctx.beginPath()
      ctx.arc(x, y, r * 0.8, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)'
      ctx.beginPath()
      ctx.moveTo(x - r * 0.3, y - r * 0.35)
      ctx.lineTo(x - r * 0.3, y + r * 0.35)
      ctx.moveTo(x + r * 0.3, y - r * 0.35)
      ctx.lineTo(x + r * 0.3, y + r * 0.35)
      ctx.moveTo(x - r * 0.3, y)
      ctx.lineTo(x + r * 0.3, y)
      ctx.stroke()
      break
    }
    case 'pipes': {
      ctx.strokeStyle = '#6b7280'
      ctx.lineWidth = Math.max(1.5, s * 0.08)
      for (const dy of [-s * 0.15, s * 0.15]) {
        ctx.beginPath()
        ctx.moveTo(x - s / 2, y + dy)
        ctx.lineTo(x + s / 2, y + dy)
        ctx.stroke()
      }
      ctx.fillStyle = '#9ca3af'
      for (const dx of [-s * 0.3, 0, s * 0.3]) ctx.fillRect(x + dx - s * 0.04, y - s * 0.22, s * 0.08, s * 0.44)
      break
    }
    case 'tanks': {
      for (const dx of [-s * 0.25, s * 0.25]) {
        const r = s * 0.22
        shadow(() => {
          ctx.beginPath()
          ctx.arc(x + dx, y, r, 0, Math.PI * 2)
          ctx.fill()
        })
        ctx.fillStyle = type === 'toxic' ? '#4d5a2a' : '#5b6470'
        ctx.beginPath()
        ctx.arc(x + dx, y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
        ctx.beginPath()
        ctx.arc(x + dx - r * 0.3, y - r * 0.3, r * 0.4, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'vents': {
      ctx.fillStyle = '#3f4a54'
      ctx.beginPath()
      ctx.arc(x, y, s * 0.18, 0, Math.PI * 2)
      ctx.fill()
      const g = ctx.createRadialGradient(x, y - s * 0.2, 0, x, y - s * 0.2, s * 0.5)
      g.addColorStop(0, 'rgba(240, 245, 250, 0.35)')
      g.addColorStop(1, 'rgba(240, 245, 250, 0)')
      ctx.fillStyle = g
      ctx.fillRect(x - s * 0.5, y - s * 0.7, s, s)
      break
    }
  }
}

/** The colony's roads and lived-in ground. Uses its own random stream, so the ground beneath stays as it was. */
export function drawColony(ctx: CanvasRenderingContext2D, rng: Rng, field: Battlefield, w: number, h: number): void {
  const network = roadNetwork(field.side, field.tiles)
  if (!network) return
  drawRoads(ctx, field, network.segments, w, h)
  // Tiles on a road, and those beside one.
  const onRoad = new Set(network.segments.flat())
  const near = (i: number) => {
    const x = i % field.side
    const y = Math.floor(i / field.side)
    return onRoad.has(i) || [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => {
      const nx = x + dx
      const ny = y + dy
      return nx >= 0 && ny >= 0 && nx < field.side && ny < field.side && onRoad.has(ny * field.side + nx)
    })
  }
  const options = DETAILS[field.planetType]
  field.tiles.forEach((tile, i) => {
    if (tile.building || tile.terrain !== 'plain' || !near(i) || !rng.chance(LIVED_IN)) return
    const c = centreOf(field.side, w, h, i)
    // In a corner of the tile, clear of the road through its middle.
    const dx = (rng.chance(0.5) ? -1 : 1) * w * 0.26
    const dy = (rng.chance(0.5) ? -1 : 1) * h * 0.24
    drawDetail(ctx, rng, rng.pick(options), c.x + dx, c.y + dy, Math.min(w, h) * 0.36, field.planetType)
  })
}
