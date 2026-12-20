import { describe, expect, it } from 'vitest'
import { marksFor } from '../audio/narration'
import { NARRATION_PACE, narratedDurations, SCENES, sceneCues, shotDurations, timeOfChar, voicePause, type Scene } from '../render/cinematics/cinematic'
import en from '../i18n/en-us.json'

const textOf = (campaign: string, beat: 'prologue' | 'epilogue') => (en.campaign[beat] as Record<string, string>)[campaign].split('\n\n')
const scenes = Object.entries(SCENES).flatMap(([campaign, beats]) =>
  (['prologue', 'epilogue'] as const).flatMap((beat) => (beats?.[beat] ? [{ campaign, beat, scene: beats[beat] }] : [])),
)

describe('cinematic timing', () => {
  it('times a character between the marks around it', () => {
    const marks = [
      [0, 0.1],
      [10, 2.1],
      [30, 3.1],
    ] as const
    expect(timeOfChar(marks, 0)).toBeCloseTo(0.1)
    expect(timeOfChar(marks, 5)).toBeCloseTo(1.1)
    expect(timeOfChar(marks, 20)).toBeCloseTo(2.6)
    expect(timeOfChar(marks, 30)).toBeCloseTo(3.1)
  })

  it('times cues by the recording when read aloud, else at reading speed', () => {
    const scene: Scene = [{ still: 0, cues: { end: 'the end', lost: 'not in the text' }, draw: () => {} }]
    const text = ['A short story, until the end.']
    const silent = sceneCues(scene, text)[0]
    expect(silent.end).toBeCloseTo(text[0].indexOf('the end') / 15)
    // A phrase edited away comes at the end of its paragraph.
    expect(silent.lost).toBeCloseTo(text[0].length / 15)
    const read = sceneCues(scene, text, [
      [
        [0, 0],
        [15, 2],
        [text[0].length, 4],
      ],
    ])[0]
    // After the pause of picture before the voice.
    expect(read.end).toBeGreaterThan(voicePause(0) + 2)
    expect(read.end).toBeLessThan(voicePause(0) + 4)
  })

  it('has every cue phrase in its paragraph, and in order with the shot lengths', () => {
    for (const { campaign, beat, scene } of scenes) {
      const paragraphs = textOf(campaign, beat)
      scene.forEach((shot, i) => {
        for (const [name, phrase] of Object.entries(shot.cues ?? {})) expect(paragraphs[i], `${campaign} ${beat} shot ${i + 1}: ${name}`).toContain(phrase)
      })
      // Read silently, every cue comes before its shot gives way to the next.
      const durations = shotDurations(paragraphs)
      sceneCues(scene, paragraphs).forEach((cues, i) => {
        for (const time of Object.values(cues)) expect(time).toBeLessThanOrEqual(durations[i])
      })
    }
  })

  it('reads aloud at the narrator’s pace: a lead-in, pauses between paragraphs, a tail at the end', () => {
    const marks = [
      [
        [0, 0],
        [10, 4],
      ],
      [
        [0, 0],
        [10, 5],
      ],
    ] as const
    expect(narratedDurations(marks)).toEqual([NARRATION_PACE.leadIn + 4, NARRATION_PACE.between + 5 + NARRATION_PACE.tail])
  })

  it('times the Quieting by the narrator’s words: the worlds go dark as the machines fall silent', () => {
    const paragraphs = textOf('brood', 'prologue')
    const marks = marksFor('campaign.prologue.brood', paragraphs)
    expect(marks.every((m) => m !== null && m.length >= 2)).toBe(true)
    const silent = sceneCues(SCENES.brood!.prologue!, paragraphs, marks)[1].silent!
    const recording = marks[1]!
    // Within the recording, and later than its first sentence.
    expect(silent).toBeGreaterThan(voicePause(1) + recording[1][1])
    expect(silent).toBeLessThan(voicePause(1) + recording[recording.length - 1][1])
  })
})
