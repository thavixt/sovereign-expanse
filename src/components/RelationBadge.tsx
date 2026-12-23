import { useTranslation } from 'react-i18next'
import { relationOf } from '../game/diplomacy/relations'
import type { EmpireId } from '../game/types'
import { useGameStore } from '../store/gameStore'
import { cn } from './ui/cn'

/** "War", "Peace" or "Ally" next to another empire's name, with diplomacy on (nothing for the player's own, the pirates, or empires not met). */
export default function RelationBadge({ empireId }: { empireId: EmpireId }) {
  const { t } = useTranslation()
  const status = useGameStore((s) => {
    const { game, me } = s
    if (!game?.options.diplomacy || !me || empireId === me) return null
    const relation = relationOf(game, me, empireId)
    return relation?.alliance ? 'ally' : (relation?.status ?? null)
  })
  if (!status) return null
  const color = status === 'war' ? 'bg-red-500/20 text-red-200' : status === 'ally' ? 'bg-violet-500/25 text-violet-200' : 'bg-emerald-500/20 text-emerald-200'
  return <span className={cn('ml-1.5 rounded-full px-1.5 text-[0.7rem] font-semibold', color)}>{t(`diplomacy.${status}`)}</span>
}
