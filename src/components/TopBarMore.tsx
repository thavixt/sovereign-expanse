import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isLocked } from '../game/campaign/campaign'
import { TECHS } from '../game/data/techs'
import { empireReport } from '../game/economy/economy'
import { researchProgress } from '../game/economy/research'
import { activeSite, siteShare } from '../game/megaprojects/sites'
import { dayOf, isWaiting } from '../game/step'
import { cssColor, formatRate } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import { RESEARCH_ICON, SHIP_ICON } from './icons'

/**
 * The top bar's ⋯ on phones and small tablets (below `md`), where the bar has room only for money and time: the day,
 * research, the colonies, the fleet list, diplomacy, the homeworld, sound and the menu, as large rows
 * in a list under the bar. A tap on a row (or outside) closes it. While a campaign hint points at one
 * of them, the ⋯ is ringed (index.css: `hint-more`), and the row inside too.
 */
export default function TopBarMore() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const day = useGameStore((s) => dayOf(s.game?.tick ?? 0))
  const player = useGameStore((s) => (s.game ? s.game.empires[s.game.playerId] : null))
  const research = useGameStore((s) => (s.game ? empireReport(s.game, s.game.playerId).research : 0))
  const site = useGameStore((s) => (s.game ? activeSite(s.game, s.game.playerId) : null))
  const researchLocked = useGameStore((s) => (s.game ? isLocked(s.game, 'research') : false))
  const diplomacy = useGameStore((s) => s.game?.options.diplomacy === true)
  const inBattle = useGameStore((s) => (s.game ? isWaiting(s.game) : false))
  const muted = useGameStore((s) => s.settings.muted)
  const { setResearchOpen, setOverviewOpen, setFleetListOpen, setDiplomacyOpen, focusSystem, updateSettings, setOptionsOpen } = useGameStore.getState()

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  if (!player) return null
  const project = site ? t(`megaproject.${site.project}`) : player.researching ? t(`tech.${player.researching}`) : t('research.topBarNone')
  const progress = site ? siteShare(site) : player.researching ? Math.min(1, researchProgress(player, player.researching) / TECHS[player.researching].cost) : 0
  const row = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-200 enabled:hover:bg-slate-800 disabled:opacity-40'
  // Each row does its thing and closes the list.
  const tap = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  return (
    <div ref={ref} className="relative md:hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t('topBar.more')}
        title={t('topBar.more')}
        className={`hint-more flex min-h-9 min-w-9 items-center justify-center rounded-md text-lg leading-none ${open ? 'bg-slate-800 text-white' : 'text-slate-300 hover:text-white'}`}
      >
        ⋯
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-700 bg-slate-900/95 p-1.5 whitespace-normal shadow-2xl">
          <p className="px-3 pt-1 pb-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('topBar.day', { day })}</p>
          {!researchLocked && (
            <button type="button" disabled={inBattle} onClick={tap(() => setResearchOpen(true))} data-hint="research" className={row}>
              <span className="text-violet-300" aria-hidden="true">
                {RESEARCH_ICON}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block">
                  {t('topBar.research')} <span className="text-slate-400 tabular-nums">{formatRate(research)}</span>
                </span>
                <span className="block truncate text-xs text-slate-400">{project}</span>
              </span>
              <span className="h-1.5 w-12 rounded-full bg-slate-950">
                <span className={`block h-full rounded-full ${site ? 'bg-amber-400' : 'bg-violet-400'}`} style={{ width: `${progress * 100}%` }} />
              </span>
            </button>
          )}
          <button type="button" disabled={inBattle} onClick={tap(() => setOverviewOpen(true))} className={row}>
            <span aria-hidden="true">🪐</span>
            {t('overview.button')}
          </button>
          <button type="button" disabled={inBattle} onClick={tap(() => setFleetListOpen(!useGameStore.getState().fleetListOpen))} data-hint="fleet-list" className={row}>
            <span aria-hidden="true">{SHIP_ICON.frigate}</span>
            {t('fleetList.title')}
          </button>
          {diplomacy && (
            <button type="button" disabled={inBattle} onClick={tap(() => setDiplomacyOpen(true))} data-hint="diplomacy" className={row}>
              <span aria-hidden="true">🤝</span>
              {t('diplomacy.title')}
            </button>
          )}
          <button type="button" onClick={tap(() => focusSystem(player.homeSystemId))} className={row}>
            {/* A map pin in the empire's colour, like the dot that does the same on wider screens. */}
            <svg viewBox="0 0 24 24" className="h-[1.15em] w-[1.35em] shrink-0" aria-hidden="true">
              <path d="M12 22s-7-6.4-7-12a7 7 0 0 1 14 0c0 5.6-7 12-7 12z" fill={cssColor(player.color)} />
              <circle cx="12" cy="10" r="2.6" fill="#0f172a" />
            </svg>
            {t('topBar.home')}
          </button>
          <button type="button" onClick={tap(() => updateSettings({ muted: !muted }))} data-sound={muted ? 'toggleOn' : 'none'} className={row}>
            <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
            {muted ? t('sound.unmute') : t('sound.mute')}
          </button>
          <button type="button" onClick={tap(() => setOptionsOpen(true))} className={row}>
            <span aria-hidden="true">⚙</span>
            {t('topBar.menu')}
          </button>
        </div>
      )}
    </div>
  )
}
