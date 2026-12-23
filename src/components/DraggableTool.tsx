import { useDraggable } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import type { SurfaceTool } from './BuildPalette'
import Button from './ui/Button'
import { cn } from './ui/cn'

interface Props {
  tool: Exclude<SurfaceTool, null>
  /** The tool is the one picked for clicking tiles. */
  selected: boolean
  onClick: () => void
  className: string
  children: ReactNode
}

/**
 * A build palette button: click it to pick the tool for clicking tiles, or drag it onto a
 * tile (see PlanetView's DndContext). Its `data.tool` tells the drop what to do.
 */
export default function DraggableTool({ tool, selected, onClick, className, children }: Props) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `tool-${tool}`, data: { tool } })
  return (
    <Button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      aria-pressed={selected}
      onClick={onClick}
      className={cn('touch-manipulation select-none [-webkit-touch-callout:none]', className, isDragging && 'opacity-50')}
    >
      {children}
    </Button>
  )
}
