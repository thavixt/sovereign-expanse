import { useEffect } from 'react'
import GameScreen from './components/GameScreen'
import StartScreen from './components/StartScreen'
import LobbyScreen from './components/online/LobbyScreen'
import { useNetStore } from './multiplayer/netStore'
import TouchTooltip from './components/TouchTooltip'
import { useGameStore } from './store/gameStore'
import { useAudio } from './audio/useAudio'

export default function App() {
  useAudio()
  // Esc opens the menu (Options) on every screen, and closes it again.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return
      const { optionsOpen, setOptionsOpen } = useGameStore.getState()
      e.preventDefault()
      setOptionsOpen(!optionsOpen)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
  const inGame = useGameStore((s) => s.game !== null)
  // An online session before its game (the lobby, connecting, or its end) has a screen of its own.
  const inSession = useNetStore((s) => s.role !== null || s.status !== 'idle')
  return (
    <>
      {inGame ? <GameScreen /> : inSession ? <LobbyScreen /> : <StartScreen />}
      <TouchTooltip />
    </>
  )
}
