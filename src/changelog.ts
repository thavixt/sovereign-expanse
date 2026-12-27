// The changelog (CHANGELOG.md, written from the commit history by scripts/changelog.mjs in CI), read for the start screen's
// Changelog dialog: its days, newest first, each with its entries.

export type ChangeKind = 'feature' | 'improvement' | 'fix'

export interface ChangelogDay {
  /** The day, as YYYY-MM-DD. */
  date: string
  entries: { kind: ChangeKind; text: string }[]
}

/** How each kind is written in the file. */
const PREFIXES: Record<string, ChangeKind> = { 'New feature': 'feature', Improvement: 'improvement', Fix: 'fix' }

/** The days of a changelog in CHANGELOG.md's format (`## YYYY-MM-DD`, then `- Kind: text` lines); anything else is skipped. */
export function parseChangelog(markdown: string): ChangelogDay[] {
  const days: ChangelogDay[] = []
  for (const line of markdown.split(/\r?\n/)) {
    const day = /^## (\d{4}-\d{2}-\d{2})\s*$/.exec(line)
    if (day) {
      days.push({ date: day[1], entries: [] })
      continue
    }
    const entry = /^- ([^:]+): (.+)$/.exec(line)
    const kind = entry && PREFIXES[entry[1]]
    if (kind && days.length > 0) days[days.length - 1].entries.push({ kind, text: entry[2].trim() })
  }
  return days
}
