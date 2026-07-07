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
