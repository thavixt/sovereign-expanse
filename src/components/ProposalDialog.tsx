import { useTranslation } from 'react-i18next'
import { TICKS_PER_DAY } from '../game/data/time'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Kbd from './ui/Kbd'
import Button from './ui/Button'
import clsx from 'clsx'

/** Each kind of offer's icon and texts (`proposal.*` keys). */
const KIND = {
  peace: { icon: '🕊️', title: 'proposal.title', text: 'proposal.peace', accept: 'proposal.accept', decline: 'proposal.decline' },
  trade: { icon: '🤝', title: 'proposal.tradeTitle', text: 'proposal.trade', accept: 'proposal.acceptTrade', decline: 'proposal.decline' },
  alliance: { icon: '🛡️', title: 'proposal.allianceTitle', text: 'proposal.alliance', accept: 'proposal.acceptAlliance', decline: 'proposal.decline' },
  joinWar: { icon: '⚔️', title: 'proposal.joinWarTitle', text: 'proposal.joinWar', accept: 'proposal.acceptCall', decline: 'proposal.refuseCall' },
} as const

/**
 * An offer to the player of peace, trade or an alliance, or an ally's call to arms (it paused the game):
 * Accept, Decline (refusing a call to arms ends the alliance), or Later (the offer stays in the diplomacy
 * panel until it lapses; a call to arms that lapses counts as refused).
 */
export default function ProposalDialog({ proposalId }: { proposalId: number }) {
  const { t } = useTranslation()
  const proposal = useGameStore((s) => s.game?.proposals.find((p) => p.id === proposalId))
  const from = useGameStore((s) => (proposal ? s.game?.empires[proposal.from] : undefined))
  // A call to arms: the empire that declared war on the ally.
  const enemy = useGameStore((s) => (proposal?.against ? s.game?.empires[proposal.against] : undefined))
  const tick = useGameStore((s) => s.game?.tick ?? 0)
  const { closeProposal, issue } = useGameStore.getState()
  if (!proposal || !from) {
    // Answered or lapsed meanwhile.
    return null
  }
  const answer = (accept: boolean) => {
    if (issue({ type: 'answerProposal', empireId: proposal.to, proposalId, accept })) closeProposal(false)
  }
  const button = 'rounded-lg px-4 py-2 text-sm transition'

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/50 pad-safe-4" onClick={() => closeProposal(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proposal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-emerald-700/70 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-3 flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">
            {KIND[proposal.kind].icon}
          </span>
          <h2 id="proposal-title" className="flex-1 text-lg font-semibold text-slate-100">
            {t(KIND[proposal.kind].title)}
          </h2>
          <Button onClick={() => closeProposal(false)} aria-label={t('system.close')} className="text-slate-500 hover:text-white">
            ✕
          </Button>
        </header>
        <p className="mb-1 text-sm text-slate-300">
          <span className="font-semibold" style={{ color: cssColor(from.color) }}>
            {empireName(t, from)}
          </span>{' '}
          {t(KIND[proposal.kind].text, { enemy: enemy ? empireName(t, enemy) : '' })}
        </p>
        <p className="mb-5 text-xs text-slate-400">{t('proposal.lapses', { count: Math.max(1, Math.ceil((proposal.expiresAt - tick) / TICKS_PER_DAY)) })}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => closeProposal(true)} aria-keyshortcuts="Space" className={clsx(button, 'flex items-center gap-2 border border-slate-600 text-slate-200 hover:border-slate-400 hover:text-white')}>
            {t('proposal.later')}
            <Kbd k="Space" />
          </Button>
          <Button onClick={() => answer(false)} className={clsx(button, 'border border-red-600/70 text-red-200 hover:border-red-400')}>
            {t(KIND[proposal.kind].decline)}
          </Button>
          <Button autoFocus onClick={() => answer(true)} className={clsx(button, 'bg-emerald-500 font-semibold text-slate-950 hover:bg-emerald-400')}>
            {t(KIND[proposal.kind].accept)}
          </Button>
        </div>
      </div>
    </div>
  )
}
