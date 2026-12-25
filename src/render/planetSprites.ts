// Planets as small shaded spheres beside their star on the galaxy map: one picture per planet type (and per
// ruin), drawn once on a 2D canvas, lit from the upper left. Patterns come from a fixed seed, so every
// planet of a type looks the same everywhere.

import { Rng, seedFromString } from '../game/rng'
import type { PlanetRuin, PlanetType } from '../game/types'

/** Side of each picture (px); the sphere fills it, less a margin for its glow. */
export const PLANET_TEXTURE_SIZE = 64

interface Look {
  /** Base colour, and a second for its markings. */
  base: string
  marks: string
  /** What the markings are. */
  pattern: 'continents' | 'islands' | 'dunes' | 'caps' | 'craters' | 'bands' | 'cracks' | 'swirls' | 'lakes' | 'facets' | 'none'
  /** The faint halo of its atmosphere (none for airless worlds). */
  air: string | null
}

const LOOKS: Record<PlanetType, Look> = {
  terran: { base: '#2f6fb3', marks: '#4f9a4a', pattern: 'continents', air: 'rgba(147, 197, 253, 0.55)' },
  ocean: { base: '#1d4f91', marks: '#3b82c4', pattern: 'islands', air: 'rgba(125, 211, 252, 0.5)' },
  desert: { base: '#c79a5b', marks: '#a8763f', pattern: 'dunes', air: 'rgba(253, 224, 171, 0.35)' },
  ice: { base: '#cfe6f2', marks: '#ffffff', pattern: 'caps', air: 'rgba(224, 242, 254, 0.45)' },
  barren: { base: '#8a8478', marks: '#6b665d', pattern: 'craters', air: null },
  gas: { base: '#d9a066', marks: '#b5733f', pattern: 'bands', air: 'rgba(254, 215, 170, 0.35)' },
  volcanic: { base: '#3a2a24', marks: '#fb923c', pattern: 'cracks', air: 'rgba(251, 146, 60, 0.4)' },
  toxic: { base: '#7f8f2a', marks: '#d9f99d', pattern: 'swirls', air: 'rgba(190, 242, 100, 0.55)' },
  verdant: { base: '#166534', marks: '#38bdf8', pattern: 'lakes', air: 'rgba(134, 239, 172, 0.5)' },
  crystal: { base: '#7e22ce', marks: '#f0abfc', pattern: 'facets', air: 'rgba(232, 121, 249, 0.5)' },
}

const IRRADIATED: Look = { base: '#5f6b3a', marks: '#9bd14d', pattern: 'craters', air: 'rgba(163, 230, 53, 0.6)' }

/** Draws a planet's picture onto a new canvas. */
export function drawPlanet(type: PlanetType, ruin: PlanetRuin | null): HTMLCanvasElement {
  const size = PLANET_TEXTURE_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const c = size / 2
  const r = size * 0.4
  const rng = new Rng(seedFromString(`planet:${type}:${ruin ?? ''}`))

  if (ruin === 'shattered') {
    // Tumbling shards where a world was.
    for (let i = 0; i < 9; i++) {
      const angle = rng.range(0, Math.PI * 2)
      const dist = rng.range(0, r * 0.9)
      const s = rng.range(r * 0.12, r * 0.3)
      ctx.save()
      ctx.translate(c + Math.cos(angle) * dist, c + Math.sin(angle) * dist)
      ctx.rotate(rng.range(0, Math.PI))
      ctx.fillStyle = rng.pick(['#78716c', '#57534e', '#a8a29e'])
      ctx.beginPath()
      ctx.moveTo(-s, -s * 0.4)
      ctx.lineTo(s * 0.6, -s)
      ctx.lineTo(s, s * 0.5)
      ctx.lineTo(-s * 0.3, s)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    return canvas
  }

  const look = ruin === 'irradiated' ? IRRADIATED : LOOKS[type]
  if (look.air) {
    const halo = ctx.createRadialGradient(c, c, r * 0.9, c, c, r * 1.25)
    halo.addColorStop(0, look.air)
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, size, size)
  }

  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, r, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = look.base
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = look.marks
  switch (look.pattern) {
    case 'continents':
      for (let i = 0; i < 6; i++) blob(ctx, rng, c, r, r * rng.range(0.18, 0.34))
      break
    case 'islands':
      for (let i = 0; i < 10; i++) blob(ctx, rng, c, r, r * rng.range(0.06, 0.12))
      break
    case 'dunes':
      for (let i = 0; i < 5; i++) {
        ctx.globalAlpha = 0.6
        ctx.fillRect(0, c - r + rng.range(0, 2 * r), size, rng.range(2, 5))
      }
      break
    case 'caps':
      ctx.fillRect(0, c - r, size, r * 0.35)
      ctx.fillRect(0, c + r * 0.7, size, r * 0.3)
      break
    case 'craters':
      for (let i = 0; i < 9; i++) {
        ctx.beginPath()
        ctx.arc(c + rng.range(-r, r), c + rng.range(-r, r), r * rng.range(0.06, 0.16), 0, Math.PI * 2)
        ctx.fill()
      }
      break
    case 'bands':
      for (let y = c - r; y < c + r; y += rng.range(4, 8)) {
        ctx.globalAlpha = rng.range(0.35, 0.8)
        ctx.fillRect(0, y, size, rng.range(2, 4))
      }
      break
    case 'cracks':
      // Glowing lava seams across dark rock.
      ctx.strokeStyle = look.marks
      ctx.lineWidth = 1.6
      for (let i = 0; i < 6; i++) {
        let x = c + rng.range(-r, r)
        let y = c + rng.range(-r, r)
        ctx.beginPath()
        ctx.moveTo(x, y)
        for (let k = 0; k < 4; k++) {
          x += rng.range(-r * 0.35, r * 0.35)
          y += rng.range(-r * 0.35, r * 0.35)
          ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      break
    case 'swirls':
      // Thick, drifting clouds.
      ctx.globalAlpha = 0.45
      for (let i = 0; i < 7; i++) blob(ctx, rng, c, r, r * rng.range(0.2, 0.38))
      break
    case 'lakes':
      // Deep green growth over everything, with a few lakes and lighter clearings.
      for (let i = 0; i < 5; i++) blob(ctx, rng, c, r, r * rng.range(0.07, 0.14))
      ctx.fillStyle = '#22c55e'
      ctx.globalAlpha = 0.6
      for (let i = 0; i < 6; i++) blob(ctx, rng, c, r, r * rng.range(0.15, 0.28))
      break
    case 'facets':
      // Light catching on crystal faces.
      for (let i = 0; i < 8; i++) {
        const x = c + rng.range(-r, r)
        const y = c + rng.range(-r, r)
        const k = r * rng.range(0.15, 0.32)
        ctx.globalAlpha = rng.range(0.35, 0.8)
        ctx.beginPath()
        ctx.moveTo(x, y - k)
        ctx.lineTo(x + k * 0.7, y)
        ctx.lineTo(x, y + k)
        ctx.lineTo(x - k * 0.7, y)
        ctx.closePath()
        ctx.fill()
      }
      break
    case 'none':
      break
  }
  ctx.globalAlpha = 1
  // Light from the upper left, night on the lower right.
  const light = ctx.createRadialGradient(c - r * 0.45, c - r * 0.45, r * 0.1, c, c, r * 1.05)
  light.addColorStop(0, 'rgba(255, 255, 255, 0.35)')
  light.addColorStop(0.45, 'rgba(255, 255, 255, 0)')
  light.addColorStop(0.75, 'rgba(2, 6, 23, 0.35)')
  light.addColorStop(1, 'rgba(2, 6, 23, 0.85)')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, size, size)
  ctx.restore()
  return canvas
}

/** A rounded patch of markings somewhere on the sphere. */
function blob(ctx: CanvasRenderingContext2D, rng: Rng, c: number, r: number, size: number): void {
  const x = c + rng.range(-r * 0.8, r * 0.8)
  const y = c + rng.range(-r * 0.8, r * 0.8)
  ctx.beginPath()
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2
    const d = size * rng.range(0.7, 1.2)
    if (i === 0) ctx.moveTo(x + Math.cos(angle) * d, y + Math.sin(angle) * d)
    else ctx.lineTo(x + Math.cos(angle) * d, y + Math.sin(angle) * d)
  }
  ctx.closePath()
  ctx.fill()
}
