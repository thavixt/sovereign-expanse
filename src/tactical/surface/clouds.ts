// Clouds in the atmosphere over a planet's surface, seen from orbit (the planet view and the ground battle): a soft,
// seamless cloud pattern made once per planet from its seed and type, drawn twice a frame, first as shadows on the
// ground (offset away from the light), then the clouds, both drifting slowly with the wind. Only for show, and subtle:
// buildings and units always show through. Thin or none on worlds with little air, coloured by the world's air.

import type { PlanetType } from '../../game/types'

/** How a world's clouds look: how much sky they cover (0–1), their colour, and their and their shadows' strength. */
export interface CloudStyle {
  cover: number
  color: readonly [number, number, number]
  alpha: number
  shadow: number
}

/** Each world's clouds (none on gas giants, which are never settled). Strengths kept low: atmosphere, not weather. */
export const CLOUD_STYLES: Partial<Record<PlanetType, CloudStyle>> = {
  terran: { cover: 0.42, color: [245, 248, 252], alpha: 0.26, shadow: 0.2 },
  ocean: { cover: 0.5, color: [240, 246, 252], alpha: 0.28, shadow: 0.2 },
  verdant: { cover: 0.48, color: [238, 246, 240], alpha: 0.26, shadow: 0.2 },
  desert: { cover: 0.32, color: [240, 226, 196], alpha: 0.22, shadow: 0.2 },
  ice: { cover: 0.3, color: [236, 244, 252], alpha: 0.22, shadow: 0.14 },
  barren: { cover: 0.12, color: [210, 210, 214], alpha: 0.14, shadow: 0.1 },
  toxic: { cover: 0.5, color: [190, 214, 110], alpha: 0.24, shadow: 0.18 },
  volcanic: { cover: 0.36, color: [90, 84, 80], alpha: 0.26, shadow: 0.2 },
  crystal: { cover: 0.28, color: [222, 210, 246], alpha: 0.2, shadow: 0.14 },
}

/** The pattern's size in texels (scaled up smoothly when drawn: soft edges for little work). */
export const CLOUD_TEXELS = 128
/** The shadows fall this share of a tile away from the clouds (light from the upper left). */
const SHADOW_OFFSET = { x: 0.05, y: 0.08 }
/** How far the clouds drift, in tiles a second (slow: a minute or two to cross the view). */
const DRIFT = 0.012

/** A number in [0, 1) from two integers and a seed, the same every time. */
function hash(x: number, y: number, seed: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}

/** A string's seed number. */
export function seedOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0) % 10000
}

/** Smooth value noise on a `cells` × `cells` grid that wraps round (so the pattern tiles seamlessly), at (u, v) in [0, 1). */
function wrappedNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells
  const y = v * cells
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const at = (i: number, j: number) => hash(((i % cells) + cells) % cells, ((j % cells) + cells) % cells, seed)
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
  return top + (bottom - top) * sy
}

/**
 * The cloud cover of a world as `size` × `size` values in [0, 1] (0: clear sky), seamless at its edges: layered
 * noise, with only its highest part (by the world's `cover`) becoming cloud, softly. Empty (all 0) for a world
 * without clouds.
 */
export function cloudField(seed: number, type: PlanetType, size = CLOUD_TEXELS): Float32Array {
  const field = new Float32Array(size * size)
  const style = CLOUD_STYLES[type]
  if (!style) return field
  const threshold = 1 - style.cover
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      // Four octaves: broad banks, then ever finer wisps.
      const n = 0.5 * wrappedNoise(u, v, 4, seed) + 0.25 * wrappedNoise(u, v, 8, seed + 1) + 0.15 * wrappedNoise(u, v, 16, seed + 2) + 0.1 * wrappedNoise(u, v, 32, seed + 3)
      const t = (n - threshold) / 0.22
      field[y * size + x] = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
    }
  }
  return field
}

/** Which way a world's wind blows (a unit vector from its seed), so each planet's clouds drift their own way. */
export function windOf(seed: number): { x: number; y: number } {
  const angle = hash(seed, 7, 3) * Math.PI * 2
  return { x: Math.cos(angle), y: Math.sin(angle) }
}

/** The pattern drawn once per world (clouds and their shadows, as images), kept for the next frame. */
const textures = new Map<string, { clouds: HTMLCanvasElement; shadows: HTMLCanvasElement } | null>()

function texturesOf(seed: number, type: PlanetType): { clouds: HTMLCanvasElement; shadows: HTMLCanvasElement } | null {
  const key = `${seed}:${type}`
  if (textures.has(key)) return textures.get(key)!
  const style = CLOUD_STYLES[type]
  if (!style || typeof document === 'undefined') {
    textures.set(key, null)
    return null
  }
  const field = cloudField(seed, type)
  const paint = (color: readonly [number, number, number], alpha: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = CLOUD_TEXELS
    const ctx = canvas.getContext('2d')!
    const image = ctx.createImageData(CLOUD_TEXELS, CLOUD_TEXELS)
    for (let i = 0; i < field.length; i++) {
      image.data[i * 4] = color[0]
      image.data[i * 4 + 1] = color[1]
      image.data[i * 4 + 2] = color[2]
      image.data[i * 4 + 3] = Math.round(field[i] * alpha * 255)
    }
    ctx.putImageData(image, 0, 0)
    return canvas
  }
  const made = { clouds: paint(style.color, style.alpha), shadows: paint([8, 12, 24], style.shadow) }
  textures.set(key, made)
  return made
}

/**
 * Draws a world's cloud shadows and clouds over `area` (in the context's units), one pattern repeat being `tile` units
 * wide, drifted for `time` seconds (hold `time` still for a still frame). `fade` (0–1) dims them (the planet view
 * while a building is placed).
 */
export function drawClouds(
  ctx: CanvasRenderingContext2D,
  seed: number,
  type: PlanetType,
  time: number,
  area: { x: number; y: number; w: number; h: number },
  tile: number,
  fade = 1,
): void {
  const made = texturesOf(seed, type)
  if (!made || fade <= 0) return
  const wind = windOf(seed)
  const shift = { x: wind.x * DRIFT * time * tile, y: wind.y * DRIFT * time * tile }
  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.globalAlpha = fade
  // Repeats anchored to the world's origin (not the view), shifted by the drift and the shadow's offset.
  const layer = (image: HTMLCanvasElement, dx: number, dy: number) => {
    const sx = shift.x + dx
    const sy = shift.y + dy
    const startX = Math.floor((area.x - sx) / tile) * tile + sx
    const startY = Math.floor((area.y - sy) / tile) * tile + sy
    for (let y = startY; y < area.y + area.h; y += tile) {
      for (let x = startX; x < area.x + area.w; x += tile) ctx.drawImage(image, x, y, tile, tile)
    }
  }
  layer(made.shadows, SHADOW_OFFSET.x * tile, SHADOW_OFFSET.y * tile)
  layer(made.clouds, 0, 0)
  ctx.restore()
}
