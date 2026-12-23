// Shared by the new game dialogs (a solo game now, an online game's lobby next: docs/MULTIPLAYER.md).

/** A field's small uppercase heading. */
export const FIELD_LABEL = 'mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase'

/** A text field. */
export const TEXT_INPUT = 'w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none'

// The UI may use Math.random(); the simulation only sees the resulting seed string.
export const randomSeed = (): string =>
  Math.floor(Math.random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0')
