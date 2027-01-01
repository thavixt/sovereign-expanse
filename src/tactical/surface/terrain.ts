// The ground battle's battlefield, stage 1 of docs/GROUND.md: the ground by planet type, terrain that shows its rule
// (rough tiles as obstacles, ore as mineral veins) and the land beyond the grid. Everything that doesn't move is drawn
// once per battle (and view size) into an offscreen canvas, which groundDraw.ts copies each frame. Details come from a
// seeded generator (the planet's id), so a world always looks the same. The planet view draws the same surface, its
// tiles square (colonySurface). Plain canvas code with no game state.

import { Rng, seedFromString } from '../../game/rng'
import type { BuildingType, PlanetType, StarType, Terrain } from '../../game/types'
import { STAR_COLORS } from '../../game/data/galaxy'
import type { View } from '../draw'
import { ARENA } from '../engine'
import { drawColony } from './colony'
import { drawBuilding } from './buildings'
import type { SpeciesId } from '../../game/data/species'

/** Whose colony it is: their colour and species (for the buildings' look). */
export interface Owner {
  color: number
  species?: SpeciesId
}

/** What the background needs from a battle. */
export interface Battlefield {
  planetType: PlanetType
  /** The system's star, whose light tints the ground (absent: none). */
  star?: StarType
  seed: string
  side: number
  tiles: readonly { terrain: Terrain; building: BuildingType | null }[]
  /** Tiles whose building is drawn every frame instead (a ground battle's firing Defense Batteries). */
  liveTiles?: readonly number[]
  /** Tiles whose building has been razed in the fight: rubble instead (the background is drawn again when one falls). */
  ruins?: readonly number[]
  /** Buildings queued but not built yet (the planet view): drawn faint on their tiles. */
  planned?: readonly { tile: number; building: BuildingType }[]
  /** Defense turrets (the planet view; in a battle they are units): at a corner of a tile's building, queued ones faint. */
  turrets?: readonly { tile: number; corner: number; planned: boolean }[]
}

/** The area a surface is painted in, in its own units: the battle's arena, or a square for the planet view. */
interface PaintSize {
  width: number
  height: number
}

interface Palette {
  /** The ground's base colour and two to mottle it with. */
  ground: [string, string, string]
  /** Rough ground: its rocks (fill, light edge, shadow). */
  rock: [string, string, string]
  /** Ore: the mineral's colour. */
  ore: string
}

/** Muted on purpose: the fighting has to stay readable on top. */
const PALETTES: Record<PlanetType, Palette> = {
  terran: { ground: ['#2b4628', '#345530', '#223a1f'], rock: ['#4b4a44', '#6b6a62', '#2b2a26'], ore: '#c9a227' },
  ocean: { ground: ['#123a55', '#16496b', '#0d2f46'], rock: ['#2c3e44', '#4a6168', '#17242a'], ore: '#e0c060' },
  desert: { ground: ['#7d6038', '#8c6c40', '#6b512f'], rock: ['#6b5638', '#8a7350', '#43361f'], ore: '#e2b259' },
  ice: { ground: ['#61737f', '#6c7f8c', '#566773'], rock: ['#8ba2b2', '#c6d8e4', '#4b5e6b'], ore: '#7fd4e6' },
  barren: { ground: ['#55514c', '#5f5b55', '#48443f'], rock: ['#46423d', '#6a655e', '#2a2724'], ore: '#c08a4a' },
  volcanic: { ground: ['#2a2220', '#332825', '#1f1816'], rock: ['#1c1715', '#3d332f', '#0b0908'], ore: '#e8d44a' },
  toxic: { ground: ['#454a20', '#515726', '#383c19'], rock: ['#3a3a28', '#56563e', '#201f14'], ore: '#b8e04a' },
  verdant: { ground: ['#1c4524', '#22532b', '#16391d'], rock: ['#3c4434', '#5a6450', '#20261b'], ore: '#d9b44a' },
  crystal: { ground: ['#463f54', '#51495f', '#3a3446'], rock: ['#5b5170', '#8a7ca8', '#2d2738'], ore: '#e0b8ff' },
  // Gas giants are never fought on; drawn as barren just in case.
  gas: { ground: ['#55514c', '#5f5b55', '#48443f'], rock: ['#46423d', '#6a655e', '#2a2724'], ore: '#c08a4a' },
}

/** Faint grid lines, the grid's edge, and the dimming of the land beyond it. */
const GRID_LINE = 'rgba(255, 255, 255, 0.05)'
const GRID_EDGE = 'rgba(255, 255, 255, 0.16)'
const BEYOND = 'rgba(2, 6, 23, 0.4)'
/** How strongly the star's light tints the battlefield (soft light). */
const STAR_LIGHT = 0.35

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Mottling: soft blotches of the palette's other colours over the base. */
function mottle(ctx: CanvasRenderingContext2D, rng: Rng, r: Rect, palette: Palette, density = 1): void {
  ctx.fillStyle = palette.ground[0]
  ctx.fillRect(r.x, r.y, r.w, r.h)
  const n = Math.round(((r.w * r.h) / 2600) * density)
  for (let i = 0; i < n; i++) {
    const x = r.x + rng.range(0, r.w)
    const y = r.y + rng.range(0, r.h)
    const radius = rng.range(18, 60)
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius)
    const color = rng.chance(0.5) ? palette.ground[1] : palette.ground[2]
    g.addColorStop(0, color)
    g.addColorStop(1, `${color}00`)
    ctx.globalAlpha = rng.range(0.35, 0.75)
    ctx.fillStyle = g
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  ctx.globalAlpha = 1
}

/** An irregular rock with a light edge towards the upper left and a shadow below. */
function boulder(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, r: number, [fill, light, dark]: Palette['rock']): void {
  const points = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2
    const d = r * rng.range(0.7, 1.1)
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8] as const
  })
  const shape = (dx: number, dy: number) => {
    ctx.beginPath()
    points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px + dx, py + dy) : ctx.lineTo(px + dx, py + dy)))
    ctx.closePath()
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
  shape(r * 0.25, r * 0.3)
  ctx.fill()
  ctx.fillStyle = fill
  shape(0, 0)
  ctx.fill()
  ctx.strokeStyle = light
  ctx.lineWidth = Math.max(1, r * 0.12)
  ctx.beginPath()
  points.slice(3, 7).forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
  ctx.stroke()
  ctx.strokeStyle = dark
  ctx.beginPath()
  points.slice(0, 4).forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
  ctx.stroke()
}

/** A wandering line from (x, y). */
function wander(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, steps: number, step: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y)
  let angle = rng.range(0, Math.PI * 2)
  for (let i = 0; i < steps; i++) {
    angle += rng.range(-0.8, 0.8)
    x += Math.cos(angle) * step
    y += Math.sin(angle) * step
    ctx.lineTo(x, y)
  }
  ctx.stroke()
}

/** The world's own details over its ground (tufts, ripples, craters, fissures…). */
function details(ctx: CanvasRenderingContext2D, rng: Rng, r: Rect, type: PlanetType, palette: Palette): void {
  const area = (r.w * r.h) / 10000
  const at = () => [r.x + rng.range(0, r.w), r.y + rng.range(0, r.h)] as const
  switch (type) {
    case 'terran': {
      ctx.strokeStyle = 'rgba(110, 160, 90, 0.35)'
      ctx.lineWidth = 1.2
      for (let i = 0; i < area * 40; i++) {
        const [x, y] = at()
        ctx.beginPath()
        ctx.moveTo(x - 2, y)
        ctx.lineTo(x, y - 4)
        ctx.lineTo(x + 2, y)
        ctx.stroke()
      }
      for (let i = 0; i < area * 6; i++) {
        const [x, y] = at()
        ctx.fillStyle = rng.pick(['rgba(230, 210, 110, 0.6)', 'rgba(210, 150, 190, 0.6)'])
        ctx.fillRect(x, y, 2, 2)
      }
      for (let i = 0; i < area * 0.8; i++) {
        const [x, y] = at()
        const s = rng.range(6, 10)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
        ctx.beginPath()
        ctx.arc(x + s * 0.3, y + s * 0.35, s, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#1f3d1c'
        ctx.beginPath()
        ctx.arc(x, y, s, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(120, 170, 95, 0.35)'
        ctx.beginPath()
        ctx.arc(x - s * 0.3, y - s * 0.3, s * 0.5, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'ocean': {
      ctx.strokeStyle = 'rgba(170, 215, 245, 0.16)'
      ctx.lineWidth = 1.2
      for (let i = 0; i < area * 18; i++) {
        const [x, y] = at()
        ctx.beginPath()
        ctx.arc(x, y, rng.range(5, 12), Math.PI * 1.15, Math.PI * 1.85)
        ctx.stroke()
      }
      break
    }
    case 'desert': {
      ctx.lineWidth = 1.5
      for (let i = 0; i < area * 5; i++) {
        const [x, y] = at()
        const len = rng.range(40, 110)
        ctx.strokeStyle = rng.chance(0.5) ? 'rgba(255, 228, 175, 0.16)' : 'rgba(60, 40, 20, 0.18)'
        ctx.beginPath()
        for (let t = 0; t <= len; t += 4) {
          const py = y + Math.sin((t / len) * Math.PI * 2) * 3
          if (t === 0) ctx.moveTo(x + t, py)
          else ctx.lineTo(x + t, py)
        }
        ctx.stroke()
      }
      for (let i = 0; i < area * 3; i++) {
        const [x, y] = at()
        boulder(ctx, rng, x, y, rng.range(1.5, 3), palette.rock)
      }
      break
    }
    case 'ice': {
      for (let i = 0; i < area * 3; i++) {
        const [x, y] = at()
        const g = ctx.createRadialGradient(x, y, 0, x, y, 30)
        g.addColorStop(0, 'rgba(220, 232, 242, 0.12)')
        g.addColorStop(1, 'rgba(230, 240, 250, 0)')
        ctx.fillStyle = g
        ctx.fillRect(x - 30, y - 30, 60, 60)
      }
      ctx.strokeStyle = 'rgba(55, 75, 95, 0.35)'
      ctx.lineWidth = 1
      for (let i = 0; i < area * 2.5; i++) {
        const [x, y] = at()
        wander(ctx, rng, x, y, 5, rng.range(6, 12))
      }
      break
    }
    case 'barren': {
      for (let i = 0; i < area * 2.5; i++) {
        const [x, y] = at()
        const s = rng.range(4, 14)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
        ctx.beginPath()
        ctx.arc(x, y, s, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
        ctx.lineWidth = Math.max(1, s * 0.2)
        ctx.beginPath()
        ctx.arc(x, y, s, Math.PI * 0.1, Math.PI * 1.1)
        ctx.stroke()
      }
      for (let i = 0; i < area * 2; i++) {
        const [x, y] = at()
        boulder(ctx, rng, x, y, rng.range(1.5, 3.5), palette.rock)
      }
      break
    }
    case 'volcanic': {
      ctx.strokeStyle = 'rgba(70, 35, 28, 0.6)'
      ctx.lineWidth = 10
      for (let i = 0; i < area * 0.35; i++) {
        const [x, y] = at()
        wander(ctx, rng, x, y, 6, 18)
      }
      ctx.save()
      ctx.shadowColor = 'rgba(251, 146, 60, 0.8)'
      ctx.shadowBlur = 6
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.7)'
      ctx.lineWidth = 1.4
      for (let i = 0; i < area * 0.6; i++) {
        const [x, y] = at()
        wander(ctx, rng, x, y, 4, rng.range(6, 12))
      }
      ctx.restore()
      break
    }
    case 'toxic': {
      for (let i = 0; i < area * 1.4; i++) {
        const [x, y] = at()
        const s = rng.range(6, 16)
        const g = ctx.createRadialGradient(x, y, 0, x, y, s * 1.6)
        g.addColorStop(0, 'rgba(190, 240, 90, 0.5)')
        g.addColorStop(0.6, 'rgba(140, 190, 50, 0.35)')
        g.addColorStop(1, 'rgba(140, 190, 50, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.ellipse(x, y, s * 1.6, s, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < area * 2; i++) {
        const [x, y] = at()
        ctx.fillStyle = 'rgba(40, 30, 15, 0.8)'
        ctx.beginPath()
        ctx.arc(x, y, rng.range(1.5, 3), 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'verdant': {
      for (let i = 0; i < area * 30; i++) {
        const [x, y] = at()
        ctx.fillStyle = rng.pick(['rgba(20, 60, 28, 0.5)', 'rgba(45, 110, 55, 0.35)', 'rgba(12, 40, 18, 0.5)'])
        ctx.beginPath()
        ctx.arc(x, y, rng.range(3, 9), 0, Math.PI * 2)
        ctx.fill()
      }
      for (let i = 0; i < area * 5; i++) {
        const [x, y] = at()
        ctx.fillStyle = rng.pick(['rgba(240, 120, 160, 0.6)', 'rgba(250, 220, 110, 0.6)'])
        ctx.fillRect(x, y, 2, 2)
      }
      break
    }
    case 'crystal': {
      for (let i = 0; i < area * 5; i++) {
        const [x, y] = at()
        const s = rng.range(2, 6)
        ctx.fillStyle = 'rgba(200, 170, 240, 0.45)'
        ctx.beginPath()
        ctx.moveTo(x, y - s * 1.6)
        ctx.lineTo(x + s * 0.6, y)
        ctx.lineTo(x, y + s * 0.5)
        ctx.lineTo(x - s * 0.6, y)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'
        ctx.fillRect(x - 0.5, y - s * 1.2, 1, s)
      }
      break
    }
    case 'gas':
      break
  }
}

/** A tile's terrain over the ground: rough as obstacles, ore as mineral veins; on an ocean world, the colony's platforms. */
function terrain(ctx: CanvasRenderingContext2D, rng: Rng, r: Rect, kind: Terrain, type: PlanetType, palette: Palette): void {
  if (type === 'ocean' && kind !== 'rough') {
    // The colony stands on platforms above the shallows.
    const inset = Math.min(r.w, r.h) * 0.06
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
    ctx.fillRect(r.x + inset + 4, r.y + inset + 5, r.w - inset * 2, r.h - inset * 2)
    ctx.fillStyle = '#34444f'
    ctx.fillRect(r.x + inset, r.y + inset, r.w - inset * 2, r.h - inset * 2)
    ctx.strokeStyle = 'rgba(200, 225, 240, 0.18)'
    ctx.lineWidth = 2
    ctx.strokeRect(r.x + inset + 1, r.y + inset + 1, r.w - inset * 2 - 2, r.h - inset * 2 - 2)
  }
  if (kind === 'rough') {
    // An obstacle: the tile darkened, then rocks (or a thicket) over it.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
    ctx.fillRect(r.x, r.y, r.w, r.h)
    const scale = Math.min(r.w, r.h)
    if (type === 'verdant') {
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = rng.pick(['#0f2d15', '#16391d', '#1f4a26'])
        ctx.beginPath()
        ctx.arc(r.x + rng.range(0.1, 0.9) * r.w, r.y + rng.range(0.1, 0.9) * r.h, scale * rng.range(0.07, 0.15), 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const rocks = type === 'verdant' ? 3 : 7
    for (let i = 0; i < rocks; i++) {
      boulder(ctx, rng, r.x + rng.range(0.18, 0.82) * r.w, r.y + rng.range(0.2, 0.8) * r.h, scale * rng.range(0.07, 0.16), palette.rock)
    }
    if (type === 'ocean') {
      ctx.strokeStyle = 'rgba(220, 240, 255, 0.22)'
      ctx.lineWidth = 1.5
      for (let i = 0; i < 5; i++) {
        ctx.beginPath()
        ctx.arc(r.x + rng.range(0.2, 0.8) * r.w, r.y + rng.range(0.2, 0.8) * r.h, scale * rng.range(0.1, 0.2), 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  } else if (kind === 'ore') {
    // Mineral veins, and an outcrop or two catching the light.
    ctx.strokeStyle = palette.ore
    ctx.globalAlpha = 0.55
    ctx.lineWidth = 2.5
    for (let i = 0; i < 4; i++) wander(ctx, rng, r.x + rng.range(0.15, 0.85) * r.w, r.y + rng.range(0.2, 0.8) * r.h, 4, Math.min(r.w, r.h) * 0.08)
    ctx.globalAlpha = 1
    for (let i = 0; i < 3; i++) {
      const x = r.x + rng.range(0.2, 0.8) * r.w
      const y = r.y + rng.range(0.25, 0.75) * r.h
      const s = Math.min(r.w, r.h) * rng.range(0.04, 0.07)
      boulder(ctx, rng, x, y, s, [palette.ore, '#fff7d6', palette.rock[2]])
    }
  }
}

/** Draws the still battlefield in arena units: the ground over `area` (the whole visible view), the grid's terrain, lines and buildings. */
function paint(ctx: CanvasRenderingContext2D, field: Battlefield, area: Rect, owner: Owner, size: PaintSize = ARENA): void {
  const palette = PALETTES[field.planetType]
  const rng = new Rng(seedFromString(`${field.seed}:ground`))
  mottle(ctx, rng, area, palette)
  details(ctx, rng, area, field.planetType, palette)

  const w = size.width / field.side
  const h = size.height / field.side
  field.tiles.forEach((tile, i) => {
    const r = { x: (i % field.side) * w, y: Math.floor(i / field.side) * h, w, h }
    terrain(ctx, rng, r, tile.terrain, field.planetType, palette)
  })
  // The colony's roads and lived-in ground (stage 2; colony.ts), from a stream of their own.
  drawColony(ctx, new Rng(seedFromString(`${field.seed}:colony`)), field, w, h)

  // The land beyond the colony, dimmed: units can't leave the grid.
  ctx.fillStyle = BEYOND
  ctx.fillRect(area.x, area.y, area.w, -area.y)
  ctx.fillRect(area.x, size.height, area.w, area.y + area.h - size.height)
  ctx.fillRect(area.x, 0, -area.x, size.height)
  ctx.fillRect(size.width, 0, area.x + area.w - size.width, size.height)

  ctx.strokeStyle = GRID_LINE
  ctx.lineWidth = 1
  for (let c = 1; c < field.side; c++) {
    ctx.beginPath()
    ctx.moveTo(c * w, 0)
    ctx.lineTo(c * w, size.height)
    ctx.moveTo(0, c * h)
    ctx.lineTo(size.width, c * h)
    ctx.stroke()
  }
  ctx.strokeStyle = GRID_EDGE
  ctx.lineWidth = 2
  ctx.strokeRect(0, 0, size.width, size.height)

  // The buildings, drawn in their owner's architecture and colour (stage 3; buildings.ts), from a stream of their own.
  const buildingRng = new Rng(seedFromString(`${field.seed}:buildings`))
  const buildingSize = Math.min(w, h) * 0.62
  field.tiles.forEach((tile, i) => {
    if (field.ruins?.includes(i)) rubble(ctx, buildingRng, (i % field.side) * w + w / 2, Math.floor(i / field.side) * h + h / 2, buildingSize)
    else if (tile.building && !field.liveTiles?.includes(i)) drawBuilding(ctx, buildingRng, tile.building, (i % field.side) * w + w / 2, Math.floor(i / field.side) * h + h / 2, buildingSize, owner.color, owner.species)
  })
  // Queued buildings, faint (the planet view).
  ctx.save()
  ctx.globalAlpha = PLANNED_ALPHA
  for (const { tile, building } of field.planned ?? []) drawBuilding(ctx, buildingRng, building, (tile % field.side) * w + w / 2, Math.floor(tile / field.side) * h + h / 2, buildingSize, owner.color, owner.species)
  ctx.restore()
  // Defense turrets at their buildings' corners, queued ones faint.
  for (const { tile, corner, planned } of field.turrets ?? []) {
    const k = buildingSize / 2
    const x = (tile % field.side) * w + w / 2 + (corner % 2 ? k : -k)
    const y = Math.floor(tile / field.side) * h + h / 2 + (corner < 2 ? -k : k)
    paintTurret(ctx, x, y, Math.min(w, h) * 0.09, owner.color, planned ? PLANNED_ALPHA : 1)
  }
}

/** A defense turret seen from above: a dark octagon ringed in its owner's colour, a short barrel pointing out. */
function paintTurret(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: number, alpha: number): void {
  const hex = `#${color.toString(16).padStart(6, '0')}`
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(x, y)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)'
  ctx.strokeStyle = hex
  ctx.lineWidth = Math.max(1, r * 0.25)
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + Math.PI / 8
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = hex
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** How faint a queued building is drawn. */
const PLANNED_ALPHA = 0.4
/** The planet view's surface, in paint units: square, as tall as the battle's arena. */
const COLONY_SIZE = { width: ARENA.height, height: ARENA.height }

const cache = new WeakMap<object, { key: string; canvas: HTMLCanvasElement }>()

/**
 * The still battlefield for a view of `width` × `height` (CSS px) at `resolution` canvas pixels per CSS px: drawn once,
 * then reused until the view's size changes. Copy it at (0, 0) with the identity transform scaled by 1 / resolution.
 */
/** A razed building: a scorched patch strewn with broken walls. */
function rubble(ctx: CanvasRenderingContext2D, rng: Rng, x: number, y: number, size: number): void {
  const r = size / 2
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.1)
  g.addColorStop(0, 'rgba(12, 10, 8, 0.75)')
  g.addColorStop(1, 'rgba(12, 10, 8, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r * 1.1, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 9; i++) {
    const a = rng.range(0, Math.PI * 2)
    const d = rng.range(0, r * 0.8)
    ctx.save()
    ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d)
    ctx.rotate(rng.range(0, Math.PI))
    ctx.fillStyle = rng.pick(['#3a3632', '#55504a', '#2a2724', '#6b6258'])
    ctx.fillRect(-r * 0.12, -r * 0.05, r * rng.range(0.15, 0.3), r * rng.range(0.06, 0.12))
    ctx.restore()
  }
}

export function battlefieldBackground(field: Battlefield, view: View, width: number, height: number, resolution: number, owner: Owner): HTMLCanvasElement {
  const key = `${width}x${height}@${resolution}:${owner.color}:${owner.species ?? ''}:${field.ruins?.length ?? 0}`
  const cached = cache.get(field)
  if (cached?.key === key) return cached.canvas
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * resolution))
  canvas.height = Math.max(1, Math.round(height * resolution))
  const ctx = canvas.getContext('2d')!
  ctx.scale(resolution, resolution)
  // The whole view, in arena units, so the ground reaches its edges.
  const area = { x: -view.offsetX / view.scale, y: -view.offsetY / view.scale, w: width / view.scale, h: height / view.scale }
  ctx.save()
  ctx.translate(view.offsetX, view.offsetY)
  ctx.scale(view.scale, view.scale)
  paint(ctx, field, area, owner)
  ctx.restore()
  // The light of the system's star, faintly.
  if (field.star) {
    const star = STAR_COLORS[field.star]
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = `rgba(${(star >> 16) & 255}, ${(star >> 8) & 255}, ${star & 255}, ${STAR_LIGHT})`
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
  // A vignette towards the view's edges.
  const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.45, width / 2, height / 2, Math.hypot(width, height) * 0.6)
  g.addColorStop(0, 'rgba(2, 6, 23, 0)')
  g.addColorStop(1, 'rgba(2, 6, 23, 0.75)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  cache.set(field, { key, canvas })
  return canvas
}

/**
 * The planet view's surface (the drawn colony view): the same ground, roads and buildings as the ground battle's, with
 * square tiles, painted into `canvas` at `size` × `size` CSS px and `resolution` canvas pixels per CSS px.
 */
export function colonySurface(canvas: HTMLCanvasElement, field: Battlefield, size: number, resolution: number, owner: Owner): void {
  canvas.width = Math.max(1, Math.round(size * resolution))
  canvas.height = Math.max(1, Math.round(size * resolution))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = (size * resolution) / COLONY_SIZE.width
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  paint(ctx, field, { x: 0, y: 0, w: COLONY_SIZE.width, h: COLONY_SIZE.height }, owner, COLONY_SIZE)
  if (field.star) {
    const star = STAR_COLORS[field.star]
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = `rgba(${(star >> 16) & 255}, ${(star >> 8) & 255}, ${star & 255}, ${STAR_LIGHT})`
    ctx.fillRect(0, 0, COLONY_SIZE.width, COLONY_SIZE.height)
    ctx.globalCompositeOperation = 'source-over'
  }
}
