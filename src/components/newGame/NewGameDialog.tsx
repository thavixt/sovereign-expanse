import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_RIVALS_BY_SIZE, MAX_RIVALS, MAX_RIVALS_BY_SIZE, MIN_RIVALS, RICH_START } from '../../game/data/empires'
import { DIFFICULTIES } from '../../game/types'
import { loadStartOptions, saveStartOptions, type StartOptions } from '../../persistence'
import { useGameStore } from '../../store/gameStore'
import { isLetter, isTyping } from '../keys'
import Button from '../ui/Button'
import CloseButton from '../ui/CloseButton'
import SegmentedControl from '../ui/SegmentedControl'
import Toggle from '../ui/Toggle'
import { formatAmount } from '../../i18n/message'
import EmpireFields from './EmpireFields'
import { FIELD_LABEL, randomSeed } from './fields'
import GalaxyFields from './GalaxyFields'

const RIVAL_COUNTS = Array.from({ length: MAX_RIVALS - MIN_RIVALS + 1 }, (_, i) => MIN_RIVALS + i)

/** A section of the dialog: its heading and fields. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-800 pb-1 text-sm font-semibold text-sky-300">{title}</h3>
      {children}
    </section>
  )
}

/**
 * Start new game: the options of a solo game (the player's empire, the galaxy, the rivals and their
 * difficulty), all but the seed remembered as last left. N (or Enter in a field) starts it, Space closes it.
 */
export default function NewGameDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const newGame = useGameStore((s) => s.newGame)
  const [options, setOptions] = useState(loadStartOptions)
  const { galaxySize, rivals, difficulty } = options
  const change = (changes: Partial<StartOptions>) => {
    const next = { ...options, ...changes }
    setOptions(next)
    saveStartOptions(next)
  }
  const [seed, setSeed] = useState(randomSeed)
  // Dev builds only: start with every tech done (not remembered, so it isn't left on by accident).
  const [allResearch, setAllResearch] = useState(false)
  const [richStart, setRichStart] = useState(false)
  const begin = () =>
    newGame({
      ...options,
      seed: seed.trim() || randomSeed(),
      newWorlds: true,
      spaceTerrain: true,
      largeSurfaces: true,
      ...(import.meta.env.DEV && allResearch ? { allResearch: true } : {}),
      ...(import.meta.env.DEV && richStart ? { richStart: true } : {}),
    })

  // N starts the game, Space closes the dialog: not while typing, nor under the menu (Esc opens it over this).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (useGameStore.getState().optionsOpen) return
      if (isLetter(e, 'n')) {
        e.preventDefault()
        begin()
      } else if (e.code === 'Space' && !isTyping(e)) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 pad-safe-0 sm:pad-safe-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-game-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          begin()
        }}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-2xl sm:border md:max-w-4xl"
      >
        <header className="flex items-center gap-3 border-b border-slate-700/70 px-5 py-4">
          <h2 id="new-game-title" className="flex-1 text-xl font-semibold text-sky-300">
            {t('start.newGameTitle')}
          </h2>
          <CloseButton onClick={onClose} label={t('start.closeNewGame')} />
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <Section title={t('start.yourEmpire')}>
            <EmpireFields value={options} onChange={change} />
          </Section>
          <Section title={t('start.galaxy')}>
            <GalaxyFields
              value={options}
              // Each size comes with its usual number of rivals (still changeable).
              onChange={(c) => change(c.galaxySize ? { ...c, rivals: DEFAULT_RIVALS_BY_SIZE[c.galaxySize] } : c)}
              seed={seed}
              onSeedChange={setSeed}
              extra={
                <>
                  <div>
                    <span className={FIELD_LABEL}>{t('start.rivals')}</span>
                    <SegmentedControl
                      value={rivals}
                      options={RIVAL_COUNTS.map((n) => {
                        const tooMany = n > MAX_RIVALS_BY_SIZE[galaxySize]
                        return { value: n, label: String(n), disabled: tooMany, title: tooMany ? t('start.tooManyRivals') : undefined }
                      })}
                      onChange={(n) => change({ rivals: n })}
                    />
                  </div>
                  <div>
                    <span className={FIELD_LABEL}>{t('start.difficulty')}</span>
                    <SegmentedControl value={difficulty} options={DIFFICULTIES.map((d) => ({ value: d, label: t(`difficulty.${d}`) }))} onChange={(d) => change({ difficulty: d })} />
                  </div>
                  {import.meta.env.DEV && (
                    // Dev builds only: shortcuts for testing.
                    <div className="space-y-2 rounded-lg border border-dashed border-amber-600/60 px-3 py-2">
                      {[
                        { key: 'allResearch', checked: allResearch, set: setAllResearch, params: {} },
                        { key: 'richStart', checked: richStart, set: setRichStart, params: { credits: formatAmount(RICH_START.credits), alloys: formatAmount(RICH_START.alloys) } },
                      ].map((dev) => (
                        <div key={dev.key} className="flex items-center justify-between gap-3">
                          <span>
                            <span className="block text-sm text-amber-200">{t(`start.${dev.key}`, dev.params)}</span>
                            <span className="block text-xs text-slate-400">{t(`start.${dev.key}Hint`, dev.params)}</span>
                          </span>
                          <Toggle checked={dev.checked} onChange={dev.set} label={t(`start.${dev.key}`, dev.params)} />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              }
            />
          </Section>
        </div>

        <footer className="flex justify-end border-t border-slate-700/70 px-5 py-3">
          <Button
            type="submit"
            shortcut="N"
            variant="solid" size="lg" className="whitespace-nowrap max-sm:flex-1"
          >
            {t('start.launch')}
          </Button>
        </footer>
      </form>
    </div>
  )
}
