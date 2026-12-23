import { useTranslation } from 'react-i18next'
import { TICKS_PER_DAY } from '../../game/data/time'
import { cssColor } from '../../i18n/message'
import { useNetStore } from '../../multiplayer/netStore'
import type { HostedGame, JoinedGame } from '../../multiplayer/onlineSave'
import { formatRoomCode } from '../../multiplayer/roomCode'
import { loadStartOptions } from '../../persistence'
import Button from '../ui/Button'

const CARD = 'flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3'
const BUTTON = 'shrink-0 rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-slate-950 hover:bg-emerald-400'

/**
 * The start screen's cards for online games (docs/MULTIPLAYER.md): the host's saved game (Continue reopens
 * the same room, paused until the guests are back) and a guest's last room (Rejoin finds it again).
 */
export default function OnlineSaveCards({ hosted, joined }: { hosted: HostedGame | null; joined: JoinedGame | null }) {
  const { t } = useTranslation()
  const rejoin = (room: JoinedGame) => {
    const { empireColor, species } = loadStartOptions()
    void useNetStore.getState().join(room.roomCode, { name: room.name, color: empireColor, species })
  }
  return (
    <>
      {hosted && (
        <div className={CARD}>
          <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: cssColor(hosted.game.empires[hosted.game.playerId].color) }} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">
              {t('online.onlineSaveTitle')} · {hosted.game.empires[hosted.game.playerId].name}
            </p>
            <p className="truncate text-xs text-slate-400">
              {t('online.hostedSummary', { day: Math.floor(hosted.game.tick / TICKS_PER_DAY) + 1, size: t(`galaxySize.${hosted.game.options.galaxySize}`), code: formatRoomCode(hosted.roomCode) })}
            </p>
          </div>
          <Button onClick={() => void useNetStore.getState().resumeHost(hosted)} className={BUTTON}>
            {t('online.continueHosted')}
          </Button>
        </div>
      )}
      {joined && (
        <div className={CARD}>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-100">
              {t('online.onlineSaveTitle')} · {joined.name}
            </p>
            <p className="truncate text-xs text-slate-400">{t('online.joinedSummary', { code: formatRoomCode(joined.roomCode) })}</p>
          </div>
          <Button onClick={() => rejoin(joined)} className={BUTTON}>
            {t('online.rejoin')}
          </Button>
        </div>
      )}
    </>
  )
}
