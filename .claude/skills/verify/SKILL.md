---
name: verify
description: How to launch and drive this Pacman game in a browser to verify changes end-to-end
---

# Verifying the Pacman game

## Launch

```bash
npm run dev        # Vite dev server, prints http://localhost:5173
```

Run in background; the URL appears within ~1s in the output.

## GOTCHA: rAF throttling (occluded window)

If the Playwright browser window is hidden behind other windows, macOS Chromium
throttles requestAnimationFrame to ~1 fps even though `document.visibilityState`
is "visible". Symptoms: `browser_take_screenshot` times out, game runs in slow
motion (the accumulator clamp keeps it at ~15 ticks/s). **Always call
`page.bringToFront()` (via `browser_run_code_unsafe`) before timing-sensitive
runs**, and re-check `__PIXI_APP__.ticker.FPS` if behavior looks wrong. A page
left throttled for minutes accumulates game time — standing Pacman gets killed
by chase waves repeatedly; reload before measuring anything.

## Introspection

Dev builds also expose `window.__EFFECTS__` (particle/popup layer) for
stress checks: `spawnBurst`, `spawnScore`, `activeParticles()`.

Rendering gotcha: `renderer.generateTexture` defaults to resolution 1 —
tiny shapes become blobs under the ~4-6x letterbox scale. Pass
`{ target, resolution: 8 }`.

## Introspection (game state)

Dev builds expose `window.__GAME__` — the live core `GameState` of the
SURVIVING app instance (set in `GameCanvas.tsx` after StrictMode's double
mount settles; `__PIXI_APP__` may point to the destroyed twin). Poll it to
observe status/lives/score/ghost transitions with timestamps instead of
guessing from pixels. Setting fields (`frightenedTicksLeft`, ghost
positions/flags) is fine for RENDER checks, but keep combos legit — e.g.
real eaten ghosts always have `frightened: false`.

## GOTCHA: keys and idle farming

- `KeyP`/`KeyQ`/WASD are matched by `event.code`. Synthetic
  `new KeyboardEvent('keydown', {key: 'p'})` has an EMPTY code and silently
  does nothing — use `page.keyboard.press('KeyP')` (real events) or pass
  `{code: 'KeyP'}` explicitly. Arrows/Enter/Escape match by `event.key`, so
  either way works for them.
- Wall-clock gaps between tool calls are minutes of game time: chase waves
  farm an idle Pacman to game over (and back to the menu). Do a whole
  scenario inside ONE `browser_run_code_unsafe` call, poll positions instead
  of fixed sleeps, and re-pin injected ghost positions while waiting.

## Drive (Playwright MCP)

- `browser_navigate` to the dev URL; the game starts immediately (no menu yet —
  Pacman auto-runs left from spawn and stops at the wall near tile (6, 23)).
- Keyboard input listens on `window` `keydown`. Simulate via `browser_evaluate`:
  `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }))`.
  WASD is matched by `event.code` (`{ code: 'KeyA' }`), arrows by `event.key`.
- Timed sequences (buffered turns, tunnel runs): chain `setTimeout` inside one
  `browser_evaluate` — MCP call latency (~0.5–1s) is too coarse for 8 tiles/sec.
- `browser_take_screenshot` saves into the **project root** (pollutes the repo —
  move/delete afterwards), not `.playwright-mcp/`.

## Catching Pacman mid-motion (mouth animation)

Full-page screenshots usually land on a stopped Pacman (mouth closed: stops are
always at whole-cycle distances). For a deterministic mid-motion frame use the
dev-only Pixi handle:

```js
() => new Promise((resolve) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }));
  setTimeout(async () => {
    resolve(await window.__PIXI_APP__.renderer.extract.base64(window.__PIXI_APP__.app?.stage ?? window.__PIXI_APP__.stage));
  }, 220); // ~220ms after start = mouth wide open (cycle is 62.5ms)
})
```

Save with the evaluate `filename` option, strip the `data:image/png;base64,`
prefix (and surrounding quotes), `base64 -d` to a PNG, crop with `sips`.

## Useful score math for assertions

Pellet 10, energizer 50. From spawn the auto-run left eats 7 pellets → SCORE 70.
Row/col walkability is `MAZE_LAYOUT` in `src/game/core/maze.ts` (`.` pellet,
`o` energizer, ` ` path, `_` void, `h` house, `-` door).

## Check

`browser_console_messages` (level warning, all: true) must show 0 errors/warnings.
HUD (score, hearts) is React DOM, visible in screenshots at the top of the page.
