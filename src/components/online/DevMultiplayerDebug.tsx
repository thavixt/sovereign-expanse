import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDevOnline } from '../../multiplayer/devOnline'
import { useNetLog, type NetLogEntry } from '../../multiplayer/netLog'
import { formatRoomCode } from '../../multiplayer/roomCode'
import Button from '../ui/Button'
import clsx from 'clsx'

/**
 * Development tool (VITE_MULTIPLAYER_DEBUG): the online session's message inspector
 * (docs/MULTIPLAYER.md), from Birdhouse. Every message the connection sends or receives, newest first,
 * with its whole payload a click away; frames without commands are only counted, desyncs stand out.
 */

const short = (id: string) => id.slice(0, 6)

export default function DevMultiplayerDebug() {
  const { t } = useTranslation()
  const entries = useNetLog((s) => s.entries)
  const clearLog = useNetLog((s) => s.clear)
  const role = useDevOnline((s) => s.role)
  const roomCode = useDevOnline((s) => s.roomCode)
  const counts = useDevOnline((s) => s.counts)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // Only while hosting or joined (or with a record left from a session that ended).
  if (!role && entries.length === 0) return null

  const query = filter.trim().toLowerCase()
  const shown = query ? entries.filter((e) => describe(e).toLowerCase().includes(query)) : entries

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-16 left-2 z-60 rounded-md bg-fuchsia-700 px-2 py-1 text-xs font-bold text-white opacity-70 shadow hover:opacity-100"
        title={t('dev.net.title')}
      >
        📡 {t('dev.net.open')} · {entries.length}
      </Button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={t('dev.net.title')} className="fixed inset-0 z-60 overflow-y-auto bg-slate-950/85 p-2 sm:p-4">
          <div className="mx-auto flex max-w-4xl flex-col gap-3 text-sm text-slate-200">
            <header className="sticky top-0 z-10 flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 shadow">
              <h2 className="font-bold">📡 {t('dev.net.title')}</h2>
              {role && roomCode && (
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-200">
                  {t(role === 'host' ? 'dev.net.roleHost' : 'dev.net.roleGuest')} · <code className="font-mono">{formatRoomCode(roomCode)}</code>
                </span>
              )}
              <Button autoFocus onClick={() => setOpen(false)} className={BUTTON}>
                {t('dev.net.close')}
              </Button>
            </header>

            <section className="rounded-lg bg-slate-900 px-3 py-2">
              <h3 className="mb-1 font-semibold">{t('dev.net.byTag')}</h3>
              <table className="w-full font-mono text-xs">
                <thead className="text-slate-400">
                  <tr>
                    <th className="text-left">{t('dev.net.tag')}</th>
                    <th className="text-right">{t('dev.net.sent')}</th>
                    <th className="text-right">{t('dev.net.received')}</th>
                    <th className="text-right">{t('dev.net.bytes')}</th>
                    <th className="text-right">{t('dev.net.biggest')}</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(counts).map(([tag, c]) => (
                    <tr key={tag}>
                      <td>{tag}</td>
                      <td className="text-right">{c.sent}</td>
                      <td className="text-right">{c.received}</td>
                      <td className="text-right">{c.bytes.toLocaleString()}</td>
                      <td className="text-right">{c.max.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-xs text-slate-400">{t('dev.net.framesNote')}</p>
            </section>

            <section className="flex flex-col gap-2 rounded-lg bg-slate-900 px-3 py-2">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold">{t('dev.net.messages', { count: entries.length })}</h3>
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={t('dev.net.filter')}
                  className="ml-auto w-40 rounded border border-slate-600 bg-slate-950 px-2 py-1 text-xs"
                />
                <Button onClick={clearLog} className={BUTTON}>
                  {t('dev.net.clear')}
                </Button>
              </div>
              {shown.length === 0 ? (
                <p className="text-slate-400">{t('dev.net.empty')}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-slate-800 font-mono text-xs">
                  {shown.map((entry) => (
                    <li key={entry.id}>
                      <Button
                        onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
                        className={clsx('flex w-full gap-2 py-1 text-left hover:bg-slate-800', isDesync(entry) ? 'text-red-400' : KIND_COLOR[entry.kind])}
                      >
                        <span className="text-slate-500">{new Date(entry.time).toLocaleTimeString()}</span>
                        <span className="flex-1 truncate">{describe(entry)}</span>
                        {entry.bytes > 0 && <span className="text-slate-500">{entry.bytes} B</span>}
                      </Button>
                      {expanded === entry.id && <Payload entry={entry} />}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  )
}

function Payload({ entry }: { entry: NetLogEntry }) {
  const { t } = useTranslation()
  const json = JSON.stringify(entry, null, 2)
  return (
    <div className="relative mb-2 rounded bg-slate-950 p-2 text-slate-200">
      <Button onClick={() => void navigator.clipboard.writeText(json)} className={clsx('absolute top-1 right-1', BUTTON)}>
        {t('dev.net.copy')}
      </Button>
      <pre className="max-h-96 overflow-auto whitespace-pre">{json}</pre>
    </div>
  )
}

const tagData = (entry: NetLogEntry) => (entry.kind === 'sent' || entry.kind === 'received' ? (entry.data as Record<string, unknown> | null) : null)

const isDesync = (entry: NetLogEntry) => {
  const data = tagData(entry)
  return data?.t === 'snapshot' && data.reason === 'desync'
}

/** One-line summary of a log entry (also what the filter searches). Dev text, not translated. */
function describe(entry: NetLogEntry): string {
  switch (entry.kind) {
    case 'sent':
      return `→ ${entry.to ? short(entry.to) : 'all'} · ${tagOf(entry.data)}`
    case 'received':
      return `← ${short(entry.from)} · ${tagOf(entry.data)}`
    case 'peerJoin':
      return `+ peer ${short(entry.peerId)} (user ${short(entry.userId)})`
    case 'peerLeave':
      return `− peer ${short(entry.peerId)} (user ${short(entry.userId)})`
    case 'error':
      return `! ${entry.message}`
  }
}

/** The message tag (`t`) and what matters about it: a frame's tick and commands, an order's type and tick, a hash. */
function tagOf(data: unknown): string {
  if (typeof data !== 'object' || data === null || !('t' in data)) return typeof data
  const msg = data as { t: unknown; tick?: unknown; at?: unknown; commands?: { command: { type: string } }[]; command?: { type?: unknown }; hash?: unknown; reason?: unknown }
  let tag = String(msg.t)
  if (msg.commands) tag += ` ${String(msg.tick)} · ${msg.commands.map((c) => c.command.type).join(', ')}`
  if (msg.command?.type) tag += ` ${String(msg.command.type)} @${String(msg.at)}`
  if (typeof msg.hash === 'string') tag += ` ${String(msg.tick)} ${msg.hash}`
  if (typeof msg.reason === 'string') tag += ` (${msg.reason})`
  return tag
}

const KIND_COLOR: Record<NetLogEntry['kind'], string> = {
  sent: 'text-sky-300',
  received: 'text-emerald-300',
  peerJoin: 'text-slate-400',
  peerLeave: 'text-slate-400',
  error: 'text-red-400',
}

const BUTTON = 'rounded-md bg-slate-700 px-2 py-1 text-xs font-semibold hover:bg-slate-600 disabled:cursor-default disabled:opacity-50'
