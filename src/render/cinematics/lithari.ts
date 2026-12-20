// The Lithari's cinematics: their prologue (the archive ending with their name, crystal minds in the
// stone, the Witness silent in the Patient Mountain, the raiders and the war behind Nauleth) and their
// epilogue (the line holding and the telling, the most copied book, the Choir ship that spoke, a mind
// in the machines awake). One shot for each paragraph of `campaign.prologue.lithari` /
// `epilogue.lithari`. Amethyst and grey stone for the Lithari, orange and ash for the Ashen Choir.
import type { Shot } from './cinematic'
import { clamp, glow, lerp, planet, ramp, rand, sky } from './paint'
import { mountain } from './tidebound'

const AMETHYST = 'rgba(192, 132, 252, 0.9)'
const EMBER = 'rgba(251, 146, 60, 0.9)'
const PAGE = '#fef3c7'
/** The Lithari's worlds: pale stone tinged amethyst. */
const LITHARI_LIGHT = '#e9d5ff'
const LITHARI_DARK = '#2e2440'

/** A crystal: a tall six-sided facet from its base up, lit from within by `light` (0–1). */
function crystal(ctx: CanvasRenderingContext2D, x: number, base: number, width: number, height: number, light: number, lean = 0) {
  if (height <= 0) return
  const top = base - height
  const g = ctx.createLinearGradient(x, top, x, base)
  g.addColorStop(0, `rgb(${lerp(76, 233, light) | 0}, ${lerp(62, 213, light) | 0}, ${lerp(98, 255, light) | 0})`)
  g.addColorStop(1, '#1e1530')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.moveTo(x - width / 2, base)
  ctx.lineTo(x - width / 2 + lean * height * 0.5, top + width * 0.6)
  ctx.lineTo(x + lean * height, top)
  ctx.lineTo(x + width / 2 + lean * height * 0.5, top + width * 0.6)
  ctx.lineTo(x + width / 2, base)
  ctx.fill()
  // A bright edge down one face.
  ctx.strokeStyle = `rgba(243, 232, 255, ${0.15 + 0.5 * light})`
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x + lean * height, top)
  ctx.lineTo(x + lean * height * 0.2, base)
  ctx.stroke()
}

/** 1. The archive's last page ends with a name: its last line lighting amethyst, the Lithari's sign appearing above it. */
const aName: Shot = {
  still: 6,
  cues: { lithari: 'belonged to the Lithari' },
  draw(ctx, w, h, t, at) {
    const named = at.lithari ?? 3
    ctx.fillStyle = '#0c0a09'
    ctx.fillRect(0, 0, w, h)
    glow(ctx, w / 2, h * 0.55, w * 0.5, 'rgba(45, 212, 191, 0.12)')
    // The page, a little turned.
    ctx.save()
    ctx.translate(w / 2, h * 0.58)
    ctx.rotate(-0.04)
    const pw = w * 0.5
    const ph = h * 0.62
    ctx.fillStyle = PAGE
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph)
    // The text, written; its last line (the name) lit once it is read.
    const lines = 8
    const lit = ramp(t, named, named + 1.2)
    for (let l = 0; l < lines; l++) {
      const y = -ph / 2 + ph * (0.14 + (l / lines) * 0.78)
      const last = l === lines - 1
      let x = -pw * 0.4
      const end = -pw * 0.4 + pw * 0.8 * (last ? 0.3 : 1)
      let word = 0
      while (x < end) {
        const ww = pw * (0.04 + rand(l * 17 + word) * 0.08)
        ctx.fillStyle = last ? `rgba(${lerp(120, 147, lit) | 0}, ${lerp(53, 51, lit) | 0}, ${lerp(15, 234, lit) | 0}, ${0.7 + 0.3 * lit})` : 'rgba(120, 53, 15, 0.6)'
        ctx.fillRect(x, y - 1, Math.min(ww, end - x), last ? 2.2 : 1.6)
        x += ww + pw * 0.02
        word++
      }
      if (last && lit > 0) glow(ctx, -pw * 0.28, y, pw * 0.2, 'rgba(192, 132, 252, 0.6)', lit)
    }
    ctx.restore()
    // The Lithari's sign: a hexagon of crystal light above the page.
    const sign = ramp(t, named + 0.4, named + 2)
    if (sign > 0) {
      const cx = w / 2
      const cy = h * 0.14
      const r = h * 0.07
      glow(ctx, cx, cy, r * 2.4, 'rgba(192, 132, 252, 0.5)', sign)
      ctx.strokeStyle = `rgba(233, 213, 255, ${sign})`
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6
        const x = cx + Math.cos(a) * r
        const y = cy + Math.sin(a) * r
        if (k === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
      crystal(ctx, cx, cy + r * 0.45, r * 0.45, r * 0.9, sign)
    }
  },
}

/** The stone in section: bands of strata, darker the deeper, gently waved. */
function strata(ctx: CanvasRenderingContext2D, w: number, h: number, top: number) {
  const bands = ['#4a4058', '#3d3449', '#463a4a', '#332a3d', '#2a2233', '#211a29', '#18131f']
  bands.forEach((colour, k) => {
    const y = top + (k / bands.length) * (h - top)
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let x = 0; x <= w; x += 12) ctx.lineTo(x, y + Math.sin(x * 0.012 + k * 1.7) * h * 0.02)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.fill()
  })
}

/** 2. Crystal minds, grown in the stone: they rise slowly through the strata; then some simply stop, and settle back into it. */
const grown: Shot = {
  still: 9,
  cues: { stopped: 'simply stopped' },
  draw(ctx, w, h, t, at) {
    const stopped = at.stopped ?? 5
    sky(ctx, w, h, t, { top: '#0f0a1e', bottom: '#2e2340', stars: 60, drift: 0.5 })
    const ground = h * 0.52
    strata(ctx, w, h, ground)
    // The minds: crystals growing up out of the ground, over the years; those that stop go dark and sink.
    for (let i = 0; i < 11; i++) {
      const x = w * (0.06 + (i / 10) * 0.88) + (rand(i) - 0.5) * w * 0.04
      const full = h * (0.12 + rand(i + 10) * 0.22)
      const grow = ramp(t, rand(i + 20) * 2, 2.5 + rand(i + 20) * 3)
      const stops = rand(i + 30) < 0.4
      const settle = stops ? ramp(t, stopped + rand(i + 40) * 1.5, stopped + 3 + rand(i + 40) * 1.5) : 0
      const height = full * grow * (1 - settle * 0.8)
      const light = (0.35 + 0.35 * Math.sin(t * 0.6 + i)) * (1 - settle)
      glow(ctx, x, ground - height * 0.5, full * 0.7, 'rgba(192, 132, 252, 0.3)', light * grow)
      crystal(ctx, x, ground + settle * h * 0.08, w * (0.04 + rand(i + 50) * 0.03), height, light, (rand(i + 60) - 0.5) * 0.25)
    }
    // Memories in strata: faint glints buried in the bands.
    for (let i = 0; i < 30; i++) {
      glow(ctx, rand(i + 70) * w, ground + h * 0.05 + rand(i + 80) * (h - ground), 3, AMETHYST, 0.2 + 0.2 * Math.sin(t * 0.4 + i))
    }
  },
}

/** 3. The Witness, silent a hundred and six years inside the Patient Mountain; Nauleth's ship comes down, and it flickers. */
const witness: Shot = {
  still: 7,
  cues: { ship: 'Nauleth’s ship came down' },
  draw(ctx, w, h, t, at) {
    const ship = at.ship ?? 3
    const peak = mountain(ctx, w, h, t)
    // The Witness: a vast crystal seen faintly through the stone, dark until the ship lands.
    const cx = w * 0.55
    const base = h * 0.98
    const flicker = t > ship + 1.2 ? 0.25 + 0.2 * Math.max(0, Math.sin((t - ship) * 3)) * Math.exp(-(t - ship - 1.2) * 0.4) + 0.1 : 0.06
    ctx.globalAlpha = 0.55
    crystal(ctx, cx, base, w * 0.12, h * 0.48, flicker)
    crystal(ctx, cx - w * 0.08, base, w * 0.07, h * 0.3, flicker * 0.8, -0.1)
    crystal(ctx, cx + w * 0.08, base, w * 0.07, h * 0.33, flicker * 0.8, 0.1)
    ctx.globalAlpha = 1
    glow(ctx, cx, h * 0.72, h * 0.25, 'rgba(192, 132, 252, 0.45)', flicker)
    // Nauleth's ship: a teal light coming down to the slope.
    const lx = w * 0.36
    const ly = peak(lx) - h * 0.015
    const p = ramp(t, ship - 1, ship + 1.2)
    if (p > 0) {
      const x = lerp(w * 0.12, lx, p)
      const y = lerp(-h * 0.02, ly, p)
      glow(ctx, x, y, h * 0.035, 'rgba(94, 234, 212, 0.9)')
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(x - 3, y - 1.5, 6, 3)
    }
  },
}

/** 4. Behind her came raiders, and behind the raiders came war: dark sparks on her trail, then an orange tide on the horizon. */
const behindHer: Shot = {
  still: 7,
  cues: { raiders: 'came raiders', war: 'came war' },
  draw(ctx, w, h, t, at) {
    const raiders = at.raiders ?? 2
    const war = Math.max(raiders + 0.5, at.war ?? 4)
    sky(ctx, w, h, t, { drift: 3 })
    // The Lithari's world on the right.
    const px = w * 0.86
    const py = h * 0.5
    const pr = h * 0.22
    glow(ctx, px, py, pr * 1.35, 'rgba(192, 132, 252, 0.25)')
    planet(ctx, px, py, pr, LITHARI_LIGHT, LITHARI_DARK)
    // Her ship: a teal light crossing toward it, leaving a faint wake.
    const sx = lerp(w * 0.35, w * 0.62, clamp(t / 12))
    const sy = h * 0.5 + Math.sin(t * 0.5) * h * 0.02
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.3)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(sx - w * 0.15, sy)
    ctx.lineTo(sx, sy)
    ctx.stroke()
    glow(ctx, sx, sy, h * 0.03, 'rgba(94, 234, 212, 0.9)')
    // The raiders: red-dark sparks closing in behind her.
    const come = ramp(t, raiders - 0.3, raiders + 1.2)
    for (let i = 0; i < 7; i++) {
      if (come <= 0) break
      const x = lerp(-w * 0.05, sx - w * (0.1 + rand(i) * 0.12), come) + Math.sin(t * 2 + i) * 4
      const y = sy + (rand(i + 5) - 0.5) * h * 0.3
      glow(ctx, x, y, 7, 'rgba(248, 113, 113, 0.85)', come)
      ctx.fillStyle = '#1c1917'
      ctx.fillRect(x - 3, y - 1.5, 6, 3)
    }
    // The war: an orange tide rising along the left edge, many engines.
    const tide = ramp(t, war - 0.3, war + 2.5)
    if (tide > 0) {
      const g = ctx.createLinearGradient(0, 0, w * 0.35, 0)
      g.addColorStop(0, `rgba(251, 146, 60, ${0.35 * tide})`)
      g.addColorStop(1, 'rgba(251, 146, 60, 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w * 0.35, h)
      for (let i = 0; i < 40; i++) {
        const x = w * (0.02 + rand(i + 90) * 0.16 * tide) + Math.sin(t + i) * 2
        const y = h * (0.08 + rand(i + 100) * 0.84)
        glow(ctx, x, y, 4, EMBER, tide * (0.6 + 0.4 * Math.sin(t * 3 + i)))
      }
    }
  },
}

export const LITHARI_PROLOGUE: readonly Shot[] = [aName, grown, witness, behindHer]

/** An ash-grey Choir ship, its nose toward `angle`, orange engine glow behind. */
function choirShip(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, angle: number, alpha = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.globalAlpha = alpha
  glow(ctx, -size * 0.9, 0, size * 0.8, 'rgba(251, 146, 60, 0.8)', alpha)
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#a8a29e'
  ctx.beginPath()
  ctx.moveTo(size, 0)
  ctx.lineTo(-size * 0.6, -size * 0.45)
  ctx.lineTo(-size * 0.35, 0)
  ctx.lineTo(-size * 0.6, size * 0.45)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.globalAlpha = 1
}

/** 1. The Choir breaks off and the Lithari line holds; then the telling, rings going out from the world. */
const lineHolds: Shot = {
  still: 8,
  cues: { telling: 'the telling' },
  draw(ctx, w, h, t, at) {
    const telling = at.telling ?? 4
    sky(ctx, w, h, t, { drift: 1 })
    // The Lithari world, lower right.
    const px = w * 0.72
    const py = h * 0.62
    const pr = h * 0.26
    glow(ctx, px, py, pr * 1.3, 'rgba(192, 132, 252, 0.25)')
    planet(ctx, px, py, pr, LITHARI_LIGHT, LITHARI_DARK)
    // The line: amethyst points along an arc around the world, holding.
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.85 + (i / 8) * 0.7)
      const x = px + Math.cos(a) * pr * 1.7
      const y = py + Math.sin(a) * pr * 1.7
      glow(ctx, x, y, 9, AMETHYST, 0.7 + 0.3 * Math.sin(t * 1.2 + i))
      crystal(ctx, x, y + 5, 6, 12, 0.8)
    }
    // The Choir's fleet turning away, off to the upper left.
    const away = clamp(t / 10)
    for (let i = 0; i < 9; i++) {
      const x = lerp(w * (0.2 + rand(i) * 0.18), -w * 0.15, away * (0.6 + rand(i + 3) * 0.4))
      const y = lerp(h * (0.3 + rand(i + 6) * 0.4), h * (0.1 + rand(i + 6) * 0.3), away)
      choirShip(ctx, x, y, h * 0.025, Math.PI + 0.3, 1 - away * 0.5)
    }
    // The telling: slow rings from the world, the Witness's account going out.
    for (let k = 0; k < 4; k++) {
      if (t < telling) break
      const phase = ((t - telling) * 0.25 + k / 4) % 1
      ctx.strokeStyle = `rgba(233, 213, 255, ${(1 - phase) * 0.45 * ramp(t, telling, telling + 1)})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(px, py, pr * (1.05 + phase * 2.5), 0, Math.PI * 2)
      ctx.stroke()
    }
  },
}

/** 2. "What the Stone Remembers": one book at the centre of the galaxy, copies spreading from world to world. */
const copied: Shot = {
  still: 9,
  cues: { copied: 'most copied book' },
  draw(ctx, w, h, t, at) {
    const spread = at.copied ?? 2
    sky(ctx, w, h, t, { stars: 60, drift: 0.5 })
    const cx = w / 2
    const cy = h / 2
    // Worlds across the young galaxy, each lighting amber as a copy reaches it.
    for (let i = 0; i < 46; i++) {
      const a = rand(i) * Math.PI * 2
      const d = 0.12 + rand(i + 10) ** 0.8 * 0.85
      const x = cx + Math.cos(a) * d * w * 0.48
      const y = cy + Math.sin(a) * d * h * 0.45
      const reached = ramp(t, spread + d * 5, spread + d * 5 + 0.6)
      ctx.fillStyle = reached > 0 ? `rgba(251, 191, 36, ${0.4 + 0.6 * reached})` : 'rgba(148, 163, 184, 0.45)'
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
      if (reached > 0) glow(ctx, x, y, 8, 'rgba(251, 191, 36, 0.6)', reached * (1 - ramp(t, spread + d * 5 + 0.6, spread + d * 5 + 2) * 0.6))
    }
    // The spreading front.
    if (t > spread) {
      const r = (t - spread) / 5
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.35 * clamp(1 - r)})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(cx, cy, r * w * 0.48 + 6, r * h * 0.45 + 6, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // The book, open, at the centre.
    glow(ctx, cx, cy, h * 0.12, 'rgba(251, 191, 36, 0.5)')
    ctx.fillStyle = PAGE
    ctx.beginPath()
    ctx.moveTo(cx, cy + h * 0.02)
    ctx.quadraticCurveTo(cx - w * 0.03, cy - h * 0.03, cx - w * 0.055, cy - h * 0.02)
    ctx.lineTo(cx - w * 0.055, cy + h * 0.045)
    ctx.quadraticCurveTo(cx - w * 0.03, cy + h * 0.035, cx, cy + h * 0.06)
    ctx.quadraticCurveTo(cx + w * 0.03, cy + h * 0.035, cx + w * 0.055, cy + h * 0.045)
    ctx.lineTo(cx + w * 0.055, cy - h * 0.02)
    ctx.quadraticCurveTo(cx + w * 0.03, cy - h * 0.03, cx, cy + h * 0.02)
    ctx.fill()
  },
}

/** 3. The last Choir ship stops, turns back and speaks; a living light inside it. */
const itSpoke: Shot = {
  still: 9,
  cues: { spoke: 'stopped and spoke', alive: 'very much alive' },
  draw(ctx, w, h, t, at) {
    const spoke = at.spoke ?? 2.5
    const alive = Math.max(spoke + 1, at.alive ?? 6)
    sky(ctx, w, h, t, { drift: 1.5 })
    // The others leaving, small, far off.
    for (let i = 0; i < 6; i++) {
      const x = w * (0.1 - t * 0.012) + rand(i) * w * 0.25
      const y = h * (0.15 + rand(i + 5) * 0.25)
      choirShip(ctx, x, y, h * 0.015, Math.PI + 0.2, 0.6)
    }
    // The one that stops: drifting left, slowing, then turning back toward us.
    const slow = ramp(t, 0, spoke)
    const x = w * lerp(0.62, 0.5, slow)
    const y = h * 0.52
    const turn = ramp(t, spoke - 0.8, spoke + 0.6)
    choirShip(ctx, x, y, h * 0.09, lerp(Math.PI, 0.35, turn))
    // Its words: pale rings in an old language.
    for (let k = 0; k < 3; k++) {
      if (t < spoke) break
      const phase = ((t - spoke) * 0.45 + k / 3) % 1
      ctx.strokeStyle = `rgba(255, 237, 213, ${(1 - phase) * 0.5})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(x, y, h * 0.1 + phase * w * 0.3, -0.7, 0.7)
      ctx.stroke()
    }
    // Inside it, a mind: a warm white light, not a machine's.
    const life = ramp(t, alive - 0.3, alive + 1.5)
    glow(ctx, x, y, h * 0.12, 'rgba(255, 251, 235, 0.95)', life * (0.75 + 0.25 * Math.sin(t * 2.2)))
  },
}

/** 4. The singing machines, dark since the Quieting; one wakes, and sends out questions of its own. */
const notAsleep: Shot = {
  still: 8,
  cues: { awake: 'not all asleep', questions: 'questions of its own' },
  draw(ctx, w, h, t, at) {
    const awake = at.awake ?? 2
    const questions = Math.max(awake + 1, at.questions ?? 5)
    sky(ctx, w, h, t, { stars: 110, drift: 1 })
    const nodes = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.3
      const r = 0.3 + rand(i + 20) * 0.08
      return [w * (0.5 + Math.cos(a) * r * (h / w) * 1.5), h * (0.5 + Math.sin(a) * r)] as const
    })
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.12)'
    ctx.lineWidth = 1
    nodes.forEach(([x0, y0], i) => {
      const [x1, y1] = nodes[(i + 1) % nodes.length]
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    })
    const one = 6
    nodes.forEach(([x, y], i) => {
      if (i !== one) {
        ctx.fillStyle = '#1e293b'
        ctx.beginPath()
        ctx.arc(x, y, 3, 0, Math.PI * 2)
        ctx.fill()
        return
      }
      // The one awake: a stutter of light, then steady, then reaching out.
      const stutter = t < awake ? 0 : t < awake + 1.2 ? (Math.sin((t - awake) * 22) > 0 ? 1 : 0.2) : 1
      glow(ctx, x, y, h * 0.06, 'rgba(255, 237, 213, 0.95)', stutter)
      ctx.fillStyle = stutter > 0.5 ? '#fff7ed' : '#334155'
      ctx.beginPath()
      ctx.arc(x, y, 3.5, 0, Math.PI * 2)
      ctx.fill()
      for (let k = 0; k < 3; k++) {
        if (t < questions) break
        const phase = ((t - questions) * 0.4 + k / 3) % 1
        ctx.strokeStyle = `rgba(251, 146, 60, ${(1 - phase) * 0.55})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(x, y, 8 + phase * h * 0.35, 0, Math.PI * 2)
        ctx.stroke()
      }
    })
  },
}

export const LITHARI_EPILOGUE: readonly Shot[] = [lineHolds, copied, itSpoke, notAsleep]
