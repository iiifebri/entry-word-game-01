// INKWELL input: keyboard (letters + Enter/Backspace + game controls) and
// mouse/tile clicks. This file only translates raw events into game actions;
// the world decides what each action does.
import { SUBMIT_BUTTON, trayTileRect } from "./config.js";

// True when `key` is a single A-Z letter that the tray still holds free.
export function isTrayLetter(key, tray) {
  if (typeof key !== "string" || key.length !== 1) return false;
  const upper = key.toUpperCase();
  if (upper < "A" || upper > "Z") return false;
  for (const tile of tray) {
    if (!tile.used && tile.letter === upper) return true;
  }
  return false;
}

// Key classifiers, so the main loop reads intent, not raw key names.
export function readBackspace(key) { return key === "Backspace"; }
export function readSubmit(key) { return key === "Enter"; }

// Listen for keys and report actions: { action: "letter", letter },
// { action: "submit" }, { action: "backspace" }, { action: "space" },
// { action: "pause" }, { action: "mute" }. Held keys do not repeat.
export function attachKeyboard(onKey) {
  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const key = event.key;
    if (key === " ") {
      event.preventDefault();
      onKey({ action: "space" });
      return;
    }
    if (readSubmit(key)) { onKey({ action: "submit" }); return; }
    if (readBackspace(key)) {
      event.preventDefault();
      onKey({ action: "backspace" });
      return;
    }
    if (key === "p" || key === "P") { onKey({ action: "pause" }); return; }
    if (key === "m" || key === "M") { onKey({ action: "mute" }); return; }
    if (typeof key === "string" && key.length === 1) {
      const upper = key.toUpperCase();
      if (upper >= "A" && upper <= "Z") onKey({ action: "letter", letter: upper });
    }
  });
}

// Listen for clicks on the canvas. A click on a tray tile reports its index
// via onTileClick; a click on the SUBMIT button reports via onSubmitClick;
// any other click reports via onAnyClick (used to advance title/round-over
// screens). `getTraySize` tells this file how many tiles are on the tray
// right now, so hit-testing matches what render.js draws.
export function attachMouse(canvas, onTileClick, onSubmitClick, getTraySize, onAnyClick) {
  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    if (x >= SUBMIT_BUTTON.x && x <= SUBMIT_BUTTON.x + SUBMIT_BUTTON.w
      && y >= SUBMIT_BUTTON.y && y <= SUBMIT_BUTTON.y + SUBMIT_BUTTON.h) {
      onSubmitClick();
      return;
    }
    const traySize = typeof getTraySize === "function" ? getTraySize() : 7;
    for (let i = 0; i < traySize; i += 1) {
      const tile = trayTileRect(i, traySize);
      if (x >= tile.x && x <= tile.x + tile.w && y >= tile.y && y <= tile.y + tile.h) {
        onTileClick(i);
        return;
      }
    }
    if (typeof onAnyClick === "function") onAnyClick(x, y);
  });
}
