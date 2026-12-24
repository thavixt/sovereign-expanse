import { Application } from 'pixi.js'
import { useEffect, useRef } from 'react'
import { EffectLayer } from '../render/effectLayer'
import { GalaxyRenderer } from '../render/galaxyRenderer'
import { attachMapInput } from '../render/input'
import { mapView } from '../render/mapView'
import { renderResolution } from '../render/resolution'
import { useGameStore } from '../store/gameStore'
import { isWaiting } from '../game/step'

/**
 * Hosts the Pixi galaxy map. The Application is created once; every frame the renderer
 * reads the store with getState() (no React subscription), so the map never re-renders React.
 */
export default function GalaxyCanvas() {
  const hostRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const host = hostRef.current!
    const app = new Application()
    let disposed = false
    let ready = false
    let cleanup = () => {}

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
        // Pixi renders every frame by default; here a frame is rendered only when the map changed.
        app.ticker.remove(app.render, app)
        const detach = attachMapInput(app.canvas, renderer, {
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
          // The "Sharp graphics" option (or a move to a screen of another density) changed.
          const resolution = renderResolution()
          if (app.renderer.resolution !== resolution) {
            app.renderer.resize(app.screen.width, app.screen.height, resolution)
            renderer.invalidate()
          }
          const store = useGameStore.getState()
          if (renderer.update(store, app.ticker.deltaMS)) app.render()
          effects.update(store.game, store.me, renderer.camera, renderer, performance.now(), resolution)
        }
        app.ticker.add(onTick)
        cleanup = () => {
          app.ticker.remove(onTick)
          if (mapView.camera === renderer.camera) mapView.camera = null
          detach()
          renderer.destroy()
          effects.destroy()
          app.destroy({ removeView: true }, { children: true })
        }
      })

    return () => {
      disposed = true
      if (ready) cleanup()
    }
  }, [])

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 overflow-hidden" />
      {/* The box selecting fleets (Shift and drag). */}
      <div ref={boxRef} hidden className="pointer-events-none absolute border border-sky-300/80 bg-sky-400/10" />
    </>
  )
}
