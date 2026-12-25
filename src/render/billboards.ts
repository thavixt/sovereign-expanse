// Things that stand upright above the tilted galaxy map (stage 1 of docs/CAMERA.md): a flat Canvas 2D layer over the
// map's plane (render/view.ts), on which each system's name is drawn at the point where the plane shows its star
// (projectToScreen, the CSS transform's own maths), below the planet's orbit, facing the viewer and a little smaller
// farther away. Redrawn only when something it shows changed (the camera, the view, the names, the screen).

import type { Camera } from './camera'
import type { GalaxyRenderer } from './galaxyRenderer'
import { planeSize, projectToScreen, type ViewAngle } from './view'

/** The names' font size (CSS px at the middle of the screen), and how much it may grow or shrink with depth. */
const FONT_SIZE = 14
const DEPTH_SCALE = { min: 0.8, max: 1.2 } as const

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`

export class BillboardLayer {
  private readonly canvas = document.createElement('canvas')
  private readonly ctx = this.canvas.getContext('2d')!
  private last: unknown[] = []

  constructor(host: HTMLElement) {
    this.canvas.className = 'pointer-events-none absolute inset-0 block'
    host.appendChild(this.canvas)
  }

  /** Called every frame; draws only when something changed. */
  update(renderer: GalaxyRenderer, camera: Camera, view: ViewAngle, host: { width: number; height: number }, resolution: number): void {
    const inputs = [renderer.namesVersion, camera.x, camera.y, camera.zoom, camera.width, camera.height, view.tilt, view.rotation, host.width, host.height, resolution]
    if (inputs.every((value, i) => value === this.last[i])) return
    this.last = inputs
    const ctx = this.ctx
    if (this.canvas.width !== Math.round(host.width * resolution) || this.canvas.height !== Math.round(host.height * resolution)) {
      this.canvas.width = Math.round(host.width * resolution)
      this.canvas.height = Math.round(host.height * resolution)
    }
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0)
    ctx.clearRect(0, 0, host.width, host.height)
    const plane = planeSize(host.width, host.height, view)
    const lean = Math.cos((view.tilt * Math.PI) / 180)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    for (const name of renderer.names()) {
      const at = projectToScreen(name.x, name.y, view, plane, host)
      // Off screen: nothing to draw.
      if (at.x < -100 || at.y < -40 || at.x > host.width + 100 || at.y > host.height + 40) continue
      const depth = Math.max(DEPTH_SCALE.min, Math.min(DEPTH_SCALE.max, at.scale))
      // Below the orbit as the tilted plane shows it (squashed by the tilt), and the gap.
      const y = at.y + (name.orbit * lean + name.gap) * at.scale
      ctx.font = `500 ${Math.round(FONT_SIZE * depth * 10) / 10}px system-ui, "Segoe UI", sans-serif`
      // A dark outline in place of the old shadow: as readable, and cheap enough to redraw while panning.
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'
      ctx.lineWidth = 3
      ctx.strokeText(name.text, at.x, y)
      ctx.fillStyle = css(name.color)
      ctx.fillText(name.text, at.x, y)
    }
  }

  destroy(): void {
    this.canvas.remove()
  }
}
