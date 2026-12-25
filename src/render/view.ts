// The galaxy map seen at an angle (docs/CAMERA.md): the map's canvases sit on a "plane" element that CSS tilts away
// from the viewer (perspective + rotateX) and turns (rotateZ). The plane is sized for the current angle and rotation so
// it always fills the screen, and its middle stays in the middle of the screen, where the camera's centre is. Pointer
// positions come from the event's offsetX / offsetY, which browsers give in the canvas's own coordinates, so picking,
// dragging and zooming work on the turned plane as on a flat one. The renderer keeps names and docked fleets upright
// on screen (GalaxyRenderer.viewRotation), and WASD pans along the screen whatever the rotation.
//
// ↑ / ↓ (held) tilt the map more or less, ← / → turn it, a Ctrl-drag does both (up / down, sideways), Home sets the
// view back (input.ts); the angle and rotation are
// kept with the player's options (settings.cameraTilt / cameraRotation).

/** The viewer's distance from the plane (CSS perspective), in px: far enough for a gentle perspective (the far side only a
 * little smaller), which reads best on small screens. */
const PERSPECTIVE = 2400
/** Plane sizes are rounded up to this many px, so turning the view resizes the map's canvas now and then, not every frame. */
const SIZE_STEP = 64

export interface ViewAngle {
  /** Degrees the map leans away from the viewer (0: seen from straight above). */
  tilt: number
  /** Degrees the map is turned, clockwise (0: north up). */
  rotation: number
}

export const DEFAULT_VIEW: ViewAngle = { tilt: 35, rotation: 0 }
/** The tilt's range (degrees). */
export const TILT_RANGE = { min: 0, max: 50 } as const
/** How fast held keys change the view (degrees per second). */
export const VIEW_SPEED = { tilt: 30, rotation: 60 } as const
/** How much a Ctrl-drag changes the view (degrees per screen px). */
export const VIEW_DRAG = { tilt: 0.25, rotation: 0.35 } as const

/** A view within its limits: the tilt clamped, the rotation in [0, 360). */
export function clampView(view: ViewAngle): ViewAngle {
  return {
    tilt: Math.max(TILT_RANGE.min, Math.min(TILT_RANGE.max, view.tilt)),
    rotation: ((view.rotation % 360) + 360) % 360,
  }
}

/**
 * The plane's size (CSS px) for a view on a host of `width` × `height`: the screen turned back by the rotation (its
 * bounding box), enlarged for the tilt (the far side, narrowed by the tilt, needs more of the plane).
 */
export function planeSize(width: number, height: number, view: ViewAngle): { width: number; height: number } {
  const r = (view.rotation * Math.PI) / 180
  const c = Math.abs(Math.cos(r))
  const s = Math.abs(Math.sin(r))
  const grow = 1 + 1.4 * Math.sin((view.tilt * Math.PI) / 180)
  const round = (v: number) => Math.ceil(v / SIZE_STEP) * SIZE_STEP
  return { width: round((width * c + height * s) * grow), height: round((width * s + height * c) * grow) }
}

/**
 * Lays the plane out for a view: sized (planeSize, or `size` if given: at least that big while the view is being
 * changed, so the map's canvas isn't resized every frame), centred on the host, tilted and turned about its middle.
 */
export function applyView(host: HTMLElement, plane: HTMLElement, view: ViewAngle, size = planeSize(host.clientWidth, host.clientHeight, view)): void {
  const { width, height } = size
  host.style.perspective = view.tilt > 0 ? `${PERSPECTIVE}px` : ''
  host.style.perspectiveOrigin = '50% 50%'
  plane.style.inset = 'auto'
  plane.style.width = `${width}px`
  plane.style.height = `${height}px`
  plane.style.left = `${(host.clientWidth - width) / 2}px`
  plane.style.top = `${(host.clientHeight - height) / 2}px`
  plane.style.transformOrigin = '50% 50%'
  plane.style.transform = view.tilt > 0 || view.rotation !== 0 ? `rotateX(${view.tilt}deg) rotateZ(${view.rotation}deg)` : ''
}

/** A point of the plane as it appears on the host (CSS px from its top left), and how much nearer or farther it is (1: as far as the middle). */
export interface Projected {
  x: number
  y: number
  scale: number
}

/**
 * Where a point of the plane (CSS px from the plane's top left, i.e. the map canvas's own coordinates) appears on the
 * host, exactly as applyView's CSS puts it there: turned (rotateZ) and tilted (rotateX) about the plane's middle, then
 * seen in perspective from PERSPECTIVE px in front of the host's middle (where the plane's middle is). Used to stand
 * things upright on the plane (names: billboards.ts).
 */
export function projectToScreen(px: number, py: number, view: ViewAngle, plane: { width: number; height: number }, host: { width: number; height: number }): Projected {
  const r = (view.rotation * Math.PI) / 180
  const t = (view.tilt * Math.PI) / 180
  const x = px - plane.width / 2
  const y = py - plane.height / 2
  // rotateZ, then rotateX (CSS applies the right-most transform first): the far side (top) leans away, z < 0.
  const x1 = x * Math.cos(r) - y * Math.sin(r)
  const y1 = x * Math.sin(r) + y * Math.cos(r)
  const y2 = y1 * Math.cos(t)
  const z2 = y1 * Math.sin(t)
  const scale = view.tilt > 0 ? PERSPECTIVE / (PERSPECTIVE - z2) : 1
  return { x: host.width / 2 + x1 * scale, y: host.height / 2 + y2 * scale, scale }
}

/**
 * The reverse of projectToScreen: the point of the plane (map canvas coordinates) that appears at a point of the host,
 * or null where the host shows no plane there (beyond its horizon, which the tilt range never reaches on screen).
 */
export function unprojectFromScreen(sx: number, sy: number, view: ViewAngle, plane: { width: number; height: number }, host: { width: number; height: number }): { x: number; y: number } | null {
  const r = (view.rotation * Math.PI) / 180
  const t = (view.tilt * Math.PI) / 180
  const u = sx - host.width / 2
  const v = sy - host.height / 2
  // Undo the perspective: v = y1·cos t · d / (d − y1·sin t), so y1 = v·d / (d·cos t + v·sin t).
  const d = PERSPECTIVE
  const denominator = view.tilt > 0 ? d * Math.cos(t) + v * Math.sin(t) : 1
  if (denominator <= 0) return null
  const y1 = view.tilt > 0 ? (v * d) / denominator : v
  const scale = view.tilt > 0 ? d / (d - y1 * Math.sin(t)) : 1
  const x1 = u / scale
  // Undo the turn.
  const x = x1 * Math.cos(r) + y1 * Math.sin(r)
  const y = -x1 * Math.sin(r) + y1 * Math.cos(r)
  return { x: x + plane.width / 2, y: y + plane.height / 2 }
}

