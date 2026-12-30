import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { DOMINANCE } from '../game/data/endgame'
import { dominanceDaysLeft, populationShares } from '../game/dominance'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'

/**
 * The dominance countdown (docs/ENDGAME.md), in the top bar while one runs: 👑 and the days left, in the dominant
 * empire's colour; its title names the empire and its share of the galaxy's people.
 */
export default function DominanceChip() {
  const { t } = useTranslation()
  // Narrow: the empire, the days left and the share (rounded), not the whole game every tick.
  const shown = useGameStore(
    useShallow((s) => {
      const game = s.game
      const dominance = game?.dominance
      if (!game || !dominance) return null
      const empire = game.empires[dominance.empireId]
      return {
        name: empireName(t, empire),
        color: empire.color,
        mine: dominance.empireId === s.me,
        days: dominanceDaysLeft(game) ?? 0,
        share: Math.round((populationShares(game).get(dominance.empireId) ?? 0) * 100),
      }
    }),
  )
  if (!shown) return null
  const title = t(shown.mine ? 'dominance.oursTitle' : 'dominance.theirsTitle', { empire: shown.name, share: shown.share, days: shown.days, needed: Math.round(DOMINANCE.share * 100) })
  return (
    <span
      title={title}
      aria-label={title}
      className="flex shrink-0 items-center gap-1 rounded-full border border-slate-600 bg-slate-900/80 px-2 py-0.5 text-xs font-semibold tabular-nums"
      style={{ color: cssColor(shown.color) }}
    >
      <span aria-hidden="true">👑</span>
      {t('dominance.days', { count: shown.days })}
    </span>
  )
}
