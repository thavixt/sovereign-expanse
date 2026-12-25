import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { clearOnlineSave, clearSavedGame, loadHostedGame, loadJoinedGame, loadSavedGame } from '../persistence'
import OnlineSaveCards from './online/OnlineSaveCards'
import { useGameStore } from '../store/gameStore'
import ChangelogDialog from './ChangelogDialog'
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
import { isLetter } from './keys'
import Button from './ui/Button'
import { cn } from './ui/cn'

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
  const [saved, setSaved] = useState(() => loadSavedGame('custom'))
  const [savedMission, setSavedMission] = useState(() => loadSavedGame('mission'))
  const [hosted, setHosted] = useState(loadHostedGame)
  const [joined, setJoined] = useState(loadJoinedGame)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [newGameOpen, setNewGameOpen] = useState(false)
  const [changelogOpen, setChangelogOpen] = useState(false)
  // An invite link (#join=<code>) opens Play online with its code, ready to join; the hash is then dropped,
  // so leaving the game later doesn't open it again.
  const [joinCode] = useState(() => readJoinCode(window.location.hash))
  const [onlineOpen, setOnlineOpen] = useState(joinCode !== null)
  useEffect(() => {
    if (joinCode) history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [joinCode])
  const closeRules = () => setRulesOpen(false)
  const closeOnline = () => setOnlineOpen(false)
  const closeChangelog = () => setChangelogOpen(false)

  // C opens the campaign, N the new game's options, O Play online: not while typing, nor under a dialog.
  const dialogOpen = rulesOpen || changelogOpen || campaignOpen || optionsOpen || newGameOpen || onlineOpen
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
          <h1 className="text-3xl font-bold tracking-wide text-sky-300">{t('app.title')}</h1>
          <p className="mt-1 text-sm text-slate-400">{t('app.tagline')}</p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Button
              onClick={() => setRulesOpen(true)}
              className="shrink-0 rounded-full border border-sky-500/40 px-3 py-1 text-sm text-sky-300 hover:border-sky-400 hover:bg-sky-500/10"
            >
              📖 {t('rules.open')}
            </Button>
            <div className="flex items-center gap-2">
              <p className="text-xs text-slate-400">
                {t('start.createdBy')}{' '}
                <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline-offset-2 hover:text-sky-200 hover:underline">
                  {AUTHOR}
                </a>
              </p>
              <Button
                onClick={() => setChangelogOpen(true)}
                className="shrink-0 rounded-full border border-slate-600 px-2.5 py-0.5 text-xs text-slate-300 hover:border-slate-400 hover:bg-slate-500/10 hover:text-white"
              >
                {t('changelog.open')}
              </Button>
            </div>
          </div>
        </header>

        {(saved || savedMission || hosted || joined) && (
          // Side by side from the wide layout.
          <div className={cn('grid gap-3', [saved, savedMission, hosted, joined].filter(Boolean).length > 1 && 'md:grid-cols-2')}>
            <OnlineSaveCards
              hosted={hosted}
              joined={joined}
              onDeleteHosted={() => {
                clearOnlineSave('hosted')
                setHosted(null)
              }}
              onForgetJoined={() => {
                clearOnlineSave('joined')
                setJoined(null)
              }}
            />
            {saved && (
              <ContinueCard
                saved={saved}
                onDelete={() => {
                  clearSavedGame('custom')
                  setSaved(null)
                }}
              />
            )}
            {savedMission && (
              <ContinueCard
                saved={savedMission}
                onDelete={() => {
                  clearSavedGame('mission')
                  setSavedMission(null)
                }}
              />
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            onClick={() => setCampaignScreenOpen(true)}
            shortcut="C"
            variant="soft" tone="amber" size="xl" className="flex-1 whitespace-nowrap"
          >
            🎖️ {t('campaign.open')}
          </Button>
          <Button
            onClick={() => setNewGameOpen(true)}
            shortcut="N"
            variant="solid" size="xl" className="flex-1 whitespace-nowrap"
          >
            {t('start.begin')}
          </Button>
        </div>
        <Button
          onClick={() => setOnlineOpen(true)}
          shortcut="O"
          variant="soft" tone="emerald" size="xl" block className="whitespace-nowrap"
        >
          🌐 {t('online.open')}
        </Button>

        <div className="flex justify-center">
          <Button
            onClick={() => setOptionsOpen(true)}
            shortcut="Escape"
            variant="outline"
          >
            <span aria-hidden="true">⚙</span> {t('start.options')}
          </Button>
        </div>
      </main>
      {newGameOpen && <NewGameDialog onClose={() => setNewGameOpen(false)} />}
      {onlineOpen && <PlayOnlineDialog onClose={closeOnline} initialCode={joinCode ?? ''} />}
      {rulesOpen && <RulesModal onClose={closeRules} />}
      {changelogOpen && <ChangelogDialog onClose={closeChangelog} />}
      {campaignOpen && <CampaignScreen />}
      {optionsOpen && <OptionsDialog />}
    </div>
  )
}
