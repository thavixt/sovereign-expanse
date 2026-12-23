// npm run online:proof: two browsers (separate profiles, so two devices to Trystero) play an online
// game over the real network: Nostr relays for the handshake, then WebRTC (docs/MULTIPLAYER.md, plan
// step 3). Drives the dev harness `window.__online` on the running dev server. Both sides give orders;
// it reports how long connecting took, how the guest keeps up with the host's frames, how big the
// messages are (frames, the start, a snapshot), and checks both end on the same game.
//
//   npm run online:proof
//   npm run online:proof -- --seconds 60 --speed 4 --galaxy large --url https://localhost:8345
import { chromium } from 'playwright'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const url = option('url', 'https://localhost:8345')
const seconds = Number(option('seconds', '30'))
const speed = Number(option('speed', '4'))
const galaxySize = option('galaxy', 'small')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch()
let failed = false
/** Relays in Trystero's public list that refuse connections: harmless (others carry the handshake), so only counted. */
let relayErrors = 0

async function open(label) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('console', (m) => {
    if (/WebSocket connection to 'wss:/.test(m.text())) relayErrors++
    else if (m.type() === 'error' || m.text().includes('[online]')) console.log(`  [${label}] ${m.text()}`)
  })
  page.on('pageerror', (e) => console.log(`  [${label}] page error: ${e.message}`))
  await page.goto(url)
  await page.waitForFunction(() => !!window.__online, null, { timeout: 30_000 })
  return page
}

/** Orders our first stopped fleet to a random neighbouring system (through the session, as a player would). */
const orderMove = () => {
  const { game, me } = window.__sovereignStore.getState()
  if (!game || !me) return null
  const fleet = Object.values(game.fleets).find((f) => f.owner === me && f.path.length === 0)
  if (!fleet) return null
  const next = game.systems[fleet.systemId].neighbours
  window.__online.order({ type: 'moveFleet', empireId: me, fleetId: fleet.id, to: next[Math.floor(Math.random() * next.length)] })
  return fleet.id
}

/** Queues a Mine on the homeworld's first free tile, if it can pay. */
const orderBuild = () => {
  const { game, me } = window.__sovereignStore.getState()
  if (!game || !me) return null
  const home = Object.values(game.planets).find((p) => p.colony?.owner === me && p.colony.construction.length === 0)
  if (!home) return null
  const tile = home.surface.findIndex((t) => t.terrain !== 'rough' && !t.building)
  if (tile < 0) return null
  window.__online.order({ type: 'build', empireId: me, planetId: home.id, tile, building: 'mine' })
  return tile
}

const report = (page) => page.evaluate(() => window.__online.report())

try {
  console.log(`Online proof: ${url}, ${galaxySize} galaxy at ${speed}×, ${seconds} s of play`)
  const host = await open('host')
  const guest = await open('guest')

  const code = await host.evaluate((o) => window.__online.host(o), { speed, galaxySize, guests: 1, rivals: 1 })
  const joinStart = Date.now()
  await guest.evaluate((c) => window.__online.join(c, 'Guest'), code)
  await host.waitForFunction(() => window.__online.report().seats.every((s) => s.kind !== 'open'), null, { timeout: 60_000 })
  const connectMs = Date.now() - joinStart
  console.log(`Room ${code}: the guest was seated after ${(connectMs / 1000).toFixed(1)} s`)

  await host.evaluate(() => window.__online.start())
  await guest.waitForFunction(() => window.__sovereignStore.getState().game !== null && window.__online.me() !== null, null, { timeout: 30_000 })
  const meHost = await host.evaluate(() => window.__online.me())
  const meGuest = await guest.evaluate(() => window.__online.me())
  console.log(`Started: the host commands ${meHost}, the guest ${meGuest}`)
  if (meHost === meGuest) failed = true

  await report(host)
  await report(guest)
  console.log('\n   time  host tick  guest tick  lag (ticks)  queued  host ticks/s  guest ticks/s')
  let worstLag = 0
  const playStart = Date.now()
  for (let i = 1; (Date.now() - playStart) / 1000 < seconds; i++) {
    await sleep(2000)
    for (const page of [host, guest]) {
      await page.evaluate(orderMove)
      if (i % 3 === 0) await page.evaluate(orderBuild)
    }
    const [h, g] = await Promise.all([report(host), report(guest)])
    const lag = h.tick - g.tick
    worstLag = Math.max(worstLag, lag)
    console.log(
      `${String(Math.round((Date.now() - playStart) / 1000)).padStart(5)} s ${String(h.tick).padStart(9)} ${String(g.tick).padStart(11)} ${String(lag).padStart(12)} ${String(g.behind).padStart(7)} ${String(h.ticksPerSecond).padStart(13)} ${String(g.ticksPerSecond).padStart(14)}`,
    )
  }

  // A snapshot, to see its size: the guest asks for one.
  await guest.evaluate(() => window.__online.resync())
  await guest.waitForFunction(() => (window.__online.report().counts.snapshot?.received ?? 0) > 0, null, { timeout: 30_000 })

  // Pause, let the guest catch up to the pause, and compare the games.
  await host.evaluate(() => window.__online.pause())
  await guest.waitForFunction(() => window.__online.report().paused, null, { timeout: 10_000 })
  await sleep(1500)
  const [h, g] = await Promise.all([report(host), report(guest)])
  const counts = h.counts
  const gc = g.counts
  const frames = counts.frame ?? { sent: 0, bytes: 0, max: 0 }
  console.log(`\nPaused at tick ${h.tick} (guest at ${g.tick}); hashes ${h.hash} / ${g.hash}: ${h.hash === g.hash && h.tick === g.tick ? 'the same game' : 'DIFFERENT'}`)
  if (h.hash !== g.hash || h.tick !== g.tick) failed = true
  console.log(`Frames: ${frames.sent} sent, ${Math.round(frames.bytes / Math.max(1, frames.sent))} B on average, the biggest ${frames.max} B`)
  console.log(`Start message: ${counts.start?.max ?? 0} B; snapshot: ${gc.snapshot?.max ?? 0} B`)
  console.log(`Orders: ${counts.order?.received ?? 0} from the guest, ${h.host.rejected} refused, ${h.host.late} late; desyncs: ${h.host.desyncs}`)
  console.log(`Nostr relays that refused a connection (harmless while others work): ${relayErrors} errors`)
  console.log(`Worst lag seen: ${worstLag} ticks (${(worstLag / (10 * speed)).toFixed(2)} s at ${speed}×)`)
  if (h.host.desyncs > 0) failed = true
  console.log(failed ? '\nFAILED' : '\nOK')
  await Promise.all([host.evaluate(() => window.__online.leave()), guest.evaluate(() => window.__online.leave())])
} catch (error) {
  console.error(error)
  failed = true
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
