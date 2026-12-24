import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TICKS_PER_DAY } from '../../game/data/time'
import { useNetStore } from '../../multiplayer/netStore'
import type { HostedGame, JoinedGame } from '../../multiplayer/onlineSave'
import { formatRoomCode } from '../../multiplayer/roomCode'
import { loadStartOptions } from '../../persistence'
import Button from '../ui/Button'
import { cn } from '../ui/cn'
import SaveColorDelete from '../SaveColorDelete'

const CARD = 'flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 col-span-2'

/**
 * The start screen's cards for online games (docs/MULTIPLAYER.md): the host's saved game (Continue reopens
 * the same room, paused until the guests are back; the ✕ under its colour deletes it, a second click
 * confirming) and a guest's last room (Rejoin finds it again; its ✕ forgets it, likewise).
 */
export default function OnlineSaveCards({ hosted, joined, onDeleteHosted, onForgetJoined }: { hosted: HostedGame | null; joined: JoinedGame | null; onDeleteHosted: () => void; onForgetJoined: () => void }) {
  const { t } = useTranslation()
  const [deleting, setDeleting] = useState(false)
  const [forgetting, setForgetting] = useState(false)
  const rejoin = (room: JoinedGame) => {
    const { empireColor, species } = loadStartOptions()
    void useNetStore.getState().join(room.roomCode, { name: room.name, color: empireColor, species })
  }
  return (
    <>
      {hosted && (
        <div className={CARD}>
          <SaveColorDelete color={hosted.game.empires[hosted.game.playerId].color} armed={deleting} onArmed={setDeleting} onDelete={onDeleteHosted} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">
              {t('online.onlineSaveTitle')} · {hosted.game.empires[hosted.game.playerId].name}
            </p>
            {deleting && <p className="text-xs text-red-300">{t('start.deleteSaveConfirm')}</p>}
            <p className={cn('truncate text-xs text-slate-400', deleting && 'hidden')}>
              {t('online.hostedSummary', { day: Math.floor(hosted.game.tick / TICKS_PER_DAY) + 1, size: t(`galaxySize.${hosted.game.options.galaxySize}`), code: formatRoomCode(hosted.roomCode) })}
            </p>
          </div>
          <Button onClick={() => void useNetStore.getState().resumeHost(hosted)} variant="solid" tone="emerald" className="shrink-0">
            {t('online.continueHosted')}
          </Button>
        </div>
      )}
      {joined && (
        <div className={CARD}>
          <SaveColorDelete label={t('online.forgetRoom')} confirm={t('online.forgetRoomConfirm')} armed={forgetting} onArmed={setForgetting} onDelete={onForgetJoined} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">
              {t('online.onlineSaveTitle')} · {joined.name}
            </p>
            {forgetting && <p className="text-xs text-red-300">{t('online.forgetRoomConfirm')}</p>}
            <p className={cn('truncate text-xs text-slate-400', forgetting && 'hidden')}>{t('online.joinedSummary', { code: formatRoomCode(joined.roomCode) })}</p>
          </div>
          <Button onClick={() => rejoin(joined)} variant="solid" tone="emerald" className="shrink-0">
            {t('online.rejoin')}
          </Button>
        </div>
      )}
    </>
  )
}
