// The Cinematics tab of the dev gallery (scripts/dev-gallery.mjs): every cinematic, drawn by the
// game's own code (src/render/cinematics/), beside the narration it goes with (en-us.json), to play,
// slow down, scrub, step shot by shot and see as reduced motion shows it; and a contact sheet of every
// shot at a few moments, to compare them at a glance (also `?sheet` in the address opens them all).
// Each card plays and pauses on its own, one at a time (playing one pauses the others). Playing, it
// sounds as the game does: the story music, and with Narration on (kept between visits) the text read
// aloud from its recordings (npm run narration), the voice leading the shots, each holding until its
// paragraph has been read. A seek reads on from its shot.
// A text with a paragraph not recorded (or changed since) plays silently: its card says so.
import {
  drawCinematic,
  drawShotAt,
  NARRATION_PACE,
  narratedDurations,
  SCENES,
  sceneCues,
  shotDurations,
  shotStart,
  timeAt,
  voicePause,
  type Cues,
  type Scene,
} from '../../src/render/cinematics/cinematic'
import { audioContext, unlockAudio } from '../../src/audio/engine'
import { playMusic } from '../../src/audio/music'
import { fullRecording, marksFor, narrate } from '../../src/audio/narration'
import { DEFAULT_SETTINGS } from '../../src/settings'
import en from '../../src/i18n/en-us.json'

const WIDTH = 640
const HEIGHT = 400
/** How long the last shot plays on the scrubber before it simply holds. */
const TAIL = 12
/** The narration's volume as the game plays it with the default options (master × narration). */
const VOLUME = (DEFAULT_SETTINGS.masterVolume / 100) * (DEFAULT_SETTINGS.narrationVolume / 100)
const NARRATION_KEY = 'sovereign-expanse.devGallery.narration'

const settings = { speed: 1, still: false, narration: localStorage.getItem(NARRATION_KEY) !== 'off' }

/** A card's timeline: its shots' lengths and when their cues come. */
interface Timeline {
  durations: number[]
  cues: Cues[]
}

interface Card {
  scene: Scene
  /** Read aloud (the recordings' lengths, with the narrator's pauses), or silent (reading speed). */
  timelines: { read: Timeline | null; silent: Timeline }
  ctx: CanvasRenderingContext2D
  time: number
  /** Playing (one card at a time), or paused. */
  playing: boolean
  playButton: HTMLButtonElement
  held: boolean
  scrub: HTMLInputElement
  readout: HTMLElement
  paragraphs: HTMLElement[]
  /** Every paragraph's recording, or null if one is missing. */
  recordings: string[] | null
  /** A recording failed to load: the card plays silently from then on. */
  failed: boolean
  /** Being read aloud: the shot held until the voice moves on, as in the game. */
  reading: { shot: number; t: number; previousEnd: number; done: boolean; stop: () => void } | null
}

const cards: Card[] = []

/** Whether a card plays as read aloud: Narration on, and every paragraph recorded. */
const narrated = (card: Card) => settings.narration && card.timelines.read !== null && !card.failed
/** The card's timeline as it plays now. */
const timeline = (card: Card): Timeline => (narrated(card) ? card.timelines.read! : card.timelines.silent)
/** Its length: read aloud, to the end of its tail; silent, the last shot plays on a while. */
const total = (card: Card, line = timeline(card)) => shotStart(line.durations, line.durations.length) + (line === card.timelines.read ? 0 : TAIL)

function render(card: Card) {
  card.ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0)
  const line = timeline(card)
  const r = card.reading
  if (r) drawShotAt(card.ctx, card.scene, r.shot, r.t, r.previousEnd, WIDTH, HEIGHT, settings.still, line.cues)
  else drawCinematic(card.ctx, card.scene, line.durations, card.time, WIDTH, HEIGHT, settings.still, line.cues)
  const { shot, t } = r ?? timeAt(line.durations, card.time)
  const voice = r ? (r.done ? ' · read' : ' · reading aloud') : card.failed ? ' · a recording failed to load' : ''
  card.readout.textContent = `shot ${shot + 1} / ${line.durations.length} · ${t.toFixed(1)} s of ${line.durations[shot].toFixed(1)} · ${card.time.toFixed(1)} s of ${total(card).toFixed(1)}${voice}`
  card.paragraphs.forEach((p, i) => p.classList.toggle('on', i === shot))
  card.scrub.max = String(total(card))
  if (!card.held) card.scrub.value = String(card.time)
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button')
  b.textContent = label
  b.addEventListener('click', onClick)
  return b
}

/** Where a card being read aloud has got to on its timeline. */
function readingTime(card: Card): number {
  const r = card.reading!
  const { durations } = card.timelines.read!
  return shotStart(durations, r.shot) + Math.min(r.t, durations[r.shot])
}

/** Stops a card's reading, leaving its timeline at the moment the voice had reached. */
function stopReading(card: Card) {
  if (!card.reading) return
  card.reading.stop()
  card.time = readingTime(card)
  card.reading = null
}

/**
 * Reads a card aloud from the start of the shot its timeline is on, as the game does: a pause of
 * picture before each paragraph's voice, and a tail after the last. `ended`: the narration is over.
 */
function startReading(card: Card, ended: () => void) {
  const { durations } = card.timelines.read!
  const { shot } = timeAt(durations, card.time)
  const reading = { shot, t: 0, previousEnd: 0, done: false, stop: () => {} }
  card.reading = reading
  card.time = shotStart(durations, shot)
  reading.stop = narrate(card.recordings!, shot, {
    volume: VOLUME,
    pause: voicePause,
    tail: NARRATION_PACE.tail,
    onParagraph: (i) => {
      if (i !== reading.shot) {
        reading.previousEnd = reading.t
        reading.shot = i
        reading.t = 0
      }
    },
    onEnd: () => {
      reading.done = true
      ended()
    },
    onError: () => {
      card.failed = true
      stopReading(card)
    },
  })
}

export function mountCinematics(bar: HTMLElement, root: HTMLElement) {
  const panel = root.closest<HTMLElement>('#cinematics') ?? root
  const tabShown = () => !panel.hidden
  const status = document.createElement('small')

  /** Sound as the game plays it: the music while a card plays, and that card read aloud. */
  let ownMusic = false
  const sync = () => {
    const playing = tabShown() ? cards.find((c) => c.playing) : undefined
    const sound = audioContext() !== null
    if (playing || ownMusic) {
      playMusic(playing ? 'story' : null)
      ownMusic = Boolean(playing)
    }
    const live = settings.narration && sound ? playing : undefined
    for (const card of cards) {
      if (card === live && narrated(card)) {
        if (!card.reading) startReading(card, () => finish(card))
      } else stopReading(card)
      card.playButton.textContent = card.playing ? '⏸ Pause' : '▶ Play'
    }
    status.textContent = playing && !sound ? 'Click anywhere on the page to start the sound.' : ''
  }
  /** Plays a card (pausing any other; from the start again if it had ended) or pauses it. */
  const toggle = (card: Card) => {
    const play = !card.playing
    for (const c of cards) c.playing = false
    card.playing = play
    if (play && card.time >= total(card) - 0.05) card.time = 0
    sync()
  }
  /** A narration over (its tail played): the card stops at its end, as the game's would. */
  const finish = (card: Card) => {
    stopReading(card)
    card.time = total(card)
    card.playing = false
    sync()
  }
  const speed = document.createElement('select')
  for (const s of [0.25, 0.5, 1, 2, 4]) speed.append(new Option(`${s}×`, String(s), s === 1, s === 1))
  speed.addEventListener('change', () => (settings.speed = Number(speed.value)))
  const still = document.createElement('label')
  still.innerHTML = '<input type="checkbox"> Reduced motion (still frames)'
  still.querySelector('input')!.addEventListener('change', (e) => (settings.still = (e.target as HTMLInputElement).checked))
  const narration = document.createElement('label')
  const narrationBox = document.createElement('input')
  narrationBox.type = 'checkbox'
  narrationBox.checked = settings.narration
  narrationBox.addEventListener('change', () => {
    // Each card stays on its shot, the timeline changing under it (read aloud, or at reading speed).
    for (const card of cards) stopReading(card)
    const at = cards.map((card) => timeAt(timeline(card).durations, card.time))
    settings.narration = narrationBox.checked
    cards.forEach((card, i) => {
      const { durations } = timeline(card)
      card.time = shotStart(durations, at[i].shot) + Math.min(at[i].t, durations[at[i].shot])
    })
    try {
      localStorage.setItem(NARRATION_KEY, settings.narration ? 'on' : 'off')
    } catch {
      // storage unavailable: kept for this visit only
    }
    sync()
  })
  narration.append(narrationBox, ' Narration')
  bar.append('Speed ', speed, ' ', still, ' ', narration, ' ', status)

  const grid = document.createElement('div')
  grid.className = 'grid'
  root.append(grid)
  for (const [campaign, beats] of Object.entries(SCENES)) {
    for (const beat of ['prologue', 'epilogue'] as const) {
      const scene = beats?.[beat]
      if (!scene) continue
      const text = (en.campaign[beat] as Record<string, string>)[campaign] ?? ''
      const lines = text.split('\n\n')
      const card = document.createElement('article')
      card.className = 'card'
      const canvas = document.createElement('canvas')
      canvas.width = WIDTH * window.devicePixelRatio
      canvas.height = HEIGHT * window.devicePixelRatio
      canvas.style.width = `${WIDTH}px`
      canvas.style.height = `${HEIGHT}px`
      const scrub = document.createElement('input')
      scrub.type = 'range'
      scrub.min = '0'
      scrub.step = '0.05'
      const readout = document.createElement('small')
      const story = document.createElement('div')
      story.className = 'story'
      const key = `campaign.${beat}.${campaign}`
      const recordings = fullRecording(key, lines)
      const marks = marksFor(key, lines)
      const c: Card = {
        scene,
        timelines: {
          read: recordings ? { durations: narratedDurations(marks.map((m) => m ?? [])), cues: sceneCues(scene, lines, marks) } : null,
          silent: { durations: shotDurations(lines), cues: sceneCues(scene, lines) },
        },
        ctx: canvas.getContext('2d')!,
        time: 0,
        playing: false,
        playButton: button('▶ Play', () => toggle(c)),
        held: false,
        scrub,
        readout,
        paragraphs: [],
        recordings,
        failed: false,
        reading: null,
      }
      /** Jumps to a moment; a card being read aloud reads on from its shot. */
      const seek = (time: number) => {
        const reading = c.reading !== null
        stopReading(c)
        c.time = time
        if (reading) startReading(c, () => finish(c))
      }
      c.paragraphs = lines.map((line, i) => {
        const p = document.createElement('p')
        p.textContent = line
        p.title = 'Play this paragraph’s shot'
        p.addEventListener('click', () => seek(shotStart(timeline(c).durations, i)))
        story.append(p)
        return p
      })
      // Dragging the scrubber silences the voice; letting go reads on from there.
      scrub.addEventListener('pointerdown', () => {
        stopReading(c)
        c.held = true
      })
      scrub.addEventListener('pointerup', () => {
        c.held = false
        sync()
      })
      scrub.addEventListener('input', () => (c.time = Number(scrub.value)))
      const step = (by: number) => {
        const { durations } = timeline(c)
        const shot = c.reading ? c.reading.shot : timeAt(durations, c.time).shot
        seek(shotStart(durations, Math.max(0, Math.min(durations.length - 1, shot + by))))
      }
      const controls = document.createElement('div')
      controls.className = 'scrub'
      controls.append(c.playButton, button('⏮', () => seek(0)), button('◀ Shot', () => step(-1)), button('Shot ▶', () => step(1)), scrub)
      // The contact sheet: every shot at these moments (and its still), drawn once.
      const sheet = document.createElement('div')
      sheet.className = 'sheet'
      // Shown or hidden by its inline display (the stylesheet's `display: grid` would beat `hidden`).
      const showSheet = (shown: boolean) => {
        sheet.hidden = !shown
        sheet.style.display = shown ? '' : 'none'
      }
      showSheet(new URLSearchParams(location.search).has('sheet'))
      const drawSheet = () => {
        sheet.replaceChildren()
        scene.forEach((shot, i) => {
          for (const t of [0.5, 2, 4, 7, shot.still]) {
            const thumb = document.createElement('canvas')
            const tw = 192
            const th = 120
            thumb.width = tw * window.devicePixelRatio
            thumb.height = th * window.devicePixelRatio
            thumb.style.width = `${tw}px`
            thumb.style.height = `${th}px`
            const tctx = thumb.getContext('2d')!
            tctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0)
            // Each shot's own moments for its events (the text would put some past these frames).
            shot.draw(tctx, tw, th, t, {})
            const cell = document.createElement('figure')
            cell.append(thumb)
            const label = document.createElement('figcaption')
            label.textContent = `shot ${i + 1} · ${t === shot.still ? `still (${t} s)` : `${t} s`}`
            cell.append(label)
            sheet.append(cell)
          }
        })
      }
      if (!sheet.hidden) drawSheet()
      const sheetLabel = () => (sheet.hidden ? 'Contact sheet' : 'Hide contact sheet')
      const sheetButton = button(sheetLabel(), () => {
        showSheet(sheet.hidden as boolean)
        if (!sheet.hidden) drawSheet()
        sheetButton.textContent = sheetLabel()
      })
      controls.append(sheetButton)
      const head = document.createElement('h3')
      const notRecorded = c.recordings ? '' : ' · not recorded (npm run narration): plays silently'
      head.innerHTML = `${campaign} · ${beat} <small>${scene.length} shots, ${lines.length} paragraphs${notRecorded}</small>`
      const view = document.createElement('div')
      view.className = 'view'
      const left = document.createElement('div')
      left.append(canvas, controls, readout)
      view.append(left, story)
      card.append(head, view, sheet)
      grid.append(card)
      cards.push(c)
    }
  }

  // Browsers allow sound only after a click or key press; switching tabs starts or stops it.
  const unlock = () => {
    unlockAudio()
    sync()
  }
  document.addEventListener('pointerdown', unlock, true)
  document.addEventListener('keydown', unlock, true)
  window.addEventListener('hashchange', () => setTimeout(sync))

  let last = performance.now()
  const tick = (now: number) => {
    // A frame's timestamp can be a little before the performance.now() read above: never run backwards.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
    last = now
    for (const card of cards) {
      if (card.reading) {
        card.reading.t += dt
        card.time = readingTime(card)
      } else if (card.playing && !card.held) {
        const length = total(card)
        // Read aloud, it stops at its end (as when the voice is heard); silent, it loops.
        if (narrated(card) && card.time + dt * settings.speed >= length) {
          card.time = length
          card.playing = false
          sync()
        } else card.time = (card.time + dt * settings.speed) % length
      }
      render(card)
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
