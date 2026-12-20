// The story read aloud: the narration beside a cinematic, from recordings made ahead of time by
// `npm run narration` with the Kokoro voice model (one MP3 a paragraph in public/narration/, listed
// in narration.json). They play one after another through the audio engine's context, straight to
// the speakers. A text with a paragraph that has no recording (new, or changed since it was recorded)
// isn't read at all: its cinematic runs by reading time, as with narration off. Each recording comes
// with timing marks (when its sentences and clauses begin), so a cinematic can time events to words.
import type { Marks } from '../render/cinematics/cinematic'
import { audioContext } from './engine'
import manifest from './narration.json'
import { textHash } from './narrationHash'

interface Recording {
  hash: string
  file: string
  /** [character offset, seconds]: when its sentences and clauses begin, and where it ends. */
  marks: Marks
}

// The manifest is written by scripts/narration.mjs; JSON can't say its marks are pairs.
const recorded = manifest.texts as unknown as Partial<Record<string, readonly Recording[]>>

/** Each paragraph's recording entry, or null where there is none or its text has changed since. */
const entriesFor = (key: string, paragraphs: readonly string[]): (Recording | null)[] =>
  paragraphs.map((p) => {
    const hash = textHash(p)
    return recorded[key]?.find((e) => e.hash === hash) ?? null
  })

/**
 * Each paragraph's recording (its address), or null where there is none or the paragraph's text has
 * changed since it was recorded. `key`: the text's i18n key (e.g. `campaign.prologue.brood`).
 */
export const recordingsFor = (key: string, paragraphs: readonly string[]): (string | null)[] =>
  entriesFor(key, paragraphs).map((e) => (e ? `${import.meta.env.BASE_URL}narration/${e.file}` : null))

/** Each paragraph's recording timing (`sceneCues` times a cinematic's events by it), or null as above. */
export const marksFor = (key: string, paragraphs: readonly string[]): (Marks | null)[] => entriesFor(key, paragraphs).map((e) => e?.marks ?? null)

/** Every paragraph's recording, or null if any is missing (then the text isn't read aloud). */
export function fullRecording(key: string, paragraphs: readonly string[]): string[] | null {
  const files = recordingsFor(key, paragraphs)
  return files.every((f) => f !== null) ? (files as string[]) : null
}

interface Callbacks {
  /** 0–1. */
  volume: number
  /** Seconds between a paragraph's shot coming on and its voice beginning (none if not given). */
  pause?: (paragraph: number) => number
  /** Seconds after the last voice ends before the narration is over. */
  tail?: number
  /** A paragraph's shot comes on (its voice follows after its pause). */
  onParagraph: (index: number) => void
  /** The narration is over: the last paragraph read, and its tail played. */
  onEnd: () => void
  /** A recording failed to load or play (or sound isn't unlocked yet): the caller carries on without it. */
  onError: () => void
}

/**
 * Plays the paragraphs' recordings from `from` on, one after another: each paragraph announced as its
 * shot comes on, its voice after its pause. Returns a function that stops it.
 */
export function narrate(recordings: readonly string[], from: number, { volume, pause, tail = 0, onParagraph, onEnd, onError }: Callbacks): () => void {
  const ctx = audioContext()
  if (!ctx) {
    onError()
    return () => {}
  }
  let stopped = false
  let source: AudioBufferSourceNode | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Runs `fn` after `seconds` (at once if none), unless stopped by then. */
  const after = (seconds: number, fn: () => void) => {
    if (seconds <= 0) return fn()
    timer = setTimeout(() => !stopped && fn(), seconds * 1000)
  }
  const next = (i: number) => {
    if (stopped) return
    if (i >= recordings.length) return after(tail, onEnd)
    onParagraph(i)
    const due = performance.now() + (pause?.(i) ?? 0) * 1000
    // The next paragraph's recording loads while this one plays, so there is no gap.
    if (recordings[i + 1]) void load(ctx, recordings[i + 1]).catch(() => {})
    load(ctx, recordings[i]).then(
      (buffer) => {
        if (stopped) return
        after((due - performance.now()) / 1000, () => {
          const gain = ctx.createGain()
          gain.gain.value = volume
          source = ctx.createBufferSource()
          source.buffer = buffer
          source.connect(gain).connect(ctx.destination)
          source.onended = () => next(i + 1)
          source.start()
        })
      },
      () => {
        if (stopped) return
        stopped = true
        onError()
      },
    )
  }
  next(from)
  return () => {
    stopped = true
    clearTimeout(timer)
    try {
      source?.stop()
    } catch {
      // Already stopped.
    }
  }
}

/** Recordings decoded, by address: the last few, so going back a paragraph or two is instant. */
const decoded = new Map<string, Promise<AudioBuffer>>()
const DECODED_KEPT = 6

function load(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  let buffer = decoded.get(url)
  if (!buffer) {
    buffer = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`))))
      .then((data) => ctx.decodeAudioData(data))
    // A failed load isn't kept: the next try fetches again.
    buffer.catch(() => decoded.delete(url))
    decoded.set(url, buffer)
    while (decoded.size > DECODED_KEPT) decoded.delete(decoded.keys().next().value!)
  }
  return buffer
}
