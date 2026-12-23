import { useEffect, useRef, useState } from 'react'
import { fullRecording, marksFor, narrate } from '../../audio/narration'
import { NARRATION_PACE, sceneCues, shotDurations, voicePause, type Scene } from '../../render/cinematics/cinematic'
import { useGameStore } from '../../store/gameStore'
import CinematicCanvas from './CinematicCanvas'
import { cn } from '../ui/cn'

/**
 * A narrated beat (a prologue or epilogue) with its cinematic: the animation beside the text on wide
 * screens, above it on narrow ones. Each paragraph has its shot; the one on screen is lit, the others
 * dimmed, and clicking a paragraph plays its shot. With narration on (an option, on by default) the
 * text is read aloud from its recordings, and the voice leads: each shot holds until its paragraph has
 * been read. Without a recording of every paragraph the shots run by reading time, as with narration
 * off. `textKey`: the text's i18n key, which finds its recordings.
 */
export default function NarratedStory({ scene, textKey, paragraphs }: { scene: Scene; textKey: string; paragraphs: readonly string[] }) {
  const [shot, setShot] = useState(0)
  const [seek, setSeek] = useState({ shot: 0, nonce: 0 })
  // Where the reading starts (a click on a paragraph starts it again from there).
  const [from, setFrom] = useState({ paragraph: 0, nonce: 0 })
  const [failed, setFailed] = useState(false)
  const wanted = useGameStore((s) => s.settings.narration && !s.settings.muted)
  const volume = useGameStore((s) => (s.settings.masterVolume / 100) * (s.settings.narrationVolume / 100))
  const recordings = fullRecording(textKey, paragraphs)
  const reading = wanted && !failed && recordings !== null
  const durations = shotDurations(paragraphs)
  // The shots' events come on the narrator's words: timed by the recordings, else at reading speed.
  const cues = sceneCues(scene, paragraphs, reading ? marksFor(textKey, paragraphs) : null)
  const text = paragraphs.join('\n\n')
  const latest = useRef({ volume, recordings })

  useEffect(() => {
    latest.current = { volume, recordings }
  })

  useEffect(() => {
    const { volume: level, recordings: files } = latest.current
    if (!reading || !files) return
    return narrate(files, from.paragraph, {
      volume: level,
      // A moment of picture before each paragraph's voice, as a narrator would leave.
      pause: voicePause,
      tail: NARRATION_PACE.tail,
      onParagraph: (i) => setSeek((s) => ({ shot: i, nonce: s.nonce + 1 })),
      onEnd: () => {},
      onError: () => setFailed(true),
    })
  }, [reading, from, text])

  const play = (i: number) => {
    setSeek({ shot: i, nonce: seek.nonce + 1 })
    setFrom({ paragraph: i, nonce: from.nonce + 1 })
  }

  return (
    <div className="mt-3 grid min-h-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="aspect-16/10 md:aspect-auto md:min-h-72">
        <CinematicCanvas scene={scene} durations={durations} cues={cues} seek={seek} follow={!reading} onShot={setShot} />
      </div>
      <div className="min-h-0 space-y-3 overflow-y-auto text-[15px] leading-relaxed">
        {paragraphs.map((p, i) => (
          <p
            key={i}
            onClick={() => play(i)}
            className={cn('cursor-pointer transition-colors duration-700', i === shot ? 'text-slate-100' : 'text-slate-500 hover:text-slate-300')}
          >
            {p}
          </p>
        ))}
      </div>
    </div>
  )
}
