# PROGRESS

## Фаза 1 — Init ✅ (2026-07-06)

Сделано:

- Каркас Vite 8 + React 19 + TypeScript 6 (strict) + Pixi.js 8.19.
- Структура каталогов по CLAUDE.md: `src/ui/`, `src/game/core/`, `src/game/render/`, `src/assets/`.
- `game/core/constants.ts` — стартовые константы геймплея из SPEC (сетка 28×31, скорости, счёт).
- `game/bridge.ts` — типизированный event emitter (Pixi → React), покрыт тестами.
- `game/render/app.ts` — асинхронный init Pixi Application (v8 API), плейсхолдер-рамка.
- `ui/GameCanvas.tsx` — монтирование Pixi в div вне React-рендера, с флагом отмены
  (защита от unmount/StrictMode-remount до завершения async init).
- ESLint (flat config) вместо oxlint из шаблона — по требованию CLAUDE.md.
- Vitest: 10 unit-тестов (constants, bridge).
- `git init` (без коммитов), `.gitignore` из шаблона.

Проверено: `npm run build`, `npm run test`, `npm run lint` — чисто; канвас монтируется в браузере.

## Дальше

- **Фаза 2 — Лабиринт**: карта строковым массивом в `maze.ts`, тайлы (стены, пеллеты,
  энерджайзеры, дом призраков, туннель), рендер стен и пеллет, масштабирование canvas
  под окно (letterboxing).

## Известные проблемы

- Нет.
