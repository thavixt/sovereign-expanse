// A fleet's marker on the galaxy map: a small formation of the kinds of ship it holds. Each ship type in it is drawn
// once, however many of it there are, with its own silhouette (the 2D battles' shapes, by species), in a triangle of
// slots pointing where the fleet heads: rows of 1, 2, 3 and 4 (10 slots, one for each ship type). Types fill it from
// the tip, lightest first, so heavier ships ride towards the back and a fleet of any few types is still a triangle.
// Plain canvas code with no game state, so the dev gallery's Fleets tab (scripts/dev-gallery/fleets.ts) draws the
// same icons.
//
// The icon is laid out nose towards +x (the fleet's heading), like the ship shapes: rows one behind the other along
// -x, the ships of a row side by side along y.

import { SHIPS } from '../game/data/ships'
import type { SpeciesId } from '../game/data/species'
import type { ShipType } from '../game/types'
import { drawShip, SHIP_SIZE } from '../tactical/shipShapes'

/**
 * A ship's size in the icon (what drawShip takes): a base, plus a little of its battle size, so heavier ships still
 * look heavier but every slot stays about the same size (a Scout ~4.8, a Frigate ~5.3, a Battleship ~8).
 */
const SIZE_BASE = 3.5
const SIZE_PER_UNIT = 0.16
/**
 * A ship's half-width as a share of its size (the shapes are longer than wide), the gap between ships in a row, and
 * rows' spacing as a share of the largest ship's size (less than a ship's length, so the rows tuck into each other).
 */
const HALF_WIDTH = 0.62
const GAP = 0.9
const ROW_PITCH = 0.95

export interface FleetPart {
  type: ShipType
  count: number
}

/** What a fleet holds, by type: lightest first (the order they fill the triangle from its tip), each with its count. */
export function fleetComposition(ships: readonly { type: ShipType }[]): FleetPart[] {
  const counts = new Map<ShipType, number>()
  for (const ship of ships) counts.set(ship.type, (counts.get(ship.type) ?? 0) + 1)
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => SHIP_SIZE[a.type] - SHIP_SIZE[b.type] || a.type.localeCompare(b.type))
}

/** A key for a composition: the types it holds (how many of each doesn't show), so icons are drawn once per key. */
export const compositionKey = (parts: readonly FleetPart[]): string => parts.map((p) => p.type).join(',')

/**
 * How many ships each row holds when `n` types fill the triangle from its tip: rows of 1, 2, 3, 4…, the last one
 * partly. Two ships take the second row side by side (a tip with one ship behind it would be a line, not a triangle).
 */
export function triangleRows(n: number): number[] {
  if (n === 2) return [2]
  const rows: number[] = []
  for (let left = n, row = 1; left > 0; row++) {
    rows.push(Math.min(row, left))
    left -= row
  }
  return rows
}

export interface ShipPlacement {
  type: ShipType
  /** Centre (icon units), nose towards +x. */
  x: number
  y: number
  /** The size drawShip takes (icon units). */
  size: number
}

const iconSize = (type: ShipType) => SIZE_BASE + SHIP_SIZE[type] * SIZE_PER_UNIT
/** The black edge around each ship of an icon (icon units), so the shapes stand apart at a glance. */
const OUTLINE = 0.7

/**
 * Where each ship of the icon goes, and the icon's extent: `length` along the heading (x) and `width` across it
 * (y), both icon units, centred on the origin.
 */
export function fleetIconLayout(parts: readonly FleetPart[]): { ships: ShipPlacement[]; length: number; width: number } {
  if (parts.length === 0) return { ships: [], length: 0, width: 0 }
  const rows = triangleRows(parts.length)
  const largest = Math.max(...parts.map((p) => iconSize(p.type)))
  // Every slot as wide as the largest ship, so the rows line up into a triangle.
  const pitch = largest * HALF_WIDTH * 2 + GAP
  const rowPitch = largest * ROW_PITCH
  const ships: ShipPlacement[] = []
  let i = 0
  rows.forEach((count, row) => {
    const x = ((rows.length - 1) / 2 - row) * rowPitch
    for (let c = 0; c < count; c++, i++) {
      const type = parts[i].type
      ships.push({ type, x, y: (c - (count - 1) / 2) * pitch, size: iconSize(type) })
    }
  })
  const widest = Math.max(...rows)
  return { ships, length: (rows.length - 1) * rowPitch + largest * 2, width: (widest - 1) * pitch + largest * HALF_WIDTH * 2 }
}

/** Draws a fleet's icon centred on the origin, nose towards +x, in its empire's colour and its species' shapes. */
export function drawFleetIcon(ctx: CanvasRenderingContext2D, parts: readonly FleetPart[], color: number, species?: SpeciesId): void {
  // The ship behind first, so the one ahead is drawn over it.
  const { ships } = fleetIconLayout(parts)
  for (const ship of [...ships].sort((a, b) => a.x - b.x)) {
    ctx.save()
    ctx.translate(ship.x, ship.y)
    drawShip(ctx, ship.type, ship.size, color, SHIPS[ship.type].attack > 0, species, OUTLINE)
    ctx.restore()
  }
}

/** Pixels around the icon in its picture, for the engine glows and outlines. */
export const ICON_MARGIN = 3

/**
 * The icon as a picture: `scale` pixels per icon unit (drawn larger than shown, so it stays sharp when zoomed in).
 * The caller turns it into a texture; its centre is the icon's.
 */
export function fleetIconCanvas(parts: readonly FleetPart[], color: number, species: SpeciesId | undefined, scale: number): HTMLCanvasElement {
  const { length, width } = fleetIconLayout(parts)
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil((length + ICON_MARGIN * 2) * scale)
  canvas.height = Math.ceil((width + ICON_MARGIN * 2) * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(scale, scale)
  drawFleetIcon(ctx, parts, color, species)
  return canvas
}
