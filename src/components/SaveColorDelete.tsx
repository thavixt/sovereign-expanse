import { useTranslation } from 'react-i18next'
import { cssColor } from '../i18n/message'
import Button from './ui/Button'
import { cn } from './ui/cn'

/**
 * A saved game's colour on a start-screen card (if it has one), with the ✕ under it that deletes the save.
 * The first click arms it (`armed`, shown red; the card says to click again), the second deletes; leaving it
 * disarms. `label` / `confirm`: its name and the hint once armed, in place of deleting a save's.
 */
export default function SaveColorDelete({
  color,
  label,
  confirm,
  armed,
  onArmed,
  onDelete,
}: {
  color?: number
  label?: string
  confirm?: string
  armed: boolean
  onArmed: (armed: boolean) => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 flex-col items-center gap-1.5">
      {color !== undefined && <span className="size-3 rounded-full" style={{ backgroundColor: cssColor(color) }} />}
      <Button
        variant="ghost"
        tone="red"
        aria-label={label ?? t('start.deleteSave')}
        title={armed ? (confirm ?? t('start.deleteSaveConfirm')) : (label ?? t('start.deleteSave'))}
        className={cn('-m-2 rounded-md p-2 text-xs leading-none', armed && 'bg-red-500/20 text-red-300')}
        onBlur={() => onArmed(false)}
        onClick={() => (armed ? onDelete() : onArmed(true))}
      >
        <span aria-hidden="true">✕</span>
      </Button>
    </div>
  )
}
