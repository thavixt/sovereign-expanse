import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { EMPIRE_COLORS } from '../../game/data/empires'
import { SYSTEM_COUNT } from '../../game/data/galaxy'
import { DIFFICULTIES } from '../../game/types'
import { cssColor } from '../../i18n/message'
import { maxSeats } from '../../multiplayer/host'
import { useNetStore } from '../../multiplayer/netStore'
import { ONLINE_SPEEDS, type LobbyChoice, type Seat } from '../../multiplayer/protocol'
import { formatRoomCode, joinLink } from '../../multiplayer/roomCode'
import EmpireFields, { type EmpireChoice } from '../newGame/EmpireFields'
import { FIELD_LABEL } from '../newGame/fields'
import GalaxyFields from '../newGame/GalaxyFields'
import { speciesLabel } from '../speciesText'
import StarfieldBackground from '../StarfieldBackground'
import Button from '../ui/Button'
import SegmentedControl from '../ui/SegmentedControl'
import clsx from 'clsx'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/85 p-4">
      <h3 className="text-sm font-semibold text-sky-300">{title}</h3>
      {children}
    </section>
  )
}

const BUTTON = 'rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-400 hover:text-white'

/**
 * The online lobby (docs/MULTIPLAYER.md), for the host and the guests: the room code and invite link, the
 * seats (the host adds computer players, sets their difficulty, kicks), each human's own empire, and the
 * galaxy and speed (the host edits them, guests see them). The host starts the game once a friend is in.
 * Also what a guest sees while connecting, or after being refused or the host closing the room.
 */
export default function LobbyScreen() {
  const { t } = useTranslation()
  const { role, roomCode, status, seats, you, lobby, refused } = useNetStore()
  const net = useNetStore.getState()
  const isHost = role === 'host'

  // A message instead of the lobby: connecting, refused, closed, failed.
  if (status !== 'lobby' || !roomCode || !lobby || you === null) {
    const message =
      status === 'connecting' ? t('online.connecting') : status === 'refused' && refused ? t(`online.refused.${refused}`) : status === 'hostLost' ? t('online.hostLost') : status === 'failed' ? t('online.failed') : t('online.closed')
    return (
      <Backdrop>
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700/70 bg-slate-900/90 p-6 text-center shadow-2xl">
          <h2 className="text-xl font-semibold text-sky-300">🌐 {t('online.lobbyTitle')}</h2>
          <p className={status === 'connecting' ? 'animate-pulse text-slate-300' : 'text-slate-300'}>{message}</p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => net.leave()} className={BUTTON}>
              {status === 'connecting' ? t('online.leave') : t('online.back')}
            </Button>
            {status === 'failed' && (
              <Button onClick={() => void net.retry()} className="rounded-lg bg-sky-500 px-3 py-1.5 text-sm font-semibold text-slate-950 hover:bg-sky-400">
                {t('online.retry')}
              </Button>
            )}
          </div>
        </div>
      </Backdrop>
    )
  }

  const room = maxSeats(lobby.galaxySize) - seats.length
  const hasGuest = seats.some((s) => s.kind === 'guest')
  const mine = seats[you]

  return (
    <Backdrop>
      <div className="w-full max-w-5xl space-y-4">
        <Invite roomCode={roomCode} />

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title={t('online.players')}>
            <ul className="divide-y divide-slate-800">
              {seats.map((seat, i) => (
                <SeatRow key={i} seat={seat} index={i} you={you} isHost={isHost} computer={seats.slice(0, i + 1).filter((s) => s.kind === 'ai').length} />
              ))}
            </ul>
            {isHost && room > 0 && (
              <Button onClick={() => net.addAi()} className={BUTTON}>
                + {t('online.addAi')}
              </Button>
            )}
          </Section>

          {mine && <OwnEmpire seat={mine} takenColors={seats.filter((s, i) => i !== you && s.color !== undefined).map((s) => s.color!)} />}
        </div>

        <Section title={t('online.galaxyRules')}>
          {isHost ? (
            <GalaxyFields
              value={lobby}
              onChange={(c) => net.setLobbyOptions(c)}
              seed={lobby.seed}
              onSeedChange={(seed) => net.setLobbyOptions({ seed })}
              extra={
                <div>
                  <span className={FIELD_LABEL}>{t('online.speed')}</span>
                  <SegmentedControl value={lobby.speed} options={ONLINE_SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} onChange={(speed) => net.setLobbyOptions({ speed })} />
                  <p className="mt-1 text-xs text-slate-400">{t('online.speedHint')}</p>
                </div>
              }
            />
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              <Fact term={t('start.galaxySize')} value={`${t(`galaxySize.${lobby.galaxySize}`)} · ${t('galaxySize.systems', { count: SYSTEM_COUNT[lobby.galaxySize] })}`} />
              <Fact term={t('online.speed')} value={`${lobby.speed}×`} />
              <Fact term={t('start.seed')} value={lobby.seed || '—'} />
              <Fact term={t('start.randomEvents')} value={t(lobby.randomEvents ? 'online.on' : 'online.off')} />
              <Fact term={t('start.diplomacy')} value={t(lobby.diplomacy ? 'online.on' : 'online.off')} />
              <Fact term={t('start.megaprojects')} value={t(lobby.megaprojects ? 'online.on' : 'online.off')} />
            </dl>
          )}
        </Section>

        <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-slate-900/85 p-4">
          <Button onClick={() => net.leave()} className={BUTTON}>
            {t('online.leave')}
          </Button>
          {isHost ? (
            <div className="flex items-center gap-3">
              {!hasGuest && <span className="text-sm text-slate-400">{t('online.needGuest')}</span>}
              <Button onClick={() => net.start()} disabled={!hasGuest} className="rounded-lg bg-sky-500 px-6 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40">
                {t('online.start')}
              </Button>
            </div>
          ) : (
            <span className="animate-pulse text-sm text-slate-400">{t('online.waitingHost')}</span>
          )}
        </footer>
      </div>
    </Backdrop>
  )
}

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-slate-950 pad-safe-3 text-slate-100 sm:pad-safe-6">
      <StarfieldBackground />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgb(12_74_110/0.75)_0%,transparent_60%)]" />
      <div className="relative flex w-full justify-center">{children}</div>
    </div>
  )
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{term}</dt>
      <dd className="text-slate-200">{value}</dd>
    </div>
  )
}

/** The room code, large, with Copy code, Copy link and Share (where the browser can share). */
function Invite({ roomCode }: { roomCode: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const link = joinLink(window.location.href, roomCode)
  const copy = async (what: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(what === 'code' ? formatRoomCode(roomCode) : link)
      setCopied(what)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      // No clipboard access: the code is on screen to read out.
    }
  }
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border border-slate-700/70 bg-slate-900/85 p-4 text-center sm:flex-row sm:text-left">
      <div className="flex-1">
        <h2 className="text-xl font-semibold text-sky-300">🌐 {t('online.lobbyTitle')}</h2>
        <p className="text-xs text-slate-400">{t('online.inviteHint')}</p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <span className="text-xs tracking-wider text-slate-400 uppercase">{t('online.roomCode')}</span>
        <code className="rounded-lg bg-slate-950 px-4 py-2 font-mono text-2xl tracking-widest text-amber-200 select-all">{formatRoomCode(roomCode)}</code>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => void copy('code')} className={BUTTON}>
          {copied === 'code' ? t('online.copied') : t('online.copyCode')}
        </Button>
        <Button onClick={() => void copy('link')} className={BUTTON}>
          {copied === 'link' ? t('online.copied') : t('online.copyLink')}
        </Button>
        {typeof navigator.share === 'function' && (
          <Button onClick={() => void navigator.share({ title: t('app.title'), url: link }).catch(() => {})} className={BUTTON}>
            {t('online.share')}
          </Button>
        )}
      </div>
    </section>
  )
}

/** One seat: colour, name, species or difficulty, who it is, and the host's controls for it. */
function SeatRow({ seat, index, you, isHost, computer }: { seat: Seat; index: number; you: number; isHost: boolean; computer: number }) {
  const { t } = useTranslation()
  const net = useNetStore.getState()
  const tag = seat.kind === 'host' ? t('online.hostTag') : seat.kind === 'guest' ? t('online.guestTag') : t('online.computerTag')
  return (
    <li className="flex flex-wrap items-center gap-3 py-2">
      <span className="size-4 shrink-0 rounded-full border border-slate-600" style={{ backgroundColor: seat.color !== undefined ? cssColor(seat.color) : 'transparent' }} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-slate-100">
          {seat.kind === 'ai' ? t('online.computerN', { n: computer }) : seat.name}
          {index === you && <span className="ml-2 rounded-full bg-sky-500/20 px-2 text-xs text-sky-200">{t('online.you')}</span>}
        </p>
        <p className="text-xs text-slate-400">
          {tag}
          {seat.species && ` · ${speciesLabel(t, seat.species)}`}
          {seat.kind !== 'ai' && (
            <span className={seat.connected ? 'text-emerald-300' : 'text-red-300'} title={seat.connected ? t('online.connected') : t('online.disconnected')}>
              {' '}
              ●
            </span>
          )}
        </p>
      </div>
      {seat.kind === 'ai' &&
        (isHost ? (
          <div className="w-64 max-sm:w-full">
            <SegmentedControl value={seat.difficulty ?? 'normal'} options={DIFFICULTIES.map((d) => ({ value: d, label: t(`difficulty.${d}`) }))} onChange={(d) => net.setAiDifficulty(index, d)} />
          </div>
        ) : (
          <span className="text-sm text-slate-300">{t(`difficulty.${seat.difficulty ?? 'normal'}`)}</span>
        ))}
      {isHost && seat.kind === 'ai' && (
        <Button onClick={() => net.removeSeat(index)} className={BUTTON} aria-label={t('online.remove')} title={t('online.remove')}>
          ✕
        </Button>
      )}
      {isHost && seat.kind === 'guest' && (
        <Button onClick={() => net.kick(index)} className={clsx(BUTTON, 'border-red-600/60 text-red-200 hover:border-red-400')}>
          {t('online.kick')}
        </Button>
      )}
    </li>
  )
}

/**
 * Our own empire in the lobby. Colour and species are the seat's (the host's word, so a colour refused or a
 * choice made in the Play online dialog shows as it is); only the name is kept here while typing. Every
 * change is sent at once.
 */
function OwnEmpire({ seat, takenColors }: { seat: Seat; takenColors: number[] }) {
  const { t } = useTranslation()
  const [name, setName] = useState(seat.name)
  const value: EmpireChoice = { empireName: name, empireColor: seat.color ?? EMPIRE_COLORS[0], species: seat.species ?? 'concord' }
  const update = (change: Partial<EmpireChoice>) => {
    const next = { ...value, ...change }
    if (change.empireName !== undefined) setName(change.empireName)
    const send: LobbyChoice = { name: next.empireName, color: next.empireColor, species: next.species }
    useNetStore.getState().choose(send)
  }
  return (
    <Section title={t('start.yourEmpire')}>
      <EmpireFields value={value} onChange={update} takenColors={takenColors} namePlaceholder={t('online.namePlaceholder')} />
    </Section>
  )
}
