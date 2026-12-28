// Things that stand upright above the tilted galaxy map (stages 1 and 2 of docs/CAMERA.md): flat Canvas 2D layers over
// the map's plane (render/view.ts). Each system's name is drawn at the point where the plane shows its star
// (projectToScreen, the CSS transform's own maths), below the planet's orbit, facing the viewer and a little smaller
// farther away; each fleet's icon at its point, facing the viewer, pointing where it heads as the screen shows it,
// farther ones first. Names and fleets have a canvas each (fleets move every frame while time runs, names only with the
// camera), each redrawn only when something it shows changed.

import type { Camera } from './camera'
import type { FleetBillboard, GalaxyRenderer } from './galaxyRenderer'
import i18n from 'i18next'
import type { SystemId } from '../game/types'
import { depthOf, projectToScreen, type ViewAngle } from './view'

/** The names' font size (CSS px at the middle of the screen). */
const FONT_SIZE = 14

/** How soon an enemy fleet reaches a colony, under its name. */
const THREAT_TEXT = '#f87171'

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

/** A canvas over the host, cleared and sized for drawing (CSS px). */
function layer(host: HTMLElement): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.className = 'pointer-events-none absolute inset-0 block'
  host.appendChild(canvas)
  return { canvas, ctx: canvas.getContext('2d')! }
}

function prepare(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, host: { width: number; height: number }, resolution: number): void {
  if (canvas.width !== Math.round(host.width * resolution) || canvas.height !== Math.round(host.height * resolution)) {
    canvas.width = Math.round(host.width * resolution)
    canvas.height = Math.round(host.height * resolution)
  }
  ctx.setTransform(resolution, 0, 0, resolution, 0, 0)
  ctx.clearRect(0, 0, host.width, host.height)
}

export class BillboardLayer {
  private readonly names: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }
  private readonly fleets: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }
  private lastNames: unknown[] = []
  /** Where each name was last drawn (host px), so a click on a name can pick its system (nameAt). */
  private nameBoxes: { id: SystemId; left: number; top: number; right: number; bottom: number }[] = []
  private lastFleets: unknown[] = []

  constructor(host: HTMLElement) {
    // Fleets over names.
    this.names = layer(host)
    this.fleets = layer(host)
  }

  /** Called every frame; draws only what changed. */
  update(renderer: GalaxyRenderer, camera: Camera, view: ViewAngle, host: { width: number; height: number }, resolution: number): void {
    const frame = [camera.x, camera.y, camera.zoom, camera.width, camera.height, view.tilt, view.rotation, host.width, host.height, resolution]
    // The plane as it is (the map canvas's size: it may be bigger than planeSize while the view is being changed).
    const plane = { width: camera.width, height: camera.height }
    const names = [renderer.namesVersion, ...frame]
    if (!names.every((value, i) => value === this.lastNames[i])) {
      this.lastNames = names
      this.drawNames(renderer, view, plane, host, resolution)
    }
    const fleets = [renderer.fleetsVersion, ...frame]
    if (!fleets.every((value, i) => value === this.lastFleets[i])) {
      this.lastFleets = fleets
      this.drawFleets(renderer.fleetBillboards, view, plane, host, resolution)
    }
  }

  private drawNames(renderer: GalaxyRenderer, view: ViewAngle, plane: { width: number; height: number }, host: { width: number; height: number }, resolution: number): void {
    const { canvas, ctx } = this.names
    prepare(canvas, ctx, host, resolution)
    const boxes: typeof this.nameBoxes = []
    const lean = Math.cos((view.tilt * Math.PI) / 180)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    for (const name of renderer.names()) {
      const at = projectToScreen(name.x, name.y, view, plane, host)
      // Off screen: nothing to draw.
      if (at.x < -100 || at.y < -40 || at.x > host.width + 100 || at.y > host.height + 40) continue
      const depth = depthOf(at.scale)
      // Below the orbit as the tilted plane shows it (squashed by the tilt), and the gap.
      const y = at.y + (name.orbit * lean + name.gap) * at.scale
      ctx.font = `500 ${Math.round(FONT_SIZE * depth * 10) / 10}px system-ui, "Segoe UI", sans-serif`
      // A dark outline in place of the old shadow: as readable, and cheap enough to redraw while panning.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'
      ctx.lineWidth = 3
      // Colonies of empires at peace with the player: faded.
      ctx.globalAlpha = name.alpha
      ctx.strokeText(name.text, at.x, y)
      ctx.fillStyle = css(name.color)
      ctx.fillText(name.text, at.x, y)
      ctx.globalAlpha = 1
      const size = FONT_SIZE * depthOf(at.scale)
      const half = ctx.measureText(name.text).width / 2
      boxes.push({ id: name.id, left: at.x - half - 3, top: y - 2, right: at.x + half + 3, bottom: y + size + 3 })
    }
    this.nameBoxes = boxes
    // Enemy fleets on their way: how soon the first arrives, under the colony's name.
    for (const threat of renderer.threatLabels()) {
      const at = projectToScreen(threat.x, threat.y, view, plane, host)
      if (at.x < -100 || at.y < -40 || at.x > host.width + 100 || at.y > host.height + 60) continue
      const depth = depthOf(at.scale)
      const y = at.y + (threat.orbit * lean + threat.gap) * at.scale + FONT_SIZE * depth + 2
      ctx.font = `700 ${Math.round(FONT_SIZE * 0.85 * depth * 10) / 10}px system-ui, "Segoe UI", sans-serif`
      const text = i18n.t('map.incoming', { count: threat.days })
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'
      ctx.lineWidth = 3
      ctx.strokeText(text, at.x, y)
      ctx.fillStyle = THREAT_TEXT
      ctx.fillText(text, at.x, y)
    }
  }

  /** The system whose name is drawn at a point of the host (CSS px), if any: names can be clicked like their stars. */
  nameAt(x: number, y: number): SystemId | null {
    // The last drawn on top.
    for (let i = this.nameBoxes.length - 1; i >= 0; i--) {
      const box = this.nameBoxes[i]
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return box.id
    }
    return null
  }

  private drawFleets(fleets: readonly FleetBillboard[], view: ViewAngle, plane: { width: number; height: number }, host: { width: number; height: number }, resolution: number): void {
    const { canvas, ctx } = this.fleets
    prepare(canvas, ctx, host, resolution)
    const placed = fleets.map((fleet) => {
      const at = projectToScreen(fleet.x, fleet.y, view, plane, host)
      // Its heading as the screen shows it: where a point a little ahead of it lands.
      const ahead = projectToScreen(fleet.x + Math.cos(fleet.angle) * 10, fleet.y + Math.sin(fleet.angle) * 10, view, plane, host)
      return { fleet, at, angle: Math.atan2(ahead.y - at.y, ahead.x - at.x) }
    })
    // Farther first, so nearer ones are drawn over them.
    placed.sort((a, b) => a.at.scale - b.at.scale)
    for (const { fleet, at, angle } of placed) {
      if (at.x < -60 || at.y < -60 || at.x > host.width + 60 || at.y > host.height + 60) continue
      const depth = depthOf(at.scale)
      const w = fleet.image.width * fleet.pixel * depth
      const h = fleet.image.height * fleet.pixel * depth
      ctx.save()
      ctx.globalAlpha = fleet.alpha
      ctx.translate(at.x, at.y)
      ctx.rotate(angle)
      ctx.drawImage(fleet.image, -w / 2, -h / 2, w, h)
      ctx.restore()
    }
  }

  destroy(): void {
    this.names.canvas.remove()
    this.fleets.canvas.remove()
  }
}
