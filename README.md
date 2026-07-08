# Pacman

A classic Pacman with a modern neon finish — deterministic game core, authentic
ghost AI and fully synthesized sound, running on Pixi.js v8.

**▶ Play it live: [ingvvvar.github.io/pacman-pixi](https://ingvvvar.github.io/pacman-pixi/)**

![Gameplay](docs/gameplay.gif)

![Screenshot](docs/screenshot.png)

## Features

- **Classic ghost AI** — Blinky, Pinky, Inky and Clyde with their original
  chase targets, scatter/chase waves, frightened mode with the 200→1600 eat
  chain, and eyes racing home through the house door.
- **Deterministic core, 110 tests** — the whole simulation is pure logic with
  a seeded PRNG: the same inputs always produce the identical run, verified
  by chunking-independence tests (Vitest).
- **Fixed 60 Hz tick + render interpolation** — game logic never depends on
  the display frame rate; a background-tab stall can't fast-forward the world.
- **Synthesized audio, zero assets** — waka, jingles, chirps and the death
  siren are built from Web Audio oscillators at runtime, with a voice limiter
  and a leak-free node graph.
- **Touch controls** — swipe to steer, tap to start/pause.
- **Neon rendering on Pixi.js v8** — baked glow layer, particle bursts,
  screen shake, energizer pulse and per-level fruit sprites.

## Stack

Vite · TypeScript (strict) · React 19 (UI shell only) · Pixi.js 8 · Vitest

## How it was built

The game was developed in six spec-driven phases with
[Claude Code](https://claude.com/claude-code): each phase went through
*plan → human approval → TDD implementation → in-browser verification*
(Playwright driving the real game, down to pixel-level sharpness and
audio-graph leak measurements).

- [CLAUDE.md](CLAUDE.md) — architecture rules and workflow contract
- [docs/SPEC.md](docs/SPEC.md) — gameplay specification
- [PROGRESS.md](PROGRESS.md) — full phase-by-phase build log with recorded
  design decisions, measurements and accepted simplifications

## Run locally

```bash
npm install
npm run dev     # dev server
npm run test    # unit tests (Vitest)
npm run build   # production build
```

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | Arrows / WASD | Swipe |
| Start / restart | Enter | Tap (in menu) |
| Pause | Esc / P | Tap (in game) |
| Quit to menu | Q (paused) | — |
| Mute | M | 🔊 button |
