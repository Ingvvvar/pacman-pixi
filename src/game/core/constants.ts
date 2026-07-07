// All gameplay constants live here (see docs/SPEC.md). No magic numbers elsewhere.

// --- Maze grid (classic layout) ---
export const GRID_COLS = 28;
export const GRID_ROWS = 31;
/** Logical tile size in pixels; the render layer scales it up. */
export const TILE_SIZE = 8;

// --- Timing ---
/** Fixed logic tick rate, Hz. Render interpolates between ticks. */
export const LOGIC_HZ = 60;
/**
 * Per-frame elapsed-time cap for the tick accumulator, ms. After a background
 * tab stall the excess is dropped, so logic never catches up hundreds of
 * ticks in a single frame.
 */
export const MAX_FRAME_MS = 250;

// --- Speeds (tiles per second) ---
/** Level-1 speed; per-level speeds live in LEVELS below. */
export const PACMAN_BASE_SPEED = 8;
/** Constant speed of the scripted house exit (not level-scaled). */
export const GHOST_SPEED = 7.5;
/** Eaten ghosts (eyes) race back to the house; constant across levels. */
export const EATEN_SPEED = 12;
export const HOUSE_BOUNCE_SPEED = 3;

// --- Ghost mode waves (see docs/SPEC.md); constant across levels ---
export const SCATTER_TICKS = 7 * LOGIC_HZ;
export const CHASE_TICKS = 20 * LOGIC_HZ;

// --- Ghost house ---
/** Pellets eaten before each ghost leaves the house (Blinky starts outside). */
export const HOUSE_EXIT_PELLETS = { blinky: 0, pinky: 0, inky: 30, clyde: 60 } as const;
/** No pellet eaten for this long releases the next ghost anyway. */
export const HOUSE_EXIT_FALLBACK_TICKS = 4 * LOGIC_HZ;
/** House geometry in tile units (door straddles cols 13-14 at row 12). */
export const GHOST_HOUSE = {
  doorX: 14,
  exitY: 11.5,
  centerY: 14.5,
  slotX: { blinky: 14, pinky: 14, inky: 12, clyde: 16 },
} as const;

/**
 * Junction tiles where ghosts must not turn UP during scatter/chase
 * (classic red zones): in front of the house door and at Pacman's
 * spawn corridor. Ignored in frightened/eaten.
 */
export const RESTRICTED_UP_TILES: ReadonlyArray<{ col: number; row: number }> = [
  { col: 12, row: 11 },
  { col: 15, row: 11 },
  { col: 12, row: 23 },
  { col: 15, row: 23 },
];

// --- Timed statuses (state machine, see gameState.ts) ---
export const READY_TICKS = 2 * LOGIC_HZ; // "READY!" pause before play
export const DYING_TICKS = LOGIC_HZ; // death animation, world frozen
export const GAME_OVER_TICKS = 3 * LOGIC_HZ; // then back to the menu
export const LEVEL_COMPLETE_TICKS = 2.5 * LOGIC_HZ; // maze flash

// --- Level progression (speeds in tiles/sec; see docs/SPEC.md) ---
export interface LevelConfig {
  pacmanSpeed: number;
  ghostSpeed: number;
  frightenedSpeed: number;
  frightenedTicks: number;
  fruitScore: number;
}
/** Indexed via levelConfig(); levels beyond the table reuse the last row. */
export const LEVELS: readonly LevelConfig[] = [
  { pacmanSpeed: 8.0, ghostSpeed: 7.5, frightenedSpeed: 5.0, frightenedTicks: 6 * LOGIC_HZ, fruitScore: 100 },
  { pacmanSpeed: 8.5, ghostSpeed: 8.0, frightenedSpeed: 5.5, frightenedTicks: 5 * LOGIC_HZ, fruitScore: 200 },
  { pacmanSpeed: 9.0, ghostSpeed: 8.5, frightenedSpeed: 6.0, frightenedTicks: 4 * LOGIC_HZ, fruitScore: 300 },
  { pacmanSpeed: 9.5, ghostSpeed: 9.0, frightenedSpeed: 6.5, frightenedTicks: 3 * LOGIC_HZ, fruitScore: 500 },
  { pacmanSpeed: 10.0, ghostSpeed: 9.5, frightenedSpeed: 7.0, frightenedTicks: 2 * LOGIC_HZ, fruitScore: 500 },
];

export function levelConfig(level: number): LevelConfig {
  return LEVELS[Math.min(level - 1, LEVELS.length - 1)];
}

// --- Fruit ---
/** Pellets eaten this level that trigger a fruit spawn. */
export const FRUIT_SPAWN_PELLETS: readonly number[] = [70, 170];
/** Fixed lifetime (the arcade randomizes 9-10s; fixed keeps runs deterministic). */
export const FRUIT_TICKS = 9 * LOGIC_HZ;
/** Classic spot right below the ghost house, straddling tiles (13,17)/(14,17). */
export const FRUIT_POS = { x: 14, y: 17.5 } as const;

// --- PRNG ---
/** Default seed for the deterministic frightened-mode randomness. */
export const DEFAULT_SEED = 0x2f6e2b1;

// --- Pellets ---
export const PELLET_COUNT = 240;
export const ENERGIZER_COUNT = 4;

// --- Spawn positions (tile coordinates) ---
/** Pacman spawns centered between this tile and its right neighbour (classic). */
export const PACMAN_SPAWN_TILE = { col: 13, row: 23 } as const

// --- Scoring ---
export const PELLET_SCORE = 10;
export const ENERGIZER_SCORE = 50;
/** Ghost kill chain within one frightened period. */
export const GHOST_SCORES = [200, 400, 800, 1600] as const;
export const EXTRA_LIFE_SCORE = 10_000;
export const STARTING_LIVES = 3;
