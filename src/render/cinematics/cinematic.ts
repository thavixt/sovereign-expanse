// Small cinematics beside the narrated story beats (a campaign's prologue and epilogue): scenes drawn
// in code on a 2D canvas, no image files. A scene is a few shots, one for each paragraph of its text;
// a shot draws itself at any moment (`t`, seconds since it began), so the dialog can play it and the
// dev gallery's Cinematics tab can scrub, slow and step through it. Nothing here knows the game state.
// A shot can time its events to its paragraph's words: it names phrases (`cues`), and draws with the
// moment each is spoken (`at`): from the recording's timing marks when it is read aloud, else at
// reading speed (as the shots' lengths are).
import { BROOD_EPILOGUE, BROOD_PROLOGUE } from './brood'
import { CHOIR_EPILOGUE, CHOIR_PROLOGUE } from './choir'
import { CONCORD_EPILOGUE, CONCORD_PROLOGUE } from './concord'
import { LITHARI_EPILOGUE, LITHARI_PROLOGUE } from './lithari'
import { TIDEBOUND_EPILOGUE, TIDEBOUND_PROLOGUE } from './tidebound'

/**
 * One shot: a picture at time `t` (seconds since the shot began), on a canvas `w` × `h` (CSS pixels).
 * `at`: when each of its cues is spoken, in seconds since the shot began (missing when there is no
 * text to time them by, as on the dev gallery's contact sheet: the shot then uses its own moment).
 */
export interface Shot {
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, at: Cues) => void
  /** The moment shown when motion is reduced (prefers-reduced-motion). */
  still: number
  /** Phrases of its paragraph that its events wait for, by name (each must appear in the text). */
  cues?: Readonly<Record<string, string>>
}

/** When a shot's cues are spoken (seconds since the shot began), by name. */
export type Cues = Readonly<Partial<Record<string, number>>>

/** A recording's timing: [character offset in the paragraph, seconds into its recording], in order. */
export type Marks = readonly (readonly [number, number])[]

/**
 * The pace of a cinematic read aloud (seconds): its first shot plays this long before the voice
 * begins; each later shot comes on as the paragraph before it ends, its voice this long after; and
 * the last shot plays on this long after the voice ends before the cinematic is over.
 */
export const NARRATION_PACE = { leadIn: 1.5, between: 1, tail: 2 } as const

/** How long a paragraph's shot plays before its voice begins. */
export const voicePause = (paragraph: number): number => (paragraph === 0 ? NARRATION_PACE.leadIn : NARRATION_PACE.between)

/** A recording's length (seconds), by its timing marks (the last is where its voice ends). */
const spoken = (marks: Marks): number => marks[marks.length - 1]?.[1] ?? 0

/** Each shot's length when read aloud: its pause, its recording, and for the last its tail. */
export const narratedDurations = (marks: readonly Marks[]): number[] =>
  marks.map((m, i) => voicePause(i) + spoken(m) + (i === marks.length - 1 ? NARRATION_PACE.tail : 0))

/** When the character at `offset` is spoken: between the marks around it, in proportion. */
export function timeOfChar(marks: Marks, offset: number): number {
  if (marks.length === 0) return 0
  let i = 0
  while (i < marks.length - 2 && marks[i + 1][0] <= offset) i++
  const [c0, t0] = marks[i]
  const [c1, t1] = marks[i + 1] ?? marks[i]
  return c1 === c0 ? t0 : t0 + ((offset - c0) / (c1 - c0)) * (t1 - t0)
}

/**
 * When each shot's cues are spoken (seconds since its shot began), one record per paragraph: from
 * `marks` (each paragraph's recording timing, after its `voicePause`) where given, else at reading speed. A phrase missing from the text (edited since) comes at
 * the end of its paragraph.
 */
export function sceneCues(scene: Scene, paragraphs: readonly string[], marks?: readonly (Marks | null)[] | null): Record<string, number>[] {
  return paragraphs.map((paragraph, i) => {
    const shot = scene[Math.min(i, scene.length - 1)]
    const timing = marks?.[i]
    return Object.fromEntries(
      Object.entries(shot?.cues ?? {}).map(([name, phrase]) => {
        const found = paragraph.indexOf(phrase)
        const offset = found >= 0 ? found : paragraph.length
        return [name, timing ? voicePause(i) + timeOfChar(timing, offset) : offset / CHARS_PER_SECOND]
      }),
    )
  })
}

export type Scene = readonly Shot[]

/** The narrated beats that have a cinematic, by campaign: `prologue` (intro) and `epilogue` (outro). */
export const SCENES: Partial<Record<string, { prologue?: Scene; epilogue?: Scene }>> = {
  brood: { prologue: BROOD_PROLOGUE, epilogue: BROOD_EPILOGUE },
  tidebound: { prologue: TIDEBOUND_PROLOGUE, epilogue: TIDEBOUND_EPILOGUE },
  lithari: { prologue: LITHARI_PROLOGUE, epilogue: LITHARI_EPILOGUE },
  choir: { prologue: CHOIR_PROLOGUE, epilogue: CHOIR_EPILOGUE },
  concord: { prologue: CONCORD_PROLOGUE, epilogue: CONCORD_EPILOGUE },
}

/** The cinematic for a campaign's narrated beat, if it has one. */
export const sceneFor = (campaign: string, beat: 'prologue' | 'epilogue'): Scene | undefined => SCENES[campaign]?.[beat]

/** How long a shot cross-fades into the next (seconds). */
export const FADE = 1.2
/** Reading speed for a paragraph's shot (characters a second), and the shortest shot. */
const CHARS_PER_SECOND = 15
const MIN_SHOT = 6

/** Each paragraph's shot length: about the time it takes to read it. The last one holds for good. */
export const shotDurations = (paragraphs: readonly string[]): number[] => paragraphs.map((p) => Math.max(MIN_SHOT, p.length / CHARS_PER_SECOND))

/** When shot `i` begins on the timeline. */
export const shotStart = (durations: readonly number[], i: number): number => durations.slice(0, i).reduce((a, b) => a + b, 0)

/** Which shot (paragraph) is on at timeline time `time`, and how far into it. */
export function timeAt(durations: readonly number[], time: number): { shot: number; t: number } {
  let start = 0
  for (let i = 0; i < durations.length - 1; i++) {
    if (time < start + durations[i]) return { shot: i, t: time - start }
    start += durations[i]
  }
  return { shot: Math.max(0, durations.length - 1), t: time - start }
}

/** The scene's shot for a paragraph (more paragraphs than shots: the last shot carries on). */
const shotOf = (scene: Scene, paragraph: number): Shot => scene[Math.min(paragraph, scene.length - 1)]

/**
 * The scene at timeline time `time`, cross-fading from the previous shot as each begins. `still`:
 * reduced motion, every shot at its still moment (the cross-fades remain, they are gentle).
 */
export function drawCinematic(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  durations: readonly number[],
  time: number,
  w: number,
  h: number,
  still = false,
  cues: readonly Cues[] = [],
) {
  const { shot, t } = timeAt(durations, time)
  drawShotAt(ctx, scene, shot, t, durations[shot - 1] ?? 0, w, h, still, cues)
}

/**
 * Shot `shot` of the scene, `t` seconds in, however long that is (a shot held while the narration
 * reads its paragraph), cross-fading from the previous one, which had run `previousEnd` seconds.
 * `cues`: when each paragraph's cues are spoken (`sceneCues`).
 */
export function drawShotAt(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  shot: number,
  t: number,
  previousEnd: number,
  w: number,
  h: number,
  still = false,
  cues: readonly Cues[] = [],
) {
  const at = (paragraph: number) => cues[paragraph] ?? {}
  const current = shotOf(scene, shot)
  const fading = shot > 0 && t < FADE && shotOf(scene, shot - 1) !== current
  const fresh = (c: CanvasRenderingContext2D) => {
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
  }
  ctx.save()
  fresh(ctx)
  if (!fading) {
    current.draw(ctx, w, h, still ? current.still : t, at(shot))
    ctx.restore()
    return
  }
  // The previous shot underneath, the new one drawn apart (shots set their own alpha) and blended in.
  const previous = shotOf(scene, shot - 1)
  previous.draw(ctx, w, h, still ? previous.still : previousEnd + t, at(shot - 1))
  const layer = layerFor(ctx)
  layer.save()
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height)
  layer.restore()
  layer.save()
  layer.setTransform(ctx.getTransform())
  fresh(layer)
  current.draw(layer, w, h, still ? current.still : t, at(shot))
  layer.restore()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  fresh(ctx)
  ctx.globalAlpha = t / FADE
  ctx.drawImage(layer.canvas, 0, 0)
  ctx.restore()
}

/** A spare canvas the size of the given one, for drawing a shot apart during a cross-fade. */
const layers = new WeakMap<HTMLCanvasElement | OffscreenCanvas, CanvasRenderingContext2D>()
function layerFor(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  const { width, height } = ctx.canvas
  let layer = layers.get(ctx.canvas)
  if (!layer) {
    layer = document.createElement('canvas').getContext('2d')!
    layers.set(ctx.canvas, layer)
  }
  if (layer.canvas.width !== width || layer.canvas.height !== height) {
    layer.canvas.width = width
    layer.canvas.height = height
  }
  return layer
}
