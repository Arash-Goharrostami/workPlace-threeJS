/**
 * Whether the room's ambient sound is muted. The dock's sound button (`src/resume/index.js`)
 * sets it, and the choice is kept in `localStorage` like the theme (`theme.js`), so a
 * visitor who muted the room finds it quiet on the next visit. The printer reads it when
 * its sound is set up (`printer.js`). Unmuted unless a choice is kept.
 */

const STORAGE_KEY = 'workplace.muted';

/** True when the visitor muted the room, on this visit or an earlier one. */
export function soundMuted() {
  try { return localStorage.getItem(STORAGE_KEY) === 'true'; } catch { return false; }
}

/** Keeps `on` for the next visit. */
export function setSoundMuted(on) {
  try { localStorage.setItem(STORAGE_KEY, String(Boolean(on))); } catch { /* private mode, or full */ }
}
