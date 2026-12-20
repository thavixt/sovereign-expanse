// Narration recorded ahead of time with Kokoro (an open, Apache-2.0 text-to-speech model, run here on
// the CPU through kokoro-js), so the story beside a cinematic sounds the same on every device.
//
//   npm run narration                             records every prologue and epilogue paragraph that
//                                                 changed (or is new) since the last run
//   npm run narration -- --only brood             one campaign's prologue and epilogue
//   npm run narration -- --force                  records everything again
//   npm run narration -- --sample                 a passage in several voices, to choose the narrator
//   npm run narration -- --sample --voices bf_emma,bm_george --speed 0.95
//   npm run narration -- --list                   every voice the model has
//
// Each paragraph is spoken a sentence at a time, so the manifest can give its timing marks: where
// each sentence and clause begins (the cinematics time their events to words by them).
// Recordings: one MP3 per paragraph in public/narration/, named with a fingerprint of its text and
// the narrator (so a new voice or speed gives new names, and no cached copy of an old one is played)
// (src/audio/narrationHash.ts), listed in src/audio/narration.json, which the game reads. A paragraph
// whose text has changed since it was recorded is read by the browser's voice until it is recorded
// again. Files no longer listed are deleted.
//
// Samples go to narration-samples/ (git-ignored) with an index.html to listen side by side. The first
// run downloads the model (~330 MB, fp32) into the transformers.js cache; later runs reuse it.
// The texts are read from en-us.json, split into paragraphs the way the story dialog splits them.
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { createMp3Encoder } from 'wasm-media-encoders'
import { textHash } from '../src/audio/narrationHash.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'
/** The narrator: Kokoro's voice and speed. Changing either records everything again. */
const NARRATOR = { voice: 'bm_lewis', speed: 0.9 }
const MANIFEST = join(root, 'src/audio/narration.json')
const FILES = join(root, 'public/narration')
/** The narrated beats: each campaign's prologue and epilogue. */
const BEATS = ['prologue', 'epilogue']

/** Voices worth hearing for a historian narrator: Kokoro's best-graded, American (a…) and British (b…). */
const SAMPLE_VOICES = ['af_heart', 'af_bella', 'bf_emma', 'bf_isabella', 'bm_george', 'bm_fable', 'am_michael', 'am_fenrir']
/** The sample: the Brood prologue's first paragraph. */
const SAMPLE = { key: 'campaign.prologue.brood', paragraphs: [0] }

const { values: args } = parseArgs({
  options: {
    sample: { type: 'boolean' },
    list: { type: 'boolean' },
    only: { type: 'string' },
    force: { type: 'boolean' },
    voices: { type: 'string' },
    speed: { type: 'string' },
    dtype: { type: 'string', default: 'fp32' },
  },
})

const strings = JSON.parse(await readFile(join(root, 'src/i18n/en-us.json'), 'utf8'))
/** A text by its i18n key (nested objects or a flat key), cut into paragraphs. */
function paragraphsOf(key) {
  const text = key.split('.').reduce((o, part) => o?.[part], strings) ?? strings[key]
  if (typeof text !== 'string') throw new Error(`No text for ${key}`)
  return text.split('\n\n')
}

let model = null
/** Kokoro, loaded on first use (the first run downloads it). */
async function tts() {
  if (!model) {
    const { KokoroTTS } = await import('kokoro-js')
    console.log(`Loading ${MODEL} (${args.dtype})…`)
    model = await KokoroTTS.from_pretrained(MODEL, { dtype: args.dtype, device: 'cpu' })
  }
  return model
}

/** A paragraph spoken: its samples and their rate. */
async function speak(text, voice, speed) {
  const clip = await (await tts()).generate(text, { voice, speed })
  return { audio: clip.audio, rate: clip.sampling_rate }
}

/** The pause between sentences (seconds). */
const SENTENCE_GAP = 0.45
/**
 * Trimming each sentence to its speech: it starts and ends where it is louder than `quiet` (a share
 * of its loudest moment; low, since words end softly: a trailing s, t or breath), keeping `before`
 * and `after` seconds of what is around it, and fading out over its last `fade` seconds (no click).
 */
const TRIM = { quiet: 0.015, before: 0.04, after: 0.12, fade: 0.015 }
/** A pause inside a sentence: this long at least (seconds), this quiet (a share of its speech level). */
const PAUSE = { min: 0.07, quiet: 0.12 }
const FRAME = 0.01

/** Loudness in frames of FRAME seconds. */
function frames(audio, rate) {
  const size = Math.round(rate * FRAME)
  const out = []
  for (let at = 0; at < audio.length; at += size) {
    let sum = 0
    const end = Math.min(audio.length, at + size)
    for (let i = at; i < end; i++) sum += audio[i] * audio[i]
    out.push(Math.sqrt(sum / (end - at)))
  }
  return out
}

/**
 * A paragraph spoken a sentence at a time, with its timing marks: [character offset, seconds] where
 * each sentence and each clause (after a comma, semicolon or colon) begins, and where it ends. Clause
 * starts come from the pauses the voice leaves there, matched in order to the punctuation.
 */
async function speakTimed(paragraph, voice, speed) {
  const marks = []
  const parts = []
  let rate = 24000
  let time = 0
  let cursor = 0
  let lastEnd = 0
  for (const sentence of paragraph.split(/(?<=[.!?…”])\s+/).filter((x) => x.trim())) {
    const offset = paragraph.indexOf(sentence, cursor)
    cursor = offset + sentence.length
    const clip = await speak(sentence, voice, speed)
    rate = clip.rate
    const loud = frames(clip.audio, rate)
    const level = Math.max(...loud)
    const quiet = level * PAUSE.quiet
    const edge = level * TRIM.quiet
    // Trimmed to its speech, with a little of what is around it each side.
    const first = Math.max(0, loud.findIndex((l) => l > edge))
    const last = loud.length - 1 - [...loud].reverse().findIndex((l) => l > edge)
    const start = Math.max(0, first * FRAME - TRIM.before)
    const end = Math.min(clip.audio.length / rate, (last + 1) * FRAME + TRIM.after)
    const audio = clip.audio.slice(Math.round(start * rate), Math.round(end * rate))
    const fade = Math.min(audio.length, Math.round(TRIM.fade * rate))
    for (let i = 0; i < fade; i++) audio[audio.length - 1 - i] *= i / fade
    const speechStart = first * FRAME - start
    const speechEnd = (last + 1) * FRAME - start
    if (parts.length) {
      parts.push(new Float32Array(Math.round(rate * SENTENCE_GAP)))
      time += SENTENCE_GAP
    }
    marks.push([offset, round(time + speechStart)])
    // Pauses inside the sentence: where the speech resumes after each.
    const resumes = []
    let run = 0
    for (let f = first; f <= last; f++) {
      if (loud[f] <= quiet) run++
      else {
        if (run * FRAME >= PAUSE.min) resumes.push(f * FRAME - start)
        run = 0
      }
    }
    const length = audio.length / rate
    let used = -1
    for (const m of sentence.matchAll(/[,;:]\s+/g)) {
      const at = m.index + m[0].length
      const expected = (at / sentence.length) * length
      let best = -1
      for (let k = used + 1; k < resumes.length; k++) {
        if (Math.abs(resumes[k] - expected) <= length * 0.2 && (best < 0 || Math.abs(resumes[k] - expected) < Math.abs(resumes[best] - expected))) best = k
      }
      if (best >= 0) {
        marks.push([offset + at, round(time + resumes[best])])
        used = best
      }
    }
    parts.push(audio)
    lastEnd = time + speechEnd
    time += length
  }
  marks.push([paragraph.length, round(lastEnd)])
  const audio = new Float32Array(parts.reduce((n, x) => n + x.length, 0))
  parts.reduce((at, x) => (audio.set(x, at), at + x.length), 0)
  return { audio, rate, marks }
}

const round = (x) => Math.round(x * 100) / 100

if (args.list) {
  console.table((await tts()).voices)
} else if (args.sample) {
  await samples()
} else {
  await record()
}

/** Every narrated paragraph recorded in the narrator's voice, unless its recording is up to date. */
async function record() {
  const old = existsSync(MANIFEST) ? JSON.parse(await readFile(MANIFEST, 'utf8')) : null
  const sameNarrator = old && old.voice === NARRATOR.voice && old.speed === NARRATOR.speed
  if (old && !sameNarrator) console.log(`The narrator changed (${old.voice} ×${old.speed} → ${NARRATOR.voice} ×${NARRATOR.speed}): recording everything again.`)
  const texts = sameNarrator ? { ...old.texts } : {}
  const campaigns = Object.keys(strings.campaign.prologue)
  if (args.only && !campaigns.includes(args.only)) throw new Error(`No campaign "${args.only}" (${campaigns.join(', ')})`)
  await mkdir(FILES, { recursive: true })
  const encoder = await createMp3Encoder()
  let recorded = 0
  let seconds = 0
  for (const campaign of campaigns) {
    if (args.only && campaign !== args.only) continue
    for (const beat of BEATS) {
      const key = `campaign.${beat}.${campaign}`
      const before = texts[key] ?? []
      texts[key] = []
      for (const [i, paragraph] of paragraphsOf(key).entries()) {
        const hash = textHash(paragraph)
        const kept = before.find((e) => e.hash === hash)
        if (kept?.marks && !args.force && existsSync(join(FILES, kept.file))) {
          texts[key].push(kept)
          continue
        }
        const file = `${beat}-${campaign}-${i + 1}-${textHash(`${NARRATOR.voice} ${NARRATOR.speed} ${paragraph}`)}.mp3`
        const started = performance.now()
        const { audio, rate, marks } = await speakTimed(paragraph, NARRATOR.voice, NARRATOR.speed)
        await writeFile(join(FILES, file), mp3(encoder, level(audio), rate))
        texts[key].push({ hash, file, marks })
        recorded++
        seconds += audio.length / rate
        console.log(`${file}: ${(audio.length / rate).toFixed(1)} s in ${((performance.now() - started) / 1000).toFixed(1)} s`)
      }
    }
  }
  const sorted = Object.fromEntries(Object.entries(texts).sort(([a], [b]) => a.localeCompare(b)))
  await writeFile(MANIFEST, `${JSON.stringify({ voice: NARRATOR.voice, speed: NARRATOR.speed, texts: sorted }, null, 2)}\n`)
  // Recordings of texts that changed, or of an earlier narrator.
  const listed = new Set(Object.values(sorted).flatMap((entries) => entries.map((e) => e.file)))
  const stale = (await readdir(FILES)).filter((f) => f.endsWith('.mp3') && !listed.has(f))
  for (const f of stale) await rm(join(FILES, f))
  const size = (await Promise.all([...listed].map((f) => readFile(join(FILES, f))))).reduce((n, b) => n + b.length, 0)
  console.log(`\n${recorded} paragraph(s) recorded (${seconds.toFixed(0)} s), ${stale.length} old file(s) removed.`)
  console.log(`${listed.size} recordings, ${(size / 1e6).toFixed(1)} MB in all.`)
}

/** Even loudness from paragraph to paragraph: a common speech level, without clipping. */
function level(samples) {
  let peak = 0
  let sum = 0
  for (const s of samples) {
    peak = Math.max(peak, Math.abs(s))
    sum += s * s
  }
  const rms = Math.sqrt(sum / samples.length)
  const gain = Math.min(0.95 / peak, 0.09 / rms)
  return samples.map((s) => s * gain)
}

/** Mono MP3 (VBR, about 40–50 kbps at Kokoro's 24 kHz: plenty for a voice). */
function mp3(encoder, samples, rate) {
  encoder.configure({ sampleRate: rate, channels: 1, vbrQuality: 5 })
  const parts = []
  for (let at = 0; at < samples.length; at += rate) parts.push(encoder.encode([samples.subarray(at, at + rate)]).slice())
  parts.push(encoder.finalize().slice())
  return Buffer.concat(parts)
}

/** A passage in several voices, with a page to compare them. */
async function samples() {
  const voices = args.voices ? args.voices.split(',').map((v) => v.trim()) : SAMPLE_VOICES
  const speed = Number(args.speed ?? 1)
  const passage = SAMPLE.paragraphs.map((i) => paragraphsOf(SAMPLE.key)[i])
  const out = join(root, 'narration-samples')
  await mkdir(out, { recursive: true })
  const made = []
  for (const voice of voices) {
    const started = performance.now()
    // A paragraph at a time, as the game plays them; joined here with a pause between.
    const clips = []
    for (const paragraph of passage) clips.push(await speak(paragraph, voice, speed))
    const rate = clips[0].rate
    const pause = new Float32Array(Math.round(rate * 0.8))
    const parts = clips.flatMap((c, i) => (i === 0 ? [c.audio] : [pause, c.audio]))
    const audio = new Float32Array(parts.reduce((n, p) => n + p.length, 0))
    parts.reduce((at, p) => (audio.set(p, at), at + p.length), 0)
    const file = `${voice}.wav`
    await writeFile(join(out, file), wav(audio, rate))
    const seconds = audio.length / rate
    made.push({ voice, file, seconds })
    console.log(`${voice}: ${seconds.toFixed(1)} s of speech in ${((performance.now() - started) / 1000).toFixed(1)} s`)
  }
  await writeFile(join(out, 'index.html'), page(made, passage, speed))
  console.log(`\nListen: ${pathToFileURL(join(out, 'index.html'))}`)
}

/** 16-bit mono PCM WAV. */
function wav(samples, rate) {
  const buffer = Buffer.alloc(44 + samples.length * 2)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + samples.length * 2, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2))
  return buffer
}

/** A page to compare the voices: a player each, the text underneath. */
function page(clips, text, speed) {
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const accent = (v) => ({ a: 'American', b: 'British' })[v[0]] ?? ''
  const gender = (v) => ({ f: 'female', m: 'male' })[v[1]] ?? ''
  return `<!doctype html>
<meta charset="utf-8">
<title>Narrator voices</title>
<style>
  body { font: 15px/1.5 system-ui, sans-serif; background: #0b1020; color: #dbe3f4; max-width: 46rem; margin: 2rem auto; padding: 0 1rem; }
  h1 { font-size: 1.3rem; } .muted { color: #8b97b3; }
  .voice { display: grid; grid-template-columns: 11rem 1fr; align-items: center; gap: .75rem; padding: .5rem 0; border-bottom: 1px solid #1f2a44; }
  .voice b { display: block; } audio { width: 100%; }
  blockquote { margin: 1.5rem 0 0; padding-left: 1rem; border-left: 3px solid #334; color: #aab5cf; }
</style>
<h1>Narrator voices (Kokoro)</h1>
<p class="muted">Speed ${speed}. Playing one stops the others.</p>
${clips.map((c) => `<div class="voice"><span><b>${c.voice}</b><span class="muted">${accent(c.voice)} ${gender(c.voice)} · ${c.seconds.toFixed(0)} s</span></span><audio controls preload="none" src="${c.file}"></audio></div>`).join('\n')}
<blockquote>${text.map((p) => `<p>${escape(p)}</p>`).join('')}</blockquote>
<script>
  document.addEventListener('play', (e) => document.querySelectorAll('audio').forEach((a) => a !== e.target && a.pause()), true)
</script>
`
}
