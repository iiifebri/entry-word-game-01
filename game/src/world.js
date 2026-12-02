// INKWELL world: state, words, rounds, score, feedback, ink economy.
// No drawing, no browser, no sound. All randomness comes from the world's
// seeded RNG, so the same seed always deals the same trays.
import { createRandom } from "./random.js";
import {
  BLOT_PENALTY,
  DEAL_WEIGHTS,
  INK_PER_STROKE,
  INK_START_FOR_ROUND,
  LETTER_STROKES,
  LOW_INK_AT,
  MIN_WORD_LENGTH,
  RARE_LETTERS,
  REFUND_CAP,
  REFUND_PER_EXTRA_LETTER,
  REFUND_PER_RARE_LETTER,
  ROUND_SECONDS,
  TRAY_SIZE_FOR_ROUND,
} from "./config.js";

// The ledger: 240 common English words, A-Z only, no proper names.
// 4 length bands x 60 words; 80 of them hold a rare letter (J/Q/X/Z), so the
// rare-letter refund is reachable, not theory. Every word below was checked
// against the clean-cost rule (DESIGN §2.2(c)): cost - refund >= 2, so even
// the cheapest valid word still drains the ink pot.
export const WORDS = Object.freeze([
  // Band L3 (60 words).
  "CAT", "DOG", "SUN", "RAT", "FOX", "BOX", "JAM", "ZOO", "JOY", "ZIP",
  "ICE", "EGG", "ANT", "BEE", "COW", "PIG", "HEN", "OWL", "ELK", "APE",
  "BAT", "HAT", "RUN", "JOG", "JAW", "JIG", "ZIG", "ZIT", "ZAP", "ZEN",
  "QAT", "ZED", "FIX", "MIX", "SIX", "TAX", "WAX", "AXE", "TOP", "MAP",
  "CUP", "PEN", "INK", "RED", "SKY", "SEA", "FUN", "BIG", "OLD", "NEW",
  "HOT", "DRY", "WET", "GEM", "LOG", "FIG", "YAK", "BUS", "CAR", "TEA",
  // Band L4 (60 words).
  "STAR", "FISH", "BIRD", "MOON", "WOLF", "BEAR", "LION", "FROG", "DUCK", "GOAT",
  "LAMP", "BOOK", "DESK", "DOOR", "WALL", "ROOF", "FIRE", "WIND", "RAIN", "SNOW",
  "LEAF", "TREE", "ROSE", "GOLD", "IRON", "MILK", "RICE", "SOUP", "CAKE", "PLUM",
  "PEAR", "KIWI", "LIME", "QUIZ", "JAZZ", "JUMP", "JEEP", "ZOOM", "ZONE", "FUZZ",
  "BUZZ", "HAZE", "MAZE", "DOZE", "GAZE", "LAZY", "COZY", "HAZY", "JOLT", "JUNK",
  "QUIT", "QUAD", "QUAY", "EXAM", "EXIT", "AXIS", "ONYX", "JAWS", "JARS", "JOBS",
  // Band L5 (60 words).
  "TRAIN", "STAIN", "PLANT", "WATER", "EARTH", "STONE", "BRICK", "CLOUD", "STORM", "OCEAN",
  "RIVER", "APPLE", "BREAD", "HONEY", "SUGAR", "SPICE", "MUSIC", "DANCE", "LIGHT", "MAGIC",
  "DREAM", "SLEEP", "HEART", "SMILE", "LAUGH", "BRAVE", "SWIFT", "QUIET", "QUICK", "QUILT",
  "QUOTA", "QUEEN", "QUEST", "JUMBO", "JUICE", "JOKES", "JELLY", "JAZZY", "FUZZY", "BUZZY",
  "FIZZY", "ZEBRA", "ZONES", "ZESTY", "ZIPPY", "PIXEL", "BOXER", "FIXED", "MIXED", "OXBOW",
  "AXIOM", "EXACT", "EXTRA", "KNIFE", "WHEEL", "CLOCK", "CHAIR", "TABLE", "HORSE", "EAGLE",
  // Band L6-8 (60 words).
  "STRAIN", "STREAM", "PLANET", "GARDEN", "FOREST", "MEADOW", "BRIDGE", "CASTLE", "MARKET", "SILVER",
  "GOLDEN", "WINTER", "SUMMER", "AUTUMN", "SPRING", "HARVEST", "LANTERN", "JOURNEY", "MYSTERY", "WHISPER",
  "THUNDER", "RAINBOW", "SUNRISE", "MOONLIT", "STARLIT", "KINGDOM", "FREEDOM", "COURAGE", "PICTURE", "CAPTAIN",
  "VOYAGER", "EXPLORER", "TREASURE", "MOUNTAIN", "STARDUST", "FIREWORK", "KEYBOARD", "NOTEBOOK", "BACKPACK", "CAMPFIRE",
  "CROSSING", "OCCASION", "CUCUMBER", "SANDWICH", "MIDNIGHT", "SUNSET", "SUNSHINE", "BLUEBIRD", "FIREFLY", "SEASHORE",
  "STARFISH", "LADYBUG", "HONEYBEE", "DRAGON", "PHOENIX", "UNICORN", "MERMAID", "WIZARD", "JUNGLE", "QUIVER",
]);

const WORD_SET = new Set(WORDS);

// Ink cost of one letter: 2 ink per stroke (DESIGN §2.2(a)).
export function letterCost(letter) {
  return (LETTER_STROKES[letter] ?? 0) * INK_PER_STROKE;
}

// Ink cost of a whole word: 2 ink per stroke of every letter.
export function wordCost(word) {
  let total = 0;
  for (const ch of word.toUpperCase()) total += letterCost(ch);
  return total;
}

// True when the word holds a rare letter (J, Q, X or Z).
export function hasRareLetter(word) {
  for (const ch of word.toUpperCase()) {
    if (RARE_LETTERS.includes(ch)) return true;
  }
  return false;
}

// Ink refunded by a word: min(20, 5x letters past 4 + 6x rare letters).
export function wordRefund(word) {
  const upper = word.toUpperCase();
  const extra = Math.max(0, upper.length - 4);
  let rare = 0;
  for (const ch of upper) if (RARE_LETTERS.includes(ch)) rare += 1;
  return Math.min(REFUND_CAP, REFUND_PER_EXTRA_LETTER * extra + REFUND_PER_RARE_LETTER * rare);
}

// Streak multiplier: 1.0 + 0.1 per valid word in a row, capped at 2.0.
export function streakMultiplier(streak) {
  return Math.min(2.0, 1.0 + 0.1 * streak);
}

// Score of a word: round(L^2 x 2 x multiplier), multiplier from the streak
// BEFORE this word (DESIGN §2.2(d)).
export function scoreWord(word, streakBefore) {
  const len = word.length;
  return Math.round(len * len * 2 * streakMultiplier(streakBefore));
}

// Words from the ledger that can be built from this tray, each tile once.
export function listFormableWords(tray) {
  const counts = {};
  for (const tile of tray) counts[tile.letter] = (counts[tile.letter] || 0) + 1;
  const found = [];
  for (const word of WORDS) {
    const need = {};
    let ok = true;
    for (const ch of word) {
      need[ch] = (need[ch] || 0) + 1;
      if (need[ch] > (counts[ch] || 0)) { ok = false; break; }
    }
    if (ok) found.push(word);
  }
  return found;
}

// Deal a tray of `size` letters from the seeded RNG. A tray is accepted only
// when at least 3 ledger words can be built from it; otherwise redeal (up to
// 20 tries with the same RNG, still deterministic) and keep the richest tray.
export function dealTray(random, size) {
  let bestTray = null;
  let bestCount = -1;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const tray = [];
    for (let i = 0; i < size; i += 1) {
      tray.push({ letter: random.pickWeighted(DEAL_WEIGHTS), used: false });
    }
    const count = listFormableWords(tray).length;
    if (count >= 3) return tray;
    if (count > bestCount) { bestCount = count; bestTray = tray; }
  }
  return bestTray;
}

// A fresh game state at the title screen, round 1 dealt from the seed.
export function createWorld(seed) {
  const random = createRandom(seed);
  return {
    seed,
    random,
    phase: "title",
    round: 1,
    ink: INK_START_FOR_ROUND(1),
    inkStart: INK_START_FOR_ROUND(1),
    tray: dealTray(random, TRAY_SIZE_FOR_ROUND(1)),
    current: "",
    currentTiles: [],
    score: 0,
    roundScore: 0,
    streak: 0,
    best: 0,
    timeLeft: ROUND_SECONDS,
    feedback: "",
    feedbackKind: "info",
    log: [],
    endReason: "",
    lastWord: "",
    lastWordLongOrRare: false,
    muted: false,
  };
}

// How many ledger words the current tray can still build.
export function formableCount(world) {
  return listFormableWords(world.tray).length;
}

// Type one letter: take the first free tile holding it (ignored when the
// tray holds no free copy). Returns true when a tile was taken.
export function typeLetter(world, letter) {
  if (world.phase !== "playing") return false;
  const upper = letter.toUpperCase();
  for (let i = 0; i < world.tray.length; i += 1) {
    const tile = world.tray[i];
    if (!tile.used && tile.letter === upper) {
      tile.used = true;
      world.currentTiles.push(i);
      world.current += upper;
      return true;
    }
  }
  return false;
}

// Undo the last typed letter and free its tile.
export function backspaceLetter(world) {
  if (world.currentTiles.length === 0) return false;
  const index = world.currentTiles.pop();
  world.tray[index].used = false;
  world.current = world.current.slice(0, -1);
  return true;
}

// Live cost preview for the word being typed: { cost, refund, net }.
export function currentPreview(world) {
  const cost = wordCost(world.current);
  const refund = wordRefund(world.current);
  return { cost, refund, net: cost - refund };
}

// Replace each spent tile with a fresh letter from the same seeded draw,
// keeping tile order, then make sure the new tray can still build a word.
function refillTray(world) {
  for (let i = 0; i < world.tray.length; i += 1) {
    if (world.tray[i].used) {
      world.tray[i] = { letter: world.random.pickWeighted(DEAL_WEIGHTS), used: false };
    }
  }
  ensurePlayableTray(world);
}

// When a refilled tray builds no ledger word at all, swap its cheapest tile
// for a fresh letter (up to 7 swaps, same seeded draw) until a word appears.
export function ensurePlayableTray(world) {
  for (let tries = 0; tries < 7; tries += 1) {
    if (listFormableWords(world.tray).length > 0) return;
    let cheapest = 0;
    for (let i = 1; i < world.tray.length; i += 1) {
      if (letterCost(world.tray[i].letter) < letterCost(world.tray[cheapest].letter)) cheapest = i;
    }
    world.tray[cheapest] = { letter: world.random.pickWeighted(DEAL_WEIGHTS), used: false };
  }
}

// Submit the typed word. Returns feedback { ok, points, inkDelta, refund,
// reason }. Valid words pay ink, refund ink, score points and grow the
// streak; unknown words blot the page (-4 ink, streak reset); words under 3
// letters are not submitted at all.
export function submitWord(world, word) {
  const upper = word.toUpperCase();
  if (upper.length < MIN_WORD_LENGTH) {
    world.feedback = "TOO SHORT — NEED 3+ LETTERS";
    world.feedbackKind = "info";
    return { ok: false, points: 0, inkDelta: 0, refund: 0, reason: "short" };
  }
  if (!WORD_SET.has(upper)) return applyBlot(world, upper);
  const cost = wordCost(upper);
  const refund = wordRefund(upper);
  const net = cost - refund;
  const mult = streakMultiplier(world.streak);
  const points = scoreWord(upper, world.streak);
  world.ink = world.ink - cost + refund;
  world.score += points;
  world.roundScore += points;
  world.streak += 1;
  world.lastWord = upper;
  world.lastWordLongOrRare = upper.length >= 5 || hasRareLetter(upper);
  world.log.unshift({ word: upper, points, inkDelta: -net });
  if (world.log.length > 4) world.log.pop();
  world.feedback = "✓ " + upper + " +" + points + " · INK −" + net + " · STREAK x" + mult.toFixed(1)
    + (refund > 0 ? " · REFUND +" + refund : "");
  world.feedbackKind = "valid";
  refillTray(world);
  world.current = "";
  world.currentTiles = [];
  if (world.ink <= 0) {
    world.ink = 0;
    endRound(world, "INK RAN OUT");
  }
  return { ok: true, points, inkDelta: -net, refund, reason: "valid" };
}

// A word that is not in the ledger: blot the page, flat -4 ink, streak reset
// to 0. The typed letters return to the tray (they were never spent).
export function applyBlot(world, word) {
  world.ink -= BLOT_PENALTY;
  world.streak = 0;
  world.lastWord = word;
  world.lastWordLongOrRare = false;
  world.log.unshift({ word, points: 0, inkDelta: -BLOT_PENALTY });
  if (world.log.length > 4) world.log.pop();
  world.feedback = "✗ " + word + " NOT IN THE LEDGER · BLOT −4 INK · STREAK RESET";
  world.feedbackKind = "invalid";
  for (const index of world.currentTiles) world.tray[index].used = false;
  world.current = "";
  world.currentTiles = [];
  if (world.ink <= 0) {
    world.ink = 0;
    endRound(world, "INK RAN OUT");
  }
  return { ok: false, points: 0, inkDelta: -BLOT_PENALTY, refund: 0, reason: "invalid" };
}

// Count the round timer down; at zero the round ends with reason "TIME UP".
export function tickTimer(world, dt) {
  if (world.phase !== "playing") return;
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    endRound(world, "TIME UP");
  }
}

// Close the round: freeze play, record the reason, keep the best score.
export function endRound(world, reason) {
  world.phase = "roundOver";
  world.endReason = reason;
  world.current = "";
  world.currentTiles = [];
  if (world.score > world.best) world.best = world.score;
}

// Open the next round: fresh ink and tray, timer reset, streak kept (the
// x2.0 cap is the cross-round safeguard, DESIGN §2.2(d)).
export function startNextRound(world) {
  world.round += 1;
  world.inkStart = INK_START_FOR_ROUND(world.round);
  world.ink = world.inkStart;
  world.tray = dealTray(world.random, TRAY_SIZE_FOR_ROUND(world.round));
  world.timeLeft = ROUND_SECONDS;
  world.roundScore = 0;
  world.log = [];
  world.feedback = "";
  world.feedbackKind = "info";
  world.current = "";
  world.currentTiles = [];
  world.endReason = "";
  world.phase = "playing";
}

// Back to round 1 with a clean score; the best score is kept.
export function resetGame(world) {
  world.round = 1;
  world.score = 0;
  world.roundScore = 0;
  world.streak = 0;
  world.inkStart = INK_START_FOR_ROUND(1);
  world.ink = world.inkStart;
  world.tray = dealTray(world.random, TRAY_SIZE_FOR_ROUND(1));
  world.timeLeft = ROUND_SECONDS;
  world.log = [];
  world.feedback = "";
  world.feedbackKind = "info";
  world.current = "";
  world.currentTiles = [];
  world.endReason = "";
  world.lastWord = "";
  world.lastWordLongOrRare = false;
  world.phase = "playing";
}

// Low-ink danger zone (DESIGN §2.2(b) / §3 step 6): ink at or under 12.
export function isLowInk(world) {
  return world.ink <= LOW_INK_AT;
}
