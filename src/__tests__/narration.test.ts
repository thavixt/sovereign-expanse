import { afterEach, describe, expect, it, vi } from 'vitest'
import manifest from '../audio/narration.json'
import { fullRecording, narrate, recordingsFor } from '../audio/narration'
import { textHash } from '../audio/narrationHash'
import en from '../i18n/en-us.json'

/** The audio context the recordings play through: none, unless a test gives one. */
const engine = vi.hoisted(() => ({ ctx: null as unknown }))
vi.mock('../audio/engine', () => ({ audioContext: () => engine.ctx }))

afterEach(() => {
  vi.unstubAllGlobals()
  engine.ctx = null
})

const quiet = () => ({ volume: 1, onParagraph: vi.fn(), onEnd: vi.fn(), onError: vi.fn() })

describe('narration', () => {
  it('plays the recordings one after another, telling each paragraph as it begins', async () => {
    const { ctx, played } = fakeAudio()
    engine.ctx = ctx
    const paragraphs: number[] = []
    const ended = vi.fn()
    narrate(['/n/a.mp3', '/n/b.mp3', '/n/c.mp3'], 0, { volume: 0.4, onParagraph: (i) => paragraphs.push(i), onEnd: ended, onError: vi.fn() })
    for (let i = 0; i < 3; i++) {
      await vi.waitFor(() => expect(played).toHaveLength(i + 1))
      played[i].end()
    }
    expect(played.map((p) => p.url)).toEqual(['/n/a.mp3', '/n/b.mp3', '/n/c.mp3'])
    expect(played[0].volume).toBe(0.4)
    expect(paragraphs).toEqual([0, 1, 2])
    expect(ended).toHaveBeenCalledTimes(1)
  })

  it('starts from a later paragraph when asked', async () => {
    const { ctx, played } = fakeAudio()
    engine.ctx = ctx
    narrate(['/n/a.mp3', '/n/b.mp3', '/n/c.mp3'], 2, quiet())
    await vi.waitFor(() => expect(played.map((p) => p.url)).toEqual(['/n/c.mp3']))
  })

  it('stopped, it stops the recording and goes no further', async () => {
    const { ctx, played } = fakeAudio()
    engine.ctx = ctx
    const callbacks = quiet()
    const stop = narrate(['/n/a.mp3', '/n/b.mp3'], 0, callbacks)
    await vi.waitFor(() => expect(played).toHaveLength(1))
    stop()
    expect(played[0].stopped).toBe(true)
    played[0].end()
    await Promise.resolve()
    expect(played).toHaveLength(1)
    expect(callbacks.onEnd).not.toHaveBeenCalled()
  })

  it('reports a recording that fails to load, or no sound yet, so the cinematic carries on without it', async () => {
    const callbacks = quiet()
    narrate(['/n/a.mp3'], 0, callbacks)
    expect(callbacks.onError).toHaveBeenCalledTimes(1)
    const { ctx } = fakeAudio(['/n/missing.mp3'])
    engine.ctx = ctx
    const failing = quiet()
    narrate(['/n/missing.mp3'], 0, failing)
    await vi.waitFor(() => expect(failing.onError).toHaveBeenCalledTimes(1))
    expect(failing.onEnd).not.toHaveBeenCalled()
  })

  it('leaves a pause of picture before each paragraph’s voice, and a tail after the last', async () => {
    vi.useFakeTimers()
    const { ctx, played } = fakeAudio()
    engine.ctx = ctx
    const paragraphs: number[] = []
    const ended = vi.fn()
    narrate(['/n/a.mp3', '/n/b.mp3'], 0, { volume: 1, pause: (i) => (i === 0 ? 1.5 : 2), tail: 3, onParagraph: (i) => paragraphs.push(i), onEnd: ended, onError: vi.fn() })
    // The first shot comes on at once; its voice 1.5 s later.
    expect(paragraphs).toEqual([0])
    await vi.advanceTimersByTimeAsync(1400)
    expect(played).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(played).toHaveLength(1)
    // As it ends the next shot comes on, its voice 2 s after.
    played[0].end()
    expect(paragraphs).toEqual([0, 1])
    await vi.advanceTimersByTimeAsync(1900)
    expect(played).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(played).toHaveLength(2)
    played[1].end()
    await vi.advanceTimersByTimeAsync(2900)
    expect(ended).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(ended).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('finds a text’s recordings while its paragraphs read as they were recorded', () => {
    const paragraphs = en.campaign.prologue.brood.split('\n\n')
    const found = recordingsFor('campaign.prologue.brood', paragraphs)
    expect(found.every((url) => url?.endsWith('.mp3'))).toBe(true)
    expect(fullRecording('campaign.prologue.brood', paragraphs)).toEqual(found)
    const edited = [paragraphs[0] + ' A new sentence.', ...paragraphs.slice(1)]
    const changed = recordingsFor('campaign.prologue.brood', edited)
    expect(changed[0]).toBeNull()
    expect(changed.slice(1)).toEqual(found.slice(1))
    // One paragraph short of a recording: the text isn't read aloud.
    expect(fullRecording('campaign.prologue.brood', edited)).toBeNull()
    expect(recordingsFor('campaign.nothing', ['Text.'])).toEqual([null])
  })

  it('has a recording file for every entry of the manifest', () => {
    const files = Object.keys(import.meta.glob('../../public/narration/*.mp3')).map((path) => path.split('/').pop())
    const entries = Object.values(manifest.texts).flat()
    expect(entries.length).toBeGreaterThan(0)
    for (const { file } of entries) expect(files).toContain(file)
    expect(textHash('The same text.')).toBe(textHash('The same text.'))
    expect(textHash('The same text.')).not.toBe(textHash('The same text!'))
  })
})

/** An audio context and fetch, faked: every recording "plays" until the test ends it. */
function fakeAudio(missing: string[] = []) {
  const played: { url: string; volume: number; stopped: boolean; end: () => void }[] = []
  vi.stubGlobal('fetch', async (url: string) => (missing.includes(url) ? { ok: false, status: 404 } : { ok: true, arrayBuffer: async () => ({ url }) }))
  const ctx = {
    destination: {},
    decodeAudioData: async (data: { url: string }) => ({ url: data.url }),
    createGain: () => ({ gain: { value: 1 }, connect: (next: unknown) => next }),
    createBufferSource() {
      let gain: { gain: { value: number } } | null = null
      const source = {
        buffer: null as { url: string } | null,
        onended: null as (() => void) | null,
        connect(next: { gain: { value: number } }) {
          gain = next
          return { connect: () => {} }
        },
        start() {
          const entry = { url: source.buffer!.url, volume: gain!.gain.value, stopped: false, end: () => source.onended?.() }
          played.push(entry)
          source.stop = () => {
            entry.stopped = true
          }
        },
        stop: () => {},
      }
      return source
    },
  }
  return { ctx, played }
}
