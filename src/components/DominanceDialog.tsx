import { useTranslation } from 'react-i18next'
import { DOMINANCE } from '../game/data/endgame'
import { dominanceDaysLeft, populationShares } from '../game/dominance'
import type { EmpireId } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import Button from './ui/Button'

/**
 * A dominance countdown has started, or is nearly over (it paused the game; see dominance.ts): who holds the galaxy's
 * people and how much of them (a bar against the line to hold), what dominance victory is, the days left, and what to
 * do about it: hold on, if it is the player's; break it, if it is a rival's. Continue (Space) lets time run; ✕ stays paused.
 */
export default function DominanceDialog({ entryId }: { entryId: number }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const me = useMe()
  const { closeDominanceNotice } = useGameStore.getState()
  const entry = game?.log.find((e) => e.id === entryId)
  const holderId = entry?.message.params?.empire as EmpireId | undefined
  if (!game || !entry || !holderId || !game.empires[holderId]) return null
  const holder = game.empires[holderId]
  const near = entry.message.key === 'log.dominanceNear'
  const mine = holderId === me
  const share = populationShares(game).get(holderId) ?? 0
  const days = dominanceDaysLeft(game) ?? DOMINANCE.days
  const line = Math.round(DOMINANCE.share * 100)
  const name = (
    <span className="font-semibold" style={{ color: cssColor(holder.color) }}>
      {mine ? t('dominanceNotice.you') : empireName(t, holder)}
    </span>
  )

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/50 pad-safe-4" onClick={() => closeDominanceNotice(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dominance-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-amber-500/60 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-3 flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">
            👑
          </span>
          <h2 id="dominance-title" className="flex-1 text-lg font-semibold text-amber-200">
            {t(near ? 'dominanceNotice.nearTitle' : 'dominanceNotice.title')}
          </h2>
          <Button onClick={() => closeDominanceNotice(false)} aria-label={t('dominanceNotice.close')} title={t('dominanceNotice.close')} variant="ghost">
            ✕
          </Button>
        </header>
        <p className="text-sm text-slate-300">
          {name} {t(mine ? 'dominanceNotice.holdYou' : 'dominanceNotice.hold', { share: Math.round(share * 100) })}
        </p>
        {/* The share, against the line to hold. */}
        <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-slate-800" role="img" aria-label={t('dominanceNotice.bar', { share: Math.round(share * 100), line })}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, backgroundColor: cssColor(holder.color) }} />
          <div className="absolute inset-y-0 w-0.5 bg-amber-300" style={{ left: `${line}%` }} />
        </div>
        <p className="mt-1 text-right text-[11px] text-amber-300/80">{t('dominanceNotice.line', { line })}</p>
        {!near && <p className="mt-2 text-sm text-slate-400">{t('dominanceNotice.what', { line, days: DOMINANCE.days })}</p>}
        <p className="mt-3 text-base font-semibold text-amber-200 tabular-nums">{t('dominanceNotice.daysLeft', { count: days })}</p>
        <p className="mt-1 text-sm text-slate-300">{t(mine ? 'dominanceNotice.adviceYou' : 'dominanceNotice.advice', { line })}</p>
        <div className="mt-4 flex justify-end">
          <Button autoFocus onClick={() => closeDominanceNotice(true)} shortcut="Space" variant="solid" tone="amber">
            {t('dominanceNotice.continue')}
          </Button>
        </div>
      </div>
    </div>
  )
}
