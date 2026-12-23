import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { loadHostedGame, loadJoinedGame, loadSavedGame } from '../persistence'
import OnlineSaveCards from './online/OnlineSaveCards'
import { useGameStore } from '../store/gameStore'
import ContinueCard from './ContinueCard'
import FullscreenButton from './FullscreenButton'
import MuteButton from './MuteButton'
import OptionsDialog from './OptionsDialog'
import RulesModal from './rules/RulesModal'
import CampaignScreen from './campaign/CampaignScreen'
import NewGameDialog from './newGame/NewGameDialog'
import PlayOnlineDialog from './online/PlayOnlineDialog'
import { readJoinCode } from '../multiplayer/roomCode'
import StarfieldBackground from './StarfieldBackground'
import Kbd from './ui/Kbd'
import { isLetter } from './keys'
import Button from './ui/Button'
import clsx from 'clsx'

/** The game's author, credited on the start screen (a handle, not translated). */
const AUTHOR = 'thavixt@github'
const AUTHOR_URL = 'https://github.com/thavixt'

/** The start screen: the title, Continue for saved games, and what to do next (each opens its own dialog). */
export default function StartScreen() {
  const { t } = useTranslation()
  const optionsOpen = useGameStore((s) => s.optionsOpen)
  const setOptionsOpen = useGameStore((s) => s.setOptionsOpen)
  const campaignOpen = useGameStore((s) => s.campaignScreenOpen)
  const setCampaignScreenOpen = useGameStore((s) => s.setCampaignScreenOpen)
  // Read once when the start screen opens (quitting to the menu saves first).
  const [saved] = useState(() => loadSavedGame('custom'))
  const [savedMission] = useState(() => loadSavedGame('mission'))
  const [hosted] = useState(loadHostedGame)
  const [joined] = useState(loadJoinedGame)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [newGameOpen, setNewGameOpen] = useState(false)
  // An invite link (#join=<code>) opens Play online with its code, ready to join; the hash is then dropped,
  // so leaving the game later doesn't open it again.
  const [joinCode] = useState(() => readJoinCode(window.location.hash))
  const [onlineOpen, setOnlineOpen] = useState(joinCode !== null)
  useEffect(() => {
    if (joinCode) history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [joinCode])
  const closeRules = () => setRulesOpen(false)
  const closeOnline = () => setOnlineOpen(false)

  // C opens the campaign, N the new game's options, O Play online: not while typing, nor under a dialog.
  const dialogOpen = rulesOpen || campaignOpen || optionsOpen || newGameOpen || onlineOpen
  useEffect(() => {
    if (dialogOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLetter(e, 'c')) setCampaignScreenOpen(true)
      else if (isLetter(e, 'n')) setNewGameOpen(true)
      else if (isLetter(e, 'o')) setOnlineOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-slate-950 pad-safe-3 sm:pad-safe-8 md:pad-safe-4 text-slate-100">
      <StarfieldBackground />
      {/* The blue glow from the top, over the stars. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgb(12_74_110/0.75)_0%,transparent_60%)]" />

      <div className="fixed right-0 top-0 z-10 flex gap-2 pad-safe-2">
        <MuteButton className="rounded-lg border border-slate-600 bg-slate-900/70 p-2 text-slate-300 hover:border-slate-400 hover:text-white" />
        <FullscreenButton />
      </div>

      <main className="relative mt-10 w-full max-w-md space-y-5 rounded-2xl border border-slate-700/70 bg-slate-900/85 p-4 shadow-2xl sm:mt-0 sm:p-7 md:max-w-2xl">
        <header className="text-center">
          {/* The version beside the title (the build time in its tooltip). */}
          <div className="flex flex-wrap items-baseline justify-center gap-x-2">
            <h1 className="text-3xl font-bold tracking-wide text-sky-300">{t('app.title')}</h1>
            <span
              className="text-xs text-slate-500 tabular-nums"
              title={`${t('start.version', { version: __APP_VERSION__ })} · ${t('start.builtAt', { date: new Date(__BUILD_TIME__).toLocaleString() })}`}
            >
              {t('start.version', { version: __APP_VERSION__ })}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">{t('app.tagline')}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Button
              onClick={() => setRulesOpen(true)}
              className="shrink-0 rounded-full border border-sky-500/40 px-3 py-1 text-sm text-sky-300 hover:border-sky-400 hover:bg-sky-500/10"
            >
              📖 {t('rules.open')}
            </Button>
            <p className="text-xs text-slate-400">
              {t('start.createdBy')}{' '}
              <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline-offset-2 hover:text-sky-200 hover:underline">
                {AUTHOR}
              </a>
            </p>
          </div>
        </header>

        {(saved || savedMission || hosted || joined) && (
          // Side by side from the wide layout.
          <div className={clsx('grid gap-3', [saved, savedMission, hosted, joined].filter(Boolean).length > 1 && 'md:grid-cols-2')}>
            {saved && <ContinueCard saved={saved} />}
            {savedMission && <ContinueCard saved={savedMission} />}
            <OnlineSaveCards hosted={hosted} joined={joined} />
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            onClick={() => setCampaignScreenOpen(true)}
            aria-keyshortcuts="C"
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-amber-400/60 bg-amber-400/10 p-4 font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/20"
          >
            🎖️ {t('campaign.open')}
            <Kbd k="C" colors="border-amber-300/50 bg-amber-950/40 text-amber-200/80" />
          </Button>
          <Button
            onClick={() => setNewGameOpen(true)}
            aria-keyshortcuts="N"
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-sky-500 p-4 font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            {t('start.begin')}
            <Kbd k="N" colors="border-slate-950/30 bg-sky-400/60 text-slate-950/80" />
          </Button>
        </div>
        <Button
          onClick={() => setOnlineOpen(true)}
          aria-keyshortcuts="O"
          className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-emerald-400/60 bg-emerald-400/10 p-4 font-semibold text-emerald-200 transition hover:border-emerald-300 hover:bg-emerald-400/20"
        >
          🌐 {t('online.open')}
          <Kbd k="O" colors="border-emerald-300/50 bg-emerald-950/40 text-emerald-200/80" />
        </Button>

        <div className="flex justify-center">
          <Button
            onClick={() => setOptionsOpen(true)}
            aria-keyshortcuts="Escape"
            className="flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:border-slate-400 hover:text-white"
          >
            <span aria-hidden="true">⚙</span> {t('start.options')}
            <Kbd k="Escape" />
          </Button>
        </div>
      </main>
      {newGameOpen && <NewGameDialog onClose={() => setNewGameOpen(false)} />}
      {onlineOpen && <PlayOnlineDialog onClose={closeOnline} initialCode={joinCode ?? ''} />}
      {rulesOpen && <RulesModal onClose={closeRules} />}
      {campaignOpen && <CampaignScreen />}
      {optionsOpen && <OptionsDialog />}
    </div>
  )
}
