// INKWELL shots: deterministic staging for ?shot= scenes plus the autopilot
// that plays real seeded games into them. Frame selection is conditional
// (DESIGN §5): a frame is accepted only when it shows the twist, a word and
// feedback — never a blind frame at a fixed second.
import { RARE_LETTERS } from "./config.js";
import { listFormableWords, submitWord, typeLetter, wordCost, wordRefund } from "./world.js";

function netCost(word) {
  return wordCost(word) - wordRefund(word);
}

function rareCount(word) {
  let count = 0;
  for (const ch of word) if (RARE_LETTERS.includes(ch)) count += 1;
  return count;
}

// Pick the best formable word for a purpose:
// "longest" — longest word (ties: more rare letters, then cheaper, then first
// in ledger order); "safeLongest" — longest word whose net cost stays under
// the ink left, so the round cannot end on it; "safeCheapest" — cheapest
// word whose net cost stays under the ink left. Returns null when nothing
// qualifies.
export function pickScriptedWord(world, mode) {
  const words = listFormableWords(world.tray);
  let best = null;
  for (const word of words) {
    const net = netCost(word);
    if (mode !== "longest" && net >= world.ink) continue;
    if (best === null) { best = word; continue; }
    if (mode === "safeCheapest") {
      if (net < netCost(best) || (net === netCost(best) && word.length > best.length)) best = word;
      continue;
    }
    if (word.length > best.length) { best = word; continue; }
    if (word.length === best.length) {
      if (rareCount(word) > rareCount(best)) { best = word; continue; }
      if (rareCount(word) === rareCount(best) && net < netCost(best)) best = word;
    }
  }
  return best;
}

// Type a word without submitting it (leaves a live cost preview on screen).
function typeWordOnly(world, word) {
  for (const ch of word) typeLetter(world, ch);
}

// Type a word and submit it, exactly as a player would.
function typeAndSubmitWord(world, word) {
  typeWordOnly(world, word);
  submitWord(world, world.current);
}

// Play a real seeded game toward a shot's target:
// "play" — submit one valid word, then type a fresh word as the live preview;
// "action" — keep submitting safe long words until the ink is in the red
// zone (<= 12) with a streak of 2+ and a long or rare last word, never
// spending the last ink, so the round stays in play;
// "end" — keep submitting the longest word until the ink runs out.
export function autopilotPlay(world, steps, target) {
  if (target === "play") {
    const first = pickScriptedWord(world, "longest");
    if (first) typeAndSubmitWord(world, first);
    const next = pickScriptedWord(world, "longest");
    if (next) typeWordOnly(world, next);
    return;
  }
  let guard = steps;
  while (guard > 0 && world.phase === "playing") {
    guard -= 1;
    if (target === "action") {
      if (world.ink <= 12 && world.streak >= 2 && world.lastWordLongOrRare) break;
      const word = pickScriptedWord(world, "safeLongest") || pickScriptedWord(world, "safeCheapest");
      if (!word) break;
      typeAndSubmitWord(world, word);
    } else {
      const word = pickScriptedWord(world, "longest");
      if (!word) break;
      typeAndSubmitWord(world, word);
    }
  }
  if (target === "action" && world.phase === "playing") {
    const next = pickScriptedWord(world, "longest");
    if (next) typeWordOnly(world, next);
  }
}

// Stage one named scene on a fresh world: start (title card), play (a round
// in progress), action (money shot: low ink, streak, long/rare word) or end
// (round over with a real nonzero score).
export function stageShot(name, world) {
  if (name === "start") {
    world.phase = "title";
    return;
  }
  world.phase = "playing";
  if (name === "play") autopilotPlay(world, 40, "play");
  else if (name === "action") autopilotPlay(world, 200, "action");
  else if (name === "end") autopilotPlay(world, 200, "end");
}

// Whether the staged frame meets its shot's conditions (DESIGN §5).
export function shotAccepts(name, world) {
  if (name === "start") return world.phase === "title";
  if (name === "play") {
    return world.phase === "playing"
      && world.log.length >= 1
      && world.ink < world.inkStart
      && world.current.length >= 3;
  }
  if (name === "action") {
    const longInLog = world.log.some((entry) => entry.word.length >= 5);
    const primary = world.phase === "playing"
      && world.ink <= 15
      && world.streak >= 2
      && world.score >= 100
      && world.lastWordLongOrRare;
    const fallback = world.phase === "playing"
      && world.ink <= 12
      && world.score >= 100
      && longInLog;
    return primary || fallback;
  }
  if (name === "end") {
    return world.phase === "roundOver"
      && world.roundScore > 0
      && world.best >= world.roundScore
      && world.endReason !== "";
  }
  return false;
}
