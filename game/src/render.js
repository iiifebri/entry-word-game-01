// INKWELL render: draw the world to the canvas — word field, HUD, ink pot,
// how-to-play card, pause overlay and round-over panel (layout exact per
// DESIGN §4, field 1280x720, no essential text under 20 px).
import {
  FIELD_H,
  FIELD_W,
  PALETTE,
  ROUND_COUNT,
  SUBMIT_BUTTON,
  TOP_BAR_H,
  trayTileRect,
} from "./config.js";
import {
  currentPreview,
  formableCount,
  isLowInk,
  letterCost,
  streakMultiplier,
} from "./world.js";

const FONT = "system-ui, sans-serif";

function font(size, bold) {
  return (bold ? "bold " : "") + size + "px " + FONT;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return "TIME " + Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const trial = line === "" ? word : line + " " + word;
    if (ctx.measureText(trial).width <= maxWidth) {
      line = trial;
    } else {
      if (line !== "") lines.push(line);
      line = word;
    }
  }
  if (line !== "") lines.push(line);
  return lines;
}

// Top bar (all play states): band #1F3A5F, y 0-72.
export function drawTopBar(ctx, world) {
  ctx.fillStyle = PALETTE.INK_BLUE;
  ctx.fillRect(0, 0, FIELD_W, TOP_BAR_H);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.textBaseline = "middle";
  ctx.font = font(32, true);
  ctx.textAlign = "left";
  ctx.fillText("INKWELL", 32, 36);
  ctx.textAlign = "center";
  ctx.fillText("SCORE " + world.score, 640, 36);
  ctx.font = font(24, false);
  ctx.textAlign = "right";
  ctx.fillText("ROUND " + world.round + "/" + ROUND_COUNT, 1080, 36);
  ctx.font = font(28, true);
  ctx.fillText(formatTime(world.timeLeft), 1248, 36);
}

// Ink pot (x32 y140 w200 h340): label, pot filled from the bottom, big ink
// number, LOW INK! warning in red at 12 ink or under.
export function drawInkPot(ctx, world) {
  const low = isLowInk(world);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(24, false);
  ctx.fillText("INK", 132, 164);
  ctx.fillStyle = PALETTE.TILE;
  ctx.fillRect(52, 190, 160, 240);
  const ratio = Math.max(0, Math.min(1, world.ink / world.inkStart));
  const fillH = Math.round(240 * ratio);
  const fillTop = 190 + 240 - fillH;
  ctx.fillStyle = low ? PALETTE.RED : PALETTE.INK_BLUE;
  ctx.fillRect(52, fillTop, 160, fillH);
  ctx.lineWidth = 4;
  ctx.strokeStyle = low ? PALETTE.RED : PALETTE.INK;
  ctx.strokeRect(52, 190, 160, 240);
  ctx.font = font(40, true);
  // White digits on the fill when it covers them, dark digits on the tile.
  ctx.fillStyle = fillTop <= 281 ? PALETTE.WHITE : PALETTE.INK_BLUE;
  ctx.fillText(String(world.ink), 132, 310);
  if (low) {
    ctx.font = font(24, false);
    ctx.fillStyle = PALETTE.RED;
    ctx.fillText("LOW INK!", 132, 460);
  }
}

// Letter tray: 92x92 tiles, 14 px gaps; used tiles fade; pricey letters
// (E/M/W, 8 ink) carry a small red dot and a red cost number.
export function drawTray(ctx, world) {
  const size = world.tray.length;
  for (let i = 0; i < size; i += 1) {
    const tile = world.tray[i];
    const rect = trayTileRect(i, size);
    ctx.save();
    if (tile.used) ctx.globalAlpha = 0.35;
    ctx.fillStyle = PALETTE.TILE;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.TILE_EDGE;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    const cost = letterCost(tile.letter);
    if (cost === 8) {
      ctx.fillStyle = PALETTE.RED;
      ctx.beginPath();
      ctx.arc(rect.x + 12, rect.y + 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.INK;
    ctx.font = font(56, true);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tile.letter, rect.x + rect.w / 2, rect.y + rect.h / 2 + 2);
    ctx.font = font(20, false);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = cost === 8 ? PALETTE.RED : PALETTE.INK;
    ctx.fillText(String(cost), rect.x + 66, rect.y + 78);
    ctx.restore();
  }
}

// The word being typed (48 px) with its underline and the ink cost under
// each letter (20 px), so the twist is visible on every frame.
export function drawCurrentWord(ctx, world) {
  if (world.current.length === 0) return;
  ctx.font = font(48, true);
  const width = ctx.measureText(world.current).width;
  const startX = 640 - width / 2;
  ctx.fillStyle = PALETTE.INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(world.current, startX, 330);
  ctx.fillRect(startX - 8, 342, width + 16, 3);
  // Measure each letter's centre with the 48 px word font first: measuring
  // with the 20 px cost font would squeeze every cost toward the left.
  const centers = [];
  for (let i = 0; i < world.current.length; i += 1) {
    const before = ctx.measureText(world.current.slice(0, i)).width;
    const letterWidth = ctx.measureText(world.current[i]).width;
    centers.push(startX + before + letterWidth / 2);
  }
  ctx.font = font(20, false);
  ctx.textAlign = "center";
  for (let i = 0; i < world.current.length; i += 1) {
    const cost = letterCost(world.current[i]);
    ctx.fillStyle = cost === 8 ? PALETTE.RED : PALETTE.INK;
    ctx.fillText(String(cost), centers[i], 368);
  }
}

// Live cost preview under the typed word: COST n · REFUND +n · NET −n.
export function drawCostPreview(ctx, world) {
  ctx.font = font(24, false);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  if (world.current.length === 0) {
    ctx.fillText("TYPE LETTERS FROM THE TRAY", 640, 392);
    return;
  }
  const preview = currentPreview(world);
  let text = "COST " + preview.cost;
  if (preview.refund > 0) text += " · REFUND +" + preview.refund;
  text += " · NET −" + preview.net;
  ctx.fillText(text, 640, 392);
}

// Latest feedback line (28 px bold): blue ink when valid, red when invalid.
export function drawFeedback(ctx, world) {
  if (!world.feedback) return;
  ctx.font = font(28, true);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = world.feedbackKind === "valid"
    ? PALETTE.INK_BLUE
    : world.feedbackKind === "invalid" ? PALETTE.RED : PALETTE.INK;
  ctx.fillText(world.feedback, 640, 440);
}

// Ledger log: the last 4 submitted words with points and ink delta.
export function drawLedgerLog(ctx, world) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(20, false);
  ctx.fillText("LEDGER LOG", 1040, 164);
  for (let i = 0; i < world.log.length; i += 1) {
    const entry = world.log[i];
    ctx.fillText(entry.word + " +" + entry.points + " −" + Math.abs(entry.inkDelta), 1040, 196 + i * 28);
  }
}

// How-to-play card (the cover): title, subtitle, one-sentence hook, 3 rules,
// score line, controls, press-SPACE prompt, best score.
export function drawHowToPlay(ctx, world) {
  ctx.fillStyle = PALETTE.TILE;
  ctx.fillRect(190, 56, 900, 608);
  ctx.lineWidth = 4;
  ctx.strokeStyle = PALETTE.INK;
  ctx.strokeRect(190, 56, 900, 608);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(64, true);
  ctx.fillText("INKWELL", 640, 130);
  ctx.fillStyle = PALETTE.INK_BLUE;
  ctx.font = font(24, false);
  ctx.fillText("A word game where every letter spends ink.", 640, 178);
  // Hook, verbatim (DESIGN §2.1): 30 px bold, wrapped to at most 2 lines in
  // 780 px; shrink only if the system font measures wider than expected, so
  // the rules below never collide with a third line.
  const hook = "Every letter costs ink by its strokes; long, rare words win ink back; when the ink runs out, the round ends.";
  let hookSize = 30;
  let hookLines = [];
  for (const size of [30, 26, 22]) {
    ctx.font = font(size, true);
    hookLines = wrapText(ctx, hook, 780);
    hookSize = size;
    if (hookLines.length <= 2) break;
  }
  ctx.fillStyle = PALETTE.INK;
  for (let i = 0; i < hookLines.length; i += 1) {
    ctx.fillText(hookLines[i], 640, 240 + i * (hookSize + 8));
  }
  ctx.textAlign = "left";
  ctx.font = font(24, false);
  ctx.fillText("1. Type a word from the tray.", 270, 310);
  ctx.fillText("2. Each letter spends ink: 2 ink per stroke.", 270, 352);
  ctx.fillText("3. Words of 5+ letters and rare letters (J Q X Z) refund ink.", 270, 394);
  ctx.fillText("Score: word length² x 2. Streaks multiply up to x2.0.", 270, 446);
  ctx.font = font(22, false);
  ctx.fillText("TYPE letters · ENTER submit · BACKSPACE undo · P pause · M mute", 270, 498);
  ctx.textAlign = "center";
  ctx.fillStyle = PALETTE.INK_BLUE;
  ctx.font = font(28, true);
  ctx.fillText("Press SPACE or click to start", 640, 580);
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(24, false);
  ctx.fillText("BEST " + world.best, 640, 624);
}

// Round-over panel (x340 y140 w600 h440). For round 5 the title is GAME OVER
// and the prompt offers a fresh game.
export function drawRoundOver(ctx, world, isGameOver) {
  ctx.fillStyle = "rgba(26, 26, 26, 0.35)";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.fillStyle = PALETTE.TILE;
  ctx.fillRect(340, 140, 600, 440);
  ctx.lineWidth = 4;
  ctx.strokeStyle = PALETTE.INK;
  ctx.strokeRect(340, 140, 600, 440);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(48, true);
  ctx.fillText(isGameOver ? "GAME OVER" : "ROUND " + world.round + " OVER", 640, 210);
  ctx.font = font(28, false);
  ctx.fillStyle = world.endReason === "INK RAN OUT" ? PALETTE.RED : PALETTE.INK_BLUE;
  ctx.fillText(world.endReason, 640, 268);
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(36, true);
  ctx.fillText("ROUND SCORE " + world.roundScore, 640, 330);
  ctx.font = font(24, false);
  ctx.fillText("TOTAL " + world.score + " · BEST " + world.best, 640, 382);
  ctx.fillStyle = PALETTE.INK_BLUE;
  ctx.font = font(28, true);
  ctx.fillText(
    isGameOver ? "Press SPACE to play again" : "Press SPACE for Round " + (world.round + 1),
    640,
    470,
  );
}

// Pause overlay: dark veil + one line of text.
export function drawPaused(ctx) {
  ctx.fillStyle = "rgba(26, 26, 26, 0.6)";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.font = font(32, true);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PAUSED — press P to resume", 640, 360);
}

// Draw the whole field for the world's current phase.
export function drawField(ctx, world) {
  ctx.fillStyle = PALETTE.PAPER;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  if (world.phase === "title") {
    drawHowToPlay(ctx, world);
    return;
  }
  drawTopBar(ctx, world);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(20, false);
  ctx.fillText("BEST " + world.best, 32, 88);
  if (world.streak >= 2) {
    ctx.fillText("STREAK x" + streakMultiplier(world.streak).toFixed(1), 32, 112);
  }
  drawInkPot(ctx, world);
  drawTray(ctx, world);
  drawCurrentWord(ctx, world);
  drawCostPreview(ctx, world);
  drawFeedback(ctx, world);
  drawLedgerLog(ctx, world);
  ctx.font = font(22, false);
  ctx.textAlign = "center";
  ctx.fillText("WORDS LEFT IN TRAY: " + formableCount(world), 640, 600);
  ctx.fillStyle = PALETTE.INK_BLUE;
  ctx.fillRect(SUBMIT_BUTTON.x, SUBMIT_BUTTON.y, SUBMIT_BUTTON.w, SUBMIT_BUTTON.h);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.font = font(24, true);
  ctx.fillText("SUBMIT", SUBMIT_BUTTON.x + SUBMIT_BUTTON.w / 2, SUBMIT_BUTTON.y + SUBMIT_BUTTON.h / 2 + 8);
  ctx.fillStyle = PALETTE.INK;
  ctx.font = font(20, false);
  ctx.fillText("TYPE letters · ENTER submit · BACKSPACE undo · CLICK tiles · P pause · M mute", 640, 684);
  if (world.phase === "paused") drawPaused(ctx);
  else if (world.phase === "roundOver") drawRoundOver(ctx, world, false);
  else if (world.phase === "gameOver") drawRoundOver(ctx, world, true);
}
