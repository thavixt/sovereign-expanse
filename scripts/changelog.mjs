// Writes CHANGELOG.md from the git history, every commit back to the first, grouped by day (newest first). Commits
// follow Conventional Commits: `feat: …` becomes "New feature: …", `perf`, `refactor` and `tune` "Improvement: …", and
// `fix: …` "Fix: …"; the rest (docs, chore, tests) and reverts are left out. If the file changed, it is committed on its
// own as "docs: changelog" (a docs commit, so it never adds an entry itself); if not, nothing happens.
//
// Run by GitHub Actions after each push to master (.github/workflows/changelog.yml), not by hand: it is on purpose no
// npm script, so a local changelog commit never clashes with CI's. The start screen's Changelog dialog reads the file (src/changelog.ts).

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const KINDS = { feat: 'New feature', perf: 'Improvement', refactor: 'Improvement', tune: 'Improvement', fix: 'Fix' }
/** The order of entries within a day. */
const ORDER = ['New feature', 'Improvement', 'Fix']

// One line per commit: its day and subject (a unit separator between, since subjects may hold anything else).
const log = execFileSync('git', ['log', '--date=short', '--format=%ad%x1f%s'], { encoding: 'utf8' })

/** @type {Map<string, string[]>} */
const days = new Map()
for (const line of log.split('\n')) {
  if (!line) continue
  const [day, subject] = line.split('\x1f')
  // `type(scope)!: description`
  const match = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(subject)
  const kind = match && KINDS[match[1].toLowerCase()]
  if (!kind) continue
  const text = match[2].trim().replace(/\.$/, '')
  const entry = `- ${kind}: ${text.charAt(0).toUpperCase()}${text.slice(1)}`
  if (!days.has(day)) days.set(day, [])
  days.get(day).push(entry)
}

const sections = [...days].map(([day, entries]) => {
  // New features first, then improvements, then fixes; each in the order they were made, newest first.
  const sorted = ORDER.flatMap((kind) => entries.filter((e) => e.startsWith(`- ${kind}:`)))
  return `## ${day}\n\n${sorted.join('\n')}\n`
})

const header = `# Changelog

What changed in Sovereign Expanse, day by day, newest first. Made from the commit history after each push to master
(\`scripts/changelog.mjs\`, run by \`.github/workflows/changelog.yml\`): new features, improvements and fixes.
`
const file = join(process.cwd(), 'CHANGELOG.md')
writeFileSync(file, [header, ...sections].join('\n'))

// Commit it if it differs from the last commit's (or is new), alone: anything else staged stays staged.
const changed = execFileSync('git', ['status', '--porcelain', '--', 'CHANGELOG.md'], { encoding: 'utf8' }).trim() !== ''
if (!changed) {
  console.log('No changes, exiting')
} else {
  execFileSync('git', ['add', '--', 'CHANGELOG.md'])
  execFileSync('git', ['commit', '--quiet', '-m', 'docs: changelog', '--', 'CHANGELOG.md'], { stdio: 'inherit' })
  console.log(`Committed CHANGELOG.md (docs: changelog): ${[...days.values()].flat().length} entries over ${days.size} days`)
}
