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
export const PACMAN_BASE_SPEED = 8;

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
