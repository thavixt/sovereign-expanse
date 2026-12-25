import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import changelog from '../../CHANGELOG.md?raw'
import { parseChangelog, type ChangeKind } from '../changelog'
import { useGameStore } from '../store/gameStore'
import CloseButton from './ui/CloseButton'
import { cn } from './ui/cn'

const DAYS = parseChangelog(changelog)

const KIND_STYLE: Record<ChangeKind, string> = {
  feature: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  improvement: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
  fix: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
}

/** The changelog (CHANGELOG.md), opened from the start screen: every day's changes, newest first, in a scrolling list. */
export default function ChangelogDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Space closes it, as it does every panel (Esc opens the menu over it).
      if (e.code !== 'Space' || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 pad-safe-0 sm:pad-safe-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="changelog-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[85dvh] sm:max-w-2xl sm:rounded-2xl sm:border"
      >
        <header className="flex items-center gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            {/* The version beside the title (the build time in its tooltip). */}
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h2 id="changelog-title" className="text-xl font-semibold text-sky-300">
                {t('changelog.title')}
              </h2>
              <span
                className="text-xs text-slate-500 tabular-nums"
                title={`${t('start.version', { version: __APP_VERSION__ })} · ${t('start.builtAt', { date: new Date(__BUILD_TIME__).toLocaleString() })}`}
              >
                {t('start.version', { version: __APP_VERSION__ })}
              </span>
            </div>
            <p className="text-xs text-slate-400">{t('changelog.intro')}</p>
          </div>
          <CloseButton onClick={onClose} label={t('changelog.close')} />
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {DAYS.map((day) => (
            <section key={day.date}>
              <h3 className="sticky -top-4 z-10 -mx-5 bg-slate-900/95 px-5 py-1.5 text-sm font-semibold text-slate-300 tabular-nums">
                {new Date(`${day.date}T12:00:00`).toLocaleDateString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric' })}
              </h3>
              <ul className="mt-1 space-y-1.5">
                {day.entries.map((entry, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className={cn('mt-0.5 shrink-0 rounded-full border px-2 text-[11px] leading-4.5 whitespace-nowrap', KIND_STYLE[entry.kind])}>
                      {t(`changelog.kind.${entry.kind}`)}
                    </span>
                    <span className="text-slate-300">{entry.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
