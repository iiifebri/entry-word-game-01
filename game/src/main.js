// INKWELL main: boot, fixed-step loop, state machine, best-score load/save,
// ?shot= staging (paint twice, window.__shotReady) and auto-pause when the
// tab hides. No randomness here: every draw comes from the world's seed.
import { BEST_KEY, ROUND_COUNT, STEP } from "./config.js";
import { attachKeyboard, attachMouse, isTrayLetter } from "./input.js";
import {
  backspaceLetter,
  createWorld,
  resetGame,
  startNextRound,
  submitWord,
  tickTimer,
  typeLetter,
} from "./world.js";
import { drawField } from "./render.js";
import { stageShot } from "./shots.js";
import {
  initAudio,
  playBlotThud,
  playKeyClick,
  playRoundEnd,
  playValidChime,
  toggleMute,
} from "./audio.js";

let lastStatus = "";

// Change the phase. World transitions (resetGame / startNextRound) set their
// own phase where they own it; this is the single place a phase changes.
export function setState(world, next) {
  world.phase = next;
}

// Load the saved best score (0 when nothing is stored or storage fails).
export function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw === null ? 0 : Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

// Save the best score (best-effort: storage may be unavailable).
export function saveBest(score) {
  try {
    window.localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Best score is garnish; a failed save must never break the game.
  }
}

// Advance from a resting screen: title -> round 1, round over -> next round
// (or the game-over panel after round 5), game over -> title.
function advance(world) {
  if (world.phase === "title") {
    resetGame(world);
    setState(world, "playing");
  } else if (world.phase === "roundOver") {
    if (world.round < ROUND_COUNT) startNextRound(world);
    else setState(world, "gameOver");
  } else if (world.phase === "gameOver") {
    resetGame(world);
    setState(world, "title");
  }
}

// Submit the typed word and play its sound (valid chime / blot thud).
function submitCurrent(world) {
  const result = submitWord(world, world.current);
  if (result.ok) playValidChime();
  else if (result.reason === "invalid") playBlotThud();
}

// One keyboard action, routed by the current phase.
function handleKey(world, action) {
  if (action.action === "mute") {
    toggleMute();
    return;
  }
  if (action.action === "pause") {
    if (world.phase === "playing") setState(world, "paused");
    else if (world.phase === "paused") setState(world, "playing");
    return;
  }
  if (world.phase === "title" || world.phase === "roundOver" || world.phase === "gameOver") {
    if (action.action === "space") advance(world);
    return;
  }
  if (world.phase === "paused") {
    if (action.action === "space") setState(world, "playing");
    return;
  }
  if (world.phase !== "playing") return;
  if (action.action === "letter") {
    if (isTrayLetter(action.letter, world.tray) && typeLetter(world, action.letter)) playKeyClick();
  } else if (action.action === "submit") {
    submitCurrent(world);
  } else if (action.action === "backspace") {
    backspaceLetter(world);
  }
}

// One tile click: type that tile's letter while playing.
function handleTileClick(world, index) {
  if (world.phase !== "playing") return;
  const tile = world.tray[index];
  if (tile && !tile.used && typeLetter(world, tile.letter)) playKeyClick();
}

// A click anywhere else: advance resting screens, resume from pause.
function handleAnyClick(world) {
  if (world.phase === "title" || world.phase === "roundOver" || world.phase === "gameOver") {
    advance(world);
  } else if (world.phase === "paused") {
    setState(world, "playing");
  }
}

// Screen-reader status line (aria-live #status), updated only on change.
function updateStatus(world) {
  const status = document.getElementById("status");
  if (!status) return;
  const text = "Round " + world.round + " of " + ROUND_COUNT
    + ". Score " + world.score + ". Best " + world.best
    + ". Ink " + world.ink + " of " + world.inkStart
    + ". Time " + Math.max(0, Math.ceil(world.timeLeft)) + " seconds."
    + (world.feedback ? " " + world.feedback : "");
  if (text !== lastStatus) {
    lastStatus = text;
    status.textContent = text;
  }
}

// Fixed-step loop: 60 ticks a second, timer frozen while paused or over.
function fixedStepLoop(world, ctx, savedBestRef) {
  let last = 0;
  let acc = 0;
  let prevPhase = world.phase;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      tickTimer(world, STEP);
    }
    if (prevPhase === "playing" && world.phase === "roundOver") playRoundEnd();
    prevPhase = world.phase;
    if (world.best > savedBestRef.value) {
      savedBestRef.value = world.best;
      saveBest(savedBestRef.value);
    }
    drawField(ctx, world);
    updateStatus(world);
  }
  requestAnimationFrame(frame);
}

// Stage one screenshot scene and paint it twice, then signal readiness.
function paintShot(name, world, ctx) {
  stageShot(name, world);
  drawField(ctx, world);
  drawField(ctx, world);
  updateStatus(world);
  window.__shotReady = true;
}

export function boot() {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const params = new URLSearchParams(window.location.search);
  const shot = params.get("shot");
  const seed = Number(params.get("seed") || "1") || 1;
  initAudio(Boolean(shot));
  const world = createWorld(seed);
  if (shot) {
    // Staged scenes are deterministic and fresh: BEST 0, no saved score.
    world.best = 0;
    attachKeyboard((action) => handleKey(world, action));
    attachMouse(
      canvas,
      (index) => handleTileClick(world, index),
      () => { if (world.phase === "playing") submitCurrent(world); },
      () => world.tray.length,
      () => handleAnyClick(world),
    );
    paintShot(shot, world, ctx);
    return;
  }
  world.best = loadBest();
  const savedBestRef = { value: world.best };
  attachKeyboard((action) => handleKey(world, action));
  attachMouse(
    canvas,
    (index) => handleTileClick(world, index),
    () => { if (world.phase === "playing") submitCurrent(world); },
    () => world.tray.length,
    () => handleAnyClick(world),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && world.phase === "playing") setState(world, "paused");
  });
  fixedStepLoop(world, ctx, savedBestRef);
}

boot();
