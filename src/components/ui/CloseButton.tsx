import Kbd from './Kbd'
import Button from './Button'

/** A panel's or dialog's ✕, with the key that closes it too (Space, as a rule). Padded out (and pulled back
 * with a negative margin) so a finger hits it as easily as a mouse, without it looking any bigger. */
export default function CloseButton({ onClick, label, shortcut = 'Space' }: { onClick: () => void; label: string; shortcut?: string }) {
  return (
    <Button onClick={onClick} aria-label={label} aria-keyshortcuts={shortcut} className="-m-2 flex items-center gap-1.5 p-2 text-slate-500 hover:text-white">
      <Kbd k={shortcut} />
      <span aria-hidden="true">✕</span>
    </Button>
  )
}
