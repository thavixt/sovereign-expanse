// Connects the audio to the app (used once, in App): starts it on the first click or key
// press, follows the volume settings and the page's visibility, plays interface sounds
// (buttons, panels, refused orders) and the player's game events, and picks the music.
import { resultFor } from '../game/players'
import { useEffect } from 'react'
import type { PieceId } from './compose'
import { playSound, setPageVisible, setVolumes, soundJustPlayed, unlockAudio } from './engine'
import { eventSounds, fleetArrived } from './gameSounds'
import { playMusic } from './music'
import { SOUNDS, type SoundId } from './sounds'
import { MISSIONS } from '../game/campaign/missions'
import { isWaiting } from '../game/step'
import { sceneFor } from '../render/cinematics/cinematic'
import { useGameStore, type GameStore } from '../store/gameStore'
import type { Settings } from '../settings'

const volumesOf = (s: Settings) => ({ master: s.masterVolume / 100, music: s.musicVolume / 100, effects: s.effectsVolume / 100, muted: s.muted })

/** Panels and dialogs whose opening and closing make a sound (event dialogs have their event's sound instead). */
const PANELS = (s: GameStore): boolean[] => [
  s.researchOpen,
  s.diplomacyOpen,
  s.optionsOpen,
  s.fleetListOpen,
  s.bombTargetingOpen,
  s.endScreenOpen,
  s.selectedPlanetId !== null,
  s.openReportId !== null,
  s.eventLogOpen,
]

/** The music for what is on screen. */
export function pieceFor(s: Pick<GameStore, 'game' | 'me' | 'endScreenOpen'>): PieceId {
  const game = s.game
  if (!game) return 'title'
  if (game.outcome && s.endScreenOpen) return s.me && resultFor(game, s.me) === 'victory' ? 'victory' : 'defeat'
  // A 2D battle waits for the player only when it is fought in 2D.
  if (isWaiting(game)) return 'battle'
  // A campaign's prologue or epilogue playing its cinematic, read aloud.
  const { mission, story } = game.campaign ?? {}
  const campaign = mission ? MISSIONS[mission]?.campaign : undefined
  if (campaign && (story === 'intro' || story === 'outro') && sceneFor(campaign, story === 'intro' ? 'prologue' : 'epilogue')) return 'story'
  return 'expanse'
}

const isSound = (name: string): name is SoundId => name in SOUNDS

export function useAudio(): void {
  useEffect(() => {
    setVolumes(volumesOf(useGameStore.getState().settings))
    playMusic(pieceFor(useGameStore.getState()))
    // In dev builds, __sound('click') in the console plays a sound, for tuning.
    if (import.meta.env.DEV) (window as unknown as { __sound: typeof playSound }).__sound = playSound

    // Browsers allow sound only after the player's first gesture.
    const unlock = () => unlockAudio()
    // Buttons click: the state of a switch is read before the click changes it, the sound
    // played after, unless the click already made a sound of its own (an order, a panel).
    let pressed: { button: HTMLButtonElement; checked: string | null } | null = null
    const beforeClick = (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.('button')
      pressed = button && !button.disabled ? { button, checked: button.getAttribute('aria-checked') } : null
    }
    const afterClick = () => {
      const press = pressed
      pressed = null
      if (!press || soundJustPlayed()) return
      const wanted = press.button.dataset.sound
      if (wanted === 'none') return
      if (wanted && isSound(wanted)) playSound(wanted)
      else if (press.checked !== null) playSound(press.checked === 'true' ? 'toggleOff' : 'toggleOn')
      else playSound('click')
    }
    const onVisibility = () => setPageVisible(document.visibilityState !== 'hidden')
    document.addEventListener('pointerdown', unlock, true)
    document.addEventListener('keydown', unlock, true)
    document.addEventListener('click', beforeClick, true)
    document.addEventListener('click', afterClick)
    document.addEventListener('visibilitychange', onVisibility)

    const unsubscribe = useGameStore.subscribe((s, before) => {
      if (s.settings !== before.settings) setVolumes(volumesOf(s.settings))
      playMusic(pieceFor(s))
      if (s.notice && s.notice.nonce !== before.notice?.nonce) playSound('refused')
      // Game events: only while the same game goes on.
      if (s.game && s.me && before.game && s.game !== before.game && s.game.log !== before.game.log && s.game.options.seed === before.game.options.seed) {
        for (const sound of eventSounds(before.game, s.game, s.me)) playSound(sound)
      }
      if (s.game && s.me && before.game && s.game.fleets !== before.game.fleets && fleetArrived(before.game, s.game, s.me)) playSound('arrive')
      const now = PANELS(s)
      const was = PANELS(before)
      if (now.some((open, i) => open && !was[i])) playSound('open')
      else if (now.some((open, i) => !open && was[i])) playSound('close')
    })
    return () => {
      unsubscribe()
      document.removeEventListener('pointerdown', unlock, true)
      document.removeEventListener('keydown', unlock, true)
      document.removeEventListener('click', beforeClick, true)
      document.removeEventListener('click', afterClick)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])
}
