import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { useNetStore } from '../../multiplayer/netStore'
import { useGameStore, useMe } from '../../store/gameStore'
import Button from '../ui/Button'
import Kbd from '../ui/Kbd'
import { inPlay } from './seats'

/**
 * The top bar's time controls online: the pause button (it pauses the game for everyone, or while paused
 * takes back our ready vote; watchers can't) and the speed, fixed in the lobby, as text.
 */
export default function OnlineTimeControls({ button }: { button: string }) {
  const { t } = useTranslation()
  const paused = useNetStore((s) => s.pauseState.paused)
  const ready = useNetStore((s) => s.you !== null && s.pauseState.ready.includes(s.you))
  const speed = useNetStore((s) => s.speed)
  const seat = useNetStore((s) => (s.you !== null ? s.seats[s.you] : undefined))
  const me = useMe()
  const canPause = useGameStore((s) => !!s.game && !!seat && inPlay(s.game, seat) && s.game.empires[me]?.eliminatedAt === null)
  const hint = !canPause ? t('online.watcherHint') : paused && ready ? t('online.unvoteHint') : t('online.pauseHint')
  return (
    <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 p-0.5" data-hint="speed">
      <Button
        onClick={() => useGameStore.getState().togglePause()}
        disabled={!canPause || (paused && !ready)}
        aria-pressed={paused}
        title={hint}
        aria-label={hint}
        aria-keyshortcuts="Space"
        className={clsx(button, 'flex items-center gap-1.5 disabled:opacity-60', paused ? 'bg-amber-400/20 text-amber-200' : 'text-slate-400 hover:text-white')}
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
          <rect x="6" y="5" width="4" height="14" rx="1" />
          <rect x="14" y="5" width="4" height="14" rx="1" />
        </svg>
        <Kbd k="Space" wideOnly />
      </Button>
      {speed && (
        <span className="px-2 text-sm text-sky-200 tabular-nums" title={t('online.speedFixedHint')}>
          {t('online.speedFixed', { speed })}
        </span>
      )}
    </div>
  )
}
