import { useTranslation } from 'react-i18next'
import { useGameStore } from '../store/gameStore'
import Kbd from './ui/Kbd'
import Button from './ui/Button'

/** Turns all sound off or on (also the M key in a game). */
/** `shortcut`: show the M key (in a game, where it works), on wide screens only with `wide`. */
export default function MuteButton({ className = '', shortcut }: { className?: string; shortcut?: 'always' | 'wide' }) {
  const { t } = useTranslation()
  const muted = useGameStore((s) => s.settings.muted)
  const { updateSettings } = useGameStore.getState()
  const label = muted ? t('sound.unmute') : t('sound.mute')
  return (
    <Button
      onClick={() => updateSettings({ muted: !muted })}
      aria-label={label}
      aria-pressed={muted}
      title={label}
      aria-keyshortcuts={shortcut !== undefined ? 'M' : undefined}
      data-sound={muted ? 'toggleOn' : 'none'}
      className={className}
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" />
        {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
      </svg>
      {shortcut !== undefined && <Kbd k="M" wideOnly={shortcut === 'wide'} />}
    </Button>
  )
}
