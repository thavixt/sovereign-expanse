import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useGameStore } from '../store/gameStore'
import { AUTO_PAUSE_OPTIONS, AUTOSAVE_INTERVALS, TACTICAL_MIN_SHIPS, VOLUME_STEP } from '../settings'
import { playSound } from '../audio/engine'
import Slider from './ui/Slider'
import { BUILD_MODES } from '../game/types'
import SegmentedControl from './ui/SegmentedControl'
import Toggle from './ui/Toggle'
import CloseButton from './ui/CloseButton'
import { isLetter } from './keys'
import Button from './ui/Button'
import OnlineMenuSection from './online/OnlineMenuSection'

/** The volume sliders: the setting and the name's key. */
const VOLUME_OPTIONS = [
  ['masterVolume', 'options.masterVolume'],
  ['musicVolume', 'options.musicVolume'],
  ['effectsVolume', 'options.effectsVolume'],
  ['narrationVolume', 'options.narrationVolume'],
] as const

/** One option: its name and explanation, and its control on the right. */
function OptionRow({ id, title, hint, children }: { id: string; title: string; hint: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p id={id} className="text-sm font-medium text-slate-100">
          {title}
        </p>
        <p className="text-xs text-slate-400">{hint}</p>
      </div>
      {children}
    </li>
  )
}

/** The in-game Options dialog. Changes apply at once and are kept in the browser. */
export default function OptionsDialog() {
  const { t } = useTranslation()
  const settings = useGameStore((s) => s.settings)
  const inGame = useGameStore((s) => s.game !== null)
  const over = useGameStore((s) => s.game?.outcome != null)
  const onlineRole = useGameStore((s) => s.online?.role ?? null)
  const inMission = useGameStore((s) => !!s.game?.campaign)
  const revealMap = useGameStore((s) => s.revealMap)
  const { setOptionsOpen, updateSettings, quitToMenu, setRenameOpen, toggleRevealMap } = useGameStore.getState()
  const close = () => setOptionsOpen(false)

  // Q exits to the main menu while this menu is open in a game (N, renaming, is a game key: GameScreen).
  useEffect(() => {
    if (!inGame) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLetter(e, 'q')) quitToMenu()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inGame, quitToMenu])


  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-45 flex items-center justify-center bg-slate-950/70 pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="options-title"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-full w-full max-w-lg overflow-y-auto md:max-w-4xl rounded-2xl border border-slate-700 bg-slate-900 text-slate-200 shadow-2xl"
      >
        <div>
          <header className="sticky z-10 top-0 bg-slate-950 p-4 flex flex-col gap-2  border-b border-slate-800">
            <div className='flex justify-between'>
              <h2 id="options-title" className="flex-1 text-xl font-semibold">
                {t('options.title')}
              </h2>
              <CloseButton onClick={close} label={t('options.close')} shortcut="Escape" />
            </div>
            {inGame && (
              <div className="flex items-center gap-4">
                <p className="min-w-0 flex-1 text-xs text-slate-400">{onlineRole === 'host' ? t('online.menuHintHost') : onlineRole ? t('online.menuHintGuest') : t('topBar.menuHint')}</p>
                {/* Renaming is also here: the top bar hides the empire's name on narrower screens. Not in a mission. */}
                {!over && !inMission && (
                  <Button
                    onClick={() => {
                      close()
                      setRenameOpen(true)
                    }}
                    shortcut="N"
                    variant="outline" className="shrink-0"
                  >
                    {t('rename.menu')}
                  </Button>
                )}
                <Button
                  onClick={quitToMenu}
                  shortcut="Q"
                  variant="outline" className="shrink-0"
                >
                  {t('topBar.exitToMenu')}
                </Button>
              </div>
            )}
          </header>
          {inGame && <OnlineMenuSection />}
          {/* Two columns on wide screens, as on the start screen. */}
          <div className="p-5 md:grid md:grid-cols-2 md:gap-x-8 md:pt-2">
            <ul className="divide-y divide-slate-800">
              <li className="py-3">
                <p className="text-sm font-medium text-slate-100">{t('options.sound')}</p>
                <p className="text-xs text-slate-400">{t('options.soundHint')}</p>
                <ul className="mt-2 space-y-2">
                  {VOLUME_OPTIONS.map(([key, name]) => (
                    <li key={key} className="flex items-center gap-4">
                      <span className="min-w-0 flex-1 text-sm text-slate-300">{t(name)}</span>
                      <Slider
                        value={settings[key]}
                        min={0}
                        max={100}
                        step={VOLUME_STEP}
                        label={t(name)}
                        valueText={t('options.volumeValue', { value: settings[key] })}
                        disabled={settings.muted}
                        onChange={(value) => {
                          updateSettings({ [key]: value })
                          // A sample at the new level (the music is its own sample).
                          if (key === 'masterVolume' || key === 'effectsVolume') playSound('news')
                        }}
                      />
                    </li>
                  ))}
                  <li className="flex items-center gap-4">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-slate-300">{t('options.narration')}</span>
                      <span className="block text-xs text-slate-400">{t('options.narrationHint')}</span>
                    </span>
                    <Toggle checked={settings.narration} onChange={(v) => updateSettings({ narration: v })} label={t('options.narration')} />
                  </li>
                  <li className="flex items-center gap-4">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-slate-300">{t('options.muted')}</span>
                      <span className="block text-xs text-slate-400">{t('options.mutedHint')}</span>
                    </span>
                    <Toggle checked={settings.muted} onChange={(v) => updateSettings({ muted: v })} label={t('options.muted')} />
                  </li>
                </ul>
              </li>
              <OptionRow id="opt-autosave" title={t('options.autosave')} hint={t('options.autosaveHint')}>
                <div className="w-40 shrink-0" role="group" aria-labelledby="opt-autosave">
                  <SegmentedControl
                    value={settings.autosaveDays}
                    options={AUTOSAVE_INTERVALS.map((days) => ({ value: days, label: t('options.autosaveDays', { count: days }) }))}
                    onChange={(days) => updateSettings({ autosaveDays: days })}
                  />
                </div>
              </OptionRow>
              <OptionRow id="opt-focus" title={t('options.saveOnFocusLoss')} hint={t('options.saveOnFocusLossHint')}>
                <Toggle checked={settings.saveOnFocusLoss} onChange={(v) => updateSettings({ saveOnFocusLoss: v })} label={t('options.saveOnFocusLoss')} />
              </OptionRow>
              <OptionRow id="opt-new-colonies" title={t('options.newColonies')} hint={t('options.newColoniesHint')}>
              <div className="w-56 shrink-0" role="group" aria-labelledby="opt-new-colonies">
                <SegmentedControl
                  value={settings.newColonyBuildMode}
                  options={(['ask', ...BUILD_MODES] as const).map((mode) => ({ value: mode, label: mode === 'ask' ? t('options.newColoniesAsk') : t(`buildMode.${mode}`) }))}
                  onChange={(mode) => updateSettings({ newColonyBuildMode: mode })}
                />
              </div>
            </OptionRow>
            <OptionRow id="opt-merge" title={t('options.autoMerge')} hint={t('options.autoMergeHint')}>
                <Toggle checked={settings.autoMergeFleets} onChange={(v) => updateSettings({ autoMergeFleets: v })} label={t('options.autoMerge')} />
              </OptionRow>
              <OptionRow id="opt-invade" title={t('options.autoInvade')} hint={t('options.autoInvadeHint')}>
                <Toggle checked={settings.autoInvade} onChange={(v) => updateSettings({ autoInvade: v })} label={t('options.autoInvade')} />
              </OptionRow>
              <OptionRow id="opt-minimap" title={t('options.minimap')} hint={t('options.minimapHint')}>
                <Toggle checked={settings.minimap} onChange={(v) => updateSettings({ minimap: v })} label={t('options.minimap')} />
              </OptionRow>
              <OptionRow id="opt-sharp" title={t('options.sharpGraphics')} hint={t('options.sharpGraphicsHint')}>
                <Toggle checked={settings.sharpGraphics} onChange={(v) => updateSettings({ sharpGraphics: v })} label={t('options.sharpGraphics')} />
              </OptionRow>
            </ul>
            <ul className="divide-y divide-slate-800 border-t border-slate-800 md:border-t-0">
              <OptionRow id="opt-battles" title={t('options.simulatedFleetBattles')} hint={t('options.simulatedFleetBattlesHint')}>
                <Toggle
                  checked={settings.simulatedFleetBattles}
                  onChange={(v) => updateSettings({ simulatedFleetBattles: v })}
                  label={t('options.simulatedFleetBattles')}
                />
              </OptionRow>
              {/* Only with 2D fleet battles: the smallest battle fought in 2D. */}
              {!settings.simulatedFleetBattles && (
                <OptionRow id="opt-min-ships" title={t('options.tacticalMinShips')} hint={t('options.tacticalMinShipsHint')}>
                  <div className="w-48 shrink-0" role="group" aria-labelledby="opt-min-ships">
                    <SegmentedControl
                      value={settings.tacticalMinShips}
                      options={TACTICAL_MIN_SHIPS.map((n) => ({ value: n, label: n === 0 ? t('options.tacticalMinShipsAll') : t('options.tacticalMinShipsCount', { count: n }) }))}
                      onChange={(n) => updateSettings({ tacticalMinShips: n })}
                    />
                  </div>
                </OptionRow>
              )}
              <OptionRow id="opt-ground" title={t('options.simulatedGroundBattles')} hint={t('options.simulatedGroundBattlesHint')}>
                <Toggle
                  checked={settings.simulatedGroundBattles}
                  onChange={(v) => updateSettings({ simulatedGroundBattles: v })}
                  label={t('options.simulatedGroundBattles')}
                />
              </OptionRow>
              <li className="py-3">
                <p className="text-sm font-medium text-slate-100">{t('options.autoPause')}</p>
                <p className="text-xs text-slate-400">{t('options.autoPauseHint')}</p>
                <ul className="mt-2 space-y-2">
                  {AUTO_PAUSE_OPTIONS.map((option) => (
                    <li key={option} className="flex items-center gap-4">
                      <span className="min-w-0 flex-1 text-sm text-slate-300">{t(`options.autoPauseEvent.${option}`)}</span>
                      <Toggle
                        checked={settings.autoPause[option]}
                        onChange={(v) => updateSettings({ autoPause: { ...settings.autoPause, [option]: v } })}
                        label={t(`options.autoPauseEvent.${option}`)}
                      />
                    </li>
                  ))}
                </ul>
              </li>
              {/* Dev builds only (npm run dev): left out of production builds entirely. */}
              {import.meta.env.DEV && (
                <li className="py-3">
                  <p className="text-sm font-medium text-slate-100">{t('options.devTools')}</p>
                  <p className="text-xs text-slate-400">{t('options.devToolsHint')}</p>
                  <ul className="mt-2 space-y-2">
                    <li className="flex items-center gap-4">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-slate-300">{t('dev.revealMap')}</span>
                        <span className="block text-xs text-slate-400">{t('options.revealMapHint')}</span>
                      </span>
                      <Toggle checked={revealMap} onChange={toggleRevealMap} label={t('dev.revealMap')} />
                    </li>
                    <li className="flex items-center gap-4">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-slate-300">{t('options.showFps')}</span>
                        <span className="block text-xs text-slate-400">{t('options.showFpsHint')}</span>
                      </span>
                      <Toggle checked={settings.showFps} onChange={(v) => updateSettings({ showFps: v })} label={t('options.showFps')} />
                    </li>
                  </ul>
                </li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
