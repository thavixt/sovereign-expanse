// The Tidebound's cinematics: their prologue (the weapon finding them, the libraries in the deep, the
// eleven-day raid, Nauleth) and their epilogue (the ship reaching the Patient Mountain, the archive's
// unfinished last page, a library worth defending, something in the mountain listening). One shot for
// each paragraph of `campaign.prologue.tidebound` / `epilogue.tidebound`. Deep teal and lamplit amber
// for the Tidebound, the Brood's lime, grey stone and amethyst for the Lithari.
import type { Shot } from './cinematic'
import { clamp, glow, lerp, planet, ramp, rand, sky } from './paint'

const TEAL_LIGHT = '#5eead4'
const TEAL_DARK = '#0c4a6e'
const AMBER = 'rgba(251, 191, 36, 0.9)'
const PAGE = '#fef3c7'
const INK = '#78350f'
const AMETHYST = 'rgba(192, 132, 252, 0.9)'

/** A wide ocean world with cloud bands drifting across it. */
function oceanWorld(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, lit = 1) {
  glow(ctx, x, y, r * 1.4, 'rgba(45, 212, 191, 0.3)', lit)
  planet(ctx, x, y, r, TEAL_LIGHT, TEAL_DARK)
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.clip()
  for (let k = 0; k < 5; k++) {
    const by = y - r + (k + 0.5) * ((r * 2) / 5)
    ctx.fillStyle = 'rgba(240, 253, 250, 0.12)'
    ctx.fillRect(x - r + ((t * 5 + k * 37) % (r * 2)) - r, by, r * 1.4, r * 0.06)
  }
  // Darkened: a shadow over the whole disc.
  if (lit < 1) {
    ctx.fillStyle = `rgba(2, 6, 23, ${(1 - lit) * 0.8})`
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.restore()
}

/** 1. The weapon breaks out and goes looking for food: the swarm streams across space, and finds an ocean world. */
const found: Shot = {
  still: 6,
  cues: { tidebound: 'the Tidebound' },
  draw(ctx, w, h, t, at) {
    const seen = at.tidebound ?? 3
    sky(ctx, w, h, t, { drift: 2 })
    // The broken cage on the left: a pale ring with a gap torn in it.
    const cx = w * 0.14
    const cy = h * 0.5
    const r = h * 0.12
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.75)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0.55, Math.PI * 2 - 0.55)
    ctx.stroke()
    // The ocean world on the right, coming into view as it is found.
    const px = w * 0.8
    const py = h * 0.5
    const pr = h * 0.2
    const shown = ramp(t, seen - 1, seen + 1)
    ctx.globalAlpha = 0.15 + 0.85 * shown
    oceanWorld(ctx, px, py, pr, t)
    ctx.globalAlpha = 1
    // The swarm: a river of lime motes out through the gap, wandering, then drawn to the world.
    for (let i = 0; i < 260; i++) {
      const life = (t * (0.06 + rand(i) * 0.05) + rand(i + 300)) % 1
      const pull = shown
      const wander = Math.sin(life * 9 + i) * h * 0.18 * (1 - pull * 0.8)
      const x = lerp(cx + r * 0.9, lerp(w * 0.62, px - pr * 1.05, pull), life)
      const y = lerp(cy, lerp(cy + (rand(i + 7) - 0.5) * h * 0.8, py + (rand(i + 7) - 0.5) * pr * 1.4, pull), life) + wander * Math.sin(life * Math.PI)
      ctx.fillStyle = `rgba(163, 230, 53, ${0.35 + 0.5 * (1 - life)})`
      ctx.fillRect(x, y, 2, 2)
    }
  },
}

/** The deep: dark water, shafts of light from far above, motes drifting up. */
function deep(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#0e4f6e')
  g.addColorStop(0.45, '#062436')
  g.addColorStop(1, '#020b14')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  for (let k = 0; k < 5; k++) {
    const x = w * (0.1 + k * 0.2) + Math.sin(t * 0.2 + k) * w * 0.03
    const shaft = ctx.createLinearGradient(0, 0, 0, h * 0.8)
    shaft.addColorStop(0, 'rgba(165, 243, 252, 0.16)')
    shaft.addColorStop(1, 'rgba(165, 243, 252, 0)')
    ctx.fillStyle = shaft
    ctx.beginPath()
    ctx.moveTo(x - w * 0.03, 0)
    ctx.lineTo(x + w * 0.03, 0)
    ctx.lineTo(x + w * 0.09, h * 0.8)
    ctx.lineTo(x - w * 0.02, h * 0.8)
    ctx.fill()
  }
  for (let i = 0; i < 60; i++) {
    const life = (t * (0.03 + rand(i) * 0.04) + rand(i + 90)) % 1
    const x = rand(i + 40) * w + Math.sin(t * 0.6 + i) * 6
    const y = h * (1 - life)
    ctx.fillStyle = `rgba(207, 250, 254, ${0.4 * Math.sin(life * Math.PI)})`
    ctx.fillRect(x, y, 1.6, 1.6)
  }
}

/** The library on the seabed: rows of shelves glowing amber, lanterns drifting among them. */
function library(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const floor = h * 0.82
  ctx.fillStyle = '#03141f'
  ctx.beginPath()
  ctx.moveTo(0, floor)
  for (let x = 0; x <= w; x += w / 20) ctx.lineTo(x, floor - Math.sin(x * 0.02) * h * 0.02 - rand(x) * h * 0.01)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.fill()
  // Shelves: tall arches in two rows, the far one dimmer.
  for (const [row, scale, alpha] of [[0, 0.7, 0.45], [1, 1, 1]] as const) {
    const count = row ? 6 : 8
    for (let i = 0; i < count; i++) {
      const x = w * ((i + 0.5) / count) + (row ? 0 : w * 0.04)
      const sw = w * 0.075 * scale
      const sh = h * 0.46 * scale
      const base = floor + (row ? h * 0.02 : -h * 0.05)
      ctx.globalAlpha = alpha
      ctx.fillStyle = '#082f49'
      ctx.beginPath()
      ctx.moveTo(x - sw / 2, base)
      ctx.lineTo(x - sw / 2, base - sh)
      ctx.quadraticCurveTo(x, base - sh - sw * 0.6, x + sw / 2, base - sh)
      ctx.lineTo(x + sw / 2, base)
      ctx.fill()
      // The books: short warm lines on each shelf, faintly flickering.
      for (let s = 0; s < 7; s++) {
        const y = base - sh * ((s + 0.6) / 7.4)
        for (let b = 0; b < 6; b++) {
          const flicker = 0.55 + 0.45 * Math.sin(t * 1.3 + i * 3 + s * 2 + b)
          ctx.fillStyle = `rgba(251, 191, 36, ${0.35 + 0.35 * flicker})`
          ctx.fillRect(x - sw * 0.38 + b * sw * 0.13, y - sh * 0.05, sw * 0.08, sh * 0.045)
        }
      }
      ctx.globalAlpha = 1
    }
  }
  // Lanterns: scholars at work, drifting slowly between the stacks.
  for (let i = 0; i < 7; i++) {
    const x = w * rand(i + 70) + Math.sin(t * 0.25 + i * 2) * w * 0.06
    const y = h * (0.45 + rand(i + 80) * 0.3) + Math.sin(t * 0.5 + i) * h * 0.02
    glow(ctx, x, y, h * 0.04, 'rgba(125, 211, 252, 0.8)')
    ctx.fillStyle = '#e0f2fe'
    ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
  }
}

/** 2. A people of the deep: the libraries under their seas, until lime glints break the surface far above. */
const deepLibraries: Shot = {
  still: 4,
  cues: { brood: 'when the Brood came' },
  draw(ctx, w, h, t, at) {
    const came = at.brood ?? 6
    deep(ctx, w, h, t)
    library(ctx, w, h, t)
    // The Brood arriving: lime streaks stabbing down into the water from the surface.
    const arrive = ramp(t, came - 0.3, came + 1.5)
    if (arrive > 0) {
      for (let i = 0; i < 12; i++) {
        const p = ((t - came) * (0.35 + rand(i) * 0.2) + rand(i + 5)) % 1
        if (t < came) continue
        const x = w * (0.08 + rand(i + 9) * 0.84)
        const y = p * h * 0.4
        const g = ctx.createLinearGradient(x, y - h * 0.1, x, y)
        g.addColorStop(0, 'rgba(163, 230, 53, 0)')
        g.addColorStop(1, `rgba(163, 230, 53, ${0.85 * arrive * (1 - p)})`)
        ctx.strokeStyle = g
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(x, y - h * 0.1)
        ctx.lineTo(x, y)
        ctx.stroke()
      }
      // The surface lit sickly green.
      const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.25)
      sheen.addColorStop(0, `rgba(163, 230, 53, ${0.22 * arrive})`)
      sheen.addColorStop(1, 'rgba(163, 230, 53, 0)')
      ctx.fillStyle = sheen
      ctx.fillRect(0, 0, w, h * 0.25)
    }
  },
}

/** 3. Eleven days: a notch lights for each, over a row of ocean worlds; when it is over, two still glow. */
const elevenDays: Shot = {
  still: 9,
  cues: { over: 'When it was over' },
  draw(ctx, w, h, t, at) {
    const over = Math.max(2, at.over ?? 6)
    sky(ctx, w, h, t, { stars: 90, drift: 1 })
    // The days: eleven notches along an arc, lighting one by one until it is over.
    const days = 11
    const lit = clamp(t / over) * days
    for (let d = 0; d < days; d++) {
      const a = Math.PI * (1.15 + (d / (days - 1)) * 0.7)
      const x = w / 2 + Math.cos(a) * w * 0.36
      const y = h * 0.78 + Math.sin(a) * h * 0.62
      const on = clamp(lit - d)
      ctx.fillStyle = on > 0 ? `rgba(163, 230, 53, ${0.3 + 0.7 * on})` : 'rgba(100, 116, 139, 0.35)'
      ctx.beginPath()
      ctx.arc(x, y, 4 + on * 2, 0, Math.PI * 2)
      ctx.fill()
      if (on > 0) glow(ctx, x, y, 14, 'rgba(163, 230, 53, 0.35)', on)
    }
    // The worlds, raided all the while; afterwards only two still lit.
    const survivors = [1, 3]
    const after = ramp(t, over, over + 1.5)
    for (let k = 0; k < 5; k++) {
      const x = w * (0.14 + k * 0.18)
      const y = h * 0.74 + Math.sin(k * 1.7) * h * 0.05
      const r = h * (0.07 + rand(k + 4) * 0.03)
      const survives = survivors.includes(k)
      oceanWorld(ctx, x, y, r, t, survives ? 1 - after * 0.35 : 1 - after * 0.9)
      // Lime sparks striking while the raid lasts.
      if (t < over) {
        for (let i = 0; i < 3; i++) {
          const p = (t * (0.6 + rand(k * 7 + i) * 0.4) + rand(k * 7 + i + 3)) % 1
          glow(ctx, x + (rand(k * 9 + i + Math.floor(t * 0.6 + rand(k * 7 + i + 3))) - 0.5) * r * 1.4, y + (rand(k * 11 + i) - 0.5) * r * 1.4, 7, 'rgba(163, 230, 53, 0.9)', 1 - p)
        }
      }
      // The survivors keep a few lights on their night sides.
      if (survives && after > 0) {
        for (let i = 0; i < 4; i++) glow(ctx, x + (rand(k + i * 5) - 0.2) * r * 0.8, y + (rand(k + i * 3) - 0.3) * r * 0.8, 4, AMBER, after * (0.6 + 0.4 * Math.sin(t * 2 + i)))
      }
    }
  },
}

/** 4. Nauleth: a tide-chart drawing itself under a lamp, a porthole beside it; from "She stayed", the days going by outside. */
const nauleth: Shot = {
  still: 7,
  cues: { stayed: 'She stayed' },
  draw(ctx, w, h, t, at) {
    const stayed = at.stayed ?? 4
    // The cabin: dark wood-brown walls, a warm lamp at the top.
    ctx.fillStyle = '#1c1410'
    ctx.fillRect(0, 0, w, h)
    glow(ctx, w * 0.42, h * 0.08, h * 0.9, 'rgba(251, 191, 36, 0.35)')
    // The porthole: the sea world outside, the light going round as days pass once she has stayed.
    const ox = w * 0.83
    const oy = h * 0.3
    const or = h * 0.16
    ctx.save()
    ctx.beginPath()
    ctx.arc(ox, oy, or, 0, Math.PI * 2)
    ctx.clip()
    const days = Math.max(0, t - stayed) * 0.9
    const daylight = 0.5 + 0.5 * Math.cos(days * Math.PI * 2 * 0.5)
    const water = ctx.createLinearGradient(0, oy - or, 0, oy + or)
    water.addColorStop(0, `rgb(${lerp(8, 56, daylight) | 0}, ${lerp(30, 140, daylight) | 0}, ${lerp(60, 170, daylight) | 0})`)
    water.addColorStop(1, '#021019')
    ctx.fillStyle = water
    ctx.fillRect(ox - or, oy - or, or * 2, or * 2)
    for (let i = 0; i < 12; i++) {
      const life = (t * 0.08 + rand(i)) % 1
      ctx.fillStyle = `rgba(207, 250, 254, ${0.5 * Math.sin(life * Math.PI)})`
      ctx.fillRect(ox - or + rand(i + 3) * or * 2, oy + or - life * or * 2, 1.5, 1.5)
    }
    ctx.restore()
    ctx.strokeStyle = '#a16207'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(ox, oy, or, 0, Math.PI * 2)
    ctx.stroke()
    // The desk, and the chart on it.
    ctx.fillStyle = '#3f2a1c'
    ctx.fillRect(0, h * 0.62, w, h * 0.38)
    const cx = w * 0.1
    const cy = h * 0.36
    const cw = w * 0.6
    const ch = h * 0.5
    ctx.fillStyle = PAGE
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + cw, cy + h * 0.02)
    ctx.lineTo(cx + cw - w * 0.01, cy + ch)
    ctx.lineTo(cx + w * 0.01, cy + ch - h * 0.02)
    ctx.fill()
    // Tide lines, drawn one after another, each a slow wave across the page.
    const lines = 7
    for (let k = 0; k < lines; k++) {
      const drawn = clamp((t - k * 0.9) / 1.6)
      if (drawn <= 0) continue
      ctx.strokeStyle = k % 3 === 0 ? 'rgba(14, 116, 144, 0.85)' : 'rgba(120, 53, 15, 0.6)'
      ctx.lineWidth = k % 3 === 0 ? 1.6 : 1
      ctx.beginPath()
      const y0 = cy + ch * ((k + 1) / (lines + 1))
      const end = cx + w * 0.03 + (cw - w * 0.06) * drawn
      for (let x = cx + w * 0.03; x <= end; x += 3) {
        const y = y0 + Math.sin((x - cx) * 0.035 + k * 0.8) * h * 0.022 + Math.sin((x - cx) * 0.011 + k) * h * 0.012
        if (x === cx + w * 0.03) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    // Her pen, at the end of the line being drawn.
    const k = Math.min(lines - 1, Math.floor(t / 0.9))
    const drawn = clamp((t - k * 0.9) / 1.6)
    if (drawn < 1) {
      const x = cx + w * 0.03 + (cw - w * 0.06) * drawn
      const y = cy + ch * ((k + 1) / (lines + 1)) + Math.sin((x - cx) * 0.035 + k * 0.8) * h * 0.022 + Math.sin((x - cx) * 0.011 + k) * h * 0.012
      ctx.strokeStyle = INK
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + w * 0.04, y - h * 0.12)
      ctx.stroke()
    }
  },
}

export const TIDEBOUND_PROLOGUE: readonly Shot[] = [found, deepLibraries, elevenDays, nauleth]

/** The Patient Mountain: the Lithari's oldest world, a great grey peak under a dusk sky. */
export function mountain(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  sky(ctx, w, h, t, { top: '#0f0a1e', bottom: '#3b2a4a', stars: 80, drift: 0.6 })
  // A rugged outline: a broad envelope roughened by a few waves of different lengths.
  const rough = (x: number, k: number) => Math.sin(x * 0.013 + k) * h * 0.03 + Math.sin(x * 0.041 + k * 2) * h * 0.016 + Math.sin(x * 0.11 + k * 3) * h * 0.006
  // The far range behind, low and dark.
  ctx.fillStyle = '#2a2140'
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let x = 0; x <= w; x += 6) ctx.lineTo(x, h * 0.66 + rough(x, 4) * 1.4)
  ctx.lineTo(w, h)
  ctx.fill()
  const peak = (x: number) => {
    const envelope = Math.max(0, 1 - Math.abs(x - w * 0.55) / (w * 0.55))
    return h * 0.98 - envelope ** 1.3 * h * 0.76 + rough(x, 0) * (0.4 + envelope)
  }
  const g = ctx.createLinearGradient(0, h * 0.2, 0, h)
  g.addColorStop(0, '#cbd5e1')
  g.addColorStop(0.35, '#64748b')
  g.addColorStop(1, '#1e1b2e')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let x = 0; x <= w; x += 4) ctx.lineTo(x, Math.min(h, peak(x)))
  ctx.lineTo(w, h)
  ctx.fill()
  // Couloirs: darker clefts running down from the ridge.
  ctx.strokeStyle = 'rgba(30, 27, 46, 0.45)'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 9; i++) {
    const x0 = w * (0.3 + rand(i + 20) * 0.5)
    const y0 = peak(x0) + h * 0.01
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    let x = x0
    for (let k = 1; k <= 6; k++) {
      x += (x0 < w * 0.55 ? -1 : 1) * w * 0.012 + (rand(i * 9 + k) - 0.5) * w * 0.012
      ctx.lineTo(x, y0 + k * h * (0.03 + rand(i + 40) * 0.02))
    }
    ctx.stroke()
  }
  // Crystal glints catching the dusk on its slopes.
  for (let i = 0; i < 10; i++) {
    const x = w * (0.3 + rand(i + 50) * 0.5)
    const y = Math.min(h, peak(x)) + h * (0.05 + rand(i + 60) * 0.25)
    glow(ctx, x, y, 3.5, AMETHYST, 0.25 + 0.35 * Math.max(0, Math.sin(t * 0.7 + i)))
  }
  return peak
}

/** 1. Nauleth's ship, scorched, comes down on the Patient Mountain's slopes; from where it settles, the archive read aloud. */
const landing: Shot = {
  still: 7,
  cues: { settled: 'settled at last', read: 'read aloud' },
  draw(ctx, w, h, t, at) {
    const settled = at.settled ?? 3
    const read = Math.max(settled + 0.5, at.read ?? 5)
    const peak = mountain(ctx, w, h, t)
    const lx = w * 0.4
    const ly = peak(lx) - h * 0.02
    // The ship's descent: from the upper left to its landing place, arriving as it settles.
    const p = ramp(t, 0, settled)
    const x = lerp(-w * 0.05, lx, p)
    const y = lerp(h * 0.05, ly, p)
    // A trail of smoke from the scorched hull.
    for (let i = 0; i < 30; i++) {
      const back = i / 30
      const q = Math.max(0, p - back * 0.4)
      const sx = lerp(-w * 0.05, lx, q) + Math.sin(t + i) * 3
      const sy = lerp(h * 0.05, ly, q) - back * h * 0.04
      glow(ctx, sx, sy, 6 + back * 14, 'rgba(100, 116, 139, 0.5)', (1 - back) * 0.6 * (1 - ramp(t, settled, settled + 4)))
    }
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(lerp(0.5, 0, p))
    ctx.fillStyle = '#cbd5e1'
    ctx.beginPath()
    ctx.ellipse(0, 0, w * 0.035, h * 0.018, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#44403c'
    ctx.fillRect(-w * 0.03, -h * 0.004, w * 0.025, h * 0.01)
    ctx.restore()
    glow(ctx, x + w * 0.01, y, h * 0.03, 'rgba(94, 234, 212, 0.8)')
    // The reading: slow rings rising from the ship over the mountain.
    for (let k = 0; k < 4; k++) {
      const phase = ((t - read) * 0.35 + k / 4) % 1
      if (t < read) break
      ctx.strokeStyle = `rgba(254, 243, 199, ${(1 - phase) * 0.5})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(lx, ly, phase * w * 0.3, phase * h * 0.12, 0, Math.PI, Math.PI * 2)
      ctx.stroke()
    }
  },
}

/** 2. The archive's last page writing itself, the Dominion's night, stopping mid-sentence; then the question, rings going out. */
const lastPage: Shot = {
  still: 8,
  cues: { stops: 'mid-sentence', question: 'What did you see?' },
  draw(ctx, w, h, t, at) {
    const stops = at.stops ?? 5
    const question = Math.max(stops + 0.5, at.question ?? 7)
    ctx.fillStyle = '#0f0a07'
    ctx.fillRect(0, 0, w, h)
    glow(ctx, w / 2, h * 0.45, w * 0.55, 'rgba(251, 191, 36, 0.18)')
    // The page.
    const px = w * 0.22
    const py = h * 0.1
    const pw = w * 0.56
    const ph = h * 0.8
    ctx.fillStyle = PAGE
    ctx.fillRect(px, py, pw, ph)
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)'
    ctx.lineWidth = 1
    ctx.strokeRect(px + 6, py + 6, pw - 12, ph - 12)
    // Lines of writing: strokes of varying length, written at a steady pace until the text breaks off.
    const lines = 9
    const lineW = pw * 0.8
    const perLine = stops / (lines - 0.45)
    let cursor: [number, number] = [px + pw * 0.1, py + ph * 0.12]
    for (let l = 0; l < lines; l++) {
      const y = py + ph * (0.12 + (l / lines) * 0.8)
      const length = l === lines - 1 ? 0.55 : 1
      const written = clamp((Math.min(t, stops) - l * perLine) / perLine) * length
      if (written <= 0) break
      // Words: dashes with gaps.
      let x = px + pw * 0.1
      const end = px + pw * 0.1 + lineW * written
      let word = 0
      ctx.fillStyle = 'rgba(120, 53, 15, 0.7)'
      while (x < end) {
        const ww = lineW * (0.04 + rand(l * 31 + word) * 0.08)
        ctx.fillRect(x, y - 1, Math.min(ww, end - x), 1.6)
        x += ww + lineW * 0.025
        word++
      }
      cursor = [end + 4, y]
    }
    // The cursor where it broke off, blinking; the question sends rings out from it.
    if (t >= stops) {
      const blink = Math.sin((t - stops) * Math.PI * 2 * 0.9) > 0 ? 1 : 0.15
      ctx.fillStyle = `rgba(14, 116, 144, ${blink})`
      ctx.fillRect(cursor[0], cursor[1] - 8, 3, 12)
    }
    if (t >= question) {
      glow(ctx, cursor[0], cursor[1], h * 0.08, 'rgba(94, 234, 212, 0.6)', ramp(t, question, question + 0.6))
      for (let k = 0; k < 3; k++) {
        const phase = ((t - question) * 0.4 + k / 3) % 1
        ctx.strokeStyle = `rgba(94, 234, 212, ${(1 - phase) * 0.6})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(cursor[0], cursor[1], phase * w * 0.45, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  },
}

/** 3. A library worth defending: the libraries in the deep again, a dome of light rising over them. */
const defended: Shot = {
  still: 7,
  cues: { defend: 'worth defending' },
  draw(ctx, w, h, t, at) {
    const defend = at.defend ?? 3
    deep(ctx, w, h, t)
    library(ctx, w, h, t)
    // The dome: a bright arc rising from the seabed over the stacks, shimmering once up.
    const rise = ramp(t, defend - 0.5, defend + 2)
    if (rise > 0) {
      const cx = w / 2
      const cy = h * 0.84
      const rx = w * 0.52
      const ry = h * 0.62 * rise
      const g = ctx.createRadialGradient(cx, cy, ry * 0.2, cx, cy, Math.max(rx, ry))
      g.addColorStop(0, 'rgba(94, 234, 212, 0)')
      g.addColorStop(0.85, `rgba(94, 234, 212, ${0.08 * rise})`)
      g.addColorStop(1, 'rgba(94, 234, 212, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = `rgba(153, 246, 228, ${0.55 * rise})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2)
      ctx.stroke()
      // A shimmer running over it.
      const s = ((t - defend) * 0.25) % 1
      if (t > defend) glow(ctx, cx + Math.cos(Math.PI + s * Math.PI) * rx, cy + Math.sin(Math.PI + s * Math.PI) * ry, h * 0.06, 'rgba(204, 251, 241, 0.8)', rise)
    }
    // The Tidebound's own lights, gathered at its edge: guardians now as well as scholars.
    for (let i = 0; i < 6; i++) {
      const x = w * (0.05 + i * 0.18)
      const y = h * 0.84 - Math.sin((x / w) * Math.PI) * h * 0.62 * rise
      if (rise > 0.5) glow(ctx, x, y, 8, 'rgba(125, 211, 252, 0.9)', rise * (0.6 + 0.4 * Math.sin(t * 1.5 + i)))
    }
  },
}

/** 4. Deep inside the Patient Mountain: layers of stone, a crystal that has not moved in a century, beginning to listen. */
const listening: Shot = {
  still: 7,
  cues: { listen: 'to listen' },
  draw(ctx, w, h, t, at) {
    const listen = at.listen ?? 3
    // The rock: banded layers, darker the deeper.
    for (let k = 0; k < 9; k++) {
      const y = (k / 9) * h
      const shade = lerp(68, 18, k / 8)
      ctx.fillStyle = `rgb(${shade + 6}, ${shade}, ${shade + 16})`
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.01 + k * 1.3) * h * 0.025)
      ctx.lineTo(w, h)
      ctx.lineTo(0, h)
      ctx.fill()
    }
    // Faint sound reaching down from the surface, the reading far above.
    for (let k = 0; k < 3; k++) {
      const phase = (t * 0.2 + k / 3) % 1
      ctx.strokeStyle = `rgba(254, 243, 199, ${(1 - phase) * 0.12})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(w / 2, -h * 0.1, w * 0.2 + phase * w * 0.3, h * 0.1 + phase * h * 0.55, 0, 0, Math.PI)
      ctx.stroke()
    }
    // A hollow in the rock, deep down, where it has sat for a century.
    const cx = w / 2
    const cy = h * 0.76
    const hollow = ctx.createRadialGradient(cx, cy - h * 0.12, h * 0.02, cx, cy - h * 0.1, h * 0.34)
    hollow.addColorStop(0, '#0b0814')
    hollow.addColorStop(0.75, '#120d1f')
    hollow.addColorStop(1, 'rgba(18, 13, 31, 0)')
    ctx.fillStyle = hollow
    ctx.beginPath()
    ctx.ellipse(cx, cy - h * 0.1, w * 0.26, h * 0.3, 0, 0, Math.PI * 2)
    ctx.fill()
    // The crystal: a cluster of tall facets, dark, then glowing from within as it begins to listen.
    const wake = ramp(t, listen, listen + 4)
    const pulse = wake * (0.6 + 0.4 * Math.sin((t - listen) * 1.2))
    glow(ctx, cx, cy, h * 0.3, 'rgba(192, 132, 252, 0.5)', pulse)
    const facets = [
      [-0.11, 0.16, 0.045],
      [0.11, 0.18, 0.045],
      [-0.06, 0.27, 0.06],
      [0.06, 0.3, 0.06],
      [0, 0.4, 0.075],
      [-0.16, 0.08, 0.035],
      [0.16, 0.09, 0.035],
    ] as const
    for (const [dx, height, width] of facets) {
      const x = cx + dx * w
      const top = cy - height * h
      const g = ctx.createLinearGradient(x, top, x, cy)
      g.addColorStop(0, `rgba(${lerp(71, 233, wake) | 0}, ${lerp(60, 213, wake) | 0}, ${lerp(90, 255, wake) | 0}, 1)`)
      g.addColorStop(1, '#1e1530')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x - width * w * 0.5, cy)
      ctx.lineTo(x - width * w * 0.5, top + width * h * 0.6)
      ctx.lineTo(x, top)
      ctx.lineTo(x + width * w * 0.5, top + width * h * 0.6)
      ctx.lineTo(x + width * w * 0.5, cy)
      ctx.fill()
    }
    // Dust shaken loose as it stirs, very slowly.
    for (let i = 0; i < 20; i++) {
      const life = ((t - listen) * 0.15 + rand(i)) % 1
      if (t < listen) break
      ctx.fillStyle = `rgba(203, 213, 225, ${0.5 * (1 - life) * wake})`
      ctx.fillRect(cx + (rand(i + 4) - 0.5) * w * 0.3, cy - h * 0.2 + life * h * 0.3, 1.5, 1.5)
    }
  },
}

export const TIDEBOUND_EPILOGUE: readonly Shot[] = [landing, lastPage, defended, listening]

