// The minimap: the whole galaxy small, drawn on a 2D canvas. What it shows follows the map's own
// fog of war (charted systems, owners and fleets only where the player sees them), turned with the map so its up is the screen's.

import { mapColor, type MapMode } from './relationColors'
import { knowledgeOf, type SystemKnowledge } from '../game/galaxy/visibility'
import type { ViewAngle } from './view'
import type { EmpireId, GameState, SystemId } from '../game/types'
import type { Camera } from './camera'
import { medianLaneLength } from '../game/fleets/movement'
import { laneStubs, parkedSystems } from './frontier'

/** Map units of empty space kept around the outermost stars. */
const PADDING = 60
/** A fleet's mark on the minimap, CSS pixels across. */
const FLEET_MARK = 4.5
/**
 * Territory (see territoryLayer): how far a colonised system's colour reaches (in median lane lengths), the size of the
 * grid it is worked out on (minimap px per cell), and how strong its fill and its border are.
 */
const TERRITORY = { reach: 0.9, cell: 2, fill: 0.26, border: 0.6 } as const

/** How minimap pixels relate to map units: minimap = (world − origin) × scale + offset. */
export interface MinimapTransform {
  scale: number
  originX: number
  originY: number
  offsetX: number
  offsetY: number
}

/**
 * The transform that fits every star of `game` into a `width` × `height` minimap, centred: within a circle round the
 * galaxy's middle, so it still fits when the minimap turns with the map (see MinimapTurn).
 */
export function minimapTransform(game: GameState, width: number, height: number): MinimapTransform {
  const systems = Object.values(game.systems)
  const xs = systems.map((s) => s.x)
  const ys = systems.map((s) => s.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2
  const radius = Math.max(1, ...systems.map((s) => Math.hypot(s.x - cx, s.y - cy))) + PADDING
  const scale = Math.min(width, height) / (2 * radius)
  return { scale, originX: cx, originY: cy, offsetX: width / 2, offsetY: height / 2 }
}

/** How the minimap is turned: with the map (its view's rotation, in degrees, clockwise), about its middle. */
export interface MinimapTurn {
  width: number
  height: number
  rotation: number
}

/** A point turned about the minimap's middle by `degrees` (clockwise on screen, as the map's CSS turn). */
function turn(x: number, y: number, width: number, height: number, degrees: number): { x: number; y: number } {
  if (!degrees) return { x, y }
  const r = (degrees * Math.PI) / 180
  const [dx, dy] = [x - width / 2, y - height / 2]
  return { x: width / 2 + dx * Math.cos(r) - dy * Math.sin(r), y: height / 2 + dx * Math.sin(r) + dy * Math.cos(r) }
}

/** Where a map point is on the minimap (turned with the map, if `turned`). */
export function minimapPoint(t: MinimapTransform, x: number, y: number, turned?: MinimapTurn): { x: number; y: number } {
  const p = { x: (x - t.originX) * t.scale + t.offsetX, y: (y - t.originY) * t.scale + t.offsetY }
  return turned ? turn(p.x, p.y, turned.width, turned.height, turned.rotation) : p
}

/** The map point under a minimap point (turned with the map, if `turned`). */
export function minimapToWorld(t: MinimapTransform, mx: number, my: number, turned?: MinimapTurn): { x: number; y: number } {
  const p = turned ? turn(mx, my, turned.width, turned.height, -turned.rotation) : { x: mx, y: my }
  return { x: (p.x - t.offsetX) / t.scale + t.originX, y: (p.y - t.offsetY) / t.scale + t.originY }
}

/** The territory layer last made, and what it was made for (it changes only with colonies, knowledge and size). */
let territoryCache: { inputs: unknown[]; canvas: HTMLCanvasElement } | null = null

/**
 * The empires' territory as the player knows it: every point of the minimap within reach of a colonised system in sight
 * takes the colour of the nearest one, so neighbouring empires meet at a clean border, drawn a little stronger. Worked
 * out on a coarse grid (TERRITORY.cell px) and drawn scaled up, smoothed. Null when there is none (or no canvas, in tests).
 */
function territoryLayer(game: GameState, me: EmpireId, revealMap: boolean, width: number, height: number, mode: MapMode): HTMLCanvasElement | null {
  // By relation, the colours follow wars and peace too.
  const inputs = [game.planets, game.empires[me].knowledge, revealMap, width, height, mode, mode === 'relations' ? game.relations : null]
  if (territoryCache && inputs.every((value, i) => value === territoryCache!.inputs[i])) return territoryCache.canvas
  if (typeof document === 'undefined') return null
  const { cols, rows, owner, seeds } = territoryGrid(game, me, revealMap, width, height, mode)
  const canvas = document.createElement('canvas')
  canvas.width = cols
  canvas.height = rows
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const image = ctx.createImageData(cols, rows)
  for (let i = 0; i < owner.length; i++) {
    const seed = owner[i]
    if (seed < 0) continue
    const col = i % cols
    const row = Math.floor(i / cols)
    // A border cell: next to one of another empire, or to no one's.
    const other = (c: number, r: number) => c < 0 || r < 0 || c >= cols || r >= rows || owner[r * cols + c] < 0 || seeds[owner[r * cols + c]].owner !== seeds[seed].owner
    const border = other(col - 1, row) || other(col + 1, row) || other(col, row - 1) || other(col, row + 1)
    const color = seeds[seed].color
    image.data[i * 4] = (color >> 16) & 255
    image.data[i * 4 + 1] = (color >> 8) & 255
    image.data[i * 4 + 2] = color & 255
    image.data[i * 4 + 3] = Math.round(255 * (border ? TERRITORY.border : TERRITORY.fill))
  }
  ctx.putImageData(image, 0, 0)
  territoryCache = { inputs, canvas }
  return canvas
}

/**
 * The territory grid (minimap px in cells of TERRITORY.cell): for each cell, the index of the nearest colonised system in
 * sight within reach (-1: none), and those systems on the minimap with their owner and colour.
 */
export function territoryGrid(game: GameState, me: EmpireId, revealMap: boolean, width: number, height: number, mode: MapMode = 'owners') {
  const player = game.empires[me]
  const t = minimapTransform(game, width, height)
  const knowledge = (id: SystemId): SystemKnowledge => (revealMap ? 'visible' : knowledgeOf(player, id))
  // Colonised systems in sight, on the minimap, with their owner's colour.
  const seeds: { x: number; y: number; color: number; owner: EmpireId }[] = []
  const seeded = new Set<SystemId>()
  for (const planet of Object.values(game.planets)) {
    if (!planet.colony || knowledge(planet.systemId) !== 'visible' || seeded.has(planet.systemId)) continue
    seeded.add(planet.systemId)
    const s = game.systems[planet.systemId]
    seeds.push({ x: (s.x - t.originX) * t.scale + t.offsetX, y: (s.y - t.originY) * t.scale + t.offsetY, color: mapColor(game, me, planet.colony.owner, mode), owner: planet.colony.owner })
  }
  const cols = Math.max(1, Math.ceil(width / TERRITORY.cell))
  const rows = Math.max(1, Math.ceil(height / TERRITORY.cell))
  const reach = medianLaneLength(game.systems) * TERRITORY.reach * t.scale
  // Each cell's nearest seed within reach (-1: none).
  const owner = new Int32Array(cols * rows).fill(-1)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * TERRITORY.cell
      const y = (row + 0.5) * TERRITORY.cell
      let best = -1
      let bestDistance = reach * reach
      seeds.forEach((seed, i) => {
        const d = (seed.x - x) ** 2 + (seed.y - y) ** 2
        if (d < bestDistance) [best, bestDistance] = [i, d]
      })
      owner[row * cols + col] = best
    }
  }
  return { cols, rows, owner, seeds, cell: TERRITORY.cell }
}

const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

export interface MinimapScene {
  game: GameState
  me: EmpireId
  revealMap: boolean
  selectedSystemId: SystemId | null
  camera: Camera
  /** How empires are coloured: by owner, or by relation to the player (default: by owner). */
  mode?: MapMode
  /** The map's view (render/view.ts): the minimap turns with it, so its up is the screen's up. */
  view?: { angle: ViewAngle; host: { width: number; height: number } } | null
}

/** Draws the minimap onto `ctx` (in CSS pixels: the caller scales for the pixel density). */
export function drawMinimap(ctx: CanvasRenderingContext2D, width: number, height: number, scene: MinimapScene): void {
  const { game, me, revealMap, selectedSystemId } = scene
  const mode = scene.mode ?? 'owners'
  const t = minimapTransform(game, width, height)
  const player = game.empires[me]
  const knowledge = (id: SystemId): SystemKnowledge => (revealMap ? 'visible' : knowledgeOf(player, id))
  const at = (x: number, y: number) => ({ x: (x - t.originX) * t.scale + t.offsetX, y: (y - t.originY) * t.scale + t.offsetY })

  ctx.clearRect(0, 0, width, height)
  // Turned with the map, about the middle (the galaxy is fitted into a circle, so nothing is cut off).
  const rotation = scene.view?.angle.rotation ?? 0
  ctx.save()
  if (rotation) {
    ctx.translate(width / 2, height / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.translate(-width / 2, -height / 2)
  }

  // Territory first, under everything (smoothed as it is scaled up).
  const territory = territoryLayer(game, me, revealMap, width, height, mode)
  if (territory) {
    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(territory, 0, 0, territory.width * TERRITORY.cell, territory.height * TERRITORY.cell)
    ctx.restore()
  }

  // Nebulae in charted space: a faint violet patch.
  const lane = medianLaneLength(game.systems) * t.scale
  for (const s of Object.values(game.systems)) {
    if (s.terrain !== 'nebula' || knowledge(s.id) === 'unknown') continue
    const p = at(s.x, s.y)
    ctx.beginPath()
    ctx.arc(p.x, p.y, lane * 0.55, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(168, 85, 247, 0.16)'
    ctx.fill()
  }

  // Lanes between charted systems, and (as on the map) stubs part of the way into uncharted space from where the
  // player has a fleet stopped; uncharted systems themselves stay hidden.
  ctx.lineWidth = 1
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)'
  ctx.beginPath()
  for (const [a, b] of game.lanes) {
    if (knowledge(a) === 'unknown' || knowledge(b) === 'unknown') continue
    const pa = at(game.systems[a].x, game.systems[a].y)
    const pb = at(game.systems[b].x, game.systems[b].y)
    ctx.moveTo(pa.x, pa.y)
    ctx.lineTo(pb.x, pb.y)
  }
  ctx.stroke()
  if (!revealMap) {
    ctx.setLineDash([2, 2])
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)'
    ctx.beginPath()
    for (const stub of laneStubs(game, knowledge, parkedSystems(game, me))) {
      const from = at(stub.fromX, stub.fromY)
      const tip = at(stub.x, stub.y)
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(tip.x, tip.y)
    }
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Systems: grey once charted, in the owner's colour while in sight.
  const owners = new Map<SystemId, EmpireId>()
  for (const planet of Object.values(game.planets)) if (planet.colony) owners.set(planet.systemId, planet.colony.owner)
  for (const s of Object.values(game.systems)) {
    const k = knowledge(s.id)
    if (k === 'unknown') continue
    const p = at(s.x, s.y)
    const owner = k === 'visible' ? owners.get(s.id) : undefined
    ctx.beginPath()
    ctx.arc(p.x, p.y, owner ? 2.6 : 1.6, 0, Math.PI * 2)
    ctx.fillStyle = owner ? css(mapColor(game, me, owner, mode)) : k === 'visible' ? 'rgba(203, 213, 225, 0.9)' : 'rgba(100, 116, 139, 0.8)'
    ctx.fill()
    if (s.id === selectedSystemId) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.stroke()
    }
  }

  // Fleets: the player's own, and others where the player sees them (as on the map).
  for (const fleet of Object.values(game.fleets)) {
    const seen = fleet.owner === me || knowledge(fleet.systemId) === 'visible' || (fleet.path.length > 0 && knowledge(fleet.path[0]) === 'visible')
    if (!seen) continue
    const from = game.systems[fleet.systemId]
    const to = fleet.path.length > 0 ? game.systems[fleet.path[0]] : from
    const p = at(from.x + (to.x - from.x) * fleet.progress, from.y + (to.y - from.y) * fleet.progress)
    ctx.fillStyle = css(game.empires[fleet.owner] ? mapColor(game, me, fleet.owner, mode) : 0xffffff)
    // A small square just above the point, with a dark edge so it stands out on a star.
    const x = Math.round(p.x) - FLEET_MARK / 2
    const y = Math.round(p.y) - FLEET_MARK - 3
    ctx.fillRect(x, y, FLEET_MARK, FLEET_MARK)
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)'
    ctx.lineWidth = 1
    ctx.strokeRect(x - 0.5, y - 0.5, FLEET_MARK + 1, FLEET_MARK + 1)
  }

  // Where the map is looking: a small ring at the middle of the screen.
  const camera = scene.camera
  const middle = camera.screenToWorld(camera.width / 2, camera.height / 2)
  const centre = at(middle.x, middle.y)
  ctx.beginPath()
  ctx.arc(centre.x, centre.y, 4, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
  ctx.lineWidth = 1.25
  ctx.stroke()
  ctx.restore()
}
