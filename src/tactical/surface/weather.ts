// Weather on the ground battle's battlefield, stage 4 of docs/GROUND.md, only for show: snow on ice worlds, ash and
// embers on volcanic ones, a drifting haze on toxic ones, sand gusts on desert worlds, rain on ocean and verdant ones
// (none on the rest). Light enough never to hide a unit. Every particle's place is worked out from its index and the
// battle's clock, so nothing is stored, it stands still while the battle is paused, and a still frame (reduced motion)
// is just the clock held.

import type { PlanetType } from '../../game/types'
import { ARENA } from '../engine'

interface Area {
  x: number
  y: number
  w: number
  h: number
}

/** A number in [0, 1) from an index and a salt, the same every time. */
const hash = (i: number, salt: number) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** Where particle `i` is at time `t`, moving at (vx, vy) units a second and wrapping round the area. */
function place(area: Area, i: number, t: number, vx: number, vy: number): { x: number; y: number } {
  const wrap = (v: number, size: number) => ((v % size) + size) % size
  return { x: area.x + wrap(hash(i, 1) * area.w + vx * t, area.w), y: area.y + wrap(hash(i, 2) * area.h + vy * t, area.h) }
}

/** Draws the world's weather over the battlefield (arena units), covering `area` (the visible view). */
export function drawWeather(ctx: CanvasRenderingContext2D, type: PlanetType, time: number, area: Area): void {
  const count = Math.round(((area.w * area.h) / (ARENA.width * ARENA.height)) * 90)
  ctx.save()
  switch (type) {
    case 'ice': {
      ctx.fillStyle = 'rgba(240, 246, 252, 0.7)'
      for (let i = 0; i < count; i++) {
        const p = place(area, i, time, 6 + hash(i, 3) * 8, 22 + hash(i, 4) * 14)
        ctx.beginPath()
        ctx.arc(p.x + Math.sin(time * 1.5 + i) * 3, p.y, 0.8 + hash(i, 5) * 1.2, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'volcanic': {
      for (let i = 0; i < count; i++) {
        const ember = hash(i, 6) < 0.25
        // Ash drifts down; embers float up.
        const p = place(area, i, time, 10 + hash(i, 3) * 6, ember ? -(16 + hash(i, 4) * 10) : 10 + hash(i, 4) * 6)
        ctx.fillStyle = ember ? `rgba(251, 146, 60, ${0.5 + 0.4 * Math.sin(time * 4 + i)})` : 'rgba(120, 115, 110, 0.45)'
        ctx.fillRect(p.x, p.y, ember ? 1.6 : 1.4, ember ? 1.6 : 1.4)
      }
      break
    }
    case 'toxic': {
      for (let i = 0; i < 7; i++) {
        const p = place(area, i, time, 8 + hash(i, 3) * 6, 2 * Math.sin(i))
        const r = 70 + hash(i, 4) * 80
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
        g.addColorStop(0, 'rgba(180, 220, 80, 0.07)')
        g.addColorStop(1, 'rgba(180, 220, 80, 0)')
        ctx.fillStyle = g
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2)
      }
      break
    }
    case 'desert': {
      ctx.strokeStyle = 'rgba(235, 205, 150, 0.22)'
      ctx.lineWidth = 1
      for (let i = 0; i < Math.round(count * 0.5); i++) {
        const p = place(area, i, time, 70 + hash(i, 3) * 40, 3)
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x + 14 + hash(i, 4) * 16, p.y + 1)
        ctx.stroke()
      }
      break
    }
    case 'ocean':
    case 'verdant': {
      ctx.strokeStyle = 'rgba(190, 215, 235, 0.25)'
      ctx.lineWidth = 1
      for (let i = 0; i < count; i++) {
        const p = place(area, i, time, 40, 220 + hash(i, 3) * 60)
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - 2.5, p.y - 12)
        ctx.stroke()
      }
      break
    }
    default:
      break
  }
  ctx.restore()
}
