import { GameCanvas } from './ui/GameCanvas'

// Screen routing (Menu / Game / GameOver) arrives with phase 5; game screen only for now.
export default function App() {
  return (
    <main className="app">
      <GameCanvas />
    </main>
  )
}
