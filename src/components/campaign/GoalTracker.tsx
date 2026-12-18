import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { useGameStore } from '../../store/gameStore'

/**
 * A campaign mission's current goal, bottom centre over the map and the planet view, with a hint
 * on how to do it. While the goal has a hint target, the thing to use is ringed: the tracker
 * sets `data-hint` on the page, and index.css rings the element with the same `data-hint`.
 */
export default function GoalTracker() {
  const { t } = useTranslation()
  const missionId = useGameStore((s) => s.game?.campaign?.mission)
  const goal = useGameStore((s) => s.game?.campaign?.goal ?? 0)
  const story = useGameStore((s) => s.game?.campaign?.story ?? null)
  const over = useGameStore((s) => s.game?.outcome !== null)
  const mission = missionId ? MISSIONS[missionId] : undefined
  const current = mission?.goals[goal]
  const [hintOpen, setHintOpen] = useState(true)
  const target = !story && !over && hintOpen ? current?.hint : undefined

  useEffect(() => {
    const root = document.documentElement
    if (target) root.dataset.hint = target
    else delete root.dataset.hint
    return () => void delete root.dataset.hint
  }, [target])

  if (!mission || !current || story || over) return null
  return (
    <section
      aria-live="polite"
      aria-label={t(`campaign.missions.${mission.id}`)}
      className="pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-35 w-[min(32rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-xl border border-amber-400/50 bg-slate-900/95 px-4 py-2.5 text-sm shadow-xl"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold tracking-wider text-amber-300/80 uppercase">
          {t(`campaign.missions.${mission.id}`)} · {t('campaign.tracker.goal', { number: goal + 1, count: mission.goals.length })}
        </span>
        <button type="button" onClick={() => setHintOpen(!hintOpen)} className="text-xs text-slate-400 hover:text-white">
          {hintOpen ? t('campaign.tracker.hide') : t('campaign.tracker.show')}
        </button>
      </div>
      <p className="mt-0.5 font-semibold text-slate-100">{t(`campaign.${mission.id}.goal.${current.id}`)}</p>
      {hintOpen && <p className="mt-0.5 text-slate-300">{t(`campaign.${mission.id}.hint.${current.id}`)}</p>}
    </section>
  )
}
