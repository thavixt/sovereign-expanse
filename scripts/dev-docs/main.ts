// The dev gallery page (bundled by scripts/dev-pages.mjs): tabs for the docs, the campaign, its
// cinematics, the effects, the ships, the fleets (their map icons), a space battle, the ground battles' battlefield, the species, the research tree and the sounds. The tab shown is kept in the address
// (#docs, #campaign, #cinematics, #effects, #ships, #fleets, #space, #ground, #species, #research, #sounds; a tab may add more after a
// slash, as #docs/readme does), so a reload after a change stays on it.
import { mountShips } from './ships'
import { mountFleets } from './fleets'
import { mountGround } from './ground'
import { mountSpaceBattle } from './spaceBattle'
import { mountSounds } from './sounds'
import { mountSpecies } from './species'
import { mountResearch } from './research'
import { mountEffects } from './effects'
import { mountCampaign } from './campaign'
import { mountCinematics } from './cinematics'
import { mountDocs } from './docs'

const TABS = [
  { id: 'docs', title: 'Docs / design', mount: mountDocs },
  { id: 'campaign', title: 'Campaign', mount: mountCampaign },
  { id: 'cinematics', title: 'Cinematics', mount: mountCinematics },
  { id: 'effects', title: 'Effects', mount: mountEffects },
  { id: 'research', title: 'Research', mount: mountResearch },
  { id: 'ships', title: 'Ships', mount: mountShips },
  { id: 'fleets', title: 'Fleets', mount: mountFleets },
  { id: 'space', title: 'Space battle', mount: mountSpaceBattle },
  { id: 'ground', title: 'Ground', mount: mountGround },
  { id: 'species', title: 'Species', mount: mountSpecies },
  { id: 'sounds', title: 'Sounds and music', mount: mountSounds },
] as const

const nav = document.getElementById('tabs')!
for (const tab of TABS) {
  const panel = document.getElementById(tab.id)!
  tab.mount(panel.querySelector<HTMLElement>('.controls')!, panel.querySelector<HTMLElement>('.gallery')!)
  const link = document.createElement('a')
  link.href = `#${tab.id}`
  link.textContent = tab.title
  nav.append(link)
}

function show() {
  const current = TABS.find((t) => `#${t.id}` === location.hash.split('/')[0])?.id ?? TABS[0].id
  for (const tab of TABS) document.getElementById(tab.id)!.hidden = tab.id !== current
  for (const link of nav.querySelectorAll('a')) link.classList.toggle('on', link.hash === `#${current}`)
}
window.addEventListener('hashchange', show)
show()
