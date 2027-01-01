// The silhouette of each ship type in 2D battles, by species (the shapes are in shapes/). Every
// shape is drawn around the origin, nose towards +x, in units of the ship's size (SHIP_SIZE): the
// caller translates and rotates.
// Plain canvas code with no game state, so the dev gallery (scripts/dev-pages.mjs) can
// draw the same ships outside the game.
import { DEFAULT_SPECIES, type SpeciesId } from '../game/data/species'
import type { ShipType } from '../game/types'
import { BROOD } from './shapes/brood'
import { CHOIR } from './shapes/choir'
import { CONCORD } from './shapes/concord'
import type { Point, ShapeSet } from './shapes/kit'
import { LITHARI } from './shapes/lithari'
import { TIDEBOUND } from './shapes/tidebound'

/** Size of each ship type on the battlefield (about its half-length, in battlefield units). */
export const SHIP_SIZE: Record<ShipType, number> = {
  scout: 8,
  suicideBomber: 8,
  frigate: 11,
  troopTransport: 13,
  gravTransport: 13,
  destroyer: 14,
  colonyShip: 16,
  monitor: 18,
  cruiser: 20,
  planetCracker: 22,
  battleship: 28,
  spaceBase: 46,
}

/** Each species' ships (a ship keeps its type's size whatever its species, so a battle still reads at a glance). */
const SHAPES: Record<SpeciesId, ShapeSet> = { concord: CONCORD, brood: BROOD, lithari: LITHARI, tidebound: TIDEBOUND, choir: CHOIR }

/**
 * Where a ship's `count` guns sit (the largest of its drawn mounts, front to back), in battle units from its centre with
 * its nose towards +x; the centre for guns it has no mount for.
 */
export function gunMounts(type: ShipType, species: SpeciesId = DEFAULT_SPECIES, count = 1): Point[] {
  const size = SHIP_SIZE[type]
  const mounts = [...(SHAPES[species][type].mounts ?? [])].sort((a, b) => b[2] - a[2]).slice(0, count).sort((a, b) => b[0] - a[0])
  return Array.from({ length: count }, (_, i): Point => (mounts[i] ? [mounts[i][0] * size, mounts[i][1] * size] : [0, 0]))
}

/** Engine glows by species: the hot core and the halo, as r, g, b. */
const GLOW: Record<SpeciesId, readonly [string, string]> = {
  concord: ['224, 242, 254', '125, 211, 252'],
  brood: ['236, 252, 203', '163, 230, 53'],
  lithari: ['243, 232, 255', '192, 132, 252'],
  tidebound: ['204, 251, 241', '45, 212, 191'],
  choir: ['255, 237, 213', '251, 146, 60'],
}

const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

/** The colour mixed towards white by `amount` (0–1). */
const lighter = (color: number, amount: number) => {
  const mix = (c: number) => Math.round(c + (255 - c) * amount)
  return (mix((color >> 16) & 255) << 16) | (mix((color >> 8) & 255) << 8) | mix(color & 255)
}

function path(ctx: CanvasRenderingContext2D, points: readonly Point[], size: number) {
  ctx.beginPath()
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * size, y * size) : ctx.lineTo(x * size, y * size)))
  ctx.closePath()
}

/**
 * Draws a ship at the origin, nose towards +x, in its empire's colour. Armed ships are solid;
 * unarmed ones (scouts, colony ships, transports, superweapon carriers) are outlined. Its species
 * picks the silhouette and the engine glow (the default species' without one). `outline`: a black edge this wide
 * around the whole silhouette (the map's fleet icons, so they stand out at a glance); none in battles.
 */
export function drawShip(ctx: CanvasRenderingContext2D, type: ShipType, size: number, color: number, armed: boolean, species: SpeciesId = DEFAULT_SPECIES, outline = 0) {
  const shape = SHAPES[species][type]
  const [core, halo] = GLOW[species]
  const line = Math.max(1, size * 0.07)
  ctx.save()
  ctx.lineJoin = 'round'

  // Engines first, so the hull covers their inner half.
  for (const [x, y, r] of shape.engines) {
    const glow = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size * 2.2)
    glow.addColorStop(0, `rgba(${core}, 0.95)`)
    glow.addColorStop(0.4, `rgba(${halo}, 0.55)`)
    glow.addColorStop(1, `rgba(${halo}, 0)`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(x * size, y * size, r * size * 2.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // The outline: every part stroked wide in black first, so the hull drawn over it leaves a black rim around it.
  if (outline > 0) {
    ctx.strokeStyle = '#000000'
    ctx.lineWidth = line + outline * 2
    for (const part of [...(shape.parts ?? []), shape.hull]) {
      path(ctx, part, size)
      ctx.stroke()
    }
  }

  const fill = armed ? css(color) : css(color, 0.25)
  const edge = armed ? css(lighter(color, 0.45)) : css(color)
  for (const part of [...(shape.parts ?? []), shape.hull]) {
    path(ctx, part, size)
    ctx.fillStyle = armed ? '#020617' : 'rgba(2, 6, 23, 0.6)' // so outlined ships don't show what's beneath
    ctx.fill()
    ctx.fillStyle = fill
    ctx.fill()
    ctx.strokeStyle = edge
    ctx.lineWidth = line
    ctx.stroke()
  }

  // Panel lines and mounts: dark on solid hulls, in colour on outlined ones.
  const detail = armed ? 'rgba(2, 6, 23, 0.55)' : css(color, 0.8)
  ctx.strokeStyle = detail
  ctx.lineWidth = line
  for (const polyline of shape.lines ?? []) {
    ctx.beginPath()
    polyline.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * size, y * size) : ctx.lineTo(x * size, y * size)))
    ctx.stroke()
  }
  for (const [x, y, r] of shape.mounts ?? []) {
    ctx.beginPath()
    ctx.arc(x * size, y * size, r * size, 0, Math.PI * 2)
    ctx.fillStyle = armed ? css(lighter(color, 0.25)) : css(lighter(color, 0.5), 0.5)
    ctx.fill()
    ctx.strokeStyle = detail
    ctx.stroke()
  }
  ctx.restore()
}
