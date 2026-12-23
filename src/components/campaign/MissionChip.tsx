import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { useGameStore } from '../../store/gameStore'
import { useClickOutside } from '../ui/useClickOutside'
import GoalTracker from './GoalTracker'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

/**
 * A campaign mission's goal in the top bar: a chip with the goal's number that opens the goal card
 * (GoalTracker) under the bar, over any panel. The card opens by itself once a story beat has been read
 * (the briefing, so at the start), and stays open until the chip, its ✕ or a click outside it closes it; a goal not looked
 * at yet makes the chip pulse. While the goal has a hint target, the thing to use is ringed: the chip
 * sets `data-hint` on the page, and index.css rings the element with the same `data-hint`.
 */
export default function MissionChip() {
  const { t } = useTranslation()
  const missionId = useGameStore((s) => s.game?.campaign?.mission)
  const goal = useGameStore((s) => s.game?.campaign?.goal ?? 0)
  const story = useGameStore((s) => s.game?.campaign?.story ?? null)
  const over = useGameStore((s) => s.game?.outcome !== null)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, open, () => setOpen(false))
  // The goal last opened: the chip pulses for one not looked at yet.
  const [seen, setSeen] = useState<string | null>(null)
  const hintOpen = useGameStore((s) => s.goalHintOpen)
  const mission = missionId ? MISSIONS[missionId] : undefined
  const shown = !!mission && goal < mission.goals.length && !story && !over
  const goalKey = mission ? `${mission.id}:${goal}` : null
  const target = shown && hintOpen ? mission.goals[goal].hint : undefined

  // The card opens once a story beat has been read: after the prologue and briefing, at the start.
  const storyBefore = useRef(story)
  useEffect(() => {
    if (storyBefore.current && !story) {
      setOpen(true)
      setSeen(goalKey)
    }
    storyBefore.current = story
  }, [story, goalKey])

  useEffect(() => {
    const root = document.documentElement
    if (target) root.dataset.hint = target
    else delete root.dataset.hint
    return () => void delete root.dataset.hint
  }, [target])

  if (!shown) return null
  const label = t('campaign.tracker.chip', { mission: t(`campaign.missions.${mission.id}`) })
  const fresh = seen !== goalKey && !open
  return (
    <div ref={ref} className="relative">
      <Button
        onClick={() => {
          setOpen(!open)
          setSeen(goalKey)
        }}
        aria-expanded={open}
        data-mission-chip
        aria-label={label}
        title={label}
        className={cn('-my-1 flex min-h-9 items-center gap-1 rounded-full border px-2 text-xs sm:gap-1.5 sm:px-2.5 font-semibold tabular-nums', open ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-amber-400/50 text-amber-200 hover:bg-amber-400/10', fresh && 'animate-pulse bg-amber-400/25')}
      >
        <span aria-hidden="true">🎯</span>
        {/* The smallest phones (below 360 px) have room for the icon only: the card says which goal. */}
        <span className="max-[359px]:hidden">
          {goal + 1}/{mission.goals.length}
        </span>
      </Button>
      {open && (
        <div className="absolute top-full left-0 mt-2 whitespace-normal">
          <GoalTracker onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
