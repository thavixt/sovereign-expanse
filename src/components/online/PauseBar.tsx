import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNetStore } from '../../multiplayer/netStore'
import { useGameStore } from '../../store/gameStore'
import Button from '../ui/Button'
import Kbd from '../ui/Kbd'
import { inPlay, missing, seatName, voters } from './seats'

/**
 * Online, while the game is paused (docs/MULTIPLAYER.md): who paused it (or who lost the connection),
 * the Ready button, who is ready and who the vote waits for, the countdown once everyone is, and for
 * the host after two minutes, Resume without them. Under the top bar.
 */
export default function PauseBar() {
  const { t } = useTranslation()
  const pause = useNetStore((s) => s.pauseState)
  const seats = useNetStore((s) => s.seats)
  const you = useNetStore((s) => s.you)
  const isHost = useNetStore((s) => s.role === 'host')
  const game = useGameStore((s) => s.game)
  // The countdown and Resume without them depend on the clock: look again a few times a second.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!pause.paused) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [pause.paused])

  if (!pause.paused || !game || you === null) return null
  const net = useNetStore.getState()
  const voting = voters(game, seats)
  const away = missing(game, seats)
  const waiting = [...voting.filter((i) => !pause.ready.includes(i)), ...away]
  const names = (indices: number[]) => indices.map((i) => seatName(game, seats[i])).join(', ')
  const mine = seats[you]
  const canVote = mine !== undefined && inPlay(game, mine)
  const ready = pause.ready.includes(you)
  const title =
    pause.reason === 'disconnected'
      ? away.length > 0
        ? t('online.pausedDisconnected', { names: names(away) })
        : t('online.pausedWaiting')
      : pause.by === you
        ? t('online.pausedByYou')
        : pause.by !== null && seats[pause.by]
          ? t('online.pausedBy', { name: seatName(game, seats[pause.by]) })
          : t('online.pausedWaiting')
  const seconds = pause.resumeAt !== null ? Math.max(0, Math.ceil((pause.resumeAt - now) / 1000)) : null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-(--top-bar-h) z-40 flex justify-center pad-safe-2">
      <div role="status" className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-amber-400/50 bg-slate-900/95 px-4 py-2 text-sm shadow-xl">
        <span className="font-semibold text-amber-200">⏸ {title}</span>
        {seconds !== null ? (
          <span className="font-semibold text-emerald-300 tabular-nums">{t('online.resumingIn', { seconds })}</span>
        ) : (
          <span className="text-slate-300">
            {t('online.readyCount', { ready: pause.ready.filter((i) => voting.includes(i)).length, total: voting.length + away.length })}
            {waiting.length > 0 && <span className="text-slate-400"> · {t('online.waitingFor', { names: names(waiting) })}</span>}
          </span>
        )}
        {canVote && (
          <Button
            onClick={() => net.ready(!ready)}
            aria-pressed={ready}
            aria-keyshortcuts={ready ? 'Space' : undefined}
            title={ready ? t('online.unvoteHint') : undefined}
            className={clsx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold', ready ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/60' : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400')}
          >
            {ready ? t('online.readyDone') : t('online.ready')}
            {ready && <Kbd k="Space" />}
          </Button>
        )}
        {isHost && net.canResumeWithoutThem() && (
          <Button onClick={() => net.resumeWithoutThem()} className="rounded-lg border border-amber-400/60 px-3 py-1.5 text-amber-200 hover:border-amber-300">
            {t('online.resumeWithoutThem')}
          </Button>
        )}
      </div>
    </div>
  )
}
