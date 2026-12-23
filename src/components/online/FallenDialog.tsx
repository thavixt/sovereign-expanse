import { useTranslation } from 'react-i18next'
import { useNetStore } from '../../multiplayer/netStore'
import { useGameStore } from '../../store/gameStore'
import Button from '../ui/Button'

/**
 * Online, when our empire falls and the game goes on for the others (docs/MULTIPLAYER.md): keep watching
 * with the whole galaxy in sight (no orders, no pausing, no vote), or leave. Leaving pauses nobody.
 */
export default function FallenDialog() {
  const { t } = useTranslation()
  const watch = () => {
    useNetStore.getState().setWatching(true)
    if (!useGameStore.getState().revealMap) useGameStore.getState().toggleRevealMap()
  }
  return (
    <div className="fixed inset-x-0 bottom-0 top-(--top-bar-h) z-45 flex items-center justify-center bg-slate-950/70 pad-safe-4">
      <div role="dialog" aria-modal="true" aria-labelledby="fallen-title" className="w-full max-w-md space-y-4 rounded-2xl border border-red-500/40 bg-slate-900 p-6 text-center shadow-2xl">
        <h2 id="fallen-title" className="text-2xl font-bold text-red-300">
          {t('online.fallenTitle')}
        </h2>
        <p className="text-slate-300">{t('online.fallenText')}</p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => useGameStore.getState().quitToMenu()} className="rounded-lg border border-slate-600 px-4 py-2 text-slate-200 hover:border-slate-400">
            {t('online.leave')}
          </Button>
          <Button autoFocus onClick={watch} className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-slate-950 hover:bg-sky-400">
            {t('online.keepWatching')}
          </Button>
        </div>
      </div>
    </div>
  )
}
