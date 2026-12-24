import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { coloniesOf } from '../game/state'
import { dayOf } from '../game/step'
import type { GameState } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Button from './ui/Button'
import { cn } from './ui/cn'

/**
 * A saved game on the start screen (a custom game, or a campaign mission), with a button to resume it and a
 * ✕ under its colour that deletes it (a second click confirms: a save deleted is gone).
 */
export default function ContinueCard({ saved, onDelete }: { saved: GameState; onDelete: () => void }) {
  const { t } = useTranslation()
  const continueGame = useGameStore((s) => s.continueGame)
  const player = saved.empires[saved.playerId]
  const mission = saved.campaign?.mission
  const [deleting, setDeleting] = useState(false)

  const title = mission ? `${t(`campaign.missions.${mission}`)}` : empireName(t, player);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3">
      <div className="flex shrink-0 flex-col items-center gap-1.5">
        <span className="size-3 rounded-full" style={{ backgroundColor: cssColor(player.color) }} />
        <Button
          variant="ghost"
          tone="red"
          aria-label={t('start.deleteSave')}
          title={deleting ? t('start.deleteSaveConfirm') : t('start.deleteSave')}
          className={cn('-m-2 rounded-md p-2 text-xs leading-none', deleting && 'bg-red-500/20 text-red-300')}
          onBlur={() => setDeleting(false)}
          onClick={() => (deleting ? onDelete() : setDeleting(true))}
        >
          <span aria-hidden="true">✕</span>
        </Button>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold" title={title}>
          {mission ? `🎖️ ${title}` : title}
        </p>
        <p className={cn('text-xs text-slate-400', deleting && 'hidden')}>
          {mission
            ? t('start.savedMission', {
              day: dayOf(saved.tick),
              difficulty: t(`difficulty.${saved.options.difficulty}`)
            })
            : t('start.savedSummary', {
              day: dayOf(saved.tick),
              size: t(`galaxySize.${saved.options.galaxySize}`),
              count: coloniesOf(saved, saved.playerId).length,
              difficulty: t(`difficulty.${saved.options.difficulty}`),
            })}
        </p>
        {deleting && <p className="text-xs text-red-300">{t('start.deleteSaveConfirm')}</p>}
      </div>
      <Button
        onClick={() => continueGame(saved)}
        variant="solid"
      >
        {t('start.continue')}
      </Button>
    </div>
  )
}
