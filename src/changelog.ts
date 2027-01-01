// The changelog (CHANGELOG.md, written from the commit history by scripts/changelog.mjs in CI), read for the start screen's
// Changelog dialog: its days, newest first, each with its entries.

export type ChangeKind = 'feature' | 'improvement' | 'fix'

export interface ChangelogDay {
  /** The day, as YYYY-MM-DD. */
  date: string
  entries: { kind: ChangeKind; text: string }[]
}

/** How each kind is written in the file: a day's sublist heading, or (the older layout) an entry's prefix. */
const KINDS: Record<string, ChangeKind> = {
  'New features': 'feature',
  Improvements: 'improvement',
  Fixes: 'fix',
  'New feature': 'feature',
  Improvement: 'improvement',
  Fix: 'fix',
}

/**
 * The days of a changelog in CHANGELOG.md's format: a list item per day (`- **YYYY-MM-DD**`), under it a sublist per kind
 * (`  - New features`) holding its entries (`    - text`). The older layout (`## YYYY-MM-DD`, then `- Kind: text` lines)
 * is read too. Anything else is skipped.
 */
export function parseChangelog(markdown: string): ChangelogDay[] {
  const days: ChangelogDay[] = []
  let kind: ChangeKind | null = null
  for (const line of markdown.split(/\r?\n/)) {
    const day = /^(?:## |- \*\*)(\d{4}-\d{2}-\d{2})(?:\*\*)?\s*$/.exec(line)
    if (day) {
      days.push({ date: day[1], entries: [] })
      kind = null
      continue
    }
    const current = days[days.length - 1]
    if (!current) continue
    const group = /^ {2}- (.+?)\s*$/.exec(line)
    if (group && KINDS[group[1]]) {
      kind = KINDS[group[1]]
      continue
    }
    const grouped = /^ {4}- (.+)$/.exec(line)
    if (grouped && kind) {
      current.entries.push({ kind, text: grouped[1].trim() })
      continue
    }
    const prefixed = /^- ([^:]+): (.+)$/.exec(line)
    const old = prefixed && KINDS[prefixed[1]]
    if (old) current.entries.push({ kind: old, text: prefixed[2].trim() })
  }
  return days
}
