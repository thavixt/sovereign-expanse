import { useTranslation } from 'react-i18next'
import { attitudeOf, attitudeWord } from '../game/diplomacy/attitude'
import type { EmpireId } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import Button from './ui/Button'
import { cn } from './ui/cn'
import { useDialogKeys } from './useDialogKeys'

/**
 * A rival is considering war on the player (it paused the game; see warnings.ts), or (the last rivals left being
 * allies) ending its alliance (endgame.ts): who, its attitude with the reasons, and the way to the Diplomacy panel.
 */
export default function WarWarningDialog({ entryId }: { entryId: number }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const me = useMe()
  const { closeWarWarning, setDiplomacyOpen } = useGameStore.getState()
  const entry = game?.log.find((e) => e.id === entryId)
  const rivalId = entry?.message.params?.empire as EmpireId | undefined
  // Which message: a warning of war, or the end of an alliance (the same dialog, its own words).
  const texts = entry?.message.key === 'log.allianceEnding' ? 'allianceEnding' : 'warWarning'
  const openDiplomacy = () => {
    closeWarWarning(false)
    setDiplomacyOpen(true)
  }
  // T opens Diplomacy, as on the map (Space is Continue: closeTopPanel).
  useDialogKeys({ t: openDiplomacy })
  if (!game || !rivalId || !game.empires[rivalId]) return null
  const rival = game.empires[rivalId]
  const { attitude, factors } = attitudeOf(game, rivalId, me)
  const reasons = [...factors].sort((a, b) => a.points - b.points)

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
            {t(`${texts}.title`)}
          </h2>
          <Button onClick={() => closeWarWarning(false)} aria-label={t('warWarning.close')} variant="ghost">
            ✕
          </Button>
        </header>
        <p className="text-sm text-slate-300">
          <span className="font-semibold" style={{ color: cssColor(rival.color) }}>
            {empireName(t, rival)}
          </span>{' '}
          {t(`${texts}.body`, { days: entry?.message.params?.days })}
        </p>
        <p className="mt-3 text-sm text-red-300">{t('warWarning.attitude', { word: t(`attitude.${attitudeWord(attitude)}`), value: attitude > 0 ? `+${attitude}` : attitude })}</p>
        <ul className="mt-1 space-y-0.5 rounded-md bg-slate-800/50 px-2 py-1 text-xs">
          {reasons.map((f) => (
            <li key={f.reason} className="flex justify-between gap-3">
              <span>{t(`attitudeReason.${f.reason}`)}</span>
              <span className={cn('tabular-nums', f.points < 0 ? 'text-red-300' : 'text-emerald-300')}>{f.points > 0 ? `+${f.points}` : f.points}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-400">{t(`${texts}.advice`)}</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button onClick={() => closeWarWarning(true)} shortcut="Space" variant="outline">
            {t('warWarning.continue')}
          </Button>
          <Button
            autoFocus
            onClick={openDiplomacy}
            shortcut="T"
            variant="solid" tone="amber"
          >
            {t('warWarning.diplomacy')}
          </Button>
        </div>
      </div>
    </div>
  )
}
