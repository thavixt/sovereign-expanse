import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import changelog from '../../CHANGELOG.md?raw'
import { parseChangelog, type ChangeKind } from '../changelog'
import { useGameStore } from '../store/gameStore'
import CloseButton from './ui/CloseButton'
import { cn } from './ui/cn'

const DAYS = parseChangelog(changelog)

/** A day's groups, in the file's order, each heading in its colour. */
const GROUPS: readonly ChangeKind[] = ['feature', 'improvement', 'fix']
const GROUP_STYLE: Record<ChangeKind, string> = { feature: 'text-emerald-300', improvement: 'text-sky-300', fix: 'text-amber-300' }

/**
 * The changelog (CHANGELOG.md), opened from the start screen, laid out as the file is: every day, newest first, and under
 * it its new features, improvements and fixes, each group (only those the day had) with its list, in a scrolling list.
 */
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
              <h3 className="sticky -top-4 z-10 -mx-5 bg-slate-900/95 px-5 py-1.5 text-sm font-semibold text-slate-300 tabular-nums border-b border-slate-600">
                {new Date(`${day.date}T12:00:00`).toLocaleDateString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric' })}
              </h3>
              <div className="mt-1 space-y-2.5">
                {GROUPS.filter((kind) => day.entries.some((entry) => entry.kind === kind)).map((kind) => (
                  <div key={kind}>
                    <h4 className={cn('text-xs font-semibold tracking-wider uppercase', GROUP_STYLE[kind])}>{t(`changelog.group.${kind}`)}</h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-300 marker:text-slate-600">
                      {day.entries
                        .filter((entry) => entry.kind === kind)
                        .map((entry, i) => (
                          <li key={i}>{entry.text}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
