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
export const GHOST_SPEED = 7.5;
export const FRIGHTENED_SPEED = 5;
/** Eaten ghosts (eyes) race back to the house. */
export const EATEN_SPEED = 12;
export const HOUSE_BOUNCE_SPEED = 3;

// --- Ghost mode waves (see docs/SPEC.md) ---
export const SCATTER_TICKS = 7 * LOGIC_HZ;
export const CHASE_TICKS = 20 * LOGIC_HZ;
export const FRIGHTENED_TICKS = 6 * LOGIC_HZ;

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

// --- Death / respawn (minimal freeze; full state machine arrives in phase 5) ---
export const DEATH_FREEZE_TICKS = LOGIC_HZ; // 1s: world frozen, death animation
export const RESPAWN_FREEZE_TICKS = LOGIC_HZ; // 1s: READY surrogate after reset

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
