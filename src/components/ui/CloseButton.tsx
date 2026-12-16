import Kbd from './Kbd'

/** A panel's or dialog's ✕, with the key that closes it too (Space, as a rule). */
export default function CloseButton({ onClick, label, shortcut = 'Space' }: { onClick: () => void; label: string; shortcut?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} aria-keyshortcuts={shortcut} className="flex items-center gap-1.5 text-slate-500 hover:text-white">
      <Kbd k={shortcut} />
      <span aria-hidden="true">✕</span>
    </button>
  )
}
