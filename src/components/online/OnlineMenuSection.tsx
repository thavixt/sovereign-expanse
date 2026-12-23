import clsx from 'clsx'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cssColor } from '../../i18n/message'
import { useNetStore } from '../../multiplayer/netStore'
import { formatRoomCode } from '../../multiplayer/roomCode'
import { useGameStore } from '../../store/gameStore'
import Button from '../ui/Button'
import { seatName } from './seats'

/** The menu's Online section, in an online game: the room code (to invite a player back) and every seat with its connection. */
export default function OnlineMenuSection() {
  const { t } = useTranslation()
  const roomCode = useNetStore((s) => s.roomCode)
  const seats = useNetStore((s) => s.seats)
  const you = useNetStore((s) => s.you)
  const game = useGameStore((s) => s.game)
  const [copied, setCopied] = useState(false)
  if (!roomCode || !game) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatRoomCode(roomCode))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // No clipboard: the code is on screen.
    }
  }
  return (
    <section className="space-y-2 border-b border-slate-800 p-4">
      <h3 className="text-sm font-semibold text-sky-300">🌐 {t('online.menuTitle')}</h3>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-400">{t('online.menuRoom')}</span>
        <code className="rounded bg-slate-950 px-2 py-0.5 font-mono text-amber-200">{formatRoomCode(roomCode)}</code>
        <Button onClick={() => void copy()} className="rounded-md border border-slate-600 px-2 py-0.5 text-xs text-slate-300 hover:border-slate-400">
          {copied ? t('online.copied') : t('online.copyCode')}
        </Button>
      </div>
      <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {seats.map((seat, i) => {
          const empire = seat.empire ? game.empires[seat.empire] : undefined
          const fallen = empire?.eliminatedAt !== null && empire?.eliminatedAt !== undefined
          const state = fallen
            ? t('online.stateFallen')
            : seat.kind === 'ai'
              ? t('online.stateComputer')
              : seat.kind === 'host'
                ? t('online.stateHosting')
                : seat.connected
                  ? t('online.stateConnected')
                  : t('online.stateDisconnected')
          return (
            <li key={i} className="flex items-center gap-2">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: empire ? cssColor(empire.color) : 'transparent' }} />
              <span className={clsx('truncate', i === you ? 'font-semibold text-slate-100' : 'text-slate-300')}>{seatName(game, seat)}</span>
              <span className={clsx('text-xs', seat.kind === 'guest' && !seat.connected && !fallen ? 'text-red-300' : 'text-slate-500')}>{state}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
