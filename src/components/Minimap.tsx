import { useEffect, useRef, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { mapView } from '../render/mapView'
import { drawMinimap, minimapToWorld, minimapTransform } from '../render/minimap'
import { renderResolution } from '../render/resolution'
import { useGameStore } from '../store/gameStore'
import { PANEL_REFRESH_MS } from '../store/panelGame'
import { MAP_RELATIONS, RELATION_COLORS } from '../render/relationColors'
import { cssColor } from '../i18n/message'
import Button from './ui/Button'
import { cn } from './ui/cn'
import CloseButton from './ui/CloseButton'

/**
 * The whole galaxy small, bottom right (G, its ✕ or Options shows or hides it; hidden, a small button with
 * its key opens it again): charted systems, owners and fleets in sight, and the part the map shows as a
 * rectangle. A click or drag moves the map there. Redrawn on its own animation frames, only when something
 * it shows changed: at once for the camera and the selection, but for the game itself (every tick while time
 * runs) at most every PANEL_REFRESH_MS. Its 🤝 button (top left) switches the map between colouring empires by owner and by
 * relation to the player (the diplomacy view, with a legend above the minimap).
 */
export default function Minimap() {
  const { t } = useTranslation()
  const shown = useGameStore((s) => s.settings.minimap)
  const mapMode = useGameStore((s) => s.mapMode)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // The map's tilt and rotation, beside it (updated as the arrow keys change them).
  const tiltRef = useRef<HTMLSpanElement>(null)
  const turnRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!shown) return
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let last: unknown[] = []
    let lastAngles = ''
    let drawnAt = 0
    let frame = 0
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      const view = mapView.view
      // A turn left reads as negative: −180° to 180°. Texts only when the angles change.
      const turned = Math.round(view ? (view.rotation > 180 ? view.rotation - 360 : view.rotation) : 0)
      const angles = view ? `${Math.round(view.tilt)}|${turned}` : ''
      if (angles !== lastAngles && tiltRef.current && turnRef.current) {
        tiltRef.current.textContent = view ? t('minimap.tilt', { value: Math.round(view.tilt) }) : ''
        turnRef.current.textContent = view ? t('minimap.turned', { value: turned === 0 ? '0' : turned.toLocaleString('en-US').replace('-', '−') }) : ''
        lastAngles = angles
      }
      const store = useGameStore.getState()
      const camera = mapView.camera
      if (!store.game || !store.me || !camera) return
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const resolution = renderResolution()
      const host = mapView.host
      const inputs = [store.game, store.me, store.revealMap, store.mapMode, store.selectedSystemId, camera.x, camera.y, camera.zoom, camera.width, camera.height, width, height, resolution, view?.tilt, view?.rotation, host?.width, host?.height]
      if (inputs.every((value, i) => value === last[i])) return
      // Only the game changed (time running): not more often than the panels follow it.
      if (inputs.every((value, i) => i === 0 || value === last[i]) && now - drawnAt < PANEL_REFRESH_MS) return
      last = inputs
      drawnAt = now
      if (canvas.width !== Math.round(width * resolution) || canvas.height !== Math.round(height * resolution)) {
        canvas.width = Math.round(width * resolution)
        canvas.height = Math.round(height * resolution)
      }
      ctx.setTransform(resolution, 0, 0, resolution, 0, 0)
      drawMinimap(ctx, width, height, { game: store.game, me: store.me, revealMap: store.revealMap, mode: store.mapMode, selectedSystemId: store.selectedSystemId, camera, view: view && host ? { angle: view, host } : null })
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [shown, t])

  const setShown = (minimap: boolean) => useGameStore.getState().updateSettings({ minimap })

  // Hidden: only a small button with its key, which opens it again.
  if (!shown) {
    return (
      <Button
        variant="outline"
        size="xs"
        shortcut="G"
        title={t('minimap.show')}
        aria-label={t('minimap.show')}
        className="pointer-events-auto shrink-0 gap-1.5 bg-slate-950/85 shadow-lg"
        onClick={() => setShown(true)}
      >
        <span aria-hidden="true">🗺️</span>
      </Button>
    )
  }

  /** Centres the map on the point under the pointer. */
  const moveTo = (e: PointerEvent<HTMLCanvasElement>) => {
    const game = useGameStore.getState().game
    const camera = mapView.camera
    if (!game || !camera) return
    const rect = e.currentTarget.getBoundingClientRect()
    // The minimap is turned with the map: the point under the pointer, turned back.
    const turned = { width: rect.width, height: rect.height, rotation: mapView.view?.rotation ?? 0 }
    const world = minimapToWorld(minimapTransform(game, rect.width, rect.height), e.clientX - rect.left, e.clientY - rect.top, turned)
    camera.centerOn(world.x, world.y)
  }

  return (
    <div className="pointer-events-auto relative shrink-0">
      <canvas
        ref={canvasRef}
        aria-label={t('minimap.label')}
        className="block h-28 w-40 cursor-crosshair touch-none rounded-lg border border-slate-700/80 bg-slate-950/85 shadow-lg sm:h-40 sm:w-56"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          moveTo(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e)
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {/* The map's tilt and rotation, in small letters beside it. */}
      <div className="pointer-events-none absolute right-full bottom-1 mr-2 flex flex-col items-end text-[10px] leading-tight whitespace-nowrap text-slate-500 tabular-nums">
        <span ref={tiltRef} />
        <span ref={turnRef} />
      </div>
      {/* The diplomacy view: the map coloured by relation rather than owner. */}
      <div className="absolute top-1 left-1 leading-none">
        <Button
          variant="ghost"
          size="xs"
          active={mapMode === 'relations'}
          aria-pressed={mapMode === 'relations'}
          title={t(mapMode === 'relations' ? 'minimap.ownersView' : 'minimap.relationsView')}
          aria-label={t(mapMode === 'relations' ? 'minimap.ownersView' : 'minimap.relationsView')}
          className={cn('rounded-md px-1 py-0.5 text-sm', mapMode === 'relations' && 'bg-sky-500/25 ring-1 ring-sky-400/60')}
          onClick={() => useGameStore.getState().setMapMode(mapMode === 'relations' ? 'owners' : 'relations')}
        >
          <span aria-hidden="true">🤝</span>
        </Button>
      </div>
      {mapMode === 'relations' && (
        <ul className="pointer-events-none absolute right-0 bottom-full mb-1 flex max-w-56 flex-wrap justify-end gap-x-2 gap-y-0.5 rounded-md border border-slate-700/80 bg-slate-950/85 px-2 py-1 text-[10px] leading-tight text-slate-300 shadow-lg" aria-label={t('minimap.legend')}>
          {MAP_RELATIONS.map((relation) => (
            <li key={relation} className="flex items-center gap-1 whitespace-nowrap">
              <span className="size-2 rounded-full" style={{ backgroundColor: cssColor(RELATION_COLORS[relation]) }} aria-hidden="true" />
              {t(`mapRelation.${relation}`)}
            </li>
          ))}
        </ul>
      )}
      {/* Its ✕ hides it (as G does), leaving the button that opens it again. */}
      <div className="absolute top-1.5 right-2 text-xs leading-none">
        <CloseButton onClick={() => setShown(false)} label={t('minimap.hide')} shortcut="G" />
      </div>
    </div>
  )
}
