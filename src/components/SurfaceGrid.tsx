import { useDndContext } from '@dnd-kit/core'
import CloudLayer from './CloudLayer'
import { hasTurret, turretCount } from '../game/economy/turrets'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ADJACENCY } from '../game/data/buildings'
import { hasAdjacencyBonus, neighbourTiles } from '../game/economy/economy'
import { batteryCover } from '../game/combat/combat'
import type { BuildingType, Planet, StarType } from '../game/types'
import { colonySurface, type Owner } from '../tactical/surface/terrain'
import { renderResolution } from '../render/resolution'
import { useGameStore } from '../store/gameStore'
import type { SurfaceTool } from './BuildPalette'
import SurfaceTile from './SurfaceTile'
import { cn } from './ui/cn'

interface Props {
  planet: Planet
  /** Per tile: true if its building is working today (from colonyReport). */
  working: boolean[] | null
  /** Called when a tile is clicked; omitted for planets the player can't build on. */
  onTileClick?: (tile: number, corner: number) => void
  /** Whether a tool dragged from the build palette could be dropped on a tile. */
  canDrop?: (tool: Exclude<SurfaceTool, null>, tile: number) => boolean
  /** A Defense Battery is being placed (picked or dragged): the grid shades the ground batteries cover. */
  placingBattery?: boolean
  /** The building being placed (picked or dragged), if any: free tiles where it would get its adjacency bonus are marked. */
  placing?: BuildingType | null
  /** Whose colony it is (its buildings' architecture and colour); none for an empty world. */
  owner?: Owner
  /** The system's star, whose light tints the ground. */
  star?: StarType
}

/** Ground for a world nobody holds (no buildings to colour). */
const NO_OWNER: Owner = { color: 0x94a3b8 }

/**
 * The planet's surface: drawn as the ground battle draws it (tactical/surface: the ground by planet type, terrain, roads,
 * and buildings in the owner's architecture and colour, queued ones faint), with a grid of transparent tiles over it that
 * take clicks and tools dragged from the build palette and show what the drawing can't (drop targets, a battery's reach,
 * ✦, unstaffed buildings, the construction under way). Under it, a line describes the tile last tapped or hovered
 * (touch screens have no tooltips).
 */
export default function SurfaceGrid({ planet, working, onTileClick, canDrop, placingBattery = false, placing = null, owner = NO_OWNER, star }: Props) {
  const { t } = useTranslation()
  const side = Math.round(Math.sqrt(planet.surface.length))
  const queue = planet.colony?.construction ?? []
  const sharp = useGameStore((s) => s.settings.sharpGraphics)
  // The drawing: as wide as the grid (it is square), drawn again when the surface, the queue, the owner or the size changes.
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState(0)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => setSize(box.clientWidth))
    observer.observe(box)
    setSize(box.clientWidth)
    return () => observer.disconnect()
  }, [])
  const { color: ownerColor, species: ownerSpecies } = owner
  const plannedKey = queue.filter((o) => o.building !== 'turret').map((o) => `${o.tile}:${o.building}`).join(',')
  // Defense turrets, built (tile:corner:0) and queued (tile:corner:1).
  const turretKey = [
    ...planet.surface.flatMap((t, i) => [0, 1, 2, 3].filter((c) => hasTurret(t, c)).map((c) => `${i}:${c}:0`)),
    ...queue.filter((o) => o.building === 'turret').map((o) => `${o.tile}:${o.corner ?? 0}:1`),
  ].join(',')
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size <= 0) return
    const planned = plannedKey ? plannedKey.split(',').map((entry) => {
      const [tile, building] = entry.split(':')
      return { tile: Number(tile), building: building as NonNullable<Planet['surface'][number]['building']> }
    }) : []
    const turrets = turretKey ? turretKey.split(',').map((entry) => {
      const [tile, corner, planned] = entry.split(':').map(Number)
      return { tile, corner, planned: planned === 1 }
    }) : []
    colonySurface(canvas, { planetType: planet.type, star, seed: planet.id, side, tiles: planet.surface, planned, turrets }, size, renderResolution(), { color: ownerColor, species: ownerSpecies })
  }, [planet.surface, planet.type, planet.id, plannedKey, turretKey, side, size, star, ownerColor, ownerSpecies, sharp])
  const [described, setDescribed] = useState<number | null>(null)
  // The tile under the mouse (or a dragged tool), for the reach a battery placed there would have.
  const [hovered, setHovered] = useState<number | null>(null)
  const { over } = useDndContext()
  const target = (over?.data.current?.tile as number | undefined) ?? hovered
  // While placing a battery: the ground the colony's batteries (built or queued) cover, and what one on the target would.
  const covered = new Set<number>()
  const preview = new Set<number>()
  if (placingBattery) {
    planet.surface.forEach((tile, i) => {
      if (tile.building === 'defenseBattery' || queue.some((o) => o.tile === i && o.building === 'defenseBattery')) for (const c of batteryCover(side, i)) covered.add(c)
    })
    if (target !== null && planet.surface[target] && !planet.surface[target].building && planet.surface[target].terrain !== 'rough') {
      for (const c of batteryCover(side, target)) preview.add(c)
    }
  }

  // While placing a building with an adjacency bonus: the free tiles beside the building it needs (built or queued).
  const rule = placing ? ADJACENCY[placing] : null
  const bonusSpots = new Set<number>()
  if (rule) {
    const holds = (i: number, building: BuildingType) => planet.surface[i].building === building || queue.some((o) => o.tile === i && o.building === building)
    planet.surface.forEach((tile, i) => {
      if (tile.building || tile.terrain === 'rough' || queue.some((o) => o.tile === i)) return
      if (neighbourTiles(planet, i).some((n) => holds(n, rule.next))) bonusSpots.add(i)
    })
  }

  /** What a tile holds: its terrain, its building (and whether it is staffed) or what is queued there. */
  const describe = (i: number): string => {
    const tile = planet.surface[i]
    const terrain = t(`terrain.${tile.terrain}`)
    const queued = queue.find((o) => o.tile === i)
    if (tile.building) {
      if (working && !working[i]) return t('planet.unstaffed', { building: t(`building.${tile.building}`) })
      const turrets = turretCount(tile)
      const text = `${t('planet.tileWithBuilding', { building: t(`building.${tile.building}`), terrain })}${turrets > 0 ? ` ${t('planet.turretsHere', { count: turrets })}` : ''}`
      const rule = ADJACENCY[tile.building]
      return rule && hasAdjacencyBonus(planet, i) ? `${text} ${t('planet.adjacencyActive', { next: t(`building.${rule.next}`) })}` : text
    }
    return queued ? t('planet.queuedOn', { building: t(`building.${queued.building}`), terrain }) : t('planet.tile', { terrain })
  }

  return (
    <div>
      <div ref={boxRef} className="relative overflow-hidden rounded-lg border border-slate-700/70 bg-slate-950">
        <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 block size-full" aria-hidden="true" />
        {/* The atmosphere: clouds and their shadows drifting over the surface, gone while a building is being placed. */}
        <CloudLayer seed={planet.id} type={planet.type} size={size} hidden={placingBattery || placing !== null} />
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }} onPointerLeave={() => setHovered(null)}>
        {planet.surface.map((tile, i) => {
          // A queued building on the tile (a queued turret is drawn at its corner, not as a building).
          const queuedAt = queue.findIndex((o) => o.tile === i && o.building !== 'turret')
          const queuedBuilding = queuedAt >= 0 ? queue[queuedAt].building : null
          return (
            <SurfaceTile
              key={i}
              index={i}
              description={describe(i)}
              idle={Boolean(tile.building && working && !working[i])}
              bonus={hasAdjacencyBonus(planet, i)}
              queued={queuedBuilding && queuedBuilding !== 'turret' ? { ...queue[queuedAt], building: queuedBuilding, first: queuedAt === 0 } : null}
              cover={preview.has(i) ? 'preview' : covered.has(i) ? 'covered' : null}
              bonusSpot={bonusSpots.has(i)}
              onClick={
                onTileClick &&
                ((corner: number) => {
                  setDescribed(i)
                  onTileClick(i, corner)
                })
              }
              onHover={() => {
                setDescribed(i)
                setHovered(i)
              }}
              canDrop={canDrop}
            />
          )
        })}
        </div>
      </div>
      {onTileClick && (
        <p className={cn('mt-1.5 min-h-4 text-xs text-slate-400', !placingBattery && !rule && 'truncate')} aria-live="polite">
          {placingBattery ? t('planet.batteryReach') : described !== null && planet.surface[described] && !rule ? describe(described) : !rule ? t('planet.tileHint') : null}
          {rule && placing && (
            <span className="text-amber-300">
              {placingBattery && ' '}✦{' '}
              {bonusSpots.size > 0
                ? t('planet.adjacencySpots', { building: t(`building.${placing}`), rule: t('planet.adjacencyRule', { bonus: rule.bonus, next: t(`building.${rule.next}`) }) })
                : t('planet.adjacencyNone', { next: t(`building.${rule.next}`) })}
            </span>
          )}
        </p>
      )}
    </div>
  )
}
