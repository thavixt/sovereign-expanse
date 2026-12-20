// Shared by the screens' keyboard shortcuts.

/** The key went to a text field (or a select): it is typing, not a shortcut. */
export const isTyping = (e: KeyboardEvent) =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement

/** A plain press of a letter key (either case), not typed into a field nor held with Ctrl / Alt / Cmd. */
export const isLetter = (e: KeyboardEvent, letter: string) =>
  !isTyping(e) && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === letter.toLowerCase()
