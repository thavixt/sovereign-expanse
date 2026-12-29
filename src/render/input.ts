// Map input: drag to pan, wheel or pinch to zoom, click to select, right-click (or a long press
// on a touch screen) to order the selected fleets, Shift to select several, WASD (held) to move the camera, and the
// arrow keys (held), a Ctrl-drag (up / down tilts, sideways turns) or two fingers (twist turns, both up or down tilts,
// pinch zooms) to tilt and turn the view, Home to set it back (render/view.ts).
import type { FleetId, SystemId } from '../game/types'
import type { GalaxyRenderer, PanDirection, ViewDirection } from './galaxyRenderer'
import { VIEW_DRAG } from './view'

/** Camera keys, by physical position (KeyboardEvent.code), so non-QWERTY layouts get the same block. */
const PAN_KEYS: Record<string, PanDirection> = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right' }
/** View keys: the arrows. */
const VIEW_KEYS: Record<string, ViewDirection> = { ArrowUp: 'tiltMore', ArrowDown: 'tiltLess', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight' }

const isTyping = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement

/** A press that moves less than this (screen px) is a click, not a drag. */
const CLICK_SLOP = 5
/** Holding a finger still on a system this long (ms) orders the selected fleet there. */
const LONG_PRESS_MS = 450
/** Two clicks (or taps) on the same system within this many ms make a double click. */
const DOUBLE_CLICK_MS = 400

/** A box on the screen (px from the map host's top left, as the view projects it: upright whatever the tilt). */
export interface ScreenBox {
  left: number
  top: number
  width: number
  height: number
}

export interface MapInputHandlers {
  /** Left click or tap: a fleet marker if one is under the pointer, else a system or empty space. `add`: with Shift held. */
  onSelect: (target: { fleetId: FleetId } | { systemId: SystemId | null }, touch: boolean, add: boolean) => void
  /** A selection box is being dragged with Shift (screen px; null: no longer). */
  onBox: (box: ScreenBox | null) => void
  /** The fleets in a finished selection box. */
  onBoxSelect: (fleetIds: FleetId[]) => void
  /** Right click or long press on a system. */
  onCommand: (systemId: SystemId) => void
  /** A double click (or double tap) on a system: open it (its planet view). */
  onOpen: (systemId: SystemId) => void
  /** The system under a mouse pointer changed (null: none, or the pointer left the map). */
  onHover: (systemId: SystemId | null) => void
  /** Whether held keys may pan the map now (not while a 2D battle, with its own keys, covers it). */
  canPan: () => boolean
  /** The system whose name is at a point of the window (client px), if any: a click on a name acts on its system. */
  nameAt?: (clientX: number, clientY: number) => SystemId | null
  /** Home: the view back to its default angle. */
  onResetView: () => void
  /** The view keys were all let go, or a Ctrl-drag ended (the angle can be kept now). */
  onViewSettled: () => void
  /** A Ctrl-drag or a two-finger gesture changed the view: by this many degrees of tilt and of rotation. */
  onViewBy: (tilt: number, rotation: number) => void
}

/** Attaches the listeners; returns a function that removes them. */
export function attachMapInput(canvas: HTMLCanvasElement, renderer: GalaxyRenderer, handlers: MapInputHandlers): () => void {
  const pointers = new Map<number, { x: number; y: number }>()
  let dragged = false
  let pressStart = { x: 0, y: 0 }
  let pinchDistance = 0
  /** Fingers on screen in client px (the plane moves under them while the view turns), and whether two of them changed the view. */
  const fingers = new Map<number, { x: number; y: number }>()
  let twisted = false
  /** Dragging a selection box (Shift held when the mouse button went down) rather than the map. */
  let boxing = false
  let longPress: ReturnType<typeof setTimeout> | undefined
  /** The long press already gave its order: the release does nothing. */
  let ordered = false
  /** Ctrl held when the mouse button went down: the drag turns and tilts the view; from where (client px, as the plane moves under it). */
  let viewDrag: { x: number; y: number } | null = null
  const cancelLongPress = () => clearTimeout(longPress)

  // The pointer in the canvas's own coordinates: offsetX / offsetY, which hold even when the map is tilted and turned
  // (render/view.ts); from the client position if the event came from elsewhere.
  const local = (e: PointerEvent | WheelEvent) => {
    if (e.target === canvas) return { x: e.offsetX, y: e.offsetY }
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const pinch = () => {
    const [a, b] = [...pointers.values()]
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  }

  // On the screen, not the tilted plane, so the box stays an upright rectangle.
  const boxTo = (point: { x: number; y: number }): ScreenBox => {
    const p = renderer.toScreen(point.x, point.y)
    const start = renderer.toScreen(pressStart.x, pressStart.y)
    return { left: Math.min(p.x, start.x), top: Math.min(p.y, start.y), width: Math.abs(p.x - start.x), height: Math.abs(p.y - start.y) }
  }

  const onPointerDown = (e: PointerEvent) => {
    // Keep getting its moves off the canvas (a pointer the browser no longer knows can't be captured: carry on without).
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      // Nothing to capture.
    }
    // Ctrl and the left button: a drag that turns and tilts the view, not the map.
    if (pointers.size === 0 && e.pointerType === 'mouse' && e.button === 0 && e.ctrlKey && handlers.canPan()) {
      viewDrag = { x: e.clientX, y: e.clientY }
      pointers.set(e.pointerId, local(e))
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      canvas.style.cursor = 'move'
      return
    }
    const p = local(e)
    pointers.set(e.pointerId, p)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 1) {
      dragged = false
      ordered = false
      pressStart = p
      boxing = e.pointerType === 'mouse' && e.button === 0 && e.shiftKey
      if (e.pointerType !== 'mouse') {
        longPress = setTimeout(() => {
          const systemId = renderer.systemAt(p.x, p.y, true, true) ?? handlers.nameAt?.(e.clientX, e.clientY) ?? null
          if (dragged || pointers.size !== 1 || !systemId) return
          ordered = true
          navigator.vibrate?.(15)
          handlers.onCommand(systemId)
        }, LONG_PRESS_MS)
      }
    } else if (pointers.size === 2) {
      cancelLongPress()
      dragged = true // a pinch is never a click
      pinchDistance = pinch().distance
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (viewDrag) {
      // Sideways turns, up leans the map further away (as ↑ does).
      handlers.onViewBy(-(e.clientY - viewDrag.y) * VIEW_DRAG.tilt, (e.clientX - viewDrag.x) * VIEW_DRAG.rotation)
      viewDrag = { x: e.clientX, y: e.clientY }
      return
    }
    const p = local(e)
    const prev = pointers.get(e.pointerId)
    if (!prev) {
      // (Orders too: F sends the selected fleets to what the pointer is on, a lane's tip included.)
      const hovered = renderer.systemAt(p.x, p.y, false, true) ?? handlers.nameAt?.(e.clientX, e.clientY) ?? null
      renderer.hoveredSystemId = hovered
      handlers.onHover(hovered)
      canvas.style.cursor = hovered || renderer.fleetAt(p.x, p.y) ? 'pointer' : 'default'
      return
    }
    pointers.set(e.pointerId, p)
    const before = new Map(fingers)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 2) {
      // Two fingers: pinch zooms, a twist turns the view, both moving up or down tilt it.
      const { distance, mid } = pinch()
      if (pinchDistance > 0) renderer.camera.zoomAt(mid.x, mid.y, distance / pinchDistance)
      pinchDistance = distance
      const ids = [...fingers.keys()]
      const [a0, b0] = ids.map((id) => before.get(id) ?? fingers.get(id)!)
      const [a1, b1] = ids.map((id) => fingers.get(id)!)
      let turn = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x)
      if (turn > Math.PI) turn -= 2 * Math.PI
      if (turn < -Math.PI) turn += 2 * Math.PI
      // Tilt by how far the point between them moves up or down (each event moves one finger), but not in a pinch: only
      // while the fingers' distance changes much less than that point moves.
      const midMove = (a1.y + b1.y - a0.y - b0.y) / 2
      const spread = Math.hypot(b1.x - a1.x, b1.y - a1.y) - Math.hypot(b0.x - a0.x, b0.y - a0.y)
      const together = Math.abs(spread) < Math.abs(midMove) * 0.5 ? midMove : 0
      if (turn !== 0 || together !== 0) {
        twisted = true
        handlers.onViewBy(-together * VIEW_DRAG.tilt, (turn * 180) / Math.PI)
      }
      return
    }
    if (!dragged && Math.hypot(p.x - pressStart.x, p.y - pressStart.y) > CLICK_SLOP) {
      dragged = true
      cancelLongPress()
    }
    if (dragged && boxing) {
      handlers.onBox(boxTo(p))
    } else if (dragged) {
      canvas.style.cursor = 'grabbing'
      renderer.camera.panBy(p.x - prev.x, p.y - prev.y)
    }
  }

  // The last left click on a system, for telling a double click (or double tap).
  let lastClick: { systemId: SystemId; at: number } | null = null
  const onPointerUp = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return
    fingers.delete(e.pointerId)
    // A two-finger gesture that turned or tilted the view is over: keep the angle.
    if (twisted && pointers.size < 2) {
      twisted = false
      handlers.onViewSettled()
    }
    if (viewDrag) {
      viewDrag = null
      canvas.style.cursor = 'default'
      handlers.onViewSettled()
      return
    }
    if (pointers.size > 0) return
    cancelLongPress()
    canvas.style.cursor = 'default'
    const p = local(e)
    if (boxing && dragged) {
      handlers.onBox(null)
      if (e.type !== 'pointercancel') handlers.onBoxSelect(renderer.fleetsIn(boxTo(p)))
      return
    }
    if (dragged || ordered || e.type === 'pointercancel') return
    const touch = e.pointerType !== 'mouse'
    if (e.button === 0) {
      const fleetId = renderer.fleetAt(p.x, p.y, touch)
      const systemId = fleetId ? null : (renderer.systemAt(p.x, p.y, touch) ?? handlers.nameAt?.(e.clientX, e.clientY) ?? null)
      handlers.onSelect(fleetId ? { fleetId } : { systemId }, touch, e.shiftKey)
      // A second click on the same system soon after: a double click, which opens it.
      const now = performance.now()
      if (systemId && !e.shiftKey && lastClick?.systemId === systemId && now - lastClick.at < DOUBLE_CLICK_MS) {
        lastClick = null
        handlers.onOpen(systemId)
      } else lastClick = systemId ? { systemId, at: now } : null
    } else if (e.button === 2) {
      const systemId = renderer.systemAt(p.x, p.y, false, true) ?? handlers.nameAt?.(e.clientX, e.clientY) ?? null
      if (systemId) handlers.onCommand(systemId)
    }
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const p = local(e)
    renderer.camera.zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015))
  }

  const onPointerLeave = () => {
    renderer.hoveredSystemId = null
    handlers.onHover(null)
  }
  const onContextMenu = (e: Event) => e.preventDefault()

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('contextmenu', onContextMenu)

  // Held keys pan the camera every frame (see GalaxyRenderer.panWithKeys).
  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !handlers.canPan()) return
    const direction = PAN_KEYS[e.code]
    if (direction) renderer.heldPan.add(direction)
    const view = VIEW_KEYS[e.code]
    if (view) {
      // The arrows would scroll a panel otherwise.
      e.preventDefault()
      renderer.heldView.add(view)
    }
    if (e.code === 'Home' && !e.repeat) handlers.onResetView()
  }
  const onKeyUp = (e: KeyboardEvent) => {
    const direction = PAN_KEYS[e.code]
    if (direction) renderer.heldPan.delete(direction)
    const view = VIEW_KEYS[e.code]
    if (view && renderer.heldView.delete(view) && renderer.heldView.size === 0) handlers.onViewSettled()
  }
  // Key-up events are lost when the window loses focus: stop rather than keep scrolling.
  const releaseAll = () => {
    renderer.heldPan.clear()
    if (renderer.heldView.size > 0) {
      renderer.heldView.clear()
      handlers.onViewSettled()
    }
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseAll)
  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerUp)
    canvas.removeEventListener('pointerleave', onPointerLeave)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('contextmenu', onContextMenu)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', releaseAll)
    releaseAll()
    cancelLongPress()
  }
}
