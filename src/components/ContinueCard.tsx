import { useTranslation } from 'react-i18next'
import { coloniesOf } from '../game/state'
import { dayOf } from '../game/step'
import type { GameState } from '../game/types'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Button from './ui/Button'

/** A saved game on the start screen (a custom game, or a campaign mission), with a button to resume it. */
export default function ContinueCard({ saved }: { saved: GameState }) {
  const { t } = useTranslation()
  const continueGame = useGameStore((s) => s.continueGame)
  const player = saved.empires[saved.playerId]
  const mission = saved.campaign?.mission

  const title = mission ? `${t(`campaign.missions.${mission}`)}` : empireName(t, player);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3">
      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: cssColor(player.color) }} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold" title={title}>
          {mission ? `🎖️ ${title}` : title}
        </p>
        <p className="text-xs text-slate-400">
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
