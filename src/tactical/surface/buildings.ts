// A colony's buildings on the ground battle's battlefield, stage 3 of docs/GROUND.md: each drawn in code, top-down with
// a soft shadow, in the owner's species' architecture (a footprint shape and materials: STYLES) with the owner's colour
// as accents. A building's own form (a dome, a pit with a headframe, a dish…) is drawn on that footprint, so every
// building comes in every species' style and stays recognisable in all of them. Plain canvas code with no game state.

import { DEFAULT_SPECIES, type SpeciesId } from '../../game/data/species'
import type { Rng } from '../../game/rng'
import type { BuildingType } from '../../game/types'
import { drawShip } from '../shipShapes'

type Footprint = 'rect' | 'round' | 'hex' | 'organic' | 'block'

interface Style {
  /** The footprint's shape. */
  shape: Footprint
  /** Walls (the footprint), roofs (raised parts), trim (edges and frames), glass (domes and windows) and lights. */
  wall: string
  roof: string
  trim: string
  glass: string
  light: string
}

/** Each species' architecture: Concord ports and towers, Brood hives, Lithari stone and crystal, Tidebound domes, Choir machine blocks. */
const STYLES: Record<SpeciesId, Style> = {
  concord: { shape: 'rect', wall: '#8b95a3', roof: '#b8c2cd', trim: '#4f5866', glass: '#7dd3fc', light: '#fde68a' },
  brood: { shape: 'organic', wall: '#5e4127', roof: '#7d5832', trim: '#3a2714', glass: '#d4a440', light: '#fcd34d' },
  lithari: { shape: 'hex', wall: '#625f70', roof: '#848096', trim: '#3f3c49', glass: '#c4a7ff', light: '#e9d5ff' },
  tidebound: { shape: 'round', wall: '#3c6a73', roof: '#558891', trim: '#244650', glass: '#67e8f9', light: '#a5f3fc' },
  choir: { shape: 'block', wall: '#3a3d44', roof: '#4c5059', trim: '#1e2025', glass: '#fb923c', light: '#fdba74' },
}

const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

/** A footprint's outline centred at (x, y), `r` from its middle to its edge. */
function footprint(ctx: CanvasRenderingContext2D, shape: Footprint, x: number, y: number, r: number): void {
  ctx.beginPath()
  switch (shape) {
    case 'rect':
      ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.2)
      break
    case 'round':
      ctx.arc(x, y, r, 0, Math.PI * 2)
      break
    case 'hex':
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3
        if (i === 0) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
        else ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      ctx.closePath()
      break
    case 'organic':
      // A lumpy, grown outline.
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const d = r * (0.9 + 0.1 * Math.sin(a * 3) + 0.05 * Math.sin(a * 5 + 1))
        if (i === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
        else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
      }
      ctx.closePath()
      break
    case 'block': {
      // A square with its corners cut.
      const c = r * 0.32
      ctx.moveTo(x - r + c, y - r)
      ctx.lineTo(x + r - c, y - r)
      ctx.lineTo(x + r, y - r + c)
      ctx.lineTo(x + r, y + r - c)
      ctx.lineTo(x + r - c, y + r)
      ctx.lineTo(x - r + c, y + r)
      ctx.lineTo(x - r, y + r - c)
      ctx.lineTo(x - r, y - r + c)
      ctx.closePath()
      break
    }
  }
}

/** The footprint, filled and edged, over its shadow. */
function base(ctx: CanvasRenderingContext2D, style: Style, x: number, y: number, r: number, fill = style.wall): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'
  footprint(ctx, style.shape, x + r * 0.12, y + r * 0.16, r)
  ctx.fill()
  ctx.fillStyle = fill
  footprint(ctx, style.shape, x, y, r)
  ctx.fill()
  ctx.strokeStyle = style.trim
  ctx.lineWidth = Math.max(1, r * 0.08)
  ctx.stroke()
}

/** A glass dome: lit from the upper left. */
function dome(ctx: CanvasRenderingContext2D, style: Style, x: number, y: number, r: number): void {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r)
  g.addColorStop(0, 'rgba(255, 255, 255, 0.75)')
  g.addColorStop(0.35, style.glass)
  g.addColorStop(1, style.trim)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = style.trim
  ctx.lineWidth = Math.max(1, r * 0.08)
  ctx.stroke()
}

/** Small lit windows round a ring. */
function windows(ctx: CanvasRenderingContext2D, rng: Rng, style: Style, x: number, y: number, r: number, n: number): void {
  for (let i = 0; i < n; i++) {
    if (!rng.chance(0.75)) continue
    const a = (i / n) * Math.PI * 2
    ctx.fillStyle = style.light
    ctx.fillRect(x + Math.cos(a) * r - r * 0.06, y + Math.sin(a) * r - r * 0.06, r * 0.12, r * 0.12)
  }
}

/** Where a Defense Battery's barrels point when they aren't aiming (up and to the right). */
const BARREL_AIM = Math.atan2(-0.5, 0.62)

/** A Defense Battery's turrets, as a ground battle sees them: where each aims, and whether it is still manned. */
export type TurretLook = { aim: number; manned: boolean }
/** Its four turrets at rest (also where they stand: corners, TURRET_OFFSET of its half-size out, as in ground.ts). */
const AT_REST: TurretLook[] = Array.from({ length: 4 }, () => ({ aim: BARREL_AIM, manned: true }))

/**
 * Draws a building centred at (x, y), `size` across, in `species`' architecture (the default species' without one), with
 * `color` (its owner's) as accents. A Defense Battery's four turrets aim as `turrets` says (in a ground battle, at
 * their targets; a silenced one is dark).
 */
export function drawBuilding(ctx: CanvasRenderingContext2D, rng: Rng, building: BuildingType, x: number, y: number, size: number, color: number, species: SpeciesId = DEFAULT_SPECIES, turrets: readonly TurretLook[] = AT_REST): void {
  const style = STYLES[species]
  const r = size / 2
  const accent = css(color)
  ctx.save()
  ctx.lineJoin = 'round'
  switch (building) {
    case 'habitatDome': {
      base(ctx, style, x, y, r * 0.95)
      dome(ctx, style, x, y, r * 0.68)
      windows(ctx, rng, style, x, y, r * 0.82, 12)
      // The owner's colour round the dome's foot.
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(1, r * 0.07)
      ctx.beginPath()
      ctx.arc(x, y, r * 0.72, 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'mine': {
      base(ctx, style, x, y, r * 0.95)
      // The pit.
      const pit = ctx.createRadialGradient(x - r * 0.1, y - r * 0.1, r * 0.05, x, y, r * 0.55)
      pit.addColorStop(0, '#05070a')
      pit.addColorStop(1, style.trim)
      ctx.fillStyle = pit
      ctx.beginPath()
      ctx.arc(x - r * 0.15, y + r * 0.05, r * 0.5, 0, Math.PI * 2)
      ctx.fill()
      // The spoil heap.
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = rng.pick(['#8a7a62', '#6e604c', '#a08d70'])
        ctx.beginPath()
        ctx.arc(x + r * rng.range(0.35, 0.7), y + r * rng.range(0.25, 0.65), r * rng.range(0.07, 0.13), 0, Math.PI * 2)
        ctx.fill()
      }
      // The headframe over the pit: an A-frame and its wheel.
      ctx.strokeStyle = style.roof
      ctx.lineWidth = Math.max(1.5, r * 0.09)
      ctx.beginPath()
      ctx.moveTo(x - r * 0.55, y + r * 0.35)
      ctx.lineTo(x - r * 0.15, y - r * 0.45)
      ctx.lineTo(x + r * 0.25, y + r * 0.35)
      ctx.stroke()
      ctx.strokeStyle = accent
      ctx.lineWidth = Math.max(1, r * 0.07)
      ctx.beginPath()
      ctx.arc(x - r * 0.15, y - r * 0.45, r * 0.16, 0, Math.PI * 2)
      ctx.stroke()
      break
    }
    case 'tradeHub': {
      base(ctx, style, x, y, r * 0.95, style.roof)
      // The landing pad's markings.
      ctx.strokeStyle = style.trim
      ctx.lineWidth = Math.max(1, r * 0.08)
      ctx.beginPath()
      ctx.arc(x - r * 0.15, y - r * 0.1, r * 0.45, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = accent
      ctx.beginPath()
      ctx.moveTo(x - r * 0.32, y - r * 0.32)
      ctx.lineTo(x - r * 0.32, y + r * 0.12)
      ctx.moveTo(x + r * 0.02, y - r * 0.32)
      ctx.lineTo(x + r * 0.02, y + r * 0.12)
      ctx.moveTo(x - r * 0.32, y - r * 0.1)
      ctx.lineTo(x + r * 0.02, y - r * 0.1)
      ctx.stroke()
      // Cargo containers along one side.
      for (let i = 0; i < 3; i++) {
        const cx = x + r * 0.55
        const cy = y - r * 0.5 + i * r * 0.4
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'
        ctx.fillRect(cx - r * 0.18 + r * 0.05, cy - r * 0.14 + r * 0.06, r * 0.36, r * 0.28)
        ctx.fillStyle = i === 1 ? accent : rng.pick(['#8a6a3a', '#5b6b7a', '#7a4a3a'])
        ctx.fillRect(cx - r * 0.18, cy - r * 0.14, r * 0.36, r * 0.28)
      }
      break
    }
    case 'researchLab': {
      base(ctx, style, x, y, r * 0.95)
      // The dish, its rim, and its feed.
      const dx = x - r * 0.12
      const dy = y - r * 0.1
      const g = ctx.createRadialGradient(dx + r * 0.15, dy + r * 0.15, r * 0.05, dx, dy, r * 0.5)
      g.addColorStop(0, '#f1f5f9')
      g.addColorStop(1, style.roof)
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(dx, dy, r * 0.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = style.trim
      ctx.lineWidth = Math.max(1, r * 0.07)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(dx, dy)
      ctx.lineTo(dx - r * 0.25, dy - r * 0.25)
      ctx.stroke()
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.arc(dx - r * 0.25, dy - r * 0.25, r * 0.08, 0, Math.PI * 2)
      ctx.fill()
      // An antenna mast and its light.
      ctx.strokeStyle = style.trim
      ctx.beginPath()
      ctx.moveTo(x + r * 0.55, y + r * 0.55)
      ctx.lineTo(x + r * 0.55, y - r * 0.05)
      ctx.stroke()
      ctx.fillStyle = style.light
      ctx.beginPath()
      ctx.arc(x + r * 0.55, y - r * 0.05, r * 0.07, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'shipyard': {
      base(ctx, style, x, y, r * 0.98, style.trim)
      // The gantry's rails and crossbeams…
      ctx.strokeStyle = style.roof
      ctx.lineWidth = Math.max(1.5, r * 0.08)
      for (const side of [-1, 1]) {
        ctx.beginPath()
        ctx.moveTo(x + side * r * 0.5, y - r * 0.75)
        ctx.lineTo(x + side * r * 0.5, y + r * 0.75)
        ctx.stroke()
      }
      ctx.lineWidth = Math.max(1, r * 0.05)
      for (let i = 0; i < 4; i++) {
        const cy = y - r * 0.6 + i * r * 0.4
        ctx.beginPath()
        ctx.moveTo(x - r * 0.5, cy)
        ctx.lineTo(x + r * 0.5, cy)
        ctx.stroke()
      }
      // …holding a half-built hull in its owner's own ship shape (outlined: not finished).
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-Math.PI / 2)
      drawShip(ctx, 'cruiser', r * 0.6, color, false, species)
      ctx.restore()
      break
    }
    case 'defenseBattery': {
      base(ctx, style, x, y, r * 0.9, style.roof)
      // A bunker in the middle, and a manned turret at each corner with its barrel in the owner's colour.
      ctx.fillStyle = style.wall
      ctx.beginPath()
      ctx.arc(x, y, r * 0.22, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = style.light
      ctx.beginPath()
      ctx.arc(x, y, r * 0.08, 0, Math.PI * 2)
      ctx.fill()
      const k = r * 0.5
      turrets.forEach((turret, i) => {
        const tx = x + (i % 2 ? k : -k)
        const ty = y + (i < 2 ? -k : k)
        ctx.fillStyle = turret.manned ? style.wall : 'rgba(20, 18, 16, 0.9)'
        ctx.beginPath()
        ctx.arc(tx, ty, r * 0.28, 0, Math.PI * 2)
        ctx.fill()
        // A dark outline, so each turret stands out on the roof.
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
        ctx.lineWidth = Math.max(1.5, r * 0.1)
        ctx.stroke()
        ctx.strokeStyle = turret.manned ? style.trim : 'rgba(60, 50, 40, 0.9)'
        ctx.lineWidth = Math.max(1, r * 0.05)
        ctx.stroke()
        // The barrel: a dark edge under the owner's colour.
        const length = turret.manned ? r * 0.5 : r * 0.3
        const endX = tx + Math.cos(turret.aim) * length
        const endY = ty + Math.sin(turret.aim) * length
        ctx.lineCap = 'round'
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)'
        ctx.lineWidth = Math.max(3.5, r * 0.24)
        ctx.beginPath()
        ctx.moveTo(tx, ty)
        ctx.lineTo(endX, endY)
        ctx.stroke()
        ctx.strokeStyle = turret.manned ? accent : 'rgba(70, 60, 50, 0.9)'
        ctx.lineWidth = Math.max(2.5, r * 0.16)
        ctx.beginPath()
        ctx.moveTo(tx, ty)
        // A silenced turret's barrel is short and dark, where it stopped.
        ctx.lineTo(endX, endY)
        ctx.stroke()
      })
      break
    }
  }
  ctx.restore()
}
