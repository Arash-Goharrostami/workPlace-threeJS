/**
 * The room's theme, light or dark. The room is drawn on paper of that colour
 * (`environment.js`), and the phone's screen follows it too (`phoneScreen.js`).
 *
 * It starts as the visitor's device theme, read from `prefers-color-scheme` (light where
 * the browser does not say). The dock's theme button (`src/resume/index.js`) overrides
 * it with `toggleTheme()`, and that choice is kept in `localStorage`, so it holds on the
 * next visit. While a choice is kept, the device theme is no longer followed.
 *
 * A switch while the page is open — the button, or the OS going dark at sunset with no
 * choice kept — is passed on to every `onThemeChange()` listener, so the room changes
 * with it rather than on the next visit.
 */

const STORAGE_KEY = 'workplace.theme';

const query = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;

function readChoice() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch { return null; }
}

function writeChoice(value) {
  try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode, or full */ }
}

/** The visitor's own choice from the button, or null to follow the device. */
let choice = readChoice();
const listeners = new Set();

function deviceTheme() {
  return query?.matches ? 'dark' : 'light';
}

/** `'dark'` or `'light'`: the visitor's choice, else the device's, else light. */
export function currentTheme() {
  return choice ?? deviceTheme();
}

/** Puts the room in `theme` and keeps that choice for the next visit. */
export function setTheme(theme) {
  if (theme !== 'dark' && theme !== 'light') return;
  const before = currentTheme();
  choice = theme;
  writeChoice(theme);
  if (theme !== before) for (const listener of listeners) listener(theme);
}

/**
 * Drops the kept choice, so the next visit follows the device again. Called when the
 * room fails to load: a choice that is kept would otherwise bring the visitor back into
 * the same theme on every reload, and if that theme is what failed, they never get in.
 * The room open now keeps its theme; only the stored choice goes.
 */
export function forgetTheme() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ }
}

/** Flips light ↔ dark. Returns the theme now in force. */
export function toggleTheme() {
  setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  return currentTheme();
}

query?.addEventListener('change', () => {
  if (choice) return;
  const theme = deviceTheme();
  for (const listener of listeners) listener(theme);
});

/** Calls `listener(theme)` whenever the theme changes. Returns an unsubscribe. */
export function onThemeChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The page's own chrome is coloured off `html[data-theme]` (`index.html`). The inline
// script in its head sets it before the first paint; this keeps it in step after that.
if (typeof document !== 'undefined') {
  document.documentElement.dataset.theme = currentTheme();
  onThemeChange((theme) => { document.documentElement.dataset.theme = theme; });
}
