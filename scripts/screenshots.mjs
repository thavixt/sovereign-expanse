// npm run shots: screenshots of the game's screens at desktop, tablet and phone sizes, for checking a
// layout without clicking through it by hand. Needs the dev server running (npm run dev), since it
// reaches situations through `window.__sovereignStore` (dev builds only). Each size gets a fresh
// browser profile, so the saved game and options in your own browser are never touched.
//
//   npm run shots                          every scene at every size, into screenshots/ (git-ignored), as JPEG
//   npm run shots -- --scene planet,map    only these scenes
//   npm run shots -- --size tablet         only sizes whose name contains this
//   npm run shots -- --url https://localhost:8345
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const SIZES = [
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
  { name: 'laptop-1366x768', width: 1366, height: 768 },
  { name: 'tablet-landscape-1180x820', width: 1180, height: 820, touch: true },
  { name: 'tablet-portrait-820x1180', width: 820, height: 1180, touch: true },
  { name: 'phone-390x844', width: 390, height: 844, touch: true, mobile: true },
]

/** A new custom game: small galaxy, two rivals, diplomacy and megaprojects on, a fixed seed. */
const newGame = () => {
  const store = window.__sovereignStore
  store.getState().updateSettings({ newColonyBuildMode: 'manual' })
  store.getState().newGame({
    seed: 'shots',
    galaxySize: 'small',
    rivals: 2,
    difficulty: 'normal',
    empireName: 'Test Dominion',
    empireColor: 0x38bdf8,
    diplomacy: true,
    megaprojects: true,
    species: 'concord',
  })
}

/** Each scene: what to do in the page (a function run there) before the shot. */
const SCENES = {
  start: null,
  map: () => {
    const store = window.__sovereignStore
    const s = store.getState()
    s.selectSystem(s.game.empires[s.game.playerId].homeSystemId)
  },
  planet: () => {
    const store = window.__sovereignStore
    const s = store.getState()
    const home = s.game.systems[s.game.empires[s.game.playerId].homeSystemId]
    s.openPlanet(home.planetIds[0])
  },
  research: () => window.__sovereignStore.getState().setResearchOpen(true),
  diplomacy: () => window.__sovereignStore.getState().setDiplomacyOpen(true),
  fleets: () => window.__sovereignStore.getState().setFleetListOpen(true),
  mission: () => {
    const store = window.__sovereignStore
    store.getState().startMission('hatching', 'normal', { empire: 'The Brood', rival: 'The Warden' })
    // Read past the prologue and briefing to the first goal.
    for (let i = 0; i < 4 && store.getState().game?.campaign?.story; i++) {
      store.getState().issue({ type: 'campaignContinue', empireId: store.getState().game.playerId })
    }
  },
  // The mission chip's goal card, open over the planet view.
  goal: async () => {
    const store = window.__sovereignStore
    store.getState().startMission('hatching', 'normal', { empire: 'The Brood', rival: 'The Warden' })
    for (let i = 0; i < 4 && store.getState().game?.campaign?.story; i++) {
      store.getState().issue({ type: 'campaignContinue', empireId: store.getState().game.playerId })
    }
    const s = store.getState()
    s.openPlanet(s.game.systems[s.game.empires[s.game.playerId].homeSystemId].planetIds[0])
    await new Promise((resolve) => setTimeout(resolve, 300))
    // The card opens by itself after the story (here read too fast for that): open it if it isn't.
    if (!document.querySelector('section[aria-live]')) document.querySelector('[data-mission-chip]')?.click()
  },
  // The colonies table, in a mission that starts with four colonies (The Last to Fall).
  overview: () => {
    const store = window.__sovereignStore
    store.getState().startMission('lastToFall', 'normal', { empire: 'The Assembly', rival: 'The Choir' })
    for (let i = 0; i < 4 && store.getState().game?.campaign?.story; i++) {
      store.getState().issue({ type: 'campaignContinue', empireId: store.getState().game.playerId })
    }
    store.getState().setOverviewOpen(true)
  },
}
/** Scenes that start a mission themselves rather than a custom game. */
const MISSION_SCENES = new Set(['mission', 'goal', 'overview'])

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const url = option('url') ?? 'https://localhost:8345'
const scenes = option('scene')?.split(',') ?? Object.keys(SCENES)
const sizes = SIZES.filter((s) => !option('size') || s.name.includes(option('size')))
const out = join(process.cwd(), 'screenshots')
mkdirSync(out, { recursive: true })

const unknown = scenes.filter((s) => !(s in SCENES))
if (unknown.length > 0) {
  console.error(`Unknown scene(s): ${unknown.join(', ')}. Scenes: ${Object.keys(SCENES).join(', ')}`)
  process.exit(1)
}

const browser = await chromium.launch()
let failed = false
try {
  for (const size of sizes) {
    for (const scene of scenes) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch ?? false,
        isMobile: size.mobile ?? false,
        ignoreHTTPSErrors: true,
        reducedMotion: 'reduce',
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      try {
        await page.goto(url, { waitUntil: 'networkidle' })
        await page.waitForFunction(() => window.__sovereignStore !== undefined, null, { timeout: 15000 })
        if (SCENES[scene]) {
          if (!MISSION_SCENES.has(scene)) await page.evaluate(newGame)
          await page.evaluate(SCENES[scene])
        }
        await page.waitForTimeout(800)
        // JPEG, for file size (a screen with a detailed battlefield is over a megabyte as PNG).
        const file = join(out, `${scene}-${size.name}.jpg`)
        await page.screenshot({ path: file, type: 'jpeg', quality: 88 })
        console.log(`${file}${errors.length ? `  (${errors.length} console error(s): ${errors[0]})` : ''}`)
      } catch (e) {
        failed = true
        console.error(`${scene} at ${size.name}: ${e.message.split('\n')[0]}`)
        if (e.message.includes('ERR_CONNECTION_REFUSED')) {
          console.error(`Nothing answers at ${url}: start the dev server first (npm run dev).`)
          process.exit(1)
        }
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
