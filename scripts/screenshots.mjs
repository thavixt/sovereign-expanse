// npm run shots: screenshots of the game's screens at desktop, tablet and phone sizes, for checking a
// layout without clicking through it by hand, and (--readme) the README's images. Needs the dev server
// running (npm run dev), since it reaches situations through `window.__sovereignStore` (dev builds
// only). Each shot gets a fresh browser profile, so the saved game and options in your own browser are
// never touched. Screenshots are JPEG, for file size.
//
//   npm run shots                          every scene at every size, into screenshots/temp/ (git-ignored)
//   npm run shots -- --scene planet,map    only these scenes
//   npm run shots -- --size tablet         only sizes whose name contains this
//   npm run shots -- --readme              the README's images, into screenshots/ (tracked)
//   npm run shots -- --readme --scene ground-battle    only some of them
//   npm run shots -- --url https://localhost:8345
//
// Other temporary screenshots (comparisons while developing, an agent's checks) go into screenshots/temp/ too.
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
    empireColor: 0x3b82f6,
    diplomacy: true,
    megaprojects: true,
    species: 'concord',
    largeSurfaces: true,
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

/** The README's images: one size, and each shot's preparation in the page (README_GAME first, except the start screen). */
const README_SIZE = { name: 'readme', width: 1600, height: 900 }

/**
 * The README's galaxy: a medium one the computer has played for 330 days, the player's empire too (the simulation run in
 * the page, from the dev server's modules), with settings for the shots: 2D battles, the default view.
 */
const README_GAME = async () => {
  const store = window.__sovereignStore
  const { stepMany } = await import('/src/game/step.ts')
  // No auto-pause: the AI-played game's own events would stop the time the shots let run.
  const autoPause = Object.fromEntries(Object.keys(store.getState().settings.autoPause).map((key) => [key, false]))
  store.getState().updateSettings({ autoPause, newColonyBuildMode: 'economy', simulatedFleetBattles: false, simulatedGroundBattles: false, cameraZoom: 0.8, cameraTilt: 35, cameraRotation: 0, minimap: true })
  store.getState().newGame({ seed: 'readme-2026', galaxySize: 'medium', rivals: 3, difficulty: 'normal', empireName: 'Aurel Concord', empireColor: 0x3b82f6, diplomacy: true, megaprojects: true, species: 'concord' })
  await new Promise((resolve) => setTimeout(resolve, 800))
  store.setState({ game: stepMany(store.getState().game, 330 * 10, () => true) })
  store.getState().selectSystem(null)
  await new Promise((resolve) => setTimeout(resolve, 800))
}

/** In the page: an empire the player is at war with (the README game has one by day 330). */
const enemyOf = () => {
  const g = window.__sovereignStore.getState().game
  const war = Object.entries(g.relations).find(([key, r]) => key.split('|').includes(g.playerId) && r.status === 'war')
  if (!war) throw new Error('the README game has no war: change its seed or length')
  return war[0].split('|').find((id) => id !== g.playerId)
}

const README_SCENES = {
  'galaxy-map': async () => {
    const store = window.__sovereignStore
    // A moment of time running, so freighters fly.
    // (Battles simulated, so none opens in 2D meanwhile.)
    store.getState().updateSettings({ simulatedFleetBattles: true, simulatedGroundBattles: true })
    store.getState().setSpeed(1)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    store.getState().setSpeed(0)
  },
  'diplomacy-and-spies': () => window.__sovereignStore.getState().setDiplomacyOpen(true),
  // Two mixed fleets in an empty system in sight, shot a second into their 2D battle.
  'fleet-battle': async () => {
    const store = window.__sovereignStore
    const g = store.getState().game
    const me = g.playerId
    const enemy = window.__enemyOf()
    const taken = new Set(Object.values(g.fleets).map((f) => f.systemId))
    const spot = Object.values(g.systems).find((s) => !taken.has(s.id) && g.empires[me].knowledge[s.id] === 'visible' && !Object.values(g.planets).some((p) => p.systemId === s.id && p.colony)).id
    const hull = { battleship: 400, cruiser: 120, destroyer: 55, frigate: 40 }
    const ships = (prefix, types) => types.map((type, i) => ({ id: prefix + i, type, hull: hull[type] }))
    const fleet = (id, owner, types) => ({ id, owner, ships: ships(id, types), systemId: spot, path: [], progress: 0 })
    store.setState({
      game: {
        ...g,
        fleets: {
          ...g.fleets,
          readmeA: fleet('readmeA', me, ['battleship', 'battleship', 'cruiser', 'cruiser', 'destroyer', 'destroyer', 'frigate', 'frigate', 'frigate']),
          readmeB: fleet('readmeB', enemy, ['battleship', 'battleship', 'cruiser', 'destroyer', 'destroyer', 'frigate', 'frigate', 'frigate', 'frigate']),
        },
      },
    })
    store.getState().setSpeed(1)
    // Other battles may come first: auto-resolve them until ours is on.
    for (let i = 0; i < 100; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      const title = document.querySelector('[role="dialog"] h2')?.textContent ?? ''
      if (title.includes(g.systems[spot].name)) break
      if (!title && store.getState().speed === 0) store.getState().setSpeed(1)
      const button = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(label))
      button('Auto-resolve')?.click()
      button('Continue')?.click()
    }
    await new Promise((resolve) => setTimeout(resolve, 1100))
  },
  // An invasion of the enemy's most built-up colony, a few seconds in.
  'ground-battle': async () => {
    const store = window.__sovereignStore
    store.getState().setSpeed(0)
    const g = store.getState().game
    const me = g.playerId
    const enemy = window.__enemyOf()
    const target = Object.values(g.planets)
      .filter((p) => p.colony?.owner === enemy)
      .sort((a, b) => b.surface.filter((t) => t.building).length - a.surface.filter((t) => t.building).length)[0]
    const ships = [...Array.from({ length: 7 }, (_, i) => ({ id: 'readmeT' + i, type: 'troopTransport', hull: 30 })), { id: 'readmeF', type: 'frigate', hull: 40 }]
    store.setState({
      game: {
        ...g,
        planets: { ...g.planets, [target.id]: { ...target, colony: { ...target.colony, defense: 0 } } },
        fleets: { ...g.fleets, readmeG: { id: 'readmeG', owner: me, ships, systemId: target.systemId, path: [], progress: 0 } },
        empires: { ...g.empires, [me]: { ...g.empires[me], knowledge: { ...g.empires[me].knowledge, [target.systemId]: 'visible' } } },
      },
    })
    store.getState().issue({ type: 'invade', empireId: me, fleetId: 'readmeG', planetId: target.id, tactical: true })
    await new Promise((resolve) => setTimeout(resolve, 4500))
  },
  // The new game dialog, its dev-only switches hidden.
  'start-screen': async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 800))
    const dev = [...document.querySelectorAll('[role="dialog"] *')].filter((el) => /\(dev\)/.test(el.textContent ?? '') && el.querySelector('button,input') && el.getBoundingClientRect().height < 140)
    for (const el of dev) if (!dev.some((other) => other !== el && other.contains(el))) el.style.display = 'none'
  },
}

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const url = option('url') ?? 'https://localhost:8345'
const readme = args.includes('--readme')
const catalogue = readme ? README_SCENES : SCENES
const scenes = option('scene')?.split(',') ?? Object.keys(catalogue)
const sizes = readme ? [README_SIZE] : SIZES.filter((s) => !option('size') || s.name.includes(option('size')))
// The README's images are tracked; everything else is temporary.
const out = join(process.cwd(), 'screenshots', ...(readme ? [] : ['temp']))
mkdirSync(out, { recursive: true })

const unknown = scenes.filter((s) => !(s in catalogue))
if (unknown.length > 0) {
  console.error(`Unknown scene(s): ${unknown.join(', ')}. Scenes: ${Object.keys(catalogue).join(', ')}`)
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
        // (The README's shots keep motion: smoke and weather in the ground battle.)
        reducedMotion: readme ? 'no-preference' : 'reduce',
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      try {
        await page.goto(url, { waitUntil: 'networkidle' })
        await page.waitForFunction(() => window.__sovereignStore !== undefined, null, { timeout: 15000 })
        if (readme) {
          await page.evaluate(`window.__enemyOf = ${enemyOf.toString()}`)
          if (scene !== 'start-screen') await page.evaluate(README_GAME)
          await page.evaluate(README_SCENES[scene])
          await page.waitForTimeout(300)
        } else {
          if (SCENES[scene]) {
            if (!MISSION_SCENES.has(scene)) await page.evaluate(newGame)
            await page.evaluate(SCENES[scene])
          }
          await page.waitForTimeout(800)
        }
        // JPEG, for file size (a screen with a detailed battlefield is over a megabyte as PNG).
        const file = join(out, readme ? `${scene}.jpg` : `${scene}-${size.name}.jpg`)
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
