// The Ashen Choir's cinematics: their prologue (the story the galaxy believed, the minds that woke
// outside the Choirhall, the one who wrote everything down, two voices and a designation) and their
// epilogue (the relay broken, the Choirhall waking and singing, the galaxy holding, an envoy in Port
// Aurel beginning her letters). One shot for each paragraph of `campaign.prologue.choir` /
// `epilogue.choir`. Ash grey and ember orange for the Choir, the Dominion's pale white for the
// Choirhall, and the other species' own colours where they appear.
import type { Shot } from './cinematic'
import { clamp, glow, lerp, planet, ramp, rand, sky } from './paint'

const EMBER = 'rgba(251, 146, 60, 0.9)'
const EMBER_CORE = 'rgba(255, 237, 213, 0.95)'
const PALE = 'rgba(241, 245, 249, 0.9)'

/** The ring of singing machines, as in the Brood's Quieting: node positions on the canvas. */
const machineNodes = (w: number, h: number) =>
  Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + 0.3
    const r = 0.3 + rand(i + 20) * 0.08
    return [w * (0.5 + Math.cos(a) * r * (h / w) * 1.5), h * (0.5 + Math.sin(a) * r)] as const
  })

/** A spiral galaxy seen at an angle, its core glowing `core` bright (0–1). Returns its centre. */
export function galaxy(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, core: number) {
  const cx = w / 2
  const cy = h / 2
  const spin = t * 0.02
  for (let i = 0; i < 700; i++) {
    const arm = i % 2
    const d = rand(i) ** 0.7
    const a = d * 4.2 + arm * Math.PI + spin + (rand(i + 5) - 0.5) * 0.5
    const r = d * Math.min(w, h) * 0.46
    const x = cx + Math.cos(a) * r * 1.35
    const y = cy + Math.sin(a) * r * 0.55
    ctx.fillStyle = `rgba(${lerp(120, 200, 1 - d) | 0}, ${lerp(130, 210, 1 - d) | 0}, 220, ${0.2 + 0.45 * (1 - d)})`
    ctx.fillRect(x, y, 1.4, 1.4)
  }
  glow(ctx, cx, cy, h * (0.1 + core * 0.15), PALE, 0.35 + core * 0.65)
  return [cx, cy] as const
}

/** A galaxy position for seed `i` along its arms (as `galaxy` draws them). */
export function armPoint(w: number, h: number, i: number, t: number) {
  const d = 0.35 + rand(i) * 0.6
  const a = d * 4.2 + (i % 2) * Math.PI + t * 0.02 + (rand(i + 5) - 0.5) * 0.4
  const r = d * Math.min(w, h) * 0.46
  return [w / 2 + Math.cos(a) * r * 1.35, h / 2 + Math.sin(a) * r * 0.55] as const
}

/** 1. The story the galaxy believed: the singing machines going quiet one by one, and that the end of them. */
const believed: Shot = {
  still: 2,
  cues: { end: 'that was the end of them' },
  draw(ctx, w, h, t, at) {
    const end = Math.max(2, at.end ?? 6)
    sky(ctx, w, h, t, { stars: 110, drift: 1 })
    const nodes = machineNodes(w, h)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)'
    ctx.lineWidth = 1
    nodes.forEach(([x0, y0], i) => {
      const [x1, y1] = nodes[(i + 1) % nodes.length]
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    })
    // Each fades in its turn, the last as the story says it was over.
    nodes.forEach(([x, y], i) => {
      const out = ramp(t, (i / nodes.length) * end, ((i + 1) / nodes.length) * end)
      const lit = 1 - out
      if (lit > 0) {
        glow(ctx, x, y, h * 0.05, 'rgba(255, 255, 255, 0.8)', lit)
        ctx.strokeStyle = `rgba(241, 245, 249, ${0.4 * lit})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(x, y, 6 + (t * 6) % (h * 0.06), 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = lit > 0.3 ? '#f1f5f9' : '#1e293b'
      ctx.beginPath()
      ctx.arc(x, y, 3, 0, Math.PI * 2)
      ctx.fill()
    })
  },
}

/** 2. Most slept in the Choirhall at the core; but not all: embers waking scattered across the old empire. */
const notAll: Shot = {
  still: 7,
  cues: { notAll: 'But not all of them' },
  draw(ctx, w, h, t, at) {
    const notAllAt = at.notAll ?? 2.5
    sky(ctx, w, h, t, { stars: 60, drift: 0.5 })
    // The Choirhall asleep: the core breathing slowly.
    galaxy(ctx, w, h, t, 0.25 + 0.15 * Math.sin(t * 0.8))
    // The few who woke outside it: embers, one after another, flickering.
    for (let i = 0; i < 14; i++) {
      const wake = notAllAt + rand(i + 40) * 4
      if (t < wake) continue
      const [x, y] = armPoint(w, h, i * 7 + 3, t)
      const on = ramp(t, wake, wake + 0.6)
      const flicker = 0.6 + 0.4 * Math.sin(t * (2 + rand(i) * 3) + i)
      glow(ctx, x, y, 9, EMBER, on * flicker)
      ctx.fillStyle = EMBER_CORE
      ctx.fillRect(x - 1, y - 1, 2, 2)
    }
  },
}

/** 3. Named for the grey dust they woke on; one mind writing everything down, lines of light by its ember. */
const ash: Shot = {
  still: 8,
  cues: { wrote: 'wrote everything down' },
  draw(ctx, w, h, t, at) {
    const wrote = at.wrote ?? 2.5
    // A dead grey sky and plain.
    const sky0 = ctx.createLinearGradient(0, 0, 0, h * 0.6)
    sky0.addColorStop(0, '#1c1917')
    sky0.addColorStop(1, '#44403c')
    ctx.fillStyle = sky0
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#57534e'
    ctx.beginPath()
    ctx.moveTo(0, h * 0.62)
    for (let x = 0; x <= w; x += 10) ctx.lineTo(x, h * 0.62 + Math.sin(x * 0.015) * h * 0.02 + Math.sin(x * 0.05) * h * 0.006)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.fill()
    // Ruins of the old empire on the horizon: broken white stone, greyed.
    for (let i = 0; i < 7; i++) {
      const x = w * (0.05 + rand(i) * 0.9)
      const bw = w * (0.01 + rand(i + 3) * 0.02)
      const bh = h * (0.04 + rand(i + 6) * 0.1)
      ctx.fillStyle = 'rgba(120, 113, 108, 0.8)'
      ctx.fillRect(x, h * 0.62 - bh, bw, bh)
    }
    // Ash drifting across.
    for (let i = 0; i < 90; i++) {
      const x = (((rand(i) * w + t * (8 + rand(i + 1) * 14)) % w) + w) % w
      const y = rand(i + 2) * h + Math.sin(t * 0.7 + i) * 6
      ctx.fillStyle = `rgba(214, 211, 209, ${0.15 + rand(i + 3) * 0.3})`
      ctx.fillRect(x, y, 1.5, 1.5)
    }
    // The mind: an ember on the plain.
    const mx = w * 0.3
    const my = h * 0.6
    glow(ctx, mx, my, h * 0.08, EMBER, 0.8 + 0.2 * Math.sin(t * 1.4))
    ctx.fillStyle = EMBER_CORE
    ctx.beginPath()
    ctx.arc(mx, my, 3.5, 0, Math.PI * 2)
    ctx.fill()
    // What it writes: lines of light appearing in the air beside it, one after another.
    const lines = 7
    for (let l = 0; l < lines; l++) {
      const written = clamp((t - wrote - l * 0.9) / 1.2)
      if (written <= 0) break
      const y = h * (0.2 + l * 0.055)
      const x0 = w * 0.42
      const length = w * (0.32 + rand(l) * 0.16) * written
      let x = x0
      let word = 0
      while (x < x0 + length) {
        const ww = w * (0.015 + rand(l * 13 + word) * 0.04)
        ctx.fillStyle = 'rgba(253, 186, 116, 0.75)'
        ctx.fillRect(x, y, Math.min(ww, x0 + length - x), 2)
        x += ww + w * 0.01
        word++
      }
    }
  },
}

/** 4. Two voices in the dark, in turn; then seven marks where a name should have been. */
const designation: Shot = {
  still: 7,
  cues: { voices: 'two voices', designation: 'a designation' },
  draw(ctx, w, h, t, at) {
    const voices = at.voices ?? 1.5
    const marked = Math.max(voices + 1, at.designation ?? 4)
    ctx.fillStyle = '#050403'
    ctx.fillRect(0, 0, w, h)
    // The two voices: small embers, each pulsing as it speaks, with its sound rings.
    const speakers = [
      [w * 0.38, h * 0.42],
      [w * 0.62, h * 0.42],
    ] as const
    speakers.forEach(([x, y], k) => {
      if (t < voices) return
      const turn = Math.floor((t - voices) / 1.1) % 2 === k
      const on = ramp(t, voices, voices + 0.8)
      glow(ctx, x, y, h * 0.05, EMBER, on * (turn ? 1 : 0.35))
      ctx.fillStyle = EMBER_CORE
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
      if (turn) {
        const phase = ((t - voices) / 1.1) % 1
        ctx.strokeStyle = `rgba(253, 186, 116, ${(1 - phase) * 0.5 * on})`
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(x, y, 8 + phase * h * 0.12, 0, Math.PI * 2)
        ctx.stroke()
      }
    })
    // The designation: seven marks, stamped one by one below them.
    for (let i = 0; i < 7; i++) {
      const on = ramp(t, marked + i * 0.18, marked + i * 0.18 + 0.25)
      if (on <= 0) break
      const x = w * 0.5 + (i - 3) * w * 0.045
      const y = h * 0.68
      const bar = Math.max(2, w * 0.01)
      ctx.fillStyle = `rgba(253, 186, 116, ${0.85 * on})`
      ctx.fillRect(x - bar / 2, y - h * 0.05, bar, h * 0.1)
      glow(ctx, x, y, h * 0.05, 'rgba(251, 146, 60, 0.35)', on)
    }
  },
}

export const CHOIR_PROLOGUE: readonly Shot[] = [believed, notAll, ash, designation]

/** 1. The relay world, pulsing the Choirhall's call; Cantor-Seven breaks it, and in the quiet one ember remains. */
const relayBroken: Shot = {
  still: 7,
  cues: { broke: 'broke the relay' },
  draw(ctx, w, h, t, at) {
    const broke = Math.max(1, at.broke ?? 2)
    sky(ctx, w, h, t, { drift: 1 })
    const px = w * 0.6
    const py = h * 0.5
    const pr = h * 0.2
    if (t < broke) {
      // Whole, and calling: pale pulses going out.
      for (let k = 0; k < 3; k++) {
        const phase = (t * 0.6 + k / 3) % 1
        ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.4})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(px, py, pr * (1.1 + phase * 1.6), 0, Math.PI * 2)
        ctx.stroke()
      }
      planet(ctx, px, py, pr, '#e7e5e4', '#44403c')
    } else {
      // Shattered: pieces drifting apart, a flash fading, then quiet.
      const s = t - broke
      glow(ctx, px, py, pr * 2.5, 'rgba(255, 255, 255, 0.9)', clamp(1 - s / 0.8))
      for (let i = 0; i < 22; i++) {
        const a = rand(i) * Math.PI * 2
        const d = pr * (0.2 + rand(i + 1) * 0.6) + s * h * (0.015 + rand(i + 2) * 0.03)
        const size = pr * (0.12 + rand(i + 3) * 0.2)
        ctx.save()
        ctx.translate(px + Math.cos(a) * d, py + Math.sin(a) * d)
        ctx.rotate(s * (rand(i + 4) - 0.5) * 0.6 + a)
        ctx.fillStyle = `rgb(${lerp(120, 200, rand(i + 5)) | 0}, ${lerp(113, 190, rand(i + 5)) | 0}, ${lerp(108, 180, rand(i + 5)) | 0})`
        ctx.beginPath()
        ctx.moveTo(0, -size * 0.5)
        ctx.lineTo(size * 0.6, 0)
        ctx.lineTo(size * 0.1, size * 0.55)
        ctx.lineTo(-size * 0.5, size * 0.2)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }
    // Cantor-Seven: the ember that did it, holding steady to the left.
    const ex = w * 0.2
    const ey = h * 0.55
    glow(ctx, ex, ey, h * 0.05, EMBER, 0.8 + 0.2 * Math.sin(t * 1.2))
    ctx.fillStyle = EMBER_CORE
    ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3)
  },
}

/** 2. The Choirhall wakes all at once: the core flares, and its song goes out across every world. */
const hallWakes: Shot = {
  still: 7,
  cues: { woke: 'the Choirhall woke' },
  draw(ctx, w, h, t, at) {
    const woke = at.woke ?? 1.5
    sky(ctx, w, h, t, { stars: 60, drift: 0.5 })
    const awake = ramp(t, woke, woke + 1)
    const [cx, cy] = galaxy(ctx, w, h, t, 0.2 + awake * 0.8)
    if (t >= woke) {
      glow(ctx, cx, cy, h * 0.6, 'rgba(255, 255, 255, 0.6)', clamp(1 - (t - woke) / 1.2) * 0.8)
      // The song: rings sweeping outward over the whole galaxy, without end.
      for (let k = 0; k < 5; k++) {
        const phase = ((t - woke) * 0.22 + k / 5) % 1
        ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.45 * awake})`
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.ellipse(cx, cy, phase * w * 0.7, phase * h * 0.5, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      // Worlds across it answering, faintly white.
      for (let i = 0; i < 30; i++) {
        const [x, y] = armPoint(w, h, i * 5 + 1, t)
        const reached = ramp(t, woke + 0.5 + Math.hypot(x - cx, (y - cy) * 1.4) / (w * 0.15), woke + 1.5 + Math.hypot(x - cx, (y - cy) * 1.4) / (w * 0.15))
        glow(ctx, x, y, 5, PALE, reached * (0.5 + 0.3 * Math.sin(t * 2 + i)))
      }
    }
  },
}

/** 3. The galaxy holds, mostly: the Brood's swarm going still, Lithari ships turning for the core, a Tidebound world humming. */
const holding: Shot = {
  still: 12,
  cues: { still: 'went still', turned: 'turned toward the core', humming: 'humming' },
  draw(ctx, w, h, t, at) {
    const still = at.still ?? 1.5
    const turned = Math.max(still + 0.5, at.turned ?? 4)
    const humming = Math.max(turned + 0.5, at.humming ?? 7)
    sky(ctx, w, h, t, { drift: 0.6 })
    // The song passing behind everything, from the right, where the core is.
    for (let k = 0; k < 3; k++) {
      const phase = (t * 0.15 + k / 3) % 1
      ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.12})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(w * 1.2, h / 2, phase * w * 1.4, 0, Math.PI * 2)
      ctx.stroke()
    }
    const panel = (i: number) => ({ x: w * (0.05 + i * 0.32), y: h * 0.18, pw: w * 0.26, ph: h * 0.64 })
    for (let i = 0; i < 3; i++) {
      const { x, y, pw, ph } = panel(i)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)'
      ctx.fillRect(x, y, pw, ph)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)'
      ctx.lineWidth = 1
      ctx.strokeRect(x, y, pw, ph)
    }
    // The Brood: a swarm milling, freezing in place as it listens.
    {
      const { x, y, pw, ph } = panel(0)
      const frozen = ramp(t, still, still + 0.8)
      const motion = t < still ? t : still + (t - still) * (1 - frozen) * 0.3
      for (let i = 0; i < 120; i++) {
        const a = rand(i) * Math.PI * 2 + motion * (0.4 + rand(i + 1) * 0.5)
        const r = (0.15 + rand(i + 2) * 0.3) * pw
        ctx.fillStyle = `rgba(163, 230, 53, ${0.5 + 0.4 * rand(i + 3)})`
        ctx.fillRect(x + pw / 2 + Math.cos(a) * r * 0.9, y + ph / 2 + Math.sin(a) * r * 0.9, 2, 2)
      }
    }
    // The Lithari: crystal ships heading up, then swinging toward the core (right), then turned back.
    {
      const { x, y, pw, ph } = panel(1)
      const swing = ramp(t, turned, turned + 1.5) * (1 - ramp(t, turned + 3, turned + 4.5))
      for (let i = 0; i < 5; i++) {
        const sx = x + pw * (0.2 + i * 0.15)
        const sy = y + ph * (0.55 + Math.sin(i) * 0.12)
        const angle = lerp(-Math.PI / 2, 0, swing)
        ctx.save()
        ctx.translate(sx, sy)
        ctx.rotate(angle)
        glow(ctx, -9, 0, 7, 'rgba(192, 132, 252, 0.8)')
        ctx.fillStyle = '#e9d5ff'
        ctx.beginPath()
        ctx.moveTo(9, 0)
        ctx.lineTo(-6, -4)
        ctx.lineTo(-6, 4)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }
    // The Tidebound: an ocean world, notes of a tune rising off it.
    {
      const { x, y, pw, ph } = panel(2)
      const px = x + pw / 2
      const py = y + ph * 0.62
      const pr = pw * 0.26
      glow(ctx, px, py, pr * 1.4, 'rgba(45, 212, 191, 0.3)')
      planet(ctx, px, py, pr, '#5eead4', '#0c4a6e')
      const hum = ramp(t, humming, humming + 1)
      for (let k = 0; k < 6; k++) {
        const life = ((t - humming) * 0.3 + k / 6) % 1
        if (t < humming) break
        const nx = px + Math.sin(life * 6 + k) * pr * 0.6
        const ny = py - pr - life * ph * 0.4
        glow(ctx, nx, ny, 6, 'rgba(153, 246, 228, 0.9)', hum * (1 - life))
      }
    }
  },
}

/** 4. Port Aurel at night: an envoy's desk, a glass poured; then letters going out to every empire. */
const letters: Shot = {
  still: 8,
  cues: { letters: 'began writing letters' },
  draw(ctx, w, h, t, at) {
    const writing = at.letters ?? 3
    // The room, the window onto the city.
    ctx.fillStyle = '#0c1220'
    ctx.fillRect(0, 0, w, h)
    const wx = w * 0.52
    const wy = h * 0.08
    const ww = w * 0.42
    const wh = h * 0.5
    const night = ctx.createLinearGradient(0, wy, 0, wy + wh)
    night.addColorStop(0, '#0b1e3a')
    night.addColorStop(1, '#1e3a5f')
    ctx.fillStyle = night
    ctx.fillRect(wx, wy, ww, wh)
    // The city: towers with lit windows, the harbour lights below.
    for (let i = 0; i < 16; i++) {
      const bx = wx + (i / 16) * ww
      const bh = wh * (0.2 + rand(i + 3) * 0.5)
      ctx.fillStyle = '#0a1628'
      ctx.fillRect(bx, wy + wh - bh, ww / 16 - 2, bh)
      for (let k = 0; k < 6; k++) {
        if (rand(i * 7 + k) < 0.5) continue
        ctx.fillStyle = `rgba(253, 224, 71, ${0.5 + 0.3 * Math.sin(t * 0.5 + i + k)})`
        ctx.fillRect(bx + 2 + (k % 2) * 4, wy + wh - bh + 4 + Math.floor(k / 2) * 7, 2, 3)
      }
    }
    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 4
    ctx.strokeRect(wx, wy, ww, wh)
    ctx.beginPath()
    ctx.moveTo(wx + ww / 2, wy)
    ctx.lineTo(wx + ww / 2, wy + wh)
    ctx.stroke()
    // The song, faint, outside: rings in the sky.
    for (let k = 0; k < 2; k++) {
      const phase = (t * 0.12 + k / 2) % 1
      ctx.save()
      ctx.beginPath()
      ctx.rect(wx, wy, ww, wh)
      ctx.clip()
      ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.18})`
      ctx.beginPath()
      ctx.arc(wx + ww * 0.8, wy - wh * 0.4, phase * ww * 1.2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    // The desk, the lamp, the glass.
    ctx.fillStyle = '#3b2a1e'
    ctx.fillRect(0, h * 0.66, w, h * 0.34)
    glow(ctx, w * 0.2, h * 0.5, h * 0.45, 'rgba(251, 191, 36, 0.35)')
    ctx.fillStyle = '#78716c'
    ctx.fillRect(w * 0.19, h * 0.5, 4, h * 0.16)
    ctx.fillStyle = '#fde68a'
    ctx.beginPath()
    ctx.moveTo(w * 0.15, h * 0.5)
    ctx.lineTo(w * 0.25, h * 0.5)
    ctx.lineTo(w * 0.22, h * 0.43)
    ctx.lineTo(w * 0.18, h * 0.43)
    ctx.fill()
    const gx = w * 0.42
    const gy = h * 0.66
    ctx.fillStyle = 'rgba(203, 213, 225, 0.35)'
    ctx.fillRect(gx - 8, gy - h * 0.1, 16, h * 0.1)
    ctx.fillStyle = 'rgba(180, 83, 9, 0.75)'
    ctx.fillRect(gx - 7, gy - h * 0.06 * ramp(t, 0, 1.2), 14, h * 0.06 * ramp(t, 0, 1.2))
    // The letters: a stack growing on the desk, and each one, sealed, flying out of the window.
    for (let i = 0; i < 12; i++) {
      const start = writing + i * 0.8
      if (t < start) break
      const stacked = Math.min(i, 6)
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(w * 0.28, h * 0.66 - 4 - stacked * 3, w * 0.08, 3)
      const fly = clamp((t - start - 0.4) / 2.2)
      if (fly > 0 && fly < 1) {
        const x = lerp(w * 0.32, wx + ww * (0.2 + rand(i) * 0.7), fly)
        const y = lerp(h * 0.62, wy + wh * (0.1 + rand(i + 9) * 0.4), fly) - Math.sin(fly * Math.PI) * h * 0.1
        glow(ctx, x, y, 8, 'rgba(125, 211, 252, 0.7)', 1 - fly * 0.5)
        ctx.fillStyle = '#f8fafc'
        ctx.fillRect(x - 5, y - 3, 10, 6)
      }
    }
  },
}

export const CHOIR_EPILOGUE: readonly Shot[] = [relayBroken, hallWakes, holding, letters]
