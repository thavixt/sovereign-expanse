import { useTranslation } from 'react-i18next'
import { systemName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Button from './ui/Button'

/** Shown while the player picks the two systems of a patrol on the map: what to pick next, and Cancel (or Space). */
export default function PatrolPickBanner() {
  const { t } = useTranslation()
  const first = useGameStore((s) => s.patrolPick?.first ?? null)
  const firstName = useGameStore((s) => (first && s.game ? systemName(s.game, first) : null))
  const { cancelPatrolPick } = useGameStore.getState()

  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-amber-500/60 bg-slate-900/90 px-4 py-2 text-sm text-amber-100 shadow-xl">
      <span>{firstName ? t('fleet.patrolPickSecond', { system: firstName }) : t('fleet.patrolPickFirst')}</span>
      <Button onClick={cancelPatrolPick} shortcut="Space" variant="outline" size="xs" className="gap-1.5 text-sm">
        {t('fleet.patrolPickCancel')}
      </Button>
    </div>
  )
}
