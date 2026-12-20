import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { useGameStore } from '../../store/gameStore'
import GoalTracker from './GoalTracker'

/**
 * A campaign mission's goal in the top bar: a chip with the goal's number that opens the goal card
 * under the bar, over any panel (the card in the corner is under them). A tap outside closes it.
 */
export default function MissionChip() {
  const { t } = useTranslation()
  const missionId = useGameStore((s) => s.game?.campaign?.mission)
  const goal = useGameStore((s) => s.game?.campaign?.goal ?? 0)
  const story = useGameStore((s) => s.game?.campaign?.story ?? null)
  const over = useGameStore((s) => s.game?.outcome !== null)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const mission = missionId ? MISSIONS[missionId] : undefined
  const shown = !!mission && goal < mission.goals.length && !story && !over

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  if (!shown) return null
  const label = t('campaign.tracker.chip', { mission: t(`campaign.missions.${mission.id}`) })
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        data-mission-chip
        aria-label={label}
        title={label}
        className={`-my-1 flex min-h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold tabular-nums ${open ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-amber-400/50 text-amber-200 hover:bg-amber-400/10'}`}
      >
        <span aria-hidden="true">🎯</span>
        {goal + 1}/{mission.goals.length}
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-2 whitespace-normal">
          <GoalTracker popover />
        </div>
      )}
    </div>
  )
}
