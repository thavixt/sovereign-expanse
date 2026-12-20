// The Thorn Brood's cinematics: their prologue (the Dominion, the Quieting, the lab, the hatching)
// and their epilogue (the cage opening, the weapon deciding for itself, the core stirring, the first
// raid on the Tidebound). One shot for each paragraph of `campaign.prologue.brood` / `epilogue.brood`.
import type { Shot } from './cinematic'
import { clamp, dominionEye, glow, lerp, planet, ramp, rand, sky } from './paint'

const PALE = '#f1f5f9'
const LIME = '#a3e635'
const SAND_LIGHT = '#fbbf24'
const SAND_DARK = '#92400e'

/** 1. The Pale Dominion at its height: white worlds, ships of light between them, a city of white stone. */
const dominion: Shot = {
  still: 4,
  draw(ctx, w, h, t) {
    sky(ctx, w, h, t, { drift: 3 })
    const worlds = [
      [0.22, 0.32, 0.07],
      [0.58, 0.2, 0.05],
      [0.82, 0.48, 0.08],
      [0.4, 0.55, 0.04],
    ] as const
    // Ships tracing light between the worlds.
    for (let k = 0; k < 16; k++) {
      const a = worlds[k % worlds.length]
      const b = worlds[(k + 1 + (k % 3)) % worlds.length]
      const phase = (t * (0.08 + rand(k) * 0.06) + rand(k + 50)) % 1
      const point = (p: number) => {
        const mx = (a[0] + b[0]) / 2 + (rand(k + 9) - 0.5) * 0.2
        const my = (a[1] + b[1]) / 2 - 0.12
        const x = (1 - p) ** 2 * a[0] + 2 * (1 - p) * p * mx + p ** 2 * b[0]
        const y = (1 - p) ** 2 * a[1] + 2 * (1 - p) * p * my + p ** 2 * b[1]
        return [x * w, y * h] as const
      }
      const [x0, y0] = point(Math.max(0, phase - 0.06))
      const [x1, y1] = point(phase)
      const g = ctx.createLinearGradient(x0, y0, x1, y1)
      g.addColorStop(0, 'rgba(241, 245, 249, 0)')
      g.addColorStop(1, 'rgba(241, 245, 249, 0.9)')
      ctx.strokeStyle = g
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
    }
    for (const [x, y, r] of worlds) {
      glow(ctx, x * w, y * h, r * h * 2.4, 'rgba(241, 245, 249, 0.25)')
      planet(ctx, x * w, y * h, r * h, '#ffffff', '#64748b')
    }
    // The city of white stone along the bottom, drifting slowly past: two rows of towers, the far
    // one dimmer, each a slender shaft with a needle on top and a light at its tip.
    for (const [row, depth] of [[0, 0.55], [1, 1]] as const) {
      const pan = (t * (3 + row * 4)) % w
      let x = -pan
      for (let i = 0; x < w + 40; i++) {
        const seed = i * 13 + row * 101
        const tw = w * (0.012 + rand(seed) * 0.022) * (0.7 + row * 0.3)
        const height = h * (0.07 + rand(seed + 1) ** 1.6 * 0.3) * (0.65 + row * 0.35)
        const top = h - height
        const g = ctx.createLinearGradient(0, top, 0, h)
        g.addColorStop(0, row ? '#f8fafc' : '#cbd5e1')
        g.addColorStop(1, '#1e293b')
        ctx.globalAlpha = depth
        ctx.fillStyle = g
        ctx.fillRect(x, top, tw, height)
        ctx.beginPath()
        ctx.moveTo(x, top)
        ctx.lineTo(x + tw / 2, top - height * 0.18)
        ctx.lineTo(x + tw, top)
        ctx.fill()
        ctx.globalAlpha = 1
        if (row) glow(ctx, x + tw / 2, top - height * 0.18, tw * 1.6, 'rgba(255, 255, 255, 0.7)', 0.7)
        x += tw + w * (0.004 + rand(seed + 2) * 0.03)
      }
    }
  },
}

/** 2. The singing machines: rings of light pulsing in time across many worlds, then all going dark as the narrator says so. */
const quieting: Shot = {
  still: 2.6,
  cues: { silent: 'every machine fell silent' },
  draw(ctx, w, h, t, at) {
    const quietAt = at.silent ?? 5
    sky(ctx, w, h, t, { stars: 110, drift: 1 })
    const nodes = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.3
      const r = 0.3 + rand(i + 20) * 0.08
      return [0.5 + Math.cos(a) * r * (h / w) * 1.5, 0.5 + Math.sin(a) * r] as const
    })
    const singing = t < quietAt
    // The threads between them.
    ctx.strokeStyle = singing ? 'rgba(241, 245, 249, 0.18)' : 'rgba(100, 116, 139, 0.12)'
    ctx.lineWidth = 1
    for (let i = 0; i < nodes.length; i++) {
      const [x0, y0] = nodes[i]
      const [x1, y1] = nodes[(i + 1) % nodes.length]
      ctx.beginPath()
      ctx.moveTo(x0 * w, y0 * h)
      ctx.lineTo(x1 * w, y1 * h)
      ctx.stroke()
    }
    for (const [x, y] of nodes) {
      if (singing) {
        // Three rings, in time on every world: one song.
        for (let k = 0; k < 3; k++) {
          const phase = (t * 0.7 + k / 3) % 1
          ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - phase) * 0.55})`
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(x * w, y * h, 6 + phase * h * 0.1, 0, Math.PI * 2)
          ctx.stroke()
        }
        glow(ctx, x * w, y * h, h * 0.05, 'rgba(255, 255, 255, 0.9)')
      } else {
        ctx.fillStyle = '#1e293b'
        ctx.beginPath()
        ctx.arc(x * w, y * h, 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // The moment the song stops: one white flash, then the dark.
    const flash = singing ? 0 : clamp(1 - (t - quietAt) / 0.5)
    if (flash > 0) {
      ctx.fillStyle = `rgba(241, 245, 249, ${flash * 0.55})`
      ctx.fillRect(0, 0, w, h)
    }
  },
}

/** The laboratory on the rim: pale walls, a bed of warm sand, a dead white sky, seen at `zoom`. */
function laboratory(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, zoom: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5)
  sky.addColorStop(0, '#e2e8f0')
  sky.addColorStop(1, '#64748b')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(0, h * 0.5, w, h * 0.5)
  ctx.save()
  ctx.translate(w / 2, h * 0.62)
  ctx.scale(zoom, zoom)
  ctx.translate(-w / 2, -h * 0.62)
  const back = { l: w * 0.24, r: w * 0.76, top: h * 0.28, base: h * 0.5 }
  const front = { l: w * 0.04, r: w * 0.96, base: h * 0.97 }
  // The floor: warm sand, glowing from within.
  const sand = ctx.createRadialGradient(w / 2, h * 0.74, 4, w / 2, h * 0.74, w * 0.5)
  sand.addColorStop(0, SAND_LIGHT)
  sand.addColorStop(1, SAND_DARK)
  ctx.fillStyle = sand
  ctx.beginPath()
  ctx.moveTo(back.l, back.base)
  ctx.lineTo(back.r, back.base)
  ctx.lineTo(front.r, front.base)
  ctx.lineTo(front.l, front.base)
  ctx.fill()
  // The walls: the back one facing us, the side ones slanting away.
  const wall = (points: [number, number][], light: string, dark: string) => {
    const g = ctx.createLinearGradient(0, back.top, 0, front.base)
    g.addColorStop(0, light)
    g.addColorStop(1, dark)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(...points[0])
    for (const p of points.slice(1)) ctx.lineTo(...p)
    ctx.fill()
  }
  wall([[back.l, back.top], [back.r, back.top], [back.r, back.base], [back.l, back.base]], '#f8fafc', '#94a3b8')
  wall([[front.l, back.top - h * 0.1], [back.l, back.top], [back.l, back.base], [front.l, front.base]], '#cbd5e1', '#475569')
  wall([[back.r, back.top], [front.r, back.top - h * 0.1], [front.r, front.base], [back.r, back.base]], '#cbd5e1', '#475569')
  dominionEye(ctx, w / 2, (back.top + back.base) / 2, h * 0.06, '#64748b', 0.7)
  // Heat rising from the sand.
  for (let i = 0; i < 40; i++) {
    const life = (t * (0.15 + rand(i) * 0.1) + rand(i + 40)) % 1
    const x = lerp(w * 0.15, w * 0.85, rand(i + 80)) + Math.sin(t + i) * 4
    const y = lerp(h * 0.92, h * 0.55, life)
    ctx.fillStyle = `rgba(251, 191, 36, ${(1 - life) * 0.35})`
    ctx.fillRect(x, y, 2, 2)
  }
  ctx.restore()
}

/** 3. The laboratory, still running, the sand kept warm for a thousand years. */
const lab: Shot = {
  still: 3,
  draw(ctx, w, h, t) {
    laboratory(ctx, w, h, t, 1 + Math.min(t, 12) * 0.006)
  },
}

/** A thorny body: a dark round shape with spikes, glowing faintly lime. */
function thorns(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  glow(ctx, x, y, r * 3, 'rgba(163, 230, 53, 0.35)')
  ctx.fillStyle = '#1a2e05'
  ctx.strokeStyle = LIME
  ctx.lineWidth = 1.2
  ctx.beginPath()
  const spikes = 11
  for (let i = 0; i <= spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2 + Math.sin(t * 0.8) * 0.04
    const rr = i % 2 === 0 ? r * (1.5 + rand(i) * 0.4) : r * 0.85
    const px = x + Math.cos(a) * rr
    const py = y + Math.sin(a) * rr * 0.8
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

/** 4. The sand begins to move (as the narrator says so): ripples, a mound, and Firstborn breaking through. */
const hatching: Shot = {
  still: 9,
  cues: { moves: 'began to move' },
  draw(ctx, w, h, t, at) {
    const moves = at.moves ?? 2
    laboratory(ctx, w, h, t, 1.08)
    const cx = w / 2
    const cy = h * 0.74
    // Ripples spreading from where it stirs.
    for (let k = 0; k < 4; k++) {
      const phase = ((t * 0.5 + k / 4) % 1) * ramp(t, 0, 1.5)
      ctx.strokeStyle = `rgba(254, 243, 199, ${(1 - phase) * 0.5})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(cx, cy, 10 + phase * w * 0.25, 4 + phase * h * 0.08, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // The mound rising, then Firstborn pushing up through it.
    const mound = ramp(t, moves, moves + 2)
    if (mound > 0) {
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, w * 0.07)
      g.addColorStop(0, SAND_LIGHT)
      g.addColorStop(1, 'rgba(146, 64, 14, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(cx, cy, w * 0.07, h * 0.035 * mound + 2, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    const breaks = moves + 2.2
    const rise = ramp(t, breaks, breaks + 2)
    if (rise > 0) {
      const breathe = 1 + Math.sin(t * 2) * 0.04 * ramp(t, breaks + 2, breaks + 2.8)
      thorns(ctx, cx, cy - h * 0.09 * rise, h * 0.06 * rise * breathe, t)
      // Sand thrown up as it breaks through.
      for (let i = 0; i < 24; i++) {
        const life = clamp((t - breaks - rand(i) * 0.4) / 1.4)
        if (life <= 0 || life >= 1) continue
        const a = -Math.PI / 2 + (rand(i + 7) - 0.5) * 2.2
        const v = h * (0.18 + rand(i + 13) * 0.15)
        const x = cx + Math.cos(a) * v * life
        const y = cy + Math.sin(a) * v * life + h * 0.35 * life * life
        ctx.fillStyle = `rgba(251, 191, 36, ${1 - life})`
        ctx.fillRect(x, y, 2.4, 2.4)
      }
    }
  },
}

export const BROOD_PROLOGUE: readonly Shot[] = [dominion, quieting, lab, hatching]

/** The cage seen from above: eight pale wall segments around the sand, the swarm inside. */
function cageAndSwarm(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  sky(ctx, w, h, t, { drift: 1 })
  const cx = w / 2
  const cy = h / 2
  const cage = Math.min(w, h) * 0.2
  // Segment k goes dark at this time.
  const darkAt = (k: number) => 0.6 + k * 0.45
  const segments = 8
  for (let k = 0; k < segments; k++) {
    const a0 = (k / segments) * Math.PI * 2
    const a1 = ((k + 1) / segments) * Math.PI * 2 - 0.08
    const lit = t < darkAt(k)
    ctx.strokeStyle = lit ? PALE : 'rgba(71, 85, 105, 0.35)'
    ctx.lineWidth = lit ? 4 : 2
    ctx.beginPath()
    ctx.arc(cx, cy, cage, a0, a1)
    ctx.stroke()
    if (lit) glow(ctx, cx + Math.cos((a0 + a1) / 2) * cage, cy + Math.sin((a0 + a1) / 2) * cage, 14, 'rgba(241, 245, 249, 0.4)')
  }
  // The swarm: inside the cage, then out through every wall gone dark, like ink in water.
  for (let i = 0; i < 320; i++) {
    const a = rand(i) * Math.PI * 2
    const segment = Math.floor(((a % (Math.PI * 2)) / (Math.PI * 2)) * segments)
    const free = t - darkAt(segment)
    const inner = cage * (0.15 + rand(i + 300) * 0.75)
    const outward = free > 0 ? free * h * (0.04 + rand(i + 600) * 0.06) : 0
    const wobble = Math.sin(t * 1.3 + i) * 4 + Math.sin(t * 0.7 + i * 3) * outward * 0.08
    const r = inner + outward
    const x = cx + Math.cos(a + wobble * 0.01) * r + wobble
    const y = cy + Math.sin(a + wobble * 0.01) * r * 0.9
    const fade = clamp(1 - outward / (h * 0.9))
    ctx.fillStyle = `rgba(163, 230, 53, ${0.35 + 0.5 * fade})`
    ctx.fillRect(x, y, 2, 2)
  }
}

/** 1. The cage stands empty: its walls going dark one by one, the swarm spreading out across the rim. */
const cageOpens: Shot = { still: 6, draw: cageAndSwarm }

/** 2. A weapon that decided for itself: the Dominion's mark fading as the swarm gathers over it. */
const decided: Shot = {
  still: 7,
  cues: { mother: 'The Brood-Mother', decided: 'decided for herself' },
  draw(ctx, w, h, t, at) {
    // The swarm gathers from the Brood-Mother's name to her decision, the mark fading under it.
    const from = at.mother ?? 0.5
    const until = Math.max(from + 1, at.decided ?? 5)
    sky(ctx, w, h, t, { stars: 90, drift: 1 })
    const cx = w / 2
    const cy = h / 2
    const eye = h * 0.22
    dominionEye(ctx, cx, cy, eye, PALE, lerp(0.85, 0.12, ramp(t, from * 0.5, until + 2)))
    const gather = ramp(t, from, until)
    const ring = eye * 0.9
    for (let i = 0; i < 360; i++) {
      const a = rand(i) * Math.PI * 2 + t * (0.15 + rand(i + 9) * 0.1)
      const scatter = Math.max(w, h) * (0.3 + rand(i + 17) * 0.5)
      const settled = ring * (0.75 + rand(i + 33) * 0.5) * (1 + Math.sin(t * 1.6) * 0.03 * ramp(t, until, until + 1))
      const r = lerp(scatter, settled, gather)
      ctx.fillStyle = `rgba(163, 230, 53, ${0.3 + 0.55 * gather})`
      ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85, 2, 2)
    }
    glow(ctx, cx, cy, ring * 1.4, 'rgba(163, 230, 53, 0.18)', gather)
  },
}

/** 3. Far away, at the galaxy's core, something old stirring. */
const coreStirs: Shot = {
  still: 3,
  cues: { felt: 'felt the cage open', stirred: 'stirred' },
  draw(ctx, w, h, t, at) {
    const felt = at.felt ?? 1.5
    const stirred = at.stirred ?? 4.5
    sky(ctx, w, h, t, { stars: 60, drift: 0.5 })
    const cx = w / 2
    const cy = h / 2
    const spin = t * 0.025
    for (let i = 0; i < 700; i++) {
      const arm = i % 2
      const d = rand(i) ** 0.7
      const a = d * 4.2 + arm * Math.PI + spin + (rand(i + 5) - 0.5) * 0.5
      const r = d * Math.min(w, h) * 0.46
      const x = cx + Math.cos(a) * r * 1.35
      const y = cy + Math.sin(a) * r * 0.55
      const a2 = 0.25 + 0.5 * (1 - d)
      ctx.fillStyle = `rgba(${lerp(148, 226, 1 - d) | 0}, ${lerp(163, 232, 1 - d) | 0}, 240, ${a2})`
      ctx.fillRect(x, y, 1.4, 1.4)
    }
    glow(ctx, cx, cy, h * 0.12, 'rgba(241, 245, 249, 0.55)')
    // Two slow pulses from the very centre, the second stronger: as it feels the cage open, and stirs.
    for (const [start, strength] of [[felt, 0.5], [stirred, 0.85]] as const) {
      const p = (t - start) / 3
      if (p <= 0 || p >= 1) continue
      ctx.strokeStyle = `rgba(241, 245, 249, ${(1 - p) * strength})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(cx, cy, p * w * 0.45, p * h * 0.2, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    glow(ctx, cx, cy, h * 0.06, 'rgba(255, 255, 255, 0.9)', ramp(t, stirred, stirred + 1.5) * 0.8)
  },
}

/** 4. The first raid beyond the rim: Brood ships streaking toward an ocean world, smoke rising. */
const raid: Shot = {
  still: 8,
  cues: { smoke: 'in the smoke' },
  draw(ctx, w, h, t, at) {
    sky(ctx, w, h, t, { drift: 2 })
    const px = w * 0.68
    const py = h * 0.55
    const pr = h * 0.32
    glow(ctx, px, py, pr * 1.35, 'rgba(45, 212, 191, 0.35)')
    planet(ctx, px, py, pr, '#5eead4', '#0c4a6e')
    // Cloud bands drifting across the ocean.
    ctx.save()
    ctx.beginPath()
    ctx.arc(px, py, pr, 0, Math.PI * 2)
    ctx.clip()
    for (let k = 0; k < 5; k++) {
      const y = py - pr + (k + 0.5) * ((pr * 2) / 5)
      ctx.fillStyle = 'rgba(240, 253, 250, 0.12)'
      ctx.fillRect(px - pr + ((t * 6 + k * 40) % (pr * 2)) - pr, y, pr * 1.4, pr * 0.06)
    }
    ctx.restore()
    // Smoke from where the raiders strike, thickening until the narrator's last words.
    const smoke = ramp(t, 3, Math.max(4, at.smoke ?? 9))
    for (let i = 0; i < 50; i++) {
      const life = (t * 0.12 + rand(i)) % 1
      const a = Math.PI * (0.85 + rand(i + 11) * 0.5)
      const sx = px + Math.cos(a) * pr * 0.95
      const sy = py + Math.sin(a) * pr * 0.95 - life * h * 0.12
      glow(ctx, sx + Math.sin(t + i) * 6, sy, 8 + life * 16, 'rgba(100, 116, 139, 0.5)', (1 - life) * smoke * 0.6)
    }
    // The raiders: streaks of lime from the left, in waves, each striking the planet's rim. A cycle:
    // the streak flies in (travel 0–1), its head meets the rim (1), its tail drains into the impact
    // while the flash blooms and fades (1–1.3).
    const len = w * 0.08
    for (let i = 0; i < 14; i++) {
      const travel = ((t * 0.22 + rand(i) + i * 0.071) % 1) * 1.3
      const x0 = -w * 0.1
      const y0 = h * (0.25 + rand(i + 21) * 0.5)
      // The impact: a point on the planet's left rim.
      const a = Math.PI + (rand(i + 31) - 0.5) * 1.3
      const x1 = px + Math.cos(a) * pr
      const y1 = py + Math.sin(a) * pr
      const total = Math.hypot(x1 - x0, y1 - y0)
      const head = Math.min(travel, 1) * total
      const tail = Math.min(Math.max(0, travel * total - len), total)
      if (tail < head) {
        const at = (d: number) => [lerp(x0, x1, d / total), lerp(y0, y1, d / total)] as const
        const [hx, hy] = at(head)
        const [tx, ty] = at(tail)
        const g = ctx.createLinearGradient(tx, ty, hx, hy)
        g.addColorStop(0, 'rgba(163, 230, 53, 0)')
        g.addColorStop(1, 'rgba(163, 230, 53, 0.95)')
        ctx.strokeStyle = g
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(tx, ty)
        ctx.lineTo(hx, hy)
        ctx.stroke()
      }
      if (travel >= 1) {
        const k = (travel - 1) / 0.3
        glow(ctx, x1, y1, 8 + k * 14, 'rgba(254, 240, 138, 0.9)', 1 - k)
      }
    }
  },
}

export const BROOD_EPILOGUE: readonly Shot[] = [cageOpens, decided, coreStirs, raid]
