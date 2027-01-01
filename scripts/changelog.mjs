// Writes CHANGELOG.md from the git history, every commit back to the first: one list, an item per day with commits
// (newest first), and under each day its new features, improvements and fixes, each as a list of its own (only the kinds
// that day had). Commits follow Conventional Commits: `feat: …` is a new feature, `perf`, `refactor`, `tune` and
// `balance` an improvement, and `fix: …` a fix; the rest (docs, chore, tests) and reverts are left out. If the file
// changed, it is committed on its own as "docs: changelog" (a docs commit, so it never adds an entry itself); if not,
// nothing happens. With `--no-commit` it only writes the file (to look at it).
//
// Run by GitHub Actions after each push to master (.github/workflows/changelog.yml), not by hand: it is on purpose no
// npm script, so a local changelog commit never clashes with CI's. The start screen's Changelog dialog reads the file
// (src/changelog.ts).

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const KINDS = { feat: 'feature', perf: 'improvement', refactor: 'improvement', tune: 'improvement', balance: 'improvement', fix: 'fix' }
/** Each kind's heading under a day, in the order they are listed. */
const GROUPS = [
  ['feature', 'New features'],
  ['improvement', 'Improvements'],
  ['fix', 'Fixes'],
]
const commit = !process.argv.includes('--no-commit')

// One line per commit: its day and subject (a unit separator between, since subjects may hold anything else).
const log = execFileSync('git', ['log', '--date=short', '--format=%ad%x1f%s'], { encoding: 'utf8' })

/** Each day's entries by kind, newest first. @type {Map<string, Record<string, string[]>>} */
const days = new Map()
let count = 0
for (const line of log.split('\n')) {
  if (!line) continue
  const [day, subject] = line.split('\x1f')
  // `type(scope)!: description`
  const match = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(subject)
  const kind = match && KINDS[match[1].toLowerCase()]
  if (!kind) continue
  const text = match[2].trim().replace(/\.$/, '')
  if (!days.has(day)) days.set(day, { feature: [], improvement: [], fix: [] })
  days.get(day)[kind].push(`${text.charAt(0).toUpperCase()}${text.slice(1)}`)
  count++
}

// A day: its date, then each kind it had, with its entries under it.
const items = [...days].map(([day, byKind]) => {
  const groups = GROUPS.filter(([kind]) => byKind[kind].length > 0).map(([kind, heading]) => [`  - ${heading}`, ...byKind[kind].map((entry) => `    - ${entry}`)].join('\n'))
  return [`- **${day}**`, ...groups].join('\n')
})

const header = `# Changelog

What changed in Sovereign Expanse, day by day, newest first: each day's new features, improvements and fixes. Made from
the commit history after each push to master (\`scripts/changelog.mjs\`, run by \`.github/workflows/changelog.yml\`).
`
const file = join(process.cwd(), 'CHANGELOG.md')
writeFileSync(file, `${header}\n${items.join('\n')}\n`)

if (!commit) {
  console.log(`Wrote CHANGELOG.md (not committed): ${count} entries over ${days.size} days`)
} else {
  // Commit it if it differs from the last commit's (or is new), alone: anything else staged stays staged.
  const changed = execFileSync('git', ['status', '--porcelain', '--', 'CHANGELOG.md'], { encoding: 'utf8' }).trim() !== ''
  if (!changed) {
    console.log('No changes, exiting')
  } else {
    execFileSync('git', ['add', '--', 'CHANGELOG.md'])
    execFileSync('git', ['commit', '--quiet', '-m', 'docs: changelog', '--', 'CHANGELOG.md'], { stdio: 'inherit' })
    console.log(`Committed CHANGELOG.md (docs: changelog): ${count} entries over ${days.size} days`)
  }
}
