// The Aurel Concord's cinematics: their prologue (the Choirhall's song sounding like home, the young
// species closing their borders, the port cities of the traders, Ilen Sarou on the trade lanes) and
// their epilogue (the machines stopped and sold for scrap, the table in Port Aurel, the balance of
// diplomacy, a concord with no centre). One shot for each paragraph of `campaign.prologue.concord` /
// `epilogue.concord`. Sky blue and Lantern Guild gold for the Concord, each species' own colour.
import type { Shot } from './cinematic'
import { armPoint, galaxy } from './choir'
import { clamp, glow, lerp, ramp, rand, sky } from './paint'

const GOLD = 'rgba(251, 191, 36, 0.9)'
const SKY = 'rgba(125, 211, 252, 0.9)'
/** The five species' colours: the Concord, the Brood, the Tidebound, the Lithari, the Choir. */
const SPECIES = ['125, 211, 252', '163, 230, 53', '45, 212, 191', '192, 132, 252', '251, 146, 60'] as const
const tint = (k: number, alpha: number) => `rgba(${SPECIES[k]}, ${alpha})`

/** 1. The Choirhall's song sweeping the galaxy; every world it reaches glowing warm, as if home. */
const likeHome: Shot = {
  still: 8,
  cues: { home: 'like home' },
  draw(ctx, w, h, t, at) {
    const home = at.home ?? 4
    sky(ctx, w, h, t, { stars: 60, drift: 0.5 })
    const [cx, cy] = galaxy(ctx, w, h, t, 0.85 + 0.15 * Math.sin(t * 1.5))
    for (let k = 0; k < 5; k++) {
      const phase = (t * 0.22 + k / 5) % 1
      ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.4})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(cx, cy, phase * w * 0.7, phase * h * 0.5, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // The worlds of the young species, each warming to gold as the song sounds like home to it.
    for (let i = 0; i < 26; i++) {
      const [x, y] = armPoint(w, h, i * 9 + 4, t)
      const warm = ramp(t, home - 0.5 + rand(i) * 1.5, home + 1 + rand(i) * 1.5)
      ctx.fillStyle = tint(i % 5, 0.9)
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
      glow(ctx, x, y, 10, 'rgba(253, 230, 138, 0.8)', warm * (0.6 + 0.3 * Math.sin(t * 1.4 + i)))
    }
  },
}

/** The young empires' homes on a map: five seeds, a region each. */
const seeds = (w: number, h: number) =>
  [
    [0.2, 0.3],
    [0.5, 0.22],
    [0.8, 0.32],
    [0.32, 0.74],
    [0.7, 0.72],
  ].map(([x, y]) => [x * w, y * h] as const)

/** 2. Fear: the empires' borders lighting up like walls, fleets gathering along them, the song beyond. */
const fear: Shot = {
  still: 9,
  cues: { borders: 'Borders closed', fleets: 'Fleets gathered' },
  draw(ctx, w, h, t, at) {
    const borders = at.borders ?? 1.5
    const fleets = Math.max(borders + 0.5, at.fleets ?? 3.5)
    sky(ctx, w, h, t, { stars: 70, drift: 0.4 })
    const homes = seeds(w, h)
    const nearest = (x: number, y: number) => {
      const d = homes.map(([hx, hy]) => Math.hypot(x - hx, y - hy))
      const sorted = [...d].sort((a, b) => a - b)
      return { k: d.indexOf(sorted[0]), gap: sorted[1] - sorted[0] }
    }
    // A field of worlds, each in the colour of the empire it is nearest; those on a border light up.
    const closed = ramp(t, borders, borders + 1.5)
    const step = w / 46
    for (let gx = step / 2; gx < w; gx += step) {
      for (let gy = step / 2; gy < h; gy += step) {
        const x = gx + (rand(gx * 3 + gy) - 0.5) * step * 0.6
        const y = gy + (rand(gx + gy * 7) - 0.5) * step * 0.6
        const { k, gap } = nearest(x, y)
        const border = gap < step * 0.9
        const alpha = border ? 0.25 + 0.7 * closed : 0.25
        ctx.fillStyle = border ? `rgba(248, 250, 252, ${alpha})` : tint(k, alpha)
        ctx.fillRect(x - 1, y - 1, border ? 2.4 : 2, border ? 2.4 : 2)
      }
    }
    for (const [k, [x, y]] of homes.entries()) glow(ctx, x, y, h * 0.06, tint(k, 0.8), 0.8)
    // Fleets: each empire's ships drawing up at its frontiers, toward its neighbours.
    const gather = ramp(t, fleets, fleets + 2)
    for (let i = 0; i < 60; i++) {
      if (gather <= 0) break
      const k = i % 5
      const [hx, hy] = homes[k]
      const [ox, oy] = homes[(k + 1 + (i % 3)) % 5]
      const toward = 0.42 + rand(i) * 0.05
      const x = lerp(hx, lerp(hx, ox, toward), gather) + (rand(i + 3) - 0.5) * w * 0.05
      const y = lerp(hy, lerp(hy, oy, toward), gather) + (rand(i + 6) - 0.5) * h * 0.05
      glow(ctx, x, y, 5, tint(k, 0.9), gather)
    }
  },
}

/** 3. The Concord: port cities along a coast at night, gold lanterns, blue trade ships between them; one lantern brightening. */
const ports: Shot = {
  still: 9,
  cues: { her: 'the woman who did' },
  draw(ctx, w, h, t, at) {
    const her = at.her ?? 5
    sky(ctx, w, h, t, { top: '#020617', bottom: '#0c2340', stars: 90, drift: 1 })
    // The land along the horizon, the shore below it, the sea in front.
    const shore = (x: number) => h * 0.5 + Math.sin(x * 0.009 + 1) * h * 0.025 + Math.sin(x * 0.031) * h * 0.008
    ctx.fillStyle = '#0b1324'
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.4 + Math.sin(x * 0.012) * h * 0.03 + Math.sin(x * 0.043) * h * 0.012)
    ctx.lineTo(w, h)
    ctx.fill()
    const sea = ctx.createLinearGradient(0, h * 0.5, 0, h)
    sea.addColorStop(0, '#0c2a47')
    sea.addColorStop(1, '#04101d')
    ctx.fillStyle = sea
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, shore(x))
    ctx.lineTo(w, h)
    ctx.fill()
    // The ports: clusters of gold windows on the shore, a tall lantern each, mirrored in the water.
    const portX = [0.1, 0.3, 0.52, 0.72, 0.9].map((p) => p * w)
    portX.forEach((x, i) => {
      const y = shore(x)
      for (let k = 0; k < 16; k++) {
        const lx = x + (rand(i * 20 + k) - 0.5) * w * 0.09
        const ly = shore(lx) - 2 - rand(i * 20 + k + 5) * h * 0.07
        ctx.fillStyle = `rgba(253, 224, 71, ${0.5 + 0.4 * Math.sin(t * 0.8 + k + i)})`
        ctx.fillRect(lx, ly, 2, 2)
      }
      const lantern = i === 2 ? ramp(t, her, her + 1.5) : 0
      const top = y - h * 0.13
      ctx.fillStyle = '#334155'
      ctx.fillRect(x - 1.5, top, 3, h * 0.13)
      glow(ctx, x, top, h * (0.035 + lantern * 0.06), GOLD, 0.75 + 0.25 * Math.sin(t * 1.3 + i) + lantern * 0.3)
      // Its reflection: a wavering streak of gold on the water.
      for (let k = 0; k < 6; k++) {
        const ry = y + h * 0.02 + k * h * 0.025
        const rw = w * (0.012 + lantern * 0.02) * (1 - k * 0.12) + Math.sin(t * 2 + k + i) * 2
        ctx.fillStyle = `rgba(251, 191, 36, ${(0.35 + lantern * 0.3) * (1 - k / 6)})`
        ctx.fillRect(x - rw / 2, ry, rw, 1.5)
      }
    })
    // The trade: ships sailing between the ports on the sea in front, blue lights and wakes.
    for (let i = 0; i < 9; i++) {
      const from = i % 4
      const p = (t * (0.04 + rand(i) * 0.03) + rand(i + 9)) % 1
      const dir = i % 2 ? p : 1 - p
      const x = lerp(portX[from], portX[from + 1], dir)
      const y = lerp(shore(portX[from]), shore(portX[from + 1]), dir) + h * (0.06 + Math.sin(dir * Math.PI) * 0.18 + rand(i + 4) * 0.08)
      const heading = i % 2 ? 1 : -1
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x - heading * w * 0.04, y + 2)
      ctx.lineTo(x, y + 2)
      ctx.stroke()
      ctx.fillStyle = '#e0f2fe'
      ctx.beginPath()
      ctx.moveTo(x + heading * 6, y)
      ctx.lineTo(x - heading * 5, y)
      ctx.lineTo(x - heading * 3, y + 3)
      ctx.lineTo(x + heading * 4, y + 3)
      ctx.fill()
      ctx.fillRect(x - 0.5, y - 7, 1, 7)
      glow(ctx, x, y - 7, 5, SKY, 0.9)
    }
  },
}

/** 4. Ilen Sarou on the trade lanes: one ship calling on every empire in turn; the song comes; she has met them all. */
const envoy: Shot = {
  still: 10,
  cues: { song: 'When the song came', met: 'met all of them' },
  draw(ctx, w, h, t, at) {
    const song = at.song ?? 3
    const met = Math.max(song + 0.5, at.met ?? 5)
    sky(ctx, w, h, t, { stars: 110, drift: 0.8 })
    const homes = seeds(w, h)
    // Her round: Concord home, then each of the others, and back; the route lit behind her.
    const order = [0, 1, 2, 4, 3, 0]
    const route = order.map((k) => homes[k])
    const travel = clamp(t / Math.max(met, 1)) * (route.length - 1)
    ctx.lineWidth = 1.5
    for (let s = 0; s < route.length - 1; s++) {
      const done = clamp(travel - s)
      if (done <= 0) break
      const [x0, y0] = route[s]
      const [x1, y1] = route[s + 1]
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.35 + 0.45 * ramp(t, met, met + 1)})`
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(lerp(x0, x1, done), lerp(y0, y1, done))
      ctx.stroke()
      ctx.setLineDash([])
    }
    homes.forEach(([x, y], k) => {
      const visited = order.slice(0, Math.floor(travel) + 1).includes(k)
      glow(ctx, x, y, h * 0.06, tint(k, 0.8), visited ? 0.9 : 0.35)
      ctx.fillStyle = tint(k, 1)
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
    })
    // Her ship.
    const s = Math.min(route.length - 2, Math.floor(travel))
    const f = travel - s
    const sx = lerp(route[s][0], route[s + 1][0], f)
    const sy = lerp(route[s][1], route[s + 1][1], f)
    glow(ctx, sx, sy, 10, SKY, 1)
    ctx.fillStyle = '#f0f9ff'
    ctx.fillRect(sx - 3, sy - 1.5, 6, 3)
    // The song: rings from the core, off to the side, once it comes.
    for (let k = 0; k < 3; k++) {
      if (t < song) break
      const phase = ((t - song) * 0.25 + k / 3) % 1
      ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.3})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(w * 1.1, h * 0.5, phase * w * 1.2, 0, Math.PI * 2)
      ctx.stroke()
    }
  },
}

export const CONCORD_PROLOGUE: readonly Shot[] = [likeHome, fear, ports, envoy]

/** A machine of the Choirhall: an ash-grey hull, its engine burning `engine` bright (0–1). */
function machine(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number, engine: number, heat: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  glow(ctx, -size * 0.9, 0, size * 0.7, 'rgba(251, 146, 60, 0.8)', engine)
  ctx.fillStyle = `rgb(${lerp(168, 251, heat) | 0}, ${lerp(162, 146, heat) | 0}, ${lerp(158, 60, heat) | 0})`
  ctx.beginPath()
  ctx.moveTo(size, 0)
  ctx.lineTo(-size * 0.6, -size * 0.45)
  ctx.lineTo(-size * 0.35, 0)
  ctx.lineTo(-size * 0.6, size * 0.45)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** 1. The song ends: the machines stop where they stand, are melted down, and sold at a modest profit. */
const scrap: Shot = {
  still: 9,
  cues: { stopped: 'stopped where they stood', melted: 'melted down', profit: 'modest profit' },
  draw(ctx, w, h, t, at) {
    const stopped = at.stopped ?? 1.5
    const melted = Math.max(stopped + 1, at.melted ?? 5)
    const profit = Math.max(melted + 0.5, at.profit ?? 7)
    sky(ctx, w, h, t, { drift: 0.6 })
    const halt = ramp(t, stopped, stopped + 0.8)
    const melt = ramp(t, melted, melted + 2.5)
    for (let i = 0; i < 12; i++) {
      const moving = t < stopped ? t : stopped + (t - stopped) * (1 - halt) * 0.4
      const x = w * (0.08 + rand(i) * 0.6) + moving * w * 0.02
      const y = h * (0.15 + rand(i + 4) * 0.6)
      const size = h * (0.03 + rand(i + 8) * 0.03) * (1 - melt * 0.85)
      machine(ctx, x, y, size, 0.1 * (rand(i + 2) - 0.5), 1 - halt, melt)
      if (melt > 0 && melt < 1) glow(ctx, x, y, size * 2.5 + 6, 'rgba(251, 146, 60, 0.6)', melt * (1 - melt) * 3)
    }
    // The profit: a gold coin glinting up, turning.
    const coin = ramp(t, profit, profit + 1)
    if (coin > 0) {
      const x = w * 0.8
      const y = h * 0.5 - coin * h * 0.08
      const turn = Math.abs(Math.cos(t * 2.4))
      glow(ctx, x, y, h * 0.08, 'rgba(253, 224, 71, 0.6)', coin)
      ctx.fillStyle = `rgba(251, 191, 36, ${coin})`
      ctx.beginPath()
      ctx.ellipse(x, y, h * 0.035 * (0.2 + 0.8 * turn), h * 0.035, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  },
}

/** 2. The table in Port Aurel, from above: five seats in their colours, flowers in the middle, which Firstborn eats. */
const table: Shot = {
  still: 7,
  cues: { flowers: 'ate the floral arrangements' },
  draw(ctx, w, h, t, at) {
    const eaten = at.flowers ?? 3
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(0, 0, w, h)
    glow(ctx, w / 2, h / 2, w * 0.45, 'rgba(251, 191, 36, 0.2)')
    const cx = w / 2
    const cy = h / 2
    const r = h * 0.3
    // The table: round, dark wood, a gold rim.
    ctx.fillStyle = '#5b3a24'
    ctx.beginPath()
    ctx.ellipse(cx, cy, r * 1.25, r, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)'
    ctx.lineWidth = 2
    ctx.stroke()
    // The delegates: a light at each seat; the Brood's (Firstborn) leaning in to the flowers.
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k / 5) * Math.PI * 2
      const lean = k === 1 ? ramp(t, eaten - 1, eaten) * 0.35 : 0
      const x = cx + Math.cos(a) * r * 1.42 * (1 - lean)
      const y = cy + Math.sin(a) * r * 1.15 * (1 - lean)
      glow(ctx, x, y, h * 0.07, tint(k, 0.8), 0.85 + 0.15 * Math.sin(t + k))
      ctx.fillStyle = tint(k, 1)
      ctx.beginPath()
      ctx.arc(x, y, h * 0.022, 0, Math.PI * 2)
      ctx.fill()
    }
    // The flowers: a ring of blossoms, vanishing one by one once Firstborn starts on them.
    for (let i = 0; i < 9; i++) {
      const gone = ramp(t, eaten + i * 0.35, eaten + i * 0.35 + 0.3)
      if (gone >= 1) continue
      const a = (i / 9) * Math.PI * 2
      const x = cx + Math.cos(a) * r * 0.22
      const y = cy + Math.sin(a) * r * 0.18
      const size = h * 0.022 * (1 - gone)
      ctx.fillStyle = ['#f472b6', '#fde047', '#fb7185', '#f9a8d4'][i % 4]
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2 + i
        ctx.beginPath()
        ctx.arc(x + Math.cos(pa) * size * 0.6, y + Math.sin(pa) * size * 0.6, size * 0.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.fillStyle = '#166534'
    ctx.beginPath()
    ctx.arc(cx, cy, h * 0.025, 0, Math.PI * 2)
    ctx.fill()
  },
}

/** 3. Ilen Sarou trading again: a merchant's balance swinging, then settling level, everyone able to afford it. */
const balance: Shot = {
  still: 8,
  cues: { afford: 'afford it' },
  draw(ctx, w, h, t, at) {
    const afford = at.afford ?? 4
    ctx.fillStyle = '#111827'
    ctx.fillRect(0, 0, w, h)
    glow(ctx, w / 2, h * 0.4, w * 0.45, 'rgba(251, 191, 36, 0.22)')
    // The stall's counter.
    ctx.fillStyle = '#3b2a1e'
    ctx.fillRect(0, h * 0.78, w, h * 0.22)
    const cx = w / 2
    const top = h * 0.22
    // The beam swings, damped, and comes level once everyone can afford it.
    const settle = ramp(t, afford - 0.5, afford + 1.5)
    const angle = Math.sin(t * 1.6) * 0.28 * (1 - settle) + 0.06 * (1 - settle)
    ctx.fillStyle = '#a16207'
    ctx.fillRect(cx - 3, top, 6, h * 0.56)
    ctx.fillRect(cx - w * 0.06, h * 0.76, w * 0.12, 6)
    const arm = w * 0.25
    const ends = [-1, 1].map((s) => [cx + Math.cos(angle) * arm * s, top + Math.sin(angle) * arm * s] as const)
    ctx.strokeStyle = '#ca8a04'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(...ends[0])
    ctx.lineTo(...ends[1])
    ctx.stroke()
    glow(ctx, cx, top, 10, GOLD)
    // The pans: grain on one, ore on the other.
    ends.forEach(([x, y], k) => {
      const pan = y + h * 0.22
      ctx.strokeStyle = 'rgba(202, 138, 4, 0.7)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - w * 0.06, pan)
      ctx.moveTo(x, y)
      ctx.lineTo(x + w * 0.06, pan)
      ctx.stroke()
      ctx.fillStyle = '#ca8a04'
      ctx.beginPath()
      ctx.ellipse(x, pan, w * 0.07, h * 0.02, 0, 0, Math.PI)
      ctx.fill()
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = k === 0 ? '#fde68a' : '#94a3b8'
        const gx = x + (rand(i + k * 20) - 0.5) * w * 0.09
        const gy = pan - 2 - rand(i + k * 20 + 5) * h * 0.035
        if (k === 0) ctx.fillRect(gx, gy, 2.5, 2.5)
        else {
          ctx.beginPath()
          ctx.arc(gx, gy, 3.5, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    })
    if (settle > 0.9) glow(ctx, cx, top, h * 0.15, 'rgba(253, 224, 71, 0.5)', (settle - 0.9) * 10 * (0.6 + 0.4 * Math.sin(t * 2)))
  },
}

/** 4. A concord: a web of worlds with no centre, lanes joining them; first of its kind, and new ones joining at the edges. */
const aConcord: Shot = {
  still: 9,
  cues: { first: 'first of its kind', careful: 'if they were careful' },
  draw(ctx, w, h, t, at) {
    const first = at.first ?? 3
    const careful = Math.max(first + 0.5, at.careful ?? 5)
    sky(ctx, w, h, t, { stars: 100, drift: 0.6 })
    // Worlds: a core of the five peoples' worlds, then far ones that join later.
    const worlds = Array.from({ length: 34 }, (_, i) => {
      const far = i >= 24
      const a = rand(i) * Math.PI * 2
      const d = far ? 0.75 + rand(i + 1) * 0.2 : 0.1 + rand(i + 1) * 0.55
      return { x: w / 2 + Math.cos(a) * d * w * 0.46, y: h / 2 + Math.sin(a) * d * h * 0.44, k: i % 5, far }
    })
    // The lanes: each world joined to its nearest neighbours, appearing one after another.
    const links: [number, number, number][] = []
    worlds.forEach((p, i) => {
      worlds
        .map((q, j) => [j, Math.hypot(p.x - q.x, p.y - q.y)] as const)
        .filter(([j]) => j > i)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 2)
        .forEach(([j]) => links.push([i, j, rand(i * 40 + j)]))
    })
    for (const [i, j, r] of links) {
      const p = worlds[i]
      const q = worlds[j]
      const at0 = p.far || q.far ? careful + r * 3 : r * first
      const on = ramp(t, at0, at0 + 0.8)
      if (on <= 0) continue
      ctx.strokeStyle = `rgba(253, 230, 138, ${0.4 * on})`
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(lerp(p.x, q.x, on), lerp(p.y, q.y, on))
      ctx.stroke()
    }
    for (const p of worlds) {
      const shown = p.far ? 0.25 + 0.75 * ramp(t, careful, careful + 2) : 1
      glow(ctx, p.x, p.y, 7, tint(p.k, 0.8), shown * 0.8)
      ctx.fillStyle = tint(p.k, shown)
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3)
    }
    // First of its kind: the whole web brightening once, gold.
    glow(ctx, w / 2, h / 2, w * 0.5, 'rgba(253, 224, 71, 0.18)', ramp(t, first, first + 1) * (1 - ramp(t, first + 2, first + 4) * 0.5))
  },
}

export const CONCORD_EPILOGUE: readonly Shot[] = [scrap, table, balance, aConcord]
