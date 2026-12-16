import GameScreen from './components/GameScreen'
import StartScreen from './components/StartScreen'
import { useGameStore } from './store/gameStore'
import { useAudio } from './audio/useAudio'

export default function App() {
  useAudio()
  const inGame = useGameStore((s) => s.game !== null)
  return inGame ? <GameScreen /> : <StartScreen />
}
