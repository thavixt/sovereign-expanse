import { describe, expect, it } from 'vitest'
import changelog from '../../CHANGELOG.md?raw'
import { parseChangelog } from '../changelog'

describe('parseChangelog', () => {
  it('reads days and their entries, skipping anything else', () => {
    const days = parseChangelog(
      '# Changelog\n\nIntro text.\n\n## 2026-12-25\n\n- New feature: Tilted map\n- Improvement: Faster: much faster\n- Fix: A bug\n- Something else\n\n## 2026-12-24\n\n- Fix: Another\n',
    )
    expect(days).toEqual([
      { date: '2026-12-25', entries: [{ kind: 'feature', text: 'Tilted map' }, { kind: 'improvement', text: 'Faster: much faster' }, { kind: 'fix', text: 'A bug' }] },
      { date: '2026-12-24', entries: [{ kind: 'fix', text: 'Another' }] },
    ])
  })

  it('reads the real CHANGELOG.md, newest day first', () => {
    const days = parseChangelog(changelog)
    expect(days.length).toBeGreaterThan(0)
    expect(days.every((day) => day.entries.length > 0)).toBe(true)
    expect([...days.map((d) => d.date)].sort().reverse()).toEqual(days.map((d) => d.date))
  })
})
