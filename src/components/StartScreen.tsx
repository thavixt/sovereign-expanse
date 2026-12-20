import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SYSTEM_COUNT } from '../game/data/galaxy'
import { DEFAULT_RIVALS_BY_SIZE, EMPIRE_COLORS, EMPIRE_NAME_MAX, MAX_RIVALS, MAX_RIVALS_BY_SIZE, MIN_RIVALS } from '../game/data/empires'
import { DIFFICULTIES, GALAXY_SIZES } from '../game/types'
import { cssColor } from '../i18n/message'
import { loadSavedGame, loadStartOptions, saveStartOptions, type StartOptions } from '../persistence'
import { useGameStore } from '../store/gameStore'
import ContinueCard from './ContinueCard'
import FullscreenButton from './FullscreenButton'
import MuteButton from './MuteButton'
import OptionsDialog from './OptionsDialog'
import RulesModal from './rules/RulesModal'
import CampaignScreen from './campaign/CampaignScreen'
import StarfieldBackground from './StarfieldBackground'
import SegmentedControl from './ui/SegmentedControl'
import Toggle from './ui/Toggle'
import Kbd from './ui/Kbd'
import { isLetter } from './keys'
import SpeciesCard from './SpeciesCard'
import SpeciesPreview from './SpeciesPreview'
import { SPECIES_IDS } from '../game/data/species'
import { speciesLabel } from './speciesText'

/** The game's author, credited on the start screen (a handle, not translated). */
const AUTHOR = 'thavixt@github'
const AUTHOR_URL = 'https://github.com/thavixt'

// The UI may use Math.random(); the simulation only sees the resulting seed string.
const randomSeed = () => Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')

const RIVAL_COUNTS = Array.from({ length: MAX_RIVALS - MIN_RIVALS + 1 }, (_, i) => MIN_RIVALS + i)

export default function StartScreen() {
  const { t } = useTranslation()
  const newGame = useGameStore((s) => s.newGame)
  const optionsOpen = useGameStore((s) => s.optionsOpen)
  const setOptionsOpen = useGameStore((s) => s.setOptionsOpen)
  const campaignOpen = useGameStore((s) => s.campaignScreenOpen)
  const setCampaignScreenOpen = useGameStore((s) => s.setCampaignScreenOpen)
  // Everything but the seed is remembered between visits.
  const [options, setOptions] = useState(loadStartOptions)
  const { empireName, empireColor, galaxySize, rivals, difficulty, randomEvents, diplomacy, megaprojects, species } = options
  const change = (changes: Partial<StartOptions>) => {
    const next = { ...options, ...changes }
    setOptions(next)
    saveStartOptions(next)
  }
  const [seed, setSeed] = useState(randomSeed)
  // Read once when the start screen opens (quitting to the menu saves first).
  const [saved] = useState(() => loadSavedGame('custom'))
  const [savedMission] = useState(() => loadSavedGame('mission'))
  const [rulesOpen, setRulesOpen] = useState(false)
  const closeRules = () => setRulesOpen(false)

  const begin = () => newGame({ ...options, seed: seed.trim() || randomSeed() })
  const start = (e: React.FormEvent) => {
    e.preventDefault()
    begin()
  }
  // C opens the campaign, N starts a new game: not while typing, nor under a dialog.
  const dialogOpen = rulesOpen || campaignOpen || optionsOpen
  useEffect(() => {
    if (dialogOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLetter(e, 'c')) setCampaignScreenOpen(true)
      else if (isLetter(e, 'n')) begin()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const label = 'mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase'

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-slate-950 pad-safe-3 sm:pad-safe-8 md:pad-safe-4 text-slate-100">
      <StarfieldBackground />
      {/* The blue glow from the top, over the stars. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgb(12_74_110/0.75)_0%,transparent_60%)]" />

      <div className="fixed right-0 top-0 z-10 flex gap-2 pad-safe-2">
        <MuteButton className="rounded-lg border border-slate-600 bg-slate-900/70 p-2 text-slate-300 hover:border-slate-400 hover:text-white" />
        <FullscreenButton />
      </div>

      <form onSubmit={start} className="relative mt-10 w-full max-w-md space-y-5 rounded-2xl sm:mt-0 md:max-w-4xl md:space-y-4 border border-slate-700/70 bg-slate-900/85 p-4 sm:p-7 md:p-5 shadow-2xl">
        {/* Beside each other in the wide layout, to save height. */}
        <header className="text-center md:flex md:items-center md:justify-between md:gap-4 md:text-left">
          <div>
            {/* The version beside the title (the build time in its tooltip). */}
            <div className="flex flex-wrap items-baseline justify-center gap-x-2 md:justify-start">
              <h1 className="text-3xl font-bold tracking-wide text-sky-300">{t('app.title')}</h1>
              <span
                className="text-xs text-slate-500 tabular-nums"
                title={`${t('start.version', { version: __APP_VERSION__ })} · ${t('start.builtAt', { date: new Date(__BUILD_TIME__).toLocaleString() })}`}
              >
                {t("start.version", { version: __APP_VERSION__ })}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">{t('app.tagline')}</p>
          </div>
          <div className="mt-3 flex shrink-0 flex-col items-center gap-1.5 md:mt-0 md:items-end">
            <p className="text-xs text-slate-400">
              {t('start.createdBy')}{' '}
              <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline-offset-2 hover:text-sky-200 hover:underline">
                {AUTHOR}
              </a>
            </p>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="shrink-0 rounded-full border border-sky-500/40 px-3 py-1 text-sm text-sky-300 hover:border-sky-400 hover:bg-sky-500/10"
            >
              📖 {t('rules.open')}
            </button>
          </div>
        </header>

        {(saved || savedMission) && (
          // Side by side from the wide layout.
          <div className={`grid gap-3 ${saved && savedMission ? 'md:grid-cols-2' : ''}`}>
            {saved && <ContinueCard saved={saved} />}
            {savedMission && <ContinueCard saved={savedMission} />}
          </div>
        )}

        <div>
          <span className={label}>{t('start.species')}</span>
          <SegmentedControl value={species} options={SPECIES_IDS.map((id) => ({ value: id, label: speciesLabel(t, id) }))} onChange={(id) => change({ species: id })} />
          <div className="mt-2 flex min-h-16 items-center gap-3 rounded-lg border border-slate-700/70 bg-slate-950/50 px-3 py-2">
            <div className="min-w-0 flex-1">
              <SpeciesCard species={species} />
            </div>
            <div className="hidden sm:block">
              <SpeciesPreview species={species} color={empireColor} />
            </div>
          </div>
        </div>

        {/* Two columns where there is room, so the form fits the screen's height. */}
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
          <div className="space-y-5 md:space-y-4">
            <div>
              <label htmlFor="empire-name" className={label}>
                {t('start.empireName')}
              </label>
              <input
                id="empire-name"
                value={empireName}
                maxLength={EMPIRE_NAME_MAX}
                onChange={(e) => change({ empireName: e.target.value })}
                placeholder={t('start.empireNamePlaceholder')}
                className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <span className={label}>{t('start.color')}</span>
              <div className="flex flex-wrap gap-2.5">
                {EMPIRE_COLORS.map((color, i) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={t('start.colorOption', { index: i + 1 })}
                    aria-pressed={color === empireColor}
                    onClick={() => change({ empireColor: color })}
                    className={`size-6 rounded-full ring-offset-2 ring-offset-slate-900 transition ${color === empireColor ? 'ring-2 ring-white' : 'opacity-70 hover:opacity-100'}`}
                    style={{ backgroundColor: cssColor(color) }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className={label}>{t('start.galaxySize')}</span>
              <SegmentedControl
                value={galaxySize}
                options={GALAXY_SIZES.map((size) => ({
                  value: size,
                  label: t(`galaxySize.${size}`),
                  hint: t('galaxySize.systems', { count: SYSTEM_COUNT[size] }),
                }))}
                // Each size comes with its usual number of rivals (still changeable).
                onChange={(size) => change({ galaxySize: size, rivals: DEFAULT_RIVALS_BY_SIZE[size] })}
              />
            </div>

            <div>
              <span className={label}>{t('start.rivals')}</span>
              <SegmentedControl
                value={rivals}
                options={RIVAL_COUNTS.map((n) => {
                  const tooMany = n > MAX_RIVALS_BY_SIZE[galaxySize]
                  return { value: n, label: String(n), disabled: tooMany, title: tooMany ? t('start.tooManyRivals') : undefined }
                })}
                onChange={(n) => change({ rivals: n })}
              />
            </div>
          </div>

          <div className="space-y-5 md:space-y-4">
            <div>
              <span className={label}>{t('start.difficulty')}</span>
              <SegmentedControl
                value={difficulty}
                options={DIFFICULTIES.map((d) => ({ value: d, label: t(`difficulty.${d}`) }))}
                onChange={(d) => change({ difficulty: d })}
              />
            </div>

            <div>
              <label htmlFor="seed" className={label}>
                {t('start.seed')}
              </label>
              <div className="flex gap-2">
                <input
                  id="seed"
                  value={seed}
                  maxLength={40}
                  onChange={(e) => setSeed(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSeed(randomSeed())}
                  className="rounded-lg border border-slate-600 px-3 text-sm text-slate-300 hover:border-slate-400 hover:text-white"
                >
                  {t('start.randomSeed')}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm text-slate-200">{t('start.randomEvents')}</span>
                <span className="block text-xs text-slate-400">{t('start.randomEventsHint')}</span>
              </span>
              <Toggle checked={randomEvents} onChange={(on) => change({ randomEvents: on })} label={t('start.randomEvents')} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm text-slate-200">{t('start.diplomacy')}</span>
                <span className="block text-xs text-slate-400">{t('start.diplomacyHint')}</span>
              </span>
              <Toggle checked={diplomacy} onChange={(on) => change({ diplomacy: on })} label={t('start.diplomacy')} />
            </div>

            <div className="flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm text-slate-200">{t('start.megaprojects')}</span>
                <span className="block text-xs text-slate-400">{t('start.megaprojectsHint')}</span>
              </span>
              <Toggle checked={megaprojects} onChange={(on) => change({ megaprojects: on })} label={t('start.megaprojects')} />
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-between gap-2">
          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            aria-keyshortcuts="Escape"
            className="flex items-center gap-2 rounded-lg border border-slate-600 p-4 text-sm text-slate-300 hover:border-slate-400 hover:text-white"
          >
            <span aria-hidden="true">⚙</span> {t('start.options')}
            <Kbd k="Escape" />
          </button>
          {/* On a narrow screen these two take a row of their own. */}
          <div className="flex gap-2 max-sm:w-full">
            <button
              type="button"
              onClick={() => setCampaignScreenOpen(true)}
              aria-keyshortcuts="C"
              className="flex items-center justify-center gap-2 whitespace-nowrap max-sm:flex-1 rounded-lg border border-amber-400/60 bg-amber-400/10 p-4 font-semibold text-amber-200 transition hover:border-amber-300 hover:bg-amber-400/20"
            >
              🎖️ {t('campaign.open')}
              <Kbd k="C" colors="border-amber-300/50 bg-amber-950/40 text-amber-200/80" />
            </button>
            <button
              type="submit"
              aria-keyshortcuts="N"
              className="flex items-center justify-center gap-2 whitespace-nowrap max-sm:flex-1 rounded-lg bg-sky-500 p-4 font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              {t('start.begin')}
              <Kbd k="N" colors="border-slate-950/30 bg-sky-400/60 text-slate-950/80" />
            </button>
          </div>
        </div>
      </form>
      {rulesOpen && <RulesModal onClose={closeRules} />}
      {campaignOpen && <CampaignScreen />}
      {optionsOpen && <OptionsDialog />}
    </div>
  )
}
