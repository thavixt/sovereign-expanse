import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNetStore } from '../../multiplayer/netStore'
import { ONLINE_SPEEDS, type OnlineSpeed } from '../../multiplayer/protocol'
import { parseRoomCode } from '../../multiplayer/roomCode'
import { loadStartOptions, saveStartOptions, type StartOptions } from '../../persistence'
import { useGameStore } from '../../store/gameStore'
import { isTyping } from '../keys'
import EmpireFields from '../newGame/EmpireFields'
import { FIELD_LABEL, randomSeed, TEXT_INPUT } from '../newGame/fields'
import GalaxyFields from '../newGame/GalaxyFields'
import Button from '../ui/Button'
import CloseButton from '../ui/CloseButton'
import SegmentedControl from '../ui/SegmentedControl'
import clsx from 'clsx'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="border-b border-slate-800 pb-1 text-sm font-semibold text-sky-300">{title}</h3>
      {children}
    </section>
  )
}

/**
 * Play online: the player's empire (as in Start new game, and remembered with it), then joining a room by
 * its code or link, or hosting one with the galaxy and the speed (the lobby can still change them).
 * Opened from an invite link, its code is filled in. Space closes it.
 */
export default function PlayOnlineDialog({ onClose, initialCode = '' }: { onClose: () => void; initialCode?: string }) {
  const { t } = useTranslation()
  const [options, setOptions] = useState(loadStartOptions)
  const change = (changes: Partial<StartOptions>) => {
    const next = { ...options, ...changes }
    setOptions(next)
    saveStartOptions(next)
  }
  const [seed, setSeed] = useState(randomSeed)
  const [speed, setSpeed] = useState<OnlineSpeed>(1)
  const [code, setCode] = useState(initialCode)
  const [badCode, setBadCode] = useState(false)
  const choice = { name: options.empireName.trim(), color: options.empireColor, species: options.species }
  const fallbackName = (seat: number) => t('online.playerN', { n: seat + 1 })

  const join = () => {
    const room = parseRoomCode(code)
    if (!room) return setBadCode(true)
    void useNetStore.getState().join(room, { ...choice, name: choice.name || fallbackName(1) })
    onClose()
  }
  const host = () => {
    const { galaxySize, randomEvents, diplomacy, megaprojects } = options
    void useNetStore.getState().host({ ...choice, name: choice.name || fallbackName(0) }, { galaxySize, randomEvents, diplomacy, megaprojects, seed: seed.trim(), speed }, fallbackName)
    onClose()
  }
  const paste = async () => {
    try {
      setCode(await navigator.clipboard.readText())
      setBadCode(false)
    } catch {
      // No clipboard access: typing it works too.
    }
  }

  // Space closes it (not while typing, nor under the menu).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isTyping(e) || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const joinSection = (
    <Section title={t('online.joinTitle')}>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          join()
        }}
      >
        <label htmlFor="room-code" className="sr-only">
          {t('online.code')}
        </label>
        <input
          id="room-code"
          value={code}
          autoFocus={!!initialCode}
          onChange={(e) => {
            setCode(e.target.value)
            setBadCode(false)
          }}
          placeholder={t('online.codePlaceholder')}
          className={clsx('min-w-0 flex-1 font-mono', TEXT_INPUT)}
        />
        <Button onClick={() => void paste()} className="rounded-lg border border-slate-600 px-3 text-sm text-slate-300 hover:border-slate-400 hover:text-white">
          {t('online.paste')}
        </Button>
        <Button type="submit" disabled={!code.trim()} className="rounded-lg bg-sky-500 px-4 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40">
          {t('online.join')}
        </Button>
      </form>
      {badCode && <p className="text-sm text-red-300">{t('online.badCode')}</p>}
    </Section>
  )

  const hostSection = (
    <Section title={t('online.hostTitle')}>
      <p className="text-xs text-slate-400">{t('online.hostHint')}</p>
      <GalaxyFields
        value={options}
        onChange={change}
        seed={seed}
        onSeedChange={setSeed}
        extra={
          <div>
            <span className={FIELD_LABEL}>{t('online.speed')}</span>
            <SegmentedControl value={speed} options={ONLINE_SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} onChange={setSpeed} />
            <p className="mt-1 text-xs text-slate-400">{t('online.speedHint')}</p>
          </div>
        }
      />
    </Section>
  )

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 pad-safe-0 sm:pad-safe-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-online-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[92dvh] sm:max-w-lg sm:rounded-2xl sm:border md:max-w-4xl"
      >
        <header className="flex items-center gap-3 border-b border-slate-700/70 px-5 py-4">
          <h2 id="play-online-title" className="flex-1 text-xl font-semibold text-sky-300">
            🌐 {t('online.title')}
          </h2>
          <CloseButton onClick={onClose} label={t('online.close')} />
        </header>
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
          <Section title={t('start.yourEmpire')}>
            <EmpireFields value={options} onChange={change} namePlaceholder={t('online.namePlaceholder')} />
          </Section>
          {joinSection}
          {hostSection}
        </div>
        {/* Hosting, the dialog's main action, stays in sight (joining is beside its code box). */}
        <footer className="flex justify-end border-t border-slate-700/70 px-5 py-3">
          <Button onClick={host} className="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-sky-500 px-6 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 max-sm:flex-1">
            🌐 {t('online.host')}
          </Button>
        </footer>
      </div>
    </div>
  )
}
