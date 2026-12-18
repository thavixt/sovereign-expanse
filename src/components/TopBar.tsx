import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TECHS } from '../game/data/techs'
import { empireReport } from '../game/economy/economy'
import { activeSite, siteShare } from '../game/megaprojects/sites'
import { researchProgress } from '../game/economy/research'
import { dayOf, isWaiting } from '../game/step'
import type { GameSpeed } from '../game/types'
import { cssColor, empireName, formatRate } from '../i18n/message'
import { useShallow } from 'zustand/react/shallow'
import { useGameStore } from '../store/gameStore'
import CreditsBreakdown from './CreditsBreakdown'
import MuteButton from './MuteButton'
import RenameEmpireDialog from './RenameEmpireDialog'
import { ALLOYS_ICON, RESEARCH_ICON, SHIP_ICON } from './icons'
import Resource from './ui/Resource'
import Kbd from './ui/Kbd'
import { isLocked } from '../game/campaign/campaign'

const SPEEDS: Exclude<GameSpeed, 0>[] = [1, 2, 4]
/** The key setting each speed (see GameScreen). */
const SPEED_KEY: Record<Exclude<GameSpeed, 0>, string> = { 1: '1', 2: '2', 4: '3' }

export default function TopBar() {
  const { t } = useTranslation()
  const player = useGameStore((s) => (s.game ? s.game.empires[s.game.playerId] : null))
  // Narrow selections, so the bar re-renders when its numbers change, not on every tick.
  const daysPassed = useGameStore((s) => dayOf(s.game?.tick ?? 0))
  const outcome = useGameStore((s) => s.game?.outcome ?? null)
  const report = useGameStore(
    useShallow((s) => {
      if (!s.game) return { credits: 0, alloys: 0, research: 0 }
      const { credits, alloys, research } = empireReport(s.game, s.game.playerId)
      return { credits, alloys, research }
    }),
  )
  const site = useGameStore((s) => (s.game ? activeSite(s.game, s.game.playerId) : null))
  const speed = useGameStore((s) => s.speed)
  const revealMap = useGameStore((s) => s.revealMap)
  const diplomacy = useGameStore((s) => s.game?.options.diplomacy === true)
  // A campaign mission may not have brought research in yet.
  const researchLocked = useGameStore((s) => (s.game ? isLocked(s.game, 'research') : false))
  const fleetListOpen = useGameStore((s) => s.fleetListOpen)
  // During a 2D battle the panels would open behind it.
  const inBattle = useGameStore((s) => (s.game ? isWaiting(s.game) : false))
  const barRef = useRef<HTMLDivElement>(null)
  // The rename dialog is open.
  const [renaming, setRenaming] = useState(false)
  const shown = player !== null

  // Panels and dialogs start under the bar (--top-bar-h, see index.css), which stays on top.
  useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const root = document.documentElement
    const measure = () => root.style.setProperty('--top-bar-h', `${Math.ceil(bar.getBoundingClientRect().bottom)}px`)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      root.style.setProperty('--top-bar-h', '0px')
    }
  }, [shown])
  const { setSpeed, focusSystem, toggleRevealMap, setEndScreenOpen, setResearchOpen, setDiplomacyOpen, setFleetListOpen, setOptionsOpen } = useGameStore.getState()
  if (!player) return null

  const button = 'rounded-md px-2.5 py-1 text-sm transition'

  return (
    <div ref={barRef} className="pointer-events-auto relative z-50 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-700/70 bg-slate-900/85 px-3 py-2 sm:px-4 text-slate-200">
      {/* The colour dot centres the map on the homeworld; the name renames the empire. */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => focusSystem(player.homeSystemId)} title={t('topBar.home')} aria-label={t('topBar.home')} className="-m-1 rounded-full p-1 hover:bg-slate-800">
          <span className="block size-3 rounded-full" style={{ backgroundColor: cssColor(player.color) }} />
        </button>
        <button
          type="button"
          onClick={() => setRenaming(true)}
          disabled={outcome !== null}
          title={t('rename.open')}
          aria-haspopup="dialog"
          className="font-semibold enabled:hover:text-white enabled:hover:underline"
        >
          {empireName(t, player)}
        </button>
      </div>
      {renaming && <RenameEmpireDialog onClose={() => setRenaming(false)} />}

      <div className="flex gap-5 text-sm tabular-nums">
        <CreditsBreakdown />
        <Resource icon={ALLOYS_ICON} name={t('topBar.alloys')} value={player.alloys} rate={report.alloys} />
        {!researchLocked && (
          <button
            type="button"
            onClick={() => setResearchOpen(true)}
            disabled={inBattle}
            title={t('research.open')}
            aria-keyshortcuts="R"
            data-hint="research"
            className="-my-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
          >
            <span className="text-violet-300" role="img" aria-label={t('topBar.research')}>
              {RESEARCH_ICON}
            </span>
            {t('topBar.perDay', { value: formatRate(report.research) })}
            {site ? (
              <span className="flex items-center gap-1.5 text-xs text-amber-200">
                · {t(`megaproject.${site.project}`)}
                <span className="h-1.5 w-10 rounded-full bg-slate-950">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${siteShare(site) * 100}%` }} />
                </span>
              </span>
            ) : player.researching ? (
              <span className="flex items-center gap-1.5 text-xs text-slate-300">
                · {t(`tech.${player.researching}`)}
                <span className="h-1.5 w-10 rounded-full bg-slate-950">
                  <span
                    className="block h-full rounded-full bg-violet-400"
                    style={{ width: `${Math.min(1, researchProgress(player, player.researching) / TECHS[player.researching].cost) * 100}%` }}
                  />
                </span>
              </span>
            ) : (
              <span className={`text-xs ${report.research > 0 ? 'font-semibold text-amber-300' : 'text-slate-500'}`}>· {t('research.topBarNone')}</span>
            )}
            <Kbd k="R" wideOnly />
          </button>
        )}
        <button
          type="button"
          onClick={() => setFleetListOpen(!fleetListOpen)}
          disabled={inBattle}
          title={t('fleetList.open')}
          aria-keyshortcuts="L"
          aria-pressed={fleetListOpen}
          data-hint="fleet-list"
          className={`-my-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40 ${fleetListOpen ? 'bg-slate-800' : ''}`}
        >
          <span aria-hidden="true">{SHIP_ICON.frigate}</span>
          {t('fleetList.title')}
          <Kbd k="L" wideOnly />
        </button>
        {diplomacy && (
          <button
            type="button"
            onClick={() => setDiplomacyOpen(true)}
          disabled={inBattle}
            title={t('diplomacy.open')}
            aria-keyshortcuts="T"
            data-hint="diplomacy"
            className="-my-1 flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
          >
            <span aria-hidden="true">🤝</span>
            {t('diplomacy.title')}
            <Kbd k="T" wideOnly />
          </button>
        )}
      </div>

      <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <span className="min-w-16 text-right text-sm tabular-nums text-slate-300">{t('topBar.day', { day: daysPassed })}</span>
        {import.meta.env.DEV && (
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <input type="checkbox" checked={revealMap} onChange={toggleRevealMap} />
            {t('dev.revealMap')}
          </label>
        )}
        <MuteButton className={`${button} flex items-center gap-1.5 text-slate-400 hover:text-white`} shortcut="wide" />
        <button
          type="button"
          onClick={() => setOptionsOpen(true)}
          title={t('topBar.options')}
          aria-label={t('topBar.options')}
          aria-keyshortcuts="Escape"
          className={`${button} flex items-center gap-1.5 text-slate-400 hover:text-white`}
        >
          <span aria-hidden="true">⚙</span> {t('topBar.menu')}
          <Kbd k="Escape" wideOnly />
        </button>
        {outcome ? (
          <>
            <span className="text-sm font-semibold text-amber-300">{t('topBar.gameOver')}</span>
            <button
              type="button"
              onClick={() => setEndScreenOpen(true)}
              className={`${button} bg-amber-400/20 text-amber-200 hover:bg-amber-400/30`}
            >
              {t('topBar.results')}
            </button>
          </>
        ) : (
          <div className="flex gap-1 rounded-lg bg-slate-950/70 p-0.5" data-hint="speed">
            <button
              type="button"
              onClick={() => setSpeed(0)}
              aria-pressed={speed === 0}
              title={speed === 0 ? t('topBar.pausedHint') : t('topBar.pause')}
              aria-keyshortcuts="0"
              className={`${button} flex items-center gap-1.5 ${speed === 0 ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-white'}`}
            >
              {speed === 0 ? t('topBar.paused') : '❚❚'}
              <Kbd k="0" wideOnly />
            </button>
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                title={t('topBar.speedLabel', { speed: s, key: SPEED_KEY[s] })}
                aria-keyshortcuts={SPEED_KEY[s]}
                className={`${button} flex items-center gap-1.5 tabular-nums ${speed === s ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white'}`}
              >
                {t('topBar.speed', { speed: s })}
                <Kbd k={SPEED_KEY[s]} wideOnly />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
