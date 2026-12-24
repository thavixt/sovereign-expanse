// The minimap: the whole galaxy small, drawn on a 2D canvas. What it shows follows the map's own
// fog of war (charted systems, owners and fleets only where the player sees them).

import { knowledgeOf, type SystemKnowledge } from '../game/galaxy/visibility'
import type { EmpireId, GameState, SystemId } from '../game/types'
import type { Camera } from './camera'

/** Map units of empty space kept around the outermost stars. */
const PADDING = 60

/** How minimap pixels relate to map units: minimap = (world − origin) × scale + offset. */
export interface MinimapTransform {
  scale: number
  originX: number
  originY: number
  offsetX: number
  offsetY: number
}

/** The transform that fits every star of `game` into a `width` × `height` minimap, centred. */
export function minimapTransform(game: GameState, width: number, height: number): MinimapTransform {
  const systems = Object.values(game.systems)
  const xs = systems.map((s) => s.x)
  const ys = systems.map((s) => s.y)
  const minX = Math.min(...xs) - PADDING
  const minY = Math.min(...ys) - PADDING
  const spanX = Math.max(1, Math.max(...xs) + PADDING - minX)
  const spanY = Math.max(1, Math.max(...ys) + PADDING - minY)
  const scale = Math.min(width / spanX, height / spanY)
  return { scale, originX: minX, originY: minY, offsetX: (width - spanX * scale) / 2, offsetY: (height - spanY * scale) / 2 }
}

/** The map point under a minimap point. */
export function minimapToWorld(t: MinimapTransform, mx: number, my: number): { x: number; y: number } {
  return { x: (mx - t.offsetX) / t.scale + t.originX, y: (my - t.offsetY) / t.scale + t.originY }
}

const css = (color: number, alpha = 1) => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`

export interface MinimapScene {
  game: GameState
  me: EmpireId
  revealMap: boolean
  selectedSystemId: SystemId | null
  camera: Camera
}

/** Draws the minimap onto `ctx` (in CSS pixels: the caller scales for the pixel density). */
export function drawMinimap(ctx: CanvasRenderingContext2D, width: number, height: number, scene: MinimapScene): void {
  const { game, me, revealMap, selectedSystemId, camera } = scene
  const t = minimapTransform(game, width, height)
  const player = game.empires[me]
  const knowledge = (id: SystemId): SystemKnowledge => (revealMap ? 'visible' : knowledgeOf(player, id))
  const at = (x: number, y: number) => ({ x: (x - t.originX) * t.scale + t.offsetX, y: (y - t.originY) * t.scale + t.offsetY })

  ctx.clearRect(0, 0, width, height)

  // Lanes between charted systems, dashed into unexplored space (as on the map).
  ctx.lineWidth = 1
  const frontier = new Set<SystemId>()
  for (const dashed of [false, true]) {
    ctx.setLineDash(dashed ? [2, 2] : [])
    ctx.strokeStyle = dashed ? 'rgba(148, 163, 184, 0.18)' : 'rgba(148, 163, 184, 0.28)'
    ctx.beginPath()
    for (const [a, b] of game.lanes) {
      const ka = knowledge(a)
      const kb = knowledge(b)
      if ((ka === 'unknown' && kb === 'unknown') || (ka === 'unknown' || kb === 'unknown') !== dashed) continue
      if (ka === 'unknown') frontier.add(a)
      if (kb === 'unknown') frontier.add(b)
      const pa = at(game.systems[a].x, game.systems[a].y)
      const pb = at(game.systems[b].x, game.systems[b].y)
      ctx.moveTo(pa.x, pa.y)
      ctx.lineTo(pb.x, pb.y)
    }
    ctx.stroke()
  }
  ctx.setLineDash([])
  // Unexplored systems next to charted space: still to chart.
  ctx.fillStyle = 'rgba(203, 213, 225, 0.35)'
  for (const id of frontier) {
    const p = at(game.systems[id].x, game.systems[id].y)
    ctx.beginPath()
    ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2)
    ctx.fill()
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
    ctx.fillStyle = owner ? css(game.empires[owner].color) : k === 'visible' ? 'rgba(203, 213, 225, 0.9)' : 'rgba(100, 116, 139, 0.8)'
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
    ctx.fillStyle = css(game.empires[fleet.owner]?.color ?? 0xffffff)
    ctx.fillRect(Math.round(p.x) - 1.5, Math.round(p.y) - 5, 3, 3)
  }

  // What the main view shows.
  const tl = camera.screenToWorld(0, 0)
  const br = camera.screenToWorld(camera.width, camera.height)
  const a = at(tl.x, tl.y)
  const b = at(br.x, br.y)
  const x1 = Math.max(0.5, a.x)
  const y1 = Math.max(0.5, a.y)
  const x2 = Math.min(width - 0.5, b.x)
  const y2 = Math.min(height - 0.5, b.y)
  if (x2 > x1 && y2 > y1) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)'
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1)
  }
}
