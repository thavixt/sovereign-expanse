import { Application } from 'pixi.js'
import { useEffect, useRef } from 'react'
import { BillboardLayer } from '../render/billboards'
import { EffectLayer } from '../render/effectLayer'
import { GalaxyRenderer } from '../render/galaxyRenderer'
import { attachMapInput } from '../render/input'
import { mapView } from '../render/mapView'
import { renderResolution } from '../render/resolution'
import { applyView, clampView, DEFAULT_VIEW, planeSize, projectToScreen, VIEW_SPEED, type ViewAngle } from '../render/view'
import { useGameStore } from '../store/gameStore'
import { isWaiting } from '../game/step'

/**
 * Hosts the Pixi galaxy map. The Application is created once; every frame the renderer
 * reads the store with getState() (no React subscription), so the map never re-renders React.
 */
/** The depth shade for a tilt: from the top of the screen (the far side) down to the middle, stronger the steeper. */
const depthShade = (tilt: number) =>
  tilt > 0 ? `linear-gradient(to bottom, rgba(2, 6, 23, ${(0.6 * Math.sin((tilt * Math.PI) / 180)).toFixed(3)}) 0%, rgba(2, 6, 23, 0) 55%)` : 'none'

/** The zoom is kept with the options once it has held still this long (ms). */
const ZOOM_KEEP_MS = 600

export default function GalaxyCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  // The plane the map's canvases sit on, tilted and turned for the view (render/view.ts, docs/CAMERA.md).
  const planeRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  // Depth: the far side of the tilted map a little darker (docs/CAMERA.md stage 3), over the plane, under names and fleets.
  const depthRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = planeRef.current!
    const app = new Application()
    let disposed = false
    let ready = false
    let cleanup = () => {}

    // The view, as last kept in the options.
    const { cameraTilt, cameraRotation } = useGameStore.getState().settings
    let view: ViewAngle = clampView({ tilt: cameraTilt, rotation: cameraRotation })
    let laidOut = { width: 0, height: 0 }
    /** The view is being changed (keys held or a Ctrl-drag): the plane then only grows, and is fitted once it ends. */
    let adjusting = false
    /** The view change a Ctrl-drag or two fingers asked for since the last frame, in degrees (applied once a frame). */
    let dragged = { tilt: 0, rotation: 0 }
    /**
     * Lays the plane out for the view; the map's canvas follows when the plane's size changed (Pixi resizes only on a
     * window resize, and a resize redraws the whole map: while adjusting, the plane only grows, so that is rare).
     */
    const layOut = () => {
      const outer = hostRef.current!
      const fit = planeSize(outer.clientWidth, outer.clientHeight, view)
      const size = adjusting ? { width: Math.max(fit.width, laidOut.width), height: Math.max(fit.height, laidOut.height) } : fit
      applyView(outer, host, view, size)
      if (depthRef.current) depthRef.current.style.background = depthShade(view.tilt)
      mapView.view = view
      mapView.host = { width: hostRef.current!.clientWidth, height: hostRef.current!.clientHeight }
      const actual = { width: host.clientWidth, height: host.clientHeight }
      if (ready && !disposed && (actual.width !== laidOut.width || actual.height !== laidOut.height)) app.resize()
      laidOut = actual
    }
    layOut()
    window.addEventListener('resize', layOut)

    void app
      .init({ resizeTo: host, antialias: true, background: 0x020617, resolution: renderResolution(), autoDensity: true })
      .then(() => {
        ready = true
        // React Strict Mode unmounts before an async init finishes: tear down here instead.
        if (disposed) {
          app.destroy({ removeView: true }, { children: true })
          return
        }
        app.canvas.classList.add('block', 'touch-none')
        host.appendChild(app.canvas)
        const renderer = new GalaxyRenderer(app)
        mapView.camera = renderer.camera
        // Superweapon blasts, drawn over the map.
        const effects = new EffectLayer(host)
        // Systems' names, upright above the tilted plane (render/billboards.ts).
        const billboards = new BillboardLayer(hostRef.current!)
        // Pixi renders every frame by default; here a frame is rendered only when the map changed.
        app.ticker.remove(app.render, app)
        renderer.viewRotation = (view.rotation * Math.PI) / 180
        // Picking measures on screen: the current view's projection (render/view.ts).
        renderer.toScreen = (x, y) => {
          const outer = hostRef.current!
          return projectToScreen(x, y, view, { width: renderer.camera.width, height: renderer.camera.height }, { width: outer.clientWidth, height: outer.clientHeight })
        }
        // New and loaded games start at the zoom last used; it is kept once it has held still a moment.
        renderer.startZoom = useGameStore.getState().settings.cameraZoom
        let keptZoom = renderer.startZoom
        let zoomSince = performance.now()
        let lastZoom = keptZoom
        const keepView = () => useGameStore.getState().updateSettings({ cameraTilt: view.tilt, cameraRotation: view.rotation })
        const detach = attachMapInput(app.canvas, renderer, {
          nameAt: (clientX, clientY) => {
            const rect = hostRef.current!.getBoundingClientRect()
            return billboards.nameAt(clientX - rect.left, clientY - rect.top)
          },
          onResetView: () => {
            view = { ...DEFAULT_VIEW }
            layOut()
            renderer.viewRotation = 0
            keepView()
          },
          onViewSettled: () => {
            // Fitted to the view again, now that it holds still.
            adjusting = false
            layOut()
            keepView()
          },
          // A Ctrl-drag or two fingers (input.ts: already in degrees).
          onViewBy: (tilt, rotation) => {
            dragged = { tilt: dragged.tilt + tilt, rotation: dragged.rotation + rotation }
          },
          // A 2D battle uses W and A itself (withdraw, auto-resolve).
          canPan: () => {
            const { game } = useGameStore.getState()
            return !(game && isWaiting(game))
          },
          onSelect: (target, touch, add) => {
            const store = useGameStore.getState()
            // Picking a patrol: a click picks the system (or the system of a stopped fleet clicked).
            if (store.patrolPick && store.game) {
              const fleet = 'fleetId' in target ? store.game.fleets[target.fleetId] : undefined
              const systemId = 'fleetId' in target ? (fleet && fleet.path.length === 0 ? fleet.systemId : null) : target.systemId
              if (systemId) store.pickPatrolSystem(systemId)
              return
            }
            // With Shift: more of your fleets (a stray click keeps those you have).
            if (add) {
              if ('fleetId' in target) store.toggleFleet(target.fleetId)
              return
            }
            if ('fleetId' in target) store.selectFleet(target.fleetId)
            // On a touch screen, tapping a system keeps your selected fleet, so the system panel
            // can offer to send it there (there is no right-click).
            else store.selectSystem(target.systemId, touch && target.systemId !== null)
          },
          onCommand: (systemId) => {
            useGameStore.getState().sendFleets(systemId)
          },
          onOpen: (systemId) => {
            useGameStore.getState().openSystem(systemId)
          },
          onBox: (box) => {
            const div = boxRef.current
            if (!div) return
            div.hidden = box === null
            if (box) for (const side of ['left', 'top', 'width', 'height'] as const) div.style[side] = `${box[side]}px`
          },
          onBoxSelect: (ids) => {
            if (!useGameStore.getState().patrolPick) useGameStore.getState().addFleets(ids)
          },
          onHover: (systemId) => useGameStore.getState().setHoveredSystem(systemId),
        })
        const onTick = () => {
          // Held arrow keys, a Ctrl-drag and two fingers tilt and turn the view, once a frame.
          if (renderer.heldView.size > 0 || dragged.tilt !== 0 || dragged.rotation !== 0) {
            const held = (d: Parameters<typeof renderer.heldView.has>[0]) => (renderer.heldView.has(d) ? 1 : 0)
            const seconds = Math.min(app.ticker.deltaMS, 100) / 1000
            view = clampView({
              tilt: view.tilt + (held('tiltMore') - held('tiltLess')) * VIEW_SPEED.tilt * seconds + dragged.tilt,
              rotation: view.rotation + (held('turnRight') - held('turnLeft')) * VIEW_SPEED.rotation * seconds + dragged.rotation,
            })
            dragged = { tilt: 0, rotation: 0 }
            adjusting = true
            layOut()
            renderer.viewRotation = (view.rotation * Math.PI) / 180
          }
          // The "Sharp graphics" option (or a move to a screen of another density) changed.
          const resolution = renderResolution()
          if (app.renderer.resolution !== resolution) {
            app.renderer.resize(app.screen.width, app.screen.height, resolution)
            renderer.invalidate()
          }
          const store = useGameStore.getState()
          if (renderer.update(store, app.ticker.deltaMS)) app.render()
          // The zoom: kept with the options once it has held still (not on every wheel step).
          const zoom = renderer.camera.zoom
          if (zoom !== lastZoom) [lastZoom, zoomSince] = [zoom, performance.now()]
          else if (zoom !== keptZoom && performance.now() - zoomSince > ZOOM_KEEP_MS) {
            keptZoom = zoom
            renderer.startZoom = zoom
            store.updateSettings({ cameraZoom: zoom })
          }
          effects.update(store.game, store.me, renderer.camera, renderer, performance.now(), resolution)
          const outer = hostRef.current!
          billboards.update(renderer, renderer.camera, view, { width: outer.clientWidth, height: outer.clientHeight }, resolution)
        }
        app.ticker.add(onTick)
        cleanup = () => {
          app.ticker.remove(onTick)
          if (mapView.camera === renderer.camera) mapView.camera = null
          mapView.view = null
          mapView.host = null
          detach()
          renderer.destroy()
          effects.destroy()
          billboards.destroy()
          app.destroy({ removeView: true }, { children: true })
        }
      })

    return () => {
      disposed = true
      window.removeEventListener('resize', layOut)
      if (ready) cleanup()
    }
  }, [])

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 overflow-hidden">
        <div ref={planeRef} className="absolute inset-0" />
        <div ref={depthRef} className="pointer-events-none absolute inset-0" />
        {/* The box selecting fleets (Shift and drag): on the screen, above the tilted map, so it stays upright. */}
        <div ref={boxRef} hidden className="pointer-events-none absolute z-10 border border-sky-300/80 bg-sky-400/10" />
      </div>
    </>
  )
}
