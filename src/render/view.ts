// The galaxy map seen at an angle (docs/CAMERA.md): the map's canvases sit on a "plane" element that CSS tilts away
// from the viewer (perspective + rotateX) and turns (rotateZ). The plane is sized for the current angle and rotation so
// it always fills the screen, and its middle stays in the middle of the screen, where the camera's centre is. Pointer
// positions come from the event's offsetX / offsetY, which browsers give in the canvas's own coordinates, so picking,
// dragging and zooming work on the turned plane as on a flat one. The renderer keeps names and docked fleets upright
// on screen (GalaxyRenderer.viewRotation), and WASD pans along the screen whatever the rotation.
//
// ↑ / ↓ (held) tilt the map more or less, ← / → turn it, Home sets the view back (input.ts); the angle and rotation are
// kept with the player's options (settings.cameraTilt / cameraRotation).

/** The viewer's distance from the plane (CSS perspective), in px. */
const PERSPECTIVE = 1600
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

/** Lays the plane out for a view: sized (see planeSize), centred on the host, tilted and turned about its middle. */
export function applyView(host: HTMLElement, plane: HTMLElement, view: ViewAngle): void {
  const { width, height } = planeSize(host.clientWidth, host.clientHeight, view)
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
