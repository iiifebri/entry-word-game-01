// INKWELL tuning: every number comes from DESIGN.md §2.2 / §6 (ink 65-5r,
// 2 ink per stroke, refund min(20, 5x(L-4)+6xrare), score L^2x2, streak cap x2.0).
export const FIELD_W = 1280;
export const FIELD_H = 720;
export const STEP = 1 / 60;
export const ROUND_SECONDS = 30;
export const ROUND_COUNT = 5;
export const INK_PER_STROKE = 2;
export const MIN_WORD_LENGTH = 3;
export const RARE_LETTERS = "JQXZ";
export const REFUND_PER_EXTRA_LETTER = 5;
export const REFUND_PER_RARE_LETTER = 6;
export const REFUND_CAP = 20;
export const BLOT_PENALTY = 4;
export const LOW_INK_AT = 12;

// Ink at the start of round r (1-based): 65 - 5r -> 60, 55, 50, 45, 40.
export function INK_START_FOR_ROUND(r) { return 65 - 5 * r; }
// Tray size per round: 7 tiles in rounds 1-2, 6 tiles from round 3 on.
export function TRAY_SIZE_FOR_ROUND(r) { return r <= 2 ? 7 : 6; }

// Strokes per capital block letter (DESIGN §2.2(a), one stroke = one pen
// movement without lifting the pen, minimal block form).
export const LETTER_STROKES = {
  C: 1, I: 1, J: 1, O: 1, S: 1, U: 1,
  B: 2, D: 2, G: 2, L: 2, P: 2, Q: 2, T: 2, V: 2, X: 2,
  A: 3, F: 3, H: 3, K: 3, N: 3, R: 3, Y: 3, Z: 3,
  E: 4, M: 4, W: 4,
};

// Tray deal weights (DESIGN §2.2(h), total weight 120). Rare letters weigh 2:
// a 7-tile tray holds at least one rare letter about 38% of the time.
export const DEAL_WEIGHTS = [
  ["E", 12], ["A", 9], ["I", 9], ["O", 8], ["N", 7], ["R", 7], ["T", 7],
  ["L", 6], ["S", 6], ["U", 5], ["D", 4], ["G", 4],
  ["B", 3], ["C", 3], ["M", 3], ["P", 3], ["F", 3], ["H", 3], ["W", 3], ["Y", 3],
  ["K", 2], ["V", 2], ["J", 2], ["Q", 2], ["X", 2], ["Z", 2],
];

// Palette (DESIGN §6): desk paper, ink blue-black, one red accent = risk only.
export const PALETTE = {
  PAPER: "#F7F1E3",
  TILE: "#FFFDF6",
  INK: "#1A1A1A",
  INK_BLUE: "#1F3A5F",
  TILE_EDGE: "#D8CDB2",
  RED: "#8B0000",
  WHITE: "#FFFFFF",
};

export const BEST_KEY = "inkwell-best";
export const MUTE_KEY = "inkwell-muted";

// Layout geometry (DESIGN §4, field 1280x720). One source of truth shared by
// render.js (drawing) and input.js (click hit-testing).
export const TOP_BAR_H = 72;
export const TILE_SIZE = 92;
export const TILE_GAP = 14;
export const TRAY_Y = 170;
export function trayStartX(traySize) { return traySize === 7 ? 276 : 322; }
export function trayTileRect(index, traySize) {
  return {
    x: trayStartX(traySize) + index * (TILE_SIZE + TILE_GAP),
    y: TRAY_Y,
    w: TILE_SIZE,
    h: TILE_SIZE,
  };
}
export const SUBMIT_BUTTON = { x: 1080, y: 560, w: 168, h: 56 };
