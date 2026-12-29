// Building blocks for ship silhouettes: every shape is drawn around the origin, nose towards +x,
// in units of the ship's size (SHIP_SIZE).
import type { ShipType } from '../../game/types'

export type Point = readonly [number, number]

export interface Shape {
  /** The hull outline (closed). */
  hull: readonly Point[]
  /** Extra filled parts drawn with the hull: side pods, wings, a ring. */
  parts?: readonly (readonly Point[])[]
  /** Turrets, gun mounts, domes: circles drawn on top [x, y, radius]. */
  mounts?: readonly (readonly [number, number, number])[]
  /** Panel lines drawn on top, each a polyline. */
  lines?: readonly (readonly Point[])[]
  /** Engine glows at the stern [x, y, radius]. */
  engines: readonly (readonly [number, number, number])[]
}

/** Mirrors the top half of an outline (y ≥ 0, from nose to stern) into a closed hull. */
export const mirrored = (top: readonly Point[]): Point[] => [
  ...top,
  ...top
    .slice()
    .reverse()
    .filter(([, y]) => y !== 0)
    .map(([x, y]): Point => [x, -y]),
]

/** A ring segment (polygon) between radii r1 and r2, open towards the nose by `gap` radians each side. */
export const ring = (cx: number, r1: number, r2: number, gap: number): Point[] => {
  const steps = 24
  const outer: Point[] = []
  const inner: Point[] = []
  for (let i = 0; i <= steps; i++) {
    const a = gap + ((Math.PI * 2 - 2 * gap) * i) / steps
    outer.push([cx + Math.cos(a) * r2, Math.sin(a) * r2])
    inner.push([cx + Math.cos(a) * r1, Math.sin(a) * r1])
  }
  return [...outer, ...inner.reverse()]
}

/** Points along an ellipse arc around (cx, cy), from angle a0 to a1 (radians; 0 points at the nose, π/2 to +y). */
export const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, steps = 10): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as const
  })

/** A closed ellipse. */
export const ellipse = (cx: number, cy: number, rx: number, ry: number, steps = 16): Point[] => arc(cx, cy, rx, ry, 0, Math.PI * 2, steps).slice(0, -1)

/** The same points on the other side (y → −y). */
export const flip = (points: readonly Point[]): Point[] => points.map(([x, y]): Point => [x, -y])

/** A part and its mirror image on the other side. */
export const pair = (points: readonly Point[]): Point[][] => [[...points], flip(points)]

/** A species' silhouettes, one per ship type. */
export type ShapeSet = Record<ShipType, Shape>
