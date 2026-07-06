# Pacman Game — CLAUDE.md

## Проект

Красивая браузерная игра Pacman. Классический геймплей + современный визуальный полиш (свечение, частицы, плавные анимации).

## Стек

- **Vite** + **TypeScript** (strict)
- **Pixi.js v8** — весь рендеринг и игровой цикл
- **React 19** — только UI-оболочка: меню, HUD, паузы, экраны Game Over / Победы
- **npm** — ТОЛЬКО npm. Bun ЗАПРЕЩЁН (несовместимость с CPU, крашится).

## Критические архитектурные правила

1. **Игра живёт в Pixi, React — оболочка.**
   - Pixi `Application` монтируется в `<div ref>` один раз, живёт вне React-рендеров.
   - НИКОГДА не гонять игровое состояние (позиции, тики) через React state / Redux — 60fps убьёт рендеры.
   - Связь Pixi → React только через event emitter / callback для редких событий: счёт, жизни, смена состояния игры (пауза, game over, level complete).
   - `@pixi/react` НЕ использовать.

2. **Pixi.js v8 синтаксис (НЕ v7!):**
   - `const app = new Application(); await app.init({...})` — инициализация асинхронная.
   - `Graphics`: новый API — `.rect(x,y,w,h).fill(color)`, а не `beginFill/drawRect/endFill`.
   - `Assets.load()` для загрузки ресурсов.
   - Перед написанием кода при сомнениях сверяться с документацией Pixi v8.

3. **Игровая логика отделена от рендера.**
   - `src/game/core/` — чистая логика (grid, движение, AI призраков, коллизии). Без импортов Pixi. Покрывается unit-тестами.
   - `src/game/render/` — Pixi-слой, читает состояние из core и рисует.
   - Фиксированный тик логики (например, 60 Hz) + интерполяция рендера.

## Структура проекта

```
src/
  main.tsx              # React entry
  App.tsx               # роутинг экранов: Menu / Game / GameOver
  ui/                   # React-компоненты (HUD, меню, оверлеи)
  game/
    core/               # чистая логика: без Pixi, без DOM
      maze.ts           # карта, тайлы, пеллеты
      pacman.ts
      ghosts/           # AI: blinky, pinky, inky, clyde + режимы
      collision.ts
      gameState.ts      # состояние, счёт, жизни, уровни
    render/             # Pixi-слой
      app.ts            # init Pixi Application
      mazeRenderer.ts
      sprites.ts
      effects.ts        # частицы, свечение
    bridge.ts           # event emitter между core и React UI
  assets/
docs/
  SPEC.md               # спецификация геймплея — читать перед реализацией механик
```

## Команды

```
npm run dev        # dev-сервер
npm run build      # прод-сборка (tsc + vite build)
npm run test       # vitest — unit-тесты core-логики
npm run lint       # eslint
```

## Workflow (обязательно)

1. **Анализ** → 2. **План** → 3. **Одобрение пользователем** → 4. **Реализация** → 5. **Проверка** (build + тесты проходят) → 6. Пользователь коммитит сам.

- НЕ коммитить самостоятельно. Финальный commit всегда делает пользователь.
- Перед реализацией фазы — показать краткий план, дождаться подтверждения.
- После каждой фазы: `npm run build` и `npm run test` должны проходить чисто.
- Вести PROGRESS.md: что сделано, что дальше, известные проблемы.

## Конвенции кода

- TypeScript strict, без `any` (в крайнем случае `unknown` + narrowing).
- Именованные экспорты, без default export (кроме App.tsx).
- Константы геймплея (скорости, тайминги, счёт) — в одном файле `src/game/core/constants.ts`, не разбрасывать магические числа.
- Комментарии на английском, коммуникация с пользователем на русском.
