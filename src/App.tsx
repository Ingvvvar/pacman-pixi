import { GameCanvas } from './ui/GameCanvas'
import { Hud } from './ui/Hud'
import { Overlays } from './ui/Overlays'
import { useGameEvent } from './ui/useGameEvent'

export default function App() {
  const status = useGameEvent('statusChanged', 'menu')
  return (
    <main className="app">
      <GameCanvas />
      <Hud />
      <Overlays status={status} />
    </main>
  )
}
