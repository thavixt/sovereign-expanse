import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AUTO_BUILD } from '../game/data/economy'
import { BUILD_MODES, type PlanetId } from '../game/types'
import { planetName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Kbd from './ui/Kbd'
import Button from './ui/Button'
import { useDialogKeys } from './useDialogKeys'

/** The key choosing each mode. */
const MODE_KEY: Record<(typeof BUILD_MODES)[number], string> = { manual: 'M', economy: 'E', defense: 'D' }

/**
 * Asks who should place a new colony's buildings (the option "New colonies" set to Ask). The
 * game waits meanwhile; a choice lets it run again, ✕ keeps the colony manual and stays paused.
 */
export default function BuildModeDialog({ planetId }: { planetId: PlanetId }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const { chooseBuildMode } = useGameStore.getState()
  const [remember, setRemember] = useState(false)
  // Each mode by its first letter: M, E, D (Manual is Space too: closeTopPanel).
  useDialogKeys(Object.fromEntries(BUILD_MODES.map((mode) => [MODE_KEY[mode], () => chooseBuildMode(mode, remember, true)])))
  if (!game) return null
  const planet = game.planets[planetId]

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/50 pad-safe-4">
      <div role="dialog" aria-modal="true" aria-labelledby="build-mode-dialog-title" className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-200 shadow-2xl">
        <header className="mb-3 flex items-start gap-3">
          <div className="flex-1">
            <h2 id="build-mode-dialog-title" className="text-lg font-semibold">
              {t('buildMode.dialogTitle', { planet: planetName(game, planet) })}
            </h2>
            <p className="text-sm text-slate-400">{t('buildMode.question')}</p>
          </div>
          <Button onClick={() => chooseBuildMode('manual', false, false)} aria-label={t('buildMode.close')} variant="ghost">
            ✕
          </Button>
        </header>
        <ul className="space-y-2">
          {BUILD_MODES.map((mode) => (
            <li key={mode}>
              <Button
                onClick={() => chooseBuildMode(mode, remember, true)}
                aria-keyshortcuts={mode === 'manual' ? `${MODE_KEY[mode]} Space` : MODE_KEY[mode]}
                className="w-full rounded-lg border border-slate-700 bg-slate-800/50 px-3 py-2 text-left hover:border-sky-400"
              >
                <span className="flex items-center justify-between font-semibold">
                  {t(`buildMode.${mode}`)}
                  <span className="flex gap-1">
                    <Kbd k={MODE_KEY[mode]} />
                    {mode === 'manual' && <Kbd k="Space" />}
                  </span>
                </span>
                <span className="block text-xs text-slate-400">{t(`buildMode.hint.${mode}`, { count: AUTO_BUILD.defenseBatteries })}</span>
              </Button>
            </li>
          ))}
        </ul>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" className="size-4 accent-sky-500" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          {t('buildMode.remember')}
        </label>
        <p className="mt-2 text-xs text-slate-500">{t('buildMode.reserve', { credits: AUTO_BUILD.reserveCredits, alloys: AUTO_BUILD.reserveAlloys })}</p>
      </div>
    </div>
  )
}
