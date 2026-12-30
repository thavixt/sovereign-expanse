import { usePanelGame } from '../store/panelGame'
import { useState } from 'react'
import { isLocked } from '../game/campaign/campaign'
import { useTranslation } from 'react-i18next'
import { TICKS_PER_DAY } from '../game/data/time'
import { attitudeOf, attitudeWord } from '../game/diplomacy/attitude'
import { GIFT_AMOUNTS, TRADE_CREDITS, TRADE_PER_COLONY } from '../game/data/diplomacy'
import { cantPay, creditPrice, dailyCost, paysInAlloys } from '../game/economy/money'
import { metEmpires } from '../game/diplomacy/diplomacy'
import { coloniesOf } from '../game/state'
import { relationOf } from '../game/diplomacy/relations'
import type { EmpireId, GameState } from '../game/types'
import { cssColor, empireName, formatRate } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import { SPY_FUNDINGS } from '../game/data/espionage'
import { counterIntelCost } from '../game/espionage/networks'
import IntelSection from './IntelSection'
import FundingButtons from './ui/FundingButtons'
import CloseButton from './ui/CloseButton'
import { speciesLabel } from './speciesText'
import Button from './ui/Button'
import { cn } from './ui/cn'

/**
 * Relations with every empire the player has met: war, peace or truce, since when, its
 * attitude toward the player (with the reasons), any offer it made, and buttons to declare
 * war (two clicks) or offer peace. On wide screens (`card`) a card on the left, in the fleet list's place (only one of
 * the two is open); otherwise a dialog over the map.
 */
/** Each kind of offer's Accept label. */
const ACCEPT = { peace: 'proposal.accept', trade: 'proposal.acceptTrade', alliance: 'proposal.acceptAlliance', joinWar: 'proposal.acceptCall', surrender: 'proposal.acceptSurrender' } as const

export default function DiplomacyPanel({ card = false }: { card?: boolean }) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const { setDiplomacyOpen, issue } = useGameStore.getState()
  // The empire whose Declare war button was clicked once (a second click confirms).
  const [arming, setArming] = useState<EmpireId | null>(null)
  // The ally whose End alliance button was clicked once (a second click confirms).
  const [leaving, setLeaving] = useState<EmpireId | null>(null)
  if (!game) return null
  // A campaign mission may keep spies out until its story brings them in; alliances are never in one.
  const spiesLocked = isLocked(game, 'espionage')
  const alliancesLocked = isLocked(game, 'alliances')
  const offerText = (offer: GameState['proposals'][number]) => {
    const count = days(offer.expiresAt - game.tick)
    if (offer.kind === 'joinWar') return t('diplomacy.callsToArms', { count, enemy: empireName(t, game.empires[offer.against!]) })
    if (offer.kind === 'surrender') return t('diplomacy.offersSurrender', { count })
    return t(offer.kind === 'peace' ? 'diplomacy.offersPeace' : offer.kind === 'trade' ? 'diplomacy.offersTrade' : 'diplomacy.offersAlliance', { count })
  }

  const close = () => setDiplomacyOpen(false)
  const playerId = me
  const met = metEmpires(game, playerId)
  const days = (ticks: number) => Math.max(0, Math.ceil(ticks / TICKS_PER_DAY))

  const content = (
    <>
        <header className={cn('flex items-start gap-3 border-b border-slate-700/70', card ? 'px-4 py-3' : 'px-5 py-4')}>
          <div className="flex-1">
            <h2 id="diplomacy-title" className={cn('font-semibold', card ? 'text-lg' : 'text-xl')}>
              <span aria-hidden="true">🤝</span> {t('diplomacy.title')}
            </h2>
            <p className="text-sm text-slate-400">{t('diplomacy.subtitle')}</p>
            {!spiesLocked && (
              <>
                <FundingButtons
                  label={t('espionage.counterIntel')}
                  value={game.empires[playerId].counterIntel}
                  costs={SPY_FUNDINGS.map((f) => dailyCost(game.empires[playerId], counterIntelCost(game, playerId, f)))}
                  onChange={(funding) => issue({ type: 'fundCounterIntel', empireId: playerId, funding })}
                />
                <p className="mt-1 text-xs text-slate-400">{t('espionage.counterIntelHint')}</p>
              </>
            )}
          </div>
          <CloseButton onClick={close} label={t('system.close')} />
        </header>

        <ul className={cn('min-h-0 space-y-3 overflow-y-auto', card ? 'px-3 py-3' : 'px-5 py-4')}>
          {met.length === 0 && <li className="text-sm text-slate-400">{t('diplomacy.noneMet')}</li>}
          {met.map((id) => {
            const empire = game.empires[id]
            const relation = relationOf(game, playerId, id)!
            const atWar = relation.status === 'war'
            const ally = relation.alliance === true
            const truce = relation.truceUntil !== null && game.tick < relation.truceUntil ? days(relation.truceUntil - game.tick) : 0
            const colonies = Object.values(game.planets).filter((p) => p.colony?.owner === id && game.empires[playerId].knowledge[p.systemId]).length
            const out = empire.eliminatedAt !== null
            const { attitude, factors } = attitudeOf(game, id, playerId)
            const word = attitudeWord(attitude)
            const offers = game.proposals.filter((p) => p.from === id && p.to === playerId)
            const tradeIncome = relation.trade ? TRADE_CREDITS + TRADE_PER_COLONY * coloniesOf(game, id).length : 0
            return (
              <li key={id} className="rounded-xl border border-slate-700 bg-slate-800/40 p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="size-3 rounded-full" style={{ backgroundColor: cssColor(empire.color) }} />
                  <span className="flex-1 font-semibold">{empireName(t, empire)}</span>
                  {!out && !atWar && relation.hostile?.includes(id) && (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-200" title={t('diplomacy.consideringWarHint')}>
                      ⚠ {t('diplomacy.consideringWar')}
                    </span>
                  )}
                  {out ? (
                    <span className="rounded-full bg-slate-700 px-2 py-0.5 text-xs text-slate-300">{t('diplomacy.eliminated')}</span>
                  ) : (
                    <span
                      className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', atWar ? 'bg-red-500/20 text-red-200' : ally ? 'bg-violet-500/25 text-violet-200' : truce > 0 ? 'bg-sky-500/20 text-sky-200' : 'bg-emerald-500/20 text-emerald-200')}
                    >
                      {atWar ? t('diplomacy.war') : ally ? t('diplomacy.allied') : truce > 0 ? t('diplomacy.truce', { count: truce }) : t('diplomacy.peace')}
                    </span>
                  )}
                </div>
                {!out && (
                  <>
                    <p className="mt-1 text-xs text-slate-400">
                      {t(atWar ? 'diplomacy.atWarFor' : 'diplomacy.atPeaceFor', { count: days(game.tick - relation.since) })} ·{' '}
                      {t('diplomacy.knownColonies', { count: colonies })} · {empire.species && <>{speciesLabel(t, empire.species)} · </>}
                      {t(`temperament.${empire.temperament}`)}
                    </p>
                    <details className="mt-2 text-sm">
                      <summary className="flex cursor-pointer list-none justify-between gap-3">
                        <span className="text-slate-400">{t('diplomacy.attitude')} ▸</span>
                        <span className={cn('tabular-nums', attitude < -9 ? 'text-red-300' : attitude >= 10 ? 'text-emerald-300' : 'text-slate-200')}>
                          {t(`attitude.${word}`)} ({attitude > 0 ? `+${attitude}` : attitude})
                        </span>
                      </summary>
                      <ul className="mt-1 space-y-0.5 rounded-md bg-slate-800/50 px-2 py-1 text-xs">
                        {factors.length === 0 && <li className="text-slate-400">{t('attitude.none')}</li>}
                        {factors.map((f) => (
                          <li key={f.reason} className="flex justify-between gap-3">
                            <span>{t(`attitudeReason.${f.reason}`)}</span>
                            <span className={cn('tabular-nums', f.points < 0 ? 'text-red-300' : 'text-emerald-300')}>{f.points > 0 ? `+${f.points}` : f.points}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                    {relation.trade && <p className="mt-2 text-xs text-amber-200">{t('diplomacy.trading', { value: formatRate(tradeIncome) })}</p>}
                    {!spiesLocked && <IntelSection game={game} target={id} />}
                    {offers.map((offer) => (
                      <div key={offer.id} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-emerald-700/60 bg-emerald-500/10 px-3 py-2 text-sm">
                        <span className="flex-1">{offerText(offer)}</span>
                        <Button onClick={() => issue({ type: 'answerProposal', empireId: playerId, proposalId: offer.id, accept: false })} variant="outline" tone="red" size="sm">
                          {t(offer.kind === 'joinWar' ? 'proposal.refuseCall' : 'proposal.decline')}
                        </Button>
                        <Button onClick={() => issue({ type: 'answerProposal', empireId: playerId, proposalId: offer.id, accept: true })} variant="solid" tone="emerald" size="sm">
                          {t(ACCEPT[offer.kind])}
                        </Button>
                      </div>
                    ))}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {atWar && game.empires[id].dormant ? (
                        // A campaign's dormant rival is the story's foe: no peace to offer.
                        <span className="self-center text-xs text-slate-500 italic">{t('diplomacy.noPeace')}</span>
                      ) : atWar ? (
                        <Button
                          onClick={() => issue({ type: 'proposePeace', empireId: playerId, target: id })}
                          variant="outline" tone="emerald" size="sm"
                        >
                          {t('diplomacy.proposePeace')}
                        </Button>
                      ) : ally ? (
                        // An ally can't be attacked: the alliance ends first (a truce follows).
                        <Button
                          onClick={() => {
                            if (leaving !== id) {
                              setLeaving(id)
                              return
                            }
                            setLeaving(null)
                            issue({ type: 'endAlliance', empireId: playerId, target: id })
                          }}
                          onBlur={() => setLeaving(null)}
                          title={t('diplomacy.endAllianceHint')}
                          variant="outline" tone="violet" size="sm" active={leaving === id}
                        >
                          {leaving === id ? t('diplomacy.confirmEndAlliance') : t('diplomacy.endAlliance')}
                        </Button>
                      ) : (
                        <Button
                          disabled={truce > 0}
                          onClick={() => {
                            if (arming !== id) {
                              setArming(id)
                              return
                            }
                            setArming(null)
                            issue({ type: 'declareWar', empireId: playerId, target: id })
                          }}
                          onBlur={() => setArming(null)}
                          variant="outline" tone="red" size="sm" active={arming === id}
                        >
                          {arming === id ? t('diplomacy.confirmWar') : t('diplomacy.declareWar')}
                        </Button>
                      )}
                      {!atWar &&
                        (relation.trade ? (
                          <Button
                            onClick={() => issue({ type: 'cancelTrade', empireId: playerId, target: id })}
                            variant="outline" size="sm"
                          >
                            {t('diplomacy.cancelTrade')}
                          </Button>
                        ) : (
                          <Button
                            onClick={() => issue({ type: 'proposeTrade', empireId: playerId, target: id })}
                            variant="outline" tone="amber" size="sm"
                          >
                            {t('diplomacy.proposeTrade')}
                          </Button>
                        ))}
                      {!atWar && !ally && !alliancesLocked && (
                        <Button
                          disabled={!relation.trade}
                          onClick={() => issue({ type: 'proposeAlliance', empireId: playerId, target: id })}
                          title={relation.trade ? t('diplomacy.allianceHint') : t('diplomacy.allianceNeedsTrade')}
                          variant="outline" tone="violet" size="sm"
                        >
                          {t('diplomacy.proposeAlliance')}
                        </Button>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {GIFT_AMOUNTS.map((amount) => (
                        <Button
                          key={amount}
                          disabled={cantPay(game.empires[playerId], creditPrice(game.empires[playerId], amount)) !== null}
                          onClick={() => issue({ type: 'giveCredits', empireId: playerId, target: id, credits: amount })}
                          title={paysInAlloys(game.empires[playerId]) ? t('diplomacy.giftInAlloys', { amount, alloys: creditPrice(game.empires[playerId], amount).alloys }) : undefined}
                          variant="outline" size="sm"
                        >
                          {t('diplomacy.gift', { amount })}
                        </Button>
                      ))}
                    </div>
                  </>
                )
                }
              </li>
            )
          })}
        </ul>
    </>
  )

  // Wide screens: a card on the left, the map still in reach.
  if (card) {
    return (
      <section
        aria-labelledby="diplomacy-title"
        className="pointer-events-auto flex max-h-full min-h-0 w-[28rem] max-w-[calc(100vw-2rem)] flex-col rounded-xl border border-slate-700/70 bg-slate-900/90 text-slate-200 shadow-xl"
      >
        {content}
      </section>
    )
  }
  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-20 flex items-center justify-center bg-slate-950/70 pad-safe-0 sm:pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="diplomacy-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-2xl sm:border"
      >
        {content}
      </div>
    </div>
  )
}
