// INKWELL audio: synthesized WebAudio sound effects, no audio files.
// Lazy AudioContext (created on the first user gesture, never at load) and
// fully silent in ?shot= staging, so screenshots stay deterministic.
import { MUTE_KEY } from "./config.js";

let audioContext = null;
let muted = false;
let shotMode = false;

function loadMuted() {
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    muted = false;
  }
}

function saveMuted() {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Storage may be unavailable; mute still applies for this session.
  }
}

// Tell the audio layer whether this page is a staged screenshot (?shot=).
// In shot mode every sound is a no-op.
export function initAudio(isShot) {
  shotMode = Boolean(isShot);
  loadMuted();
}

export function isMuted() {
  return muted;
}

// M toggles mute and remembers it (best-effort localStorage).
export function toggleMute() {
  muted = !muted;
  saveMuted();
  return muted;
}

function ensureContext() {
  if (shotMode || muted) return null;
  try {
    if (!audioContext) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      audioContext = new Ctor();
    }
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

function playTone(freq, durationMs, type, volume, whenMs) {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const start = ctx.currentTime + (whenMs || 0) / 1000;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationMs / 1000 + 0.05);
  } catch {
    // Sound is garnish; a failed beep must never break the game.
  }
}

// Short click when a letter is typed: 1200 Hz, 30 ms.
export function playKeyClick() {
  playTone(1200, 30, "square", 0.05, 0);
}

// Valid word: two-note chime, 660 Hz then 880 Hz.
export function playValidChime() {
  playTone(660, 90, "sine", 0.12, 0);
  playTone(880, 140, "sine", 0.12, 90);
}

// Invalid word / blot: low thud, 140 Hz, 120 ms.
export function playBlotThud() {
  playTone(140, 120, "triangle", 0.15, 0);
}

// Round end: three-note flourish, 523 -> 659 -> 784 Hz.
export function playRoundEnd() {
  playTone(523, 120, "sine", 0.12, 0);
  playTone(659, 120, "sine", 0.12, 120);
  playTone(784, 200, "sine", 0.12, 240);
}
