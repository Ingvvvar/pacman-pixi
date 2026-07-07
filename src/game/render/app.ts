import { Application, Container, type Ticker } from 'pixi.js'
import { commandBridge, gameBridge, type GameCommand } from '../bridge'
import { DYING_TICKS, FRUIT_POS, GRID_COLS, GRID_ROWS, LOGIC_HZ, MAX_FRAME_MS, TILE_SIZE } from '../core/constants'
import {
  createGame,
  quitToMenu,
  startGame,
  tickGame,
  togglePause,
  type GameState,
  type GameStatus,
  type TickEvent,
} from '../core/gameState'
import type { GhostState } from '../core/ghosts/ghost'
import { lerp, lerpWrapped } from '../core/interpolate'
import { tileKey } from '../core/maze'
import { setPendingDirection } from '../core/pacman'
import { createAudioEngine } from './audio'
import { BURSTS, createEffectsLayer } from './effects'
import { createGhostSprite, type GhostAppearance } from './ghostSprites'
import { attachKeyboardInput } from './input'
import { createMazeLayer } from './mazeRenderer'
import { createFruitSprite, createPacmanSprite, drawFruit, fruitKindForLevel } from './sprites'
import { attachTouchInput } from './touchInput'

/** Logical scene size in pixels (the maze grid at TILE_SIZE). */
export const SCENE_WIDTH = GRID_COLS * TILE_SIZE
export const SCENE_HEIGHT = GRID_ROWS * TILE_SIZE

const TICK_MS = 1000 / LOGIC_HZ
/** Frightened ghosts flash white for the last two seconds. */
const FLASH_WINDOW_TICKS = 2 * LOGIC_HZ
const FLASH_PERIOD_TICKS = 16
/** Maze flash cadence during LEVEL_COMPLETE. */
const MAZE_FLASH_PERIOD_TICKS = 15
/** Death screen shake: applied to the scene INSIDE the letterbox. */
const SHAKE_DURATION_MS = 300
const SHAKE_AMPLITUDE_PX = 3 // logical px, scaled with the scene
/** Energizer pulse tween. */
const PULSE_HZ = 1.6
const PULSE_SCALE = 0.25

export interface GameApp {
  app: Application
  /** Root of the letterboxed scene; all game layers live inside. */
  scene: Container
  /** Core game state (read-only for callers; the loop owns mutation). */
  game: GameState
  destroy(): void
}

function ghostAppearance(ghost: GhostState, frightenedTicksLeft: number): GhostAppearance {
  if (ghost.status === 'eaten' || ghost.status === 'entering') return 'eaten'
  if (!ghost.frightened) return 'normal'
  if (frightenedTicksLeft < FLASH_WINDOW_TICKS && Math.floor(frightenedTicksLeft / FLASH_PERIOD_TICKS) % 2 === 0) {
    return 'flash'
  }
  return 'frightened'
}

/** Creates and initializes the Pixi application (async in v8). */
export async function createGameApp(): Promise<GameApp> {
  const app = new Application()
  await app.init({
    resizeTo: window,
    background: '#000000',
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  })

  if (import.meta.env.DEV) {
    // Expose for Pixi DevTools and debugging.
    ;(globalThis as Record<string, unknown>).__PIXI_APP__ = app
  }

  const game = createGame()

  const scene = new Container()
  app.stage.addChild(scene)

  const mazeLayer = createMazeLayer(game.maze)
  scene.addChild(mazeLayer.container)
  const fruit = createFruitSprite()
  fruit.position.set(FRUIT_POS.x * TILE_SIZE, FRUIT_POS.y * TILE_SIZE)
  scene.addChild(fruit)
  const pacman = createPacmanSprite()
  scene.addChild(pacman.view)
  const ghostSprites = game.ghosts.map((ghost) => createGhostSprite(ghost.name))
  for (const sprite of ghostSprites) scene.addChild(sprite.view)
  const effects = createEffectsLayer(app.renderer)
  scene.addChild(effects.container)
  if (import.meta.env.DEV) {
    // Dev-only: e2e stress checks (see .claude/skills/verify).
    ;(globalThis as Record<string, unknown>).__EFFECTS__ = effects
  }

  const audio = createAudioEngine()
  gameBridge.emit('muteChanged', audio.isMuted())

  // Interpolation anchors: the world positions at the previous logic tick.
  const prev = {
    pacman: { x: game.pacman.x, y: game.pacman.y },
    ghosts: game.ghosts.map((g) => ({ x: g.x, y: g.y })),
  }
  const capturePrev = (): void => {
    prev.pacman.x = game.pacman.x
    prev.pacman.y = game.pacman.y
    game.ghosts.forEach((g, i) => {
      prev.ghosts[i].x = g.x
      prev.ghosts[i].y = g.y
    })
  }

  let lastStatus: GameStatus = game.status
  let shakeMsLeft = 0
  let pulseMs = 0

  /** Translates core TickEvents into scene updates, SFX and bridge emissions. */
  const handleEvents = (events: TickEvent[]): void => {
    for (const event of events) {
      switch (event.type) {
        case 'pelletEaten': {
          const key = tileKey(event.pos)
          mazeLayer.pellets.get(key)?.destroy()
          mazeLayer.pellets.delete(key)
          gameBridge.emit('scoreChanged', event.score)
          gameBridge.emit('pelletsChanged', event.pelletsRemaining)
          const cx = event.pos.col + 0.5
          const cy = event.pos.row + 0.5
          if (event.kind === 'energizer') {
            audio.play('energizer')
            effects.spawnRing(cx, cy)
            effects.spawnBurst(cx, cy, BURSTS.energizer)
          } else {
            audio.play('waka')
            effects.spawnBurst(cx, cy, BURSTS.pellet)
          }
          break
        }
        case 'ghostEaten':
          gameBridge.emit('scoreChanged', event.score)
          effects.spawnScore(event.pos.col + 0.5, event.pos.row + 0.5, event.ghostScore)
          effects.spawnBurst(event.pos.col + 0.5, event.pos.row + 0.5, BURSTS.ghost)
          audio.play('ghostEaten')
          break
        case 'pacmanDied':
          gameBridge.emit('livesChanged', event.lives)
          effects.spawnBurst(game.pacman.x, game.pacman.y, BURSTS.death)
          audio.play('death')
          shakeMsLeft = SHAKE_DURATION_MS
          break
        case 'statusChanged':
          gameBridge.emit('statusChanged', event.status)
          if (event.status === 'ready' && (lastStatus === 'menu' || lastStatus === 'gameOver')) {
            audio.play('start')
          }
          lastStatus = event.status
          // Status flips teleport the cast (resets); never interpolate across.
          capturePrev()
          break
        case 'levelChanged':
          gameBridge.emit('levelChanged', event.level)
          mazeLayer.resetPellets()
          break
        case 'scoreChanged':
          gameBridge.emit('scoreChanged', event.score)
          break
        case 'livesChanged':
          gameBridge.emit('livesChanged', event.lives)
          break
        case 'extraLife':
          gameBridge.emit('livesChanged', event.lives)
          break
        case 'fruitSpawned':
          drawFruit(fruit, fruitKindForLevel(game.level))
          fruit.visible = true
          break
        case 'fruitExpired':
          fruit.visible = false
          break
        case 'fruitEaten':
          fruit.visible = false
          gameBridge.emit('scoreChanged', event.score)
          effects.spawnScore(FRUIT_POS.x, FRUIT_POS.y, event.fruitScore)
          audio.play('fruit')
          break
      }
    }
  }

  const runCommand = (command: GameCommand): void => {
    switch (command) {
      case 'start':
        audio.unlock() // user gesture: the only place the AudioContext starts
        handleEvents(startGame(game))
        break
      case 'togglePause':
        handleEvents(togglePause(game))
        break
      case 'quitToMenu':
        handleEvents(quitToMenu(game))
        break
      case 'toggleMute':
        audio.setMuted(!audio.isMuted())
        gameBridge.emit('muteChanged', audio.isMuted())
        break
    }
  }
  const detachInput = attachKeyboardInput((dir) => setPendingDirection(game.pacman, dir), runCommand)
  const offCommands = commandBridge.on('command', runCommand)
  const detachTouch = attachTouchInput(
    app.canvas,
    (dir) => setPendingDirection(game.pacman, dir),
    // Tap is contextual: start from the menus, pause mid-game.
    () => runCommand(game.status === 'menu' || game.status === 'gameOver' ? 'start' : 'togglePause'),
  )

  // Fixed-tick loop with an accumulator; render interpolates between the last
  // two ticks, so logic stays deterministic regardless of the render FPS.
  let accumulator = 0

  const gameLoop = (ticker: Ticker): void => {
    // Cap the elapsed time and drop the excess: returning from a background
    // tab must not fast-forward hundreds of ticks in one frame.
    accumulator += Math.min(ticker.deltaMS, MAX_FRAME_MS)
    while (accumulator >= TICK_MS) {
      accumulator -= TICK_MS
      capturePrev()
      handleEvents(tickGame(game))
    }

    const alpha = accumulator / TICK_MS
    pacman.update(
      // x wraps through the tunnel: lerp the short way, never across the map.
      lerpWrapped(prev.pacman.x, game.pacman.x, alpha, GRID_COLS),
      lerp(prev.pacman.y, game.pacman.y, alpha),
      game.pacman.dir,
      game.pacman.distanceTravelled,
    )
    // Death animation: pacman shrinks away while the world is frozen.
    const scale = game.status === 'dying' ? Math.max(game.statusTicks / DYING_TICKS, 0) : 1
    pacman.view.scale.set(scale)

    game.ghosts.forEach((ghost, i) => {
      ghostSprites[i].update(
        lerpWrapped(prev.ghosts[i].x, ghost.x, alpha, GRID_COLS),
        lerp(prev.ghosts[i].y, ghost.y, alpha),
        ghost.dir,
        ghostAppearance(ghost, game.frightenedTicksLeft),
      )
    })

    // Level-complete celebration: the maze walls flash white/blue.
    mazeLayer.setWallsFlash(
      game.status === 'levelComplete' && Math.floor(game.statusTicks / MAZE_FLASH_PERIOD_TICKS) % 2 === 0,
    )

    // Energizer pulse (a handful of dots; frozen while paused looks fine).
    pulseMs += ticker.deltaMS
    const pulse = 1 + PULSE_SCALE * Math.sin((pulseMs / 1000) * Math.PI * 2 * PULSE_HZ)
    for (const dot of mazeLayer.energizers) {
      if (!dot.destroyed) dot.scale.set(pulse)
    }

    // Screen shake: jitter the scene INSIDE the letterbox; the canvas and the
    // letterbox stay put. Decays over SHAKE_DURATION_MS.
    if (shakeMsLeft > 0) {
      shakeMsLeft = Math.max(shakeMsLeft - ticker.deltaMS, 0)
      const falloff = shakeMsLeft / SHAKE_DURATION_MS
      const amp = SHAKE_AMPLITUDE_PX * falloff * scene.scale.x
      scene.position.set(
        letterbox.x + (Math.random() * 2 - 1) * amp,
        letterbox.y + (Math.random() * 2 - 1) * amp,
      )
    } else {
      scene.position.set(letterbox.x, letterbox.y)
    }

    effects.update(ticker.deltaMS)
  }
  app.ticker.add(gameLoop)

  // Letterbox: uniform scale, centered; margins stay the stage background color.
  const letterbox = { x: 0, y: 0 }
  const layout = (): void => {
    const scale = Math.min(app.screen.width / SCENE_WIDTH, app.screen.height / SCENE_HEIGHT)
    scene.scale.set(scale)
    letterbox.x = (app.screen.width - SCENE_WIDTH * scale) / 2
    letterbox.y = (app.screen.height - SCENE_HEIGHT * scale) / 2
    scene.position.set(letterbox.x, letterbox.y)
  }
  layout()
  app.renderer.on('resize', layout)

  const destroy = (): void => {
    detachInput()
    detachTouch()
    offCommands()
    audio.destroy()
    app.ticker.remove(gameLoop)
    app.renderer.off('resize', layout)
    app.destroy(true, { children: true })
  }

  return { app, scene, game, destroy }
}
