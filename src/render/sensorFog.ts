// Sensor coverage on the galaxy map: a faint glow around each of the player's sensors (its colonies and
// its ships), as wide as its sensor range; charted space is left as it is, and unexplored space dims the
// starfield. Drawn under the lanes and stars, so it never hides a marker. Sight itself is unchanged (per
// system, by lanes: see visibility.ts); a range of n lanes is drawn as n median lane lengths, so the glow
// grows with research that adds range (Long-Range Sensors, a Scout's extra lane).
//
// It is drawn on a small canvas (one pixel per FOG_CELL screen px) and scaled up smoothly, which makes the
// edges soft for free. Discs (around charted systems, and around sensors) are merged by taking the
// brightest at every pixel ('lighten'), so overlapping ones don't add up.

import { Sprite, Texture } from 'pixi.js'
import type { SystemKnowledge } from '../game/galaxy/visibility'
import { colonySensorRange, shipSensorRange } from '../game/economy/modifiers'
import type { EmpireId, GameState, SystemId } from '../game/types'
import type { Camera } from './camera'

/** Screen px per pixel of the fog canvas. */
const FOG_CELL = 6
/** While only the camera moves, the last fog is moved and scaled with it, and drawn again at most this often. */
const PAN_REDRAW_MS = 100
/** Disc radii in median lane lengths: around a sensor, its range plus this much (so what it sees sits inside the glow, not on its edge), and around a charted system. */
const SENSOR_MARGIN = 0.35
const CHARTED_RADIUS = 1.05
/** Brightness written for each kind of system (the fog canvas holds 0–255 in its red channel). */
const VISIBLE_LEVEL = 255
const CHARTED_LEVEL = 128
/** Unexplored space: the background colour laid over the starfield, at most this opaque. */
const FOG_COLOR = [1, 3, 12] as const
const FOG_ALPHA = 0.9
/** In sight: a faint sky-blue glow, at most this opaque. */
const GLOW_COLOR = [56, 189, 248] as const
const GLOW_ALPHA = 0.11

/** The colour and opacity (0–255 each) the fog shows for a brightness of 0–255: dark below charted, a glow above. */
export function fogPixel(level: number): [number, number, number, number] {
  if (level >= CHARTED_LEVEL) {
    const k = (level - CHARTED_LEVEL) / (VISIBLE_LEVEL - CHARTED_LEVEL)
    return [GLOW_COLOR[0], GLOW_COLOR[1], GLOW_COLOR[2], Math.round(255 * GLOW_ALPHA * k)]
  }
  return [FOG_COLOR[0], FOG_COLOR[1], FOG_COLOR[2], Math.round(255 * FOG_ALPHA * (1 - level / CHARTED_LEVEL))]
}

/** fogPixel for every brightness, as RGBA bytes: the per-pixel pass reads it rather than building arrays. */
const FOG_TABLE = (() => {
  const table = new Uint8ClampedArray(256 * 4)
  for (let level = 0; level < 256; level++) table.set(fogPixel(level), level * 4)
  return table
})()

/** One of the player's sensors: where it is (map units) and its range in lanes. */
export interface SensorSource {
  x: number
  y: number
  range: number
}

/**
 * The empire's sensors: each colonised system (once, with the colony range) and each fleet (with its best
 * ship's range), a fleet between two systems at its point along the lane.
 */
export function sensorSources(game: GameState, empireId: EmpireId): SensorSource[] {
  const empire = game.empires[empireId]
  const sources: SensorSource[] = []
  const colonised = new Set<SystemId>()
  for (const planet of Object.values(game.planets)) if (planet.colony?.owner === empireId) colonised.add(planet.systemId)
  const colonyRange = colonySensorRange(empire)
  for (const id of colonised) sources.push({ x: game.systems[id].x, y: game.systems[id].y, range: colonyRange })
  for (const fleet of Object.values(game.fleets)) {
    if (fleet.owner !== empireId || fleet.ships.length === 0) continue
    const from = game.systems[fleet.systemId]
    const to = fleet.path.length > 0 ? game.systems[fleet.path[0]] : from
    const range = Math.max(...fleet.ships.map((ship) => shipSensorRange(ship.type, empire)))
    sources.push({ x: from.x + (to.x - from.x) * fleet.progress, y: from.y + (to.y - from.y) * fleet.progress, range })
  }
  return sources
}

/** The galaxy's median lane length (map units), which the disc radii follow. */
export function medianLaneLength(game: GameState): number {
  const lengths = game.lanes
    .map(([a, b]) => Math.hypot(game.systems[a].x - game.systems[b].x, game.systems[a].y - game.systems[b].y))
    .sort((x, y) => x - y)
  return lengths.length > 0 ? lengths[Math.floor(lengths.length / 2)] : 100
}

export class SensorFog {
  readonly sprite = new Sprite()
  private readonly canvas = document.createElement('canvas')
  private readonly ctx = this.canvas.getContext('2d', { willReadFrequently: true })
  /** Charted space alone, which changes only with knowledge and the camera: drawn again only then. */
  private readonly charted = document.createElement('canvas')
  // On the CPU like the fog canvas: drawing a GPU canvas into it would make every readback wait for the GPU.
  private readonly chartedCtx = this.charted.getContext('2d', { willReadFrequently: true })
  private chartedFor: unknown[] = []
  private texture: Texture | null = null
  private systems: GameState['systems'] | null = null
  private laneLength = 100
  private drawn: unknown[] = []
  /** The camera the fog was last drawn for, and when. */
  private drawnView = { x: 0, y: 0, zoom: 1 }
  private drawnAt = 0

  /**
   * Redraws the fog if anything it shows changed (`knowledgeKey`: the player's knowledge, or anything else
   * that changes what `knowledge` answers). Says whether it did, so the frame needs rendering.
   */
  update(game: GameState, me: EmpireId, knowledge: (id: SystemId) => SystemKnowledge, knowledgeKey: unknown, reveal: boolean, camera: Camera): boolean {
    if (game.systems !== this.systems) {
      this.systems = game.systems
      this.laneLength = medianLaneLength(game)
    }
    // Sensors move with the player's fleets and change with colonies and techs; while time runs some fleet
    // moves every tick, so they count as moved only once one would land on another fog pixel (at the zoom
    // the fog was drawn at, so a zoom alone isn't a move).
    const sources = reveal ? [] : sensorSources(game, me)
    const sourcesKey = (zoom: number) => sources.map((s) => `${Math.round((s.x * zoom) / FOG_CELL)},${Math.round((s.y * zoom) / FOG_CELL)},${s.range}`).join('|')
    const content = (zoom: number) => [game.systems, sourcesKey(zoom), knowledgeKey, reveal, camera.width, camera.height]
    const sameContent = content(this.drawnView.zoom).every((value, i) => value === this.drawn[i])
    const sameView = camera.x === this.drawnView.x && camera.y === this.drawnView.y && camera.zoom === this.drawnView.zoom
    if (sameContent && sameView) return false
    // Only the camera moved (a pan or zoom): move the fog drawn last with it until it is due again.
    const now = performance.now()
    if (sameContent && !reveal && now - this.drawnAt < PAN_REDRAW_MS) {
      const k = camera.zoom / this.drawnView.zoom
      this.sprite.scale.set(k * FOG_CELL)
      this.sprite.x = (camera.width / 2) * (1 - k) + (this.drawnView.x - camera.x) * camera.zoom
      this.sprite.y = (camera.height / 2) * (1 - k) + (this.drawnView.y - camera.y) * camera.zoom
      return true
    }
    this.drawn = content(camera.zoom)
    this.drawnView = { x: camera.x, y: camera.y, zoom: camera.zoom }
    this.drawnAt = now
    const view = [camera.x, camera.y, camera.zoom, camera.width, camera.height]
    // With the whole map revealed there is nothing to show.
    this.sprite.visible = !reveal
    if (reveal || !this.ctx || !this.chartedCtx) return true

    const width = Math.max(1, Math.ceil(camera.width / FOG_CELL))
    const height = Math.max(1, Math.ceil(camera.height / FOG_CELL))
    if (this.canvas.width !== width || this.canvas.height !== height || !this.texture) {
      this.canvas.width = width
      this.canvas.height = height
      this.texture?.destroy(true)
      this.texture = Texture.from(this.canvas)
      this.sprite.texture = this.texture
    }

    const scale = (camera.zoom * this.laneLength) / FOG_CELL
    const disc = (ctx: CanvasRenderingContext2D, wx: number, wy: number, lanes: number, level: number) => {
      const radius = lanes * scale
      const p = camera.worldToScreen(wx, wy)
      const x = p.x / FOG_CELL
      const y = p.y / FOG_CELL
      if (x + radius < 0 || y + radius < 0 || x - radius > width || y - radius > height) return
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
      gradient.addColorStop(0, `rgb(${level}, 0, 0)`)
      gradient.addColorStop(0.6, `rgb(${level}, 0, 0)`)
      gradient.addColorStop(1, 'rgb(0, 0, 0)')
      ctx.fillStyle = gradient
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    // Charted space: clear of fog (kept from the last time unless knowledge or the view changed).
    const chartedFor = [game.systems, knowledgeKey, ...view]
    if (!chartedFor.every((value, i) => value === this.chartedFor[i])) {
      this.chartedFor = chartedFor
      const c = this.chartedCtx
      this.charted.width = width
      this.charted.height = height
      c.fillStyle = 'rgb(0, 0, 0)'
      c.fillRect(0, 0, width, height)
      c.globalCompositeOperation = 'lighten'
      for (const s of Object.values(game.systems)) if (knowledge(s.id) !== 'unknown') disc(c, s.x, s.y, CHARTED_RADIUS, CHARTED_LEVEL)
      c.globalCompositeOperation = 'source-over'
    }
    const ctx = this.ctx
    ctx.globalCompositeOperation = 'source-over'
    ctx.drawImage(this.charted, 0, 0)
    ctx.globalCompositeOperation = 'lighten'
    // Sensors: the glow, as wide as each one's range.
    for (const source of sources) disc(ctx, source.x, source.y, source.range + SENSOR_MARGIN, VISIBLE_LEVEL)

    // Brightness → fog colour and opacity, pixel by pixel (a small canvas: a few thousand pixels).
    const image = ctx.getImageData(0, 0, width, height)
    const data = image.data
    for (let i = 0; i < data.length; i += 4) {
      const at = data[i] * 4
      data[i] = FOG_TABLE[at]
      data[i + 1] = FOG_TABLE[at + 1]
      data[i + 2] = FOG_TABLE[at + 2]
      data[i + 3] = FOG_TABLE[at + 3]
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.putImageData(image, 0, 0)
    this.texture.source.update()
    this.sprite.position.set(0, 0)
    this.sprite.width = width * FOG_CELL
    this.sprite.height = height * FOG_CELL
    return true
  }

  destroy(): void {
    this.texture?.destroy(true)
    this.sprite.destroy()
  }
}
