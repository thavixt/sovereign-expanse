import { useTranslation } from 'react-i18next'
import type { EmpireId } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import { speciesLabel } from './speciesText'
import Button from './ui/Button'

/**
 * An empire is out of the game (it paused the game; the event log has the entry too): who, how it fell (its last
 * colony lost, or a surrender to whom), and how many empires are left. Continue (Space) lets time run; ✕ stays paused.
 */
export default function EliminatedDialog({ entryId }: { entryId: number }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const { closeEliminated } = useGameStore.getState()
  const entry = game?.log.find((e) => e.id === entryId)
  const fallenId = entry?.message.params?.empire as EmpireId | undefined
  if (!game || !entry || !fallenId || !game.empires[fallenId]) return null
  const fallen = game.empires[fallenId]
  // A surrender logged with it (the same moment): to whom.
  const surrender = game.log.find((e) => e.empireId === entry.empireId && e.message.key === 'log.surrendered' && e.message.params?.empire === fallenId && e.tick === entry.tick)
  const victor = surrender ? game.empires[surrender.message.params!.target as EmpireId] : undefined
  const left = game.empireOrder.filter((id) => game.empires[id].eliminatedAt === null).length

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/50 pad-safe-4" onClick={() => closeEliminated(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="eliminated-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-600 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-3 flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">
            🏳️
          </span>
          <h2 id="eliminated-title" className="flex-1 text-lg font-semibold">
            {t('eliminated.title')}
          </h2>
          <Button onClick={() => closeEliminated(false)} aria-label={t('eliminated.close')} title={t('eliminated.close')} variant="ghost">
            ✕
          </Button>
        </header>
        <p className="text-sm text-slate-300">
          <span className="font-semibold" style={{ color: cssColor(fallen.color) }}>
            {empireName(t, fallen)}
          </span>
          {fallen.species && <span className="text-slate-400"> ({speciesLabel(t, fallen.species)})</span>}{' '}
          {victor ? (
            <>
              {t('eliminated.surrendered')}{' '}
              <span className="font-semibold" style={{ color: cssColor(victor.color) }}>
                {empireName(t, victor)}
              </span>
              .
            </>
          ) : (
            t('eliminated.fell')
          )}
        </p>
        <p className="mt-3 text-sm text-slate-400">{t('eliminated.left', { count: left })}</p>
        <div className="mt-4 flex justify-end">
          <Button autoFocus onClick={() => closeEliminated(true)} shortcut="Space" variant="solid" tone="sky">
            {t('eliminated.continue')}
          </Button>
        </div>
      </div>
    </div>
  )
}
