import { useEffect, useRef } from 'react'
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
import MissionChip from './campaign/MissionChip'
import TopBarMore from './TopBarMore'
import { ALLOYS_ICON, RESEARCH_ICON, SHIP_ICON } from './icons'
import Resource from './ui/Resource'
import Kbd from './ui/Kbd'
import { isLocked } from '../game/campaign/campaign'
import { envFlag } from '../debug'
import Button from './ui/Button'
import clsx from 'clsx'
import OnlineTimeControls from './online/OnlineTimeControls'

const SPEEDS: Exclude<GameSpeed, 0>[] = [1, 2, 4]
/** The dev tool "Reveal map" (ignores fog of war) shows only with VITE_REVEAL_MAP set, to anything but "0" or "false". */
const REVEAL_MAP_TOGGLE = envFlag(import.meta.env.VITE_REVEAL_MAP)
/** The key setting each speed (see GameScreen). */
const SPEED_KEY: Record<Exclude<GameSpeed, 0>, string> = { 1: '1', 2: '2', 4: '3' }

export default function TopBar() {
  const { t } = useTranslation()
  const player = useGameStore((s) => (s.game ? s.game.empires[s.me!] : null))
  // Narrow selections, so the bar re-renders when its numbers change, not on every tick.
  const daysPassed = useGameStore((s) => dayOf(s.game?.tick ?? 0))
  const outcome = useGameStore((s) => s.game?.outcome ?? null)
  const report = useGameStore(
    useShallow((s) => {
      if (!s.game) return { credits: 0, alloys: 0, research: 0 }
      const { credits, alloys, research } = empireReport(s.game, s.me!)
      return { credits, alloys, research }
    }),
  )
  const site = useGameStore((s) => (s.game ? activeSite(s.game, s.me!) : null))
  const speed = useGameStore((s) => s.speed)
  const online = useGameStore((s) => s.online !== null)
  const resumeSpeed = useGameStore((s) => s.resumeSpeed)
  const revealMap = useGameStore((s) => s.revealMap)
  const diplomacy = useGameStore((s) => s.game?.options.diplomacy === true)
  // A campaign mission may not have brought research in yet.
  const researchLocked = useGameStore((s) => (s.game ? isLocked(s.game, 'research') : false))
  const fleetListOpen = useGameStore((s) => s.fleetListOpen)
  // During a 2D battle the panels would open behind it.
  const inBattle = useGameStore((s) => (s.game ? isWaiting(s.game) : false))
  const barRef = useRef<HTMLDivElement>(null)
  // The rename dialog is open (from the empire's name, or the menu below xl, where the name is hidden).
  const renaming = useGameStore((s) => s.renameOpen)
  // A mission's empire keeps the story's name: its name is no rename button there.
  const inMission = useGameStore((s) => !!s.game?.campaign)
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
  const { setSpeed, focusSystem, toggleRevealMap, setEndScreenOpen, setResearchOpen, setDiplomacyOpen, setFleetListOpen, setOptionsOpen, setRenameOpen, setOverviewOpen } = useGameStore.getState()
  if (!player) return null

  const button = 'min-h-9 rounded-md px-1.5 py-1 text-sm transition sm:px-2 lg:px-2.5'

  return (
    <div ref={barRef} className="pointer-events-auto relative z-50 flex flex-nowrap items-center gap-x-1.5 whitespace-nowrap sm:gap-x-2 lg:gap-x-5 border-b border-slate-700/70 bg-slate-900/85 px-2 py-2 sm:px-4 text-slate-200">
      {/* The colour dot centres the map on the homeworld; the name renames the empire. Phones have
          room for neither (below md): Home is in the ⋯ list, renaming in the menu. */}
      <div className="hidden items-center gap-2 md:flex">
        <Button onClick={() => focusSystem(player.homeSystemId)} title={t('topBar.home')} aria-label={t('topBar.home')} className="-m-3 rounded-full p-3 hover:bg-slate-800">
          <span className="block size-3 rounded-full" style={{ backgroundColor: cssColor(player.color) }} />
        </Button>
        <Button
          onClick={() => setRenameOpen(true)}
          disabled={outcome !== null || inMission}
          title={inMission ? undefined : t('rename.open')}
          aria-haspopup={inMission ? undefined : 'dialog'}
          aria-keyshortcuts={inMission ? undefined : 'N'}
          className="hidden max-w-36 truncate font-semibold enabled:hover:text-white enabled:hover:underline 2xl:block"
        >
          {empireName(t, player)}
        </Button>
      </div>
      {renaming && <RenameEmpireDialog onClose={() => setRenameOpen(false)} />}
      <MissionChip />

      <div className="flex items-center gap-2 text-sm tabular-nums lg:gap-5">
        {/* Below md only money and time fit: research, colonies, fleets and diplomacy are in the ⋯ list. */}
        <CreditsBreakdown />
        <Resource icon={ALLOYS_ICON} name={t('topBar.alloys')} value={player.alloys} rate={report.alloys} />
        {!researchLocked && (
          <Button
            onClick={() => setResearchOpen(true)}
            disabled={inBattle}
            title={t('research.open')}
            aria-keyshortcuts="R"
            data-hint="research"
            className="-my-1 hidden min-h-9 md:flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
          >
            <span className="text-violet-300" role="img" aria-label={t('topBar.research')}>
              {RESEARCH_ICON}
            </span>
            {t('topBar.perDay', { value: formatRate(report.research) })}
            {site ? (
              <span className="flex items-center gap-1.5 text-xs text-amber-200">
                <span className="hidden xl:inline">· {t(`megaproject.${site.project}`)}</span>
                <span className="h-1.5 w-8 rounded-full bg-slate-950 lg:w-10">
                  <span className="block h-full rounded-full bg-amber-400" style={{ width: `${siteShare(site) * 100}%` }} />
                </span>
              </span>
            ) : player.researching ? (
              <span className="flex items-center gap-1.5 text-xs text-slate-300">
                <span className="hidden xl:inline">· {t(`tech.${player.researching}`)}</span>
                <span className="h-1.5 w-8 rounded-full bg-slate-950 lg:w-10">
                  <span
                    className="block h-full rounded-full bg-violet-400"
                    style={{ width: `${Math.min(1, researchProgress(player, player.researching) / TECHS[player.researching].cost) * 100}%` }}
                  />
                </span>
              </span>
            ) : (
              <span className={clsx('text-xs', report.research > 0 ? 'font-semibold text-amber-300' : 'text-slate-500')}>· {t('research.topBarNone')}</span>
            )}
            <Kbd k="R" wideOnly />
          </Button>
        )}
        {diplomacy && (
          <Button
            onClick={() => setDiplomacyOpen(true)}
            disabled={inBattle}
            title={t('diplomacy.open')}
            aria-keyshortcuts="T"
            data-hint="diplomacy"
            className="-my-1 hidden min-h-9 md:flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
          >
            <span aria-hidden="true">🤝</span>
            <span className="sr-only 2xl:not-sr-only">{t('diplomacy.title')}</span>
            <Kbd k="T" wideOnly />
          </Button>
        )}
        <Button
          onClick={() => setOverviewOpen(true)}
          disabled={inBattle}
          title={t('overview.open')}
          aria-keyshortcuts="O"
          className="-my-1 hidden min-h-9 md:flex items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
        >
          <span aria-hidden="true">🪐</span>
          <span className="sr-only 2xl:not-sr-only">{t('overview.button')}</span>
          <Kbd k="O" wideOnly />
        </Button>
        <Button
          onClick={() => setFleetListOpen(!fleetListOpen)}
          disabled={inBattle}
          title={t('fleetList.open')}
          aria-keyshortcuts="L"
          aria-pressed={fleetListOpen}
          data-hint="fleet-list"
          className={clsx('-my-1 hidden min-h-9 items-center gap-1.5 rounded-md px-1.5 py-1 enabled:hover:bg-slate-800 disabled:opacity-40 md:flex', fleetListOpen && 'bg-slate-800')}
        >
          <span aria-hidden="true">{SHIP_ICON.frigate}</span>
          <span className="sr-only 2xl:not-sr-only">{t('fleetList.title')}</span>
          <Kbd k="L" wideOnly />
        </Button>
      </div>

      <div className="ml-auto flex items-center gap-x-2 lg:gap-x-3">
        <span className="hidden min-w-16 text-right text-sm tabular-nums text-slate-300 md:inline">{t('topBar.day', { day: daysPassed })}</span>
        {/* A dev tool: only with VITE_REVEAL_MAP set (e.g. in .env.local). */}
        {REVEAL_MAP_TOGGLE && (
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <input type="checkbox" checked={revealMap} onChange={toggleRevealMap} />
            {t('dev.revealMap')}
          </label>
        )}
        {/* From lg: below it the bar has no room (Mute is in Options, and M works everywhere; phones have it in ⋯). */}
        <MuteButton className={clsx(button, 'hidden items-center gap-1.5 text-slate-400 hover:text-white lg:flex')} shortcut="wide" />
        <Button
          onClick={() => setOptionsOpen(true)}
          title={t('topBar.options')}
          aria-label={t('topBar.options')}
          aria-keyshortcuts="Escape"
          className={clsx(button, 'hidden items-center gap-1.5 text-slate-400 hover:text-white md:flex')}
        >
          <span aria-hidden="true">⚙</span>
          <Kbd k="Escape" wideOnly />
        </Button>
        {outcome ? (
          <>
            <span className="hidden text-sm font-semibold text-amber-300 lg:inline">{t('topBar.gameOver')}</span>
            <Button
              onClick={() => setEndScreenOpen(true)}
              className={clsx(button, 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30')}
            >
              {t('topBar.results')}
            </Button>
          </>
        ) : online ? (
          // Online: the pause (for everyone, with a ready vote to go on) and the lobby's fixed speed.
          <OnlineTimeControls button={button} />
        ) : (
          <div className="flex gap-1 rounded-lg bg-slate-950/70 p-0.5" data-hint="speed">
            <Button
              onClick={() => setSpeed(0)}
              aria-pressed={speed === 0}
              title={speed === 0 ? t('topBar.pausedHint') : t('topBar.pause')}
              aria-label={speed === 0 ? t('topBar.pausedHint') : t('topBar.pause')}
              aria-keyshortcuts="0"
              className={clsx(button, 'flex items-center gap-1.5', speed === 0 ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-white')}
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
              <Kbd k="0" wideOnly />
            </Button>
            {/* Below lg: one button for the speed, stepping 1× → 2× → 4× (and resuming when paused). */}
            <Button
              onClick={() => setSpeed(speed === 0 ? resumeSpeed : SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
              aria-label={t('topBar.speedStep', { speed: speed === 0 ? resumeSpeed : speed })}
              title={t('topBar.speedStep', { speed: speed === 0 ? resumeSpeed : speed })}
              className={clsx(button, 'min-w-11 tabular-nums lg:hidden', speed === 0 ? 'text-slate-400' : 'bg-sky-500/25 text-sky-200')}
            >
              {t('topBar.speed', { speed: speed === 0 ? resumeSpeed : speed })}
            </Button>
            {SPEEDS.map((s) => (
              <Button
                key={s}
                onClick={() => setSpeed(s)}
                aria-pressed={speed === s}
                title={t('topBar.speedLabel', { speed: s, key: SPEED_KEY[s] })}
                aria-keyshortcuts={SPEED_KEY[s]}
                className={clsx(button, 'hidden items-center gap-1.5 tabular-nums lg:flex', speed === s ? 'bg-sky-500/25 text-sky-200' : 'text-slate-400 hover:text-white')}
              >
                {t('topBar.speed', { speed: s })}
                <Kbd k={SPEED_KEY[s]} wideOnly />
              </Button>
            ))}
          </div>
        )}
        <TopBarMore />
      </div>
    </div>
  )
}
