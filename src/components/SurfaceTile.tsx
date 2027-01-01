import { useDndContext, useDroppable } from '@dnd-kit/core'
import { BUILDINGS } from '../game/data/buildings'
import type { BuildingType } from '../game/types'
import type { SurfaceTool } from './BuildPalette'
import Button from './ui/Button'
import { cn } from './ui/cn'

interface Props {
  index: number
  /** What the tile holds, for its label (see SurfaceGrid). */
  description: string
  /** Its building is not working today (no worker). */
  idle: boolean
  /** Its building gets its adjacency bonus (ADJACENCY). */
  bonus: boolean
  /** Construction queued on it, and whether it is the one being built now. */
  queued: { building: BuildingType; daysLeft: number; first: boolean } | null
  /** While a Defense Battery is placed: the ground batteries cover, or would cover from the tile pointed at. */
  cover?: 'covered' | 'preview' | null
  /** While a building is placed: it would get its adjacency bonus here. */
  bonusSpot?: boolean
  /** Omitted for planets the player can't build on: the tile is then inert. Given the corner clicked (0 north-west to 3 south-east), for turrets. */
  onClick?: (corner: number) => void
  onHover: () => void
  /** Whether dropping a dragged tool here would work. */
  canDrop?: (tool: Exclude<SurfaceTool, null>, tile: number) => boolean
}

/**
 * One surface tile, transparent over the drawn surface (SurfaceGrid): a button to click, and a drop target for tools
 * dragged from the build palette, with what the drawing doesn't show on top.
 */
export default function SurfaceTile({ index, description, idle, bonus, queued, cover = null, bonusSpot = false, onClick, onHover, canDrop }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: `tile-${index}`, data: { tile: index }, disabled: !onClick })
  const { active } = useDndContext()
  const dragged = active?.data.current?.tool as Exclude<SurfaceTool, null> | undefined
  // While a tool is dragged: tiles that would take it are outlined, the one under it ringed (red if it wouldn't).
  const valid = dragged && canDrop ? canDrop(dragged, index) : false
  const dropClass = !dragged ? '' : isOver ? (valid ? 'ring-2 ring-sky-300' : 'ring-2 ring-red-400') : valid ? 'ring-1 ring-sky-400/50' : ''
  const progress = queued?.first ? 1 - queued.daysLeft / BUILDINGS[queued.building].days : 0

  return (
    <Button
      ref={setNodeRef}
      title={description}
      aria-label={description}
      disabled={!onClick}
      onClick={
        onClick &&
        ((e) => {
          // The quarter of the tile clicked: where a turret goes (a keyboard click has no point: the first corner).
          const r = e.currentTarget.getBoundingClientRect()
          const right = e.clientX - r.left > r.width / 2
          const low = e.clientY - r.top > r.height / 2
          onClick(e.detail === 0 ? 0 : (right ? 1 : 0) + (low ? 2 : 0))
        })
      }
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover()}
      className={cn('relative flex aspect-square items-center justify-center overflow-hidden border border-transparent transition enabled:hover:bg-white/10 disabled:cursor-default', queued && 'border-dashed border-sky-400/60', dropClass)}
    >
      {cover && <span className={cn('pointer-events-none absolute inset-0', cover === 'preview' ? 'bg-red-400/45 ring-2 ring-red-300/70 ring-inset' : 'bg-red-500/30')} aria-hidden="true" />}
      {/* The building being placed would get its adjacency bonus here. */}
      {bonusSpot && (
        <span className="pointer-events-none absolute inset-0.5 flex items-center justify-center rounded-sm bg-amber-300/15 text-lg text-amber-200 ring-2 ring-amber-300/80 ring-inset [text-shadow:0_0_4px_rgb(0_0_0)]" aria-hidden="true">
          ✦
        </span>
      )}
      {/* An unstaffed building: dimmed, with a red mark. */}
      {idle && <span className="pointer-events-none absolute inset-0 bg-slate-950/55" aria-hidden="true" />}
      {idle && <span className="absolute top-1 right-1 size-2 rounded-full bg-red-500 ring-1 ring-slate-950" />}
      {bonus && !idle && <span className="absolute top-0.5 left-1 text-xs leading-none text-amber-300 [text-shadow:0_0_3px_rgb(0_0_0)]" aria-hidden="true">✦</span>}
      {queued?.first && (
        <span className="absolute inset-x-1 bottom-1 h-1 rounded-full bg-slate-950/70">
          <span className="block h-full rounded-full bg-sky-400" style={{ width: `${progress * 100}%` }} />
        </span>
      )}
    </Button>
  )
}
