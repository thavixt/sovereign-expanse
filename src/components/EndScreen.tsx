import { useTranslation } from 'react-i18next'
import { missionNames } from './campaign/missionNames'
import { dayOf } from '../game/step'
import { empireSummary } from '../game/victory'
import { cssColor, empireName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import { speciesLabel } from './speciesText'
import { MISSION_ORDER, MISSIONS } from '../game/campaign/missions'

/** Victory or defeat (or a campaign mission won or lost): the player's summary and how every empire ended up. */
export default function EndScreen() {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const { setEndScreenOpen, quitToMenu, startMission, setCampaignScreenOpen } = useGameStore.getState()
  if (!game?.outcome) return null
  const mission = game.campaign?.mission
  const missionName = mission ? t(`campaign.missions.${mission}`) : ''
  const play = (id: string) => startMission(id, game.options.difficulty, missionNames(t, id))
  const retry = () => mission && play(mission)
  // After a win, the next mission (if it is built) is a click away.
  const nextIndex = MISSION_ORDER.findIndex((m) => m.id === mission) + 1
  const nextMission = mission && game.outcome.result === 'victory' && nextIndex > 0 && MISSION_ORDER[nextIndex]?.id in MISSIONS ? MISSION_ORDER[nextIndex].id : null
  const toCampaign = () => {
    quitToMenu()
    setCampaignScreenOpen(true)
  }

  const won = game.outcome.result === 'victory'
  const player = game.empires[game.playerId]
  const mine = empireSummary(game, game.playerId)
  const stats: [string, string | number][] = [
    [t('end.stats.days'), dayOf(game.outcome.tick)],
    [t('end.stats.systems'), mine.systems],
    [t('end.stats.colonies'), mine.colonies],
    [t('end.stats.population'), t('end.populationValue', { value: mine.population.toFixed(1) })],
    [t('end.stats.shipsBuilt'), mine.shipsBuilt],
    [t('end.stats.shipsLost'), mine.shipsLost],
  ]

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-40 flex items-center justify-center bg-slate-950/85 pad-safe-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="end-title"
        className={`max-h-full w-full max-w-xl overflow-y-auto rounded-2xl border bg-slate-900 p-6 text-slate-200 shadow-2xl ${won ? 'border-amber-400/50' : 'border-red-500/40'}`}
      >
        <header className="mb-5 text-center">
          <p className="text-4xl" aria-hidden="true">
            {won ? '👑' : '🕯️'}
          </p>
          <h2 id="end-title" className={`mt-2 text-3xl font-bold tracking-wide ${won ? 'text-amber-300' : 'text-red-300'}`}>
            {mission ? t(won ? 'campaign.end.won' : 'campaign.end.lost') : won ? t(game.outcome.allied ? 'end.alliedVictoryTitle' : 'end.victoryTitle') : t('end.defeatTitle')}
          </h2>
          <p className="mt-1 text-slate-300">
            {mission ? t(won ? `\"${missionName}\"` : 'campaign.end.lostText', { mission: missionName }) : won ? t(game.outcome.allied ? 'end.alliedVictoryText' : 'end.victoryText') : t('end.defeatText')}
          </p>
          <p className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-400">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: cssColor(player.color) }} />
            {empireName(t, player)} · {t('end.when', { day: dayOf(game.outcome.tick) })}
          </p>
        </header>

        <dl className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-800/60 px-3 py-2">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <h3 className="mb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('end.empires')}</h3>
        <table className="mb-6 w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th>{t('end.empire')}</th>
              <th>{t('end.stats.systems')}</th>
              <th>{t('end.status')}</th>
            </tr>
          </thead>
          <tbody>
            {game.empireOrder.map((id) => {
              const empire = game.empires[id]
              const summary = empireSummary(game, id)
              const status =
                empire.eliminatedAt !== null
                  ? t('end.eliminated', { day: dayOf(empire.eliminatedAt) })
                  : won && id === game.playerId
                    ? t('end.victor')
                    : t('end.standing')
              return (
                <tr key={id} className="border-t border-slate-800">
                  <td className="py-1.5">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: cssColor(empire.color) }} />
                      <span className={empire.eliminatedAt !== null ? 'text-slate-500 line-through' : ''}>{empireName(t, empire)}</span>
                      {empire.species && <span className="text-xs text-slate-500">{speciesLabel(t, empire.species)}</span>}
                    </span>
                  </td>
                  <td className="py-1.5 text-right text-slate-400 tabular-nums">{t('galaxySize.systems', { count: summary.systems })}</td>
                  <td className={`py-1.5 pl-4 text-right ${empire.eliminatedAt !== null ? 'text-slate-500' : 'text-slate-200'}`}>{status}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setEndScreenOpen(false)}
            className="rounded-lg border border-slate-600 px-4 py-2 text-slate-200 hover:border-slate-400 hover:text-white"
          >
            {t('end.viewGalaxy')}
          </button>
          {mission ? (
            <>
              <button
                type="button"
                onClick={retry}
                className={`rounded-lg px-4 py-2 ${won ? 'border border-slate-600 text-slate-200 hover:border-slate-400 hover:text-white' : 'bg-sky-500 font-semibold text-slate-950 hover:bg-sky-400'}`}
              >
                {t('campaign.end.retry')}
              </button>
              <button
                type="button"
                onClick={toCampaign}
                className={`rounded-lg px-4 py-2 ${won ? 'bg-amber-400 font-semibold text-slate-950 hover:bg-amber-300' : 'border border-slate-600 text-slate-200 hover:border-slate-400 hover:text-white'}`}
              >
                🎖️ {t('campaign.end.toCampaign')}
              </button>
              {nextMission && (
                <button type="button" onClick={() => play(nextMission)} className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400">
                  {t('campaign.end.next', { mission: t(`campaign.missions.${nextMission}`) })}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={quitToMenu}
              className={`rounded-lg px-4 py-2 font-semibold text-slate-950 ${won ? 'bg-amber-400 hover:bg-amber-300' : 'bg-sky-500 hover:bg-sky-400'}`}
            >
              {t('end.mainMenu')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
