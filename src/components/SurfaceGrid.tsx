import { useDndContext } from '@dnd-kit/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ADJACENCY } from '../game/data/buildings'
import { PLANET_SIZE_SIDE } from '../game/data/planets'
import { hasAdjacencyBonus } from '../game/economy/economy'
import { batteryCover } from '../game/combat/combat'
import type { Planet } from '../game/types'
import type { SurfaceTool } from './BuildPalette'
import SurfaceTile from './SurfaceTile'
import { cn } from './ui/cn'

interface Props {
  planet: Planet
  /** Per tile: true if its building is working today (from colonyReport). */
  working: boolean[] | null
  /** Called when a tile is clicked; omitted for planets the player can't build on. */
  onTileClick?: (tile: number) => void
  /** Whether a tool dragged from the build palette could be dropped on a tile. */
  canDrop?: (tool: Exclude<SurfaceTool, null>, tile: number) => boolean
  /** A Defense Battery is being placed (picked or dragged): the grid shades the ground batteries cover. */
  placingBattery?: boolean
}

/**
 * The planet's surface grid: terrain, buildings, and queued construction. Its tiles take
 * clicks and tools dragged from the build palette. Under it, a line describes the tile last
 * tapped or hovered (touch screens have no tooltips).
 */
export default function SurfaceGrid({ planet, working, onTileClick, canDrop, placingBattery = false }: Props) {
  const { t } = useTranslation()
  const side = PLANET_SIZE_SIDE[planet.size]
  const queue = planet.colony?.construction ?? []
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

  /** What a tile holds: its terrain, its building (and whether it is staffed) or what is queued there. */
  const describe = (i: number): string => {
    const tile = planet.surface[i]
    const terrain = t(`terrain.${tile.terrain}`)
    const queued = queue.find((o) => o.tile === i)
    if (tile.building) {
      if (working && !working[i]) return t('planet.unstaffed', { building: t(`building.${tile.building}`) })
      const text = t('planet.tileWithBuilding', { building: t(`building.${tile.building}`), terrain })
      const rule = ADJACENCY[tile.building]
      return rule && hasAdjacencyBonus(planet, i) ? `${text} ${t('planet.adjacencyActive', { next: t(`building.${rule.next}`) })}` : text
    }
    return queued ? t('planet.queuedOn', { building: t(`building.${queued.building}`), terrain }) : t('planet.tile', { terrain })
  }

  return (
    <div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }} onPointerLeave={() => setHovered(null)}>
        {planet.surface.map((tile, i) => {
          const queuedAt = queue.findIndex((o) => o.tile === i)
          return (
            <SurfaceTile
              key={i}
              tile={tile}
              index={i}
              description={describe(i)}
              idle={Boolean(tile.building && working && !working[i])}
              bonus={hasAdjacencyBonus(planet, i)}
              queued={queuedAt >= 0 ? { ...queue[queuedAt], first: queuedAt === 0 } : null}
              cover={preview.has(i) ? 'preview' : covered.has(i) ? 'covered' : null}
              onClick={
                onTileClick &&
                (() => {
                  setDescribed(i)
                  onTileClick(i)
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
      {onTileClick && (
        <p className={cn('mt-1.5 min-h-4 text-xs text-slate-400', !placingBattery && 'truncate')} aria-live="polite">
          {placingBattery ? t('planet.batteryReach') : described !== null && planet.surface[described] ? describe(described) : t('planet.tileHint')}
        </p>
      )}
    </div>
  )
}
