import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { dayOf } from '../../game/step'
import { useGameStore } from '../../store/gameStore'
import Button from '../ui/Button'
import clsx from 'clsx'

/**
 * A campaign mission's current goal card, with a hint on how to do it, opened under the top bar by
 * its mission chip (MissionChip, which also rings what the hint points at), over any panel. ✕ closes it.
 */
export default function GoalTracker({ onClose }: { onClose: () => void }) {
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
  const hintOpen = useGameStore((s) => s.goalHintOpen)
  const { setGoalHintOpen } = useGameStore.getState()

  if (!mission || !current || story || over) return null
  return (
    <section
      aria-live="polite"
      aria-label={t(`campaign.missions.${mission.id}`)}
      className="pointer-events-auto w-96 max-w-[calc(100vw-2rem)] shrink-0 rounded-xl border border-amber-400/50 bg-slate-900/95 px-4 py-2.5 text-sm shadow-xl"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold tracking-wider text-amber-300/80 uppercase">
          {t(`campaign.missions.${mission.id}`)} · {t('campaign.tracker.goal', { number: goal + 1, count: mission.goals.length })}
        </span>
        <span className="flex shrink-0 items-baseline gap-3">
          <Button onClick={() => setGoalHintOpen(!hintOpen)} className="text-xs text-slate-400 hover:text-white">
            {hintOpen ? t('campaign.tracker.hide') : t('campaign.tracker.show')}
          </Button>
          <Button onClick={onClose} aria-label={t('campaign.tracker.close')} title={t('campaign.tracker.close')} className="-m-2 p-2 text-slate-500 hover:text-white">
            ✕
          </Button>
        </span>
      </div>
      <p className="mt-0.5 flex items-baseline justify-between gap-3 font-semibold text-slate-100">
        <span>{t(`campaign.${mission.id}.goal.${current.id}`)}</span>
        {current.deadline !== undefined && (
          <span className={clsx('shrink-0 text-xs tabular-nums', current.deadline - day < 20 ? 'text-red-300' : 'text-amber-200')}>
            {t('campaign.tracker.deadline', { day, deadline: current.deadline })}
          </span>
        )}
        {current.until !== undefined && <span className="shrink-0 text-xs text-emerald-300 tabular-nums">{t('campaign.tracker.deadline', { day, deadline: current.until })}</span>}
      </p>
      {mission.targets && refs && systems && (
        <ul className="mt-1 flex flex-wrap gap-1">
          {mission.targets(refs).map(({ systemId, by }) => (
            <li key={systemId}>
              <Button
                onClick={() => useGameStore.getState().focusSystem(systemId)}
                title={t('campaign.tracker.showOnMap')}
                className={clsx('rounded-full border px-2 py-0.5 text-xs', by === 'player' ? 'border-emerald-500/60 text-emerald-200' : by === 'rival' ? 'border-red-500/60 text-red-300 line-through' : 'border-slate-600 text-slate-200 hover:border-amber-400')}
              >
                {by === 'player' ? '✓ ' : by === 'rival' ? '✗ ' : ''}
                {systems[systemId]?.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {mission.fail && <p className="mt-0.5 text-xs font-semibold text-red-300">⚠ {t(`campaign.${mission.id}.fail`)}</p>}
      {hintOpen && <p className="mt-0.5 text-slate-300">{t(`campaign.${mission.id}.hint.${current.id}`)}</p>}
    </section>
  )
}
