import { useTranslation } from 'react-i18next'
import { attitudeOf, attitudeWord } from '../game/diplomacy/attitude'
import type { EmpireId } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import Kbd from './ui/Kbd'
import Button from './ui/Button'
import clsx from 'clsx'

/**
 * A rival is considering war on the player (it paused the game; see warnings.ts): who, its
 * attitude with the reasons, and the way to the Diplomacy panel to do something about it.
 */
export default function WarWarningDialog({ entryId }: { entryId: number }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const me = useMe()
  const { closeWarWarning, setDiplomacyOpen } = useGameStore.getState()
  const entry = game?.log.find((e) => e.id === entryId)
  const rivalId = entry?.message.params?.empire as EmpireId | undefined
  if (!game || !rivalId || !game.empires[rivalId]) return null
  const rival = game.empires[rivalId]
  const { attitude, factors } = attitudeOf(game, rivalId, me)
  const reasons = [...factors].sort((a, b) => a.points - b.points)
  const button = 'rounded-lg px-4 py-2 text-sm transition'

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/50 pad-safe-4" onClick={() => closeWarWarning(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="war-warning-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-amber-600/70 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-3 flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">
            ⚠️
          </span>
          <h2 id="war-warning-title" className="flex-1 text-lg font-semibold text-amber-200">
            {t('warWarning.title')}
          </h2>
          <Button onClick={() => closeWarWarning(false)} aria-label={t('warWarning.close')} className="text-slate-500 hover:text-white">
            ✕
          </Button>
        </header>
        <p className="text-sm text-slate-300">
          <span className="font-semibold" style={{ color: cssColor(rival.color) }}>
            {empireName(t, rival)}
          </span>{' '}
          {t('warWarning.body')}
        </p>
        <p className="mt-3 text-sm text-red-300">{t('warWarning.attitude', { word: t(`attitude.${attitudeWord(attitude)}`), value: attitude > 0 ? `+${attitude}` : attitude })}</p>
        <ul className="mt-1 space-y-0.5 rounded-md bg-slate-800/50 px-2 py-1 text-xs">
          {reasons.map((f) => (
            <li key={f.reason} className="flex justify-between gap-3">
              <span>{t(`attitudeReason.${f.reason}`)}</span>
              <span className={clsx('tabular-nums', f.points < 0 ? 'text-red-300' : 'text-emerald-300')}>{f.points > 0 ? `+${f.points}` : f.points}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-400">{t('warWarning.advice')}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button onClick={() => closeWarWarning(true)} aria-keyshortcuts="Space" className={clsx(button, 'flex items-center gap-2 border border-slate-600 text-slate-200 hover:border-slate-400 hover:text-white')}>
            {t('warWarning.continue')}
            <Kbd k="Space" />
          </Button>
          <Button
            autoFocus
            onClick={() => {
              closeWarWarning(false)
              setDiplomacyOpen(true)
            }}
            className={clsx(button, 'bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400')}
          >
            {t('warWarning.diplomacy')}
          </Button>
        </div>
      </div>
    </div>
  )
}
