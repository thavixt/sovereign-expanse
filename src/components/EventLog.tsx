import { useTranslation } from 'react-i18next'
import { BAD_EVENTS } from '../game/data/events'
import { dayOf } from '../game/step'
import type { LogEntry, SystemId } from '../game/types'
import { coloniesOf } from '../game/state'
import { formatMessage } from '../i18n/message'
import { logAction, type LogAction } from './logActions'
import { AGENTS_STRUCK } from '../settings'
import { useGameStore } from '../store/gameStore'
import Kbd from './ui/Kbd'
import ScrollingText from './ui/ScrollingText'

/** How many of the player's latest log entries the open log shows. */
const SHOWN = 6

const WARNING_KEYS = new Set([
  'log.bankrupt',
  'log.battleLost',
  'log.colonyBesieged',
  'log.colonyBombarded',
  'log.colonyLost',
  'log.battleStarted',
  'log.enemyFleetArrived',
  'log.consideringWar',
  'log.fleetIntercepted',
  'log.colonyUnrest',
  'log.colonySeceded',
  'log.piratesPlunder',
  'log.raidPlunder',
  'log.raidSighted',
  'log.spiesCaught',
  'log.ourSpiesCaught',
  'log.agentsSuspected',
  'log.agentsSuspectedFrom',
  ...AGENTS_STRUCK.map((outcome) => `log.agentsStruck.${outcome}`),
  ...BAD_EVENTS.map((e) => `log.event.${e}`),
])

/**
 * The player's latest events. Collapsed, it is one small pill: a button that opens the log, with a
 * badge for events not seen yet, and the latest event on one line beside it, scrolling when it doesn't
 * fit (ScrollingText), so it hardly covers the map on small screens. Clicking an event centres the map on where it happened (battle results also open their report), or opens the panel it
 * belongs to (see logActions.ts).
 */
export default function EventLog() {
  const { t } = useTranslation()
  // Only what the log shows (and the names in it), so it doesn't re-render on every tick.
  const log = useGameStore((s) => s.game?.log)
  const playerId = useGameStore((s) => s.game?.playerId)
  const planets = useGameStore((s) => s.game?.planets)
  const systems = useGameStore((s) => s.game?.systems)
  const empires = useGameStore((s) => s.game?.empires)
  const diplomacy = useGameStore((s) => s.game?.options.diplomacy ?? false)
  const open = useGameStore((s) => s.eventLogOpen)
  const seenId = useGameStore((s) => s.logSeenId)
  const { focusSystem, selectSystem, openReport, toggleEventLog, setResearchOpen, setDiplomacyOpen } = useGameStore.getState()
  if (!log || !planets || !systems || !empires) return null
  const names = { planets, systems, empires }
  const all = log.filter((e) => e.empireId === playerId)

  const entries = all.slice(-SHOWN)
  const show = (systemId: SystemId) => {
    focusSystem(systemId)
    selectSystem(systemId)
  }
  const onEntry = (entry: LogEntry, action: LogAction) => {
    if (action === 'map') show(entry.systemId!)
    else if (action === 'research') setResearchOpen(true)
    else if (action === 'diplomacy') setDiplomacyOpen(true)
    else {
      // The capital: the homeworld while it is still ours, else any colony.
      const game = useGameStore.getState().game!
      const home = game.empires[game.playerId].homeSystemId
      const colonies = coloniesOf(game, game.playerId)
      const at = colonies.some((p) => p.systemId === home) ? home : colonies[0]?.systemId
      if (at) show(at)
    }
    const report = entry.message.params?.report
    if (typeof report === 'number') openReport(report)
  }
  const hints: Record<LogAction, string> = {
    map: t('log.showOnMap'),
    capital: t('log.showOnMap'),
    research: t('log.openResearch'),
    diplomacy: t('log.openDiplomacy'),
  }
  const latest = entries.at(-1)
  if (!open) {
    const unread = all.filter((e) => e.id > seenId)
    const urgent = unread.some((e) => WARNING_KEYS.has(e.message.key))
    const latestAction = latest ? logAction(latest, diplomacy) : null
    return (
      <div className="pointer-events-auto flex max-w-[min(36rem,calc(100vw-2rem))] min-w-0 items-center rounded-full border border-slate-700/70 bg-slate-900/85 text-sm text-slate-300 shadow-xl">
        <button
          type="button"
          onClick={toggleEventLog}
          aria-expanded={false}
          title={t('log.show')}
          aria-keyshortcuts="E"
          className="flex shrink-0 items-center gap-2 rounded-l-full py-1.5 pr-2.5 pl-3 last:rounded-r-full hover:text-white"
        >
          <span aria-hidden="true">📜</span>
          {t('log.title')}
          {unread.length > 0 && (
            <span
              className={`min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums ${urgent ? 'bg-red-500 text-white' : 'bg-sky-500 text-slate-950'}`}
              aria-label={t('log.unread', { count: unread.length })}
            >
              {unread.length}
            </span>
          )}
          <Kbd k="E" />
        </button>
        {latest && (
          <>
            <span className="h-5 w-px shrink-0 bg-slate-700" aria-hidden="true" />
            <button
              type="button"
              disabled={!latestAction}
              onClick={() => onEntry(latest, latestAction!)}
              title={formatMessage(t, latest.message, names)}
              className="flex min-w-0 flex-1 items-baseline gap-1 rounded-r-full py-1.5 pr-2 pl-2.5 text-left enabled:hover:text-white"
            >
              <span className="shrink-0 text-xs text-slate-500 tabular-nums">{t('log.day', { day: dayOf(latest.tick) })}</span>
              <ScrollingText
                key={latest.id}
                text={formatMessage(t, latest.message, names)}
                className={WARNING_KEYS.has(latest.message.key) ? 'text-red-300' : ''}
              />
            </button>
          </>
        )}
      </div>
    )
  }

  return (
    <section
      aria-label={t('log.title')}
      className="pointer-events-auto w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/70 bg-slate-900/85 text-sm shadow-xl"
    >
      <header className="flex items-center justify-between border-b border-slate-700/60 py-1 pr-1 pl-3">
        <h2 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('log.title')}</h2>
        <button
          type="button"
          onClick={toggleEventLog}
          aria-expanded={true}
          title={t('log.hideHint')}
          aria-keyshortcuts="E"
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          {t('log.hide')} <span aria-hidden="true">▾</span>
          <Kbd k="E" />
        </button>
      </header>
      {entries.length === 0 ? (
        <p className="px-3 py-2 text-xs text-slate-500">{t('log.empty')}</p>
      ) : (
        <ol className="max-h-[40dvh] space-y-0.5 overflow-y-auto p-1.5">
          {entries.map((entry) => {
            const action = logAction(entry, diplomacy)
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  disabled={!action}
                  onClick={() => onEntry(entry, action!)}
                  title={typeof entry.message.params?.report === 'number' ? t('log.viewReport') : action ? hints[action] : undefined}
                  className="flex w-full gap-2 rounded-md px-2 py-1 text-left text-slate-300 enabled:hover:bg-slate-800 enabled:hover:text-white"
                >
                  <span className="shrink-0 text-xs leading-5 text-slate-500 tabular-nums">{t('log.day', { day: dayOf(entry.tick) })}</span>
                  <span className={WARNING_KEYS.has(entry.message.key) ? 'text-red-300' : ''}>{formatMessage(t, entry.message, names)}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
