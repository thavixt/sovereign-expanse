// The Campaign tab of the dev gallery (scripts/dev-gallery.mjs): every campaign's missions in
// playing order, with the plan for each (read from docs/CAMPAIGN.md, so the tab follows the plan),
// and for the missions built, their goals, hints, story texts and setup (from the game's own data
// and en-us.json). A badge marks each mission: ready (built, every text there), WIP (built, some
// text missing) or missing (not built yet). Each mission folds open on a click (closed at first);
// which are open is kept in localStorage (OPEN_KEY).

// oxlint-disable-next-line typescript/triple-slash-reference -- an ambient declaration (raw.d.ts) can't be imported
/// <reference path="./raw.d.ts" />
import plan from '../../docs/CAMPAIGN.md?raw'
import { CAMPAIGN_IDS, CAMPAIGNS, MISSIONS, type Mission } from '../../src/game/campaign/missions'
import { SPECIES_ICON } from '../../src/components/icons'
import en from '../../src/i18n/en-us.json'

type Status = 'ready' | 'wip' | 'missing'

/** Where the open missions (by id) are kept between visits. */
const OPEN_KEY = 'sovereign-expanse.devGallery.openMissions'
function loadOpen(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]')
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}
function saveOpen(open: Set<string>) {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify([...open]))
  } catch {
    // Storage full or blocked: the missions just start closed next time.
  }
}
const BADGE: Record<Status, string> = { ready: 'ready', wip: 'WIP', missing: 'missing' }

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** The plan's Markdown, inline only: **bold**, *italics* and `code`. */
const inline = (text: string) =>
  escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
const norm = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '')

/** What the plan says of each mission (by its English name): its playing time and its text. */
function planned(): Map<string, { time: string; text: string }> {
  const out = new Map<string, { time: string; text: string }>()
  const lines = plan.split('\n')
  const start = lines.findIndex((l) => l.startsWith('## The missions'))
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## ') && !l.startsWith('## The missions'))
  let current: { name: string; time: string; text: string[] } | null = null
  const flush = () => {
    if (current) out.set(norm(current.name), { time: current.time, text: current.text.join(' ') })
    current = null
  }
  for (const line of lines.slice(start, end)) {
    const item = line.match(/^\d\. \*\*(.+?)\*\* \((.+?)\)\.\s*(.*)$/)
    if (item) {
      flush()
      current = { name: item[1], time: item[2], text: [item[3]] }
    } else if (current && line.startsWith('   ') && line.trim()) current.text.push(line.trim())
    else flush()
  }
  flush()
  // The finale has a section of its own: its acts go with the last mission.
  const finale = lines.findIndex((l) => l.startsWith('### The finale'))
  if (finale >= 0) {
    const acts = lines.slice(finale + 1).findIndex((l) => l.startsWith('#'))
    const body = lines
      .slice(finale + 1, acts >= 0 ? finale + 1 + acts : undefined)
      .join('\n')
      .trim()
    const last = out.get('thequieting')
    // (Its line in the list only points down to it: "See below.")
    if (last) out.set('thequieting', { ...last, text: last.text.replace(/^See below\.\s*/, '') ? `${last.text.replace(/^See below\.\s*/, '')}\n\n${body}` : body })
  }
  return out
}

type Dict = { [key: string]: string | Dict }
/** A text from en-us.json by its dotted key, or undefined. */
function text(key: string): string | undefined {
  let node: string | Dict | undefined = en as Dict
  for (const part of key.split('.')) node = typeof node === 'object' ? node[part] : undefined
  return typeof node === 'string' ? node : undefined
}

/** The text keys a built mission needs, and which are missing. */
function missingTexts(mission: Mission): string[] {
  const keys = [
    `campaign.missions.${mission.id}`,
    `campaign.${mission.id}.summary`,
    `campaign.${mission.id}.empire`,
    `campaign.${mission.id}.rival`,
    `campaign.${mission.id}.story.briefing`,
    ...(mission.choice ? [`campaign.${mission.id}.story.choice`, ...mission.choice.flatMap((c) => [`campaign.${mission.id}.choice.${c}`, `campaign.${mission.id}.story.debriefing_${c}`])] : [`campaign.${mission.id}.story.debriefing`]),
    `campaign.speaker.${mission.speaker}`,
    // The campaign's first mission opens with its prologue.
    ...(CAMPAIGNS[mission.campaign].missions[0] === mission.id ? [`campaign.prologue.${mission.campaign}`] : []),
    // …and its last closes with the epilogue.
    ...(CAMPAIGNS[mission.campaign].missions.at(-1) === mission.id ? [`campaign.epilogue.${mission.campaign}`] : []),
    ...mission.goals.flatMap((g) => [`campaign.${mission.id}.goal.${g.id}`, `campaign.${mission.id}.hint.${g.id}`]),
    ...(mission.beats ?? []).map((beat) => `campaign.${mission.id}.story.${beat}`),
    ...(mission.fail ? [`campaign.${mission.id}.fail`] : []),
  ]
  return keys.filter((key) => text(key) === undefined)
}

const statusOf = (id: string): Status => {
  const mission = MISSIONS[id]
  if (!mission) return 'missing'
  return missingTexts(mission).length === 0 ? 'ready' : 'wip'
}

/** A Markdown list's items, each with the lines it wraps onto. */
const listItems = (list: string): string[] =>
  list.split('\n').reduce<string[]>((items, line) => {
    if (line.trim().startsWith('- ')) items.push(line.trim().slice(2))
    else if (items.length > 0) items[items.length - 1] += ` ${line.trim()}`
    return items
  }, [])

const paragraphs = (body: string) =>
  body
    .split('\n\n')
    .map((p) => (p.trim().startsWith('- ') ? `<ul>${listItems(p).map((item) => `<li>${inline(item)}</li>`).join('')}</ul>` : `<p>${inline(p)}</p>`))
    .join('')

function builtDetails(mission: Mission): string {
  const goals = mission.goals
    .map((g) => {
      const how = g.signal ? `signal: <code>${g.signal}</code>` : 'when its check holds'
      return `<li><b>${escape(text(`campaign.${mission.id}.goal.${g.id}`) ?? g.id)}</b> <small>(${how}${g.hint ? `, rings <code>${g.hint}</code>` : ''})</small><br><span class="hint">${escape(text(`campaign.${mission.id}.hint.${g.id}`) ?? '—')}</span></li>`
    })
    .join('')
  const story = (beat: string) => paragraphs(text(`campaign.${mission.id}.story.${beat}`) ?? '—')
  const missing = missingTexts(mission)
  return `
    <div class="cols">
      <div>
        <h4>Objectives</h4><ol class="goals">${goals}</ol>
        <h4>Setup</h4>
        <p><code>${mission.seed}</code> · ${mission.galaxySize} galaxy · ${mission.rivals} rival(s) · speaker: ${escape(text(`campaign.speaker.${mission.speaker}`) ?? mission.speaker)}<br>
        Locked: ${mission.locks.map((l) => `<code>${l}</code>`).join(' ') || 'nothing'}</p>
        ${missing.length > 0 ? `<p class="bad">Missing texts: ${missing.map((k) => `<code>${k}</code>`).join(' ')}</p>` : ''}
      </div>
      <div>
        <h4>Briefing</h4><div class="story">${story('briefing')}</div>
        ${(mission.beats ?? []).map((beat) => `<h4>Interlude: <code>${beat}</code></h4><div class="story">${story(beat)}</div>`).join('')}
        ${mission.choice
          ? `<h4>Choice</h4><div class="story">${story('choice')}</div>${mission.choice.map((c) => `<h4>Debriefing: ${escape(text(`campaign.${mission.id}.choice.${c}`) ?? c)}</h4><div class="story">${story(`debriefing_${c}`)}</div>`).join('')}`
          : `<h4>Debriefing</h4><div class="story">${story('debriefing')}</div>`}
      </div>
    </div>`
}

/** Fills the tab: a count of each status, then every campaign\'s missions. */
export function mountCampaign(bar: HTMLElement, root: HTMLElement) {
  const plans = planned()
  const open = loadOpen()
  const all = CAMPAIGN_IDS.flatMap((id) => CAMPAIGNS[id].missions)
  const count = (s: Status) => all.filter((id) => statusOf(id) === s).length
  bar.innerHTML = (['ready', 'wip', 'missing'] as const).map((s) => `<span class="badge ${s}">${BADGE[s]}</span> ${count(s)}`).join(' &nbsp; ')
  root.innerHTML = CAMPAIGN_IDS.map((campaign, ci) => {
    const { species, missions } = CAMPAIGNS[campaign]
    const cards = missions
      .map((id, mi) => {
        const status = statusOf(id)
        const name = text(`campaign.missions.${id}`) ?? id
        const p = plans.get(norm(name))
        return `
        <details class="mission ${status}" data-mission="${id}"${open.has(id) ? ' open' : ''}>
          <summary><h3><span class="badge ${status}">${BADGE[status]}</span> ${mi + 1}. ${escape(name)} <small>${p ? escape(p.time) : ''} · <code>${id}</code></small></h3></summary>
          <div class="plan">${p ? paragraphs(p.text) : '<p class="bad">Not in docs/CAMPAIGN.md.</p>'}</div>
          ${MISSIONS[id] ? builtDetails(MISSIONS[id]) : ''}
        </details>`
      })
      .join('')
    return `
      <section>
        <h2>${SPECIES_ICON[species]} ${ci + 1}. ${escape(text(`campaign.names.${campaign}`) ?? campaign)} <small>${escape(text(`species.name.${species}`) ?? species)}</small></h2>
        <p class="blurb">${escape(text(`campaign.blurbs.${campaign}`) ?? '')}</p>
        <details class="mission prologue" data-mission="intro:${campaign}"${open.has(`intro:${campaign}`) ? ' open' : ''}>
          <summary><h3>Prologue <small>shown before the first mission</small></h3></summary>
          <div class="story narrator">${paragraphs(text(`campaign.prologue.${campaign}`) ?? '—')}</div>
        </details>
        ${cards}
        <details class="mission prologue" data-mission="outro:${campaign}"${open.has(`outro:${campaign}`) ? ' open' : ''}>
          <summary><h3>Epilogue <small>shown after the last mission’s debriefing</small></h3></summary>
          <div class="story narrator">${paragraphs(text(`campaign.epilogue.${campaign}`) ?? '—')}</div>
        </details>
      </section>`
  }).join('')
  for (const details of root.querySelectorAll<HTMLDetailsElement>('details[data-mission]')) {
    details.addEventListener('toggle', () => {
      const id = details.dataset.mission!
      if (details.open) open.add(id)
      else open.delete(id)
      saveOpen(open)
    })
  }
}
