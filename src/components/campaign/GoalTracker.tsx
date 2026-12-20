import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { dayOf } from '../../game/step'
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
  const day = useGameStore((s) => (s.game ? dayOf(s.game.tick) : 1))
  // The mission's places on the map come from its refs, which change rarely (not every tick).
  const refs = useGameStore((s) => s.game?.campaign?.refs)
  const systems = useGameStore((s) => s.game?.systems)
  const mission = missionId ? MISSIONS[missionId] : undefined
  const current = mission?.goals[goal]
  const [hintOpen, setHintOpen] = useState(true)
  const target = !story && !over && hintOpen ? current?.hint : undefined
  const shown = !!mission && !!current && !story && !over
  const trackerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = document.documentElement
    if (target) root.dataset.hint = target
    else delete root.dataset.hint
    return () => void delete root.dataset.hint
  }, [target])

  // Panels and dialogs under it end above it (--goal-tracker-h, see index.css), so it hides none of them.
  useEffect(() => {
    const tracker = trackerRef.current
    if (!shown || !tracker) return
    const root = document.documentElement
    const measure = () => root.style.setProperty('--goal-tracker-h', `${Math.ceil(window.innerHeight - tracker.getBoundingClientRect().top)}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(tracker)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      root.style.setProperty('--goal-tracker-h', '0px')
    }
  }, [shown])

  if (!mission || !current || story || over) return null
  return (
    <section
      ref={trackerRef}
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
      <p className="mt-0.5 flex items-baseline justify-between gap-3 font-semibold text-slate-100">
        <span>{t(`campaign.${mission.id}.goal.${current.id}`)}</span>
        {current.deadline !== undefined && (
          <span className={`shrink-0 text-xs tabular-nums ${current.deadline - day < 20 ? 'text-red-300' : 'text-amber-200'}`}>
            {t('campaign.tracker.deadline', { day, deadline: current.deadline })}
          </span>
        )}
        {current.until !== undefined && <span className="shrink-0 text-xs text-emerald-300 tabular-nums">{t('campaign.tracker.deadline', { day, deadline: current.until })}</span>}
      </p>
      {mission.targets && refs && systems && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {mission.targets(refs).map(({ systemId, by }) => (
            <li key={systemId}>
              <button
                type="button"
                onClick={() => useGameStore.getState().focusSystem(systemId)}
                title={t('campaign.tracker.showOnMap')}
                className={`rounded-full border px-2 py-0.5 text-xs ${by === 'player' ? 'border-emerald-500/60 text-emerald-200' : by === 'rival' ? 'border-red-500/60 text-red-300 line-through' : 'border-slate-600 text-slate-200 hover:border-amber-400'}`}
              >
                {by === 'player' ? '✓ ' : by === 'rival' ? '✗ ' : ''}
                {systems[systemId]?.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {mission.fail && <p className="mt-0.5 text-xs font-semibold text-red-300">⚠ {t(`campaign.${mission.id}.fail`)}</p>}
      {hintOpen && <p className="mt-0.5 text-slate-300">{t(`campaign.${mission.id}.hint.${current.id}`)}</p>}
    </section>
  )
}
